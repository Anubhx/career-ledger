from typing import Any
from urllib.parse import urlparse

from app.adapters.base import (
    Confirmation,
    FillReport,
    FormSchema,
    JobPortalAdapter,
)


class ManualUrlAdapter(JobPortalAdapter):
    """Manual URL import adapter — works with zero platform integration."""

    name = "manual_url"
    terms_url = ""

    def can_handle(self, url: str) -> bool:
        parsed = urlparse(url.strip())
        return parsed.scheme in {"http", "https"} and bool(parsed.netloc)

    def inspect_application(self, page: Any) -> FormSchema:
        return FormSchema(url="", fields=[], has_captcha_or_mfa=False)

    def fill_safe_fields(self, page: Any, profile: Any, answers: Any) -> FillReport:
        return FillReport(handoff_required=True)

    def capture_confirmation(self, page: Any) -> Confirmation | None:
        return None
