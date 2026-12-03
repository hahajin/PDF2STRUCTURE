# spreadsheet-ui

Compact, spreadsheet-like styles for calculation pages. Plain CSS, no Tailwind and
no framework, so the folder can be copied into another project as it is.

## Use it in another project

1. Copy this folder (`spreadsheet-ui/`) into the project.
2. Import it once, e.g. in `main.tsx`: `import "./styles/spreadsheet-ui/index.css";`
3. Use the `sx-*` classes (see the markup sketch at the top of `spreadsheet-ui.css`).

## Re-theme

All colours, fonts and the row height are `--sx-*` custom properties in
`tokens.css`. Override them on `:root` or on any wrapper element:

```css
.my-tool { --sx-row-h: 26px; --sx-accent: #0a7; }
```

Dark mode follows a `.dark` or `[data-theme="dark"]` ancestor.

## Main classes

| Class | Use |
| --- | --- |
| `sx-page`, `sx-page-header`, `sx-page-body` | Page shell |
| `sx-toolbar`, `sx-field`, `sx-select`, `sx-btn` | Control strip |
| `sx-layout`, `sx-stack`, `sx-panel`, `sx-panel-title` | Two-column layout and panels |
| `sx-table` | The grid. Cells: `sx-num` (right aligned mono), `sx-sym`, `sx-unit`, `sx-value`, `sx-rownum` |
| `td.sx-edit` + `input.sx-cell` | Editable cell (yellow, blue text); `aria-invalid="true"` marks a bad value |
| `tr.sx-group` | Group header row |
| `sx-preview`, `sx-legend` | SVG drawing area |
