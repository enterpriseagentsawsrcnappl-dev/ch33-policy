"""Runtime settings, read from environment variables (prefix POLICY_, 12-factor)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="POLICY_", extra="ignore")

    database_url: str | None = None  # None: in-memory store (tests, local demo)
    opa_url: str = "http://localhost:8181"
    opa_timeout_s: float = 1.0  # bounded per attempt
    opa_retries: int = 1  # retries on transport errors only; bad answers are never retried
    opa_decision_path: str = "/v1/data/platform/authz/result"
    cloudwatch_log_group: str | None = None  # set to send decision logs to CloudWatch Logs
    cloudwatch_log_stream: str = "policy-decisions"
    aws_region: str = "us-east-1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
