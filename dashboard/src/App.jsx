import { useEffect, useState } from 'react'
import { Zap, RefreshCw } from 'lucide-react'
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
    health: settleSlice(healthRes, 'Could not reach the service.'),
    forecast: settleSlice(forecastRes, 'Could not load 7-day forecast.'),
    segments: settleSlice(segmentsRes, 'Could not load usage patterns.'),
    anomalies: settleSlice(anomaliesRes, 'Could not load unusual readings.'),
  }
}

function StatusIndicator({ health, refreshing }) {
  if (health.loading && !health.data && !health.error) {
    return (
      <span className="inline-flex items-center gap-2 text-xs text-slate-500">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-300" />
        Checking...
      </span>
    )
  }

  if (health.error) {
    const isDegraded = health.error.status === 503
    return (
      <span
        title={health.error.message}
        className={`inline-flex items-center gap-2 text-xs font-medium ${
          isDegraded ? 'text-amber-700' : 'text-red-700'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            isDegraded ? 'bg-amber-500' : 'bg-red-500'
          }`}
        />
        {isDegraded ? 'Limited service' : 'Offline'}
      </span>
    )
  }

  const dbOk = health.data?.database === 'ok'
  const readings = health.data?.readings

  return (
    <span
      className={`inline-flex items-center gap-2 text-xs tabular-nums ${
        dbOk ? 'text-slate-600' : 'text-amber-700'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          dbOk ? 'bg-[#1c7293]' : 'bg-amber-500'
        }`}
      />
      <span className="font-medium">{dbOk ? 'Online' : 'Limited service'}</span>
      {!refreshing && typeof readings === 'number' && (
        <span className="hidden text-slate-400 sm:inline">
          · {readings.toLocaleString()} readings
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
    <div className="min-h-screen bg-[#f7f8f6] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-[#f7f8f6]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Zap
              className="h-5 w-5 shrink-0 text-[#1c7293]"
              strokeWidth={2.2}
            />
            <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
              GridSight
              <span className="hidden font-normal text-slate-400 sm:inline">
                {' '}
                — Household Energy Insights
              </span>
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <StatusIndicator health={state.health} refreshing={refreshing} />
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-7 sm:space-y-12 sm:px-6 sm:py-10 lg:px-8">
        <AiReportPanel />

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-7">
            <ForecastChart
              data={state.forecast.data}
              loading={state.forecast.loading}
              error={state.forecast.error}
            />
          </div>
          <div className="lg:col-span-5">
            <UsagePatternsChart
              data={state.segments.data}
              loading={state.segments.loading}
              error={state.segments.error}
            />
          </div>
        </div>

        <AnomaliesTable
          data={state.anomalies.data}
          loading={state.anomalies.loading}
          error={state.anomalies.error}
        />
      </main>
    </div>
  )
}
