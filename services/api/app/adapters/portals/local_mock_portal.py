from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse

from app.adapters.base import (
    Confirmation,
    FieldClass,
    FillReport,
    FormField,
    FormSchema,
    JobPortalAdapter,
    PolicyStatus,
)
from app.adapters.portals.field_policy import (
    FIELD_HANDLING_POLICY,
    classify_dom_field,
)


class LocalMockPortalAdapter(JobPortalAdapter):
    """Portal adapter for local mock-form test fixtures only."""

    name = "local_mock_portal"
    terms_url = "local://mock-fixtures"

    def can_handle(self, url: str) -> bool:
        parsed = urlparse(url.strip())
        return parsed.scheme == "file" or parsed.netloc.startswith("127.0.0.1")

    def policy_status(self) -> str:
        return PolicyStatus.ALLOWED.value

    def inspect_application(self, page: Any) -> FormSchema:
        raw_fields = page.evaluate(
            """() => {
                const out = [];
                const els = document.querySelectorAll(
                    'input, textarea, select, button[type="submit"]'
                );
                for (const el of els) {
                    const id = el.id || '';
                    const name = el.getAttribute('name') || id || '';
                    const labelEl = id ? document.querySelector(`label[for="${id}"]`) : null;
                    const fallbackLabel = el.getAttribute('aria-label') || name;
                    const label = labelEl ? labelEl.textContent.trim() : fallbackLabel;
                    const inputType = el.tagName.toLowerCase() === 'textarea'
                        ? 'textarea'
                        : (el.tagName.toLowerCase() === 'select'
                            ? 'select'
                            : (el.getAttribute('type') || 'text').toLowerCase());
                    out.push({
                        name,
                        label,
                        inputType,
                        required: el.hasAttribute('required')
                    });
                }
                const hasCaptcha = Boolean(
                    document.querySelector(
                        '[data-captcha], .g-recaptcha, .h-captcha, #captcha-challenge'
                    )
                );
                return { fields: out, hasCaptcha };
            }"""
        )
        fields: list[FormField] = []
        for item in raw_fields.get("fields", []):
            fclass = classify_dom_field(
                str(item.get("name", "")),
                str(item.get("label", "")),
                str(item.get("inputType", "text")),
            )
            fields.append(
                FormField(
                    name=str(item.get("name", "")),
                    label=str(item.get("label", "")),
                    field_type=str(item.get("inputType", "text")),
                    field_class=fclass,
                    required=bool(item.get("required", False)),
                )
            )
        return FormSchema(
            url=str(page.url),
            fields=fields,
            has_captcha_or_mfa=bool(raw_fields.get("hasCaptcha", False)),
        )

    def fill_safe_fields(
        self,
        page: Any,
        profile: dict[str, str],
        answers: dict[str, dict[str, Any]],
    ) -> FillReport:
        schema = self.inspect_application(page)
        filled: list[str] = []
        skipped: list[str] = []
        requires_human: list[str] = []

        if schema.has_captcha_or_mfa:
            return FillReport(
                filled_fields=[],
                skipped_fields=[f.name for f in schema.fields],
                requires_human_fields=["captcha_or_mfa"],
                handoff_required=True,
            )

        for field in schema.fields:
            rule = FIELD_HANDLING_POLICY[field.field_class]
            if rule.hard_stop or not rule.auto_fill:
                skipped.append(field.name)
                if rule.requires_human:
                    requires_human.append(field.name)
                continue

            selector = f'[name="{field.name}"], #{field.name}'
            locator = page.locator(selector).first

            if field.field_class == FieldClass.KNOWN_BASIC:
                val = profile.get(field.name, "")
                if val:
                    if field.field_type == "select":
                        locator.select_option(val)
                    else:
                        locator.fill(val)
                    filled.append(field.name)
                else:
                    skipped.append(field.name)
            elif field.field_class == FieldClass.RESUME_UPLOAD:
                resume_path = profile.get("resume_path", "")
                if resume_path:
                    locator.set_input_files(resume_path)
                    filled.append(field.name)
                else:
                    skipped.append(field.name)
                    requires_human.append(field.name)
            elif field.field_class == FieldClass.SCREENING_QUESTION:
                ans_obj = answers.get(field.name)
                if ans_obj and ans_obj.get("user_approved") and ans_obj.get("answer"):
                    locator.fill(str(ans_obj["answer"]))
                    filled.append(field.name)
                else:
                    skipped.append(field.name)
                    requires_human.append(field.name)

        return FillReport(
            filled_fields=filled,
            skipped_fields=skipped,
            requires_human_fields=requires_human,
            handoff_required=len(requires_human) > 0,
        )

    def capture_confirmation(self, page: Any) -> Confirmation | None:
        el = page.locator("[data-confirmation-ref]").first
        if el.count() == 0 or not el.is_visible():
            return None
        ref = el.get_attribute("data-confirmation-ref")
        if not ref:
            return None
        return Confirmation(
            confirmation_ref=ref.strip(),
            captured_at=datetime.now(UTC).isoformat(),
        )
