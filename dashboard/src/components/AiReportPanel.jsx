import { useState } from 'react'
import {
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FileText,
} from 'lucide-react'
import { fetchReport, getApiError } from '../api'

export default function AiReportPanel() {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function handleGenerate() {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchReport()
      setReport(data)
    } catch (err) {
      setError(getApiError(err, 'Failed to generate AI energy report.'))
    } finally {
      setLoading(false)
    }
  }

  const flaggedNumbers = Array.isArray(report?.flagged_numbers)
    ? report.flagged_numbers
    : []

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1c7293]/10 text-[#1c7293]">
            <Sparkles className="h-4.5 w-4.5" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              AI Report
            </h2>
            <p className="text-xs text-slate-500">
              Plain-English household summary checked against source data
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1c7293] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#155973] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Writing...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate report
            </>
          )}
        </button>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">
              Could not generate report
              {error.status ? ` (HTTP ${error.status})` : ''}
            </p>
            <p className="mt-0.5 break-words text-xs text-rose-800">
              {error.message}
            </p>
          </div>
        </div>
      )}

      {!report && !loading && !error && (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <FileText className="h-6 w-6 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            Ready to write your energy summary
          </p>
          <p className="mt-0.5 max-w-md text-xs text-slate-500">
            Click &ldquo;Generate report&rdquo; to synthesize your forecast,
            usage patterns, and recent unusual readings into plain English.
          </p>
        </div>
      )}

      {loading && (
        <div className="mt-5 space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
          <div className="h-3.5 w-full animate-pulse rounded bg-slate-200/80" />
          <div className="h-3.5 w-11/12 animate-pulse rounded bg-slate-200/80" />
          <div className="h-3.5 w-4/5 animate-pulse rounded bg-slate-200/80" />
        </div>
      )}

      {report && !loading && (
        <div className="mt-5 space-y-3.5">
          {report.validated === true ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Validated against source data
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="text-xs">
                <p className="font-semibold">
                  Numeric verification flagged unverified values
                </p>
                <p className="mt-0.5 text-amber-800">
                  Flagged numbers not found in source JSON:{' '}
                  <span className="font-mono font-semibold">
                    {flaggedNumbers.length > 0
                      ? flaggedNumbers.join(', ')
                      : 'none listed'}
                  </span>
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 bg-[#fafbf9] p-4 sm:p-5">
            <p className="text-[15px] leading-relaxed text-slate-800 whitespace-pre-line">
              {report.text || 'No summary text was returned.'}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
