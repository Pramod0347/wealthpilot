import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  checkAuth,
  getAnalyticsSummary,
  getLatestPortfolioInsights,
  getLatestSectorInsights,
  getFinancialHealth,
  getLatestFinancialAI,
  getStocksAIView,
  getBankAccounts,
  getBankAccountsSummary,
  getCashflowEntries,
  getCashflowMonths,
  getCashflowSummary,
  getGoalEMIPayments,
  getGoalHomeContributions,
  getHomeContributions,
  getCreditCardBillHistory,
  getCreditCardBills,
  getCreditCards,
  getDashboardSummary,
  getDeposits,
  getDepositsSummary,
  getFinancialGoals,
  getFinancialGoalsSummary,
  getFixedSavingsAccounts,
  getFixedSavingsSummary,
  getMarriagePlan,
  getInsurancePolicies,
  getInsurancePolicySummary,
  getInsurancePolicyDetail,
  getHoldings,
  getHoldingsAnalytics,
  refreshHoldingPrices,
  getInvestmentHoldingsReport,
  getInvestmentTransactions,
  getMarketOverview,
  getMonthlyCashflowReport,
  getNetWorthSnapshotsReport,
  getPortfolioIntelligence,
  getDayChange,
  getPortfolioPerformance,
  getTaxYears,
  getCreditCardBillPaymentsReport,
  getFriendLoans,
  getFriendLoansSummary,
  searchResearchSymbols,
  getResearchHomeData,
  getResearchIPOs,
  getMarketNewsFeed,
  getCompanyResearchBundle,
  generateAIResearchReport,
  getAIResearchReports,
  getCompanyPeers,
  getCompanyOverview,
  getCompanyFinancialRatios,
  getCompanyFundamentals,
  getCompanyTechnicals,
  getCompanyRisk,
  getCompanyValuation,
  getResearchWatchlists,
  getSavedResearchNotes,
} from '../lib/api'
import { queryKeys } from './queryKeys'
import { istDay } from '../lib/researchLabels'
import type { CreditCardBill, IPOBoard, PortfolioRange } from '../lib/api'

export function useAuthMeQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.authMe,
    queryFn: () => checkAuth(),
    staleTime: 60 * 1000,
    gcTime: 5 * 60 * 1000,
    enabled,
  })
}

export function useDashboardSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.dashboardSummary,
    queryFn: ({ signal }) => getDashboardSummary(signal),
    refetchOnMount: 'always',
  })
}

export function useMarketOverviewQuery() {
  return useQuery({
    queryKey: queryKeys.marketOverview,
    queryFn: ({ signal }) => getMarketOverview(signal),
    refetchInterval: 60 * 1000,
  })
}

const LIVE_PRICE_INTERVAL_MS = 15 * 1000
const IDLE_PRICE_INTERVAL_MS = 60 * 1000

/**
 * Keeps holding prices current while a page showing them is visible: every 15
 * seconds when a relevant market is open, otherwise a once-a-minute check.
 */
export function useLiveHoldingPrices() {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: queryKeys.livePrices,
    queryFn: async () => {
      const result = await refreshHoldingPrices(true)
      if (result.updated_count > 0 || result.market_open) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.holdings })
        void queryClient.invalidateQueries({ queryKey: queryKeys.dashboardSummary })
        // Its "my contribution" counts linked holdings at their live value.
        void queryClient.invalidateQueries({ queryKey: queryKeys.marriagePlan })
      }
      return result
    },
    staleTime: 0,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.market_open ? LIVE_PRICE_INTERVAL_MS : IDLE_PRICE_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  })
}

export function useHoldingsQuery() {
  return useQuery({
    queryKey: queryKeys.holdings,
    queryFn: ({ signal }) => getHoldings(signal),
  })
}

export function useHoldingsAnalyticsQuery() {
  return useQuery({
    queryKey: queryKeys.holdingsAnalytics,
    queryFn: ({ signal }) => getHoldingsAnalytics(signal),
  })
}

