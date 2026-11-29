from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # App
    APP_NAME: str = "AgriAi - Raccolta in Campo"
    APP_ENV: str = "production"
    DEBUG: bool = False
    PORT: int = 8080

    # PostgreSQL Database
    POSTGRES_USER: str = "agriai_user"
    POSTGRES_PASSWORD: str = "agriai_secure_pass_2026"
    POSTGRES_HOST: str = "agriai-postgres"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "agriai_db"

    # Async Database URL
    DATABASE_URL: Optional[str] = None

    # Telegram Bot
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_POLLING_TIMEOUT: int = 30

    # Whisper Service
    WHISPER_SERVICE_URL: str = "http://agriai-whisper:8000"
    WHISPER_TIMEOUT_SECONDS: float = 60.0

    # Ollama Service
    OLLAMA_BASE_URL: str = "http://agriai-ollama:11434"
    OLLAMA_MODEL: str = "qwen2.5:14b"
    OLLAMA_TIMEOUT_SECONDS: float = 60.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    def get_database_url(self) -> str:
        if self.DATABASE_URL:
            return self.DATABASE_URL
        return (
            f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )


settings = Settings()
