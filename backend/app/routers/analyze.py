from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile

from app.schemas import AnalyzeResponse
from app.services.analyzer import WasteAnalyzerService
from app.services.image_utils import ImageValidationError
from app.services.llm_client import LLMClientError, LLMTimeoutError
from app.services.repository import RegionNotFoundError

router = APIRouter(prefix="/api/v1", tags=["Analyze"])


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    summary="ゴミ写真の分析・中野区分別カード返却",
)
async def analyze_waste(
    request: Request,
    image: UploadFile = File(..., description="ゴミの画像ファイル（JPEG / PNG / WebP / HEIC、最大10MB）"),
    region_id: str | None = Form(default=None, description="地域ID（省略時は JP-131148: 中野区）"),
) -> AnalyzeResponse:
    analyzer: WasteAnalyzerService = request.app.state.analyzer
    raw_bytes = await image.read()

    try:
        return await analyzer.analyze(
            raw_image_bytes=raw_bytes,
            region_id=region_id.strip() if region_id else None,
        )
    except (RegionNotFoundError, ImageValidationError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMTimeoutError as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc
    except LLMClientError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
