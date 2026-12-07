from datetime import datetime
from typing import Any
from urllib.parse import urlparse

from app.adapters.base import (
    Confirmation,
    FillReport,
    FormSchema,
    JobPortalAdapter,
)


class GreenhouseFeedAdapter(JobPortalAdapter):
    """Official Greenhouse public job-board JSON feed adapter (defaults to manual_only)."""

    name = "greenhouse_feed"
    terms_url = "https://developers.greenhouse.io/job-board.html"

    def can_handle(self, url: str) -> bool:
        parsed = urlparse(url.strip())
        host = parsed.netloc.lower()
        return parsed.scheme in {"http", "https"} and ("greenhouse.io" in host)

    @staticmethod
    def normalize_feed_item(
        item: dict[str, Any],
        company_fallback: str = "Unknown",
    ) -> dict[str, Any]:
        loc = item.get("location")
        loc_name = (
            str(loc.get("name", "")).strip() if isinstance(loc, dict) else str(loc or "").strip()
        )
        updated = item.get("updated_at") or item.get("first_published")
        posted_at = None
        if isinstance(updated, str) and updated.strip():
            try:
                posted_at = datetime.fromisoformat(updated.replace("Z", "+00:00"))
            except ValueError:
                posted_at = None

        return {
            "url": str(item.get("absolute_url") or ""),
            "source_job_id": str(item.get("id")) if item.get("id") is not None else None,
            "company": str(item.get("company_name") or company_fallback),
            "title": str(item.get("title") or "Untitled Role"),
            "location": loc_name,
            "description": str(item.get("content") or ""),
            "posted_at": posted_at,
        }

    def inspect_application(self, page: Any) -> FormSchema:
        return FormSchema(url="", fields=[], has_captcha_or_mfa=False)

    def fill_safe_fields(self, page: Any, profile: Any, answers: Any) -> FillReport:
        return FillReport(handoff_required=True)

    def capture_confirmation(self, page: Any) -> Confirmation | None:
        return None
