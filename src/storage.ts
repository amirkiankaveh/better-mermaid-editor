export const storage = {
  source: 'mermaid-studio.source.v1',
  positions: 'mermaid-studio.positions.v1',
  vim: 'mermaid-studio.vim.v1',
  palette: 'mermaid-studio.palette.v1',
}

export function readStorage(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

export function saveStorage(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Editing still works when storage is restricted. */ }
}
