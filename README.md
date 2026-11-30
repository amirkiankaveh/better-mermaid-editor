# mermaid.studio

A dark-mode Mermaid editor with Vim controls, autocomplete, and a live, draggable React Flow canvas. For syntax and rendering rules specific to this app, see [Syntax extensions and preview rules](docs/syntax-extensions.md).

## Run locally

Install Bun and a supported Node.js version (20.19 or later in the 20.x series, or 22.12 and newer). Run these commands from the app folder.

```bash
bun install
bun run dev
```

Open the local URL printed by Vite. Run `bun run build` to build the app and `bun run preview` to serve that build locally. Run `bun run lint` to check the code.

## Deploy with Coolify

Create a Git-based application in Coolify from this repository and select the `main` branch. Use these settings. [Coolify Dockerfile guide](https://coolify.io/docs/applications/builds/dockerfile)

| Setting | Value |
| --- | --- |
| Build Pack | Dockerfile |
| Base Directory | `/` |
| Dockerfile Location | `/Dockerfile` |
| Ports Exposes | `80` |
| Ports Mappings | Leave empty |
| Domain | `https://mermaid.example.com` |

If the app is already deployed as a Docker Compose resource, set the domain for service `app` to `https://mermaid.example.com` with internal port `80` and redeploy. [Coolify Docker Compose guide](https://coolify.io/docs/applications/builds/docker-compose)

The Dockerfile builds the frontend into `dist` and copies it into Nginx. Coolify’s proxy handles HTTPS and forwards requests to internal port `80`. The app requires no environment variables or persistent volumes. After deploying, visit your domain’s `/healthz` endpoint for a `200` response with `ok`.

With a proxied Cloudflare wildcard record, point the record at the VPS running the app. Cloudflare’s **Full (strict)** mode requires the Coolify proxy to serve a valid certificate for the app hostname. If you see error `526`, check the certificate on the Coolify proxy. [Cloudflare Full (strict) guide](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/)

## Write and edit diagrams

The first visit opens an example pull request workflow. Edit that example or replace it with your own Mermaid source. To open an existing `.mmd` file, paste its text into the editor.

- **Vim mode** starts on by default. Click the editor and press `i` to enter Insert mode. Press `Esc` to return to Normal mode. The footer shows the current mode, line, and column. In Normal mode, try `h`/`j`/`k`/`l` to move, `w` to jump to the next word, `gg` to go to the first line, and `u` to undo. Turn off the **Vim** switch for standard editing.
- **Syntax highlighting** identifies diagram keywords, directions, connectors, labels, and comments as you type.
- **Autocomplete** suggests keywords, directions, connectors, previously declared node IDs, and snippets such as a flowchart or subgraph. Start a backticked [inline icon](docs/syntax-extensions.md#inline-lucide-icons) to browse Lucide names. Suggestions appear as you type. Press `Ctrl+Space` or `Alt+Space` to open them manually. Select a suggestion with the arrow keys and accept it with `Enter` or `Tab`. If the menu is open, the first `Esc` closes it.
- **Live preview** updates after a brief pause. **Synced** means the preview reflects the current source. If there is a **Source error**, read the message above the canvas and fix the source. The canvas keeps the last successful preview while you edit, if one is available. Clearing the editor empties the canvas.

## Move around the canvas

| To do this | Use this control |
| --- | --- |
| Find a flowchart node’s ID | Focus the editor to reveal node ID badges. With Vim enabled, enter a Visual mode while the editor is focused. |
| Move a node | Drag the node. Its edges follow it. |
| Move a group | Drag its title. |
| Pan | Drag an empty part of the canvas or use the minimap. |
| Zoom | Scroll over the canvas, pinch on a touch device, or use **+** and **−**. Click the zoom percentage to return to 100%. |
| Bring the diagram into view | Click **Fit diagram**. This adjusts the view and keeps your node positions. |
| Reset node positions | Click **Auto-layout** to clear manual positions for the current diagram and fit the computed layout. |
| Add, remove, or reconnect nodes and edges | Edit the Mermaid source. |

## Save, reopen, and share

- The app keeps one editable source document in the current browser. It saves the source, Vim preference, and dragged node positions in browser storage. Manual positions continue to apply after reloads or source edits when the diagram type, node identity, and parent group stay the same.
- **Copy source** copies the current editor text. **Download .mmd** saves it as `workflow.mmd`. Use the downloaded file as a backup or paste its contents into another editor to continue.
- The `.mmd` includes the Mermaid source and any [inline icon syntax](docs/syntax-extensions.md#inline-lucide-icons). Manual positions are saved separately in the current browser.

## Supported diagrams

The live canvas supports these five diagram types. The Mermaid guides cover their standard syntax.

| Diagram | Start the source with | Mermaid guide |
| --- | --- | --- |
| Flowchart | `flowchart` or `graph` | [Flowcharts](https://mermaid.js.org/syntax/flowchart.html) |
| State | `stateDiagram-v2` or `stateDiagram` | [State diagrams](https://mermaid.js.org/syntax/stateDiagram.html) |
| Class | `classDiagram` | [Class diagrams](https://mermaid.js.org/syntax/classDiagram.html) |
| Entity relationship | `erDiagram` | [Entity relationship diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) |
| Mind map | `mindmap` | [Mind maps](https://mermaid.js.org/syntax/mindmap.html) |

Other Mermaid diagram types, such as sequence diagrams and Gantt charts, are unavailable in the live canvas. For details on how supported diagrams are displayed, see [Preview rules](docs/syntax-extensions.md#preview-rules).

## Color palettes

Use the **Palette** dropdown in the header to choose Charcoal and Sand, Violet, Midnight Teal, Graphite and Amber, Plum and Rose, or Navy and Ice. The current browser remembers your choice. The palette controls the editor and canvas defaults. Colors set explicitly in Mermaid source still take precedence.

The palette names and selection logic live in [palette.ts](src/themes/palette.ts). Charcoal and Sand and the four new palettes share color roles in [palettes.css](src/themes/palettes.css). The [Violet palette](src/themes/violet.css) retains its original colors.

## Stack and integration points

- **UI and build** use React 19, TypeScript, CSS, and Vite. The project uses Bun for dependency installation and scripts.
- **Source editor** uses CodeMirror 6 with Vim bindings. Syntax highlighting and Mermaid and Lucide autocomplete live in [editorLanguage.ts](src/editorLanguage.ts).
- **Diagram preview** parses Mermaid in [parseDiagram.ts](src/parseDiagram.ts). React Flow renders the interactive canvas in [DiagramCanvas.tsx](src/DiagramCanvas.tsx), Dagre handles automatic layout in [layout.ts](src/layout.ts), and Lucide provides the icons.
- **Storage** uses browser [localStorage](src/storage.ts) for source, node positions, Vim mode, and the palette. The app runs entirely in the browser. It has no backend, database, or application HTTP API. Vite serves the app locally during development.

For code inside the app, `parseDiagram(source)` returns nodes and edges, and `placeDiagram(diagram, positions)` computes the canvas layout. Palette selection is handled by `applyPalette` in the theme module. These are internal TypeScript functions. Remote document storage or external integrations would need an HTTP service.

## Contributing

When a change introduces or changes app-specific syntax or rendering rules, update the [reference](docs/syntax-extensions.md) in the same change. Include a copyable example, where the behavior applies, and what happens in exported source or other Mermaid renderers. Update this README when the change affects how people use the editor or canvas.
