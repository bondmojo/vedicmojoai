/**
 * One way of showing dates and angles across the chart views.
 *
 * Calendar dates and local times use the viewer's timezone, as the views always
 * have. UTC instants say "UTC".
 */

const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/** "15 May 2026" */
export function formatDay(value: string | number | Date, timeZone?: string): string {
  return new Date(value).toLocaleDateString('en-GB', { ...DAY, timeZone })
}

/** "15 May 2026, 17:07" */
export function formatDayTime(value: string | number | Date, timeZone?: string): string {
  return new Date(value).toLocaleString('en-GB', {
    ...DAY, hour: '2-digit', minute: '2-digit', hour12: false, timeZone,
  })
}

/** "15 May 2026, 11:37:05 UTC" */
export function formatUtcInstant(value: string): string {
  const text = new Date(value).toLocaleString('en-GB', {
    ...DAY, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'UTC',
  })
  return `${text} UTC`
}

/**
 * d°mm'ss" for a degree value. Rounds the whole angle to arc-seconds before
 * splitting it, so seconds and minutes never read 60, and stops one second short
 * of the next sign so a graha is never shown at 30°00'00" of the sign it is in.
 */
export function formatDms(decimalDegrees: number): string {
  const signEnd = (Math.floor(decimalDegrees / 30) + 1) * 30 * 3600
  const total = Math.min(Math.round(decimalDegrees * 3600), signEnd - 1)
  const degrees = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return `${degrees}°${String(minutes).padStart(2, '0')}'${String(seconds).padStart(2, '0')}"`
}

/** A dignity key ("great_enemy") as words ("Great enemy"). */
export function dignityText(dignity: string): string {
  const words = dignity.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
