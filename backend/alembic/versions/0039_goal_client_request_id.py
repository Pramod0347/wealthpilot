"""Add an idempotency key so a retried goal save cannot create a duplicate.

Revision ID: 0039_goal_client_request_id
Revises: 0038_marriage_budget_items
"""

from alembic import op
import sqlalchemy as sa

revision = "0039_goal_client_request_id"
down_revision = "0038_marriage_budget_items"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("financial_goals", sa.Column("client_request_id", sa.String(length=64), nullable=True))
    op.create_unique_constraint(
        "uq_financial_goals_client_request_id", "financial_goals", ["client_request_id"]
    )


def downgrade() -> None:
    op.drop_constraint("uq_financial_goals_client_request_id", "financial_goals", type_="unique")
    op.drop_column("financial_goals", "client_request_id")
