from fastapi import APIRouter, HTTPException, Query, Request

from app.schemas import (
    CatalogCategoriesResponse,
    CatalogItemsSearchResponse,
    RegionsResponse,
)
from app.services.catalog import NakanoCatalogService
from app.services.repository import RegionNotFoundError

router = APIRouter(prefix="/api/v1", tags=["Catalog & Regions"])


@router.get(
    "/regions",
    response_model=RegionsResponse,
    summary="対応地域一覧の取得",
)
async def get_regions(request: Request) -> RegionsResponse:
    catalog: NakanoCatalogService = request.app.state.catalog
    return RegionsResponse(regions=catalog.list_regions())


@router.get(
    "/catalog/categories",
    response_model=CatalogCategoriesResponse,
    summary="アクティブリリースの15カテゴリ定義取得",
)
async def get_categories(
    request: Request,
    region_id: str | None = Query(default=None, description="地域ID（省略時は JP-131148）"),
) -> CatalogCategoriesResponse:
    catalog: NakanoCatalogService = request.app.state.catalog
    try:
        snap = catalog.get_snapshot(region_id)
    except RegionNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return CatalogCategoriesResponse(
        catalog_version=snap.catalog_version,
        categories=snap.categories,
    )


@router.get(
    "/catalog/items",
    response_model=CatalogItemsSearchResponse,
    summary="アクティブリリースの942品目カタログ検索",
)
async def search_items(
    request: Request,
    q: str = Query("", description="検索キーワード（日本語・英語・よみ）"),
    region_id: str | None = Query(default=None, description="地域ID（省略時は JP-131148）"),
    limit: int = Query(30, ge=1, le=100),
) -> CatalogItemsSearchResponse:
    catalog: NakanoCatalogService = request.app.state.catalog
    try:
        snap = catalog.get_snapshot(region_id)
        matched = catalog.search_items(query=q, region_id=region_id, limit=limit)
    except RegionNotFoundError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return CatalogItemsSearchResponse(
        catalog_version=snap.catalog_version,
        query=q,
        count=len(matched),
        items=matched,
    )
