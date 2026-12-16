from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AssetType = Literal["stock", "etf", "mutual_fund", "cash", "other"]
CountryCode = Literal["IN", "US"]
CurrencyCode = Literal["INR", "USD"]


class HoldingBase(BaseModel):
    symbol: str
    company_name: str
    asset_type: AssetType = "stock"
    country: CountryCode = "IN"
    currency: CurrencyCode = "INR"
    exchange: str | None = None
    exchange_symbol: str | None = None
    fx_rate_to_inr: Decimal = Decimal("1")
    quantity: Decimal
    avg_buy_price: Decimal
    current_price: Decimal
    sector: str | None = None
    notes: str | None = None
    tags: str | None = None
    price_source: Literal["manual", "yfinance", "mfapi", "auto"] | None = None
    as_of_date: date | None = None


class HoldingCreate(HoldingBase):
    current_price: Decimal = Decimal("0")


class HoldingUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str | None = None
    company_name: str | None = None
    asset_type: AssetType | None = None
    country: CountryCode | None = None
    currency: CurrencyCode | None = None
    exchange: str | None = None
    exchange_symbol: str | None = None
    fx_rate_to_inr: Decimal | None = None
    avg_buy_price: Decimal | None = Field(default=None, ge=0)
    current_price: Decimal | None = None
    sector: str | None = None
    notes: str | None = None
    tags: str | None = None
    price_source: Literal["manual", "yfinance", "mfapi", "auto"] | None = None
    status: Literal["Active", "Closed"] | None = None
    as_of_date: date | None = None


class HoldingRead(HoldingBase):
    id: int
    fx_rate_to_inr: Decimal
    effective_fx_rate_to_inr: Decimal
    price_source: str
    last_price_refreshed_at: datetime | None
    as_of_date: date
    created_at: datetime
    updated_at: datetime
    native_invested_amount: Decimal
    native_current_value: Decimal
    native_pnl: Decimal
    native_currency: CurrencyCode
    invested_amount: Decimal
    current_value: Decimal
    pnl: Decimal
    return_pct: Decimal
    status: str
    model_config = ConfigDict(from_attributes=True)


class BulkPriceRefreshFailure(BaseModel):
    holding_id: int
    symbol: str
    reason: str


class BulkPriceRefreshResponse(BaseModel):
    updated_count: int
    failed_count: int
    failures: list[BulkPriceRefreshFailure]
    market_open: bool = False


class HoldingAnalyticsItem(BaseModel):
    id: int
    symbol: str
    company_name: str
    asset_type: AssetType
    country: CountryCode
    currency: CurrencyCode
    sector: str | None = None
    native_current_value: Decimal
    native_pnl: Decimal
    current_value: Decimal
    pnl: Decimal
    return_pct: Decimal


class AllocationItem(BaseModel):
    key: str
    label: str
    amount: Decimal = Decimal("0")
    percentage: Decimal = Decimal("0")


class HoldingsAnalyticsResponse(BaseModel):
    total_invested: Decimal = Decimal("0")
    current_value: Decimal = Decimal("0")
    total_pnl: Decimal = Decimal("0")
    total_return_pct: Decimal = Decimal("0")
    asset_type_allocation: list[AllocationItem] = Field(default_factory=list)
    sector_allocation: list[AllocationItem] = Field(default_factory=list)
    top_gainers: list[HoldingAnalyticsItem] = Field(default_factory=list)
    top_losers: list[HoldingAnalyticsItem] = Field(default_factory=list)
