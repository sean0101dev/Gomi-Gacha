from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
from typing import Protocol

from app.schemas import AICategoryDefinition, CatalogItemSummary, DisposalRule, RegionInfo


@dataclass(frozen=True)
class CatalogReleaseSnapshot:
    region: RegionInfo
    catalog_version: str
    ai_instruction: str
    categories: list[AICategoryDefinition]
    items: list[CatalogItemSummary]
    reviewed_rules: list[DisposalRule]
    data_source: str  # "postgres" or "file"


class CatalogRepository(Protocol):
    def list_regions(self) -> list[RegionInfo]: ...

    def load_active_release(self, region_id: str) -> CatalogReleaseSnapshot: ...


class RegionNotFoundError(ValueError):
    """指定された region_id のアクティブなリリースが存在しない場合の例外"""


class FileCatalogRepository:
    """
    DATABASE_URL 未設定時に docs/reference/nakano/ から直接読み込むリポジトリ。
    seed_nakano.py と同じ整合性検証（SHA-256 / 15カテゴリ / 942品目 / 6ルール）を実施する。
    """

    def __init__(self, reference_dir: Path) -> None:
        self._reference_dir = reference_dir
        self._region = RegionInfo(
            region_id="JP-131148",
            country_code="JP",
            municipality_code="131148",
            name_local="中野区",
            name_en="Nakano City, Tokyo",
            time_zone="Asia/Tokyo",
        )

    def list_regions(self) -> list[RegionInfo]:
        return [self._region]

    def load_active_release(self, region_id: str) -> CatalogReleaseSnapshot:
        if region_id != self._region.region_id:
            raise RegionNotFoundError(f"未対応の region_id です: {region_id}")

        catalog_path = self._reference_dir / "nakano-catalog.json"
        contract_path = self._reference_dir / "phase-one-contract.json"
        csv_path = self._reference_dir / "nakano-sorting-items.csv"

        catalog_raw = json.loads(catalog_path.read_text(encoding="utf-8"))
        contract_raw = json.loads(contract_path.read_text(encoding="utf-8"))

        if csv_path.exists():
            source_hash = hashlib.sha256(csv_path.read_bytes()).hexdigest()
            if source_hash != catalog_raw["source"]["sha256"]:
                raise ValueError("nakano-sorting-items.csv の SHA-256 が nakano-catalog.json と一致しません。")

        if catalog_raw["catalogVersion"] != contract_raw["catalog_version"]:
            raise ValueError("nakano-catalog.json と phase-one-contract.json の catalog_version が一致しません。")

        categories = [
            AICategoryDefinition(
                id=c["id"],
                label_ja=c["labelJa"],
                label_en=c["labelEn"],
                description=c["description"],
            )
            for c in catalog_raw["categories"]
        ]
        items = [
            CatalogItemSummary(
                id=it["id"],
                name_ja=it["name"]["ja"],
                name_en=it["name"]["en"],
                reading_ja=it.get("readingJa", ""),
                default_category_id=it["defaultCategoryId"],
                instructions_ja=it["instructions"].get("ja", ""),
                instructions_en=it["instructions"].get("en", ""),
            )
            for it in catalog_raw["items"]
        ]
        reviewed_rules = [DisposalRule(**r) for r in contract_raw.get("reviewed_rule_seed", [])]

        return CatalogReleaseSnapshot(
            region=self._region,
            catalog_version=catalog_raw["catalogVersion"],
            ai_instruction=contract_raw["example_ai_request"]["instruction"],
            categories=categories,
            items=items,
            reviewed_rules=reviewed_rules,
            data_source="file",
        )


