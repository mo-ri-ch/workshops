// playground.js — a small Power BI in the browser, for practising without installing anything.
// Get data → Power Query (applied steps) → Close & Apply → measures in DAX → visuals that cross-filter.
// It reads data/corner_cafe_sales.csv (the same messy file students download). Progress is kept in this browser.

(function () {
"use strict";
const TABLE = "corner_cafe_sales";
const KEY = "power-bi-playground";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NUMERIC = ["OrderID", "Qty", "UnitPrice", "UnitCost"];
const root = document.getElementById("pg");
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const svgNS = 'xmlns="http://www.w3.org/2000/svg"';

// ---------------- State ----------------
const fresh = () => ({
  view: "start",            // start | pq | report
  loaded: false, openedPQ: false,
  draft: [],                // Power Query steps being edited
  applied: [],              // steps used by the loaded model
  measures: [],             // { name, expr, fmt }
  visuals: [],              // { id, type, wells: { key: [item] }, pick }
  selected: null, xf: null, // selected visual id; cross-filter { from, col, val }
  pqCol: null, clickedBar: false, nextId: 1,
});
let S = fresh();
try { const saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved && saved.measures) S = Object.assign(fresh(), saved); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

let RAW = null, HEAD = [];     // rows from the CSV, typed (like Power BI's "Changed Type")
let MODEL = null;              // { cols, rows } after the applied steps
let modal = null, popup = null;

// ---------------- Data ----------------
function parseCSV(text) {
  const lines = text.replace(/\r/g, "").split("\n").filter((l, i, a) => i < a.length - 1 || l !== "");
  HEAD = lines[0].split(",");
  return lines.slice(1).map(l => {
    const cells = l.split(","), r = {};
    HEAD.forEach((h, i) => {
      const v = cells[i] == null || cells[i] === "" ? null : cells[i];
      r[h] = v != null && NUMERIC.includes(h) ? Number(v) : v;
    });
    return r;
  });
}
const colType = (cols, name) => (NUMERIC.includes(name) || (cols.find(c => c.name === name) || {}).num) ? "num" : name === "Date" ? "date" : "text";
const isBlank = r => Object.values(r).every(v => v == null || v === "");
const proper = s => s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());

function run(steps) {
  let cols = HEAD.map(n => ({ name: n, num: NUMERIC.includes(n) }));
  let rows = RAW.map(r => Object.assign({}, r));
  let error = null;
  for (const st of steps) {
    try {
      if (st.type === "blank") rows = rows.filter(r => !isBlank(r));
      else if (st.type === "dedup") { const seen = new Set(); rows = rows.filter(r => { const k = st.col ? String(r[st.col]) : JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); }
      else if (st.type === "trim") rows.forEach(r => { if (typeof r[st.col] === "string") r[st.col] = r[st.col].trim(); });
      else if (st.type === "proper") rows.forEach(r => { if (typeof r[st.col] === "string") r[st.col] = proper(r[st.col]); });
      else if (st.type === "upper") rows.forEach(r => { if (typeof r[st.col] === "string") r[st.col] = r[st.col].toUpperCase(); });
      else if (st.type === "remove") { cols = cols.filter(c => c.name !== st.col); rows.forEach(r => delete r[st.col]); }
      else if (st.type === "custom") {
        const ast = parse(st.formula);
        rows.forEach(r => { r[st.name] = evalRow(ast, r); });
        cols = cols.filter(c => c.name !== st.name).concat([{ name: st.name, num: true }]);
      }
    } catch (e) { error = { step: st, msg: e.message }; break; }
  }
  return { cols, rows, error };
}
const STEP_NAME = st => ({ blank: "Removed Blank Rows", dedup: "Removed Duplicates", trim: "Trimmed Text", proper: "Capitalized Each Word",
  upper: "Uppercased Text", remove: "Removed Columns", custom: "Added " + st.name })[st.type];

// ---------------- Formulas: one small parser for custom columns and DAX ----------------
function tokenize(src) {
  const t = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) { let j = i; while (j < src.length && /[0-9.]/.test(src[j])) j++; t.push({ k: "num", v: parseFloat(src.slice(i, j)) }); i = j; continue; }
    if (c === "[") { const j = src.indexOf("]", i); if (j < 0) throw new Error("A [ has no closing ]."); t.push({ k: "br", v: src.slice(i + 1, j).trim() }); i = j + 1; continue; }
    if (c === "'") { const j = src.indexOf("'", i + 1); if (j < 0) throw new Error("A ' has no closing '."); t.push({ k: "id", v: src.slice(i + 1, j) }); i = j + 1; continue; }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < src.length && /[A-Za-z0-9_.]/.test(src[j])) j++; t.push({ k: "id", v: src.slice(i, j) }); i = j; continue; }
    if ("+-*/(),".includes(c)) { t.push({ k: c }); i++; continue; }
    if (c === "×") { t.push({ k: "*" }); i++; continue; }
    if (c === "÷") { t.push({ k: "/" }); i++; continue; }
    if (c === "−") { t.push({ k: "-" }); i++; continue; }
    throw new Error(`I don't understand "${c}".`);
  }
  return t;
}
function parse(src) {
  const t = tokenize(src); let p = 0;
  const peek = k => t[p] && t[p].k === k, eat = k => { if (!peek(k)) throw new Error(k === ")" ? "A ( has no closing )." : `Expected "${k}".`); return t[p++]; };
  function expr() { let a = term(); while (peek("+") || peek("-")) { const op = t[p++].k; a = { t: "bin", op, a, b: term() }; } return a; }
  function term() { let a = unary(); while (peek("*") || peek("/")) { const op = t[p++].k; a = { t: "bin", op, a, b: unary() }; } return a; }
  function unary() { if (peek("-")) { p++; return { t: "neg", a: unary() }; } return prim(); }
  function prim() {
    const tk = t[p++];
    if (!tk) throw new Error("The formula ends too early.");
    if (tk.k === "num") return { t: "num", v: tk.v };
    if (tk.k === "br") return { t: "ref", name: tk.v };
    if (tk.k === "(") { const e = expr(); eat(")"); return e; }
    if (tk.k === "id") {
      if (peek("(")) { p++; const args = []; if (!peek(")")) { args.push(expr()); while (peek(",")) { p++; args.push(expr()); } } eat(")"); return { t: "call", f: tk.v.toUpperCase(), args }; }
      if (peek("br")) return { t: "tcol", table: tk.v, col: t[p++].v };
      return { t: "id", name: tk.v };
    }
    throw new Error(`Something is missing before "${tk.k}".`);
  }
  const e = expr();
  if (p < t.length) throw new Error("There's something extra at the end of the formula.");
  return e;
}
const num = v => (v == null ? 0 : v);
function arith(op, a, b) {
  if (op === "+") return num(a) + num(b);
  if (op === "-") return num(a) - num(b);
  if (op === "*") return num(a) * num(b);
  if (b == null || b === 0) throw new Error("Dividing by zero. In DAX, use DIVIDE instead of /.");
  return num(a) / b;
}
function evalRow(n, r) {                       // Power Query custom column
  if (n.t === "num") return n.v;
  if (n.t === "ref") { if (!(n.name in r)) throw new Error(`There's no column called [${n.name}].`); const v = r[n.name]; if (v != null && typeof v !== "number") throw new Error(`[${n.name}] is text, so it can't be used in a sum.`); return v; }
  if (n.t === "neg") return -num(evalRow(n.a, r));
  if (n.t === "bin") { const a = evalRow(n.a, r), b = evalRow(n.b, r); if (a == null || b == null) return null; if (n.op === "/" && !b) return null; return arith(n.op, a, b); }
  throw new Error("Here, use column names in [ ], numbers and + − * /. For example: [Qty] * [UnitPrice]");
}
const checkTable = name => { if (name.toLowerCase() !== TABLE) throw new Error(`There's no table called ${name}. The table is ${TABLE}.`); };
const colOf = (n, rows) => {
  if (n.t !== "tcol") throw new Error("Give it a column, like " + TABLE + "[Revenue].");
  checkTable(n.table);
  if (!MODEL.cols.some(c => c.name === n.col)) throw new Error(`There's no column called [${n.col}]. Did you add it in Power Query and press Close & Apply?`);
  return rows.map(r => r[n.col]).filter(v => v != null);
};
function evalDax(n, ctx, depth = 0) {
  if (depth > 20) throw new Error("A measure uses itself.");
  if (n.t === "num") return n.v;
  if (n.t === "neg") return -num(evalDax(n.a, ctx, depth));
  if (n.t === "bin") return arith(n.op, evalDax(n.a, ctx, depth), evalDax(n.b, ctx, depth));
  if (n.t === "ref") {
    const m = S.measures.find(m => m.name.toLowerCase() === n.name.toLowerCase());
    if (m) return evalDax(parse(m.expr), { rows: ctx.row ? [ctx.row] : ctx.rows }, depth + 1);
    if (ctx.row && n.name in ctx.row) return ctx.row[n.name];
    throw new Error(`There's no measure called [${n.name}]. For a column, write ${TABLE}[${n.name}].`);
  }
  if (n.t === "tcol") {
    if (ctx.row) { checkTable(n.table); return ctx.row[n.col]; }
    throw new Error(`A column on its own isn't one number. Wrap it in a function: SUM(${TABLE}[${n.col}]).`);
  }
  if (n.t === "id") throw new Error(`"${n.name}" on its own doesn't mean anything here.`);
  const a = n.args, need = k => { if (a.length < k) throw new Error(`${n.f} needs ${k} thing${k > 1 ? "s" : ""} inside the brackets.`); };
  const agg = { SUM: v => v.length ? v.reduce((x, y) => x + y, 0) : null, AVERAGE: v => v.length ? v.reduce((x, y) => x + y, 0) / v.length : null,
    MIN: v => v.length ? Math.min(...v) : null, MAX: v => v.length ? Math.max(...v) : null, COUNT: v => v.length || null, DISTINCTCOUNT: v => new Set(v).size || null };
  if (agg[n.f]) {
    need(1); const vals = colOf(a[0], ctx.row ? [ctx.row] : ctx.rows);
    if (n.f !== "COUNT" && n.f !== "DISTINCTCOUNT" && vals.some(v => typeof v !== "number")) throw new Error(`${n.f} needs a column of numbers; [${a[0].col}] is text. Try COUNT or DISTINCTCOUNT.`);
    return agg[n.f](vals);
  }
  if (n.f === "COUNTROWS") { need(1); if (a[0].t !== "id") throw new Error("COUNTROWS needs the table name: COUNTROWS(" + TABLE + ")"); checkTable(a[0].name); return ctx.rows.length || null; }
  if (/^(SUMX|AVERAGEX|MINX|MAXX)$/.test(n.f)) {
    need(2); if (a[0].t !== "id") throw new Error(`${n.f} needs the table name first: ${n.f}(${TABLE}, [Qty] * [UnitPrice])`); checkTable(a[0].name);
    const vals = ctx.rows.map(r => evalDax(a[1], { rows: [r], row: r }, depth)).filter(v => v != null);
    return agg[n.f.slice(0, -1)](vals);
  }
  if (n.f === "DIVIDE") { need(2); const x = evalDax(a[0], ctx, depth), y = evalDax(a[1], ctx, depth); return !y ? (a[2] ? evalDax(a[2], ctx, depth) : null) : num(x) / y; }
  if (n.f === "ROUND") { need(2); const x = evalDax(a[0], ctx, depth), d = evalDax(a[1], ctx, depth); return x == null ? null : Math.round(x * 10 ** d) / 10 ** d; }
  if (n.f === "ABS") { need(1); const x = evalDax(a[0], ctx, depth); return x == null ? null : Math.abs(x); }
  throw new Error(`This playground knows SUM, AVERAGE, MIN, MAX, COUNT, DISTINCTCOUNT, COUNTROWS, SUMX, AVERAGEX, DIVIDE, ROUND and ABS. Real Power BI knows ${n.f} and hundreds more.`);
}
function measureValue(name, rows) {
  const m = S.measures.find(m => m.name === name);
  try { return evalDax(parse(m.expr), { rows }); } catch (e) { return { error: e.message }; }
}

