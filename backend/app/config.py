from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    mock_mode: bool = False
    llm_provider: str = "nebius"

    # PostgreSQL 接続先（空の場合は docs/reference/nakano/ から直接読み込み）
    database_url: str = ""
    default_region_id: str = "JP-131148"

    # Nebius Token Factory（ハッカソン推奨・OpenAI互換）
    nebius_api_key: str = ""
    nebius_model: str = "zai-org/GLM-5.3-Flash"
    nebius_base_url: str = "https://api.tokenfactory.nebius.com/v1"

    # Gemini API（代替・開発検証用）
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash"

    # OpenAI / その他 OpenAI互換API
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_base_url: str = "https://api.openai.com/v1"

    cors_origins: str = "*"

    max_image_size_mb: int = 10
    max_image_dimension: int = 1024
    llm_timeout_seconds: int = 45

    reference_dir: Path = REPO_ROOT / "docs" / "reference" / "nakano"

    @property
    def cors_origins_list(self) -> list[str]:
        raw = self.cors_origins.strip()
        if raw == "*":
            return ["*"]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]

    @property
    def max_image_size_bytes(self) -> int:
        return self.max_image_size_mb * 1024 * 1024


settings = Settings()
