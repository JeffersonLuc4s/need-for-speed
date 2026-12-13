// Empacotador TrueType (SFNT) + WOFF 1.0 em Node puro (usa apenas node:zlib).
// Gera tabelas válidas para o OpenType Sanitizer (OTS) do Chrome/Firefox/Safari.
import { deflateSync } from 'node:zlib';

class Writer {
  constructor(size = 256) { this.buf = Buffer.alloc(size); this.pos = 0; }
  grow(n) {
    if (this.pos + n <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.pos + n) cap *= 2;
    const next = Buffer.alloc(cap); this.buf.copy(next, 0, 0, this.pos); this.buf = next;
  }
  u8(v) { this.grow(1); this.buf.writeUInt8(v & 0xff, this.pos); this.pos += 1; }
  i8(v) { this.grow(1); this.buf.writeInt8(v, this.pos); this.pos += 1; }
  u16(v) { this.grow(2); this.buf.writeUInt16BE(v & 0xffff, this.pos); this.pos += 2; }
  i16(v) { this.grow(2); this.buf.writeInt16BE(v, this.pos); this.pos += 2; }
  u32(v) { this.grow(4); this.buf.writeUInt32BE(v >>> 0, this.pos); this.pos += 4; }
  i32(v) { this.grow(4); this.buf.writeInt32BE(v | 0, this.pos); this.pos += 4; }
  tag(s) { for (let i = 0; i < 4; i++) this.u8(s.charCodeAt(i)); }
  bytes(b) { this.grow(b.length); b.copy(this.buf, this.pos); this.pos += b.length; }
  pad4() { while (this.pos & 3) this.u8(0); }
  finish() { return this.buf.subarray(0, this.pos); }
}

function checksum(buf) {
  let sum = 0;
  const n = buf.length;
  for (let i = 0; i < n; i += 4) {
    const a = buf[i] || 0, b = buf[i + 1] || 0, c = buf[i + 2] || 0, d = buf[i + 3] || 0;
    sum = (sum + (((a << 24) | (b << 16) | (c << 8) | d) >>> 0)) >>> 0;
  }
  return sum;
}

function pad4Buf(buf) {
  const r = buf.length & 3;
  return r ? Buffer.concat([buf, Buffer.alloc(4 - r)]) : buf;
}

function encodeGlyph(contours) {
  if (!contours || !contours.length) return { buf: Buffer.alloc(0), bbox: [0, 0, 0, 0], nPts: 0, nCont: 0 };
  let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
  const pts = [], endPts = [];
  for (const c of contours) {
    for (const [x, y, on] of c) {
      const rx = Math.round(x), ry = Math.round(y);
      if (rx < xMin) xMin = rx; if (rx > xMax) xMax = rx;
      if (ry < yMin) yMin = ry; if (ry > yMax) yMax = ry;
      pts.push([rx, ry, on ? 1 : 0]);
    }
    endPts.push(pts.length - 1);
  }
  const w = new Writer(64 + pts.length * 5);
  w.i16(contours.length);
  w.i16(xMin); w.i16(yMin); w.i16(xMax); w.i16(yMax);
  for (const e of endPts) w.u16(e);
  w.u16(0); // instructionLength

  const flags = [], xs = [], ys = [];
  let px = 0, py = 0;
  for (const [x, y, on] of pts) {
    const dx = x - px, dy = y - py; px = x; py = y;
    let f = on ? 0x01 : 0;
    if (dx === 0) f |= 0x10;
    else if (dx >= -255 && dx <= 255) { f |= 0x02 | (dx > 0 ? 0x10 : 0); xs.push([1, Math.abs(dx)]); }
    else xs.push([2, dx]);
    if (dy === 0) f |= 0x20;
    else if (dy >= -255 && dy <= 255) { f |= 0x04 | (dy > 0 ? 0x20 : 0); ys.push([1, Math.abs(dy)]); }
    else ys.push([2, dy]);
    flags.push(f);
  }
  for (const f of flags) w.u8(f);
  for (const [sz, v] of xs) sz === 1 ? w.u8(v) : w.i16(v);
  for (const [sz, v] of ys) sz === 1 ? w.u8(v) : w.i16(v);
  w.pad4();
  return { buf: w.finish(), bbox: [xMin, yMin, xMax, yMax], nPts: pts.length, nCont: contours.length };
}

