import { memo, useEffect, useId, useRef } from 'react'
import type { CSSProperties } from 'react'
import {
  Background, BackgroundVariant, BaseEdge, EdgeLabelRenderer, Handle, MiniMap, Position, ReactFlow,
  getSmoothStepPath, useInternalNode, useNodesInitialized, useReactFlow, useViewport,
} from '@xyflow/react'
import type { EdgeProps, NodeProps, OnNodesChange } from '@xyflow/react'
import { Maximize, Minus, Move, Plus } from 'lucide-react'
import { DiagramLabel } from './DiagramLabel'
import type { CanvasEdge, CanvasNode } from './layout'
import type { Direction } from './diagram'
import '@xyflow/react/dist/style.css'

const sides = [Position.Top, Position.Right, Position.Bottom, Position.Left]
const toneColors = {
  neutral: 'var(--minimap-node-neutral)',
  violet: 'var(--minimap-node-accent)',
  green: 'var(--minimap-node-success)',
  rose: 'var(--minimap-node-warning)',
}

const DiagramNodeView = memo(function DiagramNodeView({ data, selected }: NodeProps<CanvasNode>) {
  const style = {
    '--node-custom-fill': data.fill,
    '--node-custom-stroke': data.stroke,
    '--node-custom-color': data.color,
  } as CSSProperties

  return (
    <div className={`diagram-node shape-${data.shape} tone-${data.tone}${selected ? ' is-selected' : ''}`} style={style}>
      <div className="node-face">
        <div className="node-label">
          <span className={data.shape === 'group' ? 'group-title' : undefined}><DiagramLabel text={data.label} /></span>
        </div>
        {data.sections.map((section, index) => (
          <div className="node-section" key={index}>
            {section.map((line, lineIndex) => <div key={lineIndex}><DiagramLabel text={line} /></div>)}
          </div>
        ))}
      </div>
      {data.showId && <span className="node-id-badge" title={data.id} aria-hidden="true">{data.id}</span>}
      {sides.map((side) => (
        <div key={side}>
          <Handle type="target" position={side} id={`${side}-in`} isConnectable={false} className="handle-in" />
          <Handle type="source" position={side} id={`${side}-out`} isConnectable={false} />
        </div>
      ))}
    </div>
  )
})

const primaryRoute: Record<Direction, [Position, Position]> = {
  TB: [Position.Bottom, Position.Top],
  BT: [Position.Top, Position.Bottom],
  LR: [Position.Right, Position.Left],
  RL: [Position.Left, Position.Right],
}

function port(point: { x: number; y: number }, width: number, height: number, side: Position, inset = 0) {
  const x = side === Position.Left ? -width / 2 : side === Position.Right ? width / 2 : 0
  const y = side === Position.Top ? -height / 2 : side === Position.Bottom ? height / 2 : 0
  return { x: point.x + x - Math.sign(x) * inset, y: point.y + y - Math.sign(y) * inset }
}

function EdgeMarker({ id, kind, color }: { id: string; kind: string; color: string }) {
  const marker = kind.toLowerCase().replace(/^arrow_/, '').replaceAll('_', '')
  let shape
  switch (marker) {
    case 'none': case 'open': return null
    case 'circle': shape = <circle cx="7" cy="7" r="4" fill="var(--edge-marker-fill)" stroke={color} strokeWidth="1.5" />; break
    case 'cross': shape = <path d="M4 3L11 11M11 3L4 11" stroke={color} strokeWidth="1.5" />; break
    case 'aggregation': case 'composition':
      shape = <path d="M1 7L7 2L13 7L7 12Z" fill={marker === 'composition' ? color : 'var(--edge-marker-fill)'} stroke={color} strokeWidth="1.4" />
      break
    case 'lollipop':
      shape = <circle cx="7" cy="7" r="5" fill="var(--edge-marker-fill)" stroke={color} strokeWidth="1.4" />
      break
    case 'dependency':
      shape = <path d="M3 2L12 7L3 12" fill="none" stroke={color} strokeWidth="1.4" />
      break
    case 'extension':
      shape = <path d="M2 2L13 7L2 12Z" fill="var(--edge-marker-fill)" stroke={color} strokeWidth="1.4" />
      break
    case 'zeroormore': case 'oneormore': case 'zeroorone': case 'onlyone':
      shape = <>
        {marker.endsWith('more') ? <path d="M5 7L13 1M5 7L13 13" stroke={color} strokeWidth="1.2" /> : <path d="M11 2V12" stroke={color} strokeWidth="1.3" />}
        {marker.startsWith('zero') ? <circle cx="4" cy="7" r="2.5" fill="var(--edge-marker-fill)" stroke={color} strokeWidth="1.2" /> : <path d="M5 2V12" stroke={color} strokeWidth="1.3" />}
      </>
      break
    default: shape = <path d="M3 1L13 7L3 13Z" fill={color} />
  }
  return <marker id={id} markerWidth="14" markerHeight="14" refX="12" refY="7" viewBox="0 0 14 14" markerUnits="userSpaceOnUse" orient="auto-start-reverse">{shape}</marker>
}

