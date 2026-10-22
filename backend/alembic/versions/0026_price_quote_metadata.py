"""add price quote metadata to holdings

Revision ID: 0026_price_quote_metadata
Revises: 0025_auto_pricing
"""

from alembic import op
import sqlalchemy as sa

revision = "0026_price_quote_metadata"
down_revision = "0025_auto_pricing"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # holdings already has price_quote_time and price_quote_detail
    pass


def downgrade() -> None:
    pass

