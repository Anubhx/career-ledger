import os
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_parents = Path(__file__).resolve().parents
# DATA_ROOT moves every data path, for hosts where the code folder is read-only.
REPO_ROOT = Path(os.environ.get("DATA_ROOT") or _parents[min(4, len(_parents) - 1)])


def _resolve_database_url(raw_url: str) -> str:
    if raw_url.startswith("sqlite:///./"):
        rel_path = raw_url.removeprefix("sqlite:///./")
        abs_path = (REPO_ROOT / rel_path).resolve()
        abs_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{abs_path}"
    return raw_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(REPO_ROOT / ".env.local")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    api_host: str = "127.0.0.1"
    api_port: int = 8000
    web_port: int = 3000
    demo_mode: bool = False
    # Extra web addresses allowed to call the API, comma separated.
    web_origins: str = ""
    # Host names the API answers to. Anything else is refused, which stops DNS rebinding.
    allowed_hosts: str = "127.0.0.1,localhost"
    database_url: str = "sqlite:///./data/career_ledger.db"
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = ""
    gemini_api_key: str = ""
    gemini_api_keys: str = ""
    gemini_api_key1: str = ""
    gemini_api_key2: str = ""
    gemini_api_key3: str = ""
    gemini_api_key4: str = ""
    gemini_model: str = ""

    @property
    def resolved_database_url(self) -> str:
        return _resolve_database_url(self.database_url)

    @property
    def configured_gemini_keys(self) -> list[str]:
        keys = [k.strip() for k in self.gemini_api_keys.split(",") if k.strip()]
        for single in (
            self.gemini_api_key,
            self.gemini_api_key1,
            self.gemini_api_key2,
            self.gemini_api_key3,
            self.gemini_api_key4,
        ):
            val = single.strip()
            if val and val not in keys:
                keys.append(val)
        return keys


settings = Settings()
