"""link home contributions to goals

Revision ID: 0027_home_contrib_goals
Revises: 0026_price_quote_metadata
"""

from alembic import op
import sqlalchemy as sa

revision = "0027_home_contrib_goals"
down_revision = "0026_price_quote_metadata"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "home_contributions",
        sa.Column(
            "goal_id",
            sa.Integer(),
            sa.ForeignKey("financial_goals.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index("ix_home_contributions_goal_id", "home_contributions", ["goal_id"])


def downgrade() -> None:
    op.drop_index("ix_home_contributions_goal_id", table_name="home_contributions")
    op.drop_column("home_contributions", "goal_id")