export function useInvestmentTransactionsQuery(investmentId?: number, enabled = true) {
  return useQuery({
    queryKey: queryKeys.investmentTransactions(investmentId),
    queryFn: ({ signal }) => getInvestmentTransactions(investmentId, signal),
    enabled,
  })
}

export function usePortfolioPerformanceQuery(range: PortfolioRange) {
  return useQuery({
    queryKey: queryKeys.portfolioPerformance(range),
    queryFn: ({ signal }) => getPortfolioPerformance(range, signal),
  })
}

export function useDayChangeQuery() {
  return useQuery({
    queryKey: queryKeys.dayChange,
    queryFn: ({ signal }) => getDayChange(signal),
    refetchInterval: 60 * 1000,
  })
}

export function usePortfolioIntelligenceQuery() {
  return useQuery({
    queryKey: queryKeys.portfolioIntelligence,
    queryFn: ({ signal }) => getPortfolioIntelligence(signal),
  })
}

export function useBankAccountsQuery() {
  return useQuery({
    queryKey: queryKeys.bankAccounts,
    queryFn: ({ signal }) => getBankAccounts(signal),
  })
}

export function useBankAccountsSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.bankAccountsSummary,
    queryFn: ({ signal }) => getBankAccountsSummary(signal),
  })
}

export function useFixedSavingsAccountsQuery() {
  return useQuery({
    queryKey: queryKeys.fixedSavings,
    queryFn: ({ signal }) => getFixedSavingsAccounts(signal),
  })
}

export function useFixedSavingsSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.fixedSavingsSummary,
    queryFn: ({ signal }) => getFixedSavingsSummary(signal),
  })
}

export function useMarriagePlanQuery() {
  return useQuery({
    queryKey: queryKeys.marriagePlan,
    queryFn: ({ signal }) => getMarriagePlan(signal),
    // Linked account balances may have been edited on other pages.
    staleTime: 0,
  })
}

export function useInsurancePoliciesQuery() {
  return useQuery({
    queryKey: queryKeys.insurancePolicies,
    queryFn: ({ signal }) => getInsurancePolicies(signal),
  })
}

export function useInsurancePolicySummaryQuery() {
  return useQuery({
    queryKey: queryKeys.insurancePoliciesSummary,
    queryFn: ({ signal }) => getInsurancePolicySummary(signal),
  })
}

export function useInsurancePolicyDetailQuery(policyId: number | null) {
  return useQuery({
    queryKey: policyId ? queryKeys.insurancePolicyDetail(policyId) : ['insurancePolicies', 'detail', 'none'],
    queryFn: ({ signal }) => getInsurancePolicyDetail(policyId as number, signal),
    enabled: policyId !== null,
  })
}

export function useDepositsQuery() {
  return useQuery({
    queryKey: queryKeys.deposits,
    queryFn: ({ signal }) => getDeposits(signal),
  })
}

export function useDepositsSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.depositsSummary,
    queryFn: ({ signal }) => getDepositsSummary(signal),
  })
}

export function useCreditCardsQuery() {
  return useQuery({
    queryKey: queryKeys.creditCards,
    queryFn: ({ signal }) => getCreditCards(signal),
  })
}

export function useCreditCardBillsQuery(filters?: { cardId?: number; status?: CreditCardBill['status']; fromDate?: string; toDate?: string }) {
  return useQuery({
    queryKey: queryKeys.creditCardBills(filters),
    queryFn: ({ signal }) => getCreditCardBills(filters, signal),
  })
}

export function useCreditCardBillHistoryQuery(cardId: number | null, enabled = true) {
  return useQuery({
    queryKey: cardId ? queryKeys.creditCardBillHistory(cardId) : ['creditCardBills', 'none'],
    queryFn: ({ signal }) => getCreditCardBillHistory(cardId as number, signal),
    enabled: enabled && cardId !== null,
  })
}

export function useCashflowMonthsQuery() {
  return useQuery({
    queryKey: queryKeys.cashflowMonths,
    queryFn: ({ signal }) => getCashflowMonths(signal),
  })
}

