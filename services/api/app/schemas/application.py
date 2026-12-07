from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AnswerFieldClass = Literal[
    "screening_question",
    "salary_notice",
    "legal_declaration",
    "demographic",
]


class EvidenceRef(BaseModel):
    fact_id: int
    canonical_key: str
    value: str
    source_path: str


class QuestionDraftIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=2)
    field_class: AnswerFieldClass | None = None


class ApplicationCreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_id: int
    resume_id: int | None = None
    questions: list[QuestionDraftIn] = Field(min_length=1)


class ApplicationAnswerOut(BaseModel):
    id: int
    application_id: int
    question: str
    field_class: AnswerFieldClass
    answer: str
    evidence_refs: list[EvidenceRef]
    user_approved: bool
    created_at: datetime
    updated_at: datetime


class ApplicationAnswerUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str | None = None
    user_approved: bool | None = None


class ApplicationOut(BaseModel):
    id: int
    job_id: int
    resume_id: int | None
    status: str
    submitted_at: datetime | None
    confirmation_ref: str | None
    answers: list[ApplicationAnswerOut]
    all_answers_approved: bool
    created_at: datetime
    updated_at: datetime


class ApplicationSubmitIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirmation_ref: str = Field(min_length=1, max_length=255)