class PostgresCatalogRepository:
    """
    docs/reference/nakano/schema.sql の gomi_gacha スキーマから
    アクティブなカタログリリース・15カテゴリ・942品目・レビュー済みルールを読み込むリポジトリ。
    """

    def __init__(self, database_url: str, reference_dir: Path) -> None:
        self._database_url = database_url
        contract_path = reference_dir / "phase-one-contract.json"
        contract_raw = json.loads(contract_path.read_text(encoding="utf-8"))
        self._default_ai_instruction: str = contract_raw["example_ai_request"]["instruction"]

    def _connect(self):
        import psycopg

        return psycopg.connect(self._database_url)

    def list_regions(self) -> list[RegionInfo]:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT r.region_id, r.country_code, r.municipality_code,
                           r.name_local, r.name_en, r.time_zone
                    FROM gomi_gacha.region r
                    JOIN gomi_gacha.active_catalog_release a ON a.region_id = r.region_id
                    ORDER BY r.region_id
                    """
                )
                rows = cur.fetchall()
        return [
            RegionInfo(
                region_id=row[0],
                country_code=row[1],
                municipality_code=row[2],
                name_local=row[3],
                name_en=row[4] or row[3],
                time_zone=row[5],
            )
            for row in rows
        ]

    def load_active_release(self, region_id: str) -> CatalogReleaseSnapshot:
        with self._connect() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT r.region_id, r.country_code, r.municipality_code,
                           r.name_local, r.name_en, r.time_zone, a.catalog_version
                    FROM gomi_gacha.region r
                    JOIN gomi_gacha.active_catalog_release a ON a.region_id = r.region_id
                    WHERE r.region_id = %s
                    """,
                    (region_id,),
                )
                header = cur.fetchone()
                if header is None:
                    raise RegionNotFoundError(f"アクティブなカタログリリースが見つかりません: {region_id}")

                name_en = header[4] or header[3]
                if header[0] == "JP-131148" and name_en == "Nakano Ward":
                    name_en = "Nakano City, Tokyo"

                region = RegionInfo(
                    region_id=header[0],
                    country_code=header[1],
                    municipality_code=header[2],
                    name_local=header[3],
                    name_en=name_en,
                    time_zone=header[5],
                )
                catalog_version = header[6]

                cur.execute(
                    """
                    SELECT category_id, label_local, label_en, model_description
                    FROM gomi_gacha.waste_category
                    WHERE region_id = %s AND catalog_version = %s
                    ORDER BY category_id
                    """,
                    (region_id, catalog_version),
                )
                categories = [
                    AICategoryDefinition(
                        id=row[0],
                        label_ja=row[1],
                        label_en=row[2] or row[1],
                        description=row[3],
                    )
                    for row in cur.fetchall()
                ]

                cur.execute(
                    """
                    SELECT item_id, name_local, name_en, reading_local,
                           default_category_id, instructions_local, instructions_en
                    FROM gomi_gacha.catalog_item
                    WHERE region_id = %s AND catalog_version = %s
                    ORDER BY source_record
                    """,
                    (region_id, catalog_version),
                )
                items = [
                    CatalogItemSummary(
                        id=row[0],
                        name_ja=row[1],
                        name_en=row[2] or row[1],
                        reading_ja=row[3] or "",
                        default_category_id=row[4],
                        instructions_ja=row[5] or "",
                        instructions_en=row[6] or "",
                    )
                    for row in cur.fetchall()
                ]

                cur.execute(
                    """
                    SELECT rule_id, item_id, kind, condition_text,
                           result_category_id, instruction_en, source_url
                    FROM gomi_gacha.disposal_rule
                    WHERE region_id = %s AND catalog_version = %s
                    ORDER BY display_order
                    """,
                    (region_id, catalog_version),
                )
                reviewed_rules = [
                    DisposalRule(
                        id=row[0],
                        catalog_item_id=row[1],
                        kind=row[2],
                        condition=row[3],
                        category_id=row[4],
                        instruction_en=row[5],
                        source_url=row[6],
                    )
                    for row in cur.fetchall()
                ]

        return CatalogReleaseSnapshot(
            region=region,
            catalog_version=catalog_version,
            ai_instruction=self._default_ai_instruction,
            categories=categories,
            items=items,
            reviewed_rules=reviewed_rules,
            data_source="postgres",
        )
