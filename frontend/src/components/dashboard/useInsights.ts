import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { generatePortfolioInsights } from '../../lib/api'
import { usePortfolioInsightsQuery } from '../../queries/hooks'
import { queryKeys } from '../../queries/queryKeys'

const REUSE_WINDOW_MS = 12 * 60 * 60 * 1000

/** The saved AI report, refreshed once by itself when it is missing or older than 12 hours. */
export function useInsights() {
  const queryClient = useQueryClient()
  const { data: insights, isLoading, isError } = usePortfolioInsightsQuery()
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const autoTriggered = useRef(false)

  const generate = useCallback(async (refresh: boolean) => {
    setGenerating(true)
    setError(null)
    try {
      queryClient.setQueryData(queryKeys.portfolioInsights, await generatePortfolioInsights(refresh))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate insights.')
    } finally {
      setGenerating(false)
    }
  }, [queryClient])

  useEffect(() => {
    if (isLoading || isError || autoTriggered.current) return
    if (!insights || Date.now() - new Date(insights.created_at).getTime() > REUSE_WINDOW_MS) {
      autoTriggered.current = true
      void generate(false)
    }
  }, [isLoading, isError, insights, generate])

  return { insights: insights ?? null, isLoading, generating, error: error ?? (isError ? 'Could not load the saved insights.' : null), generate }
}
