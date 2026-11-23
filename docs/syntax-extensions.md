# Syntax extensions and preview rules

This reference covers source conventions and rendering behavior specific to mermaid.studio. For the editor controls and stock Mermaid syntax guides, see the [user guide](../README.md).

## Inline Lucide icons

Put a Lucide icon name between backticks inside a visible label. The preview draws the icon at that position in the label.

Copy this example into the source editor.

```text
flowchart LR
    subgraph workspace["`folder` Review workspace"]
        A["`GitPullRequest` Open PR"]
        B["Review `eye` `MessageCircle`"]
        C["`BadgeCheck`"]
        A -->|`Check` Ready| B
        B --> C
    end
```

- Use a React component name like `GitPullRequest` or a kebab-case name like `git-pull-request`. Names are matched without regard to case. React aliases such as `LucideHouse` and `HouseIcon` also work when they resolve to an installed icon. Browse the [Lucide icon catalog](https://lucide.dev/icons/) for names.
- Type an opening backtick and part of the icon name to see matching suggestions. You can also press `Ctrl+Space` or `Alt+Space` inside the backticks. Use the arrow keys to choose an icon, then press `Enter` or `Tab`. The editor inserts the kebab-case name and closes the token if needed.
- Use either one backtick on each side or two on each side. Keep the name immediately inside the backticks, without spaces. A label can contain several icons, mix icons and text in any order, or contain just an icon.
- Icons work in labels shown by the canvas, including node labels, edge labels, subgraph titles, and displayed node details such as ER attribute comments. Use the regular Mermaid label syntax for the diagram type. In flowcharts, double quotes around node and subgraph labels are useful when the label contains special characters.
- Names outside the installed icon set remain text under the diagram's normal label rules. To display a known icon name as ordinary text, write the name without backticks. For example, `A["Settings"]` displays the word “Settings.”

### Portability

**Copy source** and **Download .mmd** keep the tokens as written. Reopening that source in mermaid.studio restores the inline icons. In another Mermaid renderer, the tokens follow that renderer's text or Markdown rules. For plain-text labels that travel between renderers, replace the tokens with ordinary label text before sharing.

Mermaid has its own [flowchart Markdown strings](https://mermaid.js.org/syntax/flowchart.html#markdown-strings) and [registered icon packs](https://mermaid.js.org/config/icons.html). The inline Lucide shortcut described here is specific to mermaid.studio.

## Preview rules

The canvas draws the parsed graph using its own shapes, layout, and theme. These rules affect how the source appears in this app.

| Source or action | What the canvas does |
| --- | --- |
| An edge label of `No`, ignoring case | Uses the active palette's warning color. Choose the palette in the app header to change this color. An explicit edge stroke color takes precedence for the line. |
| Color declarations supplied through Mermaid styling | Applies supported node `fill`, `stroke`, and text `color` values and edge `stroke` values. Use literal CSS colors such as `#948979`. |
| Labels with `<br>` or inline HTML formatting | Shows line breaks and text. Rich HTML styling and native Mermaid click callbacks are outside the canvas's feature set. |
| A node shape without a matching canvas component | Uses a rectangular node. |
| A node moved with the mouse | Stores its position in the browser for the matching node and parent group. Source export contains the text document. |

This flowchart shows the default branch color and an explicit node color.

```text
flowchart LR
    A{Approved?} -->|Yes| B[Publish]
    A -->|No| C[Revise]
    style C fill:#393E46,stroke:#948979,color:#DFD0B8
```

Add `linkStyle 1 stroke:#DFD0B8` to change the color of the second edge.

### Flowchart node IDs

The canvas can show a small badge beside each flowchart node with its Mermaid ID. With Vim enabled, focus the editor and enter Visual (`v`), Visual Line (`V`), or Visual Block (`Ctrl+V`) mode. With Vim off, focusing the editor is enough. The badges hide when focus leaves the editor.

```text
flowchart LR
    a1[`Plane` Migration]
    a1 --> a2[Arrive]
```

When the badges are visible, the “Migration” node has an `a1` badge beside it. Hover over a shortened badge to see the full ID.

## Implementation references

[Icon token recognition and parser protection](../src/diagramIcons.ts), [Mermaid-to-canvas parsing](../src/parseDiagram.ts), [label rendering](../src/DiagramLabel.tsx), and [canvas controls and edge styling](../src/DiagramCanvas.tsx).
