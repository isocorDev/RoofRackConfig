// Builds the two fabrication sheets (ANSI B, 17 x 11 landscape) from compute().

const SCALES = [[1, 2], [1, 4], [1, 5], [1, 6], [1, 8], [1, 10], [1, 12], [1, 16], [1, 20], [1, 24], [1, 32], [1, 48]];
const BORDER = 0.375;
const STRIP_X = 14.2; // title strip left edge

// ---------- annotation helpers ----------
function arrow(sh, x, y, dx, dy, al = 0.09, aw = 0.028) {
  const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
  const bx = x - dx * al, by = y - dy * al;
  sh.tri(x, y, bx - dy * aw, by + dx * aw, bx + dy * aw, by - dx * aw);
}
function txtW(s, size) { return s.length * size / 72 * 0.52; }

function dimH(sh, p1, p2, yd, label, o = {}) {
  const gap = 0.04, over = 0.06, size = o.size || 7.5;
  for (const p of [p1, p2]) {
    const sg = Math.sign(yd - p[1]) || 1;
    sh.line(p[0], p[1] + sg * gap, p[0], yd + sg * over, { w: LW.hair });
  }
  const xa = Math.min(p1[0], p2[0]), xb = Math.max(p1[0], p2[0]);
  const span = xb - xa;
  if (span >= 0.3) {
    sh.line(xa, yd, xb, yd, { w: LW.hair });
    arrow(sh, xa, yd, -1, 0); arrow(sh, xb, yd, 1, 0);
  } else {
    sh.line(xa - 0.18, yd, xb + 0.18, yd, { w: LW.hair });
    arrow(sh, xa, yd, 1, 0); arrow(sh, xb, yd, -1, 0);
  }
  const xm = (xa + xb) / 2;
  const tw = txtW(label, size);
  if (span < tw + 0.05 && o.stagger) sh.text(xm, yd - 0.05 - (o.stagger % 2 ? 0.13 : 0), label, { size, anchor: 'middle' });
  else sh.text(xm, yd - 0.05, label, { size, anchor: 'middle' });
}
function dimV(sh, p1, p2, xd, label, o = {}) {
  const gap = 0.04, over = 0.06, size = o.size || 7.5;
  for (const p of [p1, p2]) {
    const sg = Math.sign(xd - p[0]) || 1;
    sh.line(p[0] + sg * gap, p[1], xd + sg * over, p[1], { w: LW.hair });
  }
  const ya = Math.min(p1[1], p2[1]), yb = Math.max(p1[1], p2[1]);
  if (yb - ya >= 0.3) {
    sh.line(xd, ya, xd, yb, { w: LW.hair });
    arrow(sh, xd, ya, 0, -1); arrow(sh, xd, yb, 0, 1);
  } else {
    sh.line(xd, ya - 0.18, xd, yb + 0.18, { w: LW.hair });
    arrow(sh, xd, ya, 0, 1); arrow(sh, xd, yb, 0, -1);
  }
  const side = o.textRight ? 0.12 : -0.05;
  sh.text(xd + side, (ya + yb) / 2, label, { size, anchor: 'middle', rot: 90 });
}
function leader(sh, tip, to, lines, o = {}) {
  const size = o.size || 7;
  sh.line(tip[0], tip[1], to[0], to[1], { w: LW.hair });
  arrow(sh, tip[0], tip[1], tip[0] - to[0], tip[1] - to[1], 0.08, 0.024);
  const dir = o.left ? -1 : 1;
  sh.line(to[0], to[1], to[0] + dir * 0.12, to[1], { w: LW.hair });
  lines.forEach((s, i) => sh.text(to[0] + dir * 0.16, to[1] + 0.035 + (i - (lines.length - 1)) * size / 72 * 1.25, s, { size, anchor: o.left ? 'end' : 'start' }));
}
function balloon(sh, tip, at, letter) {
  const r = 0.11;
  const dx = tip[0] - at[0], dy = tip[1] - at[1], n = Math.hypot(dx, dy) || 1;
  sh.line(at[0] + dx / n * r, at[1] + dy / n * r, tip[0], tip[1], { w: LW.hair });
  sh.circle(tip[0], tip[1], 0.015, { w: LW.hair, fill: '#000' });
  sh.circle(at[0], at[1], r, { w: LW.thin, fill: '#fff' });
  sh.text(at[0], at[1] + 0.038, letter, { size: 8, anchor: 'middle', bold: true });
}
// push values apart so balloons don't overlap
function spread(ys, gap) {
  const idx = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  for (let k = 1; k < idx.length; k++) if (idx[k][0] - idx[k - 1][0] < gap) idx[k][0] = idx[k - 1][0] + gap;
  const out = []; idx.forEach(([y, i]) => (out[i] = y)); return out;
}
function wrap(s, maxW, size) {
  const max = Math.max(8, Math.floor(maxW / (size / 72 * 0.5)));
  const words = s.split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur); return lines;
}
// split [a,b] into visible/hidden runs given covering intervals
function runs(a, b, covers) {
  const cs = covers.map(([l, h]) => [Math.max(a, l), Math.min(b, h)]).filter(([l, h]) => h > l).sort((p, q) => p[0] - q[0]);
  const vis = [], hid = []; let cur = a;
  for (const [l, h] of cs) {
    if (l > cur) vis.push([cur, l]);
    if (h > cur) { hid.push([Math.max(l, cur), h]); cur = h; }
  }
  if (cur < b) vis.push([cur, b]);
  return { vis, hid };
}

