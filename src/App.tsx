import { useCallback, useEffect, useRef, useState } from 'react'
import { applyNodeChanges } from '@xyflow/react'
import type { OnNodesChange } from '@xyflow/react'
import { Check, CircleAlert, Copy, Download, FileText, GitFork, Network } from 'lucide-react'
import { DiagramCanvas } from './DiagramCanvas'
import { diagramTypes, nodeKey, STARTER_SOURCE } from './diagram'
import type { Diagram, PositionOverrides } from './diagram'
import { placeDiagram } from './layout'
import type { CanvasEdge, CanvasNode } from './layout'
import { SourceEditor } from './SourceEditor'
import type { Cursor, VimMode } from './SourceEditor'
import { applyPalette, isPalette, palettes } from './themes/palette'
import type { Palette } from './themes/palette'
import { readStorage, saveStorage, storage } from './storage'
import './App.css'

function readPositions(): PositionOverrides {
  const positions = readStorage(storage.positions)
  if (!positions) return {}
  try {
    const parsed = JSON.parse(positions) as PositionOverrides | null
    return Object.fromEntries(Object.entries(parsed ?? {}).filter(([, item]) =>
      Number.isFinite(item?.point?.x) && Number.isFinite(item?.point?.y)
      && (item.parent === undefined || typeof item.parent === 'string')))
  } catch {
    return {}
  }
}

type PreviewState =
  | { kind: 'pending' }
  | { kind: 'ready' }
  | { kind: 'empty' }
  | { kind: 'error'; message: string }

type ParseJob = { source: string; result: PreviewState }
const initialJob: ParseJob = { source: '', result: { kind: 'pending' } }

async function compile(source: string) {
  const { parseDiagram } = await import('./parseDiagram')
  return parseDiagram(source)
}

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return typeof error === 'string' ? error : 'Check the Mermaid syntax and try again.'
}