function buildCmap(codeToGid) {
  const entries = [...codeToGid.entries()].filter(([cp]) => cp <= 0xffff).sort((a, b) => a[0] - b[0]);
  const segs = [];
  for (const [cp, gid] of entries) {
    const last = segs[segs.length - 1];
    if (last && cp === last.end + 1 && gid === last.gid + (cp - last.start)) last.end = cp;
    else segs.push({ start: cp, end: cp, gid });
  }
  segs.push({ start: 0xffff, end: 0xffff, gid: 0 });
  const segCount = segs.length;
  const segCountX2 = segCount * 2;
  let searchRange = 2, entrySelector = 0;
  while (searchRange * 2 <= segCountX2) { searchRange *= 2; entrySelector++; }
  const rangeShift = segCountX2 - searchRange;

  const sub = new Writer(16 + segCount * 8);
  sub.u16(4); // format
  sub.u16(16 + segCount * 8); // length
  sub.u16(0); // language
  sub.u16(segCountX2);
  sub.u16(searchRange);
  sub.u16(entrySelector);
  sub.u16(rangeShift);
  for (const s of segs) sub.u16(s.end);
  sub.u16(0); // reservedPad
  for (const s of segs) sub.u16(s.start);
  for (const s of segs) sub.i16(((s.gid - s.start) & 0xffff) << 16 >> 16);
  for (let i = 0; i < segCount; i++) sub.u16(0); // idRangeOffset = 0 (all direct delta)
  const subBuf = sub.finish();

  const w = new Writer(4 + 16 + subBuf.length);
  w.u16(0); // version
  w.u16(2); // numTables: Unicode BMP (0,3) + Windows Unicode BMP (3,1)
  const offset = 4 + 2 * 8;
  w.u16(0); w.u16(3); w.u32(offset);
  w.u16(3); w.u16(1); w.u32(offset);
  w.bytes(subBuf);
  return w.finish();
}

function buildName(meta) {
  const strings = [
    [1, meta.family],
    [2, meta.subfamily || 'Regular'],
    [3, `${meta.psName}-${meta.version || '1.0'}`],
    [4, meta.fullName || meta.family],
    [5, `Version ${meta.version || '1.000'}`],
    [6, meta.psName],
    [16, meta.family],
    [17, meta.subfamily || 'Regular'],
  ];
  const records = [];
  const blobs = [];
  let off = 0;
  // Platform 1 (Mac Roman)
  for (const [id, str] of strings) {
    const b = Buffer.from(str, 'ascii');
    records.push([1, 0, 0, id, b.length, off]);
    blobs.push(b); off += b.length;
  }
  // Platform 3 (Windows Unicode BMP UTF-16BE)
  for (const [id, str] of strings) {
    const b = Buffer.alloc(str.length * 2);
    for (let i = 0; i < str.length; i++) b.writeUInt16BE(str.charCodeAt(i), i * 2);
    records.push([3, 1, 0x0409, id, b.length, off]);
    blobs.push(b); off += b.length;
  }
  records.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
  const w = new Writer(6 + records.length * 12 + off);
  w.u16(0);
  w.u16(records.length);
  w.u16(6 + records.length * 12);
  for (const r of records) { w.u16(r[0]); w.u16(r[1]); w.u16(r[2]); w.u16(r[3]); w.u16(r[4]); w.u16(r[5]); }
  for (const b of blobs) w.bytes(b);
  return w.finish();
}