function pickScale(c) {
  const H = c.H, L = c.L, W = c.W;
  for (const [n, d] of SCALES) {
    const s = n / d;
    const vert = (W + H) * s + 3.6 <= 10.0;
    const horiz = (L + W) * s + 4.9 <= STRIP_X - BORDER - 0.3;
    if (vert && horiz) return { s, label: `${n}:${d}` };
  }
  const [n, d] = SCALES[SCALES.length - 1]; return { s: n / d, label: `${n}:${d}` };
}

function border(sh) {
  sh.rect(BORDER, BORDER, sh.w - 2 * BORDER, sh.h - 2 * BORDER, { w: LW.thick });
  sh.line(STRIP_X, BORDER, STRIP_X, sh.h - BORDER, { w: LW.med });
}

function titleStrip(sh, c, sheetNo, title, notes, scaleLabel) {
  const x0 = STRIP_X, x1 = sh.w - BORDER, w = x1 - x0, pad = 0.1;
  let y = BORDER + 0.28;
  sh.text(x0 + pad, y, (c.drawnBy || '').toUpperCase(), { size: 8, bold: true });
  y += 0.35; sh.line(x0, y - 0.2, x1, y - 0.2, { w: LW.thin });
  sh.text(x0 + pad, y, 'PROJECT', { size: 5.5, color: '#555' });
  for (const ln of wrap(c.name.toUpperCase(), w - 2 * pad, 11)) { y += 0.2; sh.text(x0 + pad, y, ln, { size: 11, bold: true }); }
  y += 0.27; sh.text(x0 + pad, y, 'DRAWING', { size: 5.5, color: '#555' });
  for (const ln of wrap(title, w - 2 * pad, 8.5)) { y += 0.16; sh.text(x0 + pad, y, ln, { size: 8.5, bold: true }); }
  y += 0.14; sh.line(x0, y, x1, y, { w: LW.thin });
  y += 0.2; sh.text(x0 + pad, y, 'NOTES', { size: 7, bold: true });
  y += 0.04;
  notes.forEach((n, i) => {
    const ls = wrap(n, w - 2 * pad - 0.15, 6.3);
    ls.forEach((ln, j) => { y += 0.12; if (!j) sh.text(x0 + pad, y, `${i + 1}.`, { size: 6.3 }); sh.text(x0 + pad + 0.15, y, ln, { size: 6.3 }); });
    y += 0.03;
  });
  // field grid at bottom
  const fields = [
    ['DATE', localDate()], ['REV', c.rev],
    ['SCALE', scaleLabel], ['UNITS', 'INCHES'],
    ['TOLERANCE', `±${frac(parseLen(c.tol) || 0.0625)} U.N.O.`], ['EST. WEIGHT', `${c.totalWt.toFixed(1)} LB`],
    ['FINISH', c.finish], ['SHEET', `${sheetNo} OF 2`],
  ];
  const rowH = 0.36, rows = Math.ceil(fields.length / 2);
  let gy = sh.h - BORDER - rows * rowH;
  sh.line(x0, gy, x1, gy, { w: LW.med });
  fields.forEach(([k, v], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = x0 + col * w / 2, cy = gy + row * rowH;
    if (col) sh.line(cx, cy, cx, cy + rowH, { w: LW.thin });
    if (row) sh.line(x0, cy, x1, cy, { w: LW.thin });
    sh.text(cx + 0.06, cy + 0.11, k, { size: 5.3, color: '#555' });
    const vs = wrap(String(v), w / 2 - 0.12, 7);
    vs.slice(0, 2).forEach((ln, j) => sh.text(cx + 0.06, cy + 0.24 + j * 0.1, ln, { size: vs.length > 1 ? 6 : 7.5, bold: true }));
  });
  return y;
}