// ---------------- Formatting ----------------
function fmt(v, f, short) {
  if (v && v.error) return "⚠";
  if (v == null) return "(Blank)";
  if (f === "percent") return (v * 100).toFixed(2) + "%";
  if (short && Math.abs(v) >= 1000) return Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2) + "M" : (v / 1000).toFixed(2) + "K";
  if (f === "decimal") return v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return Number.isInteger(v) || f === "whole" ? Math.round(v).toLocaleString("en-IN") : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

// ---------------- Visual helpers ----------------
const VIS = {
  card:   { name: "Card", icon: "🔢", wells: [{ key: "fields", label: "Fields", max: 1, accepts: "value" }] },
  bar:    { name: "Clustered bar chart", icon: "📊", wells: [{ key: "axis", label: "Y-axis", max: 1, accepts: "category" }, { key: "values", label: "X-axis", max: 1, accepts: "value" }] },
  line:   { name: "Line chart", icon: "📈", wells: [{ key: "axis", label: "X-axis", max: 1, accepts: "category" }, { key: "values", label: "Y-axis", max: 1, accepts: "value" }] },
  table:  { name: "Table", icon: "▦", wells: [{ key: "cols", label: "Columns", max: 6, accepts: "any" }] },
  slicer: { name: "Slicer", icon: "🔘", wells: [{ key: "field", label: "Field", max: 1, accepts: "category" }] },
};
const itemLabel = it => it.kind === "measure" ? it.name : (it.agg === "sum" ? "Sum of " : it.agg === "count" ? "Count of " : "") + it.name;
const groupKey = (col, r) => { const v = r[col]; if (v == null) return "(Blank)"; if (col === "Date" && typeof v === "string") return MONTHS[+v.slice(5, 7) - 1] || v; return v; };
const sortKeys = (col, keys) => col === "Date" ? keys.sort((a, b) => MONTHS.indexOf(a) - MONTHS.indexOf(b)) : keys.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
function valueOf(it, rows) {
  if (it.kind === "measure") return measureValue(it.name, rows);
  const vals = rows.map(r => r[it.name]).filter(v => v != null);
  if (it.agg === "count") return vals.length || null;
  return vals.length ? vals.reduce((a, b) => a + num(b), 0) : null;
}
const fmtOf = it => it.kind === "measure" ? (S.measures.find(m => m.name === it.name) || {}).fmt : "auto";
function rowsFor(v) {
  let rows = MODEL.rows;
  for (const o of S.visuals) {
    if (o.id === v.id) continue;
    if (o.type === "slicer" && o.pick != null && o.wells.field && o.wells.field[0]) { const c = o.wells.field[0].name; rows = rows.filter(r => String(groupKey(c, r)) === String(o.pick)); }
  }
  if (S.xf && S.xf.from !== v.id) rows = rows.filter(r => String(groupKey(S.xf.col, r)) === String(S.xf.val));
  return rows;
}
function groups(col, rows) { const m = new Map(); rows.forEach(r => { const k = groupKey(col, r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; }

// ---------------- Rendering ----------------
function render() {
  if (!RAW) return;
  MODEL = S.loaded ? run(S.applied) : null;
  if (S.selected && !S.visuals.some(v => v.id === S.selected)) S.selected = null;
  root.innerHTML = S.view === "pq" ? pqView() : reportView();
  bind();
  save();
}

function ribbon(buttons) { return `<div class="pg-ribbon">${buttons.join("")}</div>`; }
const rb = (act, icon, label, extra = "") => `<button type="button" class="rb" data-act="${act}" ${extra}><span class="ri">${icon}</span>${label}</button>`;

function tasksPanel() {
  const T = tasks(), done = T.filter(t => t.ok).length, next = T.find(t => !t.ok);
  return `<aside class="pg-tasks"><h3>Your tasks <span class="pg-count">${done}/${T.length}</span></h3>
    <ol>${T.map(t => `<li class="${t.ok ? "ok" : t === next ? "next" : ""}"><span class="tick">${t.ok ? "✓" : ""}</span><span>${t.label}${t === next ? `<small>${t.hint}</small>` : ""}</span></li>`).join("")}</ol>
    ${done === T.length ? '<p class="pg-done">🎉 All done! You built a real report: cleaned data, measures and linked visuals. Try your own questions now.</p>' : ""}
    <button type="button" class="pg-small" data-act="restart">↺ Start over</button></aside>`;
}

function reportView() {
  const canvas = !S.loaded
    ? `<div class="pg-empty"><p class="big">Add data to your report</p><p>Start with the café's sales file.</p><button type="button" class="primary" data-act="getdata">📥 Get data → Text/CSV</button></div>`
    : S.visuals.length ? `<div class="pg-canvas-grid">${S.visuals.map(visualHTML).join("")}</div>`
    : `<div class="pg-empty"><p class="big">Build visuals with your data</p><p>Pick a visual on the right, then click or drag fields into it.</p></div>`;
  const sel = S.visuals.find(v => v.id === S.selected);
  return `${ribbon([rb("getdata", "📥", "Get data"), rb("transform", "🧹", "Transform data"), rb("measure", "ƒx", "New measure"), S.xf ? rb("clearxf", "✕", "Clear selection") : ""])}
    <div class="pg-main">${tasksPanel()}
      <section class="pg-canvas" aria-label="Report canvas">${canvas}</section>
      <aside class="pg-side">
        <div class="pg-pane"><h3>Visualizations</h3>
          <div class="pg-vis-btns">${Object.entries(VIS).map(([k, d]) => `<button type="button" class="vb${sel && sel.type === k ? " on" : ""}" data-add="${k}" title="${d.name}"><span>${d.icon}</span><small>${d.name.replace("Clustered ", "")}</small></button>`).join("")}</div>
          ${sel ? wellsHTML(sel) : `<p class="pg-hint">${S.loaded ? "Click a visual to add it to the page." : "Load data first."}</p>`}
        </div>
        <div class="pg-pane"><h3>Data</h3>${dataPane()}</div>
      </aside></div>`;
}

function dataPane() {
  if (!MODEL) return `<p class="pg-hint">No data yet.</p>`;
  const cols = MODEL.cols.map(c => {
    const t = colType(MODEL.cols, c.name);
    return `<li class="field" draggable="true" data-field="col" data-name="${esc(c.name)}" tabindex="0"><span class="ft">${t === "num" ? "Σ" : t === "date" ? "📅" : "Aa"}</span>${esc(c.name)}</li>`;
  }).join("");
  const ms = S.measures.map(m => `<li class="field m" draggable="true" data-field="measure" data-name="${esc(m.name)}" tabindex="0"><span class="ft">ƒx</span>${esc(m.name)}<button type="button" class="ed" data-edit="${esc(m.name)}" title="Edit this measure">✎</button></li>`).join("");
  return `<div class="pg-table-name">▾ ${TABLE}</div><ul class="pg-fields">${ms}${cols}</ul>
    <p class="pg-hint">Drag a field onto a visual or a box above, or click it to add it to the selected visual.</p>`;
}

function wellsHTML(v) {
  return `<div class="pg-wells"><div class="pg-wells-title">${VIS[v.type].icon} ${VIS[v.type].name}</div>${VIS[v.type].wells.map(w => {
    const items = v.wells[w.key] || [];
    return `<div class="well" data-well="${w.key}"><div class="wl">${w.label}</div>
      ${items.map((it, i) => `<span class="chip">${esc(itemLabel(it))}${it.kind === "col" && colType(MODEL.cols, it.name) === "num" && w.accepts !== "category" ? `<button type="button" class="agg" data-agg="${w.key}:${i}" title="Sum or Count">▾</button>` : ""}<button type="button" class="x" data-unwell="${w.key}:${i}" aria-label="Remove">✕</button></span>`).join("")}
      ${items.length < w.max ? `<span class="drop">Add data fields here</span>` : ""}</div>`;
  }).join("")}</div>`;
}

function visualHTML(v) {
  const sel = v.id === S.selected ? " sel" : "";
  return `<figure class="pg-vis ${v.type}${sel}" data-vid="${v.id}" tabindex="0"><button type="button" class="vx" data-del="${v.id}" aria-label="Remove this visual">✕</button>${visualBody(v)}</figure>`;
}
function visualBody(v) {
  const W = v.wells, rows = rowsFor(v);
  const empty = msg => `<div class="pg-vempty">${VIS[v.type].icon}<span>${msg}</span></div>`;
  if (v.type === "card") {
    const it = (W.fields || [])[0]; if (!it) return empty("Card: add a value");
    const val = valueOf(it, rows);
    return `<div class="pg-card"><b>${fmt(val, fmtOf(it), true)}</b><span>${esc(itemLabel(it))}</span>${val && val.error ? `<small class="err">${esc(val.error)}</small>` : ""}</div>`;
  }
  if (v.type === "slicer") {
    const it = (W.field || [])[0]; if (!it) return empty("Slicer: add a field");
    const keys = sortKeys(it.name, [...groups(it.name, MODEL.rows).keys()]);
    return `<figcaption>${esc(it.name)}</figcaption><div class="pg-slicer">${["All", ...keys].map(k => `<button type="button" data-pick="${esc(k)}" aria-pressed="${(v.pick == null ? "All" : String(v.pick)) === String(k)}">${esc(k)}</button>`).join("")}</div>`;
  }
  if (v.type === "table") {
    const items = W.cols || []; if (!items.length) return empty("Table: add columns");
    const cats = items.filter(it => it.kind === "col" && !(colType(MODEL.cols, it.name) === "num" && it.agg)), vals = items.filter(it => !cats.includes(it));
    let lines;
    if (!cats.length) lines = [vals.map(it => fmt(valueOf(it, rows), fmtOf(it)))];
    else {
      const m = new Map(); rows.forEach(r => { const k = cats.map(c => groupKey(c.name, r)).join("\u0001"); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
      lines = [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).slice(0, 60).map(([k, rs]) => [...k.split("\u0001").map(esc), ...vals.map(it => fmt(valueOf(it, rs), fmtOf(it)))]);
    }
    const head = [...cats, ...vals].map(it => `<th>${esc(itemLabel(it))}</th>`).join("");
    const total = cats.length && vals.length ? `<tr class="tot"><td colspan="${cats.length}">Total</td>${vals.map(it => `<td>${fmt(valueOf(it, rows), fmtOf(it))}</td>`).join("")}</tr>` : "";
    return `<div class="pg-tbl"><table><thead><tr>${head}</tr></thead><tbody>${lines.map(l => `<tr>${l.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}${total}</tbody></table></div>`;
  }
  // bar and line
  const ax = (W.axis || [])[0], it = (W.values || [])[0];
  if (!ax || !it) return empty(`${VIS[v.type].name}: add ${!ax ? VIS[v.type].wells[0].label : VIS[v.type].wells[1].label}`);
  const g = groups(ax.name, rows);
  let keys = [...g.keys()];
  const vals = new Map(keys.map(k => [k, valueOf(it, g.get(k))]));
  const bad = [...vals.values()].find(x => x && x.error);
  if (bad) return `<figcaption>${esc(itemLabel(it))} by ${esc(ax.name)}</figcaption><p class="err">${esc(bad.error)}</p>`;
  const f = fmtOf(it), cap = `<figcaption>${esc(itemLabel(it))} by ${esc(ax.name)}</figcaption>`;
  if (v.type === "bar") {
    keys = ax.name === "Date" ? sortKeys("Date", keys) : keys.sort((a, b) => num(vals.get(b)) - num(vals.get(a)));
    keys = keys.slice(0, 12);
    const max = Math.max(...keys.map(k => num(vals.get(k))), 1), H = 18 + keys.length * 28, lx = 92, bw = 360;
    const own = S.xf && S.xf.from === v.id;
    return cap + `<svg ${svgNS} viewBox="0 0 ${bw} ${H}" class="pg-svg">${keys.map((k, i) => {
      const w = Math.max(num(vals.get(k)) / max * (bw - lx - 62), 1), y = 8 + i * 28, dim = own && String(S.xf.val) !== String(k);
      return `<g class="pbar${dim ? " dim" : ""}" data-bar="${esc(k)}"><text x="${lx - 6}" y="${y + 15}" text-anchor="end" class="tk">${esc(String(k).slice(0, 13))}</text><rect x="${lx}" y="${y}" width="${w}" height="20" rx="2"></rect><text x="${lx + w + 5}" y="${y + 15}" class="vl">${fmt(vals.get(k), f, true)}</text><rect class="hit" x="0" y="${y - 3}" width="${bw}" height="26"></rect></g>`;
    }).join("")}</svg>`;
  }
  keys = sortKeys(ax.name, keys).slice(0, 40);
  const vs = keys.map(k => num(vals.get(k))), max = Math.max(...vs, 1), W2 = 360, H2 = 170, L = 46, R = 12, T = 10, B = 26;
  const X = i => L + (keys.length > 1 ? i * (W2 - L - R) / (keys.length - 1) : (W2 - L - R) / 2), Y = val => T + (1 - val / max) * (H2 - T - B);
  const own = S.xf && S.xf.from === v.id;
  return cap + `<svg ${svgNS} viewBox="0 0 ${W2} ${H2}" class="pg-svg">${[0, 0.5, 1].map(q => `<line x1="${L}" x2="${W2 - R}" y1="${Y(max * q)}" y2="${Y(max * q)}" class="gl"></line><text x="${L - 5}" y="${Y(max * q) + 4}" text-anchor="end" class="tk">${fmt(max * q, f, true)}</text>`).join("")}
    <polyline points="${keys.map((k, i) => `${X(i).toFixed(1)},${Y(vs[i]).toFixed(1)}`).join(" ")}" class="ln"></polyline>
    ${keys.map((k, i) => `<g class="ppt${own && String(S.xf.val) !== String(k) ? " dim" : ""}" data-bar="${esc(k)}"><circle cx="${X(i)}" cy="${Y(vs[i])}" r="4.5"><title>${esc(k)}: ${fmt(vals.get(k), f)}</title></circle><circle class="hit" cx="${X(i)}" cy="${Y(vs[i])}" r="12"></circle>${keys.length <= 12 ? `<text x="${X(i)}" y="${H2 - 8}" text-anchor="middle" class="tk">${esc(String(k).slice(0, 6))}</text>` : ""}</g>`).join("")}</svg>`;
}

// ---------------- Power Query view ----------------
function pqView() {
  const R = run(S.draft), sel = S.pqCol;
  const show = R.rows.slice(0, 40);
  const head = R.cols.map(c => `<th class="${c.name === sel ? "sel" : ""}" data-col="${esc(c.name)}" tabindex="0"><span class="ft">${colType(R.cols, c.name) === "num" ? "1²³" : colType(R.cols, c.name) === "date" ? "📅" : "ABC"}</span>${esc(c.name)}<button type="button" class="dd" data-dd="${esc(c.name)}" aria-label="Show the values in ${esc(c.name)}">▾</button></th>`).join("");
  const body = show.map(r => `<tr>${R.cols.map(c => { const v = r[c.name]; return `<td class="${c.name === sel ? "sel" : ""}${v == null ? " nul" : ""}">${v == null ? "null" : typeof v === "string" && v !== v.trim() ? esc(v.trimEnd()) + '<span class="sp">·</span>' : esc(v)}</td>`; }).join("")}</tr>`).join("");
  const steps = ["Source", "Promoted Headers", "Changed Type"].map(s => `<li class="auto">${s}</li>`).join("")
    + S.draft.map((st, i) => `<li>${esc(STEP_NAME(st))}${st.col ? ` <small>(${esc(st.col)})</small>` : ""}<button type="button" class="x" data-unstep="${i}" title="Delete this step">✕</button></li>`).join("");
  return `${ribbon([rb("closeapply", "✅", "Close &amp; Apply", 'data-primary="1"'), rb("blank", "🧽", "Remove Blank Rows"), rb("dedup", "👯", "Remove Duplicates"),
      rb("trim", "✂️", "Trim"), rb("proper", "Aa", "Capitalize Each Word"), rb("custom", "➕", "Custom Column"), rb("remove", "🗑️", "Remove Column")])}
    <div class="pg-main pq">${tasksPanel()}
      <section class="pg-pq"><div class="pg-pq-top"><b>Power Query Editor</b> <span>${R.cols.length} columns, ${R.rows.length.toLocaleString("en-IN")} rows${R.rows.length > 40 ? " (showing the first 40)" : ""}</span>
        ${sel ? `<span class="pg-selcol">Selected column: <b>${esc(sel)}</b></span>` : `<span class="pg-selcol">Click a column header to select it.</span>`}</div>
        ${R.error ? `<p class="err">The step "${esc(STEP_NAME(R.error.step))}" has an error: ${esc(R.error.msg)}</p>` : ""}
        <div class="pg-pq-grid"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div></section>
      <aside class="pg-side pq"><div class="pg-pane"><h3>Applied steps</h3><ol class="pg-steps">${steps}</ol>
        <p class="pg-hint">Each button you press adds a step. ✕ deletes one; the steps after it run again.</p></div></aside></div>`;
}

// ---------------- Tasks ----------------
function tasks() {
  const st = t => S.applied.some(s => s.type === t) || S.draft.some(s => s.type === t);
  let outlets = null, rev = false, pro = false, total = null, pct = null, profitOk = null;
  const M = S.loaded ? MODEL || run(S.applied) : null;
  const D = run(S.draft);
  const count = R => new Set(R.rows.map(r => r.Outlet).filter(v => v != null)).size;
  outlets = M ? Math.min(count(D), count(M)) : count(D);
  const custom = (R, f) => R.cols.some(c => c.num && !HEAD.includes(c.name) && R.rows.length && R.rows.every(r => r.Qty == null || r[c.name] === f(r)));
  rev = custom(D, r => r.Qty * r.UnitPrice) || (M && custom(M, r => r.Qty * r.UnitPrice));
  pro = custom(D, r => r.Qty * (r.UnitPrice - r.UnitCost)) || (M && custom(M, r => r.Qty * (r.UnitPrice - r.UnitCost)));
  const cleanApplied = M && S.applied.some(s => s.type === "blank") && S.applied.some(s => s.type === "dedup") && new Set(M.rows.map(r => r.Outlet)).size === 3
    && custom(M, r => r.Qty * r.UnitPrice) && custom(M, r => r.Qty * (r.UnitPrice - r.UnitCost));
  if (M) for (const m of S.measures) {
    let v; try { v = evalDax(parse(m.expr), { rows: M.rows }); } catch (e) { continue; }
    if (v != null && Math.abs(v - 309810) < 0.5) total = true;
    if (v != null && Math.abs(v - 200592) < 0.5) profitOk = true;
    if (v != null && Math.abs(v - 200592 / 309810) < 0.0005) pct = m;
  }
  const has = (type, key, pred) => S.visuals.some(v => v.type === type && (v.wells[key] || []).some(pred));
  const isTotal = it => { if (!M) return false; const v = valueOf(it, M.rows); return v != null && !v.error && Math.abs(v - 309810) < 0.5; };
  return [
    { label: "Get data, then press <b>Transform Data</b>", hint: "Get data → Text/CSV. In the preview, press Transform Data (not Load).", ok: S.openedPQ },
    { label: "Remove blank rows", hint: "In Power Query: Remove Blank Rows.", ok: st("blank") },
    { label: "Remove duplicate orders", hint: "Click the OrderID header, then Remove Duplicates.", ok: S.draft.concat(S.applied).some(s => s.type === "dedup" && s.col === "OrderID") },
    { label: "Fix the outlet names (just 3 left)", hint: `Outlet now has ${outlets} names. Select Outlet, then Trim, then Capitalize Each Word. Check with ▾.`, ok: outlets === 3 },
    { label: "Add a <b>Revenue</b> column", hint: "Custom Column: [Qty] * [UnitPrice]", ok: rev },
    { label: "Add a <b>Profit</b> column", hint: "Custom Column: [Qty] * ([UnitPrice] - [UnitCost])", ok: pro },
    { label: "Close &amp; Apply", hint: "Press Close & Apply, top left in Power Query.", ok: !!cleanApplied },
    { label: "Measure: <b>Total Sales</b> (₹3,09,810)", hint: `New measure: Total Sales = SUM(${TABLE}[Revenue])`, ok: !!total },
    { label: "Measures: <b>Total Profit</b> and <b>Profit %</b>", hint: `Total Profit = SUM(${TABLE}[Profit]), then Profit % = DIVIDE([Total Profit], [Total Sales]), format %.`, ok: !!profitOk && !!pct && pct.fmt === "percent" },
    { label: "A <b>card</b> showing Total Sales", hint: "Click the Card visual, then click Total Sales in the Data pane.", ok: has("card", "fields", isTotal) },
    { label: "A <b>bar chart</b> of sales by Outlet", hint: "Clustered bar chart: Outlet → Y-axis, Total Sales → X-axis.", ok: S.visuals.some(v => v.type === "bar" && (v.wells.axis || [])[0]?.name === "Outlet" && (v.wells.values || []).some(isTotal)) },
    { label: "A <b>line chart</b> of sales by month", hint: "Line chart: Date → X-axis, Total Sales → Y-axis.", ok: S.visuals.some(v => v.type === "line" && (v.wells.axis || [])[0]?.name === "Date" && (v.wells.values || []).some(isTotal)) },
    { label: "A <b>slicer</b> for Category", hint: "Slicer: drag Category into Field.", ok: has("slicer", "field", it => it.name === "Category") },
    { label: "Click a bar, and watch the other visuals change", hint: "Click Campus in your bar chart.", ok: S.clickedBar },
  ];
}

// ---------------- Dialogs ----------------
function openModal(html, onBind) {
  closeModal();
  modal = document.createElement("div"); modal.className = "pg-modal";
  modal.innerHTML = `<div class="pg-dialog" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", e => { if (e.target === modal) closeModal(); });
  onBind(modal);
  const f = modal.querySelector("input, button.primary"); if (f) f.focus();
}
function closeModal() { if (modal) { modal.remove(); modal = null; } }
function closePopup() { if (popup) { popup.remove(); popup = null; } }

function getDataDialog() {
  const prev = RAW.slice(0, 8);
  openModal(`<h3>corner_cafe_sales.csv</h3><p class="pg-hint">File origin: 65001 Unicode (UTF-8) · Delimiter: Comma · ${RAW.length.toLocaleString("en-IN")} rows</p>
    <div class="pg-tbl"><table><thead><tr>${HEAD.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${prev.map(r => `<tr>${HEAD.map(h => `<td>${esc(r[h] == null ? "" : r[h])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <div class="pg-dbtns"><button type="button" data-d="load">Load</button><button type="button" class="primary" data-d="transform">Transform Data</button><button type="button" data-d="cancel">Cancel</button></div>`, m => {
    m.querySelector('[data-d="cancel"]').onclick = closeModal;
    m.querySelector('[data-d="load"]').onclick = () => { S.loaded = true; S.applied = S.draft.slice(); closeModal(); S.view = "report"; render(); toast("Loaded without cleaning. Look at the Outlet names in a table… then try Transform data."); };
    m.querySelector('[data-d="transform"]').onclick = () => { S.openedPQ = true; closeModal(); S.view = "pq"; render(); };
  });
}

function customDialog() {
  const R = run(S.draft);
  openModal(`<h3>Custom Column</h3>
    <label class="pg-lbl">New column name<input id="ccName" value="Revenue" autocomplete="off"></label>
    <label class="pg-lbl">Custom column formula<input id="ccF" class="mono" value="[Qty] * [UnitPrice]" autocomplete="off" spellcheck="false"></label>
    <div class="pg-hint">Available columns (click to insert): ${R.cols.map(c => `<button type="button" class="chipbtn" data-ins="[${esc(c.name)}]">${esc(c.name)}</button>`).join(" ")}</div>
    <p class="err" id="ccErr"></p>
    <div class="pg-dbtns"><button type="button" class="primary" data-d="ok">OK</button><button type="button" data-d="cancel">Cancel</button></div>`, m => {
    const f = m.querySelector("#ccF");
    m.querySelectorAll("[data-ins]").forEach(b => b.onclick = () => { f.value += (f.value && !/\s$/.test(f.value) ? " " : "") + b.dataset.ins; f.focus(); });
    m.querySelector('[data-d="cancel"]').onclick = closeModal;
    const ok = () => {
      const name = m.querySelector("#ccName").value.trim(), formula = f.value.trim(), err = m.querySelector("#ccErr");
      if (!name) { err.textContent = "Give the column a name."; return; }
      if (R.cols.some(c => c.name.toLowerCase() === name.toLowerCase())) { err.textContent = `There's already a column called ${name}.`; return; }
      try { const ast = parse(formula); R.rows.slice(0, 50).forEach(r => evalRow(ast, r)); } catch (e) { err.textContent = e.message; return; }
      S.draft.push({ type: "custom", name, formula }); closeModal(); render();
    };
    m.querySelector('[data-d="ok"]').onclick = ok;
    m.querySelectorAll("input").forEach(i => i.onkeydown = e => { if (e.key === "Enter") ok(); });
  });
}

function measureDialog(editName) {
  const m0 = editName ? S.measures.find(m => m.name === editName) : null;
  const start = m0 ? `${m0.name} = ${m0.expr}` : "Measure = ";
  const tip = S.measures.length === 0 ? `Total Sales = SUM(${TABLE}[Revenue])` : S.measures.length === 1 ? `Total Profit = SUM(${TABLE}[Profit])` : "Profit % = DIVIDE([Total Profit], [Total Sales])";
  openModal(`<h3>${m0 ? "Edit measure" : "New measure"}</h3>
    <label class="pg-lbl">Formula bar<input id="mF" class="mono" value="${esc(start)}" autocomplete="off" spellcheck="false"></label>
    <p class="pg-hint">For example: <code>${esc(tip)}</code></p>
    <div class="pg-fmt"><span>Format:</span>${[["auto", "General"], ["whole", "Whole number"], ["decimal", "Decimal"], ["percent", "%"]].map(([k, l]) => `<button type="button" data-fmt="${k}" aria-pressed="${(m0 ? m0.fmt : "auto") === k}">${l}</button>`).join("")}</div>
    <p class="pg-preview" id="mP"></p><p class="err" id="mErr"></p>
    <div class="pg-dbtns"><button type="button" class="primary" data-d="ok">✓ ${m0 ? "Save" : "Create"}</button>${m0 ? '<button type="button" data-d="del">Delete measure</button>' : ""}<button type="button" data-d="cancel">Cancel</button></div>`, m => {
    let f = m0 ? m0.fmt : "auto";
    const input = m.querySelector("#mF"), err = m.querySelector("#mErr"), prev = m.querySelector("#mP");
    input.setSelectionRange(input.value.length, input.value.length);
    const split = () => { const s = input.value, i = s.indexOf("="); if (i < 1) throw new Error("Start with a name and =, like: Total Sales = SUM(…)"); const name = s.slice(0, i).trim(), expr = s.slice(i + 1).trim(); if (!expr) throw new Error("Write the formula after the ="); return { name, expr }; };
    const check = () => {
      err.textContent = ""; prev.textContent = "";
      try {
        const { name, expr } = split();
        if (S.measures.some(x => x.name.toLowerCase() === name.toLowerCase() && x !== m0) || MODEL.cols.some(c => c.name.toLowerCase() === name.toLowerCase())) throw new Error(`The name "${name}" is already used. Pick another.`);
        const saved = S.measures; S.measures = saved.filter(x => x !== m0).concat([{ name, expr, fmt: f }]);
        let v; try { v = evalDax(parse(expr), { rows: MODEL.rows }); } finally { S.measures = saved; }
        prev.textContent = "For all rows: " + fmt(v, f); return { name, expr };
      } catch (e) { err.textContent = e.message; return null; }
    };
    input.oninput = () => { err.textContent = ""; prev.textContent = ""; };
    m.querySelectorAll("[data-fmt]").forEach(b => b.onclick = () => { f = b.dataset.fmt; m.querySelectorAll("[data-fmt]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); check(); });
    m.querySelector('[data-d="cancel"]').onclick = closeModal;
    const del = m.querySelector('[data-d="del"]');
    if (del) del.onclick = () => { S.measures = S.measures.filter(x => x !== m0); S.visuals.forEach(v => Object.keys(v.wells).forEach(k => v.wells[k] = v.wells[k].filter(it => !(it.kind === "measure" && it.name === m0.name)))); closeModal(); render(); };
    const ok = () => {
      const r = check(); if (!r) return;
      if (m0) { const old = m0.name; Object.assign(m0, { name: r.name, expr: r.expr, fmt: f }); S.visuals.forEach(v => Object.values(v.wells).forEach(list => list.forEach(it => { if (it.kind === "measure" && it.name === old) it.name = r.name; }))); }
      else S.measures.push({ name: r.name, expr: r.expr, fmt: f });
      closeModal(); render();
    };
    m.querySelector('[data-d="ok"]').onclick = ok;
    input.onkeydown = e => { if (e.key === "Enter") ok(); };
  });
}

function valuesPopup(btn, col) {
  closePopup();
  const R = run(S.draft), counts = new Map();
  R.rows.forEach(r => { const k = r[col] == null ? "null" : String(r[col]); counts.set(k, (counts.get(k) || 0) + 1); });
  const keys = [...counts.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  popup = document.createElement("div"); popup.className = "pg-pop";
  popup.innerHTML = `<b>${esc(col)}</b>: ${keys.length > 25 ? keys.length + " different values (first 25)" : keys.length + " different value" + (keys.length > 1 ? "s" : "")}
    <ul>${keys.slice(0, 25).map(k => `<li><span>${k.endsWith(" ") ? esc(k.trimEnd()) + '<span class="sp">·</span>' : esc(k)}</span><small>${counts.get(k)}</small></li>`).join("")}</ul>`;
  document.body.appendChild(popup);
  const r = btn.getBoundingClientRect();
  popup.style.left = Math.min(r.left + scrollX, scrollX + innerWidth - popup.offsetWidth - 10) + "px"; popup.style.top = r.bottom + scrollY + 4 + "px";
}

let toastTimer = null;
function toast(msg) {
  let t = document.querySelector(".pg-toast"); if (!t) { t = document.createElement("div"); t.className = "pg-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 4200);
}

// ---------------- Actions ----------------
function addStep(type) {
  if (type === "blank") { S.draft.push({ type }); return render(); }
  if (!S.pqCol) return toast("First click a column header to select it (for example OrderID or Outlet).");
  if ((type === "trim" || type === "proper") && colType(run(S.draft).cols, S.pqCol) !== "text") return toast(`${S.pqCol} isn't text, so there's nothing to ${type === "trim" ? "trim" : "capitalize"}. Pick a text column like Outlet.`);
  S.draft.push({ type, col: S.pqCol });
  if (type === "remove") S.pqCol = null;
  render();
}
function itemFor(kind, name) {
  if (kind === "measure") return { kind: "measure", name };
  return { kind: "col", name, agg: colType(MODEL.cols, name) === "num" ? "sum" : null };
}
function accepts(w, item) {
  if (w.accepts === "any") return true;
  if (w.accepts === "category") return item.kind === "col";
  return true;
}
function putInWell(v, key, item) {
  const w = VIS[v.type].wells.find(x => x.key === key);
  if (!accepts(w, item)) { toast(`${w.label} takes a column, not a measure.`); return false; }
  let it = Object.assign({}, item);
  if (w.accepts === "category" && it.kind === "col") it.agg = null;
  if (w.accepts === "value" && it.kind === "col" && !it.agg) it.agg = colType(MODEL.cols, it.name) === "num" ? "sum" : "count";
  const list = v.wells[key] = v.wells[key] || [];
  if (list.length >= w.max) list.splice(0, list.length);
  list.push(it); v.pick = key === "field" ? null : v.pick;
  return true;
}
function autoPlace(v, item) {
  const ws = VIS[v.type].wells;
  const prefer = item.kind === "measure" || (item.kind === "col" && colType(MODEL.cols, item.name) === "num" && v.type !== "slicer")
    ? ws.filter(w => w.accepts !== "category") : ws.filter(w => w.accepts !== "value");
  const target = prefer.find(w => (v.wells[w.key] || []).length < w.max) || prefer[0] || ws.find(w => accepts(w, item));
  if (!target) return toast("That field doesn't fit this visual.");
  if (putInWell(v, target.key, item)) { S.selected = v.id; render(); }
}
function act(a) {
  closePopup();
  if (a === "getdata") return getDataDialog();
  if (a === "transform") { if (!S.loaded && !S.openedPQ) return getDataDialog(); S.openedPQ = true; S.draft = S.applied.slice(); S.view = "pq"; return render(); }
  if (a === "measure") { if (!S.loaded) return toast("Load the data first: Get data."); return measureDialog(); }
  if (a === "clearxf") { S.xf = null; return render(); }
  if (a === "restart") { if (confirmRestart()) { S = fresh(); render(); } return; }
  if (a === "closeapply") {
    const R = run(S.draft); if (R.error) return toast("Fix the step with an error first.");
    S.applied = S.draft.slice(); S.loaded = true; S.view = "report";
    const names = new Set(R.cols.map(c => c.name));
    S.visuals.forEach(v => Object.keys(v.wells).forEach(k => v.wells[k] = v.wells[k].filter(it => it.kind === "measure" || names.has(it.name))));
    S.xf = null; render(); return toast(`Loaded ${R.rows.length.toLocaleString("en-IN")} rows into the report.`);
  }
  if (a === "custom") return customDialog();
  if (["blank", "dedup", "trim", "proper", "remove"].includes(a)) return addStep(a);
}
// The restart button asks once, inline, instead of a browser dialog
let restartArmed = false;
function confirmRestart() {
  if (restartArmed) { restartArmed = false; return true; }
  restartArmed = true; toast("Press ↺ Start over again to clear everything."); setTimeout(() => restartArmed = false, 4000); return false;
}

function bind() {
  root.querySelectorAll("[data-act]").forEach(b => b.onclick = () => act(b.dataset.act));
  // Power Query
  root.querySelectorAll("th[data-col]").forEach(th => th.onclick = e => { if (e.target.closest(".dd")) return; S.pqCol = th.dataset.col; render(); });
  root.querySelectorAll("[data-dd]").forEach(b => b.onclick = e => { e.stopPropagation(); valuesPopup(b, b.dataset.dd); });
  root.querySelectorAll("[data-unstep]").forEach(b => b.onclick = () => { S.draft.splice(+b.dataset.unstep, 1); render(); });
  // Visualizations
  root.querySelectorAll("[data-add]").forEach(b => b.onclick = () => {
    if (!S.loaded) return toast("Load the data first: Get data.");
    const sel = S.visuals.find(v => v.id === S.selected);
    if (sel && Object.values(sel.wells).every(l => !l.length)) { sel.type = b.dataset.add; sel.wells = {}; return render(); }   // like Power BI: change an empty visual's type
    const v = { id: S.nextId++, type: b.dataset.add, wells: {}, pick: null }; S.visuals.push(v); S.selected = v.id; render();
  });
  root.querySelectorAll(".pg-vis").forEach(f => {
    f.onclick = e => { if (e.target.closest("[data-del],[data-bar],[data-pick]")) return; if (S.selected !== +f.dataset.vid) { S.selected = +f.dataset.vid; render(); } };
    f.ondragover = e => { e.preventDefault(); f.classList.add("over"); };
    f.ondragleave = () => f.classList.remove("over");
    f.ondrop = e => { e.preventDefault(); const d = drag(e); if (!d) return; S.selected = +f.dataset.vid; autoPlace(S.visuals.find(v => v.id === +f.dataset.vid), itemFor(d.kind, d.name)); };
  });
  root.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { const id = +b.dataset.del; S.visuals = S.visuals.filter(v => v.id !== id); if (S.xf && S.xf.from === id) S.xf = null; render(); });
  root.querySelectorAll("[data-bar]").forEach(g => g.onclick = () => {
    const f = g.closest(".pg-vis"), v = S.visuals.find(x => x.id === +f.dataset.vid), col = v.wells.axis[0].name, val = g.dataset.bar;
    S.xf = S.xf && S.xf.from === v.id && String(S.xf.val) === val ? null : { from: v.id, col, val };
    if (S.xf) S.clickedBar = true; S.selected = v.id; render();
  });
  root.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => { const v = S.visuals.find(x => x.id === +b.closest(".pg-vis").dataset.vid); v.pick = b.dataset.pick === "All" ? null : b.dataset.pick; render(); });
  // Fields: click or drag
  root.querySelectorAll(".field").forEach(li => {
    li.ondragstart = e => { e.dataTransfer.setData("text/plain", JSON.stringify({ kind: li.dataset.field, name: li.dataset.name })); };
    const use = () => {
      const v = S.visuals.find(x => x.id === S.selected);
      if (!v) return toast("First pick a visual (Visualizations pane), then click a field to add it.");
      autoPlace(v, itemFor(li.dataset.field, li.dataset.name));
    };
    li.onclick = e => { if (e.target.closest("[data-edit]")) return; use(); };
    li.onkeydown = e => { if (e.key === "Enter") use(); };
  });
  root.querySelectorAll("[data-edit]").forEach(b => b.onclick = e => { e.stopPropagation(); measureDialog(b.dataset.edit); });
  root.querySelectorAll(".well").forEach(w => {
    w.ondragover = e => { e.preventDefault(); w.classList.add("over"); };
    w.ondragleave = () => w.classList.remove("over");
    w.ondrop = e => { e.preventDefault(); const d = drag(e); if (!d) return; const v = S.visuals.find(x => x.id === S.selected); if (putInWell(v, w.dataset.well, itemFor(d.kind, d.name))) render(); };
  });
  root.querySelectorAll("[data-unwell]").forEach(b => b.onclick = () => { const [k, i] = b.dataset.unwell.split(":"); const v = S.visuals.find(x => x.id === S.selected); v.wells[k].splice(+i, 1); if (S.xf && S.xf.from === v.id) S.xf = null; render(); });
  root.querySelectorAll("[data-agg]").forEach(b => b.onclick = () => { const [k, i] = b.dataset.agg.split(":"); const v = S.visuals.find(x => x.id === S.selected); const it = v.wells[k][+i]; it.agg = it.agg === "sum" ? "count" : "sum"; render(); });
}
const drag = e => { try { return JSON.parse(e.dataTransfer.getData("text/plain")); } catch (x) { return null; } };

document.addEventListener("click", e => { if (popup && !e.target.closest(".pg-pop,[data-dd]")) closePopup(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") { if (modal) closeModal(); else closePopup(); } });

// ---------------- Start ----------------
const src = (window.COURSE && COURSE.csv ? "../" + COURSE.csv : "../data/corner_cafe_sales.csv");
fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
  RAW = parseCSV(t);
  if (S.view === "start") S.view = "report";
  render();
}).catch(() => { root.innerHTML = `<p class="err">Couldn't load the sales file. Check your connection and reload the page.</p>`; });

// For testing from the console
window.PG = { state: () => S, tasks: () => tasks(), run: () => run(S.applied) };
})();
