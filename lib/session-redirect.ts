/** Sends a signed-out visitor to the login page, then back to where they were. */

export const UNREACHABLE_MESSAGE = 'Could not reach the server. Check your connection and try again.'

/** True when the response says the session is gone; the page is then leaving. */
export function redirectIfSignedOut(response: { status?: number }): boolean {
  if (response.status !== 401) return false
  if (typeof window !== 'undefined' && window.location) {
    window.location.assign(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`)
  }
  return true
}