// ---------- sheet 1: views ----------
function buildSheet1(c) {
  const sh = new Sheet();
  border(sh);
  const { s, label: scaleLabel } = pickScale(c);
  const { L, W, Lc, Wc, Llc, Wlc, Llo, Wlo, Dt, Dl, Dp, Ds, Db, Dg, rT, rL, zt, z0, zc, H } = c;

  // vertical layout of left column (plan above front elevation)
  const need = 0.65 + W * s + 0.95 + 0.6 + H * s + 0.75;
  const top = BORDER + 0.15 + Math.max(0, (10.25 - BORDER - 0.15 - need) / 2.5);
  const cx = BORDER + 0.95 + L * s / 2;
  const cy = top + 0.65 + W * s / 2;
  const fy = cy + W * s / 2 + 0.95 + 0.6 + H * s; // floor line of elevations
  const X = (x) => cx + x * s, Y = (y) => cy + y * s, Z = (z) => fy - z * s;

  // ===== PLAN =====
  const topIn = [(Lc - Dt) / 2, (Wc - Dt) / 2];
  sh.rrect(X(-L / 2), Y(-W / 2), L * s, W * s, (rT + Dt / 2) * s, { w: LW.thick });
  sh.rrect(X(-topIn[0]), Y(-topIn[1]), 2 * topIn[0] * s, 2 * topIn[1] * s, Math.max(0, rT - Dt / 2) * s, { w: LW.thick });
  const flHidden = (o) => (o[0] > topIn[0] - 1e-6 && o[1] > topIn[1] - 1e-6);
  const flOut = [Llo / 2, Wlo / 2], flIn = [(Llc - Dl) / 2, (Wlc - Dl) / 2];
  sh.rrect(X(-flOut[0]), Y(-flOut[1]), 2 * flOut[0] * s, 2 * flOut[1] * s, (rL + Dl / 2) * s, { w: flHidden(flOut) ? LW.thin : LW.med, dash: flHidden(flOut) ? 'hidden' : null });
  sh.rrect(X(-flIn[0]), Y(-flIn[1]), 2 * flIn[0] * s, 2 * flIn[1] * s, Math.max(0, rL - Dl / 2) * s, { w: flHidden(flIn) ? LW.thin : LW.med, dash: flHidden(flIn) ? 'hidden' : null });
  // slats
  for (const y of c.slatY) for (const e of [-Ds / 2, Ds / 2]) {
    const xe = flIn[0], xv = Math.min(xe, topIn[0]);
    sh.line(X(-xv), Y(y + e), X(xv), Y(y + e), { w: LW.med });
    if (xe > xv) { sh.line(X(-xe), Y(y + e), X(-xv), Y(y + e), { dash: 'hidden' }); sh.line(X(xv), Y(y + e), X(xe), Y(y + e), { dash: 'hidden' }); }
  }
  // posts (under top rail)
  for (const x of c.postsLongX) for (const sg of [-1, 1]) sh.circle(X(x), Y(sg * Wc / 2), Dp / 2 * s, { dash: 'hidden' });
  for (const y of c.postsShortY) for (const sg of [-1, 1]) sh.circle(X(sg * Lc / 2), Y(y), Dp / 2 * s, { dash: 'hidden' });
  // carrier bars + legs
  if (c.legsOn) {
    const covers = c.slatY.map((y) => [y - Ds / 2, y + Ds / 2]);
    const edge = Math.min(flIn[1], topIn[1]);
    covers.push([-Wlo, -edge], [edge, Wlo]);
    for (const sx of [-1, 1]) {
      const xb = sx * c.legSpanL / 2;
      for (const e of [-Db / 2, Db / 2]) {
        const { vis, hid } = runs(-Wlo / 2, Wlo / 2, covers);
        vis.forEach(([a, b]) => sh.line(X(xb + e), Y(a), X(xb + e), Y(b), { w: LW.med }));
        hid.forEach(([a, b]) => sh.line(X(xb + e), Y(a), X(xb + e), Y(b), { dash: 'hidden' }));
      }
      for (const sy of [-1, 1]) sh.circle(X(xb), Y(sy * c.legSpanW / 2), Dg / 2 * s, { dash: 'hidden' });
    }
  }
  // centerlines
  sh.line(X(-L / 2) - 0.2, Y(0), X(L / 2) + 0.2, Y(0), { dash: 'center', w: LW.hair });
  sh.line(X(0), Y(-W / 2) - 0.2, X(0), Y(W / 2) + 0.2, { dash: 'center', w: LW.hair });
  // dims
  dimH(sh, [X(-L / 2), Y(-W / 2)], [X(L / 2), Y(-W / 2)], Y(-W / 2) - 0.42, frac(L));
  dimV(sh, [X(-L / 2), Y(-W / 2)], [X(-L / 2), Y(W / 2)], X(-L / 2) - 0.42, frac(W));
  if (c.ns) {
    const ys = [-Wlc / 2, ...c.slatY, Wlc / 2];
    const xd = X(L / 2) + 0.32;
    if (c.sp * s >= 0.3) {
      for (let i = 0; i < ys.length - 1; i++) dimV(sh, [X(flIn[0]), Y(ys[i])], [X(flIn[0]), Y(ys[i + 1])], xd, frac(c.sp), { size: 6.5, textRight: true });
    } else dimV(sh, [X(flIn[0]), Y(ys[0])], [X(flIn[0]), Y(ys.at(-1))], xd, `${c.ns + 1}X ${frac(c.sp)} EQ`, { size: 6.5, textRight: true });
    sh.text(xd + 0.12, Y(W / 2) + 0.22, 'SLAT SPACING', { size: 5.5, anchor: 'middle', color: '#444' });
    sh.text(xd + 0.12, Y(W / 2) + 0.31, 'FROM B CL', { size: 5.5, anchor: 'middle', color: '#444' });
  }
  // corner radius callout
  {
    const R = (rT + Dt / 2) * s, ax = X(Lc / 2 - rT), ay = Y(-Wc / 2 + rT);
    const tip = [ax + R * Math.SQRT1_2, ay - R * Math.SQRT1_2];
    leader(sh, tip, [X(L / 2) + 0.15, Y(-W / 2) - 0.28], [`A: R${frac(rT, 16, '')} CLR`, `B: R${frac(rL, 16, '')} CLR`], { size: 6.5 });
  }
  // balloons
  const by = Y(W / 2) + 0.42;
  balloon(sh, [X(-L / 2 + Lc * 0.18), Y(W / 2 - Dt / 2)], [X(-L / 2 + Lc * 0.18) - 0.25, by], 'A');
  if (c.ns) balloon(sh, [X(-Lc * 0.05), Y(c.slatY.at(-1))], [X(-Lc * 0.05) - 0.25, by], 'D');
  if (c.legsOn && c.ns > 1) {
    const yb = (c.slatY.at(-1) + c.slatY.at(-2)) / 2;
    balloon(sh, [X(c.legSpanL / 2 + Db / 2) - 0.01, Y(yb)], [X(c.legSpanL / 2) + 0.3, by], 'E');
  }
  sh.text(cx, by + 0.36, 'PLAN VIEW', { size: 10, bold: true, anchor: 'middle' });
  sh.text(cx, by + 0.5, `SCALE ${scaleLabel}`, { size: 7, anchor: 'middle' });

  // ===== FRONT ELEVATION =====
  sh.line(X(-L / 2) - 0.3, Z(0), X(L / 2) + 0.3, Z(0), { w: LW.med });
  for (let x = X(-L / 2) - 0.3; x < X(L / 2) + 0.3; x += 0.12) sh.line(x, Z(0), x - 0.06, Z(0) + 0.06, { w: LW.hair });
    sh.rect(X(-L / 2), Z(zt + Dt / 2), L * s, Dt * s, { w: LW.thick });
  sh.rect(X(-Llo / 2), Z(z0 + Dl / 2), Llo * s, Dl * s, { w: LW.thick });
  const postBand = (xt, xb, P) => {
    for (const e of [-Dp / 2, Dp / 2]) sh.line(P(xt + e), Z(zt - Dt / 2), P(xb + e), Z(z0 + Dl / 2), { w: LW.med });
  };
  for (const x of c.postsLongX) postBand(x, x, X);
  for (const sg of [-1, 1]) postBand(sg * Lc / 2, sg * Llc / 2, X);
  if (c.legsOn) for (const sx of [-1, 1]) {
    const xb = sx * c.legSpanL / 2;
    sh.circle(X(xb), Z(zc), Db / 2 * s, { w: LW.med });
    const k = Dg <= Db ? Math.sqrt((Db / 2) ** 2 - (Dg / 2) ** 2) : Db / 2 * 0;
    for (const e of [-Dg / 2, Dg / 2]) sh.line(X(xb + e), Z(0), X(xb + e), Z(zc - k), { w: LW.med });
    sh.line(X(xb), Z(-0.4), X(xb), Z(zc) - 0.1, { dash: 'center', w: LW.hair });
  }
  sh.line(X(0), Z(H) - 0.15, X(0), Z(0) + 0.1, { dash: 'center', w: LW.hair });
  // dims front
  {
    const xs = [-Lc / 2, ...c.postsLongX, Lc / 2];
    const yd = Z(H) - 0.3;
    if (c.nL && c.pL * s >= 0.3) for (let i = 0; i < xs.length - 1; i++) dimH(sh, [X(xs[i]), Z(H)], [X(xs[i + 1]), Z(H)], yd, frac(c.pL), { size: 6.5 });
    else if (c.nL) dimH(sh, [X(xs[0]), Z(H)], [X(xs.at(-1)), Z(H)], yd, `${c.nL + 1}X ${frac(c.pL)} EQ (POST CL)`, { size: 6.5 });
    sh.text(X(-L / 2) - 0.05, yd - 0.05, 'POST CL', { size: 5.5, anchor: 'end', color: '#444' });
    dimV(sh, [X(-L / 2), Z(0)], [X(-L / 2), Z(H)], X(-L / 2) - 0.42, frac(H));
    const xd = X(L / 2) + 0.3;
    dimV(sh, [X(L / 2), Z(zt)], [X(Llo / 2), Z(z0)], xd, `${frac(c.S)} C-C`, { size: 6.5, textRight: true });
    if (c.legsOn) {
      dimV(sh, [X(Llo / 2), Z(0)], [X(Llo / 2), Z(z0 - Dl / 2)], xd, frac(c.legH), { size: 6.5, textRight: true });
      dimH(sh, [X(-c.legSpanL / 2), Z(0)], [X(c.legSpanL / 2), Z(0)], Z(0) + 0.32, `${frac(c.legSpanL)} MOUNT CL`, { size: 7 });
    }
  }
  // balloons front
  {
    const bx = X(L / 2) + 0.95;
    const items = [['A', [X(L / 2) - 0.02, Z(zt)]], ['C', [X(c.postsLongX.at(-1) ?? Lc / 2) + Dp / 2 * s, Z((zt + z0) / 2)]], ['B', [X(Llo / 2) - 0.02, Z(z0)]]];
    if (c.legsOn) items.push(['E', [X(c.legSpanL / 2) + Db / 2 * s * 0.7, Z(zc) - Db / 2 * s * 0.7]], ['F', [X(c.legSpanL / 2 + Dg / 2), Z(zc / 2)]]);
    const ys = spread(items.map(([, t]) => t[1]), 0.26);
    items.forEach(([l, t], i) => balloon(sh, t, [bx, ys[i]], l));
  }
  if (c.legsOn) sh.text(X(L / 2) + 0.38, Z(0) + 0.17, 'TOP OF CROSSBAR', { size: 5.5, color: '#444' });
  sh.text(cx, Z(0) + 0.62, 'FRONT ELEVATION', { size: 10, bold: true, anchor: 'middle' });
  sh.text(cx, Z(0) + 0.76, `SCALE ${scaleLabel}`, { size: 7, anchor: 'middle' });

  // ===== RIGHT SIDE ELEVATION =====
  const sideL = X(L / 2) + 1.45;
  const cx2 = sideL + 0.5 + W * s / 2;
  const Sx = (y) => cx2 - y * s;
  sh.line(Sx(W / 2) - 0.3, Z(0), Sx(-W / 2) + 0.3, Z(0), { w: LW.med });
  for (let x = Sx(W / 2) - 0.3; x < Sx(-W / 2) + 0.3; x += 0.12) sh.line(x, Z(0), x - 0.06, Z(0) + 0.06, { w: LW.hair });
  sh.rect(Sx(W / 2), Z(zt + Dt / 2), W * s, Dt * s, { w: LW.thick });
  sh.rect(Sx(Wlo / 2), Z(z0 + Dl / 2), Wlo * s, Dl * s, { w: LW.thick });
  for (const y of c.postsShortY) postBand(y, y, Sx);
  for (const sg of [-1, 1]) postBand(sg * Wc / 2, sg * Wlc / 2, Sx);
  if (c.legsOn) {
    sh.rect(Sx(Wlo / 2), Z(zc + Db / 2), Wlo * s, Db * s, { w: LW.med });
    for (const sy of [-1, 1]) {
      const yb = sy * c.legSpanW / 2;
      for (const e of [-Dg / 2, Dg / 2]) sh.line(Sx(yb + e), Z(0), Sx(yb + e), Z(zc - Db / 2), { w: LW.med });
      sh.line(Sx(yb), Z(-0.4), Sx(yb), Z(zc) - 0.1, { dash: 'center', w: LW.hair });
    }
    dimH(sh, [Sx(c.legSpanW / 2), Z(0)], [Sx(-c.legSpanW / 2), Z(0)], Z(0) + 0.32, `${frac(c.legSpanW)} MOUNT CL`, { size: 7 });
  }
  sh.line(Sx(0), Z(H) - 0.15, Sx(0), Z(0) + 0.1, { dash: 'center', w: LW.hair });
  {
    const ys = [-Wc / 2, ...c.postsShortY, Wc / 2];
    const yd = Z(H) - 0.3;
    if (c.nS && c.pS * s >= 0.3) for (let i = 0; i < ys.length - 1; i++) dimH(sh, [Sx(ys[i]), Z(H)], [Sx(ys[i + 1]), Z(H)], yd, frac(c.pS), { size: 6.5 });
    else if (c.nS) dimH(sh, [Sx(ys[0]), Z(H)], [Sx(ys.at(-1)), Z(H)], yd, `${c.nS + 1}X ${frac(c.pS)} EQ`, { size: 6.5 });
    dimH(sh, [Sx(W / 2), Z(H)], [Sx(-W / 2), Z(H)], yd - 0.25, frac(W));
    const bx = Sx(-W / 2) + 0.55;
    const items = [['C', [Sx(c.postsShortY[0] ?? -Wc / 2) + Dp / 2 * s, Z((zt + z0) / 2)]]];
    if (c.legsOn) items.push(['E', [Sx(-Wlo / 2) - 0.02, Z(zc)]], ['F', [Sx(-c.legSpanW / 2) + Dg / 2 * s, Z(zc / 3)]]);
    const yy = spread(items.map(([, t]) => t[1]), 0.26);
    items.forEach(([l, t], i) => balloon(sh, t, [bx, yy[i]], l));
  }
  sh.text(cx2, Z(0) + 0.62, 'RIGHT SIDE ELEVATION', { size: 10, bold: true, anchor: 'middle' });
  sh.text(cx2, Z(0) + 0.76, `SCALE ${scaleLabel}`, { size: 7, anchor: 'middle' });

  // ===== ISOMETRIC =====
  isoView(sh, c, { x0: sideL, y0: BORDER + 0.25, x1: STRIP_X - 0.25, y1: Z(H) - 0.85 });

  const notes = [
    'All dimensions in inches. Do not scale drawing.',
    `Material: ${c.material}. Tube sizes per cut list, sheet 2.`,
    'Posts, slats and legs saddle coped (fishmouth) to mating tube. Weld all around, grind smooth.',
    'Frames A and B rolled at CLR shown, one butt seam each. Locate seams at mid-span of rear long side.',
    c.inset === 0 ? 'Frame B centered under frame A. Posts plumb.' : `Frame B inset ${frac(c.inset)} per side at centerline. Posts lean inward.`,
    c.legsOn ? 'Mount bars E welded to underside of frame B and slats D. Mount legs F coped to E. Cap open ends of E. Weld mount feet or clamp plates to F to suit vehicle crossbars.' : 'No mount legs: basket clamps to crossbars at frame B.',
    `Finish: ${c.finish}.`,
    'Slat and post spacing dimensioned to tube centerlines.',
  ];
  titleStrip(sh, c, 1, 'FABRICATION DRAWING: ASSEMBLY', notes, scaleLabel);
  return sh;
}

