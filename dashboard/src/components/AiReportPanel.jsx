import { useState } from 'react'
import { Sparkles, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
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
      setError(getApiError(err, 'Could not write your energy summary right now.'))
    } finally {
      setLoading(false)
    }
  }

  const flaggedNumbers = Array.isArray(report?.flagged_numbers)
    ? report.flagged_numbers
    : []

  return (
    <section
      aria-labelledby="ai-report-heading"
      className="rounded-2xl border border-slate-200/80 border-t-2 border-t-[#1c7293] bg-white px-5 py-6 shadow-[0_1px_4px_rgba(15,23,42,0.04)] sm:px-8 sm:py-8 lg:px-10 lg:py-9"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1c7293]">
            AI Energy Summary
          </p>
          <h2
            id="ai-report-heading"
            className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 sm:text-[26px]"
          >
            Your household outlook in plain English
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-500">
            Summarizes the week ahead, typical daily routines, and recent
            unusual spikes—with every number checked against your source data.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1c7293] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#155a75] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c7293] disabled:cursor-not-allowed disabled:opacity-65 sm:w-auto"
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

      <div className="mt-7 border-t border-slate-100 pt-6">
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3.5 text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div className="min-w-0 text-sm">
              <p className="font-medium">
                Summary unavailable
                {error.status ? ` (HTTP ${error.status})` : ''}
              </p>
              <p className="mt-0.5 break-words text-xs text-red-800">
                {error.message}
              </p>
            </div>
          </div>
        )}

        {!report && !loading && !error && (
          <p className="max-w-[65ch] text-base leading-relaxed text-slate-400 sm:text-lg">
            No summary generated yet. Select{' '}
            <span className="font-medium text-slate-600">Generate report</span>{' '}
            to turn your latest energy readings into a concise, easy-to-read
            briefing.
          </p>
        )}

        {loading && (
          <div className="max-w-[68ch] space-y-3 py-1" aria-live="polite">
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-11/12 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
          </div>
        )}

        {report && !loading && (
          <div className="space-y-5">
            {report.validated === false && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="text-xs leading-relaxed sm:text-sm">
                  <p className="font-semibold">
                    Some numbers could not be verified
                  </p>
                  <p className="mt-0.5 text-amber-800">
                    Double-check these values:{' '}
                    <span className="font-medium tabular-nums">
                      {flaggedNumbers.length > 0
                        ? flaggedNumbers.join(', ')
                        : 'unspecified'}
                    </span>
                  </p>
                </div>
              </div>
            )}

            <blockquote className="max-w-[70ch] border-l-2 border-[#1c7293]/40 pl-4 text-base leading-[1.8] text-slate-800 whitespace-pre-line sm:pl-6 sm:text-[19px]">
              {report.text || 'No summary text was returned.'}
            </blockquote>

            {report.validated === true && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1c7293]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Validated against source data
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
