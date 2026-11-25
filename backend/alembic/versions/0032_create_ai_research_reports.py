"""Create saved public-asset AI research reports.

Revision ID: 0032_create_ai_research_reports
Revises: 0031_fix_icici_scheme
"""

from alembic import op
import sqlalchemy as sa

revision = "0032_create_ai_research_reports"
down_revision = "0031_fix_icici_scheme"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ai_research_reports",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("symbol", sa.String(length=50), nullable=False),
        sa.Column("company_name", sa.String(length=150), nullable=False),
        sa.Column("asset_type", sa.String(length=20), nullable=False),
        sa.Column("model_id", sa.String(length=100), nullable=False),
        sa.Column("prompt_version", sa.String(length=30), nullable=False),
        sa.Column("evidence_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("evidence_snapshot", sa.JSON(), nullable=False),
        sa.Column("report", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_ai_research_reports_id"), "ai_research_reports", ["id"], unique=False)
    op.create_index(op.f("ix_ai_research_reports_symbol"), "ai_research_reports", ["symbol"], unique=False)
    op.create_index(
        op.f("ix_ai_research_reports_evidence_fingerprint"),
        "ai_research_reports",
        ["evidence_fingerprint"],
        unique=False,
    )
    op.create_index(op.f("ix_ai_research_reports_created_at"), "ai_research_reports", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_ai_research_reports_created_at"), table_name="ai_research_reports")
    op.drop_index(op.f("ix_ai_research_reports_evidence_fingerprint"), table_name="ai_research_reports")
    op.drop_index(op.f("ix_ai_research_reports_symbol"), table_name="ai_research_reports")
    op.drop_index(op.f("ix_ai_research_reports_id"), table_name="ai_research_reports")
    op.drop_table("ai_research_reports")