function isoView(sh, c, box) {
  const cos = Math.cos(Math.PI / 6), sin = Math.sin(Math.PI / 6);
  const P = (x, y, z) => [(x - y) * cos, (x + y) * sin - z];
  const segs = []; // [p1,p2,od]
  const addLine = (a, b, od, n = 1) => {
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const p = a.map((v, k) => v + (b[k] - v) * t0), q = a.map((v, k) => v + (b[k] - v) * t1);
      segs.push([p, q, od]);
    }
  };
  const rr = (hl, hw, r, z, od) => {
    const pts = [];
    const corners = [[hl - r, hw - r, 0], [-hl + r, hw - r, 90], [-hl + r, -hw + r, 180], [hl - r, -hw + r, 270]];
    for (const [ccx, ccy, a0] of corners) for (let i = 0; i <= 6; i++) {
      const a = (a0 + i * 15) * Math.PI / 180; pts.push([ccx + r * Math.cos(a), ccy + r * Math.sin(a), z]);
    }
    pts.push(pts[0]);
    for (let i = 0; i < pts.length - 1; i++) {
      const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      addLine(pts[i], pts[i + 1], od, Math.max(1, Math.ceil(d / 3)));
    }
  };
  rr(c.Lc / 2, c.Wc / 2, c.rT, c.zt, c.Dt);
  rr(c.Llc / 2, c.Wlc / 2, c.rL, c.z0, c.Dl);
  for (const x of c.postsLongX) for (const sg of [-1, 1]) addLine([x, sg * c.Wc / 2, c.zt], [x, sg * c.Wlc / 2, c.z0], c.Dp, 2);
  for (const y of c.postsShortY) for (const sg of [-1, 1]) addLine([sg * c.Lc / 2, y, c.zt], [sg * c.Llc / 2, y, c.z0], c.Dp, 2);
  for (const y of c.slatY) addLine([-c.Llc / 2, y, c.z0], [c.Llc / 2, y, c.z0], c.Ds, Math.ceil(c.Llc / 3));
  if (c.legsOn) for (const sx of [-1, 1]) {
    const xb = sx * c.legSpanL / 2;
    addLine([xb, -c.Wlo / 2, c.zc], [xb, c.Wlo / 2, c.zc], c.Db, Math.ceil(c.Wlo / 3));
    for (const sy of [-1, 1]) addLine([xb, sy * c.legSpanW / 2, 0], [xb, sy * c.legSpanW / 2, c.zc], c.Dg, 3);
  }
  let mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9;
  for (const [a, b] of segs) for (const p of [a, b]) { const [u, v] = P(...p); mnx = Math.min(mnx, u); mxx = Math.max(mxx, u); mny = Math.min(mny, v); mxy = Math.max(mxy, v); }
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0 - 0.45;
  const si = Math.min(bw / (mxx - mnx), bh / (mxy - mny));
  const ox = box.x0 + (bw - (mxx - mnx) * si) / 2 - mnx * si, oy = box.y0 + (bh - (mxy - mny) * si) / 2 - mny * si;
  const T = (p) => { const [u, v] = P(...p); return [ox + u * si, oy + v * si]; };
  segs.sort((A, B) => (A[0][0] + A[1][0] + A[0][1] + A[1][1] + (A[0][2] + A[1][2]) * 0.8) - (B[0][0] + B[1][0] + B[0][1] + B[1][1] + (B[0][2] + B[1][2]) * 0.8));
  for (const [a, b, od] of segs) {
    const [x1, y1] = T(a), [x2, y2] = T(b);
    const w = Math.max(0.012, od * si);
    sh.line(x1, y1, x2, y2, { w: w + 0.03, color: '#ffffff', cap: 'butt' });
    sh.line(x1, y1, x2, y2, { w, color: '#1a1a1a', cap: 'round' });
  }
  sh.text((box.x0 + box.x1) / 2, box.y1 - 0.12, 'ISOMETRIC (NOT TO SCALE)', { size: 10, bold: true, anchor: 'middle' });
}

