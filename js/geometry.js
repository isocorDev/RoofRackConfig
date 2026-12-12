// Geometry, cut list and checks for the tube basket table.
// Coordinates: x along length, y across width (+y = front), z up. Inches.

const STEEL_DENSITY = 0.2836; // lb / in^3

const DEFAULTS = {
  name: 'Roof Rack Basket',
  drawnBy: 'Matt Richard Studio LLC',
  rev: 'A',
  material: 'Mild steel round tube (ERW/DOM)',
  finish: 'Powder coat, gloss black',
  tol: '1/16',
  // A: top frame
  L: '43', W: '39', topOD: '3/4', topWall: '.065', topCLR: '3',
  // B: floor frame
  railSpacing: '5', inset: '0', lowOD: '1/2', lowWall: '.065', lowCLR: '3',
  // C: posts
  postsLong: 6, postsShort: 5, postOD: '1/2', postWall: '.065',
  // D: slats
  slats: 5, slatOD: '1/2', slatWall: '.065',
  // E/F: carrier bars + legs
  legsOn: true, legH: '8', legSpanL: '35', legSpanW: '31 1/2',
  barOD: '3/4', barWall: '.065', legOD: '3/4', legWall: '.065',
  // fab
  grip: '0',
};

// "31 1/2", "31-1/2", "31.5", "3/4", ".065", "solid" -> number (solid = 0)
function parseLen(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/["”″]|in\b/gi, '').trim();
  if (/^solid$/i.test(s)) return 0;
  if (s === '') return NaN;
  let m = s.match(/^(-?\d+(?:\.\d+)?)?\s*[- ]?\s*(\d+)\s*\/\s*(\d+)$/);
  if (m) {
    const whole = m[1] ? parseFloat(m[1]) : 0;
    const frac = parseInt(m[2], 10) / parseInt(m[3], 10);
    return whole < 0 ? whole - frac : whole + frac;
  }
  if (/^-?\d*\.?\d+$/.test(s)) return parseFloat(s);
  return NaN;
}

// Format inches to nearest 1/den as  31 1/2"
function frac(v, den = 16, unit = '"') {
  if (!isFinite(v)) return '?';
  const neg = v < 0;
  let n = Math.round(Math.abs(v) * den);
  let whole = Math.floor(n / den);
  let num = n % den;
  let d = den;
  while (num && num % 2 === 0) { num /= 2; d /= 2; }
  let s = num ? (whole ? `${whole} ${num}/${d}` : `${num}/${d}`) : `${whole}`;
  return (neg ? '-' : '') + s + unit;
}
const dec = (v, p = 3) => (isFinite(v) ? v.toFixed(p).replace(/^0\./, '.') : '?');
const wallStr = (w) => (w > 0 ? dec(w) : 'SOLID');

function area(od, wall) {
  if (!(wall > 0) || wall >= od / 2) return Math.PI / 4 * od * od;
  const id = od - 2 * wall;
  return Math.PI / 4 * (od * od - id * id);
}

// distance from a rail's centerline to where the branch's outer edge meets
// the rail surface (saddle/fishmouth). null if branch is larger than rail.
function copeK(d, D) {
  if (d > D + 1e-9) return null;
  return Math.sqrt(Math.max(0, (D / 2) ** 2 - (d / 2) ** 2));
}

function framePerimeter(Lc, Wc, r) {
  return 2 * (Lc - 2 * r) + 2 * (Wc - 2 * r) + 2 * Math.PI * r;
}

function bendSchedule(Lc, Wc, r, grip) {
  const a = (Lc - 2 * r) / 2, b = Wc - 2 * r, c = Lc - 2 * r, arc = Math.PI * r / 2;
  const seq = [
    ['Straight (from seam)', a], ['Bend 90°', arc], ['Straight', b], ['Bend 90°', arc],
    ['Straight', c], ['Bend 90°', arc], ['Straight', b], ['Bend 90°', arc], ['Straight (to seam)', a],
  ];
  let pos = grip;
  return seq.map(([op, len], i) => {
    const row = { step: i + 1, op, len, start: pos, end: pos + len };
    pos += len;
    return row;
  });
}

function compute(raw) {
  const c = {};
  const warnings = [];
  const num = (k) => {
    const v = parseLen(raw[k]);
    if (!isFinite(v)) warnings.push(`"${k}" is not a valid length`);
    return v;
  };
  const cnt = (k) => Math.max(0, Math.round(Number(raw[k]) || 0));

  const L = num('L'), W = num('W');
  const Dt = num('topOD'), tw = num('topWall'), rT = num('topCLR');
  const Dl = num('lowOD'), lw = num('lowWall'), rL = num('lowCLR');
  const S = num('railSpacing'), inset = num('inset');
  const Dp = num('postOD'), pw = num('postWall');
  const Ds = num('slatOD'), sw = num('slatWall');
  const legsOn = !!raw.legsOn;
  const legH = num('legH'), legSpanL = num('legSpanL'), legSpanW = num('legSpanW');
  const Db = num('barOD'), bw = num('barWall'), Dg = num('legOD'), gw = num('legWall');
  const grip = num('grip');
  const nL = cnt('postsLong'), nS = cnt('postsShort'), ns = cnt('slats');

  const Lc = L - Dt, Wc = W - Dt;            // top frame centerline rectangle
  const Llc = Lc - 2 * inset, Wlc = Wc - 2 * inset; // floor frame centerline
  const Llo = Llc + Dl, Wlo = Wlc + Dl;     // floor frame outside

  const z0 = legsOn ? legH + Dl / 2 : Dl / 2; // floor frame centerline height
  const zt = z0 + S;                          // top frame centerline height
  const H = zt + Dt / 2;
  const zc = legH - Db / 2;                   // carrier bar centerline

  const pL = Lc / (nL + 1), pS = Wc / (nS + 1);
  const postsLongX = Array.from({ length: nL }, (_, i) => -Lc / 2 + (i + 1) * pL);
  const postsShortY = Array.from({ length: nS }, (_, i) => -Wc / 2 + (i + 1) * pS);
  const sp = Wlc / (ns + 1);
  const slatY = Array.from({ length: ns }, (_, i) => -Wlc / 2 + (i + 1) * sp);

  Object.assign(c, {
    L, W, Dt, tw, rT, Dl, lw, rL, S, inset, Dp, pw, Ds, sw, legsOn, legH, legSpanL, legSpanW,
    Db, bw, Dg, gw, grip, nL, nS, ns, Lc, Wc, Llc, Wlc, Llo, Wlo, z0, zt, H, zc,
    pL, pS, postsLongX, postsShortY, sp, slatY,
    name: raw.name || 'Untitled', drawnBy: raw.drawnBy || '', rev: raw.rev || '-',
    material: raw.material || '', finish: raw.finish || '', tol: raw.tol || '1/16',
  });

  // ---------- checks ----------
  const minR = (D) => 2 * D;
  if (rT < minR(Dt)) warnings.push(`Top frame CLR ${frac(rT)} is under 2x OD (${frac(2 * Dt)}). Check your bender die.`);
  if (rL < minR(Dl)) warnings.push(`Floor frame CLR ${frac(rL)} is under 2x OD (${frac(2 * Dl)}). Check your bender die.`);
  if (2 * rT > Math.min(Lc, Wc)) warnings.push('Top frame corner radius is too large for the frame size.');
  if (2 * rL > Math.min(Llc, Wlc)) warnings.push('Floor frame corner radius is too large for the frame size.');
  if (nL && Math.abs(postsLongX[0]) > Math.min(Lc / 2 - rT, Llc / 2 - rL) - Dp / 2)
    warnings.push('End posts on the long sides land in a corner bend. Reduce post count or corner radius.');
  if (nS && Math.abs(postsShortY[0]) > Math.min(Wc / 2 - rT, Wlc / 2 - rL) - Dp / 2)
    warnings.push('End posts on the short sides land in a corner bend. Reduce post count or corner radius.');
  if (ns && Math.abs(slatY[0]) > Wlc / 2 - rL - Ds / 2)
    warnings.push('Outer slats land in the floor frame corner bends. Reduce slat count or corner radius.');
  if (Ds > Dl) warnings.push('Slat OD is larger than floor rail OD; slat ends cannot be coped into the rail.');
  if (Dp > Dt || Dp > Dl) warnings.push('Post OD is larger than a rail OD; post ends cannot be saddle coped.');
  if (S <= (Dt + Dl) / 2) warnings.push('Rail spacing is less than the tube sizes allow.');
  if (legsOn) {
    if (legSpanL / 2 > Llc / 2 - rL - Db / 2) warnings.push('Mount bars (leg span along length) fall outside the straight part of the floor frame.');
    if (legSpanW / 2 > Wlo / 2 - Dg / 2) warnings.push('Leg span across width is wider than the mount bars.');
    if (Dg > Db) warnings.push('Leg OD is larger than mount bar OD; leg tops cannot be saddle coped. Use a cap plate.');
    if (legH - Db <= 0) warnings.push('Leg height is too short for the mount bar size.');
    if (Ds < Dl - 1e-6) warnings.push('Slats are smaller than floor rails, so mount bars only touch the rails. Shim or weld to rails only.');
  }
  if (inset !== 0) warnings.push('Inset is not zero: posts lean inward. Post ends need an angled cope; fit to frame.');
  c.warnings = warnings;

  // ---------- cut list ----------
  const rows = [];
  const perimT = framePerimeter(Lc, Wc, rT);
  const perimL = framePerimeter(Llc, Wlc, rL);
  rows.push({ mark: 'A', desc: 'Top frame rail', qty: 1, od: Dt, wall: tw, cc: perimT, cut: perimT + 2 * grip, short: null,
    prep: `Roll 4x 90° @ ${frac(rT)} CLR, 1 butt seam`, ccLabel: 'CL perimeter' });
  rows.push({ mark: 'B', desc: 'Floor frame rail', qty: 1, od: Dl, wall: lw, cc: perimL, cut: perimL + 2 * grip, short: null,
    prep: `Roll 4x 90° @ ${frac(rL)} CLR, 1 butt seam`, ccLabel: 'CL perimeter' });

  const postCC = Math.hypot(S, inset);
  const kT = copeK(Dp, Dt), kL = copeK(Dp, Dl);
  const nPosts = 2 * nL + 2 * nS;
  if (nPosts) rows.push({ mark: 'C', desc: 'Post', qty: nPosts, od: Dp, wall: pw, cc: postCC,
    cut: kT == null || kL == null ? postCC - Dt / 2 - Dl / 2 : postCC - kT - kL,
    short: postCC - Dt / 2 - Dl / 2, prep: `Cope top to Ø${frac(Dt, 16, '')}, bottom to Ø${frac(Dl, 16, '')}` });

  const kS = copeK(Ds, Dl);
  if (ns) rows.push({ mark: 'D', desc: 'Floor slat', qty: ns, od: Ds, wall: sw, cc: Llc,
    cut: kS == null ? Llc - Dl : Llc - 2 * kS, short: Llc - Dl, prep: `Cope both ends to Ø${frac(Dl, 16, '')}` });

  if (legsOn) {
    rows.push({ mark: 'E', desc: 'Mount bar', qty: 2, od: Db, wall: bw, cc: Wlo, cut: Wlo, short: null,
      prep: 'Square cut, cap both ends' });
    const legShort = legH - Db;
    const kG = copeK(Dg, Db);
    rows.push({ mark: 'F', desc: 'Mount leg', qty: 4, od: Dg, wall: gw, cc: legShort,
      cut: kG == null ? legShort : legShort + (Db / 2 - kG), short: legShort,
      prep: `Cope top to Ø${frac(Db, 16, '')}, square bottom + mount foot`, ccLabel: 'floor to bar' });
  }
  for (const r of rows) {
    r.total = r.qty * r.cut;
    r.wt = r.total * area(r.od, r.wall) * STEEL_DENSITY;
  }
  c.rows = rows;
  c.totalWt = rows.reduce((a, r) => a + r.wt, 0);

  // stock by size
  const bySize = {};
  for (const r of rows) {
    const k = `Ø${frac(r.od, 16, '')} x ${wallStr(r.wall)}`;
    bySize[k] = (bySize[k] || 0) + r.total;
  }
  c.bySize = bySize;

  c.bendA = bendSchedule(Lc, Wc, rT, grip);
  c.bendB = bendSchedule(Llc, Wlc, rL, grip);
  return c;
}
