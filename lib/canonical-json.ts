/**
 * JSON with object keys sorted at every level, so equal values always
 * serialize to the same text. Used for identities that get hashed; pass only
 * closed, validated records (requirements 6.2), never open-ended JSON.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) =>
    typeof entry === 'object' && entry !== null && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : entry
  )
}
