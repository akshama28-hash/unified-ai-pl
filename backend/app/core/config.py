from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    project_name: str = "Unified AI Platform"
    api_v1_prefix: str = "/api/v1"
    backend_cors_origins: list[AnyHttpUrl] | list[str] = ["http://localhost:5173"]

    database_url: str = "postgresql+asyncpg://platform:platform@localhost:5432/platform"
    sync_database_url: str = "postgresql+psycopg://platform:platform@localhost:5432/platform"
    redis_url: str = "redis://localhost:6379/0"

    jwt_secret_key: str = "change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 14

    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"
    openai_embedding_model: str = "text-embedding-3-small"

    confluence_mcp_url: str = "http://localhost:8101"
    jira_mcp_url: str = "http://localhost:8102"
    mcp_server_url: str = "http://localhost:8001"
    jira_base_url: str = ""
    mcp_timeout_seconds: int = 15
    mcp_max_retries: int = 2

    seed_admin_email: str = "admin@example.com"
    seed_admin_password: str = "ChangeMe123!"

    @field_validator("backend_cors_origins", mode="before")
    @classmethod
    def parse_cors(cls, value: Any) -> Any:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

