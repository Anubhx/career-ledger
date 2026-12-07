from dataclasses import dataclass

from app.adapters.base import FieldClass


@dataclass(frozen=True)
class FieldPolicyRule:
    field_class: FieldClass
    auto_fill: bool
    requires_human: bool
    hard_stop: bool
    behaviour: str


FIELD_HANDLING_POLICY: dict[FieldClass, FieldPolicyRule] = {
    FieldClass.KNOWN_BASIC: FieldPolicyRule(
        field_class=FieldClass.KNOWN_BASIC,
        auto_fill=True,
        requires_human=False,
        hard_stop=False,
        behaviour="Fill from user-verified profile; show preview",
    ),
    FieldClass.RESUME_UPLOAD: FieldPolicyRule(
        field_class=FieldClass.RESUME_UPLOAD,
        auto_fill=True,
        requires_human=False,
        hard_stop=False,
        behaviour="Select approved job-specific resume; confirm file path and filename",
    ),
    FieldClass.SCREENING_QUESTION: FieldPolicyRule(
        field_class=FieldClass.SCREENING_QUESTION,
        auto_fill=True,  # Only when user_approved=True
        requires_human=True,
        hard_stop=False,
        behaviour="Draft answer with evidence references; require review",
    ),
    FieldClass.SALARY_NOTICE: FieldPolicyRule(
        field_class=FieldClass.SALARY_NOTICE,
        auto_fill=False,
        requires_human=True,
        hard_stop=False,
        behaviour="Use explicit user preferences; never infer",
    ),
    FieldClass.LEGAL_DECLARATION: FieldPolicyRule(
        field_class=FieldClass.LEGAL_DECLARATION,
        auto_fill=False,
        requires_human=True,
        hard_stop=False,
        behaviour="Ask user; do not guess or auto-attest",
    ),
    FieldClass.DEMOGRAPHIC: FieldPolicyRule(
        field_class=FieldClass.DEMOGRAPHIC,
        auto_fill=False,
        requires_human=True,
        hard_stop=False,
        behaviour="Default to user entry; never infer from profile",
    ),
    FieldClass.CAPTCHA_MFA: FieldPolicyRule(
        field_class=FieldClass.CAPTCHA_MFA,
        auto_fill=False,
        requires_human=True,
        hard_stop=True,
        behaviour="Stop and ask user to complete manually",
    ),
    FieldClass.SUBMIT: FieldPolicyRule(
        field_class=FieldClass.SUBMIT,
        auto_fill=False,
        requires_human=True,
        hard_stop=True,
        behaviour="Require explicit approval; capture confirmation only after success",
    ),
    FieldClass.UNKNOWN: FieldPolicyRule(
        field_class=FieldClass.UNKNOWN,
        auto_fill=False,
        requires_human=True,
        hard_stop=False,
        behaviour="Pause and hand off unrecognized field to user",
    ),
}


def classify_dom_field(
    name: str,
    label: str,
    input_type: str,
) -> FieldClass:
    combined = f"{name} {label} {input_type}".lower()

    if input_type == "submit" or "submit" in combined:
        return FieldClass.SUBMIT
    if any(
        kw in combined
        for kw in ("captcha", "recaptcha", "turnstile", "hcaptcha", "mfa", "otp", "2fa")
    ):
        return FieldClass.CAPTCHA_MFA
    if input_type == "file" or "resume" in combined or "cv" in combined:
        return FieldClass.RESUME_UPLOAD
    if any(kw in combined for kw in ("salary", "compensation", "notice", "pay", "expected_rate")):
        return FieldClass.SALARY_NOTICE
    if any(
        kw in combined
        for kw in (
            "work_auth",
            "authorized",
            "visa",
            "sponsorship",
            "legal",
            "felony",
            "certify",
            "terms",
        )
    ):
        return FieldClass.LEGAL_DECLARATION
    if any(
        kw in combined
        for kw in ("gender", "race", "ethnicity", "veteran", "disability", "demographic")
    ):
        return FieldClass.DEMOGRAPHIC
    if any(
        kw in combined
        for kw in (
            "full_name",
            "name",
            "email",
            "phone",
            "location",
            "city",
            "linkedin",
            "github",
            "website",
        )
    ):
        return FieldClass.KNOWN_BASIC
    if input_type == "textarea" or "question" in combined or "why" in combined:
        return FieldClass.SCREENING_QUESTION
    return FieldClass.UNKNOWN
