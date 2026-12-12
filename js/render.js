// Tiny drawing-primitive layer. Sheets are built once as a list of primitives
// in sheet inches (origin top-left, y down) and rendered to SVG (preview) or
// jsPDF (export), so the preview is exactly what gets exported.

const LW = { thick: 0.022, med: 0.014, thin: 0.007, hair: 0.005 };
const DASH = { hidden: [0.07, 0.04], center: [0.3, 0.05, 0.06, 0.05], phantom: [0.3, 0.05, 0.05, 0.05, 0.05, 0.05] };
const FONT = 'Helvetica, Arial, sans-serif';

class Sheet {
  constructor(w = 17, h = 11) { this.w = w; this.h = h; this.p = []; }
  line(x1, y1, x2, y2, st = {}) { this.p.push({ t: 'line', x1, y1, x2, y2, ...sty(st) }); }
  poly(pts, st = {}, closed = false) { this.p.push({ t: 'poly', pts, closed, ...sty(st) }); }
  rect(x, y, w, h, st = {}) { this.p.push({ t: 'rect', x, y, rw: w, rh: h, ...sty(st) }); }
  rrect(x, y, w, h, r, st = {}) { this.p.push({ t: 'rrect', x, y, rw: w, rh: h, r: Math.max(0, Math.min(r, w / 2, h / 2)), ...sty(st) }); }
  circle(cx, cy, r, st = {}) { this.p.push({ t: 'circle', cx, cy, r, ...sty(st) }); }
  tri(x1, y1, x2, y2, x3, y3, color = '#000') { this.p.push({ t: 'tri', pts: [x1, y1, x2, y2, x3, y3], color }); }
  text(x, y, s, o = {}) {
    this.p.push({ t: 'text', x, y, s: String(s), size: o.size || 8, anchor: o.anchor || 'start', bold: !!o.bold, rot: o.rot || 0, color: o.color || '#000' });
  }
}
function sty(st) {
  return { w: st.w ?? LW.thin, dash: st.dash || null, color: st.color || '#000', fill: st.fill || null, cap: st.cap || 'butt' };
}

// ---------- SVG ----------
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function sheetToSVG(sh) {
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sh.w} ${sh.h}" width="100%" style="background:#fff" font-family="${FONT}">`];
  for (const p of sh.p) {
    const stroke = () => `stroke="${p.color}" stroke-width="${p.w}" fill="${p.fill || 'none'}" stroke-linecap="${p.cap}" stroke-linejoin="round"${p.dash ? ` stroke-dasharray="${DASH[p.dash].join(' ')}"` : ''}`;
    switch (p.t) {
      case 'line': out.push(`<line x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}" ${stroke()}/>`); break;
      case 'poly': out.push(`<${p.closed ? 'polygon' : 'polyline'} points="${p.pts.map((v) => f(v)).join(' ')}" ${stroke()}/>`); break;
      case 'rect': out.push(`<rect x="${f(p.x)}" y="${f(p.y)}" width="${f(p.rw)}" height="${f(p.rh)}" ${stroke()}/>`); break;
      case 'rrect': out.push(`<rect x="${f(p.x)}" y="${f(p.y)}" width="${f(p.rw)}" height="${f(p.rh)}" rx="${f(p.r)}" ${stroke()}/>`); break;
      case 'circle': out.push(`<circle cx="${f(p.cx)}" cy="${f(p.cy)}" r="${f(p.r)}" ${stroke()}/>`); break;
      case 'tri': out.push(`<polygon points="${p.pts.map((v) => f(v)).join(' ')}" fill="${p.color}"/>`); break;
      case 'text': {
        const a = { start: 'start', middle: 'middle', end: 'end' }[p.anchor];
        const tr = p.rot ? ` transform="rotate(${-p.rot} ${f(p.x)} ${f(p.y)})"` : '';
        out.push(`<text x="${f(p.x)}" y="${f(p.y)}" font-size="${f(p.size / 72)}" text-anchor="${a}" fill="${p.color}"${p.bold ? ' font-weight="bold"' : ''}${tr}>${esc(p.s)}</text>`);
        break;
      }
    }
  }
  out.push('</svg>');
  return out.join('');
}
const f = (v) => (Math.round(v * 10000) / 10000).toString();

// ---------- PDF (jsPDF) ----------
function hex(c) { const m = c.replace('#', ''); const n = m.length === 3 ? m.split('').map((x) => x + x).join('') : m; return [0, 2, 4].map((i) => parseInt(n.substr(i, 2), 16)); }
function sheetToPDF(doc, sh) {
  for (const p of sh.p) {
    if (p.t === 'text') {
      doc.setFont('helvetica', p.bold ? 'bold' : 'normal');
      doc.setFontSize(p.size);
      doc.setTextColor(...hex(p.color));
      const tw = doc.getTextWidth(p.s);
      const shift = p.anchor === 'middle' ? tw / 2 : p.anchor === 'end' ? tw : 0;
      if (!p.rot) doc.text(p.s, p.x - shift, p.y);
      else {
        const a = p.rot * Math.PI / 180;
        doc.text(p.s, p.x - shift * Math.cos(a), p.y + shift * Math.sin(a), { angle: p.rot });
      }
      continue;
    }
    if (p.t === 'tri') {
      doc.setFillColor(...hex(p.color));
      doc.triangle(...p.pts, 'F');
      continue;
    }
    doc.setDrawColor(...hex(p.color));
    doc.setLineWidth(p.w);
    doc.setLineCap(p.cap === 'round' ? 'round' : 'butt');
    doc.setLineJoin('round');
    doc.setLineDashPattern(p.dash ? DASH[p.dash] : [], 0);
    const mode = p.fill ? 'FD' : 'S';
    if (p.fill) doc.setFillColor(...hex(p.fill));
    switch (p.t) {
      case 'line': doc.line(p.x1, p.y1, p.x2, p.y2); break;
      case 'rect': doc.rect(p.x, p.y, p.rw, p.rh, mode); break;
      case 'rrect': p.r > 0.0005 ? doc.roundedRect(p.x, p.y, p.rw, p.rh, p.r, p.r, mode) : doc.rect(p.x, p.y, p.rw, p.rh, mode); break;
      case 'circle': doc.circle(p.cx, p.cy, p.r, mode); break;
      case 'poly': {
        const pts = p.pts, segs = [];
        for (let i = 2; i < pts.length; i += 2) segs.push([pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]]);
        doc.lines(segs, pts[0], pts[1], [1, 1], mode, p.closed);
        break;
      }
    }
  }
  doc.setLineDashPattern([], 0);
}
