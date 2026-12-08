from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ParsedJobDescription(BaseModel):
    title: str | None = None
    seniority: str | None = None
    location: str | None = None
    responsibilities: list[str] = Field(default_factory=list)
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)


class ResumeClaimItem(BaseModel):
    text: str
    group: str | None = None
    source_fact_ids: list[int] = Field(default_factory=list)
    source_paths: list[str] = Field(default_factory=list)


class ExperienceSection(BaseModel):
    company: str
    role: str
    start_date: str | None = None
    end_date: str | None = None
    location: str | None = None
    bullets: list[ResumeClaimItem] = Field(default_factory=list)
    source_fact_ids: list[int] = Field(default_factory=list)
    source_paths: list[str] = Field(default_factory=list)


class ProjectSection(BaseModel):
    name: str
    description: str | None = None
    url: str | None = None
    keywords: list[str] = Field(default_factory=list)
    bullets: list[ResumeClaimItem] = Field(default_factory=list)
    source_fact_ids: list[int] = Field(default_factory=list)
    source_paths: list[str] = Field(default_factory=list)


class EducationSection(BaseModel):
    institution: str
    degree: str | None = None
    field: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    source_fact_ids: list[int] = Field(default_factory=list)
    source_paths: list[str] = Field(default_factory=list)


class ResumeHeader(BaseModel):
    name: str
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    website: str | None = None
    linkedin: str | None = None
    github: str | None = None
    source_fact_ids: list[int] = Field(default_factory=list)


class StructuredResumePlan(BaseModel):
    header: ResumeHeader
    summary: ResumeClaimItem | None = None
    skills: list[ResumeClaimItem] = Field(default_factory=list)
    experience: list[ExperienceSection] = Field(default_factory=list)
    projects: list[ProjectSection] = Field(default_factory=list)
    education: list[EducationSection] = Field(default_factory=list)
    certifications: list[ResumeClaimItem] = Field(default_factory=list)


class ClaimValidationReport(BaseModel):
    passed: bool
    errors: list[str] = Field(default_factory=list)
    checked_claims: int = 0
    traced_fact_ids: list[int] = Field(default_factory=list)


class PdfTextCheckReport(BaseModel):
    passed: bool
    page_count: int = 0
    missing_tokens: list[str] = Field(default_factory=list)
    extracted_char_count: int = 0


class ResumeGenerateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    variant_id: int
    job_description: str = Field(min_length=10)
    company_name: str | None = None
    formats: list[Literal["docx", "pdf"]] = ["docx", "pdf"]
    use_ai_rewrite: bool = False


class ResumeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    variant_id: int
    job_id: int | None
    file_path: str
    format: str
    checksum: str
    version: int
    model_used: str
    prompt_version: str
    provenance_json: str
    generated_at: datetime


class ResumeGenerateOut(BaseModel):
    parsed_jd: ParsedJobDescription
    plan: StructuredResumePlan
    validation: ClaimValidationReport
    pdf_check: PdfTextCheckReport | None = None
    resumes: list[ResumeOut]
