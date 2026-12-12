import io
import json
from pathlib import Path

from PIL import Image
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schemas import AIAnalyzeOutput, AICategoryDefinition, AIObservationItem
from app.services.llm_client import BaseLLMClient


def _make_sample_jpeg_bytes(size: tuple[int, int] = (200, 200)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color=(120, 180, 90)).save(buf, format="JPEG")
    return buf.getvalue()


class EmptyLLMClient(BaseLLMClient):
    async def analyze_waste(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        return AIAnalyzeOutput(items=[])


class GeneralItemLLMClient(BaseLLMClient):
    async def analyze_waste(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        return AIAnalyzeOutput(
            items=[
                AIObservationItem(
                    label_ja="アイスピック",
                    label_en="Ice pick",
                    visible_text=[],
                    visible_evidence=["Metal ice pick"],
                    category_hint="ceramics_glass_metal",
                    identification_confidence=0.89,
                    bbox=[0.1, 0.2, 0.7, 0.8],
                )
            ]
        )


def test_health() -> None:
    app = create_app(app_settings=Settings(mock_mode=True, database_url=""))
    with TestClient(app) as client:
        res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["mock_mode"] is True
    assert body["data_source"] == "file"
    assert body["region_id"] == "JP-131148"
    assert body["catalog_version"] == "nakano-2026-12-12.1"
    assert body["categories_count"] == 15
    assert body["items_count"] == 942
    assert body["reviewed_rules_count"] == 6


def test_regions_and_catalog_endpoints() -> None:
    app = create_app(app_settings=Settings(mock_mode=True, database_url=""))
    with TestClient(app) as client:
        regions = client.get("/api/v1/regions")
        cats = client.get("/api/v1/catalog/categories")
        items = client.get("/api/v1/catalog/items", params={"q": "ペットボトル"})
        bad_region = client.get("/api/v1/catalog/categories", params={"region_id": "JP-999999"})
    assert regions.status_code == 200
    assert regions.json()["regions"][0]["region_id"] == "JP-131148"
    assert cats.status_code == 200
    assert len(cats.json()["categories"]) == 15
    assert items.status_code == 200
    assert any(it["id"] == "nk_51d2a0789107" for it in items.json()["items"])
    assert bad_region.status_code == 400


def test_analyze_matches_phase_one_contract_fixture() -> None:
    """MockLLMClient(=example_ai_response)の出力が phase-one-contract.json の example_ui_response と完全一致すること"""
    contract_path = (
        Path(__file__).resolve().parent.parent.parent
        / "docs"
        / "reference"
        / "nakano"
        / "phase-one-contract.json"
    )
    expected = json.loads(contract_path.read_text(encoding="utf-8"))["example_ui_response"]
    for item in expected["items"]:
        item["bbox"] = None
        for key in ("rules", "special_rules"):
            item[key] = [
                {k: v for k, v in r.items() if k not in ("catalog_item_id", "source_url")}
                for r in item[key]
            ]

    app = create_app(app_settings=Settings(mock_mode=True, database_url=""))
    img_bytes = _make_sample_jpeg_bytes((1600, 1200))
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/analyze",
            files={"image": ("demo.jpg", img_bytes, "image/jpeg")},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["item_number"] == 4
    assert body["municipality"] == expected["municipality"]
    assert body["catalog_version"] == expected["catalog_version"]
    assert body["items"] == expected["items"]


def test_analyze_general_catalog_item() -> None:
    app = create_app(
        app_settings=Settings(mock_mode=True, database_url=""),
        llm_client_override=GeneralItemLLMClient(),
    )
    img_bytes = _make_sample_jpeg_bytes()
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/analyze",
            files={"image": ("icepick.jpg", img_bytes, "image/jpeg")},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["item_number"] == 1
    item = body["items"][0]
    assert item["bbox"] == [0.1, 0.2, 0.7, 0.8]
    assert item["catalog_item_id"] == "nk_9bcf659ca3e5"
    assert item["status"] == "identified"
    assert item["sorting_category"] == "Ceramics, glass, and metal waste"
    assert len(item["preparation"]) == 1


def test_analyze_no_waste() -> None:
    app = create_app(
        app_settings=Settings(mock_mode=True, database_url=""),
        llm_client_override=EmptyLLMClient(),
    )
    img_bytes = _make_sample_jpeg_bytes()
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/analyze",
            files={"image": ("empty.jpg", img_bytes, "image/jpeg")},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["item_number"] == 0
    assert body["items"] == []


def test_analyze_invalid_image() -> None:
    app = create_app(app_settings=Settings(mock_mode=True, database_url=""))
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/analyze",
            files={"image": ("broken.jpg", b"not-an-image", "image/jpeg")},
        )
    assert res.status_code == 400
