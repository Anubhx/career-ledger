from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

VerifiedStatusLiteral = Literal[
    "imported",
    "needs_review",
    "user_verified",
    "rejected",
    "stale",
]

MappingStatusLiteral = Literal[
    "mapped",
    "unresolved",
    "conflict",
    "duplicate",
]


class CareerFactOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: str
    canonical_key: str
    value: str
    source_path: str
    verified_status: str
    conflict_group_id: str | None
    created_at: datetime
    updated_at: datetime


class AuditEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    actor: str
    action: str
    entity_type: str
    entity_id: str
    timestamp: datetime
    metadata_json: str


class FactDetailOut(BaseModel):
    fact: CareerFactOut
    audit_events: list[AuditEventOut]
    conflicts: list[CareerFactOut]


class FactsListOut(BaseModel):
    items: list[CareerFactOut]
    counts: dict[str, int]
    conflict_count: int


class FactUpdateIn(BaseModel):
    value: str | None = None
    category: str | None = None
    canonical_key: str | None = None
    verified_status: VerifiedStatusLiteral | None = None
    reason: str | None = None


class BulkVerifyIn(BaseModel):
    from_status: VerifiedStatusLiteral = "imported"
    to_status: VerifiedStatusLiteral = "user_verified"
    category: str | None = None
    reason: str = "User bulk-verified imported facts"


class BulkVerifyOut(BaseModel):
    updated_count: int


class ConflictResolveIn(BaseModel):
    verified_fact_ids: list[int] = Field(default_factory=list)
    rejected_fact_ids: list[int] = Field(default_factory=list)
    reason: str = "User resolved conflicting source values"


class MappingPreviewItem(BaseModel):
    source_path: str
    value: str
    category: str | None
    canonical_key: str | None
    mapping_status: MappingStatusLiteral
    existing_fact_id: int | None = None
    existing_value: str | None = None
    conflict_reason: str | None = None


class ImportPreviewOut(BaseModel):
    staged_file: str
    sha256: str
    total_fields: int
    mapped_count: int
    unresolved_count: int
    conflict_count: int
    duplicate_count: int
    items: list[MappingPreviewItem]


class CommitMappingDecision(BaseModel):
    source_path: str
    value: str
    category: str | None = None
    canonical_key: str | None = None
    action: Literal["commit", "skip"] = "commit"


class ImportCommitIn(BaseModel):
    staged_file: str
    decisions: list[CommitMappingDecision]


class ImportCommitOut(BaseModel):
    created_count: int
    conflict_count: int
    skipped_count: int
    created_facts: list[CareerFactOut]