function buildKern(pairs) {
  if (!pairs.length) return null;
  const sorted = [...pairs].sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  const n = sorted.length;
  let sr = 6, es = 0;
  while (sr * 2 <= n * 6) { sr *= 2; es++; }
  const rs = n * 6 - sr;
  const subLen = 14 + n * 6;
  const w = new Writer(4 + subLen);
  w.u16(0); w.u16(1); // version 0, nTables 1
  w.u16(0); w.u16(subLen); w.u16(1); // format 0, horizontal coverage
  w.u16(n); w.u16(sr); w.u16(es); w.u16(rs);
  for (const [l, r, v] of sorted) { w.u16(l); w.u16(r); w.i16(Math.round(v)); }
  return w.finish();
}

/**
 * Monta um buffer WOFF 1.0 completo a partir de glifos TrueType.
 * glyphs: [{ name, codes:[cp...], advance, contours: [[[x,y,on],...], ...] }] (índice 0 = .notdef)
 * kernPairs: [[cpLeft, cpRight, value], ...]
 */
export function buildWoff({ meta, metrics, glyphs, kernPairs = [] }) {
  const upm = metrics.upm || 1000;
  const numGlyphs = glyphs.length;

  // Codificar glyf + loca + hmtx
  const glyfChunks = [];
  const locaOffsets = [];
  const hmtxW = new Writer(numGlyphs * 4);
  let glyfPos = 0, maxPts = 0, maxCont = 0;
  let gXMin = Infinity, gYMin = Infinity, gXMax = -Infinity, gYMax = -Infinity;
  let maxAdv = 0, minLsb = Infinity, minRsb = Infinity, maxExtent = -Infinity;
  let advSum = 0, advCount = 0;

  for (const g of glyphs) {
    const enc = encodeGlyph(g.contours);
    locaOffsets.push(glyfPos);
    glyfChunks.push(enc.buf);
    glyfPos += enc.buf.length;
    if (enc.nPts > maxPts) maxPts = enc.nPts;
    if (enc.nCont > maxCont) maxCont = enc.nCont;
    const adv = Math.max(0, Math.round(g.advance));
    const lsb = enc.nCont ? enc.bbox[0] : 0;
    hmtxW.u16(adv); hmtxW.i16(lsb);
    if (adv > maxAdv) maxAdv = adv;
    if (adv > 0) { advSum += adv; advCount++; }
    if (enc.nCont) {
      const [x0, y0, x1, y1] = enc.bbox;
      if (x0 < gXMin) gXMin = x0; if (y0 < gYMin) gYMin = y0;
      if (x1 > gXMax) gXMax = x1; if (y1 > gYMax) gYMax = y1;
      if (lsb < minLsb) minLsb = lsb;
      const rsb = adv - x1;
      if (rsb < minRsb) minRsb = rsb;
      if (x1 > maxExtent) maxExtent = x1;
    }
  }
  locaOffsets.push(glyfPos);
  if (!isFinite(gXMin)) { gXMin = 0; gYMin = 0; gXMax = 500; gYMax = 700; }
  if (!isFinite(minLsb)) minLsb = 0;
  if (!isFinite(minRsb)) minRsb = 0;
  if (!isFinite(maxExtent)) maxExtent = maxAdv;

  const glyfBuf = Buffer.concat(glyfChunks);
  const locaW = new Writer((numGlyphs + 1) * 4);
  for (const o of locaOffsets) locaW.u32(o);
  const locaBuf = locaW.finish();
  const hmtxBuf = hmtxW.finish();

  // cmap
  const codeToGid = new Map();
  let minCp = 0xffff, maxCp = 0;
  glyphs.forEach((g, gid) => {
    for (const cp of g.codes || []) {
      codeToGid.set(cp, gid);
      if (cp < minCp) minCp = cp;
      if (cp > maxCp) maxCp = cp;
    }
  });
  const cmapBuf = buildCmap(codeToGid);

  // kern (converte codepoints para glyph IDs)
  const kernMap = new Map();
  for (const [cpL, cpR, val] of kernPairs) {
    if (!val) continue;
    const l = codeToGid.get(cpL), r = codeToGid.get(cpR);
    if (l != null && r != null) kernMap.set((l << 16) | r, [l, r, val]);
  }
  const kernBuf = buildKern([...kernMap.values()]);

  // Métricas verticais: garante que winAscent/winDescent cobrem o bbox real
  const asc = Math.max(metrics.ascent, gYMax);
  const desc = Math.min(metrics.descent, gYMin);
  const winAsc = Math.max(asc, gYMax);
  const winDesc = Math.max(-desc, -gYMin);

  // head (54 bytes)
  const headW = new Writer(54);
  headW.u32(0x00010000); // version
  headW.u32(0x00010000); // fontRevision
  headW.u32(0); // checkSumAdjustment (preenchido depois)
  headW.u32(0x5f0f3cf5); // magicNumber
  headW.u16(0x0003); // flags: baseline y=0, lsb at x=0
  headW.u16(upm);
  headW.u32(0); headW.u32(3800000000); // created
  headW.u32(0); headW.u32(3800000000); // modified
  headW.i16(gXMin); headW.i16(gYMin); headW.i16(gXMax); headW.i16(gYMax);
  headW.u16(0); // macStyle (Regular para bater com @font-face normal)
  headW.u16(8); // lowestRecPPEM
  headW.i16(2); // fontDirectionHint
  headW.i16(1); // indexToLocFormat = 1 (32-bit)
  headW.i16(0); // glyphDataFormat
  const headBuf = headW.finish();

  // hhea (36 bytes)
  const hheaW = new Writer(36);
  hheaW.u32(0x00010000);
  hheaW.i16(asc); hheaW.i16(desc); hheaW.i16(0); // lineGap
  hheaW.u16(maxAdv); hheaW.i16(minLsb); hheaW.i16(minRsb); hheaW.i16(maxExtent);
  hheaW.i16(metrics.caretRise || 1); hheaW.i16(metrics.caretRun || 0); hheaW.i16(0);
  hheaW.i16(0); hheaW.i16(0); hheaW.i16(0); hheaW.i16(0);
  hheaW.i16(0); // metricDataFormat
  hheaW.u16(numGlyphs);
  const hheaBuf = hheaW.finish();

  // maxp (32 bytes, v1.0)
  const maxpW = new Writer(32);
  maxpW.u32(0x00010000);
  maxpW.u16(numGlyphs);
  maxpW.u16(maxPts); maxpW.u16(maxCont);
  maxpW.u16(0); maxpW.u16(0); // composite
  maxpW.u16(2); // maxZones
  maxpW.u16(0); maxpW.u16(0); maxpW.u16(0); maxpW.u16(0);
  maxpW.u16(0); maxpW.u16(0); maxpW.u16(0); maxpW.u16(0);
  const maxpBuf = maxpW.finish();

  // OS/2 (96 bytes, v4)
  const os2W = new Writer(96);
  os2W.u16(4); // version
  os2W.i16(Math.round(advSum / Math.max(1, advCount))); // xAvgCharWidth
  os2W.u16(metrics.weightClass || 700);
  os2W.u16(metrics.widthClass || 3);
  os2W.u16(0); // fsType = installable
  os2W.i16(600); os2W.i16(600); os2W.i16(0); os2W.i16(140); // subscript
  os2W.i16(600); os2W.i16(600); os2W.i16(0); os2W.i16(450); // superscript
  os2W.i16(60); os2W.i16(300); // strikeout
  os2W.i16(0); // sFamilyClass
  for (const p of [2, 11, metrics.weightClass >= 700 ? 8 : 5, 6, 2, 2, 2, 2, 2, 4]) os2W.u8(p); // panose
  os2W.u32(0x00000003); // Basic Latin + Latin-1
  os2W.u32(0x00000023); // General Punctuation + Arrows + Misc
  os2W.u32(0); os2W.u32(0);
  os2W.tag('GIRO');
  os2W.u16(0x00c0); // USE_TYPO_METRICS | REGULAR
  os2W.u16(Math.min(minCp, 0xffff)); os2W.u16(Math.min(maxCp, 0xffff));
  os2W.i16(asc); os2W.i16(desc); os2W.i16(0); // typo
  os2W.u16(winAsc); os2W.u16(winDesc);
  os2W.u32(0x00000001); os2W.u32(0); // Latin 1 codepage
  os2W.i16(metrics.xHeight || 540);
  os2W.i16(metrics.capHeight || 720);
  os2W.u16(0); os2W.u16(32); os2W.u16(0);
  const os2Buf = os2W.finish();

  // post (32 bytes, v3.0)
  const postW = new Writer(32);
  postW.u32(0x00030000);
  postW.i32(Math.round((metrics.italicAngle || 0) * 65536));
  postW.i16(-100); postW.i16(60);
  postW.u32(0); postW.u32(0); postW.u32(0); postW.u32(0); postW.u32(0);
  const postBuf = postW.finish();

  const nameBuf = buildName(meta);

  // Monta lista de tabelas ordenadas por tag ASCII
  const tables = [
    ['OS/2', os2Buf],
    ['cmap', cmapBuf],
    ['glyf', glyfBuf],
    ['head', headBuf],
    ['hhea', hheaBuf],
    ['hmtx', hmtxBuf],
    ['loca', locaBuf],
    ['maxp', maxpBuf],
    ['name', nameBuf],
    ['post', postBuf],
  ];
  if (kernBuf) tables.push(['kern', kernBuf]);
  tables.sort((a, b) => (a[0] < b[0] ? -1 : 1));

  // Calcula header SFNT e checkSumAdjustment
  const nTab = tables.length;
  let sr = 16, es = 0;
  while (sr * 2 <= nTab * 16) { sr *= 2; es++; }
  const rs = nTab * 16 - sr;
  const sfntDirW = new Writer(12 + nTab * 16);
  sfntDirW.u32(0x00010000);
  sfntDirW.u16(nTab); sfntDirW.u16(sr); sfntDirW.u16(es); sfntDirW.u16(rs);
  let sfntOff = 12 + nTab * 16;
  const tabMeta = tables.map(([tag, data]) => {
    const padded = pad4Buf(data);
    const cs = checksum(padded);
    sfntDirW.tag(tag); sfntDirW.u32(cs); sfntDirW.u32(sfntOff); sfntDirW.u32(data.length);
    sfntOff += padded.length;
    return { tag, data, padded, cs };
  });
  const totalSfntSize = sfntOff;
  let totalCs = checksum(sfntDirW.finish());
  for (const t of tabMeta) totalCs = (totalCs + t.cs) >>> 0;
  const adj = (0xb1b0afba - totalCs) >>> 0;
  headBuf.writeUInt32BE(adj, 8);
  // Atualiza checksum da tabela head
  const headEntry = tabMeta.find(t => t.tag === 'head');
  headEntry.padded = pad4Buf(headBuf);
  headEntry.cs = checksum(headEntry.padded);

  // Empacota WOFF 1.0
  const woffEntries = [];
  let woffOff = 44 + nTab * 20;
  for (const t of tabMeta) {
    const comp = deflateSync(t.data, { level: 9 });
    const useComp = comp.length < t.data.length;
    const payload = useComp ? comp : t.data;
    const padded = pad4Buf(payload);
    woffEntries.push({ tag: t.tag, offset: woffOff, compLength: payload.length, origLength: t.data.length, cs: t.cs, padded });
    woffOff += padded.length;
  }

  const woffW = new Writer(woffOff);
  woffW.u32(0x774f4646); // 'wOFF'
  woffW.u32(0x00010000); // flavor TrueType
  woffW.u32(woffOff); // length
  woffW.u16(nTab);
  woffW.u16(0); // reserved
  woffW.u32(totalSfntSize);
  woffW.u16(1); woffW.u16(0); // majorVersion, minorVersion
  woffW.u32(0); woffW.u32(0); woffW.u32(0); // meta
  woffW.u32(0); woffW.u32(0); // priv
  for (const e of woffEntries) {
    woffW.tag(e.tag); woffW.u32(e.offset); woffW.u32(e.compLength); woffW.u32(e.origLength); woffW.u32(e.cs);
  }
  for (const e of woffEntries) woffW.bytes(e.padded);
  return woffW.finish();
}
