import json
import time

import httpx

from app.core.config import settings

# Per-key cooldown state in memory (never stores or logs raw keys)
_KEY_COOLDOWN_UNTIL: dict[int, float] = {}
_DISABLED_KEYS: set[int] = set()


def call_gemini_json(
    prompt: str,
    timeout_seconds: float = 30.0,
) -> tuple[dict[str, object] | None, str | None]:
    """Call Gemini API with safe key rotation/cooldown; never logs raw keys."""
    keys = settings.configured_gemini_keys
    model = settings.gemini_model.strip()
    if not keys or not model:
        return None, None

    now = time.monotonic()
    for idx, key in enumerate(keys):
        if idx in _DISABLED_KEYS:
            continue
        if _KEY_COOLDOWN_UNTIL.get(idx, 0.0) > now:
            continue

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            with httpx.Client(timeout=timeout_seconds) as client:
                res = client.post(
                    url,
                    headers={"x-goog-api-key": key},
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "temperature": 0.2,
                        },
                    },
                )
            if res.status_code == 429:
                _KEY_COOLDOWN_UNTIL[idx] = time.monotonic() + 60.0
                continue
            if res.status_code in {401, 403}:
                _DISABLED_KEYS.add(idx)
                continue
            res.raise_for_status()
            data = res.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "{}")
            )
            parsed = json.loads(text)
            if isinstance(parsed, dict):
                return parsed, f"gemini:{model}"
        except Exception:
            continue

    return None, None
