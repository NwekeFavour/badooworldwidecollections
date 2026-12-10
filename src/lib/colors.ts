const namedSwatches: Record<string, string> = {
  black: '#171717', white: '#ffffff', red: '#ef4444', 'watermelon red': '#f43f5e',
  green: '#16a34a', 'watermelon green': '#15803d', blue: '#2563eb', navy: '#1e3a8a',
  grey: '#9ca3af', gray: '#9ca3af', charcoal: '#374151', pink: '#ec4899',
  cream: '#fff7d6', beige: '#d6c3a1', brown: '#854d0e', orange: '#f97316',
  yellow: '#eab308', purple: '#9333ea', burgundy: '#881337', maroon: '#7f1d1d',
  teal: '#0f766e', olive: '#657a16', multicolor: 'conic-gradient(#ef4444, #facc15, #22c55e, #3b82f6, #a855f7, #ef4444)',
  rose: '#f43f5e', 'sky blue': '#38bdf8', 'light blue': '#7dd3fc', 'royal blue': '#2563eb',
  'forest green': '#166534', 'olive green': '#657a16', 'off white': '#f8f8f2',
  tan: '#d2b48c', mustard: '#d4a017', 'light pink': '#f9a8d4',
}

export function colorSwatch(value: string): string {
  const normalized = value.trim().toLowerCase()
  const combination = normalized.split('/').map((part) => part.trim()).filter(Boolean)
  if (combination.length > 1) return `linear-gradient(90deg, ${combination.map((part) => colorSwatch(part)).join(', ')})`
  if (namedSwatches[normalized]) return namedSwatches[normalized]
  if (typeof CSS !== 'undefined' && CSS.supports('color', value)) return value
  return '#cbd5e1'
}
