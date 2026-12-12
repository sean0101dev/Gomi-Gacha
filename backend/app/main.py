from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, settings
from app.routers import analyze, catalog, health
from app.services.analyzer import WasteAnalyzerService
from app.services.catalog import NakanoCatalogService
from app.services.llm_client import (
    BaseLLMClient,
    GeminiLLMClient,
    MockLLMClient,
    OpenAICompatibleLLMClient,
)
from app.services.repository import (
    CatalogRepository,
    FileCatalogRepository,
    PostgresCatalogRepository,
)


def _build_llm_client(app_settings: Settings) -> BaseLLMClient:
    if app_settings.mock_mode:
        return MockLLMClient()

    provider = app_settings.llm_provider.lower()
    if provider == "nebius":
        return OpenAICompatibleLLMClient(
            api_key=app_settings.nebius_api_key,
            model=app_settings.nebius_model,
            base_url=app_settings.nebius_base_url,
            provider_name="Nebius Token Factory",
            timeout_seconds=app_settings.llm_timeout_seconds,
        )
    if provider == "gemini":
        return GeminiLLMClient(
            api_key=app_settings.gemini_api_key,
            model=app_settings.gemini_model,
            timeout_seconds=app_settings.llm_timeout_seconds,
        )
    if provider in ("openai", "deepseek"):
        return OpenAICompatibleLLMClient(
            api_key=app_settings.openai_api_key,
            model=app_settings.openai_model,
            base_url=app_settings.openai_base_url,
            provider_name=provider.upper(),
            timeout_seconds=app_settings.llm_timeout_seconds,
        )

    raise ValueError(f"未対応の LLM_PROVIDER です: {app_settings.llm_provider}")


def _build_repository(app_settings: Settings) -> CatalogRepository:
    if app_settings.database_url.strip():
        return PostgresCatalogRepository(
            database_url=app_settings.database_url.strip(),
            reference_dir=app_settings.reference_dir,
        )
    return FileCatalogRepository(reference_dir=app_settings.reference_dir)


def create_app(
    app_settings: Settings | None = None,
    llm_client_override: BaseLLMClient | None = None,
    repository_override: CatalogRepository | None = None,
) -> FastAPI:
    cfg = app_settings or settings

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        repo = repository_override or _build_repository(cfg)
        catalog_service = NakanoCatalogService(
            repository=repo,
            default_region_id=cfg.default_region_id,
        )
        llm_client = llm_client_override or _build_llm_client(cfg)
        app.state.settings = cfg
        app.state.catalog = catalog_service
        app.state.analyzer = WasteAnalyzerService(
            catalog=catalog_service,
            llm_client=llm_client,
            settings=cfg,
        )
        yield

    app = FastAPI(
        title="Gomi Gacha Backend API (Phase 1)",
        description="写真からゴミを認識し、中野区公式カタログ（942品目・PostgreSQL gomi_gacha スキーマ対応）とレビュー済みルールに沿って捨て方を返すAPI",
        version="1.0.0",
        lifespan=lifespan,
    )

    origins = cfg.cors_origins_list
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=("*" not in origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(analyze.router)
    app.include_router(catalog.router)
    return app


app = create_app()
