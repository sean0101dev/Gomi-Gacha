from fastapi import APIRouter, Request

from app.schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="ヘルスチェック")
async def health_check(request: Request) -> HealthResponse:
    cfg = request.app.state.settings
    catalog = request.app.state.catalog
    return HealthResponse(
        status="ok",
        mock_mode=cfg.mock_mode,
        llm_provider="mock" if cfg.mock_mode else cfg.llm_provider,
        catalog_version=catalog.catalog_version,
    )
