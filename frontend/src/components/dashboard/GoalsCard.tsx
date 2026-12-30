import type { DashboardSummary, FinancialGoal } from '../../lib/api'
import { checkGoalPace, coverPhrase, goalStatus, num, type GoalStatusKey } from '../../lib/dashboard'
import { formatDay, formatMonth } from './dates'
import { Bar, Card, CardHeader, Empty, Loading, Pill, QuietButton, Tile, mutedText, useFigures, type Tone } from './ui'

const STATUS: Record<GoalStatusKey, { label: string; tone: Tone; color: string }> = {
  behind: { label: 'Behind', tone: 'rose', color: '#f43f5e' },
  watch: { label: 'Needs watching', tone: 'amber', color: '#f59e0b' },
  on_track: { label: 'On track', tone: 'teal', color: '#10b981' },
  no_date: { label: 'No date set', tone: 'sky', color: '#38bdf8' },
  completed: { label: 'Completed', tone: 'teal', color: '#10b981' },
}

const SHOWN = 3

export default function GoalsCard({ summary, goals, loading, onOpen }: {
  summary: DashboardSummary | null; goals: FinancialGoal[]; loading: boolean; onOpen?: () => void
}) {
  const { hide, money } = useFigures()
  const totals = summary?.goals_summary
  const metrics = summary?.cashflow_metrics
  const usesCurrent = Boolean(metrics?.current.has_data)
  const source = usesCurrent ? metrics?.current : metrics?.average.has_data ? metrics.average : null
  const pace = source ? checkGoalPace(num(source.net_savings), num(totals?.monthly_saving_needed_total)) : null
  const month = formatMonth(metrics?.current_month, 'long')
  const hardest = [...goals].sort((a, b) => num(b.required_monthly_saving) - num(a.required_monthly_saving))[0]
  const short = pace !== null && pace.gap > 0

  return (
    <Card>
      <CardHeader
        title="Goals"
        note={totals && goals.length > 0 ? `${money(num(totals.total_current_amount))} saved of ${money(num(totals.total_target_amount))} · ${money(num(totals.total_shortfall_amount))} to go` : undefined}
        action={<QuietButton onClick={onOpen}>Manage goals</QuietButton>}
      />
      {loading ? <Loading className="h-40" /> : goals.length === 0 ? <Empty>No active goals. Add one to track what you're saving for.</Empty> : (
        <>
          {pace ? (
            <Tile tone={short ? 'amber' : undefined} className="mb-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">Monthly reality check</h3>
                <Pill tone={short ? 'amber' : 'teal'}>{short ? `${money(Math.round(pace.gap / 100) * 100)} short` : 'Covered'}</Pill>
              </div>
              <div className={`mb-1.5 mt-2 flex flex-wrap justify-between gap-x-4 text-[13px] ${mutedText}`}>
                <span>{usesCurrent ? `Saved in ${formatMonth(metrics?.current_month)}` : 'Average saved'}: {money(pace.saved)}</span>
                <span>Needed: {money(pace.needed)} per month</span>
              </div>
              <Bar pct={pace.coverPct} color="#38bdf8" thick />
              <p className={`mt-2 text-[13px] ${mutedText}`}>
                {usesCurrent ? `${month} savings cover` : 'Your average savings cover'} {hide(coverPhrase(pace.coverPct))} of what your dated goals need.
                {short && hardest ? ` A later ${hardest.name} date or a smaller target would close part of the gap.` : ''}
              </p>
            </Tile>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {goals.slice(0, SHOWN).map((goal) => {
              const key = goalStatus(goal)
              const status = STATUS[key]
              const pct = num(goal.progress_pct)
              return (
                <Tile key={goal.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{goal.name}</h3>
                      <p className={`text-[13px] ${mutedText}`}>{goal.target_date ? `By ${formatDay(goal.target_date)}` : key === 'completed' ? 'Fully saved' : 'Add a date to track pace'}</p>
                    </div>
                    <Pill tone={status.tone}>{status.label}</Pill>
                  </div>
                  <div className="mb-1.5 mt-3 flex justify-between gap-3 font-mono text-[15px] font-semibold text-slate-900 dark:text-white">
                    <span>{money(num(goal.resolved_current_amount))} / {money(num(goal.target_amount))}</span>
                    <span>{hide(`${Math.min(100, pct).toFixed(0)}%`)}</span>
                  </div>
                  <Bar pct={pct} color={status.color} />
                </Tile>
              )
            })}
          </div>
          {goals.length > SHOWN ? <p className={`mt-3 text-[13px] ${mutedText}`}>{goals.length - SHOWN} more on the Goals page.</p> : null}
        </>
      )}
    </Card>
  )
}
