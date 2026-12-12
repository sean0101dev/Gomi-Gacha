from fastapi import APIRouter, Request

from app.schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="ヘルスチェック")
async def health_check(request: Request) -> HealthResponse:
    cfg = request.app.state.settings
    snap = request.app.state.catalog.default_snapshot
    return HealthResponse(
        status="ok",
        mock_mode=cfg.mock_mode,
        llm_provider="mock" if cfg.mock_mode else cfg.llm_provider,
        data_source=snap.data_source,
        region_id=snap.region.region_id,
        catalog_version=snap.catalog_version,
        categories_count=len(snap.categories),
        items_count=len(snap.items),
        reviewed_rules_count=len(snap.reviewed_rules),
    )
