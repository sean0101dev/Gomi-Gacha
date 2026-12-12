import asyncio
import base64
import json
import re
from abc import ABC, abstractmethod

import httpx

from app.schemas import AIAnalyzeOutput, AICategoryDefinition, AIObservationItem


class LLMClientError(RuntimeError):
    """LLM API呼び出し・パース時のエラー（HTTP 502 相当）"""


class LLMTimeoutError(TimeoutError):
    """LLM API呼び出しタイムアウト（HTTP 504 相当）"""


def _strip_json_fences(text: str) -> str:
    s = text.strip()
    m = re.match(r"^```(?:json)?\s*(.*?)\s*```$", s, flags=re.DOTALL | re.IGNORECASE)
    if m:
        return m.group(1).strip()
    return s


def _build_user_prompt(instruction: str, categories: list[AICategoryDefinition]) -> str:
    cat_json = json.dumps([c.model_dump() for c in categories], ensure_ascii=False, indent=2)
    return (
        f"{instruction}\n\n"
        "Use ONLY the following Nakano City category IDs for `category_hint` (or null if unsure):\n"
        f"{cat_json}\n\n"
        "Return ONLY valid JSON matching this exact structure:\n"
        "{\n"
        '  "items": [\n'
        "    {\n"
        '      "label_ja": "string or null",\n'
        '      "label_en": "string or null",\n'
        '      "visible_text": ["string"],\n'
        '      "visible_evidence": ["string"],\n'
        '      "category_hint": "one of the category IDs above or null",\n'
        '      "identification_confidence": 0.95,\n'
        '      "bbox": [0.10, 0.20, 0.45, 0.85]\n'
        "    }\n"
        "  ]\n"
        "}\n"
        "Rules:\n"
        "- List every visible household waste item separately (if two identical bottles appear, include two entries).\n"
        "- For each item, provide `bbox` as `[x1, y1, x2, y2]` normalized to 0.0–1.0 (`x1 < x2`, `y1 < y2`, where [0,0] is top-left and [1,1] is bottom-right), or null if the boundary cannot be determined.\n"
        "- If an object is obscured or cannot be identified reliably, set label_ja, label_en, category_hint, and identification_confidence to null and explain why in visible_evidence.\n"
        "- If no waste items are visible, return {\"items\": []}.\n"
    )


