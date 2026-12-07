from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

JobStatusLiteral = Literal[
    "DISCOVERED",
    "PARSED",
    "SCORED",
    "SAVED",
    "DISMISSED",
    "PREPARING",
    "READY_FOR_REVIEW",
    "USER_SUBMITTED",
    "APPLIED",
    "INTERVIEW",
    "REJECTED",
    "WITHDRAWN",
    "OFFER",
    "EXPIRED",
    "DUPLICATE",
]


class JobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    canonical_url: str
    source: str
    source_job_id: str | None
    company: str
    title: str
    location: str
    description: str
    posted_at: datetime | None
    status: str
    canonical_job_id: int | None
    dedupe_key: str
    status_reason: str | None
    last_refreshed_at: datetime | None
    expires_at: datetime | None
    created_at: datetime
    updated_at: datetime


class ManualJobImportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str = Field(min_length=8)
    company: str = Field(min_length=1, max_length=255)
    title: str = Field(min_length=1, max_length=255)
    location: str = ""
    description: str = ""
    source_job_id: str | None = None
    posted_at: datetime | None = None
    expires_at: datetime | None = None


class FeedJobImportIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    adapter: Literal["greenhouse_feed"] = "greenhouse_feed"
    company_fallback: str = "Unknown"
    items: list[dict[str, object]] = Field(default_factory=list)


class JobImportResultOut(BaseModel):
    job: JobOut
    deduplicated: bool
    matched_by: str | None = None


class JobStatusUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: JobStatusLiteral
    reason: str | None = None


class JobRefreshIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mark_expired: bool = False
    reason: str | None = None


class JobDetailOut(BaseModel):
    job: JobOut
    duplicates: list[JobOut]
    canonical_job: JobOut | None = None


class AdapterInfoOut(BaseModel):
    name: str
    policy_status: str
    terms_url: str
