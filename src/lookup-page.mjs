// Standalone offline CARC / RARC / PLB code lookup controller for /carc-rarc-code-lookup/.

import { searchCodeDirectory } from './carc-rarc.mjs';
import { renderCodeLookupPanelHtml } from './ui-render.mjs';

const mount = document.getElementById('lookupMount');
const state = { query: '', kind: 'ALL' };

function render() {
  if (!mount) return;
  const entries = searchCodeDirectory(state.query, state.kind);
  mount.innerHTML = renderCodeLookupPanelHtml(entries, state);
  const input = document.getElementById('codeSearchInput');
  if (input) {
    input.addEventListener('input', () => {
      const pos = input.selectionStart;
      state.query = input.value;
      render();
      const refreshed = document.getElementById('codeSearchInput');
      if (refreshed) {
        refreshed.focus();
        if (typeof pos === 'number') refreshed.setSelectionRange(pos, pos);
      }
    });
  }
}

if (mount) {
  const params = new URLSearchParams(window.location.search);
  const q = (params.get('code') || params.get('q') || '').trim();
  const k = (params.get('kind') || 'ALL').trim().toUpperCase();
  if (q) state.query = q;
  if (['ALL', 'CARC', 'RARC', 'PLB'].includes(k)) state.kind = k;

  mount.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-code-kind]');
    if (!btn) return;
    state.kind = btn.dataset.codeKind || 'ALL';
    render();
  });

  render();
}
