import { readStorage, storage } from '../storage'

export const palettes = {
  'charcoal-sand': 'Charcoal and Sand',
  violet: 'Violet',
  'midnight-teal': 'Midnight Teal',
  'graphite-amber': 'Graphite and Amber',
  'plum-rose': 'Plum and Rose',
  'navy-ice': 'Navy and Ice',
} as const

export type Palette = keyof typeof palettes

export function isPalette(value: string | null | undefined): value is Palette {
  return typeof value === 'string' && Object.hasOwn(palettes, value)
}

export function getInitialPalette(): Palette {
  const saved = readStorage(storage.palette)
  if (isPalette(saved)) return saved
  const configured = document.documentElement.dataset.theme
  return isPalette(configured) ? configured : 'charcoal-sand'
}

export function applyPalette(palette: Palette) {
  const root = document.documentElement
  root.dataset.theme = palette
  const colors = getComputedStyle(root)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.getPropertyValue('--chrome').trim())
  const favicon = colors.getPropertyValue('--favicon').trim()
  if (favicon) document.querySelector('link[rel="icon"]')?.setAttribute('href', import.meta.env.BASE_URL + favicon)
}
