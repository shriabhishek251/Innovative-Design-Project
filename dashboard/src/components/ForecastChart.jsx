import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { AlertTriangle } from 'lucide-react'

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
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <p className="text-[11px] font-medium text-slate-500">
        {formatShortDate(label)}
      </p>
      <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
        {typeof value === 'number' ? `${value.toFixed(1)} kWh` : '—'}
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
    <section
      aria-labelledby="forecast-heading"
      className="border-t border-slate-200/80 pt-6"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="forecast-heading"
          className="text-lg font-semibold tracking-tight text-slate-900"
        >
          7-Day Forecast
        </h2>
        <p className="text-sm text-slate-500">
          Expected daily electricity use for the week ahead
        </p>
      </div>

      {loading ? (
        <div className="mt-6 space-y-5">
          <div className="flex gap-8">
            <div className="h-10 w-24 animate-pulse rounded bg-slate-200/70" />
            <div className="h-10 w-24 animate-pulse rounded bg-slate-200/70" />
            <div className="h-10 w-24 animate-pulse rounded bg-slate-200/70" />
          </div>
          <div className="h-[240px] animate-pulse rounded-xl bg-slate-200/60" />
        </div>
      ) : error ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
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
        <div className="mt-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No forecast available yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add past electricity readings to generate a 7-day outlook.
          </p>
        </div>
      ) : (
        <>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-4">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                7-Day Total
              </dt>
              <dd className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">
                {totalKwh.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">kWh</span>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Daily Average
              </dt>
              <dd className="mt-0.5 text-xl font-semibold text-slate-900 tabular-nums">
                {avgKwh.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">kWh</span>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Highest Day
              </dt>
              <dd className="mt-0.5 text-xl font-semibold text-[#1c7293] tabular-nums">
                {formatShortDate(peakDay?.date)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={predictions}
                margin={{ top: 8, right: 4, left: -16, bottom: 0 }}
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
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(28, 114, 147, 0.08)' }}
                  content={<ForecastTooltip />}
                />
                <Bar
                  dataKey="predicted_kwh"
                  name="Expected kWh"
                  fill="#1c7293"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  )
}