// ---------- sheet 2: cut list, bend schedules, details ----------
function table(sh, x, y, cols, header, rows, o = {}) {
  const rh = o.rh || 0.25, size = o.size || 7;
  const w = cols.reduce((a, b) => a + b, 0);
  sh.rect(x, y, w, rh, { w: LW.thin, fill: '#e9e9e9' });
  let cx = x;
  header.forEach((h, i) => { sh.text(cx + 0.06, y + rh * 0.66, h, { size: size - 0.8, bold: true }); cx += cols[i]; });
  rows.forEach((r, ri) => {
    const ry = y + rh * (ri + 1);
    let cx2 = x;
    r.forEach((v, i) => { sh.text(cx2 + 0.06, ry + rh * 0.66, String(v), { size, bold: i === 0 || (o.boldLast && ri === rows.length - 1) }); cx2 += cols[i]; });
  });
  const total = rows.length + 1;
  sh.rect(x, y, w, rh * total, { w: LW.med });
  for (let i = 1; i < total; i++) sh.line(x, y + rh * i, x + w, y + rh * i, { w: LW.hair });
  cx = x; cols.slice(0, -1).forEach((cw) => { cx += cw; sh.line(cx, y, cx, y + rh * total, { w: LW.hair }); });
  return y + rh * total;
}

