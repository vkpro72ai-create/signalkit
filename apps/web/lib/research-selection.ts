export function getRememberedResearch(workspaceId: string): string | null {
  try { return localStorage.getItem('signalkit_research:' + workspaceId); } catch { return null; }
}

export function rememberResearch(workspaceId: string, projectId: string): void {
  try { localStorage.setItem('signalkit_research:' + workspaceId, projectId); } catch { /* optional preference */ }
}
