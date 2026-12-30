const DEFAULT_API_BASE_URL =
  typeof window === 'undefined'
    ? 'http://localhost:8000'
    : `${window.location.protocol}//${window.location.hostname}:8000`
const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL
const isLocalApiHost = /^(https?:\/\/)(?:localhost|127\.0\.0\.1)(?=[:/]|$)/

export const API_BASE_URL =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? configuredApiBaseUrl.replace(isLocalApiHost, `$1${window.location.hostname}`)
    : configuredApiBaseUrl

export type WealthBucketItem = {
  id: number
  type: 'holding' | 'fixed_savings' | 'bank_account' | 'credit_card' | string
  name: string
  symbol: string | null
  value: string | number
  pnl: string | number | null
  return_pct: string | number | null
  meta: string | null
  native_value: string | number | null
  native_currency: string | null
  badge: string | null
}

export type MarketOverviewItem = {
  name: string
  symbol: string
  price: number | null
  change: number | null
  change_pct: number | null
  currency: string
  source: 'yfinance'
  last_updated: string
  error?: string | null
}

export type BankAccount = {
  id: number
  bank_name: string
  account_name: string | null
  account_type: 'savings' | 'current' | 'salary' | 'fd' | 'other'
  account_number_last4: string | null
  balance: string | number
  currency: string
  notes: string | null
  as_of_date: string | null
  created_at: string
  updated_at: string
}

export type BankAccountsSummary = {
  total_cash: string | number
  accounts_count: number
  currency: string
}

export type CreditCardBill = {
  id: number
  credit_card_id: number
  billing_cycle_start: string | null
  billing_cycle_end: string | null
  bill_generated_date: string | null
  due_date: string | null
  bill_amount: string | number
  paid_amount: string | number | null
  paid_date: string | null
  status: 'generated' | 'paid' | 'partial' | 'waived' | 'missed'
  notes: string | null
  created_at: string
  updated_at: string
}

export type CreditCard = {
  id: number
  card_name: string
  bank_name: string
  last4: string
  total_limit: string | number
  used_amount: string | number
  current_bill_amount: string | number
  billing_cycle_start: string
  billing_cycle_end: string
  due_date: string
  status: 'paid' | 'due_soon' | 'overdue'
  notes: string | null
  created_at: string
  updated_at: string
  available_limit: string | number
  utilization_pct: string | number
  days_until_due: number
}

export type MarkCreditCardPaidPayload = {
  paid_amount: string | null
  paid_date: string | null
  notes: string | null
}

export type MarkCreditCardPaidResponse = {
  credit_card: {
    id: number
    card_name: string
    bank_name: string
    last4: string
    total_limit: string | number
    used_amount: string | number
    current_bill_amount: string | number
    billing_cycle_start: string
    billing_cycle_end: string
    due_date: string
    status: 'paid' | 'due_soon' | 'overdue'
    notes: string | null
    created_at: string
    updated_at: string
    available_limit: string | number
    utilization_pct: string | number
    days_until_due: number
  }
  bill_record: CreditCardBill
}

export type BankAccountPayload = {
  bank_name: string
  account_name: string | null
  account_type: 'savings' | 'current' | 'salary' | 'fd' | 'other'
  account_number_last4: string | null
  balance: string
  currency: string
  notes: string | null
  as_of_date: string | null
}

export type FixedSavingsAccount = {
  id: number
  account_type: 'epf' | 'ppf' | 'vpf' | 'nps' | 'fd' | 'rd' | 'other'
  account_name: string
  provider_name: string | null
  account_number_last4: string | null
  employee_contribution: string | number
  employer_contribution: string | number
  self_contribution: string | number
  interest_earned: string | number
  current_value: string | number
  interest_rate: string | number | null
  start_date: string | null
  maturity_date: string | null
  as_of_date: string | null
  notes: string | null
  created_at: string
  updated_at: string
  total_contribution: string | number
  gain_or_interest: string | number
  return_pct: string | number
}

export type FixedSavingsByTypeSummary = {
  account_type: 'epf' | 'ppf' | 'vpf' | 'nps' | 'fd' | 'rd' | 'other'
  current_value: string | number
  total_contribution: string | number
  interest_earned: string | number
  count: number
}

export type FixedSavingsSummary = {
  total_value: string | number
  total_contribution: string | number
  total_interest: string | number
  accounts_count: number
  by_type: FixedSavingsByTypeSummary[]
}

export type Deposit = {
  id: number
  name: string
  type: 'rent_deposit' | 'security_deposit' | 'office_deposit' | 'other'
  amount: string | number
  property_name: string | null
  description: string | null
  paid_date: string | null
  refundable: boolean
  status: 'active' | 'returned'
  returned_date: string | null
  returned_amount: string | number | null
  return_deduction: string | number | null
  return_notes: string | null
  created_at: string
  updated_at: string
}

export type DepositPayload = {
  name: string
  type: Deposit['type']
  amount: string
  property_name: string | null
  description: string | null
  paid_date: string | null
  refundable: boolean
  status: Deposit['status']
  returned_date: string | null
  returned_amount: string | null
  return_deduction: string | null
  return_notes: string | null
}

export type DepositSummary = {
  total_deposits: string | number
  active_deposits: string | number
  refundable_amount: string | number
  deposits_count: number
  active_count: number
  returned_amount: string | number
  return_deductions: string | number
  returned_count: number
}

export type FixedSavingsAccountPayload = {
  account_type: 'epf' | 'ppf' | 'vpf' | 'nps' | 'fd' | 'rd' | 'other'
  account_name: string
  provider_name: string | null
  account_number_last4: string | null
  employee_contribution: string
  employer_contribution: string
  self_contribution: string
  interest_earned: string
  current_value: string
  interest_rate: string | null
  start_date: string | null
  maturity_date: string | null
  as_of_date: string | null
  notes: string | null
}

export type MarriagePlanStatus = 'planning' | 'confirmed' | 'completed' | 'cancelled'
/** A built-in key from lib/marriageBudget.ts, or the key of one of the plan's own categories. */
export type MarriageBudgetCategory = string
export type MarriageCustomCategory = { key: string; label: string; group: 'event' | 'after' }
export type MarriageBudgetStatus = 'planned' | 'booked' | 'partial' | 'paid'

export type MarriageBudgetItem = {
  id: number
  marriage_plan_id: number
  category: MarriageBudgetCategory
  title: string
  allocated_amount: string | number
  spent_amount: string | number
  status: MarriageBudgetStatus
  linked_goal_id: number | null
  notes: string | null
  budget_share_pct: string | number
  remaining_amount: string | number
  linked_goal_name: string | null
  linked_goal_target_amount: string | number | null
  linked_goal_current_amount: string | number | null
  created_at: string
  updated_at: string
}

export type MarriageBudgetItemPayload = {
  category: MarriageBudgetCategory
  title: string
  allocated_amount: string
  spent_amount: string
  status: MarriageBudgetStatus
  linked_goal_id: number | null
  notes: string | null
  create_financial_goal?: boolean
  goal_priority?: 'low' | 'medium' | 'high'
}

export type FundingSourceType = 'bank_account' | 'fixed_savings' | 'holding'

export type MarriageFundingSourceInput = {
  source_type: FundingSourceType
  source_id: number
  mode: 'full' | 'fixed'
  fixed_amount: string | null
}

export type MarriageFundingSource = {
  id: number
  source_type: FundingSourceType
  source_id: number
  mode: 'full' | 'fixed'
  fixed_amount: string | number | null
  label: string
  live_value: string | number
  counted_amount: string | number
  missing: boolean
  shared_with_goals: string[]
}

export type MarriagePlan = {
  id: number
  name: string
  wedding_date: string | null
  target_budget: string | number
  father_contribution: string | number
  /** Live total of the user's own funding sources. */
  my_contribution: string | number
  /** Father's contribution plus mine. */
  saved_amount: string | number
  funding_sources: MarriageFundingSource[]
  guest_count: number | null
  venue_name: string | null
  city: string | null
  status: MarriagePlanStatus
  notes: string | null
  remaining_budget: string | number
  progress_pct: string | number
  allocated_total: string | number
  unallocated_budget: string | number
  allocation_pct: string | number
  spent_total: string | number
  budget_items: MarriageBudgetItem[]
  custom_categories: MarriageCustomCategory[]
  hidden_categories: string[]
  created_at: string
  updated_at: string
}

export type MarriagePlanPayload = {
  name: string
  wedding_date: string | null
  target_budget: string
  father_contribution: string
  /** Omit to leave the sources unchanged. */
  funding_sources?: MarriageFundingSourceInput[]
  guest_count: number | null
  venue_name: string | null
  city: string | null
  status: MarriagePlanStatus
  notes: string | null
  /** Omit either to leave it unchanged. */
  custom_categories?: MarriageCustomCategory[]
  hidden_categories?: string[]
}

export type InsurancePolicyType = 'term' | 'endowment' | 'ulip' | 'whole_life' | 'money_back' | 'health' | 'general' | 'other'
export type PremiumFrequency = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'single'
export type InsurancePolicyStatus = 'active' | 'lapsed' | 'paid_up' | 'matured' | 'closed'

export type InsurancePolicy = {
  id: number
  provider_name: string
  policy_name: string
  policy_type: InsurancePolicyType
  policy_number: string | null
  policy_number_last4: string | null
  policy_term_years: number | null
  premium_paying_term_years: number | null
  commencement_date: string | null
  premium_amount: string | number | null
  premium_frequency: PremiumFrequency | null
  next_premium_date: string | null
  sum_assured: string | number
  maturity_date: string | null
  vested_bonus: string | number
  interim_bonus: string | number
  status: InsurancePolicyStatus
  nominee_name: string | null
  notes: string | null
  annual_premium: string | number | null
  basic_maturity_benefit: string | number
  estimated_maturity_amount: string | number
  created_at: string
  updated_at: string
}