function frameDiagram(sh, x, y, w, h, label) {
  // small sketch: rounded rect with seam at rear mid and bend numbers
  sh.rrect(x, y, w, h, Math.min(w, h) * 0.15, { w: LW.med });
  const r = Math.min(w, h) * 0.15;
  sh.line(x + w / 2, y - 0.06, x + w / 2, y + 0.06, { w: LW.med });
  sh.text(x + w / 2, y - 0.1, 'SEAM / START', { size: 5.5, anchor: 'middle' });
  arrow(sh, x + w / 2 + 0.3, y, 1, 0, 0.07, 0.022);
  const pts = [[x + w, y], [x + w, y + h], [x, y + h], [x, y]];
  const off = [[0.08, -0.03], [0.08, 0.12], [-0.08, 0.12], [-0.08, -0.03]];
  pts.forEach(([px, py], i) => sh.text(px + off[i][0], py + off[i][1], `B${i + 1}`, { size: 6, bold: true, anchor: i < 2 ? 'start' : 'end' }));
  sh.text(x + w / 2, y + h / 2 + 0.04, label, { size: 8, bold: true, anchor: 'middle' });
  sh.text(x + w / 2, y + h + 0.16, 'VIEWED FROM ABOVE, FRONT AT BOTTOM', { size: 5.2, anchor: 'middle', color: '#444' });
  void r;
}

