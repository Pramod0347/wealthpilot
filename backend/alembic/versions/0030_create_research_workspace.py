"""create research watchlists and saved research tables

Revision ID: 0030_create_research_workspace
Revises: 0029_create_friend_loans
"""

from alembic import op
import sqlalchemy as sa

revision = "0030_create_research_workspace"
down_revision = "0029_create_friend_loans"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # 1. research_watchlists
    op.create_table(
        "research_watchlists",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column("is_default", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_research_watchlists_id"), "research_watchlists", ["id"], unique=False)

    # 2. research_watchlist_items
    op.create_table(
        "research_watchlist_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "watchlist_id",
            sa.Integer(),
            sa.ForeignKey("research_watchlists.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("symbol", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("asset_type", sa.String(length=20), server_default="STOCK", nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("target_price", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("added_price", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_research_watchlist_items_id"), "research_watchlist_items", ["id"], unique=False)
    op.create_index(op.f("ix_research_watchlist_items_watchlist_id"), "research_watchlist_items", ["watchlist_id"], unique=False)
    op.create_index(op.f("ix_research_watchlist_items_symbol"), "research_watchlist_items", ["symbol"], unique=False)

    # 3. saved_research_notes
    op.create_table(
        "saved_research_notes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("symbol", sa.String(length=50), nullable=False),
        sa.Column("company_name", sa.String(length=150), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("thesis", sa.Text(), nullable=False),
        sa.Column("rating", sa.String(length=20), server_default="BULLISH", nullable=False),
        sa.Column("target_price", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("horizon", sa.String(length=50), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index(op.f("ix_saved_research_notes_id"), "saved_research_notes", ["id"], unique=False)
    op.create_index(op.f("ix_saved_research_notes_symbol"), "saved_research_notes", ["symbol"], unique=False)


def downgrade() -> None:
    op.drop_table("saved_research_notes")
    op.drop_table("research_watchlist_items")
    op.drop_table("research_watchlists")

