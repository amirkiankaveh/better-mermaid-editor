import { graphlib, layout } from '@dagrejs/dagre'
import type { Edge, Node } from '@xyflow/react'
import { nodeKey } from './diagram'
import { labelParts } from './diagramIcons'
import type { Diagram, DiagramEdge, DiagramNode, Direction, Point, PositionOverrides } from './diagram'

export type CanvasNode = Node<DiagramNode & { width: number; height: number; showId: boolean }, 'mermaid'>
export type CanvasEdge = Edge<DiagramEdge & { direction: Direction }, 'mermaid'>

function labelLength(line: string) {
  return labelParts(line).reduce((length, part) => length + (part.icon ? 3 : Array.from(part.text).length), 0)
}

function nodeSize(node: DiagramNode) {
  const lines = node.label.split('\n').map(labelLength)
  const extra = node.sections.flat()
  const longest = Math.max(...lines, ...extra.map((line) => labelLength(line) * 0.88))
  const contentWidth = Math.min(Math.max(154, longest * 9.4 + 48), 380)
  const labelHeight = lines.reduce((sum, length) => sum + Math.max(1, Math.ceil(length / 31)) * 23, 0)
  const sectionHeight = node.sections.reduce((height, section) => {
    return height + 16 + section.reduce((sum, line) => sum + Math.max(1, Math.ceil(labelLength(line) / 37)) * 20, 0)
  }, 0)

  switch (node.shape) {
    case 'start': return { width: 23, height: 23 }
    case 'end':
      if (!node.label) return { width: 30, height: 30 }
      return { width: Math.max(82, contentWidth), height: Math.max(82, contentWidth) }
    case 'circle': return { width: Math.max(74, contentWidth), height: Math.max(74, contentWidth) }
    case 'diamond': return { width: Math.max(188, contentWidth + 12), height: Math.max(142, labelHeight + 70) }
    case 'pill': return { width: Math.max(198, contentWidth), height: Math.max(60, labelHeight + 28) }
    case 'group': return { width: Math.max(160, contentWidth), height: 84 }
    default: return { width: contentWidth, height: Math.max(60, labelHeight + sectionHeight + 28) }
  }
}

const starterCenters = new Map<string, Point>([
  ['A', { x: 322, y: 30 }],
  ['B', { x: 322, y: 152 }],
  ['C', { x: 322, y: 311 }],
  ['D', { x: 135, y: 449 }],
  ['E', { x: 512, y: 449 }],
  ['F', { x: 135, y: 573 }],
])
const starterTones = new Map<string, DiagramNode['tone']>([['A', 'violet'], ['E', 'rose'], ['F', 'green']])
const starterLinks = ['A:B', 'B:C', 'C:D', 'C:E', 'E:B', 'D:F']

function getStarterPositions(diagram: Diagram) {
  if (diagram.type !== 'flowchart' || diagram.direction !== 'TB' || diagram.nodes.length !== 6 || diagram.edges.length !== 6) return
  if (!diagram.nodes.every(({ id, shape, parent }) =>
    !parent && starterCenters.has(id) && shape === (id === 'C' ? 'diamond' : id === 'A' || id === 'F' ? 'pill' : 'rect'))) return
  if (!diagram.edges.every(({ from, to }, index) => `${from}:${to}` === starterLinks[index])) return
  return starterCenters
}

export function placeDiagram(diagram: Diagram, overrides: PositionOverrides) {
  const children = new Map<string | undefined, DiagramNode[]>()
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]))
  for (const node of diagram.nodes) {
    const parent = node.parent && byId.get(node.parent)?.shape === 'group' ? node.parent : undefined
    const siblings = children.get(parent) ?? []
    siblings.push(node)
    children.set(parent, siblings)
  }

  function directChild(id: string, parent?: string) {
    let node = byId.get(id)
    const visited = new Set<string>()
    while (node && node.parent !== parent && !visited.has(node.id)) {
      visited.add(node.id)
      node = node.parent ? byId.get(node.parent) : undefined
    }
    return node?.parent === parent ? node?.id : undefined
  }

  const starter = getStarterPositions(diagram)

  function arrange(parent?: string, rankdir = diagram.direction) {
    const graph = new graphlib.Graph({ multigraph: true })
    graph.setGraph({ rankdir, ranksep: 72, nodesep: 74, marginx: 0, marginy: 0 })
    graph.setDefaultEdgeLabel(() => ({}))

    const siblings = (children.get(parent) ?? []).map((node) => {
      const nested: ReturnType<typeof arrange> | undefined = node.shape === 'group' ? arrange(node.id, node.direction ?? rankdir) : undefined
      const size = nodeSize(node)
      const width = nested ? Math.max(size.width, nested.width + 68) : size.width
      const height = nested ? Math.max(size.height, nested.height + 78) : size.height
      graph.setNode(node.id, { width, height })
      return { node, width, height, nested }
    })

    for (const edge of diagram.edges) {
      const from = directChild(edge.from, parent)
      const to = directChild(edge.to, parent)
      if (from && to && from !== to && graph.hasNode(from) && graph.hasNode(to)) {
        graph.setEdge(from, to, { minlen: Math.max(1, edge.minLength ?? 1) }, edge.id)
      }
    }

    if (siblings.length && !(starter && !parent)) layout(graph)

    const nodes: CanvasNode[] = []
    for (const { node, width, height, nested } of siblings) {
      const center = starter?.get(node.id) ?? graph.node(node.id)
      const position = { x: center.x - width / 2, y: center.y - height / 2 }
      if (parent) {
        position.x += 34
        position.y += 47
      }
      const override = overrides[nodeKey(diagram.type, node.id)]
      const tone = starter ? starterTones.get(node.id) ?? node.tone : node.tone
      const showId = diagram.type === 'flowchart' && node.shape !== 'group'
      const label = labelParts(node.label).map((part) => part.text).join('') || (node.shape === 'start' ? 'Start' : 'End')
      nodes.push({
        id: node.id,
        type: 'mermaid',
        data: { ...node, tone, width, height, showId },
        parentId: parent,
        position: override && override.parent === parent ? override.point : position,
        width,
        height,
        dragHandle: node.shape === 'group' ? '.group-title' : undefined,
        ariaLabel: showId && label !== node.id ? `${label}, node ID ${node.id}` : label,
        zIndex: node.shape === 'group' ? 0 : 2,
      })
      if (nested) nodes.push(...nested.nodes)
    }

    return { nodes, width: graph.graph().width ?? 0, height: graph.graph().height ?? 0 }
  }

  const edges: CanvasEdge[] = diagram.edges.filter((edge) => !edge.invisible).map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    sourceHandle: 'bottom-out',
    targetHandle: 'top-in',
    type: 'mermaid',
    data: { ...edge, direction: diagram.direction },
    zIndex: 1,
  }))

  return { nodes: arrange().nodes, edges }
}
