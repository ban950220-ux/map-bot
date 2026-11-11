// Only this candidate-owned, non-secret loop marker. Never clear other storage.
export const entryPendingKey='map-public-entry-transition-v1';
export const entryResetScript="try { sessionStorage.removeItem('map-public-entry-transition-v1'); } catch {}";
export function clearPublicEntryPending(){
  try { sessionStorage.removeItem(entryPendingKey); } catch { /* Manual entry remains available. */ }
}