export function useCashflowEntriesQuery(month?: string) {
  return useQuery({
    queryKey: queryKeys.cashflowEntries(month),
    queryFn: ({ signal }) => getCashflowEntries(month, signal),
  })
}

export function useCashflowSummaryQuery(month?: string) {
  return useQuery({
    queryKey: queryKeys.cashflowSummary(month),
    queryFn: ({ signal }) => getCashflowSummary(month, signal),
  })
}

export function usePortfolioInsightsQuery() {
  return useQuery({
    queryKey: queryKeys.portfolioInsights,
    queryFn: ({ signal }) => getLatestPortfolioInsights(signal),
    staleTime: 5 * 60 * 1000,
  })
}

export function useStocksAIViewQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.stocksAIView,
    queryFn: ({ signal }) => getStocksAIView(signal),
    staleTime: 5 * 60 * 1000,
    enabled,
  })
}

export function useSectorInsightsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.sectorInsights,
    queryFn: ({ signal }) => getLatestSectorInsights(signal),
    staleTime: 5 * 60 * 1000,
    enabled,
  })
}

export function useFinancialHealthQuery() {
  return useQuery({
    queryKey: queryKeys.financialHealth,
    queryFn: ({ signal }) => getFinancialHealth(signal),
    staleTime: 5 * 60 * 1000,
  })
}

export function useFinancialAIQuery() {
  return useQuery({
    queryKey: queryKeys.financialAI,
    queryFn: ({ signal }) => getLatestFinancialAI(signal),
    staleTime: 5 * 60 * 1000,
  })
}

export function useAnalyticsSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.analyticsSummary,
    queryFn: ({ signal }) => getAnalyticsSummary(signal),
  })
}

export function useFinancialGoalsQuery(activeOnly?: boolean) {
  return useQuery({
    queryKey: queryKeys.financialGoals(activeOnly),
    queryFn: ({ signal }) => getFinancialGoals(activeOnly, signal),
  })
}

export function useFinancialGoalsSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.financialGoalsSummary,
    queryFn: ({ signal }) => getFinancialGoalsSummary(signal),
  })
}

export function useGoalEMIPaymentsQuery(goalId: number | null) {
  return useQuery({
    queryKey: goalId ? ['goalEMIPayments', goalId] : ['goalEMIPayments', 'none'],
    queryFn: ({ signal }) => (goalId === null ? Promise.resolve([]) : getGoalEMIPayments(goalId, signal)),
    enabled: goalId !== null,
  })
}

export function useGoalHomeContributionsQuery(goalId: number | null) {
  return useQuery({
    queryKey: goalId ? ['goalHomeContributions', goalId] : ['goalHomeContributions', 'none'],
    queryFn: ({ signal }) => (goalId === null ? Promise.resolve([]) : getGoalHomeContributions(goalId, signal)),
    enabled: goalId !== null,
  })
}

export function useHomeContributionsQuery() {
  return useQuery({
    queryKey: ['homeContributions'],
    queryFn: ({ signal }) => getHomeContributions(signal),
  })
}

export function useMonthlyCashflowReportQuery(filters?: { fromMonth?: string; toMonth?: string }) {
  return useQuery({
    queryKey: queryKeys.reports('monthly-cashflow', filters),
    queryFn: ({ signal }) => getMonthlyCashflowReport(filters, signal),
  })
}

export function useCreditCardBillPaymentsReportQuery(filters?: { cardId?: number; status?: CreditCardBill['status']; fromDate?: string; toDate?: string }) {
  return useQuery({
    queryKey: queryKeys.reports('credit-card-bills', filters),
    queryFn: ({ signal }) => getCreditCardBillPaymentsReport(filters, signal),
  })
}

export function useNetWorthSnapshotsReportQuery() {
  return useQuery({
    queryKey: queryKeys.reports('networth-snapshots'),
    queryFn: ({ signal }) => getNetWorthSnapshotsReport(signal),
  })
}

export function useInvestmentHoldingsReportQuery() {
  return useQuery({
    queryKey: queryKeys.reports('investment-holdings'),
    queryFn: ({ signal }) => getInvestmentHoldingsReport(signal),
  })
}

