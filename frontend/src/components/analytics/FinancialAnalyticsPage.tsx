import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { LayoutGrid, RefreshCw, Sparkles } from 'lucide-react'
import AnalyticsPage from '../AnalyticsPage'
import AIAnalyticsView from './AIAnalyticsView'
import { generateFinancialAI } from '../../lib/api'
import { usePrivacyMode } from '../../context/PrivacyContext'
import { useTheme } from '../../context/ThemeContext'
import { useFinancialAIQuery, useFinancialHealthQuery } from '../../queries/hooks'
import { queryKeys } from '../../queries/queryKeys'

const REUSE_WINDOW_MS = 12 * 60 * 60 * 1000
const CLASSIC_KEY = 'wealthpilot-analytics-classic'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.'
}

/**
 * Financial Analytics: AI-first view, with the classic (non-AI) page as the fallback.
 * Falls back when the health metrics can't load, or the AI fails and no saved analysis exists.
 */
export default function FinancialAnalyticsPage() {
  const queryClient = useQueryClient()
  const { privacyMode } = usePrivacyMode()
  const { isDark } = useTheme()
  const healthQuery = useFinancialHealthQuery()
  const aiQuery = useFinancialAIQuery()
  const [running, setRunning] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [classic, setClassic] = useState(() => localStorage.getItem(CLASSIC_KEY) === '1')
  const autoRan = useRef(false)

  const report = aiQuery.data

  function chooseClassic(value: boolean) {
    setClassic(value)
    localStorage.setItem(CLASSIC_KEY, value ? '1' : '0')
  }

  async function run(refresh: boolean) {
    setRunning(true)
    setAiError(null)
    try {
      queryClient.setQueryData(queryKeys.financialAI, await generateFinancialAI(refresh))
      void queryClient.invalidateQueries({ queryKey: queryKeys.financialHealth })
    } catch (error) {
      setAiError(errorMessage(error))
    } finally {
      setRunning(false)
    }
  }

  useEffect(() => {
    if (classic || autoRan.current || aiQuery.isLoading || healthQuery.isError) return
    const stale = !report || Date.now() - new Date(report.created_at).getTime() > REUSE_WINDOW_MS
    if (aiQuery.isError || stale) {
      autoRan.current = true
      void run(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classic, aiQuery.isLoading, aiQuery.isError, healthQuery.isError, report])

  const aiFailed = !report && !running && (Boolean(aiError) || aiQuery.isError)
  const showClassic = classic || healthQuery.isError || aiFailed

  if (showClassic) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
            <LayoutGrid className="h-4 w-4 text-slate-400" />
            {classic
              ? 'Classic analytics view.'
              : `AI analysis is unavailable right now${aiError ? ` (${aiError})` : ''}. Showing classic analytics.`}
          </div>
          <button
            type="button"
            onClick={() => {
              chooseClassic(false)
              autoRan.current = true
              if (!report || aiError) void run(false)
            }}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
          >
            {running ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {classic ? 'Switch to AI view' : running ? 'Trying again…' : 'Try AI again'}
          </button>
        </div>
        <AnalyticsPage />
      </div>
    )
  }

  if (healthQuery.isLoading || !healthQuery.data || !report) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Sparkles className="h-4 w-4 animate-pulse text-violet-500" />
          Analysing your finances… this takes about 10 seconds the first time.
        </div>
        <div className="h-48 animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-44 animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-800" />)}
        </div>
      </div>
    )
  }

  return (
    <AIAnalyticsView
      metrics={healthQuery.data}
      report={report}
      running={running}
      error={aiError}
      hidden={privacyMode}
      isDark={isDark}
      onRefresh={() => void run(true)}
      onClassic={() => chooseClassic(true)}
    />
  )
}
