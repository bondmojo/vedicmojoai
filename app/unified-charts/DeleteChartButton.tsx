/**
 * Delete action for a saved chart: a button plus the confirmation dialog it
 * opens. Shared by the chart list (`/unified-charts`) and the detail page.
 *
 * The dialog is a native modal `<dialog>`, so the browser supplies the focus
 * trap, the inert background, Escape-to-cancel and returning focus to the
 * button on close. Focus starts on Cancel, never on the destructive button.
 */

'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { UNREACHABLE_MESSAGE } from '@/lib/session-redirect'

interface DeleteChartProps {
  chartId: string
  chartName: string
  /** Short calculation-system name: one person can have a chart in each system. */
  systemLabel?: string
  /** Called once the chart is gone. The caller removes it from view. */
  onDeleted: () => void
}

/** Returns null once the chart is gone, otherwise a message for the user. */
async function requestDelete(chartId: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/unified-charts/${chartId}`, { method: 'DELETE' })
    // 404: already deleted, e.g. from another tab.
    if (res.ok || res.status === 404) return null
    if (res.status === 401) return 'Your session has ended. Sign in again, then retry.'
    return 'Could not delete this chart. Please try again.'
  } catch {
    return UNREACHABLE_MESSAGE
  }
}

export default function DeleteChartButton({
  className,
  ...chart
}: DeleteChartProps & { className: string }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Delete chart ${chart.chartName}${chart.systemLabel ? ` (${chart.systemLabel})` : ''}`}
        className={className}
      >
        Delete
      </button>
      {open && <DeleteChartDialog {...chart} onClose={() => setOpen(false)} />}
    </>
  )
}

export function DeleteChartDialog({
  chartId,
  chartName,
  systemLabel,
  onDeleted,
  onClose,
}: DeleteChartProps & { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    cancelRef.current?.focus()
  }, [])

  // Disabling the focused button drops keyboard focus, so put it back after a failure.
  useEffect(() => {
    if (error) cancelRef.current?.focus()
  }, [error])

  // A delete in flight can't be cancelled, and closing now would hide its error.
  // `onCancel` alone isn't enough: Chrome ignores it for a second Escape in a
  // row. Listen on the window because disabling the focused button moves focus
  // out of the dialog.
  useEffect(() => {
    if (!deleting) return
    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') e.preventDefault()
    }
    window.addEventListener('keydown', blockEscape, true)
    return () => window.removeEventListener('keydown', blockEscape, true)
  }, [deleting])

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    const failure = await requestDelete(chartId)
    if (failure === null) {
      // Stay in the "Deleting…" state: the caller unmounts this with the chart.
      onDeleted()
      return
    }
    setError(failure)
    setDeleting(false)
  }

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={onClose}
      onCancel={(e) => {
        if (deleting) e.preventDefault()
      }}
      className="w-[calc(100%-2rem)] max-w-md rounded-lg border border-gray-700 bg-gray-900 p-6 text-ink shadow-xl backdrop:bg-black/60"
    >
      <h2 id={titleId} className="text-lg font-semibold break-words">
        Delete &ldquo;{chartName}&rdquo;?
      </h2>
      <div id={descriptionId} className="mt-3 text-sm text-gray-300">
        {systemLabel && <p className="mb-2">Calculation system: {systemLabel}</p>}
        <p>This can&apos;t be undone. Deleting the chart also deletes its:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>AI analysis runs and reports</li>
          <li>duration analyses</li>
          <li>matchmaking results</li>
        </ul>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-unfavorable">
          {error}
        </p>
      )}

      <div className="mt-6 flex justify-end gap-3">
        <button
          ref={cancelRef}
          type="button"
          onClick={() => dialogRef.current?.close()}
          disabled={deleting}
          className="rounded-lg border border-gray-600 px-4 py-2 text-sm font-medium text-ink hover:bg-gray-800 transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {deleting ? 'Deleting…' : 'Delete chart'}
        </button>
      </div>
    </dialog>
  )
}
