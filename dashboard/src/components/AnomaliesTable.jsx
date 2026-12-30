import { AlertTriangle } from 'lucide-react'

const METRIC_LABELS = {
  Global_active_power: 'Whole-home power',
  Global_reactive_power: 'Reactive power',
  Voltage: 'Voltage',
  Global_intensity: 'Current draw',
  Sub_metering_1: 'Kitchen appliances',
  Sub_metering_2: 'Laundry room',
  Sub_metering_3: 'Water heater & AC',
}

const CHECK_LABELS = {
  zscore_hourly: 'Unusual for hour',
  zscore_24h: 'Sudden 24-hour shift',
  iforest: 'Unusual pattern',
}

function formatMetric(raw) {
  if (!raw || typeof raw !== 'string') return '—'
  if (METRIC_LABELS[raw]) return METRIC_LABELS[raw]
  const spaced = raw.replaceAll('_', ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

function formatCheckLabel(raw) {
  if (!raw || typeof raw !== 'string') return 'Routine check'
  return CHECK_LABELS[raw] || 'Routine check'
}

function splitTimestamp(ts) {
  if (!ts) return { date: '—', time: '' }
  const [date, time = ''] = String(ts).split('T')
  return { date, time }
}

function formatNumber(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—'
  }
  return Number(value).toFixed(decimals)
}

export default function AnomaliesTable({ data, loading, error }) {
  const rows = Array.isArray(data?.anomalies) ? data.anomalies : []

  return (
    <section
      aria-labelledby="anomalies-heading"
      className="border-t border-slate-200/80 pt-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="anomalies-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Unusual Readings
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Recent hours where electricity use differed sharply from typical
            levels
          </p>
        </div>
        {!loading && !error && (
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {rows.length} {rows.length === 1 ? 'reading' : 'readings'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-5 space-y-2.5">
          <div className="h-9 animate-pulse rounded bg-slate-200/70" />
          <div className="h-9 animate-pulse rounded bg-slate-100" />
          <div className="h-9 animate-pulse rounded bg-slate-200/60" />
          <div className="h-9 animate-pulse rounded bg-slate-100" />
        </div>
      ) : error ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              Unusual readings unavailable
              {error.status ? ` (HTTP ${error.status})` : ''}
            </p>
            <p className="mt-0.5 break-words text-xs text-amber-800">
              {error.message}
            </p>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No unusual readings recorded
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Recent hourly usage has stayed within normal bounds.
          </p>
        </div>
      ) : (
        <div className="mt-5 max-h-[400px] overflow-x-auto overflow-y-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-[#f7f8f6] text-[11px] font-medium uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 pl-1">Time</th>
                <th className="px-3 py-2.5">Reading</th>
                <th className="px-3 py-2.5 text-right">Typical (kW)</th>
                <th className="px-3 py-2.5 text-right">Recorded (kW)</th>
                <th className="px-3 py-2.5 text-right">Difference</th>
                <th className="px-3 py-2.5">Check</th>
                <th className="py-2.5 pr-1 pl-3 text-right">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {rows.map((row, idx) => {
                const { date, time } = splitTimestamp(row?.timestamp)
                const absDev = Math.abs(Number(row?.deviation_score) || 0)
                const devClass =
                  absDev >= 5
                    ? 'font-semibold text-red-700'
                    : absDev >= 4
                      ? 'font-semibold text-amber-700'
                      : 'text-slate-700'

                return (
                  <tr
                    key={row?.anomaly_id ?? `${row?.timestamp}-${idx}`}
                    className="transition-colors hover:bg-white/80"
                  >
                    <td className="whitespace-nowrap py-3 pr-4 pl-1 text-xs leading-tight text-slate-700 tabular-nums">
                      <div className="font-medium text-slate-900">{date}</div>
                      {time && <div className="text-slate-400">{time}</div>}
                    </td>
                    <td className="px-3 py-3 text-xs font-medium text-slate-800 sm:text-sm">
                      {formatMetric(row?.metric)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-xs text-slate-600 tabular-nums sm:text-sm">
                      {formatNumber(row?.expected_value)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-xs font-semibold text-slate-900 tabular-nums sm:text-sm">
                      {formatNumber(row?.actual_value)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-3 text-right text-xs tabular-nums sm:text-sm ${devClass}`}
                    >
                      {formatNumber(row?.deviation_score)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600 sm:text-sm">
                      {formatCheckLabel(row?.method)}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-1 pl-3 text-right text-xs">
                      {row?.synthetic_flag ? (
                        <span className="font-medium text-amber-700">
                          Simulated
                        </span>
                      ) : (
                        <span className="text-slate-500">Real</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
