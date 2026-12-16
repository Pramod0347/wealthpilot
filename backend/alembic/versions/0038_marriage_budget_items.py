"""Add marriage budget items table for segregating wedding budget.

Revision ID: 0038_marriage_budget_items
Revises: 0037_insurance_details
"""

from alembic import op
import sqlalchemy as sa

revision = "0038_marriage_budget_items"
down_revision = "0037_insurance_details"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "marriage_budget_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "marriage_plan_id",
            sa.Integer(),
            sa.ForeignKey("marriage_plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("category", sa.String(length=32), nullable=False, server_default="other"),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("allocated_amount", sa.Numeric(18, 2), nullable=False, server_default="0"),
        sa.Column("spent_amount", sa.Numeric(18, 2), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="planned"),
        sa.Column(
            "linked_goal_id",
            sa.Integer(),
            sa.ForeignKey("financial_goals.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint(
            "category IN ('venue', 'catering', 'gold_jewelry', 'outfits', 'photography', 'decor', 'entertainment', 'gifts_favors', 'travel_stay', 'honeymoon', 'rituals', 'other')",
            name="ck_marriage_budget_items_category",
        ),
        sa.CheckConstraint(
            "status IN ('planned', 'booked', 'partial', 'paid')",
            name="ck_marriage_budget_items_status",
        ),
    )
    op.create_index("ix_marriage_budget_items_id", "marriage_budget_items", ["id"], unique=False)
    op.create_index(
        "ix_marriage_budget_items_marriage_plan_id",
        "marriage_budget_items",
        ["marriage_plan_id"],
        unique=False,
    )
    op.create_index(
        "ix_marriage_budget_items_linked_goal_id",
        "marriage_budget_items",
        ["linked_goal_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_marriage_budget_items_linked_goal_id", table_name="marriage_budget_items")
    op.drop_index("ix_marriage_budget_items_marriage_plan_id", table_name="marriage_budget_items")
    op.drop_index("ix_marriage_budget_items_id", table_name="marriage_budget_items")
    op.drop_table("marriage_budget_items")
