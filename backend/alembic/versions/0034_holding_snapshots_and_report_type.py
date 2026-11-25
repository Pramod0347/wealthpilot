"""Per-holding daily snapshots and typed AI insight reports.

Revision ID: 0034_holding_snapshots
Revises: 0033_create_ai_insight_reports
"""

from alembic import op
import sqlalchemy as sa

revision = "0034_holding_snapshots"
down_revision = "0033_create_ai_insight_reports"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "holding_snapshots",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("holding_id", sa.Integer(), sa.ForeignKey("holdings.id", ondelete="CASCADE"), nullable=False),
        sa.Column("snapshot_date", sa.Date(), nullable=False),
        sa.Column("quantity", sa.Numeric(18, 4), nullable=False),
        sa.Column("price", sa.Numeric(18, 4), nullable=False),
        sa.Column("fx_rate_to_inr", sa.Numeric(18, 4), nullable=False, server_default="1"),
        sa.Column("invested_inr", sa.Numeric(18, 2), nullable=False),
        sa.Column("value_inr", sa.Numeric(18, 2), nullable=False),
        sa.Column("source", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("holding_id", "snapshot_date", name="uq_holding_snapshots_holding_date"),
        sa.CheckConstraint("source IN ('backfill', 'estimated', 'live')", name="ck_holding_snapshots_source"),
    )
    op.create_index("ix_holding_snapshots_snapshot_date", "holding_snapshots", ["snapshot_date"])

    op.add_column(
        "ai_insight_reports",
        sa.Column("report_type", sa.String(length=32), nullable=False, server_default="portfolio"),
    )
    op.create_index(
        "ix_ai_insight_reports_type_created", "ai_insight_reports", ["report_type", "created_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_ai_insight_reports_type_created", table_name="ai_insight_reports")
    op.drop_column("ai_insight_reports", "report_type")
    op.drop_index("ix_holding_snapshots_snapshot_date", table_name="holding_snapshots")
    op.drop_table("holding_snapshots")
