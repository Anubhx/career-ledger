from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.career import CareerFactOut


class EmphasisConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    themes: list[str] = Field(default_factory=list)
    ordered_fact_ids: list[int] = Field(default_factory=list)


class ExclusionsConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    excluded_fact_ids: list[int] = Field(default_factory=list)
    excluded_categories: list[str] = Field(default_factory=list)


class ProfileVariantOut(BaseModel):
    id: int
    name: str
    target_titles: list[str]
    emphasis: EmphasisConfig
    exclusions: ExclusionsConfig
    version: int
    created_at: datetime
    updated_at: datetime


class ProfileVariantCreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=128)
    target_titles: list[str] = Field(default_factory=list)
    emphasis: EmphasisConfig = Field(default_factory=EmphasisConfig)
    exclusions: ExclusionsConfig = Field(default_factory=ExclusionsConfig)


class ProfileVariantUpdateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=128)
    target_titles: list[str] | None = None
    emphasis: EmphasisConfig | None = None
    exclusions: ExclusionsConfig | None = None


class ProfileResolvedFactsOut(BaseModel):
    variant: ProfileVariantOut
    facts: list[CareerFactOut]
