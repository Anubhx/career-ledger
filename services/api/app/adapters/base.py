from abc import ABC, abstractmethod
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


class PolicyStatus(StrEnum):
    ALLOWED = "allowed"
    MANUAL_ONLY = "manual_only"
    DISABLED = "disabled"


class FieldClass(StrEnum):
    KNOWN_BASIC = "known_basic"
    RESUME_UPLOAD = "resume_upload"
    SCREENING_QUESTION = "screening_question"
    SALARY_NOTICE = "salary_notice"
    LEGAL_DECLARATION = "legal_declaration"
    DEMOGRAPHIC = "demographic"
    CAPTCHA_MFA = "captcha_mfa"
    SUBMIT = "submit"
    UNKNOWN = "unknown"


class FormField(BaseModel):
    name: str
    label: str
    field_type: str = "text"
    field_class: FieldClass = FieldClass.UNKNOWN
    required: bool = False


class FormSchema(BaseModel):
    url: str
    fields: list[FormField] = Field(default_factory=list)
    has_captcha_or_mfa: bool = False


class FillReport(BaseModel):
    filled_fields: list[str] = Field(default_factory=list)
    skipped_fields: list[str] = Field(default_factory=list)
    requires_human_fields: list[str] = Field(default_factory=list)
    handoff_required: bool = True


class Confirmation(BaseModel):
    confirmation_ref: str
    captured_at: str


class JobPortalAdapter(ABC):
    name: str = "base"
    terms_url: str = ""
    last_reviewed: str | None = None

    @abstractmethod
    def can_handle(self, url: str) -> bool: ...

    def policy_status(self) -> str:
        """Default every adapter to manual_only until a human verifies terms."""
        return PolicyStatus.MANUAL_ONLY.value

    @abstractmethod
    def inspect_application(self, page: Any) -> FormSchema: ...

    @abstractmethod
    def fill_safe_fields(self, page: Any, profile: Any, answers: Any) -> FillReport: ...

    def requires_human(self, field: FormField) -> bool:
        return field.field_class in {
            FieldClass.SALARY_NOTICE,
            FieldClass.LEGAL_DECLARATION,
            FieldClass.DEMOGRAPHIC,
            FieldClass.CAPTCHA_MFA,
            FieldClass.SUBMIT,
            FieldClass.UNKNOWN,
        }

    @abstractmethod
    def capture_confirmation(self, page: Any) -> Confirmation | None: ...
