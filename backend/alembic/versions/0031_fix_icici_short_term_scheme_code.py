"""Use the current MFAPI scheme code for ICICI Short Term Fund.

Revision ID: 0031_fix_icici_scheme
Revises: 0030_create_research_workspace
"""

from alembic import op

revision = "0031_fix_icici_scheme"
down_revision = "0030_create_research_workspace"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE holdings
        SET exchange_symbol = '120754', price_source = 'mfapi', exchange = 'AMFI'
        WHERE UPPER(symbol) IN ('ICICI_SHORT_TERM_FUND', 'ICICI_SHORT_TERM')
           OR (asset_type = 'mutual_fund' AND exchange_symbol = '120292');
        """
    )


def downgrade() -> None:
    pass
