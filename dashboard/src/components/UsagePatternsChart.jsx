import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { PieChart as PieChartIcon, AlertTriangle } from 'lucide-react'

const SLICE_COLORS = [
  '#1C7293',
  '#3B8A7F',
  '#D97706',
  '#475569',
  '#0E7490',
  '#7C8DA6',
]

function formatLabel(raw) {
  if (!raw || typeof raw !== 'string') return 'Unknown'
  return raw
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function SegmentsTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null
  const entry = payload[0]?.payload
  if (!entry) return null
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: entry.fill }}
        />
        <p className="text-xs font-semibold text-slate-900">
          {entry.displayName}
        </p>
      </div>
      <div className="mt-1.5 space-y-0.5 text-xs text-slate-600 tabular-nums">
        <p>
          Days: <span className="font-semibold text-slate-900">{entry.day_count}</span>
        </p>
        <p>
          Avg usage:{' '}
          <span className="font-semibold text-slate-900">
            {typeof entry.avg_kwh === 'number'
              ? `${entry.avg_kwh.toFixed(2)} kWh/day`
              : '—'}
          </span>
        </p>
      </div>
    </div>
  )
}

export default function UsagePatternsChart({ data, loading, error }) {
  const clusters = Array.isArray(data?.clusters) ? data.clusters : []
  const chartData = clusters.map((item, idx) => {
    const rawName = item?.label || item?.cluster_label || `Group ${idx + 1}`
    return {
      ...item,
      name: rawName,
      displayName: formatLabel(rawName),
      day_count: Number(item?.day_count) || 0,
      avg_kwh: item?.avg_kwh != null ? Number(item.avg_kwh) : null,
      fill: SLICE_COLORS[idx % SLICE_COLORS.length],
    }
  })

  const totalDays = chartData.reduce((sum, entry) => sum + entry.day_count, 0)
  const recentDays = Array.isArray(data?.days) ? data.days.slice(-5).reverse() : []

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3b8a7f]/12 text-[#2d6d64]">
            <PieChartIcon className="h-4.5 w-4.5" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              Usage Patterns
            </h2>
            <p className="text-xs text-slate-500">
              Distribution of days grouped by daily load profile
            </p>
          </div>
        </div>
        {totalDays > 0 && (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
            {totalDays.toLocaleString()} days
          </span>
        )}
      </div>

      {loading ? (
        <div className="mt-5 flex flex-col items-center gap-4">
          <div className="h-[220px] w-[220px] animate-pulse rounded-full bg-slate-100" />
          <div className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
        </div>
      ) : error ? (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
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
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No usage patterns available
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Run segmentation to generate daily pattern summaries.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-4 h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="day_count"
                  nameKey="displayName"
                  cx="50%"
                  cy="48%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip content={<SegmentsTooltip />} />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  iconSize={9}
                  formatter={(value) => (
                    <span className="text-xs font-medium text-slate-700">
                      {value}
                    </span>
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {chartData.map((entry) => (
              <div
                key={entry.name}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.fill }}
                  />
                  <span className="truncate text-xs font-medium text-slate-700">
                    {entry.displayName}
                  </span>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-xs font-semibold text-slate-900">
                    {entry.day_count} d
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {entry.avg_kwh !== null
                      ? `${entry.avg_kwh.toFixed(1)} kWh`
                      : '—'}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {recentDays.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Most recent days
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {recentDays.map((day) => (
                  <span
                    key={`${day.date}-${day.cluster}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] text-slate-600 tabular-nums"
                  >
                    <span className="font-medium text-slate-800">{day.date}</span>
                    <span className="text-slate-300">•</span>
                    <span>{formatLabel(day.cluster)}</span>
                    {day.peak_hour !== null && day.peak_hour !== undefined && (
                      <span className="text-slate-400">({day.peak_hour}h)</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