function DiagramEdgeView({ id, data, source, target, selected }: EdgeProps<CanvasEdge>) {
  const sourceNode = useInternalNode<CanvasNode>(source)
  const targetNode = useInternalNode<CanvasNode>(target)
  const marker = useId()
  if (!data || !sourceNode || !targetNode) return null

  const sourceWidth = sourceNode.data.width
  const sourceHeight = sourceNode.data.height
  const targetWidth = targetNode.data.width
  const targetHeight = targetNode.data.height
  const start = {
    x: sourceNode.internals.positionAbsolute.x + sourceWidth / 2,
    y: sourceNode.internals.positionAbsolute.y + sourceHeight / 2,
  }
  const end = {
    x: targetNode.internals.positionAbsolute.x + targetWidth / 2,
    y: targetNode.internals.positionAbsolute.y + targetHeight / 2,
  }
  const dx = end.x - start.x
  const dy = end.y - start.y
  const horizontal = data.direction === 'LR' || data.direction === 'RL'
  const primaryDistance = horizontal ? dx : dy
  const offsetDistance = horizontal ? dy : dx
  const back = (data.direction === 'BT' || data.direction === 'RL') ? primaryDistance > 0 : primaryDistance < 0

  let [sourceSide, targetSide] = primaryRoute[data.direction]
  if (source === target) {
    sourceSide = Position.Right
    targetSide = Position.Top
  } else if (back && data.dashed) {
    sourceSide = targetSide = horizontal
      ? (dy >= 0 ? Position.Bottom : Position.Top)
      : (dx <= 0 ? Position.Right : Position.Left)
  } else if (Math.abs(primaryDistance) < (horizontal ? 24 : 22) && Math.abs(offsetDistance) > 22) {
    if (horizontal) [sourceSide, targetSide] = dy >= 0 ? primaryRoute.TB : primaryRoute.BT
    else [sourceSide, targetSide] = dx >= 0 ? primaryRoute.LR : primaryRoute.RL
  } else if (back) {
    [sourceSide, targetSide] = [targetSide, sourceSide]
  } else if (sourceNode.data.shape === 'diamond' && Math.abs(offsetDistance) > 90) {
    sourceSide = horizontal
      ? (dy > 0 ? Position.Bottom : Position.Top)
      : (dx > 0 ? Position.Right : Position.Left)
  }

  const from = port(start, sourceWidth, sourceHeight, sourceSide, 0)
  const to = port(end, targetWidth, targetHeight, targetSide, 2)
  const [path, labelX, labelY] = source === target
    ? [`M ${from.x} ${from.y} h 25 q 12 0 12 -12 V ${to.y - 26} q 0 -12 -12 -12 H ${to.x + 12} q -12 0 -12 12 V ${to.y}`, from.x + 37, to.y - 29]
    : getSmoothStepPath({
      sourceX: from.x, sourceY: from.y, sourcePosition: sourceSide,
      targetX: to.x, targetY: to.y, targetPosition: targetSide,
      borderRadius: 12, offset: back && data.dashed ? 20 : 13,
    })
  const negative = data.label.toLowerCase() === 'no' || sourceNode.data.tone === 'rose' || targetNode.data.tone === 'rose'
  const color = data.color ?? (negative ? 'var(--edge-stroke-warning)' : 'var(--edge-stroke)')
  const endMarker = data.endMarker ?? 'none'
  const markerStart = data.startMarker && !['none', 'open'].includes(data.startMarker) ? `url(#${marker}-start)` : undefined
  const markerEnd = !['none', 'open'].includes(endMarker) ? `url(#${marker}-end)` : undefined
  const labels = [
    { text: data.label, x: labelX, y: labelY },
    { text: data.startLabel, x: from.x + (labelX - from.x) * 0.4, y: from.y + (labelY - from.y) * 0.4 },
    { text: data.endLabel, x: to.x + (labelX - to.x) * 0.4, y: to.y + (labelY - to.y) * 0.4 },
  ]

  return <>
    <defs>
      {markerStart && <EdgeMarker id={`${marker}-start`} kind={data.startMarker!} color={color} />}
      {markerEnd && <EdgeMarker id={`${marker}-end`} kind={endMarker} color={color} />}
    </defs>
    <BaseEdge id={id} path={path} markerStart={markerStart} markerEnd={markerEnd} className={data.animated ? 'animated-edge' : undefined}
      style={{ stroke: color, strokeWidth: selected || data.thick ? 3 : 2, strokeDasharray: data.dashed || data.animated ? '7 6' : undefined }} />
    <EdgeLabelRenderer>
      {labels.map(({ text, x, y }, index) => text && <div key={index} className={`edge-label${negative ? ' edge-label-warning' : ''}`} style={{ transform: `translate(-50%, -50%) translate(${x}px,${y}px)` }}><DiagramLabel text={text} /></div>)}
    </EdgeLabelRenderer>
  </>
}