export type InsurancePolicyPayload = {
  provider_name: string
  policy_name: string
  policy_type: InsurancePolicyType
  policy_number: string | null
  policy_number_last4: string | null
  policy_term_years: number | null
  premium_paying_term_years: number | null
  commencement_date: string | null
  premium_amount: string | null
  premium_frequency: PremiumFrequency | null
  next_premium_date: string | null
  sum_assured: string
  maturity_date: string | null
  vested_bonus: string
  interim_bonus: string
  status: InsurancePolicyStatus
  nominee_name: string | null
  notes: string | null
}

export type InsurancePolicySummary = {
  policies_count: number
  active_policies_count: number
  total_sum_assured: string | number
  total_annual_premium: string | number
  unknown_premium_policies_count: number
  upcoming_premiums_count: number
}

export type PremiumPayment = {
  id: number
  policy_id: number
  payment_date: string
  amount: string | number
  notes: string | null
  created_at: string
  updated_at: string
}

export type PremiumPaymentPayload = {
  payment_date: string
  amount: string
  notes: string | null
}

export type SurvivalBenefitStatus = 'upcoming' | 'received' | 'overdue'

export type SurvivalBenefit = {
  id: number
  policy_id: number
  expected_date: string
  expected_amount: string | number
  actual_received_date: string | null
  actual_received_amount: string | number | null
  status: SurvivalBenefitStatus
  notes: string | null
  created_at: string
  updated_at: string
}

export type SurvivalBenefitPayload = {
  expected_date: string
  expected_amount: string
  actual_received_date: string | null
  actual_received_amount: string | null
  status: SurvivalBenefitStatus
  notes: string | null
}

export type InsurancePolicyDetail = InsurancePolicy & {
  premium_payments: PremiumPayment[]
  survival_benefits: SurvivalBenefit[]
  total_premiums_paid: string | number
  total_benefits_received: string | number
  upcoming_payout: SurvivalBenefit | null
}

export type DashboardSummary = {
  total_invested?: string | number
  current_value?: string | number
  total_bank_cash?: string | number
  bank_accounts_count?: number
  total_fixed_savings_value?: string | number
  fixed_savings_accounts_count?: number
  total_assets?: string | number
  total_liabilities?: string | number
  net_worth?: string | number
  total_pnl?: string | number
  total_return_pct?: string | number
  holdings_count?: number
  total_credit_card_dues: string | number
  total_card_limit: string | number
  total_card_used: string | number
  overall_card_utilization: string | number
  due_soon_count: number
  overdue_count: number
  cashflow_metrics?: {
    current_month: string | null
    current: AnalyticsMetricWindow
    average: AnalyticsMetricWindow & { months_count: number }
  }
  allocations?: Array<{
    asset_type: string
    label: string
    amount: string | number
    percentage: string | number
    items: WealthBucketItem[]
  }>
  goals_summary?: FinancialGoalSummary
  top_goals?: FinancialGoal[]
}

export type Holding = {
  id: number
  symbol: string
  company_name: string
  asset_type: string
  country: string
  currency: string
  exchange: string | null
  exchange_symbol: string | null
  fx_rate_to_inr: string | number
  effective_fx_rate_to_inr: string | number
  quantity: string | number
  avg_buy_price: string | number
  current_price: string | number
  price_source: string
  last_price_refreshed_at: string | null
  sector: string | null
  notes: string | null
  as_of_date: string
  created_at: string
  updated_at: string
  native_invested_amount: string | number
  native_current_value: string | number
  native_pnl: string | number
  native_currency: string
  invested_amount: string | number
  current_value: string | number
  pnl: string | number
  return_pct: string | number
  tags: string | null
  status: string
}

export type InvestmentTransaction = {
  id: number
  investment_id: number
  investment_name: string
  investment_symbol: string
  investment_asset_type: string
  transaction_type: 'BUY' | 'SELL'
  transaction_mode: 'One Time' | 'SIP' | 'IPO'
  quantity: string | number
  price_per_unit: string | number
  fees: string | number
  taxes: string | number
  exchange_rate: string | number
  transaction_date: string
  notes: string | null
  total: string | number
  realized_pnl: string | number
  created_at: string
}

export type InvestmentTransactionPayload = {
  transaction_type: 'BUY' | 'SELL'
  transaction_mode: 'One Time' | 'SIP' | 'IPO'
  quantity: string
  price_per_unit: string
  fees: string
  taxes: string
  exchange_rate: string
  transaction_date: string
  notes: string | null
}

export type HoldingsAnalyticsResponse = {
  total_invested: string | number
  current_value: string | number
  total_pnl: string | number
  total_return_pct: string | number
  asset_type_allocation: Array<{
    key: string
    label: string
    amount: string | number
    percentage: string | number
  }>
  sector_allocation: Array<{
    key: string
    label: string
    amount: string | number
    percentage: string | number
  }>
  top_gainers: Array<{
    id: number
    symbol: string
    company_name: string
    asset_type: string
    country: string
    currency: string
    sector: string | null
    native_current_value: string | number
    native_pnl: string | number
    current_value: string | number
    pnl: string | number
    return_pct: string | number
  }>
  top_losers: Array<{
    id: number
    symbol: string
    company_name: string
    asset_type: string
    country: string
    currency: string
    sector: string | null
    native_current_value: string | number
    native_pnl: string | number
    current_value: string | number
    pnl: string | number
    return_pct: string | number
  }>
}

export type FinancialGoal = {
  id: number
  name: string
  goal_type: 'emergency_fund' | 'travel' | 'retirement' | 'house' | 'vehicle' | 'education' | 'marriage' | 'custom'
  target_amount: string | number
  current_amount: string | number
  target_date: string | null
  linked_source_type: 'manual' | 'bank_accounts' | 'holdings' | 'fixed_savings' | 'total_networth' | 'home_contributions' | null
  linked_source_ids: number[] | null
  linked_source_types: Array<'manual' | 'bank_accounts' | 'holdings' | 'fixed_savings' | 'total_networth' | 'home_contributions'> | null
  linked_source_map: Partial<Record<'manual' | 'bank_accounts' | 'holdings' | 'fixed_savings' | 'total_networth' | 'home_contributions', number[]>> | null
  priority: 'low' | 'medium' | 'high' | null
  notes: string | null
  status: 'active' | 'achieved' | 'paused' | 'cancelled'
  achieved_date: string | null
  achieved_amount: string | number | null
  achievement_type: 'planned_goal' | 'big_purchase' | 'gift' | 'travel' | 'asset_purchase' | 'other' | null
  payment_source: 'bank' | 'credit_card' | 'cash' | 'mixed' | 'other' | null
  is_big_purchase: boolean
  is_emi: boolean
  emi_monthly_amount: string | number | null
  emi_total_months: number | null
  emi_processing_fee: string | number | null
  emi_processing_fee_gst: string | number | null
  purchase_notes: string | null
  is_active: boolean
  resolved_current_amount: string | number
  progress_pct: string | number
  shortfall_amount: string | number
  months_remaining: number | null
  required_monthly_saving: string | number | null
  progress_status: 'completed' | 'on_track' | 'watch' | 'behind' | 'unknown'
  is_achieved: boolean
  final_amount: string | number
  variance_amount: string | number
  variance_pct: string | number | null
  home_contributions_total?: string | number
  linked_contributions_count?: number
  marriage_budget_item_id?: number | null
  marriage_budget_item_title?: string | null
  marriage_budget_category?: string | null
  marriage_plan_name?: string | null
  created_at: string
  updated_at: string
}

export type GoalMarriageLink = {
  mode: 'none' | 'existing_item' | 'new_item'
  item_id?: number | null
  category?: MarriageBudgetCategory
  /** The item the goal was linked to when the form opened. */
  replaces_item_id?: number | null
}

export type FinancialGoalPayload = {
  /** Idempotency key: repeating a create with the same key never adds a second goal. */
  client_request_id?: string
  /** Saved in the same transaction as the goal. Omit to leave the link unchanged. */
  marriage_link?: GoalMarriageLink
  name: string
  goal_type: FinancialGoal['goal_type']
  target_amount: string
  current_amount: string
  target_date: string | null
  linked_source_type: FinancialGoal['linked_source_type']
  linked_source_ids: number[] | null
  linked_source_types: Array<'manual' | 'bank_accounts' | 'holdings' | 'fixed_savings' | 'total_networth' | 'home_contributions'> | null
  linked_source_map: Partial<Record<'manual' | 'bank_accounts' | 'holdings' | 'fixed_savings' | 'total_networth' | 'home_contributions', number[]>> | null
  priority: FinancialGoal['priority']
  notes: string | null
  status: FinancialGoal['status']
  achieved_date: string | null
  achieved_amount: string | null
  achievement_type: FinancialGoal['achievement_type']
  payment_source: FinancialGoal['payment_source']
  is_big_purchase: boolean
  is_emi: boolean
  emi_monthly_amount?: string
  emi_total_months?: number
  emi_processing_fee?: string
  emi_processing_fee_gst?: string
  purchase_notes: string | null
  is_active: boolean
}

export type GoalAchievementPayload = {
  achieved_date: string
  achieved_amount: string
  achievement_type: NonNullable<FinancialGoal['achievement_type']>
  payment_source: NonNullable<FinancialGoal['payment_source']>
  purchase_notes: string | null
}

export type QuickAchievementPayload = {
  name: string
  goal_type: FinancialGoal['goal_type']
  achieved_amount: string
  achieved_date: string
  achievement_type: NonNullable<FinancialGoal['achievement_type']>
  payment_source: NonNullable<FinancialGoal['payment_source']>
  purchase_notes: string | null
}

export type FinancialGoalSummary = {
  active_goals_count: number
  achieved_goals_count: number
  total_target_amount: string | number
  total_current_amount: string | number
  total_shortfall_amount: string | number
  average_progress_pct: string | number
  monthly_saving_needed_total: string | number
  largest_shortfall_goal_name: string | null
  largest_shortfall_amount: string | number
  total_achieved_amount: string | number
  big_purchases_count: number
  this_year_achieved_amount: string | number
  average_achieved_amount: string | number
  recent_achieved_goal: FinancialGoal | null
  status_counts: Record<string, number>
  top_goals: FinancialGoal[]
}