class BaseLLMClient(ABC):
    @abstractmethod
    async def analyze_waste(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        """写真と15カテゴリ定義を送り、AI観測結果（items）を返す。"""


class MockLLMClient(BaseLLMClient):
    """phase-one-contract.json の example_ai_response と一致するモッククライアント"""

    async def analyze_waste(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        return AIAnalyzeOutput(
            items=[
                AIObservationItem(
                    label_ja="ペットボトル",
                    label_en="Clear PET drink bottle",
                    visible_text=[],
                    visible_evidence=["Clear beverage bottle with a PET mark"],
                    category_hint="bottles_cans_pet",
                    identification_confidence=0.96,
                ),
                AIObservationItem(
                    label_ja="空き缶（飲食用）",
                    label_en="Drink can",
                    visible_text=[],
                    visible_evidence=["Aluminum beverage can shape and branding"],
                    category_hint="bottles_cans_pet",
                    identification_confidence=0.94,
                ),
                AIObservationItem(
                    label_ja="食品トレイ",
                    label_en="Plastic food tray",
                    visible_text=[],
                    visible_evidence=["Plastic food tray; residue removability is unknown"],
                    category_hint="recyclable_plastics",
                    identification_confidence=0.93,
                ),
                AIObservationItem(
                    label_ja=None,
                    label_en=None,
                    visible_text=[],
                    visible_evidence=["Mostly obscured object"],
                    category_hint=None,
                    identification_confidence=None,
                ),
            ]
        )


class OpenAICompatibleLLMClient(BaseLLMClient):
    """Nebius Token Factory（GLM-5.3-Flash / Kimi 等）および OpenAI 互換 API クライアント"""

    def __init__(
        self,
        api_key: str,
        model: str,
        base_url: str,
        provider_name: str = "Nebius",
        timeout_seconds: int = 45,
    ) -> None:
        if not api_key:
            raise ValueError(
                f"{provider_name} の API キーが設定されていません（モック動作させる場合は MOCK_MODE=true にしてください）。"
            )
        self._api_key = api_key
        self._model = model
        self._base_url = base_url.rstrip("/")
        self._provider_name = provider_name
        self._timeout_seconds = timeout_seconds

    async def analyze_waste(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        b64 = base64.b64encode(image_bytes).decode("utf-8")
        prompt = _build_user_prompt(instruction, categories)

        payload = {
            "model": self._model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {
                    "role": "system",
                    "content": "You identify household waste items in photos for Nakano City, Tokyo sorting. Output valid JSON only.",
                },
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime_type};base64,{b64}"},
                        },
                    ],
                },
            ],
        }

        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=self._timeout_seconds) as client:
                res = await client.post(
                    f"{self._base_url}/chat/completions",
                    headers=headers,
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            raise LLMTimeoutError(f"{self._provider_name} API の応答がタイムアウトしました。") from exc
        except httpx.HTTPError as exc:
            raise LLMClientError(f"{self._provider_name} API への通信に失敗しました: {exc}") from exc

        if res.status_code >= 400:
            raise LLMClientError(f"{self._provider_name} API エラー ({res.status_code}): {res.text}")

        try:
            data = res.json()
            content = data["choices"][0]["message"]["content"]
            if isinstance(content, list):
                content = "".join(
                    part.get("text", "") for part in content if isinstance(part, dict)
                )
            cleaned = _strip_json_fences(content)
            return AIAnalyzeOutput.model_validate_json(cleaned)
        except Exception as exc:
            raise LLMClientError(f"{self._provider_name} レスポンスのパースに失敗しました: {exc}") from exc


class GeminiLLMClient(BaseLLMClient):
    """Google Gemini API（google-genai SDK）を用いたマルチモーダル実装"""

    def __init__(self, api_key: str, model: str, timeout_seconds: int = 45) -> None:
        if not api_key:
            raise ValueError(
                "GEMINI_API_KEY が設定されていません（モック動作させる場合は MOCK_MODE=true にしてください）。"
            )
        self._api_key = api_key
        self._model = model
        self._timeout_seconds = timeout_seconds

    def _call_sync(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        try:
            from google import genai
            from google.genai import types
        except ImportError as exc:
            raise LLMClientError("google-genai パッケージがインストールされていません。") from exc

        client = genai.Client(api_key=self._api_key)
        prompt = _build_user_prompt(instruction, categories)

        try:
            response = client.models.generate_content(
                model=self._model,
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                    prompt,
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=AIAnalyzeOutput,
                    temperature=0.1,
                ),
            )
            if response.parsed is not None and isinstance(response.parsed, AIAnalyzeOutput):
                return response.parsed
            if response.text:
                return AIAnalyzeOutput.model_validate_json(_strip_json_fences(response.text))
            raise LLMClientError("Gemini から空のレスポンスが返されました。")
        except LLMClientError:
            raise
        except Exception as exc:
            raise LLMClientError(f"Gemini API 呼び出し中にエラーが発生しました: {exc}") from exc

    async def analyze_waste(
        self,
        image_bytes: bytes,
        mime_type: str,
        instruction: str,
        categories: list[AICategoryDefinition],
    ) -> AIAnalyzeOutput:
        try:
            return await asyncio.wait_for(
                asyncio.to_thread(
                    self._call_sync, image_bytes, mime_type, instruction, categories
                ),
                timeout=self._timeout_seconds,
            )
        except asyncio.TimeoutError as exc:
            raise LLMTimeoutError("Gemini API の応答がタイムアウトしました。") from exc
