import mermaid from 'mermaid'
import { protectIcons } from './diagramIcons'
import type { Diagram, DiagramNode, DiagramType, Direction, NodeShape } from './diagram'

interface RawNode {
  id: string
  label?: string
  descr?: string
  nodeId?: string
  level?: number
  alias?: string
  parentId?: string
  dir?: string
  shape?: string
  isGroup?: boolean
  isEdgeLabel?: boolean
  isDummy?: boolean
  cssCompiledStyles?: string[]
  cssStyles?: string[]
  description?: string | string[]
  attributes?: { name: string; type: string; keys: string[]; comment?: string }[]
  members?: unknown[]
  methods?: unknown[]
  annotations?: string[]
}

interface RawEdge {
  id: string
  start?: string
  end?: string
  source?: string
  target?: string
  label?: string
  text?: string
  startLabelRight?: string
  endLabelLeft?: string
  arrowTypeStart?: string
  arrowTypeEnd?: string
  thickness?: string
  pattern?: string
  animate?: boolean
  minlen?: number
  cssCompiledStyles?: string[]
  style?: string | string[]
  isLayoutOnly?: boolean
}

interface GraphDatabase {
  getData?: () => { nodes: RawNode[]; edges: RawEdge[]; direction?: string }
  getDirection?: () => string | undefined
}

const kinds: Record<string, DiagramType | undefined> = {
  flowchart: 'flowchart',
  'flowchart-v2': 'flowchart',
  class: 'classDiagram',
  classDiagram: 'classDiagram',
  state: 'stateDiagram',
  stateDiagram: 'stateDiagram',
  er: 'erDiagram',
  mindmap: 'mindmap',
}

const shapes: Record<string, NodeShape | undefined> = {
  rounded: 'round', round: 'round', roundedRect: 'round', 'rounded-rect': 'round', 'state-start': 'start',
  stateStart: 'start', start: 'start', 'state-end': 'end', stateEnd: 'end', stop: 'end', stadium: 'pill',
  diamond: 'diamond', question: 'diamond', choice: 'diamond', rhombus: 'diamond', hexagon: 'hexagon',
  circle: 'circle', mindmapCircle: 'circle', doublecircle: 'end', 'double-circle': 'end', ellipse: 'pill', cylinder: 'cylinder',
  cyl: 'cylinder', database: 'cylinder', lean_right: 'parallelogram', lean_left: 'parallelogram',
  'lean-r': 'parallelogram', 'lean-l': 'parallelogram', parallelogram: 'parallelogram', subroutine: 'subroutine',
  framedRect: 'subroutine',
}

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', logLevel: 'fatal', theme: 'dark' })

function direction(value: string | undefined): Direction {
  if (value === 'LR' || value === 'RL' || value === 'BT') return value
  return 'TB'
}

function createLabelReader(restore: (value: string) => string) {
  const decoder = document.createElement('textarea')
  return (value?: string) => {
    const text = (value ?? '').replace(/<br\s*\/?\s*>/gi, '\n').replace(/<\/?(?:b|strong|em|i|span|div|p|code)(?:\s[^>]*)?>/gi, '')
    // Avoid assigning user-provided markup, even in a detached element.
    decoder.innerHTML = text.replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    return restore(decoder.value.replace(/^`([\s\S]*)`$/, '$1'))
  }
}

function colorStyle(styles: string[], property: string) {
  const prefix = `${property}:`
  const value = styles.findLast((item) => item.trim().startsWith(prefix))?.trim().slice(prefix.length).trim()
  return value && CSS.supports('color', value) && !value.includes('var(') ? value : undefined
}

function memberLabel(member: unknown, plainText: ReturnType<typeof createLabelReader>) {
  if (typeof member === 'string') return plainText(member)
  if (!member || typeof member !== 'object') return ''
  if ('getDisplayDetails' in member && typeof member.getDisplayDetails === 'function') {
    const details = member.getDisplayDetails() as { displayText?: string }
    return plainText(details.displayText)
  }
  if ('id' in member && typeof member.id === 'string') return plainText(member.id)
  return ''
}

function nodeSections(node: RawNode, label: string, plainText: ReturnType<typeof createLabelReader>) {
  const attributes = node.attributes?.map((item) => {
    return [item.name, item.type, item.keys?.join(', '), item.comment].filter(Boolean).map(plainText).join('  ')
  })
  return [
    node.annotations?.map(plainText),
    Array.isArray(node.description) ? node.description.map(plainText).filter((line) => line !== label) : undefined,
    attributes,
    node.members?.map((member) => memberLabel(member, plainText)),
    node.methods?.map((method) => memberLabel(method, plainText)),
  ].map((section) => section?.filter(Boolean) ?? []).filter((section) => section.length)
}