export type EMIPayment = {
  id: number
  goal_id: number
  payment_month: string
  payment_date: string
  principal_amount: string | number
  interest_amount: string | number
  gst_amount: string | number
  processing_fee: string | number
  processing_fee_gst: string | number
  amount: string | number
  notes: string | null
  created_at: string
  updated_at: string
}

export type EMIPaymentPayload = {
  goal_id: number
  payment_month: string
  payment_date: string
  principal_amount: string
  interest_amount: string
  gst_amount: string
  processing_fee: string
  processing_fee_gst: string
  amount: string
  notes: string | null
}

export type HomeContribution = {
  id: number
  amount: string | number
  contribution_date: string
  reason: string
  purpose: string
  notes: string | null
  goal_id?: number | null
  goal_name?: string | null
  goal_type?: string | null
  created_at: string
  updated_at: string
}

export type HomeContributionPayload = {
  amount: string
  contribution_date: string
  reason: string
  purpose: string
  notes: string | null
  goal_id?: number | null
}

export type FriendLoanRepayment = {
  id: number
  loan_id: number
  amount: string | number
  payment_date: string
  notes: string | null
  created_at: string
  updated_at: string
}

export type FriendLoan = {
  id: number
  person_name: string
  loan_type: 'LENT' | 'BORROWED'
  amount: string | number
  recovered_amount: string | number
  remaining_amount: string | number
  loan_date: string
  due_date: string | null
  status: 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED'
  reason: string
  notes: string | null
  phone: string | null
  repayments: FriendLoanRepayment[]
  created_at: string
  updated_at: string
}

export type FriendLoanPayload = {
  person_name: string
  loan_type?: 'LENT' | 'BORROWED'
  amount: string | number
  loan_date: string
  due_date?: string | null
  reason: string
  notes?: string | null
  phone?: string | null
}

export type FriendLoanRepaymentPayload = {
  amount: string | number
  payment_date: string
  notes?: string | null
}

export type FriendLoanSummary = {
  total_lent: string | number
  total_received: string | number
  total_outstanding: string | number
  active_friends_count: number
  settled_count: number
  overdue_count: number
}

export type ResearchSearchResult = {
  symbol: string
  display_symbol: string
  name: string
  asset_type: 'STOCK' | 'ETF'
  exchange: string
  sector: string | null
  market_cap_category: string | null
}

export type IPOBoard = 'mainboard' | 'sme'

export type IPOListing = {
  id: string
  name: string
  board: IPOBoard
  status: 'upcoming' | 'open' | 'closed'
  gmp: number | null
  gmp_percent: number | null
  subscription_multiple: number | null
  issue_price: string | null
  issue_size: string | null
  lot_size: number | null
  open_date: string | null
  close_date: string | null
  allotment_date: string | null
  listing_date: string | null
  updated_at: string | null
  source_url: string
}

export type IPOListingsResponse = {
  listings: IPOListing[]
  source_name: string
  source_url: string
  fetched_at: string
}

export type IPORiskAnalysis = {
  signal: 'positive' | 'mixed' | 'caution' | 'insufficient_data'
  risk_level: 'low' | 'moderate' | 'high' | 'unknown'
  confidence: 'low' | 'medium' | 'high'
  summary: string
  positives: string[]
  risks: string[]
  data_gaps: string[]
}

export type CompanyOverview = {
  symbol: string
  display_symbol: string
  name: string
  asset_type: 'STOCK' | 'ETF'
  exchange: string
  currency: string
  sector: string | null
  industry: string | null
  website: string | null
  description: string | null
  current_price: number | null
  change: number | null
  change_percent: number | null
  day_high: number | null
  day_low: number | null
  fifty_two_week_high: number | null
  fifty_two_week_low: number | null
  volume: number | null
  avg_volume: number | null
  market_cap: number | null
  last_updated: string | null
  symbol_found: boolean
}

export type FinancialStatementRow = {
  period: string
  period_end: string | null
  is_old: boolean
  revenue?: number | null
  operating_income?: number | null
  net_income?: number | null
  eps?: number | null
  operating_cashflow?: number | null
  free_cashflow?: number | null
}

export type PeerComparisonItem = {
  symbol: string
  display_symbol: string
  name: string
  current_price: number | null
  pe_trailing: number | null
  price_to_book: number | null
  roe: number | null
  market_cap_cr: number | null
}

export type CompanyFundamentals = {
  symbol: string
  currency: string
  reporting_period: string
  source: string
  last_updated: string
  data_quality_notes: string[]
  pe_trailing: number | null
  pe_forward: number | null
  price_to_book: number | null
  ev_to_ebitda: number | null
  peg_ratio: number | null
  book_value: number | null
  market_cap: number | null
  market_cap_cr: number | null
  revenue_growth_yoy: number | null
  earnings_growth_yoy: number | null
  operating_margin: number | null
  profit_margin: number | null
  gross_margin: number | null
  roe: number | null
  roce: number | null
  roa: number | null
  total_debt: number | null
  total_debt_cr: number | null
  total_cash: number | null
  total_cash_cr: number | null
  debt_to_equity: number | null
  debt_to_equity_ratio: number | null
  current_ratio: number | null
  quick_ratio: number | null
  interest_coverage: number | null
  operating_cashflow_cr: number | null
  free_cashflow_cr: number | null
  dividend_rate: number | null
  dividend_yield: number | null
  eps_trailing: number | null
  eps_forward: number | null
  beta: number | null
  annual_statements: FinancialStatementRow[]
  quarterly_statements: FinancialStatementRow[]
  results_to: string | null
  growth_as_of: string | null
  growth_is_old: boolean
  ratios_not_used_for: 'banks' | 'etfs' | null
}

export type CompanyTechnicals = {
  symbol: string
  price: number | null
  sma_20: number | null
  sma_50: number | null
  sma_200: number | null
  price_vs_sma20_pct: number | null
  price_vs_sma50_pct: number | null
  price_vs_sma200_pct: number | null
  rsi_14: number | null
  rsi_condition: string
  macd: number | null
  macd_signal: number | null
  macd_histogram: number | null
  macd_trend: string
  avg_volume_20d: number | null
  volume: number | null
  volume_ratio: number | null
  pivot_point: number | null
  support_1: number | null
  support_2: number | null
  resistance_1: number | null
  resistance_2: number | null
  trend_short_term: string
  trend_long_term: string
  last_updated: string | null
}

export type RiskIndicator = {
  name: string
  category: string
  status: string
  value_display: string
  explanation: string
}

export type CompanyRisk = {
  symbol: string
  volatility_1y_annualized: number | null
  max_drawdown_1y: number | null
  beta: number | null
  debt_to_equity: number | null
  current_ratio: number | null
  leverage_risk: string | null
  liquidity_risk: string | null
  overall_risk_rating: string | null
  risk_indicators: RiskIndicator[]
  last_updated: string | null
}

export type ValuationScenario = {
  scenario: string
  target_price: number
  implied_upside_pct: number
}

export type CompanyValuationScenarios = {
  symbol: string
  current_price: number | null
  pe_trailing: number | null
  eps_trailing: number | null
  price_to_book: number | null
  graham_number: number | null
  scenarios: ValuationScenario[]
  analysts_count: number | null
  scenarios_note: string | null
  last_updated: string | null
}

export type CompanyResearchBundle = {
  symbol: string
  overview: CompanyOverview
  fundamentals: CompanyFundamentals
  technicals: CompanyTechnicals
  valuation: CompanyValuationScenarios
  risk: CompanyRisk
  last_updated: string
}

export type AIResearchTone = 'positive' | 'neutral' | 'negative'

export type AIResearchPoint = {
  title: string
  detail: string
  tone: AIResearchTone
  source_ids: string[]
}

export type AIResearchClaim = {
  text: string
  source_ids: string[]
}

export type AIAnalystCall = {
  broker: string
  call: 'buy' | 'hold' | 'sell'
  target_price: number | null
  source_id: string
}

export type AIResearchContent = {
  stance: 'bullish' | 'neutral' | 'bearish'
  headline: string
  performance: AIResearchPoint[]
  news: AIResearchPoint[]
  analyst_calls: AIAnalystCall[]
  // Reports saved before the AI summary existed have plain text here and no summary.
  bull_points: (string | AIResearchClaim)[]
  bear_points: (string | AIResearchClaim)[]
  summary: string | null
  watch_next: AIResearchClaim[]
  section_notes: {
    valuation: string | null
    health: string | null
    risk: string | null
    chart: string | null
  }
}

export type AIResearchSource = {
  id: string
  name: string
  title: string | null
  data_as_of: string | null
  url: string | null
}

export type AnalystConsensus = {
  rating: string | null
  analysts_count: number | null
  target_mean: number | null
  target_high: number | null
  target_low: number | null
  current_price: number | null
  upside_pct: number | null
}

export type AIResearchReport = {
  id: number
  symbol: string
  company_name: string
  asset_type: string
  model_id: string
  prompt_version: string
  created_at: string
  evidence_as_of: string
  evidence_sources: AIResearchSource[]
  consensus: AnalystConsensus | null
  report: AIResearchContent
  data_gaps: string[]
  changes: { since: string; items: string[] } | null
  headline_count: number
  results_to: string | null
  cached: boolean
}

// ── AI portfolio & spending insights ──

export type InsightCategory = 'portfolio' | 'stocks' | 'spending' | 'savings' | 'goals'
export type InsightTone = 'positive' | 'neutral' | 'warning' | 'negative'
export type StockVerdict = 'has_potential' | 'mixed' | 'weak'

export type InsightItem = {
  category: InsightCategory
  tone: InsightTone
  title: string
  detail: string
  symbol: string | null
}

export type StockWatchItem = {
  symbol: string
  verdict: StockVerdict
  reason: string
  key_signals: string[]
}

export type InsightHoldingFact = {
  symbol: string
  name: string
  asset_type: string
  weight_pct: number
  return_pct: number
  signals: Record<string, number | string | null>
}

export type PortfolioInsights = {
  id: number
  created_at: string
  model_id: string
  cached: boolean
  spending_month: string | null
  holdings: InsightHoldingFact[]
  content: {
    headline: string
    overall_tone: 'positive' | 'neutral' | 'caution' | 'concern'
    insights: InsightItem[]
    stock_watch: StockWatchItem[]
  }
}

