"""migrate past house goals to home contributions

Revision ID: 0028_migrate_past_house_goals
Revises: 0027_home_contrib_goals
"""

from alembic import op
import sqlalchemy as sa

revision = "0028_migrate_past_house_goals"
down_revision = "0027_home_contrib_goals"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Insert a home contribution for every existing house goal that doesn't already have one
    op.execute(
        """
        INSERT INTO home_contributions (goal_id, amount, contribution_date, reason, purpose, notes, created_at, updated_at)
        SELECT 
            g.id,
            COALESCE(NULLIF(g.achieved_amount, 0), NULLIF(g.current_amount, 0), g.target_amount) AS amount,
            COALESCE(g.achieved_date, g.target_date, g.created_at::date, CURRENT_DATE) AS contribution_date,
            g.name AS reason,
            COALESCE(NULLIF(g.purchase_notes, ''), NULLIF(g.notes, ''), 'Home Spend') AS purpose,
            CONCAT('Auto-synced from House Goal #', g.id, ' (', g.name, ')') AS notes,
            NOW(),
            NOW()
        FROM financial_goals g
        WHERE g.goal_type = 'house'
          AND NOT EXISTS (
              SELECT 1 FROM home_contributions hc WHERE hc.goal_id = g.id
          );
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM home_contributions WHERE notes LIKE 'Auto-synced from House Goal %';")

