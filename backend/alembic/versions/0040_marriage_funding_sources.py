"""Split the marriage plan's saved amount into father's contribution and linked sources.

Revision ID: 0040_marriage_funding_sources
Revises: 0039_goal_client_request_id
"""

from alembic import op
import sqlalchemy as sa

revision = "0040_marriage_funding_sources"
down_revision = "0039_goal_client_request_id"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "marriage_plans",
        sa.Column("father_contribution", sa.Numeric(18, 2), nullable=False, server_default="0"),
    )
    # Keep everything saved so far; the user moves their own share to linked sources.
    op.execute("UPDATE marriage_plans SET father_contribution = saved_amount")
    op.drop_column("marriage_plans", "saved_amount")

    op.create_table(
        "marriage_funding_sources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "marriage_plan_id",
            sa.Integer(),
            sa.ForeignKey("marriage_plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("source_type", sa.String(length=16), nullable=False),
        sa.Column("source_id", sa.Integer(), nullable=False),
        sa.Column("mode", sa.String(length=8), nullable=False, server_default="full"),
        sa.Column("fixed_amount", sa.Numeric(18, 2), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint(
            "source_type IN ('bank_account', 'fixed_savings', 'holding')",
            name="ck_marriage_funding_sources_source_type",
        ),
        sa.CheckConstraint("mode IN ('full', 'fixed')", name="ck_marriage_funding_sources_mode"),
        sa.UniqueConstraint(
            "marriage_plan_id", "source_type", "source_id", name="uq_marriage_funding_sources_source"
        ),
    )
    op.create_index("ix_marriage_funding_sources_id", "marriage_funding_sources", ["id"])
    op.create_index(
        "ix_marriage_funding_sources_marriage_plan_id", "marriage_funding_sources", ["marriage_plan_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_marriage_funding_sources_marriage_plan_id", table_name="marriage_funding_sources")
    op.drop_index("ix_marriage_funding_sources_id", table_name="marriage_funding_sources")
    op.drop_table("marriage_funding_sources")
    op.add_column(
        "marriage_plans",
        sa.Column("saved_amount", sa.Numeric(18, 2), nullable=False, server_default="0"),
    )
    # Linked sources are live values and cannot be restored as a fixed number.
    op.execute("UPDATE marriage_plans SET saved_amount = father_contribution")
    op.drop_column("marriage_plans", "father_contribution")
