from fastapi import APIRouter, File, HTTPException, Request, UploadFile

from app.schemas import AnalyzeResponse
from app.services.analyzer import WasteAnalyzerService
from app.services.image_utils import ImageValidationError
from app.services.llm_client import LLMClientError, LLMTimeoutError

router = APIRouter(prefix="/api/v1", tags=["Analyze"])


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    summary="ゴミ画像の認識（数と種類を返却）",
)
async def analyze_waste(
    request: Request,
    image: UploadFile = File(..., description="ゴミの画像ファイル（JPEG / PNG / WebP、最大10MB）"),
) -> AnalyzeResponse:
    analyzer: WasteAnalyzerService = request.app.state.analyzer
    raw_bytes = await image.read()

    try:
        return await analyzer.analyze(raw_image_bytes=raw_bytes)
    except ImageValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMTimeoutError as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc
    except LLMClientError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