export type MarketIndexItem = {
  name: string
  symbol: string
  price: number | null
  change: number | null
  change_pct: number | null
  currency: string
  matching_etf: string | null
  status: string
}

export type MarketMoverItem = {
  symbol: string
  display_symbol: string
  name: string
  sector: string | null
  price: number | null
  change: number | null
  change_pct: number | null
  volume_display: string | null
}

export type MarketNewsItem = {
  id: string
  title: string
  summary: string
  source: string
  published_at: string
  category: string
  sentiment: 'BULLISH' | 'NEUTRAL' | 'BEARISH'
  related_symbols: string[]
  url?: string | null
}

export type MarketMoveExplainer = {
  direction: 'UP' | 'DOWN' | 'FLAT' | 'UNKNOWN'
  headline: string
  summary: string
  reasons: { text: string; source_ids: string[] }[]
  index_moves: string[]
  generated_by: 'AI' | 'HEADLINES'
}

export type MarketNewsFeed = {
  explainer: MarketMoveExplainer | null
  items: MarketNewsItem[]
  last_updated: string
}

export type AIMarketPulse = {
  sentiment: string
  headline: string
  summary: string
  key_drivers: string[]
  last_updated: string
}

export type ResearchHomeData = {
  indices: MarketIndexItem[]
  top_gainers: MarketMoverItem[]
  top_losers: MarketMoverItem[]
  most_active: MarketMoverItem[]
  ai_pulse: AIMarketPulse
  latest_news: MarketNewsItem[]
  last_updated: string
}

export type CompanyFinancialRatios = CompanyFundamentals

export type ResearchWatchlistItem = {
  id: number
  watchlist_id: number
  symbol: string
  display_symbol?: string
  name: string
  asset_type: 'STOCK' | 'ETF'
  notes: string | null
  target_price: number | string | null
  added_price: number | string | null
  current_price: number | null
  change: number | null
  change_percent: number | null
  has_saved_thesis?: boolean
  created_at: string
}

export type ResearchWatchlist = {
  id: number
  name: string
  description: string | null
  is_default: boolean
  created_at: string
  updated_at: string
  items: ResearchWatchlistItem[]
}

export type SavedResearchNote = {
  id: number
  symbol: string
  company_name: string
  title: string
  thesis: string
  rating: 'BULLISH' | 'NEUTRAL' | 'BEARISH'
  target_price: number | string | null
  horizon: string | null
  created_at: string
  updated_at: string
}

export type ResearchWatchlistPayload = {
  name: string
  description?: string | null
  is_default?: boolean
}

export type ResearchWatchlistItemPayload = {
  symbol: string
  name: string
  asset_type?: 'STOCK' | 'ETF'
  notes?: string | null
  target_price?: number | string | null
  added_price?: number | string | null
}

export type SavedResearchNotePayload = {
  symbol: string
  company_name: string
  title: string
  thesis: string
  rating: 'BULLISH' | 'NEUTRAL' | 'BEARISH'
  target_price?: number | string | null
  horizon?: string | null
}

export type CashflowEntry = {
  id: number
  month: string
  entry_type: 'income' | 'expense'
  category: string
  source: string | null
  amount: string | number
  notes: string | null
  created_at: string
  updated_at: string
}

export type CashflowCategoryBreakdownItem = {
  category: string
  amount: string | number
  percentage: string | number
}

export type CashflowSummary = {
  month: string
  total_income: string | number
  total_expense: string | number
  net_savings: string | number
  savings_rate: string | number
  income_count: number
  expense_count: number
  expenses_by_category: CashflowCategoryBreakdownItem[]
  income_by_category: CashflowCategoryBreakdownItem[]
}

export type CashflowEntryPayload = {
  month: string
  entry_type: 'income' | 'expense'
  category: string
  source: string | null
  amount: string
  notes: string | null
}

export type PortfolioIntelligenceAllocationItem = {
  key: string
  label: string
  amount: string | number
  percentage: string | number
  kind: string
  items: WealthBucketItem[]
}

export type PortfolioIntelligenceHoldingMover = {
  id: number
  symbol: string
  company_name: string
  asset_type: string
  country: string
  current_value: string | number
  pnl: string | number
  return_pct: string | number
}

export type PortfolioIntelligence = {
  net_worth: {
    total_assets: string | number
    total_liabilities: string | number
    net_worth: string | number
    liquid_assets: string | number
    long_term_assets: string | number
    credit_exposure: string | number
  }
  asset_allocation: PortfolioIntelligenceAllocationItem[]
  risk_allocation: PortfolioIntelligenceAllocationItem[]
  liquidity: {
    immediate_cash: string | number
    market_linked: string | number
    locked_long_term: string | number
    liabilities: string | number
  }
  performance: {
    has_snapshots: boolean
    latest_snapshot_date: string | null
    latest_snapshot_value: string | number
    latest_snapshot_return_pct: string | number
    message: string | null
  }
  top_movers: {
    biggest_gainers: PortfolioIntelligenceHoldingMover[]
    biggest_losers: PortfolioIntelligenceHoldingMover[]
    largest_allocation: PortfolioIntelligenceAllocationItem | null
    attention: Array<{
      label: string
      detail: string
      tone: string
    }>
  }
  insights: string[]
  cashflow_context: {
    month: string | null
    income: string | number
    spend: string | number
    savings: string | number
    savings_rate: string | number
    has_data: boolean
    note: string
  }
}

export type PortfolioRange = '1M' | '3M' | '6M' | '1Y' | 'ALL'

export type PortfolioPerformanceSnapshot = {
  date: string
  timestamp: string
  total_value: string | number
  net_worth: string | number | null
  invested_value: string | number | null
}

export type PortfolioPerformancePredictionPoint = {
  date: string
  estimated_value: string | number
}

export type PortfolioPerformancePrediction = {
  available: boolean
  method: 'median_daily_return' | 'linear_regression' | 'insufficient_data'
  confidence: 'low' | 'medium' | 'high' | null
  reason: string
  points: PortfolioPerformancePredictionPoint[]
  estimated_change_amount: string | number | null
  estimated_change_pct: string | number | null
}

export type PortfolioPerformanceSummary = {
  first_value: string | number | null
  latest_value: string | number | null
  change_amount: string | number | null
  change_pct: string | number | null
  snapshot_count: number
  projected_value: string | number | null
  projected_change_pct: string | number | null
}

export type PortfolioPerformanceData = {
  range: PortfolioRange
  start_date: string
  end_date: string
  snapshots: PortfolioPerformanceSnapshot[]
  prediction: PortfolioPerformancePrediction
  summary: PortfolioPerformanceSummary
}

export type AnalyticsMetricWindow = {
  income: string | number
  expense: string | number
  net_savings: string | number
  savings_rate: string | number | null
  has_data: boolean
}

export type AnalyticsCategoryAverageItem = {
  category: string
  average_amount: string | number
  total_amount: string | number
  percentage_of_avg_spend: string | number | null
  percentage_of_avg_income: string | number | null
  months_present: number
}

export type AnalyticsMonthlyTrendItem = {
  month: string
  income: string | number
  expense: string | number
  net_savings: string | number
  savings_rate: string | number | null
}

export type AnalyticsFocusItem = {
  type: string
  severity: 'healthy' | 'watch' | 'risk'
  title: string
  message: string
  action: string
}

export type AnalyticsSummary = {
  cashflow_analytics: {
    months_count: number
    tracked_months: string[]
    current_month: string | null
    current_month_summary: AnalyticsMetricWindow
    average_monthly_summary: AnalyticsMetricWindow
    cash_buffer_months: string | number | null
    average_expense_by_category: AnalyticsCategoryAverageItem[]
    average_income_by_category: AnalyticsCategoryAverageItem[]
    current_expense_by_category: AnalyticsCategoryAverageItem[]
    current_income_by_category: AnalyticsCategoryAverageItem[]
    monthly_trend: AnalyticsMonthlyTrendItem[]
    top_spending_categories: Array<{
      category: string
      average_amount: string | number
      percentage_of_avg_spend: string | number
    }>
    focus_items: AnalyticsFocusItem[]
  }
  investment_analytics: {
    total_assets: string | number
    total_liabilities: string | number
    net_worth: string | number
    bucket_allocation: Array<{
      key: string
      label: string
      value: string | number
      percentage: string | number
      items_count: number
    }>
    top_holdings: Array<{
      name: string
      symbol: string
      value: string | number
      percentage_of_portfolio: string | number
      return_pct: string | number | null
    }>
    investment_focus_items: AnalyticsFocusItem[]
  }
  goals_analytics: {
    total_goals: number
    completed_count: number
    on_track_count: number
    watch_count: number
    behind_count: number
    largest_shortfall_goal_name: string | null
    largest_shortfall_amount: string | number
    monthly_saving_needed_total: string | number
    summary: FinancialGoalSummary
  }
}

export type MonthlyCashflowReportRow = {
  month: string
  total_income: string | number
  total_expense: string | number
  net_savings: string | number
  savings_rate: string | number | null
  top_expense_category: string | null
  top_income_source: string | null
}

export type MonthlyCashflowReport = {
  rows: MonthlyCashflowReportRow[]
}

export type CreditCardBillPaymentsReportRow = {
  bill_id: number
  credit_card_id: number
  card_name: string
  billing_cycle_start: string | null
  billing_cycle_end: string | null
  bill_generated_date: string | null
  due_date: string | null
  bill_amount: string | number
  paid_amount: string | number | null
  paid_date: string | null
  status: CreditCardBill['status']
  notes: string | null
}

export type CreditCardBillPaymentsReport = {
  rows: CreditCardBillPaymentsReportRow[]
}

export type NetWorthSnapshotReportRow = {
  date: string
  portfolio_value: string | number
  change_amount: string | number | null
  change_pct: string | number | null
  created_at: string
  updated_at: string
}

export type NetWorthSnapshotReport = {
  rows: NetWorthSnapshotReportRow[]
}

