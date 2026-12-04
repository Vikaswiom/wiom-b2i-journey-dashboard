// Minimal stand-in for the claude.ai Data-artifact runtime so grow298/page runs on GitHub Pages.
// Provides window.dash (data, calc, draw, onData, colors) over one static JSON file per dataset.
(function () {
  const DATASETS = window.__DASH_FILES__;       // {datasetId: "data/file.json"}
  const raw = {}, calcs = {}, memo = {}, draws = [], onDatas = [];
  let loaded = false;
  const rowsOf = (j) => (Array.isArray(j) ? j : j && Array.isArray(j.rows) ? j.rows : []);
  function data(id) {
    if (calcs[id]) {
      if (!loaded) return { status: 'loading', data: null };
      if (!(id in memo)) {
        const c = calcs[id];
        const ins = c.inputs.map((i) => { const d = data(i); return d.data == null ? [] : d.data; });
        try { memo[id] = c.fn(...ins); } catch (e) { console.error('calc', id, e); memo[id] = []; }
      }
      return { status: 'ok', data: memo[id] };
    }
    if (!loaded) return { status: 'loading', data: [] };
    if (!(id in raw)) return { status: 'error', data: [] };
    return { status: 'ok', data: raw[id] };
  }
  const visible = (el) => { for (let n = el; n; n = n.parentElement) if (n.hidden) return false; return true; };
  let pending = false;
  function redraw() {
    if (pending) return; pending = true;
    setTimeout(() => {
      pending = false;
      for (const f of onDatas) { try { f(); } catch (e) { console.error('onData', e); } }
      for (const d of draws) {
        document.querySelectorAll('[data-draw="' + d.name + '"]').forEach((el) => {
          if (!visible(el)) return;
          try { d.fn(el); } catch (e) { console.error('draw', d.name, e); }
        });
      }
    }, 0);
  }
  window.dash = {
    data, calc: (id, o) => { calcs[id] = o; },
    draw: (name, fn) => { if (fn) draws.push({ name, fn }); else redraw(); },
    onData: (fn) => { onDatas.push(fn); }, loader: () => {}, refresh: () => {}, params: () => ({}), setParams: () => {}, resetParams: () => {}, setLink: () => {},
    colors: ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)']
  };
  window.claude = { use: () => Promise.reject(new Error('Read-only copy')) };
  let rt = null; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(redraw, 150); });
  Promise.all(Object.entries(DATASETS).map(([id, url]) => fetch(url, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => { raw[id] = rowsOf(j); }).catch((e) => { console.error(url, e); })))
    .then(() => {
      loaded = true;
      fetch('data/asof.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => {
        const d = new Date(j.generated_at);
        const s = d.toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) + ' IST';
        document.querySelectorAll('[data-asof]').forEach((n) => { n.textContent = s; });
      }).catch(() => {});
      redraw();
    });
  document.addEventListener('DOMContentLoaded', redraw);
})();
