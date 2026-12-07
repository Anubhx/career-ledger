from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MatchWeights(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skills: float = Field(default=0.30, ge=0.0, le=1.0)
    responsibilities: float = Field(default=0.25, ge=0.0, le=1.0)
    experience_fit: float = Field(default=0.20, ge=0.0, le=1.0)
    location_mode: float = Field(default=0.10, ge=0.0, le=1.0)
    domain_relevance: float = Field(default=0.10, ge=0.0, le=1.0)
    compensation: float = Field(default=0.05, ge=0.0, le=1.0)

    @model_validator(mode="after")
    def _check_sum(self) -> "MatchWeights":
        total = (
            self.skills
            + self.responsibilities
            + self.experience_fit
            + self.location_mode
            + self.domain_relevance
            + self.compensation
        )
        if abs(total - 1.0) > 0.01:
            raise ValueError(f"Match weights must sum to 1.0 (got {total:.3f}).")
        return self


class EligibilityGatesConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    allowed_locations: list[str] = Field(default_factory=list)
    work_authorized: bool | None = None
    require_mandatory_degree: bool = False
    allowed_seniorities: list[str] = Field(default_factory=list)
    non_negotiable_skills: list[str] = Field(default_factory=list)


class EligibilityGateResult(BaseModel):
    gate: str
    passed: bool
    reason: str


class MatchedEvidenceItem(BaseModel):
    fact_id: int
    canonical_key: str
    value: str
    source_path: str
    matched_term: str


class FitComponentScore(BaseModel):
    dimension: str
    weight: float
    raw_score: float
    weighted_contribution: float
    summary: str


class MatchExplanation(BaseModel):
    gates: list[EligibilityGateResult]
    components: list[FitComponentScore]
    weights: MatchWeights
    matched_evidence: list[MatchedEvidenceItem]
    missing_requirements: list[str]
    assumptions: list[str]
    completeness_notes: list[str]


class MatchScoreIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_id: int
    profile_id: int
    weights: MatchWeights = Field(default_factory=MatchWeights)
    gates: EligibilityGatesConfig = Field(default_factory=EligibilityGatesConfig)
    compensation_met: bool | None = None


class JobMatchOut(BaseModel):
    id: int
    job_id: int
    profile_id: int
    eligible: bool
    score: float
    confidence: float
    confidence_label: Literal["High", "Medium", "Low"]
    explanation: MatchExplanation
    scored_at: datetime