export function useTaxYearsQuery() {
  return useQuery({
    queryKey: queryKeys.taxYears,
    queryFn: ({ signal }) => getTaxYears(signal),
  })
}

export function useFriendLoansQuery(filters?: { status?: string; search?: string }) {
  return useQuery({
    queryKey: queryKeys.friendLoans(filters),
    queryFn: ({ signal }) => getFriendLoans(filters, signal),
  })
}

export function useFriendLoansSummaryQuery() {
  return useQuery({
    queryKey: queryKeys.friendLoansSummary,
    queryFn: ({ signal }) => getFriendLoansSummary(signal),
  })
}

// ── Research Workspace Hooks ──

export function useResearchSearchQuery(query: string, assetType = 'ALL', enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchSearch(query, assetType),
    queryFn: ({ signal }) => searchResearchSymbols(query, assetType, signal),
    staleTime: 60 * 1000,
    enabled: enabled && query.trim().length >= 1,
  })
}

export function useResearchHomeQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchHome,
    queryFn: ({ signal }) => getResearchHomeData(signal),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    enabled,
  })
}

export function useResearchIPOsQuery(board: IPOBoard, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchIPOs(board),
    queryFn: ({ signal }) => getResearchIPOs(board, signal),
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    enabled,
  })
}

export function useMarketNewsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchMarketNews,
    queryFn: ({ signal }) => getMarketNewsFeed(signal),
    staleTime: 15 * 60 * 1000,
    refetchInterval: 20 * 60 * 1000,
    refetchIntervalInBackground: false,
    enabled,
  })
}

export function useCompanyResearchBundleQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchAssetBundle(symbol),
    queryFn: ({ signal }) => getCompanyResearchBundle(symbol, signal),
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    enabled: enabled && Boolean(symbol),
  })
}

export function useAIResearchReportsQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.aiResearchReports(symbol),
    queryFn: ({ signal }) => getAIResearchReports(symbol, signal),
    staleTime: 30 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

/** Today's AI report, made on first open. The server makes at most one a day, and a failure
 * stays failed until the user presses Try again, so this never retries by itself. */
export function useTodayAIReportQuery(symbol: string, enabled = true) {
  const day = istDay()
  return useQuery({
    queryKey: queryKeys.aiReportToday(symbol, day),
    queryFn: () => generateAIResearchReport(symbol),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    retryOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyPeersQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchPeers(symbol),
    queryFn: ({ signal }) => getCompanyPeers(symbol, signal),
    staleTime: 60 * 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyOverviewQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchOverview(symbol),
    queryFn: ({ signal }) => getCompanyOverview(symbol, signal),
    staleTime: 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyFinancialRatiosQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchFinancials(symbol),
    queryFn: ({ signal }) => getCompanyFinancialRatios(symbol, signal),
    staleTime: 5 * 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyFundamentalsQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchFundamentals(symbol),
    queryFn: ({ signal }) => getCompanyFundamentals(symbol, signal),
    staleTime: 5 * 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyTechnicalsQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchTechnicals(symbol),
    queryFn: ({ signal }) => getCompanyTechnicals(symbol, signal),
    staleTime: 5 * 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyRiskQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchRisk(symbol),
    queryFn: ({ signal }) => getCompanyRisk(symbol, signal),
    staleTime: 5 * 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useCompanyValuationQuery(symbol: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.researchValuation(symbol),
    queryFn: ({ signal }) => getCompanyValuation(symbol, signal),
    staleTime: 5 * 60 * 1000,
    enabled: enabled && Boolean(symbol),
  })
}

export function useResearchWatchlistsQuery() {
  return useQuery({
    queryKey: queryKeys.researchWatchlists,
    queryFn: ({ signal }) => getResearchWatchlists(signal),
  })
}

export function useSavedResearchNotesQuery(symbol?: string) {
  return useQuery({
    queryKey: queryKeys.researchNotes(symbol),
    queryFn: ({ signal }) => getSavedResearchNotes(symbol, signal),
  })
}
