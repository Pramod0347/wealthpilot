"""Add marriage plan and insurance policies tables.

Revision ID: 0036_marriage_insurance
Revises: 0035_security_classifications
"""

from alembic import op
import sqlalchemy as sa

revision = "0036_marriage_insurance"
down_revision = "0035_security_classifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "marriage_plans",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("wedding_date", sa.Date(), nullable=True),
        sa.Column("target_budget", sa.Numeric(18, 2), nullable=False),
        sa.Column("saved_amount", sa.Numeric(18, 2), nullable=False, server_default="0"),
        sa.Column("guest_count", sa.Integer(), nullable=True),
        sa.Column("venue_name", sa.String(length=160), nullable=True),
        sa.Column("city", sa.String(length=100), nullable=True),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="planning"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint(
            "status IN ('planning', 'confirmed', 'completed', 'cancelled')",
            name="ck_marriage_plans_status",
        ),
    )
    op.create_index("ix_marriage_plans_id", "marriage_plans", ["id"], unique=False)

    op.create_table(
        "insurance_policies",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("provider_name", sa.String(length=128), nullable=False),
        sa.Column("policy_name", sa.String(length=160), nullable=False),
        sa.Column("policy_type", sa.String(length=24), nullable=False),
        sa.Column("policy_number_last4", sa.String(length=4), nullable=True),
        sa.Column("premium_amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("premium_frequency", sa.String(length=16), nullable=False),
        sa.Column("next_premium_date", sa.Date(), nullable=True),
        sa.Column("sum_assured", sa.Numeric(18, 2), nullable=False, server_default="0"),
        sa.Column("maturity_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="active"),
        sa.Column("nominee_name", sa.String(length=128), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint(
            "policy_type IN ('term', 'endowment', 'ulip', 'whole_life', 'health', 'general', 'other')",
            name="ck_insurance_policies_policy_type",
        ),
        sa.CheckConstraint(
            "premium_frequency IN ('monthly', 'quarterly', 'half_yearly', 'yearly', 'single')",
            name="ck_insurance_policies_premium_frequency",
        ),
        sa.CheckConstraint(
            "status IN ('active', 'lapsed', 'paid_up', 'matured', 'closed')",
            name="ck_insurance_policies_status",
        ),
    )
    op.create_index("ix_insurance_policies_id", "insurance_policies", ["id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_insurance_policies_id", table_name="insurance_policies")
    op.drop_table("insurance_policies")
    op.drop_index("ix_marriage_plans_id", table_name="marriage_plans")
    op.drop_table("marriage_plans")