function copeDetail(sh, c, x, y) {
  // generic saddle cope detail: rail end view with branch tube coming up from below
  const R = 0.5, d = 0.66, cx = x + 1.0, cy = y + 0.75;
  sh.text(x, y, 'DETAIL 1: SADDLE COPE (TYP)', { size: 9, bold: true });
  sh.circle(cx, cy, R, { w: LW.thick });
  sh.circle(cx, cy, R - 0.06, { w: LW.thin });
  sh.line(cx - R - 0.15, cy, cx + R + 0.15, cy, { dash: 'center', w: LW.hair });
  sh.line(cx, cy - R - 0.15, cx, y + 2.1, { dash: 'center', w: LW.hair });
  const k = Math.sqrt(R * R - (d / 2) ** 2);
  const yLong = cy + k, yShort = cy + R, yBot = y + 2.05;
  sh.line(cx - d / 2, yLong, cx - d / 2, yBot, { w: LW.thick });
  sh.line(cx + d / 2, yLong, cx + d / 2, yBot, { w: LW.thick });
  sh.line(cx - d / 2, yBot, cx + d / 2, yBot, { w: LW.thick });
  const pts = [];
  const a0 = Math.acos((d / 2) / R);
  for (let i = 0; i <= 16; i++) { const a = a0 + (Math.PI - 2 * a0) * i / 16; pts.push(cx + R * Math.cos(a), cy + R * Math.sin(a)); }
  sh.poly(pts, { w: 0.03, color: '#c0392b' });
  dimV(sh, [cx + d / 2, yLong], [cx + d / 2, yBot], cx + d / 2 + 0.3, 'LONG PT', { size: 6.5, textRight: true });
  dimV(sh, [cx, yShort], [cx, yBot], cx - d / 2 - 0.3, 'SHORT PT', { size: 6.5 });
  sh.text(cx + R + 0.08, cy - R + 0.05, 'RAIL', { size: 6.5 });
  sh.text(cx, yBot + 0.15, 'BRANCH', { size: 6.5, anchor: 'middle' });
  const lines = [
    'CUT (LONG PT) in the cut list is the tube length at its',
    'longest point after coping, along the outside edge.',
    'SHORT PT is the length at the bottom of the saddle.',
    'Cope with a hole saw equal to the rail OD, on the',
    'branch centerline. Cut stock to LONG PT, then notch.',
    'Saddle shown in red.',
  ];
  lines.forEach((l, i) => sh.text(x + 2.3, y + 0.45 + i * 0.14, l, { size: 6.5 }));
}

