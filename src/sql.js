const KW = new Set(['select', 'from', 'where', 'group', 'by', 'order', 'limit', 'asc', 'desc', 'and', 'or', 'not', 'as', 'like', 'is', 'null', 'in']);
export function tokenize(src) {
  const out = []; const re = /\s*(?:(\d+(?:\.\d+)?)|'((?:[^']|'')*)'|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|<>|!=|[=<>(),*+\-\/]))/y; let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break; re.lastIndex = pos; const m = re.exec(src); if (!m) throw new Error('Unexpected character near: ' + src.slice(pos, pos + 8).trim());
    pos = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'num', v: Number(m[1]) }); else if (m[2] !== undefined) out.push({ t: 'str', v: m[2].replace(/''/g, "'") });
    else if (m[3] !== undefined) out.push(KW.has(m[3].toLowerCase()) ? { t: 'kw', v: m[3].toLowerCase() } : { t: 'id', v: m[3] }); else out.push({ t: 'op', v: m[4] });
  }
  return out;
}
export function parse(src) {
  const tk = tokenize(src); let i = 0;
  const peek = () => tk[i], isKw = (v) => peek()?.t === 'kw' && peek().v === v, isOp = (v) => peek()?.t === 'op' && peek().v === v;
  const eatKw = (v) => { if (!isKw(v)) throw new Error(`Expected ${v.toUpperCase()}`); i++; };
  const eatOp = (v) => { if (!isOp(v)) throw new Error(`Expected ${v}`); i++; };
  const ident = () => { const t = tk[i++]; if (t?.t !== 'id') throw new Error('Expected a name'); return t.v; };
  function primary() {
    const t = tk[i++]; if (!t) throw new Error('Unexpected end');
    if (t.t === 'num' || t.t === 'str') return { k: 'lit', v: t.v };
    if (t.t === 'kw' && t.v === 'null') return { k: 'lit', v: null };
    if (t.t === 'op' && t.v === '(') { const e = or(); eatOp(')'); return e; }
    if (t.t === 'op' && t.v === '-') return { k: 'bin', op: '-', l: { k: 'lit', v: 0 }, r: primary() };
    if (t.t === 'id') { if (isOp('(')) { i++; let arg; if (isOp('*')) { i++; arg = '*'; } else arg = or(); eatOp(')'); return { k: 'fn', name: t.v.toLowerCase(), arg }; } return { k: 'col', name: t.v }; }
    throw new Error('Unexpected ' + t.v);
  }
  const mul = () => { let l = primary(); while (isOp('*') || isOp('/')) { const op = tk[i++].v; l = { k: 'bin', op, l, r: primary() }; } return l; };
  const add = () => { let l = mul(); while (isOp('+') || isOp('-')) { const op = tk[i++].v; l = { k: 'bin', op, l, r: mul() }; } return l; };
  function cmp() {
    const l = add();
    if (isKw('is')) { i++; let neg = false; if (isKw('not')) { i++; neg = true; } eatKw('null'); return { k: 'isnull', e: l, neg }; }
    if (isKw('like')) { i++; return { k: 'like', e: l, p: add() }; }
    if (isKw('in')) { i++; eatOp('('); const list = [add()]; while (isOp(',')) { i++; list.push(add()); } eatOp(')'); return { k: 'in', e: l, list }; }
    if (peek()?.t === 'op' && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(peek().v)) { const op = tk[i++].v; return { k: 'cmp', op, l, r: add() }; }
    return l;
  }
  const not = () => { if (isKw('not')) { i++; return { k: 'not', e: not() }; } return cmp(); };
  const and = () => { let l = not(); while (isKw('and')) { i++; l = { k: 'and', l, r: not() }; } return l; };
  function or() { let l = and(); while (isKw('or')) { i++; l = { k: 'or', l, r: and() }; } return l; }
  eatKw('select'); const cols = [];
  do { if (cols.length) i++; if (isOp('*')) { i++; cols.push({ star: true }); } else { const e = or(); let alias = null; if (isKw('as')) { i++; alias = ident(); } cols.push({ e, alias }); } } while (isOp(','));
  eatKw('from'); const table = ident(); const q = { cols, table, where: null, group: [], order: [], limit: null };
  if (isKw('where')) { i++; q.where = or(); }
  if (isKw('group')) { i++; eatKw('by'); do { if (q.group.length) i++; q.group.push(ident()); } while (isOp(',')); }
  if (isKw('order')) { i++; eatKw('by'); do { if (q.order.length) i++; const e = or(); let dir = 'asc'; if (isKw('asc') || isKw('desc')) dir = tk[i++].v; q.order.push({ e, dir }); } while (isOp(',')); }
  if (isKw('limit')) { i++; const t = tk[i++]; if (t?.t !== 'num') throw new Error('LIMIT needs a number'); q.limit = t.v; }
  if (i < tk.length) throw new Error('Unexpected ' + tk[i].v);
  return q;
}
const like = (s, p) => new RegExp('^' + String(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i').test(String(s));
const AGG = new Set(['count', 'sum', 'avg', 'min', 'max']);
const hasAgg = (e) => !!e && (e.k === 'fn' ? AGG.has(e.name) : ['bin', 'cmp', 'and', 'or'].some((k) => e.k === k) ? hasAgg(e.l) || hasAgg(e.r) : false);
function ev(e, row, rows) {
  switch (e.k) {
    case 'lit': return e.v;
    case 'col': { if (!(e.name in row)) throw new Error('Unknown column: ' + e.name); return row[e.name]; }
    case 'bin': { const a = ev(e.l, row, rows), b = ev(e.r, row, rows); if (a == null || b == null) return null; return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : a / b; }
    case 'cmp': { const a = ev(e.l, row, rows), b = ev(e.r, row, rows); if (a == null || b == null) return false; return { '=': a === b, '<>': a !== b, '!=': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[e.op]; }
    case 'and': return !!ev(e.l, row, rows) && !!ev(e.r, row, rows);
    case 'or': return !!ev(e.l, row, rows) || !!ev(e.r, row, rows);
    case 'not': return !ev(e.e, row, rows);
    case 'isnull': return (ev(e.e, row, rows) == null) !== e.neg;
    case 'like': return like(ev(e.e, row, rows), ev(e.p, row, rows));
    case 'in': { const v = ev(e.e, row, rows); return e.list.some((x) => ev(x, row, rows) === v); }
    case 'fn': {
      if (!AGG.has(e.name)) throw new Error('Unknown function: ' + e.name);
      const vals = e.arg === '*' ? rows : rows.map((r) => ev(e.arg, r, [r])).filter((v) => v != null);
      if (e.name === 'count') return vals.length; if (!vals.length) return null;
      if (e.name === 'sum') return vals.reduce((a, b) => a + b, 0); if (e.name === 'avg') return vals.reduce((a, b) => a + b, 0) / vals.length;
      return e.name === 'min' ? vals.reduce((a, b) => (b < a ? b : a)) : vals.reduce((a, b) => (b > a ? b : a));
    }
  }
}
const label = (c, n) => c.alias || (c.e.k === 'col' ? c.e.name : c.e.k === 'fn' ? `${c.e.name}(${c.e.arg === '*' ? '*' : c.e.arg.name ?? '...'})` : 'col' + (n + 1));
export function run(sql, tables) {
  const q = parse(sql), data = tables[q.table]; if (!data) throw new Error('Unknown table: ' + q.table);
  let rows = data.rows; if (q.where) rows = rows.filter((r) => ev(q.where, r, [r]));
  const agg = q.cols.some((c) => c.e && hasAgg(c.e)), cols = q.cols.flatMap((c) => (c.star ? data.columns.map((n) => ({ e: { k: 'col', name: n }, alias: null })) : [c]));
  let out;
  if (agg || q.group.length) {
    const groups = new Map(); for (const r of rows) { const key = JSON.stringify(q.group.map((g) => r[g])); (groups.get(key) || groups.set(key, []).get(key)).push(r); }
    if (!q.group.length && !groups.size) groups.set('[]', []);
    out = [...groups.values()].map((g) => ({ src: g[0] || {}, rows: g }));
    out = out.map(({ src, rows: g }) => ({ vals: cols.map((c) => ev(c.e, src, g)), src, g }));
  } else out = rows.map((r) => ({ vals: cols.map((c) => ev(c.e, r, [r])), src: r, g: [r] }));
  const names = cols.map(label);
  if (q.order.length) out.sort((a, b) => { for (const o of q.order) { const idx = o.e.k === 'col' ? names.indexOf(o.e.name) : -1; const va = idx >= 0 ? a.vals[idx] : ev(o.e, a.src, a.g), vb = idx >= 0 ? b.vals[idx] : ev(o.e, b.src, b.g); if (va === vb) continue; const s = va == null ? -1 : vb == null ? 1 : va < vb ? -1 : 1; return o.dir === 'desc' ? -s : s; } return 0; });
  if (q.limit != null) out = out.slice(0, q.limit);
  return { columns: names, rows: out.map((o) => o.vals) };
}
export const SAMPLE = {
  orders: { columns: ['id', 'customer', 'city', 'item', 'qty', 'price'], rows: [
    [1, 'Nora', 'Cairo', 'Lamp', 2, 35], [2, 'Omar', 'Giza', 'Desk', 1, 220], [3, 'Nora', 'Cairo', 'Chair', 4, 80], [4, 'Salma', 'Alexandria', 'Lamp', 1, 35], [5, 'Karim', 'Giza', 'Shelf', 2, 95],
    [6, 'Omar', 'Giza', 'Lamp', 3, 35], [7, 'Dina', 'Cairo', 'Desk', 1, 220], [8, 'Salma', 'Alexandria', 'Chair', 2, 80], [9, 'Karim', 'Giza', 'Lamp', 5, 35], [10, 'Dina', 'Cairo', 'Shelf', null, 95],
  ].map((r) => Object.fromEntries(['id', 'customer', 'city', 'item', 'qty', 'price'].map((c, i) => [c, r[i]]))) },
};
