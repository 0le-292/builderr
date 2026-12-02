from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "Worldbuilding API"
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/worldbuilding"
    API_V1_STR: str = "/api/v1"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

settings = Settings()
