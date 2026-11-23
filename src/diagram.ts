export const STARTER_SOURCE = `flowchart TD

    %% Pull request workflow
    A(["\`GitPullRequest\` Open pull request"])
    B["\`Settings\` Run CI checks"]
    A --> B
    B --> C{Checks passing?}
    C -->|Yes| D["\`Users\` Request review"]
    C -->|No| E["\`TriangleAlert\` Fix failures"]
    E -.-> B
    D --> F(["\`GitMerge\` Merge pull request"])`

export const diagramTypes = {
  flowchart: 'Flowchart',
  stateDiagram: 'State diagram',
  classDiagram: 'Class diagram',
  erDiagram: 'ER diagram',
  mindmap: 'Mind map',
}

export type DiagramType = keyof typeof diagramTypes
export type Direction = 'TB' | 'BT' | 'LR' | 'RL'
export type Point = { x: number; y: number }
export type NodeShape = 'rect' | 'round' | 'pill' | 'diamond' | 'circle' | 'start' | 'end' | 'hexagon' | 'cylinder' | 'parallelogram' | 'subroutine' | 'group'
export type NodeTone = 'neutral' | 'violet' | 'green' | 'rose'

export type DiagramNode = {
  id: string
  label: string
  shape: NodeShape
  tone: NodeTone
  parent?: string
  direction?: Direction
  fill?: string
  stroke?: string
  color?: string
  sections: string[][]
}

export type DiagramEdge = {
  id: string
  from: string
  to: string
  label: string
  startLabel?: string
  endLabel?: string
  startMarker?: string
  endMarker?: string
  dashed: boolean
  thick: boolean
  invisible: boolean
  animated: boolean
  color?: string
  minLength?: number
}

export interface Diagram {
  type: DiagramType
  direction: Direction
  nodes: DiagramNode[]
  edges: DiagramEdge[]
}

export type PositionOverrides = Record<string, { point: Point; parent?: string }>

export function nodeKey(type: DiagramType, id: string) {
  return `${type}:${id}`
}
