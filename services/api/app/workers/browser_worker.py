import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.adapters.base import Confirmation, FillReport, FormSchema, PolicyStatus
from app.adapters.portals.local_mock_portal import LocalMockPortalAdapter
from app.adapters.registry import select_adapter_for_url
from app.core.config import REPO_ROOT
from app.models.automation import AutomationRun
from app.models.career import AuditEvent

DEFAULT_BROWSER_PROFILE_DIR = REPO_ROOT / "data" / "browser-profile"


class BrowserFillResult(BaseModel):
    run_id: int
    adapter: str
    policy_status: str
    result: str
    error_code: str | None = None
    form_schema: FormSchema | None = None
    fill_report: FillReport | None = None
    confirmation: Confirmation | None = None
    handoff_required: bool = True
    notes: list[str] = Field(default_factory=list)


def run_browser_fill(
    db: Session,
    url: str,
    profile: dict[str, str],
    answers: dict[str, dict[str, Any]],
    submit_approved: bool = False,
    headless: bool = True,
    user_data_dir: Path | None = None,
) -> BrowserFillResult:
    """Inspect, classify, and safely fill an application form using a dedicated Chromium profile."""
    profile_dir = user_data_dir or DEFAULT_BROWSER_PROFILE_DIR
    profile_dir.mkdir(parents=True, exist_ok=True)

    mock_adapter = LocalMockPortalAdapter()
    adapter = mock_adapter if mock_adapter.can_handle(url) else select_adapter_for_url(url)
    policy = adapter.policy_status()

    run = AutomationRun(
        adapter=adapter.name,
        policy_status=policy,
        result="running",
    )
    db.add(run)
    db.flush()

    if policy != PolicyStatus.ALLOWED.value:
        run.ended_at = datetime.now(UTC)
        run.result = "manual_handoff"
        run.error_code = "POLICY_MANUAL_ONLY"
        db.commit()
        return BrowserFillResult(
            run_id=run.id,
            adapter=adapter.name,
            policy_status=policy,
            result=run.result,
            error_code=run.error_code,
            handoff_required=True,
            notes=[f"Adapter '{adapter.name}' has policy_status='{policy}'. Handing off to human."],
        )

    notes: list[str] = []
    with sync_playwright() as p:
        context = p.chromium.launch_persistent_context(
            user_data_dir=str(profile_dir),
            headless=headless,
            accept_downloads=True,
        )
        try:
            page = context.pages[0] if context.pages else context.new_page()
            page.goto(url, wait_until="domcontentloaded")

            # 1. Inspect & classify before any fill attempt
            schema = adapter.inspect_application(page)
            if schema.has_captcha_or_mfa:
                run.ended_at = datetime.now(UTC)
                run.result = "captcha_mfa_handoff"
                run.error_code = "CAPTCHA_OR_MFA"
                db.add(
                    AuditEvent(
                        actor="worker",
                        action="browser_handoff",
                        entity_type="automation_run",
                        entity_id=str(run.id),
                        metadata_json=json.dumps({"reason": "CAPTCHA_OR_MFA", "url": url}),
                    )
                )
                db.commit()
                return BrowserFillResult(
                    run_id=run.id,
                    adapter=adapter.name,
                    policy_status=policy,
                    result=run.result,
                    error_code=run.error_code,
                    form_schema=schema,
                    handoff_required=True,
                    notes=["CAPTCHA or MFA detected. Hard stop — complete manually."],
                )

            # 2. Fill ONLY safe, permitted fields
            report = adapter.fill_safe_fields(page, profile, answers)
            confirmation: Confirmation | None = None

            # 3. Never submit without a separate, explicit approval step
            if submit_approved:
                submit_btn = page.locator('button[type="submit"], input[type="submit"]').first
                if submit_btn.count() > 0:
                    submit_btn.click()
                    page.wait_for_timeout(150)
                    confirmation = adapter.capture_confirmation(page)
                    if confirmation is None:
                        notes.append(
                            "Submit clicked with explicit approval, but no confirmation "
                            "captured (check validation errors)."
                        )
            else:
                notes.append("Paused before submit: separate explicit approval required.")

            run.ended_at = datetime.now(UTC)
            run.result = "submitted" if confirmation else "filled_awaiting_approval"
            db.add(
                AuditEvent(
                    actor="worker",
                    action="browser_run_completed",
                    entity_type="automation_run",
                    entity_id=str(run.id),
                    metadata_json=json.dumps(
                        {
                            "result": run.result,
                            "filled_count": len(report.filled_fields),
                            "requires_human": report.requires_human_fields,
                        }
                    ),
                )
            )
            db.commit()
            return BrowserFillResult(
                run_id=run.id,
                adapter=adapter.name,
                policy_status=policy,
                result=run.result,
                form_schema=schema,
                fill_report=report,
                confirmation=confirmation,
                handoff_required=report.handoff_required or not submit_approved,
                notes=notes,
            )
        finally:
            context.close()