export type InvestmentHoldingsReportRow = {
  holding_id: number
  symbol: string
  company_name: string
  asset_type: string
  country: string
  invested_value: string | number
  current_value: string | number
  pnl: string | number
  return_pct: string | number
  quantity: string | number
  avg_buy_price: string | number
  current_price: string | number
  last_updated: string
}

export type InvestmentHoldingsReport = {
  rows: InvestmentHoldingsReportRow[]
}

export type TaxYear = {
  id: number
  user_id: string
  financial_year: string
  assessment_year: string | null
  status: 'Draft' | 'Filed' | 'Verified'
  filed_at: string | null
  created_at: string
  updated_at: string
}

export type TaxIncomeItem = {
  id: number
  tax_year_id: number
  income_type: 'salary' | 'interest' | 'dividend' | 'capital_gains' | 'freelance' | 'other'
  source: string | null
  description: string | null
  gross_amount: string | number
  exempt_amount: string | number
  taxable_amount: string | number | null
  tds_amount: string | number
  received_date: string | null
  created_at: string
  updated_at: string
}

export type TaxDeduction = {
  id: number
  tax_year_id: number
  section: 'STANDARD_DEDUCTION' | 'NPS_EMPLOYER' | 'OTHER_ALLOWED' | 'INFO_ONLY'
  description: string | null
  amount: string | number
  eligible_amount: string | number | null
  proof_status: 'missing' | 'available' | 'verified'
  created_at: string
  updated_at: string
}

export type TaxDocument = {
  id: number
  tax_year_id: number
  document_type: 'FORM_16' | 'AIS' | 'TIS' | 'FORM_26AS' | 'CAPITAL_GAINS_STATEMENT' | 'BANK_INTEREST_CERTIFICATE' | 'OTHER'
  name: string
  status: 'missing' | 'uploaded' | 'verified'
  file_name: string | null
  file_path: string | null
  notes: string | null
  uploaded_at: string | null
  created_at: string
  updated_at: string
}

export type TaxPayment = {
  id: number
  tax_year_id: number
  payment_type: 'tds' | 'advance_tax' | 'self_assessment_tax' | 'refund'
  amount: string | number
  payment_date: string | null
  challan_or_reference: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type TaxYearSummary = {
  tax_year: TaxYear
  income_summary: {
    gross_income: string | number
    exempt_income: string | number
    taxable_income_before_adjustments: string | number
    by_type: Array<{
      income_type: TaxIncomeItem['income_type']
      gross_amount: string | number
      taxable_amount: string | number
      tds_amount: string | number
    }>
  }
  new_regime_estimate: {
    taxable_income: string | number
    standard_deduction: string | number
    allowed_adjustments: string | number
    tax_before_rebate: string | number
    rebate: string | number
    tax_before_cess: string | number
    cess: string | number
    total_tax: string | number
    effective_tax_rate: string | number | null
  }
  tds_summary: {
    total_tds: string | number
    total_advance_tax: string | number
    total_self_assessment_tax: string | number
    total_refunds_received: string | number
    total_tax_paid_or_credited: string | number
  }
  payable_summary: {
    net_tax_balance: string | number
    estimated_refund: string | number
    estimated_payable: string | number
    balance_label: 'refund' | 'payable' | 'settled' | string
  }
  documents_summary: {
    total_required: number
    available_count: number
    verified_count: number
    missing_count: number
    readiness_score: string | number
    missing_documents: string[]
  }
  filing_readiness: {
    status: 'not_ready' | 'in_progress' | 'ready'
    message: string
    checklist: Array<{ label: string; done: boolean }>
    disclaimer: string
  }
}

export type TaxYearPayload = {
  financial_year: string
  assessment_year: string | null
  status: TaxYear['status']
  filed_at: string | null
}

export type TaxIncomeItemPayload = {
  income_type: TaxIncomeItem['income_type']
  source: string | null
  description: string | null
  gross_amount: string
  exempt_amount: string
  taxable_amount: string | null
  tds_amount: string
  received_date: string | null
}

export type TaxDeductionPayload = {
  section: TaxDeduction['section']
  description: string | null
  amount: string
  eligible_amount: string | null
  proof_status: TaxDeduction['proof_status']
}

export type TaxDocumentPayload = {
  document_type: TaxDocument['document_type']
  name: string
  status: TaxDocument['status']
  file_name: string | null
  file_path: string | null
  notes: string | null
  uploaded_at: string | null
}

export type TaxPaymentPayload = {
  payment_type: TaxPayment['payment_type']
  amount: string
  payment_date: string | null
  challan_or_reference: string | null
  notes: string | null
}

export type ApiValidationError = {
  path: string
  message: string
}

export class ApiError extends Error {
  status: number
  validationErrors: ApiValidationError[]

  constructor(message: string, status: number, validationErrors: ApiValidationError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.validationErrors = validationErrors
  }
}

export function getStoredAuthToken() {
  return ''
}

export function setStoredAuthToken(token: string) {
  void token
}

type FetchOptions = RequestInit & {
  signal?: AbortSignal
}

export type BulkPriceRefreshResponse = {
  updated_count: number
  failed_count: number
  failures: Array<{ holding_id: number; symbol: string; reason: string }>
  market_open: boolean
}

/** `live` is the cheap polling mode: the backend skips prices that cannot have changed. */
export function refreshHoldingPrices(live = false) {
  return apiFetch<BulkPriceRefreshResponse>(`/api/holdings/refresh-prices${live ? '?live=true' : ''}`, {
    method: 'POST',
  })
}

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { headers: optionHeaders, ...requestOptions } = options
  const url = `${API_BASE_URL}${path}`
  const method = (requestOptions.method ?? 'GET').toUpperCase()
  const hasBody = requestOptions.body !== undefined && requestOptions.body !== null

  let response: Response
  try {
    response = await fetch(url, {
      ...requestOptions,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(optionHeaders ?? {}),
      },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }

    const message = error instanceof Error ? error.message : 'Network request failed'
    if (message.includes('Failed to fetch')) {
      throw new ApiError('Network/preflight failed. Check backend terminal for OPTIONS/PATCH logs.', 0)
    }
    throw new ApiError(`${method} ${url} failed: ${message}`, 0)
  }

  if (response.status === 204) {
    return undefined as T
  }

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? ''
    const text = await response.text()

    if (contentType.includes('application/json') && text) {
      try {
        const payload = JSON.parse(text) as unknown
        if (payload && typeof payload === 'object' && 'detail' in payload) {
          const detail = (payload as { detail: unknown }).detail
          if (Array.isArray(detail)) {
            const validationErrors = detail
              .map((item) => {
                if (!item || typeof item !== 'object') {
                  return null
                }
                const path = Array.isArray((item as { loc?: unknown }).loc)
                  ? (item as { loc?: Array<string | number> }).loc?.slice(1).join('.')
                  : ''
                const message = typeof (item as { msg?: unknown }).msg === 'string' ? (item as { msg: string }).msg : 'Invalid value'
                return {
                  path,
                  message,
                }
              })
              .filter((item): item is ApiValidationError => item !== null)

            throw new ApiError('Validation failed', response.status, validationErrors)
          }

          if (typeof detail === 'string') {
            throw new ApiError(detail, response.status)
          }
        }
        throw new ApiError(JSON.stringify(payload, null, 2), response.status)
      } catch (parseError) {
        if (parseError instanceof ApiError) {
          throw parseError
        }
        throw new ApiError(text, response.status)
      }
    }

    throw new ApiError(text || `Request failed with status ${response.status}`, response.status)
  }

  const text = await response.text()
  if (!text) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return JSON.parse(text) as T
  }

  return text as T
}

export function getBankAccounts(signal?: AbortSignal) {
  return apiFetch<BankAccount[]>('/api/bank-accounts', { signal })
}

export function getBankAccountsSummary(signal?: AbortSignal) {
  return apiFetch<BankAccountsSummary>('/api/bank-accounts/summary', { signal })
}

export function createBankAccount(payload: BankAccountPayload) {
  return apiFetch<BankAccount>('/api/bank-accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getCreditCardBills(filters?: {
  cardId?: number
  status?: CreditCardBill['status']
  fromDate?: string
  toDate?: string
}, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (filters?.cardId !== undefined) params.set('card_id', String(filters.cardId))
  if (filters?.status) params.set('status', filters.status)
  if (filters?.fromDate) params.set('from_date', filters.fromDate)
  if (filters?.toDate) params.set('to_date', filters.toDate)
  const query = params.toString()
  return apiFetch<CreditCardBill[]>(`/api/credit-card-bills${query ? `?${query}` : ''}`, { signal })
}

export function getCreditCards(signal?: AbortSignal) {
  return apiFetch<CreditCard[]>('/api/credit-cards', { signal })
}

export function getCreditCardBillHistory(cardId: number, signal?: AbortSignal) {
  return apiFetch<CreditCardBill[]>(`/api/credit-cards/${cardId}/bills`, { signal })
}

