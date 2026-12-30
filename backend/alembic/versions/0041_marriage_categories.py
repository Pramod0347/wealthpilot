"""Let the wedding budget have the user's own categories, and hide unused ones.

Revision ID: 0041_marriage_categories
Revises: 0040_marriage_funding_sources
"""

from alembic import op
import sqlalchemy as sa

revision = "0041_marriage_categories"
down_revision = "0040_marriage_funding_sources"
branch_labels = None
depends_on = None

OLD_CATEGORIES = (
    "'venue', 'catering', 'gold_jewelry', 'outfits', 'photography', 'decor', 'entertainment', "
    "'gifts_favors', 'travel_stay', 'honeymoon', 'rituals', 'other'"
)


def upgrade() -> None:
    for name in ("custom_categories", "hidden_categories"):
        op.add_column("marriage_plans", sa.Column(name, sa.JSON(), nullable=False, server_default="[]"))
    # Own categories are not known in advance, so the API checks the category instead.
    op.drop_constraint("ck_marriage_budget_items_category", "marriage_budget_items", type_="check")
    for title in ("car", "furniture"):
        op.execute(
            f"UPDATE marriage_budget_items SET category = '{title}' "
            f"WHERE category = 'other' AND lower(trim(title)) = '{title}'"
        )


def downgrade() -> None:
    op.execute(f"UPDATE marriage_budget_items SET category = 'other' WHERE category NOT IN ({OLD_CATEGORIES})")
    op.create_check_constraint(
        "ck_marriage_budget_items_category", "marriage_budget_items", f"category IN ({OLD_CATEGORIES})"
    )
    op.drop_column("marriage_plans", "hidden_categories")
    op.drop_column("marriage_plans", "custom_categories")
