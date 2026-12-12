from typing import Literal
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    mock_mode: bool
    llm_provider: str
    data_source: str
    region_id: str
    catalog_version: str
    categories_count: int
    items_count: int
    reviewed_rules_count: int


class RegionInfo(BaseModel):
    region_id: str
    country_code: str
    municipality_code: str
    name_local: str
    name_en: str
    time_zone: str


class RegionsResponse(BaseModel):
    regions: list[RegionInfo]


# --- AI (LLM) 入力・出力スキーマ（phase-one-contract.json 準拠） ---


class AICategoryDefinition(BaseModel):
    id: str
    label_ja: str
    label_en: str
    description: str


class AIObservationItem(BaseModel):
    label_ja: str | None = None
    label_en: str | None = None
    visible_text: list[str] = Field(default_factory=list)
    visible_evidence: list[str] = Field(default_factory=list)
    category_hint: str | None = None
    identification_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    bbox: list[float] | None = Field(
        default=None,
        description="バウンディングボックス [x1, y1, x2, y2]（0.0〜1.0 または 0〜1000）",
    )


class AIAnalyzeOutput(BaseModel):
    items: list[AIObservationItem] = Field(default_factory=list)


# --- Frontend 向けレスポンススキーマ（phase-one-contract.json example_ui_response 準拠） ---


class DisposalRule(BaseModel):
    """DB / シード読み込み用の内部ルールモデル"""

    id: str
    catalog_item_id: str
    kind: Literal["standard", "special"]
    condition: str | None = None
    category_id: str | None = None
    instruction_en: str
    source_url: str


class DisposalRuleResponse(BaseModel):
    """APIレスポンス用のルールモデル（親と重複する catalog_item_id / source_url を除外）"""

    id: str
    kind: Literal["standard", "special"]
    condition: str | None = None
    category_id: str | None = None
    instruction_en: str


class DisposalOutcome(BaseModel):
    condition: str
    sorting_category: str


class AnalyzedWasteItem(BaseModel):
    id: str
    catalog_item_id: str | None = None
    status: Literal["identified", "conditional", "unidentified"]
    name: str | None = None
    sorting_category: str | None = None
    preparation: list[str] = Field(default_factory=list)
    outcomes: list[DisposalOutcome] = Field(default_factory=list)
    source_url: str | None = None
    next_action: Literal["retake_photo"] | None = None
    identification_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    bbox: list[float] | None = Field(
        default=None,
        description="正規化バウンディングボックス [x1, y1, x2, y2]（0.0〜1.0）",
    )
    rules: list[DisposalRuleResponse] = Field(default_factory=list)
    special_rules: list[DisposalRuleResponse] = Field(default_factory=list)


class AnalyzeResponse(BaseModel):
    municipality: str = "Nakano City, Tokyo"
    catalog_version: str
    item_number: int = Field(..., ge=0)
    items: list[AnalyzedWasteItem] = Field(default_factory=list)


# --- カタログ参照API用スキーマ ---


class CatalogItemSummary(BaseModel):
    id: str
    name_ja: str
    name_en: str
    reading_ja: str
    default_category_id: str
    instructions_ja: str
    instructions_en: str


class CatalogCategoriesResponse(BaseModel):
    catalog_version: str
    categories: list[AICategoryDefinition]


class CatalogItemsSearchResponse(BaseModel):
    catalog_version: str
    query: str
    count: int
    items: list[CatalogItemSummary]