function buildSheet2(c) {
  const sh = new Sheet();
  border(sh);
  const x0 = BORDER + 0.25;
  let y = BORDER + 0.45;
  sh.text(x0, y, 'CUT LIST', { size: 11, bold: true });
  y += 0.12;
  const cols = [0.5, 1.35, 0.45, 0.6, 0.6, 1.15, 1.25, 0.95, 3.6, 1.15, 0.75];
  const hdr = ['MARK', 'DESCRIPTION', 'QTY', 'OD', 'WALL', 'C-C / CL', 'CUT (LONG PT)', 'SHORT PT', 'END PREP', 'TOTAL LENGTH', 'WT LB'];
  const rows = c.rows.map((r) => [
    r.mark, r.desc, r.qty, frac(r.od), wallStr(r.wall),
    `${frac(r.cc)} (${dec(r.cc, 3)})`, `${frac(r.cut)} (${dec(r.cut, 3)})`, r.short == null ? '-' : frac(r.short), r.prep,
    `${frac(r.total)} (${(r.total / 12).toFixed(2)} ft)`, r.wt.toFixed(1),
  ]);
  rows.push(['', 'TOTAL', '', '', '', '', '', '', '', '', c.totalWt.toFixed(1)]);
  y = table(sh, x0, y, cols, hdr, rows, { boldLast: true });
  y += 0.25;
  sh.text(x0, y, 'STOCK BY SIZE (net, add 10% for kerf, drops and mistakes):', { size: 7, bold: true });
  Object.entries(c.bySize).forEach(([k, v], i) => sh.text(x0 + 3.9 + i * 2.35, y, `${k}: ${(v / 12).toFixed(1)} ft`, { size: 7 }));
  if (c.grip > 0) { y += 0.16; sh.text(x0, y, `Frame CUT includes ${frac(c.grip)} bender grip allowance each end; trim after rolling.`, { size: 7 }); }
  if (c.legsOn) { y += 0.16; sh.text(x0, y, 'Hardware: (4) end caps for E, (4) mount feet or crossbar clamps for F.', { size: 7 }); }

  // bend schedules
  y += 0.45;
  const bcols = [0.45, 1.6, 1.15, 1.25, 1.25];
  const bhdr = ['STEP', 'OPERATION', 'CL LENGTH', 'MARK START', 'MARK END'];
  const sched = (rowsB) => rowsB.map((r) => [r.step, r.op, frac(r.len), frac(r.start), frac(r.end)]);
  const bx2 = x0 + 6.6;
  sh.text(x0, y, `BEND SCHEDULE A: TOP FRAME  Ø${frac(c.Dt, 16, '')}  R${frac(c.rT, 16, '')} CLR`, { size: 9, bold: true });
  sh.text(bx2, y, `BEND SCHEDULE B: FLOOR FRAME  Ø${frac(c.Dl, 16, '')}  R${frac(c.rL, 16, '')} CLR`, { size: 9, bold: true });
  y += 0.1;
  const yA = table(sh, x0, y, bcols, bhdr, sched(c.bendA), { rh: 0.22, size: 6.8 });
  table(sh, bx2, y, bcols, bhdr, sched(c.bendB), { rh: 0.22, size: 6.8 });
  const sub = yA + 0.16;
  sh.text(x0, sub, `Centerline frame: ${frac(c.Lc)} x ${frac(c.Wc)}. Outside: ${frac(c.L)} x ${frac(c.W)}.`, { size: 6.5 });
  sh.text(bx2, sub, `Centerline frame: ${frac(c.Llc)} x ${frac(c.Wlc)}. Outside: ${frac(c.Llo)} x ${frac(c.Wlo)}.`, { size: 6.5 });

  // frame diagrams + notes + cope detail
  const dy = sub + 0.45;
  frameDiagram(sh, x0 + 0.4, dy, 1.6, 1.0, 'A');
  frameDiagram(sh, bx2 + 0.4, dy, 1.6, 1.0, 'B');
  const bendNotes = [
    'Marks measured along tube centerline from cut end.',
    'Mark is bend START (tangent). Run bends clockwise',
    'from seam, as shown. Test bend a drop first: CLR and',
    'springback vary by die and tube. Adjust marks to suit.',
  ];
  bendNotes.forEach((l, i) => { sh.text(x0 + 2.3, dy + 0.15 + i * 0.13, l, { size: 6.5 }); sh.text(bx2 + 2.3, dy + 0.15 + i * 0.13, l, { size: 6.5 }); });

  // warnings
  if (c.warnings.length) {
    let wy = dy + 1.55;
    sh.text(x0, wy, 'CHECK BEFORE CUTTING:', { size: 8, bold: true, color: '#b03a2e' });
    c.warnings.forEach((w) => wrap(w, 12, 7).forEach((ln) => { wy += 0.14; sh.text(x0, wy, ln, { size: 7, color: '#b03a2e' }); }));
  }
  copeDetail(sh, c, bx2, Math.max(dy + 1.65, sh.h - BORDER - 2.45));

  const notes = [
    'Cut list lengths are calculated. Verify against first article before cutting full set.',
    'Tack assemble frame A to posts on a flat table, then fit frame B and slats. Check diagonals before final weld.',
    `Tolerance ±${frac(parseLen(c.tol) || 0.0625)} on cut lengths, ±1/8 on overall.`,
    'Weights are estimates for steel at .2836 lb per cubic inch.',
  ];
  titleStrip(sh, c, 2, 'CUT LIST, BEND SCHEDULES, DETAILS', notes, 'NONE');
  return sh;
}

function localDate() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function buildSheets(c) { return [buildSheet1(c), buildSheet2(c)]; }
