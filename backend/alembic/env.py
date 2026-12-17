from __future__ import annotations

from logging.config import fileConfig
from pathlib import Path
import sys

from alembic import context
from sqlalchemy import engine_from_config, pool

BASE_DIR = Path(__file__).resolve().parents[1]
if str(BASE_DIR) not in sys.path:
    sys.path.append(str(BASE_DIR))

from app.core.config import normalize_database_url, settings
from app.core.database import Base
from app.models.bank_account import BankAccount  # noqa: F401
from app.models.cashflow_entry import CashflowEntry  # noqa: F401
from app.models.credit_card import CreditCard  # noqa: F401
from app.models.credit_card_bill import CreditCardBill  # noqa: F401
from app.models.deposit import Deposit  # noqa: F401
from app.models.financial_goal import FinancialGoal  # noqa: F401
from app.models.fixed_savings_account import FixedSavingsAccount  # noqa: F401
from app.models.holding import Holding  # noqa: F401
from app.models.home_contribution import HomeContribution  # noqa: F401
from app.models.insurance_policy import (  # noqa: F401
    InsurancePolicy,
    InsurancePremiumPayment,
    InsuranceSurvivalBenefit,
)
from app.models.investment_transaction import InvestmentTransaction  # noqa: F401
from app.models.marriage_plan import MarriageBudgetItem, MarriageFundingSource, MarriagePlan  # noqa: F401
from app.models.portfolio_snapshot import PortfolioSnapshot  # noqa: F401
from app.models.research import AIResearchReport  # noqa: F401
from app.models.tax_year import TaxYear  # noqa: F401

config = context.config
config.set_main_option("sqlalchemy.url", normalize_database_url(settings.database_url))

if config.config_file_name is not None:
    try:
        fileConfig(config.config_file_name)
    except KeyError:
        pass

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