function graphNodeIds(nodes: RawNode[], type: DiagramType, restore: (value: string) => string) {
  const treePath: [string, number][] = []
  const occurrences = new Map<string, number>()

  return new Map(nodes.map((node) => {
    const rawId = String(node.id)
    if (type === 'erDiagram' && !node.isGroup && node.label) return [rawId, `entity:${encodeURIComponent(restore(node.label))}`]
    if (type !== 'mindmap' || node.level === undefined) return [rawId, restore(rawId)]

    const name = restore(node.nodeId ?? rawId)
    const path = JSON.stringify([...treePath.slice(0, node.level), name])
    const count = occurrences.get(path) ?? 0
    occurrences.set(path, count + 1)
    treePath[node.level] = [name, count]
    treePath.length = node.level + 1
    return [rawId, encodeURIComponent(JSON.stringify(treePath))]
  }))
}

async function readDiagram(source: string): Promise<Diagram> {
  const { text, restore } = protectIcons(source)
  const plainText = createLabelReader(restore)
  const parsed = await mermaid.mermaidAPI.getDiagramFromText(text).catch((error: unknown) => {
    if (error instanceof Error) error.message = restore(error.message)
    throw error
  })
  const type = kinds[parsed.type]
  const database = parsed.db as GraphDatabase
  if (!type || typeof database.getData !== 'function') {
    throw new Error('This diagram type does not have an interactive preview. Use a flowchart, state diagram, class diagram, ER diagram, or mind map.')
  }

  const data = database.getData()
  const idMap = graphNodeIds(data.nodes, type, restore)
  const nodes = data.nodes.filter((node) => !node.isDummy && !node.isEdgeLabel).map((node): DiagramNode => {
    const shape = node.isGroup ? 'group' : (shapes[node.shape ?? ''] ?? 'rect')
    const isStateTerminator = type === 'stateDiagram' && (shape === 'start' || shape === 'end')
    const label = isStateTerminator ? '' : plainText(node.alias || node.label || node.descr || node.nodeId || String(node.id))
    const styles = [...(node.cssCompiledStyles ?? []), ...(node.cssStyles ?? [])]
    return {
      id: idMap.get(String(node.id)) ?? String(node.id),
      label,
      shape,
      tone: shape === 'diamond' || shape === 'start' ? 'violet' : shape === 'end' ? 'green' : 'neutral',
      parent: node.parentId === undefined ? undefined : idMap.get(String(node.parentId)),
      direction: node.dir ? direction(node.dir) : undefined,
      fill: colorStyle(styles, 'fill'),
      stroke: colorStyle(styles, 'stroke'),
      color: colorStyle(styles, 'color'),
      sections: nodeSections(node, label, plainText),
    }
  })

  const ids = new Set(nodes.map((node) => node.id))
  const edges = data.edges.flatMap((edge) => {
    const from = idMap.get(String(edge.start ?? edge.source))
    const to = idMap.get(String(edge.end ?? edge.target))
    if (edge.isLayoutOnly || !from || !to || !ids.has(from) || !ids.has(to)) return []
    const styles = typeof edge.style === 'string' ? [edge.style] : edge.style ?? []

    return [{
      id: edge.id,
      from,
      to,
      label: plainText(edge.label ?? edge.text),
      startLabel: plainText(edge.startLabelRight),
      endLabel: plainText(edge.endLabelLeft),
      startMarker: edge.arrowTypeStart,
      endMarker: edge.arrowTypeEnd || 'none',
      dashed: ['dotted', 'dashed'].includes(edge.thickness ?? '') || ['dotted', 'dashed'].includes(edge.pattern ?? ''),
      thick: edge.thickness === 'thick',
      invisible: edge.thickness === 'invisible',
      animated: Boolean(edge.animate),
      color: colorStyle([...(edge.cssCompiledStyles ?? []), ...styles], 'stroke'),
      minLength: edge.minlen,
    }]
  })

  return { type, direction: direction(data.direction ?? database.getDirection?.()), nodes, edges }
}

// Mermaid reuses its diagram database. Extract the graph before allowing another parse.
let lastParse = Promise.resolve()

export function parseDiagram(source: string) {
  const result = lastParse.then(() => readDiagram(source))
  lastParse = result.then(() => undefined, () => undefined)
  return result
}
