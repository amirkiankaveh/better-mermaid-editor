import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { insertCompletionText, pickedCompletion, snippetCompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { tags } from '@lezer/highlight'
import { lucideIconNames } from './diagramIcons'

const keywords = ['flowchart', 'graph', 'subgraph', 'end', 'direction', 'classDef', 'class', 'style', 'linkStyle', 'click', 'stateDiagram-v2', 'state', 'classDiagram', 'namespace', 'erDiagram', 'mindmap', 'accTitle', 'accDescr']
const directions = ['TD', 'TB', 'BT', 'LR', 'RL']
const keywordPattern = new RegExp(`^(?:${keywords.join('|')})\\b`)
const directionPattern = new RegExp(`^(?:${directions.join('|')})\\b`)
const operatorPattern = /^(?:<?(?:[-.=]+(?:x|o|>)|--+|==+)|(?:x|o)[-.]{2,}>?|[{}[\]();&:@])/

const completions: Completion[] = [
  ...keywords.map((label) => ({ label, type: 'keyword' })),
  snippetCompletion('flowchart ${TD}\n    ${A}[${Start}] --> ${B}[${Next}]', { label: 'flowchart template', type: 'text', detail: 'New graph' }),
  snippetCompletion('subgraph ${Group}\n    ${A}[${Step}]\nend', { label: 'subgraph block', type: 'text' }),
  snippetCompletion('-->|${label}| ${Node}', { label: '-->|label|', type: 'operator' }),
  ...['-->', '---', '-.->', '==>', '<-->'].map((label) => ({ label, type: 'operator' })),
]

// Skip complete tokens before looking for an opening delimiter at the cursor.
function iconPrefix(before: string) {
  const tokens = /(`{1,2})[a-z\d][a-z\d-]*\1|(`{1,2})([a-z\d][a-z\d-]*)?$/gi
  for (const match of before.matchAll(tokens)) {
    if (match[2]) return { delimiter: match[2], length: match[3]?.length ?? 0 }
  }
}

const insertIcon: Exclude<Completion['apply'], string | undefined> = (view, completion, from, to) => {
  const line = view.state.doc.lineAt(from)
  const prefix = iconPrefix(line.text.slice(0, from - line.from))
  if (!prefix) return

  const { delimiter } = prefix
  const after = line.text.slice(to - line.from)
  const suffix = /^[a-z\d-]*/i.exec(after)?.[0] ?? ''
  const closing = after.slice(suffix.length).match(/^`{1,2}/)?.[0] ?? ''
  const end = to + suffix.length + Math.min(closing.length, delimiter.length)

  view.dispatch({
    ...insertCompletionText(view.state, completion.label + delimiter, from, end),
    annotations: pickedCompletion.of(completion),
  })
}

const iconCompletions: Completion[] = lucideIconNames.map((label) => ({
  label,
  type: 'constant',
  detail: 'Lucide icon',
  apply: insertIcon,
}))

export const mermaidLanguage = StreamLanguage.define({
  name: 'mermaid',
  startState: () => ({ close: '' }),
  blankLine(state) { state.close = '' },
  token(stream, state) {
    if (stream.sol()) state.close = ''
    if (stream.eatSpace()) return null
    if (state.close) {
      if (stream.peek() === state.close) {
        stream.next()
        state.close = ''
        return 'punctuation'
      }
      if (stream.match(/^"(?:\\.|[^"\\])*"?/)) return 'string'
      stream.next()
      while (!stream.eol() && stream.peek() !== state.close && stream.peek() !== '"') stream.next()
      return 'string'
    }
    if (stream.match(/^%%.*/)) return 'comment'
    if (stream.match(keywordPattern)) return 'keyword'
    if (stream.match(directionPattern)) return 'atom'
    if (stream.match(/^"(?:\\.|[^"\\])*"?/)) return 'string'
    if (stream.match(/^\(\[/)) { state.close = ']'; return 'punctuation' }
    if (stream.match(/^\(\(/)) { state.close = ')'; return 'punctuation' }
    const opener = stream.peek()
    const closer = opener === '[' ? ']' : opener === '{' ? '}' : opener === '|' ? '|' : opener === '(' ? ')' : ''
    if (closer) { stream.next(); state.close = closer; return 'punctuation' }
    if (stream.match(operatorPattern)) return 'operator'
    if (stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u)) return 'variableName'
    if (stream.match(/^\d+(?:\.\d+)?/)) return 'number'
    stream.next()
    return null
  },
  languageData: { commentTokens: { line: '%%' } },
})

export const mermaidHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--syntax-keyword)' },
  { tag: tags.atom, color: 'var(--syntax-direction)' },
  { tag: tags.comment, color: 'var(--syntax-comment)' },
  { tag: tags.string, color: 'var(--syntax-string)' },
  { tag: tags.operator, color: 'var(--syntax-operator)' },
  { tag: tags.punctuation, color: 'var(--syntax-punctuation)' },
  { tag: tags.variableName, color: 'var(--syntax-identifier)' },
  { tag: tags.number, color: 'var(--syntax-number)' },
]))

export function completeMermaid(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)
  if (before.trimStart().startsWith('%%')) return null

  const icon = iconPrefix(before)
  if (icon) {
    return {
      from: context.pos - icon.length,
      options: iconCompletions,
      validFor: (text, from, _to, state) =>
        /^[a-z\d-]*$/i.test(text) && state.sliceDoc(Math.max(0, from - 1), from) === '`',
    }
  }

  const token = context.matchBefore(/[\p{L}\p{N}_-]+/u)
  if (!token && !context.explicit) return null
  const options = /^\s*(?:flowchart|graph|direction)\s+[A-Z]*$/.test(before)
    ? directions.map((label) => ({ label, type: 'constant' }))
    : [...completions, ...knownNodes(context.state.doc.toString()).map((label) => ({ label, type: 'variable', detail: 'Node' }))]
  return { from: token?.from ?? context.pos, options }
}

function knownNodes(source: string) {
  const nodes = new Set<string>()
  for (const line of source.split('\n')) {
    if (line.trimStart().startsWith('%%')) continue
    for (const match of line.matchAll(/(?:^|[-=>|]\s*)\s*([\p{L}_][\p{L}\p{N}_]*)\s*(?=[[({]|[-=.]{2,}|$)/gu)) {
      if (!keywords.includes(match[1]) && !directions.includes(match[1])) nodes.add(match[1])
    }
  }
  return Array.from(nodes)
}
