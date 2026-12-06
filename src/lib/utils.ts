import clsx, { type ClassValue } from 'clsx'

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
}

export function normalizeText(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim()
}

export function normalizeKey(value: string) {
  return normalizeText(value).toLocaleLowerCase().replace(/[’‘]/g, "'")
}

export function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function formatDate(timestamp: number | null, withTime = false, locale = 'zh-TW') {
  if (!timestamp) return '尚未複習'
  return new Intl.DateTimeFormat(locale, {
    month: 'short', day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(timestamp)
}

export function daysUntil(timestamp: number) {
  return Math.ceil((timestamp - Date.now()) / 86_400_000)
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 500)
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function plural(n: number, unit: string) {
  return `${n} ${unit}`
}
