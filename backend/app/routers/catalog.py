from fastapi import APIRouter, Query, Request

from app.schemas import CatalogCategoriesResponse, CatalogItemsSearchResponse
from app.services.catalog import NakanoCatalogService

router = APIRouter(prefix="/api/v1/catalog", tags=["Catalog"])


@router.get(
    "/categories",
    response_model=CatalogCategoriesResponse,
    summary="中野区15カテゴリ定義の取得",
)
async def get_categories(request: Request) -> CatalogCategoriesResponse:
    catalog: NakanoCatalogService = request.app.state.catalog
    return CatalogCategoriesResponse(
        catalog_version=catalog.catalog_version,
        categories=catalog.categories,
    )


@router.get(
    "/items",
    response_model=CatalogItemsSearchResponse,
    summary="中野区942品目カタログ検索",
)
async def search_items(
    request: Request,
    q: str = Query("", description="検索キーワード（日本語・英語・よみ）"),
    limit: int = Query(30, ge=1, le=100),
) -> CatalogItemsSearchResponse:
    catalog: NakanoCatalogService = request.app.state.catalog
    matched = catalog.search_items(query=q, limit=limit)
    return CatalogItemsSearchResponse(
        catalog_version=catalog.catalog_version,
        query=q,
        count=len(matched),
        items=matched,
    )
