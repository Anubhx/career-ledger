from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _utc_now() -> datetime:
    return datetime.now(UTC)


class ProfileVariant(Base):
    __tablename__ = "profile_variants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    target_titles_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    emphasis_json: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default='{"themes": [], "ordered_fact_ids": []}',
    )
    exclusions_json: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default='{"excluded_fact_ids": [], "excluded_categories": []}',
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utc_now,
        onupdate=_utc_now,
    )
