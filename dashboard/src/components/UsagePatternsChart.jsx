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

const PATTERN_LABELS = {
  active_day: 'Active day',
  quiet_day: 'Quiet day',
  steady_baseline: 'Steady day',
  high_morning_peak: 'Morning peak',
  erratic: 'Variable day',
  low_usage_away: 'Away / low use',
}

function formatPatternLabel(raw) {
  if (!raw || typeof raw !== 'string') return 'Other'
  if (PATTERN_LABELS[raw]) return PATTERN_LABELS[raw]
  const spaced = raw.replaceAll('_', ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

function PatternTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const entry = payload[0]?.payload
  if (!entry) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <p className="text-xs font-semibold text-slate-900">
        {entry.displayName}
      </p>
      <p className="mt-1 text-xs text-slate-600 tabular-nums">
        {entry.day_count.toLocaleString()} days
        {typeof entry.avg_kwh === 'number'
          ? ` · avg ${entry.avg_kwh.toFixed(1)} kWh/day`
          : ''}
      </p>
    </div>
  )
}

export default function UsagePatternsChart({ data, loading, error }) {
  const groups = Array.isArray(data?.clusters) ? data.clusters : []
  const chartData = groups
    .map((item, idx) => {
      const rawName = item?.label || item?.cluster_label || `group_${idx + 1}`
      return {
        ...item,
        name: rawName,
        displayName: formatPatternLabel(rawName),
        day_count: Number(item?.day_count) || 0,
        avg_kwh: item?.avg_kwh != null ? Number(item.avg_kwh) : null,
      }
    })
    .sort((a, b) => b.day_count - a.day_count)

  const totalDays = chartData.reduce((sum, entry) => sum + entry.day_count, 0)
  const recentDays = Array.isArray(data?.days) ? data.days.slice(-3).reverse() : []

  const chartHeight = Math.max(150, chartData.length * 64 + 40)

  return (
    <section
      aria-labelledby="patterns-heading"
      className="border-t border-slate-200/80 pt-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="patterns-heading"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Usage Patterns
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Days grouped by how busy electricity use was
          </p>
        </div>
        {totalDays > 0 && (
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {totalDays.toLocaleString()} days total
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-6 space-y-4">
          <div className="h-9 w-full animate-pulse rounded bg-slate-200/70" />
          <div className="h-9 w-4/5 animate-pulse rounded bg-slate-200/60" />
          <div className="h-14 w-full animate-pulse rounded bg-slate-100" />
        </div>
      ) : error ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              Usage patterns unavailable
              {error.status ? ` (HTTP ${error.status})` : ''}
            </p>
            <p className="mt-0.5 break-words text-xs text-amber-800">
              {error.message}
            </p>
          </div>
        </div>
      ) : chartData.length === 0 ? (
        <div className="mt-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No usage patterns yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pattern summaries will appear once daily usage history is processed.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 w-full" style={{ height: chartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  type="number"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="displayName"
                  width={92}
                  tick={{ fill: '#334155', fontSize: 12, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(28, 114, 147, 0.06)' }}
                  content={<PatternTooltip />}
                />
                <Bar
                  dataKey="day_count"
                  name="Days"
                  fill="#1c7293"
                  radius={[0, 4, 4, 0]}
                  barSize={26}
                  background={{ fill: '#eaedf0', radius: 4 }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <ul className="mt-4 divide-y divide-slate-200/70">
            {chartData.map((entry) => (
              <li
                key={entry.name}
                className="flex items-baseline justify-between gap-4 py-2.5 text-sm"
              >
                <span className="font-medium text-slate-800">
                  {entry.displayName}
                </span>
                <span className="text-xs text-slate-500 tabular-nums sm:text-sm">
                  <strong className="font-semibold text-slate-900">
                    {entry.day_count.toLocaleString()}
                  </strong>{' '}
                  days
                  {entry.avg_kwh !== null && (
                    <> · avg {entry.avg_kwh.toFixed(1)} kWh/day</>
                  )}
                </span>
              </li>
            ))}
          </ul>

          {recentDays.length > 0 && (
            <p className="mt-4 text-xs leading-relaxed text-slate-500 tabular-nums">
              <span className="font-medium text-slate-600">Latest days:</span>{' '}
              {recentDays
                .map(
                  (day) =>
                    `${day.date} (${formatPatternLabel(day.cluster)}${
                      day.peak_hour !== null && day.peak_hour !== undefined
                        ? `, peak ${day.peak_hour}:00`
                        : ''
                    })`,
                )
                .join(' · ')}
            </p>
          )}
        </>
      )}
    </section>
  )
}
