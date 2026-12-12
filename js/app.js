// UI: form, live preview, PDF export, save/load/share.

const FIELDS = [
  { group: 'Project', fields: [
    ['name', 'Project name', 'text'], ['drawnBy', 'Drawn by', 'text'], ['rev', 'Revision', 'text'],
    ['material', 'Material', 'text'], ['finish', 'Finish', 'text'], ['tol', 'Tolerance (±)', 'len'],
  ] },
  { group: 'A: Top frame', fields: [
    ['L', 'Length, outside', 'len'], ['W', 'Width, outside', 'len'],
    ['topOD', 'Tube OD', 'len'], ['topWall', 'Wall (or "solid")', 'len'], ['topCLR', 'Corner CLR', 'len'],
  ] },
  { group: 'B: Floor frame', fields: [
    ['railSpacing', 'Rail spacing, c-c', 'len'], ['inset', 'Inset per side, at CL', 'len'],
    ['lowOD', 'Tube OD', 'len'], ['lowWall', 'Wall (or "solid")', 'len'], ['lowCLR', 'Corner CLR', 'len'],
  ] },
  { group: 'C: Posts', fields: [
    ['postsLong', 'Per long side', 'int'], ['postsShort', 'Per short side', 'int'],
    ['postOD', 'Tube OD', 'len'], ['postWall', 'Wall (or "solid")', 'len'],
  ] },
  { group: 'D: Floor slats (run lengthwise)', fields: [
    ['slats', 'Count', 'int'], ['slatOD', 'Tube OD', 'len'], ['slatWall', 'Wall (or "solid")', 'len'],
  ] },
  { group: 'E/F: Mount bars + legs', fields: [
    ['legsOn', 'Include mount bars and legs', 'bool'],
    ['legH', 'Mount height (crossbar to bottom of B)', 'len'],
    ['legSpanL', 'Leg spacing along length, c-c', 'len'], ['legSpanW', 'Leg spacing across width, c-c', 'len'],
    ['barOD', 'Mount bar OD', 'len'], ['barWall', 'Mount bar wall', 'len'],
    ['legOD', 'Leg OD', 'len'], ['legWall', 'Leg wall', 'len'],
  ] },
  { group: 'Fabrication', fields: [['grip', 'Bender grip allowance, each end', 'len']] },
];

let state = { ...DEFAULTS };
const STORE = 'roofrackconfig.v1';

function loadInitial() {
  try {
    if (location.hash.length > 1) {
      const o = JSON.parse(decodeURIComponent(atob(location.hash.slice(1))));
      return { ...DEFAULTS, ...o };
    }
  } catch (e) { /* bad hash */ }
  try { const s = localStorage.getItem(STORE); if (s) return { ...DEFAULTS, ...JSON.parse(s) }; } catch (e) { /* no storage */ }
  return { ...DEFAULTS };
}

function buildForm() {
  const form = document.getElementById('form');
  form.innerHTML = '';
  for (const g of FIELDS) {
    const fs = document.createElement('fieldset');
    fs.innerHTML = `<legend>${g.group}</legend>`;
    for (const [k, label, type] of g.fields) {
      const row = document.createElement('label');
      row.className = 'row' + (type === 'bool' ? ' bool' : '');
      const inp = document.createElement('input');
      inp.id = 'f_' + k;
      if (type === 'bool') { inp.type = 'checkbox'; inp.checked = !!state[k]; }
      else if (type === 'int') { inp.type = 'number'; inp.min = 0; inp.step = 1; inp.value = state[k]; }
      else { inp.type = 'text'; inp.value = state[k]; inp.spellcheck = false; if (type === 'len') inp.inputMode = 'decimal'; }
      inp.addEventListener('input', () => {
        state[k] = type === 'bool' ? inp.checked : type === 'int' ? Number(inp.value) : inp.value;
        if (type === 'len') inp.classList.toggle('bad', !isFinite(parseLen(inp.value)));
        schedule();
      });
      const span = document.createElement('span'); span.textContent = label;
      if (type === 'bool') { row.append(inp, span); } else { row.append(span, inp); }
      fs.append(row);
    }
    form.append(fs);
  }
}

let timer = null;
function schedule() { clearTimeout(timer); timer = setTimeout(update, 120); }

let current = null;
function update() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ }
  const c = compute(state);
  current = c;
  const sheets = buildSheets(c);
  document.getElementById('sheet1').innerHTML = sheetToSVG(sheets[0]);
  document.getElementById('sheet2').innerHTML = sheetToSVG(sheets[1]);
  const w = document.getElementById('warnings');
  w.innerHTML = c.warnings.length ? '<b>Check:</b><ul>' + c.warnings.map((x) => `<li>${x}</li>`).join('') + '</ul>' : '<span class="ok">No geometry conflicts found.</span>';
  document.getElementById('stats').innerHTML = [
    `<div><span>Overall</span><b>${frac(c.L)} x ${frac(c.W)} x ${frac(c.H)}</b></div>`,
    `<div><span>Est. weight</span><b>${c.totalWt.toFixed(1)} lb</b></div>`,
    ...Object.entries(c.bySize).map(([k, v]) => `<div><span>${k}</span><b>${(v / 12).toFixed(1)} ft</b></div>`),
  ].join('');
}

function slug(s) { return (s || 'drawing').replace(/[^A-Za-z0-9 _.-]/g, '').trim().replace(/\s+/g, '_') || 'drawing'; }

function exportPDF() {
  const { jsPDF } = window.jspdf;
  const c = compute(state);
  const sheets = buildSheets(c);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'in', format: [17, 11] });
  doc.setProperties({ title: `${c.name} Rev ${c.rev}`, creator: 'RoofRackConfig', author: c.drawnBy });
  sheets.forEach((sh, i) => { if (i) doc.addPage([17, 11], 'landscape'); sheetToPDF(doc, sh); });
  doc.save(`${slug(c.name)}_Rev${slug(c.rev)}.pdf`);
}

function saveJSON() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${slug(state.name)}_config.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function loadJSON(file) {
  file.text().then((t) => { state = { ...DEFAULTS, ...JSON.parse(t) }; buildForm(); update(); }).catch(() => alertMsg('Could not read that file.'));
}
function copyLink() {
  const url = location.href.split('#')[0] + '#' + btoa(encodeURIComponent(JSON.stringify(state)));
  history.replaceState(null, '', url);
  navigator.clipboard?.writeText(url).then(() => alertMsg('Link copied'), () => alertMsg('Link is in the address bar'));
}
function alertMsg(m) { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 1800); }

window.addEventListener('DOMContentLoaded', () => {
  state = loadInitial();
  buildForm();
  update();
  document.getElementById('btnPdf').onclick = exportPDF;
  document.getElementById('btnSave').onclick = saveJSON;
  document.getElementById('btnLink').onclick = copyLink;
  document.getElementById('btnReset').onclick = () => { state = { ...DEFAULTS }; history.replaceState(null, '', location.href.split('#')[0]); buildForm(); update(); };
  const fi = document.getElementById('fileIn');
  document.getElementById('btnLoad').onclick = () => fi.click();
  fi.onchange = () => fi.files[0] && loadJSON(fi.files[0]);
  document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.sheet').forEach((s) => s.classList.toggle('on', s.id === b.dataset.sheet));
  });
});
