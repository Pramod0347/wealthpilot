"""AI/user classification of securities (asset class, sector, industry, cap, style).

Revision ID: 0035_security_classifications
Revises: 0034_holding_snapshots
"""

from alembic import op
import sqlalchemy as sa

revision = "0035_security_classifications"
down_revision = "0034_holding_snapshots"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "security_classifications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("market_symbol", sa.String(length=40), nullable=False, unique=True),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("asset_class", sa.String(length=24), nullable=False),
        sa.Column("sector", sa.String(length=48), nullable=False),
        sa.Column("industry", sa.String(length=80), nullable=False),
        sa.Column("market_cap", sa.String(length=8), nullable=False),
        sa.Column("style", sa.String(length=12), nullable=False),
        sa.Column("theme", sa.String(length=80), nullable=True),
        sa.Column("rationale", sa.Text(), nullable=True),
        sa.Column("evidence", sa.JSON(), nullable=False),
        sa.Column("source", sa.String(length=8), nullable=False, server_default="ai"),
        sa.Column("model_id", sa.String(length=100), nullable=True),
        sa.Column("prompt_version", sa.String(length=40), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "asset_class IN ('indian_equity', 'international_equity', 'debt', 'gold', 'hybrid', 'other')",
            name="ck_security_classifications_asset_class",
        ),
        sa.CheckConstraint("market_cap IN ('large', 'mid', 'small', 'multi', 'none')", name="ck_security_classifications_market_cap"),
        sa.CheckConstraint("style IN ('defensive', 'cyclical', 'growth', 'mixed', 'none')", name="ck_security_classifications_style"),
        sa.CheckConstraint("source IN ('ai', 'user')", name="ck_security_classifications_source"),
    )


def downgrade() -> None:
    op.drop_table("security_classifications")
