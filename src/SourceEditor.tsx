import { useEffect, useRef } from 'react'
import { autocompletion, acceptCompletion, closeCompletion, completionStatus, startCompletion } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import { getCM, vim } from '@replit/codemirror-vim'
import { completeMermaid, mermaidHighlight, mermaidLanguage } from './editorLanguage'

export type Cursor = { line: number; column: number }
export type VimMode = 'NORMAL' | 'INSERT' | 'VISUAL' | 'V-LINE' | 'V-BLOCK' | 'REPLACE' | 'EDIT'

const vimModeNames: Record<string, VimMode | undefined> = {
  normal: 'NORMAL',
  insert: 'INSERT',
  visual: 'VISUAL',
  'visual linewise': 'V-LINE',
  'visual blockwise': 'V-BLOCK',
  replace: 'REPLACE',
}

const vimExtension = vim()
const editorTheme = EditorView.theme({}, { dark: true })

interface SourceEditorProps {
  initialSource: string
  vimEnabled: boolean
  onChange: (source: string) => void
  onCursor: (cursor: Cursor) => void
  onMode: (mode: VimMode) => void
}

export function SourceEditor({ initialSource, vimEnabled, onChange, onCursor, onMode }: SourceEditorProps) {
  const mount = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView>(null)
  const mode = useRef(new Compartment())
  const initial = useRef(initialSource)

  useEffect(() => {
    if (!mount.current) return

    const view = new EditorView({
      parent: mount.current,
      state: EditorState.create({
        doc: initial.current,
        extensions: [
          editorTheme,
          mode.current.of([]),
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          drawSelection(),
          history(),
          mermaidLanguage,
          mermaidHighlight,
          EditorState.tabSize.of(4),
          EditorView.contentAttributes.of({ 'aria-label': 'Mermaid source', spellcheck: 'false', autocapitalize: 'off' }),
          autocompletion({ override: [completeMermaid], selectOnOpen: false, interactionDelay: 0 }),
          Prec.highest(keymap.of([
            { key: 'Ctrl-Space', run: startCompletion },
            { key: 'Alt-Space', run: startCompletion },
            { key: 'Escape', run: closeCompletion },
            { key: 'Tab', run: (view) => completionStatus(view.state) === 'active' && acceptCompletion(view) },
          ])),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChange(update.state.doc.toString())
            if (update.docChanged || update.selectionSet) {
              const head = update.state.selection.main.head
              const line = update.state.doc.lineAt(head)
              onCursor({ line: line.number, column: head - line.from + 1 })
            }
          }),
        ],
      }),
    })

    editor.current = view
    return () => {
      editor.current = null
      view.destroy()
    }
  }, [onChange, onCursor])

  useEffect(() => {
    const view = editor.current
    if (!view) return
    view.dispatch({ effects: mode.current.reconfigure(vimEnabled ? vimExtension : []) })
    onMode(vimEnabled ? 'NORMAL' : 'EDIT')

    const cm = getCM(view)
    if (!vimEnabled || !cm) return
    const onModeChange = (event: { mode: string; subMode?: string }) => {
      const key = event.subMode ? `${event.mode} ${event.subMode}` : event.mode
      onMode(vimModeNames[key] ?? vimModeNames[event.mode] ?? 'NORMAL')
    }
    cm.on('vim-mode-change', onModeChange)
    return () => cm.off('vim-mode-change', onModeChange)
  }, [vimEnabled, onMode])

  return <div className="source-editor" ref={mount} />
}
