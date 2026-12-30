import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { TrendingUp, AlertTriangle, Calendar } from 'lucide-react'

function formatShortDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return ''
  const parts = dateStr.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr
  const utcDate = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return utcDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function ForecastTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null
  const value = payload[0]?.value
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
        {typeof value === 'number' ? `${value.toFixed(2)} kWh` : '—'}
      </p>
    </div>
  )
}

export default function ForecastChart({ data, loading, error }) {
  const predictions = Array.isArray(data?.predictions) ? data.predictions : []
  const totalKwh = predictions.reduce(
    (sum, item) => sum + (Number(item?.predicted_kwh) || 0),
    0,
  )
  const avgKwh = predictions.length > 0 ? totalKwh / predictions.length : 0
  const peakDay =
    predictions.length > 0
      ? predictions.reduce((max, item) =>
          (Number(item?.predicted_kwh) || 0) > (Number(max?.predicted_kwh) || 0)
            ? item
            : max,
        )
      : null

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1c7293]/10 text-[#1c7293]">
            <TrendingUp className="h-4.5 w-4.5" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              7-Day Forecast
            </h2>
            <p className="text-xs text-slate-500">
              Projected daily household electricity use (kWh)
            </p>
          </div>
        </div>
        {data?.model && (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            {data.model}
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
          <div className="h-[250px] animate-pulse rounded-xl bg-slate-100" />
        </div>
      ) : error ? (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              Forecast unavailable
              {error.status ? ` (HTTP ${error.status})` : ''}
            </p>
            <p className="mt-0.5 break-words text-xs text-amber-800">
              {error.message}
            </p>
          </div>
        </div>
      ) : predictions.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-12 text-center">
          <Calendar className="h-6 w-6 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            No forecast data yet
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Load historical readings into PostgreSQL to generate predictions.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                7-Day Total
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums sm:text-base">
                {totalKwh.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">kWh</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Daily Avg
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums sm:text-base">
                {avgKwh.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">kWh</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Peak Day
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-[#1c7293] tabular-nums sm:text-base">
                {formatShortDate(peakDay?.date)}
              </p>
            </div>
          </div>

          <div className="mt-5 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={predictions}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  unit=" "
                />
                <Tooltip
                  cursor={{ fill: 'rgba(28, 114, 147, 0.08)' }}
                  content={<ForecastTooltip />}
                />
                <Bar
                  dataKey="predicted_kwh"
                  name="Predicted kWh"
                  fill="#1C7293"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  )
}
