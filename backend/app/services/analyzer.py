from app.config import Settings
from app.schemas import AnalyzeResponse
from app.services.catalog import NakanoCatalogService
from app.services.image_utils import validate_and_preprocess_image
from app.services.llm_client import BaseLLMClient


class WasteAnalyzerService:
    """
    Phase 1 パイプライン:
    1. 画像検証・リサイズ（HEIC/MPO含む）
    2. 写真 + 15カテゴリ定義を1回のLLMリクエストで送信
    3. 各観測を nakano-catalog.json（942件）＋ reviewed_rule_seed で照合しフロント用カードを生成
    """

    def __init__(
        self,
        catalog: NakanoCatalogService,
        llm_client: BaseLLMClient,
        settings: Settings,
    ) -> None:
        self._catalog = catalog
        self._llm_client = llm_client
        self._settings = settings

    async def analyze(self, raw_image_bytes: bytes) -> AnalyzeResponse:
        processed_bytes, mime_type = validate_and_preprocess_image(
            raw_bytes=raw_image_bytes,
            max_size_bytes=self._settings.max_image_size_bytes,
            max_dimension=self._settings.max_image_dimension,
        )

        ai_output = await self._llm_client.analyze_waste(
            image_bytes=processed_bytes,
            mime_type=mime_type,
            instruction=self._catalog.ai_instruction,
            categories=self._catalog.categories,
        )

        ui_items = [
            self._catalog.build_ui_item(index=idx, obs=obs)
            for idx, obs in enumerate(ai_output.items, start=1)
        ]

        return AnalyzeResponse(
            municipality=self._catalog.municipality,
            catalog_version=self._catalog.catalog_version,
            item_number=len(ui_items),
            items=ui_items,
        )
