import { AlertTriangle, ShieldCheck } from 'lucide-react'

function splitTimestamp(ts) {
  if (!ts) return { date: '—', time: '' }
  const [date, time = ''] = String(ts).split('T')
  return { date, time }
}

function formatMetric(raw) {
  if (!raw || typeof raw !== 'string') return '—'
  return raw.replaceAll('_', ' ')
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
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-700">
            <AlertTriangle className="h-4.5 w-4.5" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Recent Anomalies
            </h2>
            <p className="text-xs text-slate-500">
              Latest 20 flagged hourly deviations from PostgreSQL
            </p>
          </div>
        </div>
        {!loading && !error && (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
            {rows.length} {rows.length === 1 ? 'record' : 'records'}
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-5 space-y-2">
          <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-9 animate-pulse rounded-lg bg-slate-50" />
          <div className="h-9 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-9 animate-pulse rounded-lg bg-slate-50" />
        </div>
      ) : error ? (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              Anomalies unavailable
              {error.status ? ` (HTTP ${error.status})` : ''}
            </p>
            <p className="mt-0.5 break-words text-xs text-amber-800">
              {error.message}
            </p>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-12 text-center">
          <ShieldCheck className="h-6 w-6 text-emerald-500" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            No anomalies recorded
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Hourly readings are currently within normal bounds.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200/80">
          <div className="max-h-[360px] overflow-x-auto overflow-y-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-2.5 py-2">Timestamp</th>
                  <th className="px-2.5 py-2">Metric</th>
                  <th className="px-2.5 py-2 text-right">Expected</th>
                  <th className="px-2.5 py-2 text-right">Actual</th>
                  <th className="px-2.5 py-2 text-right">Dev.</th>
                  <th className="px-2.5 py-2">Method</th>
                  <th className="px-2.5 py-2 text-center">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rows.map((row, idx) => {
                  const { date, time } = splitTimestamp(row?.timestamp)
                  const absDev = Math.abs(Number(row?.deviation_score) || 0)
                  const devClass =
                    absDev >= 5
                      ? 'text-rose-700 font-semibold'
                      : absDev >= 4
                        ? 'text-amber-700 font-semibold'
                        : 'text-slate-700 font-medium'

                  return (
                    <tr
                      key={row?.anomaly_id ?? `${row?.timestamp}-${idx}`}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11px] leading-tight text-slate-700 tabular-nums">
                        <div>{date}</div>
                        {time && (
                          <div className="text-[10px] text-slate-400">{time}</div>
                        )}
                      </td>
                      <td className="max-w-[120px] px-2.5 py-2 text-xs leading-tight font-medium text-slate-800">
                        {formatMetric(row?.metric)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right text-xs text-slate-600 tabular-nums">
                        {formatNumber(row?.expected_value)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right text-xs font-semibold text-slate-900 tabular-nums">
                        {formatNumber(row?.actual_value)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2.5 py-2 text-right text-xs tabular-nums ${devClass}`}
                      >
                        {formatNumber(row?.deviation_score)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                        <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                          {row?.method || '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-center">
                        {row?.synthetic_flag ? (
                          <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Synthetic
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            Observed
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