function App({ initialPalette }: { initialPalette: Palette }) {
  const [palette, setPalette] = useState(initialPalette)
  const [initialSource] = useState(() => readStorage(storage.source) ?? STARTER_SOURCE)
  const [source, setSource] = useState(initialSource)
  const [vimEnabled, setVimEnabled] = useState(() => readStorage(storage.vim) !== 'false')
  const [cursor, setCursor] = useState<Cursor>({ line: 1, column: 1 })
  const [mode, setMode] = useState<VimMode>(vimEnabled ? 'NORMAL' : 'EDIT')
  const [job, setJob] = useState(initialJob)
  const [diagram, setDiagram] = useState<Diagram | null>(null)
  const [nodes, setNodes] = useState<CanvasNode[]>([])
  const [edges, setEdges] = useState<CanvasEdge[]>([])
  const [fitRequest, setFitRequest] = useState(0)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copyTimeout = useRef<number>(0)
  const activeDiagram = useRef<Diagram | null>(null)
  const overrides = useRef<PositionOverrides | null>(null)
  if (overrides.current === null) overrides.current = readPositions()

  const preview: PreviewState = job.source === source ? job.result : { kind: 'pending' }

  const updateSource = useCallback((value: string) => {
    setSource(value)
    saveStorage(storage.source, value)
  }, [])

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(async () => {
      if (!source.trim()) {
        activeDiagram.current = null
        setDiagram(null)
        setNodes([])
        setEdges([])
        setJob({ source, result: { kind: 'empty' } })
        return
      }

      try {
        const next = await compile(source)
        if (cancelled) return
        const placed = placeDiagram(next, overrides.current ?? {})
        const previous = activeDiagram.current
        const needsFit = !previous || previous.type !== next.type || previous.direction !== next.direction || !previous.nodes.length
        activeDiagram.current = next
        setDiagram(next)
        setNodes(placed.nodes)
        setEdges(placed.edges)
        if (needsFit) setFitRequest((count) => count + 1)
        setJob({ source, result: { kind: 'ready' } })
      } catch (error) {
        if (!cancelled) setJob({ source, result: { kind: 'error', message: errorMessage(error) } })
      }
    }, activeDiagram.current ? 220 : 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [source])

  useEffect(() => () => window.clearTimeout(copyTimeout.current), [])

  const changeNodes = useCallback<OnNodesChange<CanvasNode>>((changes) => {
    setNodes((previous) => applyNodeChanges(changes, previous))
  }, [])

  const savePositions = useCallback((dragged: CanvasNode[]) => {
    const current = activeDiagram.current
    if (!current || !overrides.current) return
    for (const node of dragged) {
      overrides.current[nodeKey(current.type, node.id)] = { point: node.position, parent: node.parentId }
    }
    saveStorage(storage.positions, JSON.stringify(overrides.current))
  }, [])

  function resetLayout() {
    if (!diagram || !overrides.current) return
    for (const node of diagram.nodes) delete overrides.current[nodeKey(diagram.type, node.id)]
    saveStorage(storage.positions, JSON.stringify(overrides.current))
    setNodes(placeDiagram(diagram, overrides.current).nodes)
    setFitRequest((count) => count + 1)
  }

  function changePalette(value: string) {
    if (!isPalette(value)) return
    applyPalette(value)
    setPalette(value)
    saveStorage(storage.palette, value)
  }

  function toggleVim() {
    const enabled = !vimEnabled
    saveStorage(storage.vim, String(enabled))
    setVimEnabled(enabled)
  }

  async function copySource() {
    window.clearTimeout(copyTimeout.current)
    try {
      await navigator.clipboard.writeText(source)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
    copyTimeout.current = window.setTimeout(() => setCopyStatus('idle'), 2000)
  }

  function downloadSource() {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'workflow.mmd'
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const visualMode = mode === 'VISUAL' || mode === 'V-LINE' || mode === 'V-BLOCK'
  const nodeIdsEnabled = !vimEnabled || visualMode
  const syncLabel = { pending: 'Rendering', ready: 'Synced', error: 'Source error', empty: 'Empty' }[preview.kind]

  return (
    <div className="studio">
      <header className="studio-header">
        <h1 className="wordmark"><span className="brand-mark"><GitFork size={26} strokeWidth={2} aria-hidden="true" /></span>mermaid<span className="wordmark-dot">.</span>studio</h1>
        <label className="palette-picker">
          <span>Palette</span>
          <select value={palette} onChange={(event) => changePalette(event.currentTarget.value)}>
            {Object.entries(palettes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="header-actions">
          <button className="button" type="button" title="Copy source" onClick={() => void copySource()}>
            {copyStatus === 'copied' ? <Check size={17} /> : copyStatus === 'failed' ? <CircleAlert size={17} /> : <Copy size={17} />}
            <span aria-live="polite">{copyStatus === 'copied' ? 'Copied' : copyStatus === 'failed' ? 'Copy failed' : 'Copy source'}</span>
          </button>
          <button className="button button-primary" type="button" title="Download .mmd" onClick={downloadSource}><Download size={18} /> <span>Download .mmd</span></button>
        </div>
      </header>

      <main className="workspace" data-node-ids-enabled={nodeIdsEnabled}>
        <section className="source-pane" aria-label="Source editor">
          <div className="pane-bar source-bar">
            <div className="file-tab"><FileText size={23} aria-hidden="true" /><span>workflow.mmd</span></div>
            <button type="button" className="vim-toggle" role="switch" aria-label="Vim mode" aria-checked={vimEnabled} onClick={toggleVim}>
              Vim <span className="switch-track" aria-hidden="true"><span /></span>
            </button>
          </div>
          <SourceEditor initialSource={initialSource} vimEnabled={vimEnabled} onChange={updateSource} onCursor={setCursor} onMode={setMode} />
          <div className="keyboard-hints" aria-label="Editor shortcuts">
            {vimEnabled && <><span><kbd>i</kbd> Insert</span><span><kbd>esc</kbd> Normal</span></>}
            <span><kbd>ctrl + space</kbd> Complete</span>
          </div>
        </section>

        <section className="preview-pane" aria-label="Diagram preview">
          <div className="pane-bar preview-bar">
            <h2>Live preview</h2>
            <div className="preview-actions">
              <button className="button layout-button" type="button" onClick={resetLayout} disabled={!nodes.length} title="Reset node positions to the automatic layout"><Network size={17} /><span>Auto-layout</span></button>
              <span className={`sync-status sync-${preview.kind}`} role="status"><span aria-hidden="true" />{syncLabel}</span>
            </div>
          </div>
          <div className="canvas-area">
            <DiagramCanvas nodes={nodes} edges={edges} onNodesChange={changeNodes} onPositions={savePositions} fitRequest={fitRequest} />
            {preview.kind === 'error' && <div className="canvas-message error-message" role="alert">
              <CircleAlert size={19} aria-hidden="true" />
              <div><strong>{preview.message.startsWith('This diagram type') ? 'Unsupported diagram' : 'Unable to render diagram'}</strong><pre>{preview.message}</pre></div>
            </div>}
            {preview.kind !== 'error' && !nodes.length && <div className="canvas-empty">
              <Network size={30} strokeWidth={1.4} aria-hidden="true" />
              <p>{preview.kind === 'pending' ? 'Rendering diagram…' : 'Your diagram will appear here'}</p>
              {preview.kind !== 'pending' && <span>Write a Mermaid diagram in the source editor.</span>}
            </div>}
          </div>
        </section>
      </main>

      <footer className="status-bar">
        <div className="editor-status">
          <span className={`mode-badge mode-${mode.toLowerCase()}`}>{mode}</span>
          <span>Ln {cursor.line}, Col {cursor.column}</span>
        </div>
        <div className="diagram-status">
          <span>{nodes.length} {nodes.length === 1 ? 'node' : 'nodes'} <span className="count-divider">·</span> {edges.length} {edges.length === 1 ? 'edge' : 'edges'}</span>
          <span className="diagram-type">{diagram ? diagramTypes[diagram.type] : 'Mermaid'}</span>
        </div>
      </footer>
    </div>
  )
}

export default App
