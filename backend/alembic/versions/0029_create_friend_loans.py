"""create friend loans and repayments tables

Revision ID: 0029_create_friend_loans
Revises: 0028_migrate_past_house_goals
"""

from alembic import op
import sqlalchemy as sa

revision = "0029_create_friend_loans"
down_revision = "0028_migrate_past_house_goals"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "friend_loans",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("person_name", sa.String(length=120), nullable=False),
        sa.Column("loan_type", sa.String(length=20), server_default="LENT", nullable=False),
        sa.Column("amount", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column("recovered_amount", sa.Numeric(precision=14, scale=2), server_default="0", nullable=False),
        sa.Column("loan_date", sa.Date(), nullable=False),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("reason", sa.String(length=160), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("phone", sa.String(length=20), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_friend_loans_id"), "friend_loans", ["id"], unique=False)
    op.create_index(op.f("ix_friend_loans_person_name"), "friend_loans", ["person_name"], unique=False)
    op.create_index(op.f("ix_friend_loans_loan_date"), "friend_loans", ["loan_date"], unique=False)

    op.create_table(
        "friend_loan_repayments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("loan_id", sa.Integer(), sa.ForeignKey("friend_loans.id", ondelete="CASCADE"), nullable=False),
        sa.Column("amount", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column("payment_date", sa.Date(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_friend_loan_repayments_id"), "friend_loan_repayments", ["id"], unique=False)
    op.create_index(op.f("ix_friend_loan_repayments_loan_id"), "friend_loan_repayments", ["loan_id"], unique=False)
    op.create_index(op.f("ix_friend_loan_repayments_payment_date"), "friend_loan_repayments", ["payment_date"], unique=False)


def downgrade() -> None:
    op.drop_table("friend_loan_repayments")
    op.drop_table("friend_loans")

