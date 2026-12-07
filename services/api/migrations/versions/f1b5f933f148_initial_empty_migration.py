"""initial empty migration

Revision ID: f1b5f933f148
Revises:
Create Date: 2026-12-07 23:45:38.557631

"""

from collections.abc import Sequence

# revision identifiers, used by Alembic.
revision: str = "f1b5f933f148"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
