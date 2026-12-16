"""Extend insurance policies with terms, bonuses and records.

Revision ID: 0037_insurance_details
Revises: 0036_marriage_insurance
"""

from alembic import op
import sqlalchemy as sa

revision = "0037_insurance_details"
down_revision = "0036_marriage_insurance"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("insurance_policies", sa.Column("policy_number", sa.String(length=32), nullable=True))
    op.add_column("insurance_policies", sa.Column("policy_term_years", sa.Integer(), nullable=True))
    op.add_column("insurance_policies", sa.Column("premium_paying_term_years", sa.Integer(), nullable=True))
    op.add_column("insurance_policies", sa.Column("commencement_date", sa.Date(), nullable=True))
    op.add_column(
        "insurance_policies",
        sa.Column("vested_bonus", sa.Numeric(18, 2), nullable=False, server_default="0"),
    )
    op.add_column(
        "insurance_policies",
        sa.Column("interim_bonus", sa.Numeric(18, 2), nullable=False, server_default="0"),
    )
    op.alter_column("insurance_policies", "premium_amount", existing_type=sa.Numeric(18, 2), nullable=True)
    op.alter_column("insurance_policies", "premium_frequency", existing_type=sa.String(length=16), nullable=True)

    op.drop_constraint("ck_insurance_policies_policy_type", "insurance_policies", type_="check")
    op.create_check_constraint(
        "ck_insurance_policies_policy_type",
        "insurance_policies",
        "policy_type IN ('term', 'endowment', 'ulip', 'whole_life', 'money_back', 'health', 'general', 'other')",
    )
    op.create_unique_constraint(
        "uq_insurance_policies_policy_number",
        "insurance_policies",
        ["policy_number"],
    )

    op.create_table(
        "insurance_premium_payments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "policy_id",
            sa.Integer(),
            sa.ForeignKey("insurance_policies.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("payment_date", sa.Date(), nullable=False),
        sa.Column("amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index(
        "ix_insurance_premium_payments_id",
        "insurance_premium_payments",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_insurance_premium_payments_policy_id",
        "insurance_premium_payments",
        ["policy_id"],
        unique=False,
    )

    op.create_table(
        "insurance_survival_benefits",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "policy_id",
            sa.Integer(),
            sa.ForeignKey("insurance_policies.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("expected_date", sa.Date(), nullable=False),
        sa.Column("expected_amount", sa.Numeric(18, 2), nullable=False),
        sa.Column("actual_received_date", sa.Date(), nullable=True),
        sa.Column("actual_received_amount", sa.Numeric(18, 2), nullable=True),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="upcoming"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint(
            "status IN ('upcoming', 'received', 'overdue')",
            name="ck_insurance_survival_benefits_status",
        ),
    )
    op.create_index(
        "ix_insurance_survival_benefits_id",
        "insurance_survival_benefits",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_insurance_survival_benefits_policy_id",
        "insurance_survival_benefits",
        ["policy_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_insurance_survival_benefits_policy_id", table_name="insurance_survival_benefits")
    op.drop_index("ix_insurance_survival_benefits_id", table_name="insurance_survival_benefits")
    op.drop_table("insurance_survival_benefits")
    op.drop_index("ix_insurance_premium_payments_policy_id", table_name="insurance_premium_payments")
    op.drop_index("ix_insurance_premium_payments_id", table_name="insurance_premium_payments")
    op.drop_table("insurance_premium_payments")

    op.drop_constraint("uq_insurance_policies_policy_number", "insurance_policies", type_="unique")
    op.drop_constraint("ck_insurance_policies_policy_type", "insurance_policies", type_="check")
    op.create_check_constraint(
        "ck_insurance_policies_policy_type",
        "insurance_policies",
        "policy_type IN ('term', 'endowment', 'ulip', 'whole_life', 'health', 'general', 'other')",
    )
    op.execute(
        sa.text(
            "UPDATE insurance_policies SET premium_amount = 0 WHERE premium_amount IS NULL"
        )
    )
    op.execute(
        sa.text(
            "UPDATE insurance_policies SET premium_frequency = 'yearly' WHERE premium_frequency IS NULL"
        )
    )
    op.alter_column("insurance_policies", "premium_amount", existing_type=sa.Numeric(18, 2), nullable=False)
    op.alter_column("insurance_policies", "premium_frequency", existing_type=sa.String(length=16), nullable=False)
    op.drop_column("insurance_policies", "interim_bonus")
    op.drop_column("insurance_policies", "vested_bonus")
    op.drop_column("insurance_policies", "commencement_date")
    op.drop_column("insurance_policies", "premium_paying_term_years")
    op.drop_column("insurance_policies", "policy_term_years")
    op.drop_column("insurance_policies", "policy_number")
