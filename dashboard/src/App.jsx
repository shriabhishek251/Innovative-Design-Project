import { useEffect, useState } from 'react'
import { Zap, RefreshCw, Database, CheckCircle2, AlertCircle } from 'lucide-react'
import {
  fetchHealth,
  fetchForecast,
  fetchSegments,
  fetchAnomalies,
  getApiError,
} from './api'
import ForecastChart from './components/ForecastChart'
import UsagePatternsChart from './components/UsagePatternsChart'
import AiReportPanel from './components/AiReportPanel'
import AnomaliesTable from './components/AnomaliesTable'

const INITIAL_SLICE = { data: null, loading: true, error: null }

function settleSlice(result, fallbackMessage) {
  if (result.status === 'fulfilled') {
    return { data: result.value, loading: false, error: null }
  }
  return {
    data: null,
    loading: false,
    error: getApiError(result.reason, fallbackMessage),
  }
}

async function fetchDashboardSnapshot() {
  const [healthRes, forecastRes, segmentsRes, anomaliesRes] =
    await Promise.allSettled([
      fetchHealth(),
      fetchForecast(7),
      fetchSegments(),
      fetchAnomalies(),
    ])

  return {
    health: settleSlice(healthRes, 'Backend health check failed.'),
    forecast: settleSlice(forecastRes, 'Could not load 7-day forecast.'),
    segments: settleSlice(segmentsRes, 'Could not load usage patterns.'),
    anomalies: settleSlice(anomaliesRes, 'Could not load recent anomalies.'),
  }
}

function HealthBadge({ health, refreshing }) {
  if (health.loading && !health.data && !health.error) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
        Checking API...
      </span>
    )
  }

  if (health.error) {
    const isDegraded = health.error.status === 503
    return (
      <span
        title={health.error.message}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
          isDegraded
            ? 'border-amber-200 bg-amber-50 text-amber-800'
            : 'border-rose-200 bg-rose-50 text-rose-800'
        }`}
      >
        <AlertCircle className="h-3.5 w-3.5" />
        {isDegraded ? 'DB Degraded' : 'API Offline'}
      </span>
    )
  }

  const dbOk = health.data?.database === 'ok'
  const readings = health.data?.readings
  const anomalies = health.data?.anomalies

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium tabular-nums ${
        dbOk
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
    >
      {dbOk ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
      ) : (
        <Database className="h-3.5 w-3.5 text-amber-600" />
      )}
      <span>{dbOk ? 'API & DB Online' : 'DB Degraded'}</span>
      {!refreshing && typeof readings === 'number' && (
        <span className="hidden text-emerald-700/80 sm:inline">
          · {readings.toLocaleString()} readings
          {typeof anomalies === 'number'
            ? ` · ${anomalies.toLocaleString()} flagged`
            : ''}
        </span>
      )}
    </span>
  )
}

export default function App() {
  const [state, setState] = useState({
    health: INITIAL_SLICE,
    forecast: INITIAL_SLICE,
    segments: INITIAL_SLICE,
    anomalies: INITIAL_SLICE,
  })
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchDashboardSnapshot().then((snapshot) => {
      if (!cancelled) {
        setState(snapshot)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleRefresh() {
    setRefreshing(true)
    const snapshot = await fetchDashboardSnapshot()
    setState(snapshot)
    setRefreshing(false)
  }

  return (
    <div className="min-h-screen bg-[#f5f6f2] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1c7293] text-white shadow-sm">
              <Zap className="h-4.5 w-4.5" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                GridSight — Household Energy Insights
              </h1>
              <p className="text-[11px] text-slate-500">
                Forecasting, load patterns, anomaly detection &amp; verified AI
                reporting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <HealthBadge health={state.health} refreshing={refreshing} />
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <ForecastChart
              data={state.forecast.data}
              loading={state.forecast.loading}
              error={state.forecast.error}
            />
            <UsagePatternsChart
              data={state.segments.data}
              loading={state.segments.loading}
              error={state.segments.error}
            />
          </div>

          <div className="space-y-6 lg:col-span-7">
            <AiReportPanel />
            <AnomaliesTable
              data={state.anomalies.data}
              loading={state.anomalies.loading}
              error={state.anomalies.error}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
