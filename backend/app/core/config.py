from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/trading"
    REDIS_URL: str = "redis://localhost:6379"
    JWT_SECRET: str = "super_secret_trading_key_change_in_production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRY_HOURS: int = 24

    class Config:
        env_file = ".env"

settings = Settings()
