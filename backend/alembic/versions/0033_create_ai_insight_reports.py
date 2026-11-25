"""Create saved AI portfolio & spending insight reports.

Revision ID: 0033_create_ai_insight_reports
Revises: 0032_create_ai_research_reports
"""

from alembic import op
import sqlalchemy as sa

revision = "0033_create_ai_insight_reports"
down_revision = "0032_create_ai_research_reports"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ai_insight_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("model_id", sa.String(length=100), nullable=False),
        sa.Column("prompt_version", sa.String(length=30), nullable=False),
        sa.Column("context_snapshot", sa.JSON(), nullable=False),
        sa.Column("content", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_ai_insight_reports_id"), "ai_insight_reports", ["id"], unique=False)
    op.create_index(op.f("ix_ai_insight_reports_created_at"), "ai_insight_reports", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_ai_insight_reports_created_at"), table_name="ai_insight_reports")
    op.drop_index(op.f("ix_ai_insight_reports_id"), table_name="ai_insight_reports")
    op.drop_table("ai_insight_reports")
