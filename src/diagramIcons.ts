import type { IconName } from 'lucide-react/dynamic'
import dynamicIconImports from 'lucide-react/dynamicIconImports'

const iconToken = /(`{1,2})([a-z\d][a-z\d-]*)\1/gi
const normalizeName = (name: string) => name.replaceAll('-', '').toLowerCase()
export const lucideIconNames = Object.keys(dynamicIconImports) as IconName[]
const iconNames = new Map(lucideIconNames.map((name) => [normalizeName(name), name]))

function findIcon(name: string) {
  const kebabName = name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()
  if (Object.hasOwn(dynamicIconImports, kebabName)) return kebabName as IconName
  const normalized = normalizeName(name)
  return iconNames.get(normalized) ?? iconNames.get(normalized.replace(/^lucide|icon$/g, ''))
}

// Mermaid treats a quoted label wrapped in backticks as Markdown. Shield icon
// tokens until the parser has returned the labels, then restore their spelling.
export function protectIcons(source: string) {
  let prefix = 'StudioLucideToken'
  while (source.includes(prefix)) prefix += 'X'

  const tokens = new Map<string, string>()
  const placeholders = new Map<string, string>()
  const text = source.replace(iconToken, (token, _delimiter: string, name: string) => {
    if (!findIcon(name)) return token
    let placeholder = placeholders.get(token)
    if (!placeholder) {
      placeholder = `${prefix}${tokens.size}End`
      placeholders.set(token, placeholder)
      tokens.set(placeholder, token)
    }
    return placeholder
  })

  if (!tokens.size) return { text, restore: (value: string) => value }
  const pattern = new RegExp(`${prefix}\\d+End`, 'g')
  return { text, restore: (value: string) => value.replace(pattern, (match) => tokens.get(match) ?? match) }
}

type LabelPart = { text: string; icon?: IconName }

export function labelParts(label: string): LabelPart[] {
  const parts: LabelPart[] = []
  let start = 0

  for (const match of label.matchAll(iconToken)) {
    const icon = findIcon(match[2])
    if (!icon) continue
    if (match.index > start) parts.push({ text: label.slice(start, match.index) })
    parts.push({ text: icon.replaceAll('-', ' '), icon })
    start = match.index + match[0].length
  }

  if (start < label.length) parts.push({ text: label.slice(start) })
  return parts
}
