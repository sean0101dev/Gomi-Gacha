from app.config import Settings
from app.schemas import AnalyzeResponse
from app.services.catalog import NakanoCatalogService
from app.services.image_utils import validate_and_preprocess_image
from app.services.llm_client import BaseLLMClient


class WasteAnalyzerService:
    """
    Phase 1 パイプライン:
    1. 指定地域（デフォルト JP-131148）のアクティブリリースを取得
    2. 画像検証・リサイズ（HEIC/MPO含む）
    3. 写真 + 15カテゴリ定義を1回のLLMリクエストで送信
    4. 各観測をカタログ（942品目）＋ レビュー済みルール（6件）で照合しフロント用カードを生成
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

    async def analyze(
        self,
        raw_image_bytes: bytes,
        region_id: str | None = None,
    ) -> AnalyzeResponse:
        snapshot = self._catalog.get_snapshot(region_id)

        processed_bytes, mime_type = validate_and_preprocess_image(
            raw_bytes=raw_image_bytes,
            max_size_bytes=self._settings.max_image_size_bytes,
            max_dimension=self._settings.max_image_dimension,
        )

        ai_output = await self._llm_client.analyze_waste(
            image_bytes=processed_bytes,
            mime_type=mime_type,
            instruction=snapshot.ai_instruction,
            categories=snapshot.categories,
        )

        ui_items = [
            self._catalog.build_ui_item(index=idx, obs=obs, region_id=snapshot.region.region_id)
            for idx, obs in enumerate(ai_output.items, start=1)
        ]

        return AnalyzeResponse(
            municipality=snapshot.region.name_en,
            catalog_version=snapshot.catalog_version,
            item_number=len(ui_items),
            items=ui_items,
        )
