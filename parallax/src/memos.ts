const drafts = new Map<string, string>()
const prefix = 'nightlab:memo:'

export function readMemo(id: string) {
  if (drafts.has(id)) return drafts.get(id)!
  try { return sessionStorage.getItem(prefix + id) ?? '' } catch { return '' }
}

export function writeMemo(id: string, value: string) {
  drafts.set(id, value)
  try {
    if (value) sessionStorage.setItem(prefix + id, value)
    else sessionStorage.removeItem(prefix + id)
  } catch { /* Keep the draft available when session storage is disabled. */ }
}