export function markCreditCardPaid(cardId: number, payload: MarkCreditCardPaidPayload) {
  return apiFetch<MarkCreditCardPaidResponse>(`/api/credit-cards/${cardId}/mark-paid`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateCreditCardBill(billId: number, payload: Partial<CreditCardBill>) {
  return apiFetch<CreditCardBill>(`/api/credit-card-bills/${billId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteCreditCardBill(billId: number) {
  return apiFetch<void>(`/api/credit-card-bills/${billId}`, {
    method: 'DELETE',
  })
}

export function updateBankAccount(accountId: number, payload: BankAccountPayload) {
  return apiFetch<BankAccount>(`/api/bank-accounts/${accountId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteBankAccount(accountId: number) {
  return apiFetch<void>(`/api/bank-accounts/${accountId}`, {
    method: 'DELETE',
  })
}

export function getFixedSavingsAccounts(signal?: AbortSignal) {
  return apiFetch<FixedSavingsAccount[]>('/api/fixed-savings', { signal })
}

export function getFixedSavingsSummary(signal?: AbortSignal) {
  return apiFetch<FixedSavingsSummary>('/api/fixed-savings/summary', { signal })
}

export function getDeposits(signal?: AbortSignal) {
  return apiFetch<Deposit[]>('/api/deposits', { signal })
}

export function getDepositsSummary(signal?: AbortSignal) {
  return apiFetch<DepositSummary>('/api/deposits/summary', { signal })
}

export function createDeposit(payload: DepositPayload) {
  return apiFetch<Deposit>('/api/deposits', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateDeposit(depositId: number, payload: DepositPayload) {
  return apiFetch<Deposit>(`/api/deposits/${depositId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteDeposit(depositId: number) {
  return apiFetch<void>(`/api/deposits/${depositId}`, {
    method: 'DELETE',
  })
}

export function createFixedSavingsAccount(payload: FixedSavingsAccountPayload) {
  return apiFetch<FixedSavingsAccount>('/api/fixed-savings', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateFixedSavingsAccount(accountId: number, payload: FixedSavingsAccountPayload) {
  return apiFetch<FixedSavingsAccount>(`/api/fixed-savings/${accountId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteFixedSavingsAccount(accountId: number) {
  return apiFetch<void>(`/api/fixed-savings/${accountId}`, {
    method: 'DELETE',
  })
}

export function getMarriagePlan(signal?: AbortSignal) {
  return apiFetch<MarriagePlan | null>('/api/marriage-plan', { signal })
}

export function createMarriagePlan(payload: MarriagePlanPayload) {
  return apiFetch<MarriagePlan>('/api/marriage-plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateMarriagePlan(payload: Partial<MarriagePlanPayload>) {
  return apiFetch<MarriagePlan>('/api/marriage-plan', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function createMarriageBudgetItem(payload: MarriageBudgetItemPayload) {
  return apiFetch<MarriageBudgetItem>('/api/marriage-plan/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateMarriageBudgetItem(itemId: number, payload: Partial<MarriageBudgetItemPayload>) {
  return apiFetch<MarriageBudgetItem>(`/api/marriage-plan/items/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteMarriageBudgetItem(itemId: number) {
  return apiFetch<void>(`/api/marriage-plan/items/${itemId}`, {
    method: 'DELETE',
  })
}

export function createGoalForMarriageBudgetItem(itemId: number) {
  return apiFetch<MarriageBudgetItem>(`/api/marriage-plan/items/${itemId}/create-goal`, {
    method: 'POST',
  })
}

export function getInsurancePolicies(signal?: AbortSignal) {
  return apiFetch<InsurancePolicy[]>('/api/insurance-policies', { signal })
}

export function getInsurancePolicySummary(signal?: AbortSignal) {
  return apiFetch<InsurancePolicySummary>('/api/insurance-policies/summary', { signal })
}

export function getInsurancePolicyDetail(policyId: number, signal?: AbortSignal) {
  return apiFetch<InsurancePolicyDetail>(`/api/insurance-policies/${policyId}`, { signal })
}

export function createInsurancePolicy(payload: InsurancePolicyPayload) {
  return apiFetch<InsurancePolicy>('/api/insurance-policies', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateInsurancePolicy(policyId: number, payload: InsurancePolicyPayload) {
  return apiFetch<InsurancePolicy>(`/api/insurance-policies/${policyId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteInsurancePolicy(policyId: number) {
  return apiFetch<void>(`/api/insurance-policies/${policyId}`, {
    method: 'DELETE',
  })
}

export function createPremiumPayment(policyId: number, payload: PremiumPaymentPayload) {
  return apiFetch<PremiumPayment>(`/api/insurance-policies/${policyId}/premium-payments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updatePremiumPayment(policyId: number, paymentId: number, payload: PremiumPaymentPayload) {
  return apiFetch<PremiumPayment>(`/api/insurance-policies/${policyId}/premium-payments/${paymentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deletePremiumPayment(policyId: number, paymentId: number) {
  return apiFetch<void>(`/api/insurance-policies/${policyId}/premium-payments/${paymentId}`, {
    method: 'DELETE',
  })
}

export function createSurvivalBenefit(policyId: number, payload: SurvivalBenefitPayload) {
  return apiFetch<SurvivalBenefit>(`/api/insurance-policies/${policyId}/survival-benefits`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateSurvivalBenefit(policyId: number, benefitId: number, payload: SurvivalBenefitPayload) {
  return apiFetch<SurvivalBenefit>(`/api/insurance-policies/${policyId}/survival-benefits/${benefitId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteSurvivalBenefit(policyId: number, benefitId: number) {
  return apiFetch<void>(`/api/insurance-policies/${policyId}/survival-benefits/${benefitId}`, {
    method: 'DELETE',
  })
}

export function getFinancialGoals(activeOnly?: boolean, signal?: AbortSignal) {
  const query = typeof activeOnly === 'boolean' ? `?active_only=${activeOnly}` : ''
  return apiFetch<FinancialGoal[]>(`/api/goals${query}`, { signal })
}

export function getFinancialGoalsSummary(signal?: AbortSignal) {
  return apiFetch<FinancialGoalSummary>('/api/goals/summary', { signal })
}

export function createFinancialGoal(payload: FinancialGoalPayload) {
  return apiFetch<FinancialGoal>('/api/goals', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateFinancialGoal(goalId: number, payload: Partial<FinancialGoalPayload>) {
  return apiFetch<FinancialGoal>(`/api/goals/${goalId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function markFinancialGoalAchieved(goalId: number, payload: GoalAchievementPayload) {
  return apiFetch<FinancialGoal>(`/api/goals/${goalId}/mark-achieved`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function createQuickAchievement(payload: QuickAchievementPayload) {
  return apiFetch<FinancialGoal>('/api/goals/quick-achievement', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteFinancialGoal(goalId: number) {
  return apiFetch<void>(`/api/goals/${goalId}`, {
    method: 'DELETE',
  })
}

export function getGoalEMIPayments(goalId: number, signal?: AbortSignal) {
  return apiFetch<EMIPayment[]>(`/api/goals/${goalId}/emi-payments`, { signal })
}

export function createGoalEMIPayment(goalId: number, payload: Omit<EMIPaymentPayload, 'goal_id'>) {
  return apiFetch<EMIPayment>(`/api/goals/${goalId}/emi-payments`, {
    method: 'POST',
    body: JSON.stringify({ ...payload, goal_id: goalId }),
  })
}

export function deleteGoalEMIPayment(goalId: number, paymentId: number) {
  return apiFetch<void>(`/api/goals/${goalId}/emi-payments/${paymentId}`, {
    method: 'DELETE',
  })
}

export function getGoalHomeContributions(goalId: number, signal?: AbortSignal) {
  return apiFetch<HomeContribution[]>(`/api/goals/${goalId}/home-contributions`, { signal })
}

export function getHomeContributions(signal?: AbortSignal) {
  return apiFetch<HomeContribution[]>('/api/home-contributions', { signal })
}

export function createHomeContribution(payload: HomeContributionPayload) {
  return apiFetch<HomeContribution>('/api/home-contributions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteHomeContribution(contributionId: number) {
  return apiFetch<void>(`/api/home-contributions/${contributionId}`, { method: 'DELETE' })
}

export function getFriendLoans(filters?: { status?: string; search?: string }, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (filters?.status) params.set('status', filters.status)
  if (filters?.search) params.set('search', filters.search)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiFetch<FriendLoan[]>(`/api/friend-loans${qs}`, { signal })
}

export function getFriendLoansSummary(signal?: AbortSignal) {
  return apiFetch<FriendLoanSummary>('/api/friend-loans/summary', { signal })
}

export function createFriendLoan(payload: FriendLoanPayload) {
  return apiFetch<FriendLoan>('/api/friend-loans', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateFriendLoan(loanId: number, payload: Partial<FriendLoanPayload>) {
  return apiFetch<FriendLoan>(`/api/friend-loans/${loanId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteFriendLoan(loanId: number) {
  return apiFetch<void>(`/api/friend-loans/${loanId}`, { method: 'DELETE' })
}

export function createFriendLoanRepayment(loanId: number, payload: FriendLoanRepaymentPayload) {
  return apiFetch<FriendLoan>(`/api/friend-loans/${loanId}/repayments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteFriendLoanRepayment(loanId: number, repaymentId: number) {
  return apiFetch<FriendLoan>(`/api/friend-loans/${loanId}/repayments/${repaymentId}`, {
    method: 'DELETE',
  })
}

export function getCashflowEntries(month?: string, signal?: AbortSignal) {
  const query = month ? `?month=${encodeURIComponent(month)}` : ''
  return apiFetch<CashflowEntry[]>(`/api/cashflow${query}`, { signal })
}

export function getCashflowSummary(month?: string, signal?: AbortSignal) {
  const query = month ? `?month=${encodeURIComponent(month)}` : ''
  return apiFetch<CashflowSummary>(`/api/cashflow/summary${query}`, { signal })
}

export function getCashflowMonths(signal?: AbortSignal) {
  return apiFetch<string[]>('/api/cashflow/months', { signal })
}

export function createCashflowEntry(payload: CashflowEntryPayload) {
  return apiFetch<CashflowEntry>('/api/cashflow', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateCashflowEntry(entryId: number, payload: CashflowEntryPayload) {
  return apiFetch<CashflowEntry>(`/api/cashflow/${entryId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteCashflowEntry(entryId: number) {
  return apiFetch<void>(`/api/cashflow/${entryId}`, {
    method: 'DELETE',
  })
}

export function getPortfolioIntelligence(signal?: AbortSignal) {
  return apiFetch<PortfolioIntelligence>('/api/portfolio/intelligence', { signal })
}

export function getAnalyticsSummary(signal?: AbortSignal) {
  return apiFetch<AnalyticsSummary>('/api/analytics/summary', { signal })
}

export function getMarketOverview(signal?: AbortSignal) {
  return apiFetch<MarketOverviewItem[]>('/api/market/overview', { signal })
}

export function getDashboardSummary(signal?: AbortSignal) {
  return apiFetch<DashboardSummary>('/api/dashboard/summary', { signal })
}

export function getHoldings(signal?: AbortSignal) {
  return apiFetch<Holding[]>('/api/holdings', { signal })
}

export function getInvestmentTransactions(investmentId?: number, signal?: AbortSignal) {
  const query = investmentId ? `?investment_id=${investmentId}` : ''
  return apiFetch<InvestmentTransaction[]>(`/api/investment-transactions${query}`, { signal })
}

export function createInvestmentTransaction(investmentId: number, payload: InvestmentTransactionPayload) {
  return apiFetch<InvestmentTransaction>(`/api/investment-transactions/investments/${investmentId}`, {
    method: 'POST', body: JSON.stringify(payload),
  })
}

export function updateInvestmentTransaction(id: number, payload: InvestmentTransactionPayload) {
  return apiFetch<InvestmentTransaction>(`/api/investment-transactions/${id}`, {
    method: 'PATCH', body: JSON.stringify(payload),
  })
}

export function deleteInvestmentTransaction(id: number) {
  return apiFetch<void>(`/api/investment-transactions/${id}`, { method: 'DELETE' })
}

export function getHoldingsAnalytics(signal?: AbortSignal) {
  return apiFetch<HoldingsAnalyticsResponse>('/api/holdings/analytics', { signal })
}

export type DayChange = {
  change_amount: string | number | null
  change_pct: string | number | null
  market_date: string | null
  items: Array<{ symbol: string; name: string; change_amount: string | number; change_pct: string | number; market_date: string }>
  missing: string[]
}

export function getDayChange(signal?: AbortSignal) {
  return apiFetch<DayChange>('/api/portfolio/day-change', { signal })
}

export function getPortfolioPerformance(range: PortfolioRange, signal?: AbortSignal) {
  return apiFetch<PortfolioPerformanceData>(`/api/portfolio/performance?range=${range}`, { signal })
}

export function getMonthlyCashflowReport(filters?: {
  fromMonth?: string
  toMonth?: string
}, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (filters?.fromMonth) params.set('from_month', filters.fromMonth)
  if (filters?.toMonth) params.set('to_month', filters.toMonth)
  const query = params.toString()
  return apiFetch<MonthlyCashflowReport>(`/api/reports/monthly-cashflow${query ? `?${query}` : ''}`, { signal })
}

export function getCreditCardBillPaymentsReport(filters?: {
  cardId?: number
  status?: CreditCardBill['status']
  fromDate?: string
  toDate?: string
}, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (filters?.cardId !== undefined) params.set('card_id', String(filters.cardId))
  if (filters?.status) params.set('status', filters.status)
  if (filters?.fromDate) params.set('from_date', filters.fromDate)
  if (filters?.toDate) params.set('to_date', filters.toDate)
  const query = params.toString()
  return apiFetch<CreditCardBillPaymentsReport>(`/api/reports/credit-card-bills${query ? `?${query}` : ''}`, { signal })
}

export function getNetWorthSnapshotsReport(signal?: AbortSignal) {
  return apiFetch<NetWorthSnapshotReport>('/api/reports/networth-snapshots', { signal })
}

export function getInvestmentHoldingsReport(signal?: AbortSignal) {
  return apiFetch<InvestmentHoldingsReport>('/api/reports/investment-holdings', { signal })
}

export function getTaxYears(signal?: AbortSignal) {
  return apiFetch<TaxYear[]>('/api/tax/years', { signal })
}

export function getTaxDashboard(taxYearId: number, signal?: AbortSignal) {
  return apiFetch<unknown>(`/api/tax/years/${taxYearId}/dashboard`, { signal })
}

export function createTaxYear(payload: TaxYearPayload) {
  return apiFetch<TaxYear>('/api/tax/years', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTaxYear(taxYearId: number, payload: Partial<TaxYearPayload>) {
  return apiFetch<TaxYear>(`/api/tax/years/${taxYearId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteTaxYear(taxYearId: number) {
  return apiFetch<void>(`/api/tax/years/${taxYearId}`, { method: 'DELETE' })
}

export function getTaxYearSummary(taxYearId: number, signal?: AbortSignal) {
  return apiFetch<TaxYearSummary>(`/api/tax/years/${taxYearId}/summary`, { signal })
}

export function getTaxIncomeItems(taxYearId: number, signal?: AbortSignal) {
  return apiFetch<TaxIncomeItem[]>(`/api/tax/years/${taxYearId}/income`, { signal })
}

export function createTaxIncomeItem(taxYearId: number, payload: TaxIncomeItemPayload) {
  return apiFetch<TaxIncomeItem>(`/api/tax/years/${taxYearId}/income`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTaxIncomeItem(incomeId: number, payload: Partial<TaxIncomeItemPayload>) {
  return apiFetch<TaxIncomeItem>(`/api/tax/income/${incomeId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteTaxIncomeItem(incomeId: number) {
  return apiFetch<void>(`/api/tax/income/${incomeId}`, { method: 'DELETE' })
}

export function getTaxDeductions(taxYearId: number, signal?: AbortSignal) {
  return apiFetch<TaxDeduction[]>(`/api/tax/years/${taxYearId}/deductions`, { signal })
}

export function createTaxDeduction(taxYearId: number, payload: TaxDeductionPayload) {
  return apiFetch<TaxDeduction>(`/api/tax/years/${taxYearId}/deductions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTaxDeduction(deductionId: number, payload: Partial<TaxDeductionPayload>) {
  return apiFetch<TaxDeduction>(`/api/tax/deductions/${deductionId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteTaxDeduction(deductionId: number) {
  return apiFetch<void>(`/api/tax/deductions/${deductionId}`, { method: 'DELETE' })
}

export function getTaxDocuments(taxYearId: number, signal?: AbortSignal) {
  return apiFetch<TaxDocument[]>(`/api/tax/years/${taxYearId}/documents`, { signal })
}

export function createTaxDocument(taxYearId: number, payload: TaxDocumentPayload) {
  return apiFetch<TaxDocument>(`/api/tax/years/${taxYearId}/documents`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTaxDocument(documentId: number, payload: Partial<TaxDocumentPayload>) {
  return apiFetch<TaxDocument>(`/api/tax/documents/${documentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteTaxDocument(documentId: number) {
  return apiFetch<void>(`/api/tax/documents/${documentId}`, { method: 'DELETE' })
}

export function getTaxPayments(taxYearId: number, signal?: AbortSignal) {
  return apiFetch<TaxPayment[]>(`/api/tax/years/${taxYearId}/payments`, { signal })
}

export function createTaxPayment(taxYearId: number, payload: TaxPaymentPayload) {
  return apiFetch<TaxPayment>(`/api/tax/years/${taxYearId}/payments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTaxPayment(paymentId: number, payload: Partial<TaxPaymentPayload>) {
  return apiFetch<TaxPayment>(`/api/tax/payments/${paymentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteTaxPayment(paymentId: number) {
  return apiFetch<void>(`/api/tax/payments/${paymentId}`, { method: 'DELETE' })
}

export function loginUser(email: string, phone: string) {
  return apiFetch<{ authenticated: boolean; token?: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, phone }),
  })
}

export function checkServerHealth() {
  return apiFetch<{ status: string }>('/health')
}

export function checkAuth() {
  return apiFetch<{ authenticated: boolean }>('/api/auth/me')
}

export function logoutUser() {
  return apiFetch<{ authenticated: boolean }>('/api/auth/logout', { method: 'POST' })
}

// ─── Research Workspace APIs ───────────────────────────────────────────────────

export function getResearchHomeData(signal?: AbortSignal, refresh = false) {
  const refreshQuery = refresh ? '?refresh=true' : ''
  return apiFetch<ResearchHomeData>(`/api/research/home${refreshQuery}`, { signal, cache: 'no-store' })
}

export function getMarketNewsFeed(signal?: AbortSignal, refresh = false) {
  const refreshQuery = refresh ? '?refresh=true' : ''
  return apiFetch<MarketNewsFeed>(`/api/research/market-news${refreshQuery}`, { signal, cache: 'no-store' })
}

export function searchResearchSymbols(query: string, assetType = 'ALL', signal?: AbortSignal) {
  const qs = new URLSearchParams({ q: query, asset_type: assetType })
  return apiFetch<ResearchSearchResult[]>(`/api/research/search?${qs}`, { signal })
}

export function getCompanyResearchBundle(symbol: string, signal?: AbortSignal, refresh = false) {
  const refreshQuery = refresh ? '?refresh=true' : ''
  return apiFetch<CompanyResearchBundle>(
    `/api/research/asset/${encodeURIComponent(symbol)}${refreshQuery}`,
    { signal, cache: 'no-store' },
  )
}

export function getAIResearchReports(symbol: string, signal?: AbortSignal) {
  return apiFetch<AIResearchReport[]>(
    `/api/research/asset/${encodeURIComponent(symbol)}/ai-reports`,
    { signal, cache: 'no-store' },
  )
}

export function getCompanyPeers(symbol: string, signal?: AbortSignal) {
  return apiFetch<PeerComparisonItem[]>(`/api/research/asset/${encodeURIComponent(symbol)}/peers`, { signal })
}

export function generateAIResearchReport(symbol: string, refresh = false) {
  const refreshQuery = refresh ? '?refresh=true' : ''
  return apiFetch<AIResearchReport>(
    `/api/research/asset/${encodeURIComponent(symbol)}/ai-reports${refreshQuery}`,
    { method: 'POST', cache: 'no-store' },
  )
}

export function getResearchIPOs(board: IPOBoard, signal?: AbortSignal, refresh = false) {
  const query = new URLSearchParams({ board })
  if (refresh) query.set('refresh', 'true')
  return apiFetch<IPOListingsResponse>(`/api/research/ipos?${query}`, { signal, cache: 'no-store' })
}

export function analyzeIPO(listing: IPOListing) {
  return apiFetch<IPORiskAnalysis>('/api/research/ipos/analyze', {
    method: 'POST',
    body: JSON.stringify({ listing }),
    cache: 'no-store',
  })
}

// ── Stocks → AI View ────────────────────────────────────────────────────────

export type ConcentrationLevel = 'well_diversified' | 'moderately_concentrated' | 'concentrated'

export type AllocationSlice = {
  key: string
  label: string
  value: number
  invested: number
  pnl: number
  return_pct: number | null
  weight_pct: number
  share_pct: number
  holdings_count: number
  symbols: string[]
  weight_change_1m_pp: number | null
  weight_change_3m_pp: number | null
}

export type HoldingSlice = {
  id: number
  symbol: string
  market_symbol: string
  name: string
  instrument: string
  asset_class: string
  sector: string
  industry: string
  market_cap: string
  style: string
  theme: string | null
  rationale: string | null
  classified_by: 'ai' | 'user' | 'pending'
  value: number
  invested: number
  pnl: number
  return_pct: number | null
  weight_pct: number
  pnl_contribution_pct: number | null
}

export type ConcentrationMetrics = {
  level: ConcentrationLevel
  reasons: string[]
  direct_equity_pct: number
  largest_stock: string | null
  top1_weight_pct: number
  top3_weight_pct: number
  top5_weight_pct: number
  effective_holdings: number
  largest_sector: string | null
  largest_sector_weight_pct: number
  equity_sector_count: number
  holdings_count: number
}

export type HistoryPoint = {
  date: string
  value: number
  invested: number
  exposures: Record<string, number>
  sectors: Record<string, number>
}

export type StocksAIView = {
  as_of: string
  total_value: number
  total_invested: number
  total_pnl: number
  total_return_pct: number | null
  exposures: AllocationSlice[]
  instruments: AllocationSlice[]
  sectors: AllocationSlice[]
  market_caps: AllocationSlice[]
  styles: AllocationSlice[]
  holdings: HoldingSlice[]
  classification: { classified: number; total: number; error: string | null }
  concentration: ConcentrationMetrics
  history: HistoryPoint[]
  history_since: string | null
  history_rebuilt: boolean
  history_notes: string[]
}

export type ClassificationOptions = {
  asset_class: string[]
  sector: string[]
  market_cap: string[]
  style: string[]
}

export type ClassificationOverride = {
  asset_class?: string
  sector?: string
  industry?: string
  market_cap?: string
  style?: string
  reset_to_ai?: boolean
}

export function refreshClassifications() {
  return apiFetch<StocksAIView>('/api/portfolio/classifications/refresh', { method: 'POST', cache: 'no-store' })
}

export function getClassificationOptions(signal?: AbortSignal) {
  return apiFetch<ClassificationOptions>('/api/portfolio/classifications/options', { signal })
}

export function overrideClassification(marketSymbol: string, payload: ClassificationOverride) {
  return apiFetch<StocksAIView>(`/api/portfolio/classifications/${encodeURIComponent(marketSymbol)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
}

export type SectorTake = {
  sector: string
  stance: 'overweight' | 'balanced' | 'underweight'
  outlook: 'positive' | 'neutral' | 'cautious'
  comment: string
}

export type SectorInsights = {
  id: number
  created_at: string
  model_id: string
  cached: boolean
  concentration_level: ConcentrationLevel
  content: {
    headline: string
    summary: string
    sectors: SectorTake[]
    risks: { title: string; detail: string }[]
    ideas: { title: string; detail: string }[]
    missing_sectors: string[]
  }
}

export function getStocksAIView(signal?: AbortSignal) {
  return apiFetch<StocksAIView>('/api/portfolio/ai-view', { signal, cache: 'no-store' })
}

export function rebuildHoldingHistory() {
  return apiFetch<StocksAIView>('/api/portfolio/history/rebuild', { method: 'POST', cache: 'no-store' })
}

export function getLatestSectorInsights(signal?: AbortSignal) {
  return apiFetch<SectorInsights | null>('/api/insights/sectors/latest', { signal, cache: 'no-store' })
}

export function generateSectorInsights(refresh = false) {
  return apiFetch<SectorInsights>(`/api/insights/sectors${refresh ? '?refresh=true' : ''}`, {
    method: 'POST',
    cache: 'no-store',
  })
}

// ── Financial Analytics (AI) ────────────────────────────────────────────────

export type PillarKey = 'savings' | 'emergency' | 'credit' | 'investing' | 'goals'

export type FinancialHealthMetrics = {
  as_of: string
  score: number
  grade: 'Excellent' | 'Good' | 'Fair' | 'Needs work'
  pillars: { key: PillarKey; label: string; score: number; metric: string; detail: string }[]
  net_worth: number
  total_assets: number
  total_liabilities: number
  asset_mix: { key: string; label: string; value: number; pct: number }[]
  investment_exposure: { key: string; label: string; value: number; pct: number }[]
  months: { month: string; income: number; expense: number; savings: number; savings_rate: number | null }[]
  months_used: number
  avg_income: number
  avg_expense: number
  avg_surplus: number
  avg_savings_rate: number | null
  emergency_months: number | null
  liquid_cash: number
  categories: {
    category: string
    avg_monthly: number
    share_of_spend_pct: number
    share_of_income_pct: number | null
    last_month: number
    change_vs_avg_pct: number | null
  }[]
  income_sources: { key: string; label: string; value: number; pct: number }[]
  cards: {
    ref: string
    name: string
    limit: number
    used: number
    utilization_pct: number
    due: number
    due_date: string | null
    status: string
  }[]
  card_utilization_pct: number | null
  goals: {
    ref: string
    name: string
    target: number
    current: number
    progress_pct: number
    status: string
    months_remaining: number | null
    required_monthly: number | null
    required_pct_of_surplus: number | null
  }[]
  data_gaps: string[]
}

export type SpendType = 'need' | 'want' | 'saving' | 'debt'
export type SurplusBucket = 'emergency_fund' | 'goals' | 'investing' | 'debt_paydown' | 'lifestyle'

export type FinancialAIReport = {
  id: number
  created_at: string
  model_id: string
  cached: boolean
  score_at_generation: number
  content: {
    headline: string
    summary: string
    pillars: { key: PillarKey; verdict: 'strong' | 'okay' | 'weak'; insight: string; action: string }[]
    priorities: { title: string; detail: string; impact: 'high' | 'medium' | 'low'; pillar: PillarKey }[]
    surplus_plan: { bucket: SurplusBucket; pct: number; monthly_amount: number; reason: string }[]
    spending_types: { category: string; type: SpendType }[]
    spend_split: { type: SpendType; share_of_spend_pct: number; share_of_income_pct: number | null }[]
    spending_insight: string
    goal_notes: { goal_ref: string; note: string }[]
    watchouts: string[]
  }
}

export function getFinancialHealth(signal?: AbortSignal) {
  return apiFetch<FinancialHealthMetrics>('/api/analytics/health', { signal, cache: 'no-store' })
}

export function getLatestFinancialAI(signal?: AbortSignal) {
  return apiFetch<FinancialAIReport | null>('/api/analytics/ai/latest', { signal, cache: 'no-store' })
}

export function generateFinancialAI(refresh = false) {
  return apiFetch<FinancialAIReport>(`/api/analytics/ai${refresh ? '?refresh=true' : ''}`, { method: 'POST', cache: 'no-store' })
}

export function getLatestPortfolioInsights(signal?: AbortSignal) {
  return apiFetch<PortfolioInsights | null>('/api/insights/latest', { signal, cache: 'no-store' })
}

export function generatePortfolioInsights(refresh = false) {
  return apiFetch<PortfolioInsights>(`/api/insights${refresh ? '?refresh=true' : ''}`, {
    method: 'POST',
    cache: 'no-store',
  })
}

export function getCompanyOverview(symbol: string, signal?: AbortSignal) {
  return apiFetch<CompanyOverview>(`/api/research/overview/${encodeURIComponent(symbol)}`, { signal })
}

export function getCompanyFinancialRatios(symbol: string, signal?: AbortSignal) {
  return apiFetch<CompanyFinancialRatios>(`/api/research/financials/${encodeURIComponent(symbol)}`, { signal })
}

export function getCompanyFundamentals(symbol: string, signal?: AbortSignal) {
  return apiFetch<CompanyFundamentals>(`/api/research/fundamentals/${encodeURIComponent(symbol)}`, { signal })
}

export function getCompanyTechnicals(symbol: string, signal?: AbortSignal) {
  return apiFetch<CompanyTechnicals>(`/api/research/technicals/${encodeURIComponent(symbol)}`, { signal })
}

export function getCompanyRisk(symbol: string, signal?: AbortSignal) {
  return apiFetch<CompanyRisk>(`/api/research/risk/${encodeURIComponent(symbol)}`, { signal })
}

export function getCompanyValuation(symbol: string, signal?: AbortSignal) {
  return apiFetch<CompanyValuationScenarios>(`/api/research/valuation/${encodeURIComponent(symbol)}`, { signal })
}

export function getResearchWatchlists(signal?: AbortSignal) {
  return apiFetch<ResearchWatchlist[]>('/api/research/watchlists', { signal })
}

export function createResearchWatchlist(payload: ResearchWatchlistPayload) {
  return apiFetch<ResearchWatchlist>('/api/research/watchlists', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateResearchWatchlist(id: number, payload: Partial<ResearchWatchlistPayload>) {
  return apiFetch<ResearchWatchlist>(`/api/research/watchlists/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteResearchWatchlist(id: number) {
  return apiFetch<void>(`/api/research/watchlists/${id}`, { method: 'DELETE' })
}

export function addResearchWatchlistItem(watchlistId: number, payload: ResearchWatchlistItemPayload) {
  return apiFetch<ResearchWatchlistItem>(`/api/research/watchlists/${watchlistId}/items`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteResearchWatchlistItem(watchlistId: number, itemId: number) {
  return apiFetch<void>(`/api/research/watchlists/${watchlistId}/items/${itemId}`, { method: 'DELETE' })
}

export function getSavedResearchNotes(symbol?: string, signal?: AbortSignal) {
  const qs = symbol ? `?symbol=${encodeURIComponent(symbol)}` : ''
  return apiFetch<SavedResearchNote[]>(`/api/research/notes${qs}`, { signal })
}

export function createSavedResearchNote(payload: SavedResearchNotePayload) {
  return apiFetch<SavedResearchNote>('/api/research/notes', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateSavedResearchNote(id: number, payload: Partial<SavedResearchNotePayload>) {
  return apiFetch<SavedResearchNote>(`/api/research/notes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteSavedResearchNote(id: number) {
  return apiFetch<void>(`/api/research/notes/${id}`, { method: 'DELETE' })
}
