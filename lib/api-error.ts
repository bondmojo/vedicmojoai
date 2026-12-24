/**
 * Turning a failed API response into one sentence a practitioner can read.
 * Client-safe: no server imports.
 */

/** The response body as an object, or `{}` when it is not JSON (for example an HTML error page). */
export async function readJson(res: Response): Promise<any> {
  try {
    return await res.json()
  } catch {
    return {}
  }
}

/**
 * The most specific message the API gave. For a 4xx the `message`, or the first
 * field error, says what to change; for a 5xx only the generic `error` is shown,
 * because `message` carries internals.
 */
export function apiErrorMessage(data: any, status: number | undefined, fallback: string): string {
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null)
  if (status !== undefined && status >= 500) return text(data?.error) ?? fallback
  const fieldError = data?.details && typeof data.details === 'object'
    ? Object.entries(data.details as Record<string, unknown>)
        .map(([field, messages]) =>
          Array.isArray(messages) && text(messages[0]) ? `${field}: ${messages[0]}` : null)
        .find((message) => message !== null) ?? null
    : null
  return text(data?.message) ?? fieldError ?? text(data?.error) ?? fallback
}