function CanvasControls({ hasNodes, fitRequest }: { hasNodes: boolean; fitRequest: number }) {
  const { zoom } = useViewport()
  const { fitView, zoomIn, zoomOut, zoomTo } = useReactFlow()
  const ready = useNodesInitialized()
  const lastFit = useRef(0)

  useEffect(() => {
    if (!ready || !hasNodes || fitRequest === lastFit.current) return
    const frame = requestAnimationFrame(() => {
      lastFit.current = fitRequest
      void fitView({ padding: { top: "7%", right: "11%", bottom: "17%", left: "11%" }, maxZoom: 1, duration: fitRequest > 1 ? 220 : 0 })
    })
    return () => cancelAnimationFrame(frame)
  }, [fitView, fitRequest, hasNodes, ready])

  return (
    <div className="canvas-controls" aria-label="Canvas view controls">
      <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => void zoomOut({ duration: 160 })}><Minus size={17} /></button>
      <button type="button" className="zoom-value" title="Reset zoom to 100%" aria-label={`Zoom ${Math.round(zoom * 100)} percent. Reset to 100 percent`} onClick={() => void zoomTo(1, { duration: 180 })}>{Math.round(zoom * 100)}%</button>
      <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => void zoomIn({ duration: 160 })}><Plus size={17} /></button>
      <button type="button" className="fit-button" aria-label="Fit diagram" title="Fit diagram" disabled={!hasNodes}
        onClick={() => void fitView({ padding: 0.14, maxZoom: 1, duration: 260 })}><Maximize size={16} /></button>
    </div>
  )
}

const nodeTypes = { mermaid: DiagramNodeView }
const edgeTypes = { mermaid: DiagramEdgeView }
const miniColor = (node: CanvasNode) => node.data.stroke ?? toneColors[node.data.tone]

type DiagramCanvasProps = {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  onNodesChange: OnNodesChange<CanvasNode>
  onPositions: (nodes: CanvasNode[]) => void
  fitRequest: number
}

export const DiagramCanvas = memo(function DiagramCanvas({ nodes, edges, onNodesChange, onPositions, fitRequest }: DiagramCanvasProps) {
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onNodeDragStop={(_, node, dragged) => onPositions(dragged.length ? dragged : [node])}
      colorMode="dark"
      minZoom={0.12}
      maxZoom={2.5}
      deleteKeyCode={null}
      nodesConnectable={false}
      edgesReconnectable={false}
      selectionOnDrag={false}
      zoomOnDoubleClick={false}
      panOnScroll={false}
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={23} size={1.15} color="var(--canvas-dots)" variant={BackgroundVariant.Dots} />
      {nodes.length > 0 && <div className="canvas-hint"><Move size={17} aria-hidden="true" /> Drag nodes to reposition</div>}
      <CanvasControls hasNodes={nodes.length > 0} fitRequest={fitRequest} />
      {nodes.length > 0 && <MiniMap<CanvasNode> nodeColor={miniColor} nodeStrokeColor={miniColor} nodeBorderRadius={8} nodeStrokeWidth={2}
        pannable zoomable maskColor="var(--minimap-mask)" ariaLabel="Diagram minimap" />}
    </ReactFlow>
  )
})
