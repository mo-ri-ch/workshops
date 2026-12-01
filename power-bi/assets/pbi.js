// pbi.js — this workshop's own activities. Each one runs only if its element is on the page.
// The sales numbers come from data.js (window.CAFE), the same data as data/corner_cafe_sales.csv after cleaning.

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const reset = (el, fn) => { if (typeof addReset === "function" && el) addReset(el, fn); };
const tour = (el, steps, id) => { if (typeof addTour === "function" && el) addTour(el, steps, { id }); };
const rs = v => "₹" + Math.round(v).toLocaleString("en-IN");
const k2 = v => (v / 1000).toFixed(2) + "K";                     // how a Power BI card shows it: 309.81K
const pc = v => (v * 100).toFixed(2) + "%";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

// Download links for the CSV
document.querySelectorAll("[data-csv]").forEach(a => {
  if (window.COURSE && COURSE.csv) a.href = (location.pathname.includes("/lessons/") ? "../" : "") + COURSE.csv;
});

// ---------- The data, and a measure that adds up only the selected rows ----------
const D = window.CAFE;
function totals(f = {}) {
  let sales = 0, profit = 0;
  if (!D) return { sales, profit };
  for (const [m, o, it, q] of D.rows) {
    if (f.outlet != null && o !== f.outlet) continue;
    if (f.cat != null && D.cat[it] !== f.cat) continue;
    if (f.month != null && m !== f.month) continue;
    sales += q * D.price[it]; profit += q * (D.price[it] - D.cost[it]);
  }
  return { sales, profit };
}

// ---------- A row of answer buttons for each question ----------
// items: [{ q, opts: [...], right: index, why: { index: "why it's wrong" }, yes: "why it's right" }]
function sorter(id, items) {
  const box = $(id); if (!box) return;
  const draw = () => {
    box.innerHTML = items.map((it, i) => `<div class="sort-row" data-i="${i}">
      <p class="q">${it.q}</p>
      <div class="seg">${it.opts.map((o, k) => `<button type="button" data-k="${k}">${esc(o)}</button>`).join("")}</div>
      <p class="fb" aria-live="polite"></p></div>`).join("");
    box.querySelectorAll(".sort-row").forEach(row => {
      const it = items[+row.dataset.i], fb = row.querySelector(".fb");
      row.querySelectorAll("button").forEach(b => b.onclick = () => {
        const k = +b.dataset.k;
        row.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        if (k === it.right) { fb.className = "fb good"; fb.innerHTML = "✓ " + (it.yes || "Right."); row.classList.add("done"); }
        else { fb.className = "fb bad"; fb.innerHTML = "Not quite. " + ((it.why && it.why[k]) || "Try another."); row.classList.remove("done"); }
      });
    });
  };
  draw();
  reset(box, draw);
}

sorter("kindsSort", [
  { q: "How many Brownies did we sell in March?", opts: ["What happened", "Why", "What will happen", "What to do"], right: 0,
    why: { 1: "It asks for a count from the past, not a reason.", 2: "March is already over.", 3: "It doesn't ask for a decision." }, yes: "A count of the past." },
  { q: "Why does Station keep more of each rupee than Campus?", opts: ["What happened", "Why", "What will happen", "What to do"], right: 1,
    why: { 0: "It asks for a reason, not just a number.", 2: "It's about the past, not the future.", 3: "It doesn't ask for a decision." }, yes: "It asks for a reason." },
  { q: "How much will we sell in December?", opts: ["What happened", "Why", "What will happen", "What to do"], right: 2,
    why: { 0: "December hasn't happened yet.", 1: "It isn't asking for a reason.", 3: "It asks for a guess about the future, not a decision." }, yes: "A guess about the future." },
  { q: "Should we close Campus during the holidays?", opts: ["What happened", "Why", "What will happen", "What to do"], right: 3,
    why: { 0: "It asks what to do next, not what happened.", 1: "It asks for a decision, not a reason.", 2: "It asks for a decision, not only a guess." }, yes: "It asks for a decision." },
]);

sorter("chartSort", [
  { q: "How much profit did we make in six months?", opts: ["Card", "Bar chart", "Line chart", "Slicer"], right: 0,
    why: { 1: "There's nothing to compare: it's one number.", 2: "It's one total, not a change over time.", 3: "A slicer filters; it doesn't show a number." }, yes: "One number → a card." },
  { q: "Which item brings in the most revenue?", opts: ["Card", "Bar chart", "Line chart", "Slicer"], right: 1,
    why: { 0: "A card shows one number, not twelve items side by side.", 2: "Items aren't a time line.", 3: "A slicer filters; it doesn't compare." }, yes: "Comparing items → a bar chart." },
  { q: "How did Cold Coffee sales change from January to June?", opts: ["Card", "Bar chart", "Line chart", "Slicer"], right: 2,
    why: { 0: "A card shows one number, not six months.", 1: "A bar chart can work, but a line shows rising and falling more clearly.", 3: "A slicer filters; it doesn't show change." }, yes: "Change over time → a line chart." },
  { q: "Let the manager see only the Campus outlet.", opts: ["Card", "Bar chart", "Line chart", "Slicer"], right: 3,
    why: { 0: "A card can't choose an outlet.", 1: "Clicking a bar works too, but a slicer makes the choice obvious and keeps it.", 2: "A line chart doesn't choose anything." }, yes: "Choosing what to show → a slicer." },
]);

// ---------- What is data analytics? A few rows, then add them up ----------
(function intro() {
  const box = $("intro"); if (!box || !D) return;
  const rows = [
    ["1 Jan", "Campus", "Cold Coffee", 2, 160], ["1 Jan", "Campus", "Fries", 2, 110], ["1 Jan", "Campus", "Veg Puff", 2, 35],
    ["1 Jan", "City Centre", "Sandwich", 2, 120], ["1 Jan", "City Centre", "Cheesecake", 1, 180], ["1 Jan", "Station", "Masala Chai", 4, 40],
  ];
  const draw = () => {
    box.innerHTML = `<div class="tbl-wrap"><table class="rows"><thead><tr><th>Date</th><th>Outlet</th><th>Item</th><th>Qty</th><th>Price</th></tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="more">… and ${(D.rows.length - rows.length).toLocaleString("en-IN")} more rows.</p>
      <button type="button" class="primary" id="introGo">Add it up for me</button>
      <div class="bars" id="introBars" hidden></div>`;
    $("introGo").onclick = () => {
      $("introGo").remove();
      const t = D.outlets.map((o, i) => ({ o, v: totals({ outlet: i }).sales }));
      const max = Math.max(...t.map(x => x.v)), best = t.reduce((a, b) => (b.v > a.v ? b : a));
      const bars = $("introBars"); bars.hidden = false;
      bars.innerHTML = t.map(x => `<div class="bar-row${x === best ? " top" : ""}"><span>${esc(x.o)}</span><span class="track"><span class="fill" data-w="${(x.v / max * 100).toFixed(1)}"></span></span><b>${rs(x.v)}</b></div>`).join("")
        + `<p class="verdict good">${esc(best.o)} sells the most. 1,873 rows became one answer.</p>`;
      requestAnimationFrame(() => requestAnimationFrame(() => bars.querySelectorAll(".fill").forEach(f => f.style.width = f.dataset.w + "%")));
    };
  };
  draw();
  reset(box, draw);
})();

// ---------- Meet Power BI: the five steps ----------
(function flow() {
  const box = $("flow"); if (!box) return;
  const steps = [
    ["Get data", "📥", "<b>Home → Get data.</b> Power BI reads Excel, CSV files, databases and websites."],
    ["Clean", "🧹", "<b>Power Query.</b> Fix the mess (spaces, repeats, blank rows) one recorded step at a time."],
    ["Model", "🧮", "<b>Measures in DAX:</b> small formulas like total sales and profit %, worked out on every click."],
    ["Show", "📊", "<b>Report view.</b> Cards, charts and slicers on a page, all linked: click one, the rest follow."],
    ["Share", "📤", "<b>Save, export to PDF, or publish</b> to the Power BI website for others to open."],
  ];
  let n = 0;
  const draw = () => {
    box.innerHTML = `<div class="flow">${steps.map((s, i) => `<div class="fstep${i < n ? " seen" : ""}${i === n ? " now" : ""}"><span class="ico">${s[1]}</span><span>${s[0]}</span></div>${i < steps.length - 1 ? '<span class="arrow">→</span>' : ""}`).join("")}</div>
      <p class="flow-say">${steps[n][2]}</p>
      <div class="btns">${n > 0 ? '<button type="button" id="flowBack">◀ Back</button>' : ""}${n < steps.length - 1 ? '<button type="button" class="primary" id="flowNext">Next step →</button>' : ""}</div>`;
    const b = $("flowBack"), x = $("flowNext");
    if (b) b.onclick = () => { n--; draw(); };
    if (x) x.onclick = () => { n++; draw(); };
  };
  draw();
  reset(box, () => { n = 0; draw(); });
})();

// ---------- Messy rows, shared by "Tidy data" and "Cleaning, step by step" ----------
// Each row: [OrderID, Date, Outlet, Item, Qty], or null for a blank row. A "·" marks a space at the end.
const MESSY = [
  ["1003", "2026-01-01", "Campus", "Fries", "2"],
  ["1004", "2026-01-01", "campus", "Veg Puff", "2"],
  ["1007", "2026-01-01", "Station", "Masala Chai", "4"],
  null,
  ["1010", "2026-01-01", "Station ", "Veg Puff", "3"],
  ["1011", "2026-01-01", "Station", "Lemon Tea", "2"],
  ["1011", "2026-01-01", "Station", "Lemon Tea", "2"],
];
const HEAD = ["OrderID", "Date", "Outlet", "Item", "Qty"];
const showCell = c => c.endsWith(" ") ? esc(c.trimEnd()) + '<span class="sp" title="a space">·</span>' : esc(c);

(function spot() {
  const box = $("spot"); if (!box) return;
  // problem: [row, col (−1 = the whole row)] → note
  const PROBLEMS = [
    { r: 1, c: 2, note: "\"campus\" in small letters: counted as a different outlet from \"Campus\"." },
    { r: 3, c: -1, note: "A blank row: nothing in it, but it's still a row." },
    { r: 4, c: 2, note: "\"Station\" with a space at the end (the ·): another \"different\" outlet." },
    { r: 6, c: -1, note: "Order 1011 twice: the same sale would be counted twice." },
  ];
  let found = new Set();
  const draw = () => {
    box.innerHTML = `<div class="tbl-wrap"><table class="rows pick"><thead><tr>${HEAD.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>
      ${MESSY.map((r, i) => `<tr data-r="${i}">${(r || ["", "", "", "", ""]).map((c, j) => `<td data-c="${j}">${showCell(c)}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>
      <p class="count" aria-live="polite"></p><ul class="found"></ul>`;
    box.querySelectorAll("td").forEach(td => td.onclick = () => {
      const r = +td.parentNode.dataset.r, c = +td.dataset.c;
      const k = PROBLEMS.findIndex(p => p.r === r && (p.c === -1 || p.c === c));
      if (k < 0) { flash(td); return; }
      found.add(k); paint();
    });
    paint();
  };
  const flash = td => { const p = box.querySelector(".count"); p.textContent = "That one looks fine. Keep looking."; td.classList.add("ok"); setTimeout(() => { td.classList.remove("ok"); paint(); }, 900); };
  const paint = () => {
    PROBLEMS.forEach((p, k) => {
      const tr = box.querySelector(`tr[data-r="${p.r}"]`);
      const els = p.c === -1 ? [tr] : [tr.querySelector(`td[data-c="${p.c}"]`)];
      els.forEach(e => e.classList.toggle("bad", found.has(k)));
    });
    box.querySelector(".count").textContent = found.size === PROBLEMS.length
      ? "All 4 found. Power Query fixes each one in a click or two."
      : `Found ${found.size} of ${PROBLEMS.length}.`;
    box.querySelector(".found").innerHTML = [...found].sort().map(k => `<li>${esc(PROBLEMS[k].note)}</li>`).join("");
  };
  draw();
  reset(box, () => { found = new Set(); draw(); });
})();

// ---------- Cleaning, step by step (Power Query) ----------
(function pq() {
  const box = $("pq"); if (!box) return;
  const AUTO = ["Source", "Promoted Headers", "Changed Type"];
  const STEPS = [
    { name: "Removed Blank Rows", say: "The empty row is gone." },
    { name: "Removed Duplicates", say: "Order 1011 was there twice. Now once." },
    { name: "Trimmed Text", say: "The space after \"Station\" is gone." },
    { name: "Capitalized Each Word", say: "\"campus\" is now \"Campus\". Three outlets, three names." },
  ];
  let n = 0;
  const rowsAt = k => {
    let rows = MESSY.map((r, i) => ({ r: r && [...r], i }));
    const changed = new Set(), gone = new Set();
    if (k >= 1) rows.forEach(x => { if (!x.r) gone.add(x.i); });
    if (k >= 2) rows.forEach((x, i) => { if (x.r && rows.slice(0, i).some(y => y.r && y.r[0] === x.r[0])) gone.add(x.i); });
    if (k >= 3) rows.forEach(x => { if (x.r && x.r[2] !== x.r[2].trim()) { x.r[2] = x.r[2].trim(); if (k === 3) changed.add(x.i); } });
    if (k >= 4) rows.forEach(x => { if (x.r) { const p = x.r[2].replace(/\b\w/g, c => c.toUpperCase()); if (p !== x.r[2]) { x.r[2] = p; changed.add(x.i); } } });
    return { rows, changed, gone, just: k };
  };
  const draw = () => {
    const now = rowsAt(n), before = n ? rowsAt(n - 1) : now;
    const leaving = new Set([...now.gone].filter(i => !before.gone.has(i)));
    const shown = now.rows.filter(x => !before.gone.has(x.i));
    const count = now.rows.length - now.gone.size;
    box.innerHTML = `<div class="pq">
      <div class="pq-table"><div class="tbl-wrap"><table class="rows"><thead><tr>${HEAD.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>
        ${shown.map(x => `<tr class="${leaving.has(x.i) ? "leaving" : ""}">${(x.r || ["", "", "", "", ""]).map((c, j) => `<td class="${j === 2 && now.changed.has(x.i) ? "changed" : ""}">${showCell(c)}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div><p class="more">${count} rows</p></div>
      <div class="pq-steps"><div class="label-sm">Applied steps</div><ol>
        ${AUTO.map(a => `<li class="auto">${a}</li>`).join("")}${STEPS.slice(0, n).map((s, i) => `<li class="${i === n - 1 ? "new" : ""}">${s.name}</li>`).join("")}
      </ol></div></div>
      <p class="flow-say">${n ? esc(STEPS[n - 1].say) : "The file as it arrives. Power BI has already added the first three steps by itself."}</p>
      <div class="btns">${n > 0 ? '<button type="button" id="pqBack">◀ Back</button>' : ""}${n < STEPS.length ? '<button type="button" class="primary" id="pqNext">Next step →</button>' : ""}</div>`;
    const b = $("pqBack"), x = $("pqNext");
    if (b) b.onclick = () => { n--; draw(); };
    if (x) x.onclick = () => { n++; draw(); };
  };
  draw();
  reset(box, () => { n = 0; draw(); });
})();

// ---------- A measure adds up only the selected rows ----------
(function measure() {
  const box = $("measure"); if (!box) return;
  const ROWS = [["Campus", "Cold Coffee", 2, 160], ["Station", "Masala Chai", 4, 40], ["City Centre", "Cappuccino", 1, 140],
                ["Campus", "Fries", 2, 110], ["Station", "Veg Puff", 3, 35], ["City Centre", "Cheesecake", 1, 180]];
  const OPTS = ["All", "Campus", "City Centre", "Station"];
  let pick = 0;
  const draw = () => {
    const keep = ROWS.map(r => pick === 0 || r[0] === OPTS[pick]);
    const vals = ROWS.filter((r, i) => keep[i]).map(r => r[2] * r[3]);
    box.innerHTML = `<div class="seg" role="group" aria-label="Outlet">${OPTS.map((o, i) => `<button type="button" aria-pressed="${i === pick}" data-i="${i}">${o}</button>`).join("")}</div>
      <div class="tbl-wrap"><table class="rows"><thead><tr><th>Outlet</th><th>Item</th><th>Qty</th><th>Price</th><th>Revenue</th></tr></thead><tbody>
      ${ROWS.map((r, i) => `<tr class="${keep[i] ? "in" : "out"}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[2] * r[3]}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="worked">Total Sales${pick ? ` (${OPTS[pick]})` : ""} = ${vals.join(" + ")}<br>= <b>${rs(vals.reduce((a, b) => a + b, 0))}</b></p>`;
    box.querySelectorAll(".seg button").forEach(b => b.onclick = () => { pick = +b.dataset.i; draw(); });
  };
  draw();
  reset(box, () => { pick = 0; draw(); });
})();

// ---------- Practice: type the answer ----------
(function practice() {
  const box = $("prac1"); if (!box) return;
  const problems = [
    { q: "An order: 3 Cappuccinos at ₹140 each. What is the revenue, in ₹?", a: [420],
      hint: "Revenue = Qty × UnitPrice.", work: "3 × 140<br>= <b>₹420</b>" },
    { q: "Each Cappuccino costs ₹45 to make. What is the profit on those 3, in ₹?", a: [285],
      hint: "first take the cost off the price, then multiply by the quantity.", work: "3 × (140 − 45)<br>= 3 × 95<br>= <b>₹285</b>" },
    { q: "Total Profit is ₹1,300 and Total Sales is ₹2,000. What is the profit %?", a: [65, 0.65],
      hint: "Profit % = Total Profit ÷ Total Sales.", work: "1,300 ÷ 2,000<br>= 0.65<br>= <b>65%</b>" },
    { q: "The slicer is set to Tea. The Tea rows have revenue ₹80, ₹120 and ₹50. What does Total Sales show, in ₹?", a: [250],
      hint: "the measure adds up only the rows that are selected: here, the three Tea rows.", work: "80 + 120 + 50<br>= <b>₹250</b>" },
  ];
  const draw = () => {
    box.innerHTML = problems.map((pr, i) => `
      <div class="prob" data-i="${i}">
        <p class="q"><b>${i + 1}.</b> ${pr.q}</p>
        <div class="row"><input type="text" inputmode="decimal" aria-label="Your answer to problem ${i + 1}" size="8">
          <button type="button" class="check">Check</button>
          <button type="button" class="work">Show working</button></div>
        <p class="fb" aria-live="polite"></p>
      </div>`).join("");
    box.querySelectorAll(".prob").forEach(el => {
      const pr = problems[+el.dataset.i], input = el.querySelector("input"), fb = el.querySelector(".fb");
      const check = () => {
        const v = parseFloat(input.value.replace(/[₹,%\s]/g, ""));
        if (!Number.isFinite(v)) { fb.className = "fb"; fb.textContent = "Type a number first."; return; }
        if (pr.a.some(a => Math.abs(v - a) < 1e-6)) { fb.className = "fb good"; fb.innerHTML = "✓ Right."; }
        else { fb.className = "fb bad"; fb.innerHTML = "Not yet. Hint: " + pr.hint; }
      };
      el.querySelector(".check").onclick = check;
      input.onkeydown = e => { if (e.key === "Enter") check(); };
      el.querySelector(".work").onclick = () => { fb.className = "fb"; fb.innerHTML = pr.work; };
    });
  };
  box.classList.add("activity");
  draw();
  reset(box, () => box.querySelectorAll(".prob").forEach(el => { el.querySelector("input").value = ""; const fb = el.querySelector(".fb"); fb.textContent = ""; fb.className = "fb"; }));
})();

// ---------- The report: cards, a bar chart, a line chart and a slicer, all linked ----------
function report(id) {
  const box = $(id); if (!box || !D) return;
  let outlet = null, cat = null;
  const svgNS = 'xmlns="http://www.w3.org/2000/svg"';
  const draw = () => {
    const t = totals({ outlet, cat });
    const byOutlet = D.outlets.map((o, i) => totals({ outlet: i, cat }).sales);
    const byMonth = MONTHS.map((m, i) => totals({ outlet, cat, month: i + 1 }).sales);
    const maxO = Math.max(...byOutlet), maxM = Math.max(...MONTHS.map((m, i) => totals({ cat, month: i + 1 }).sales));
    // Bar chart (horizontal)
    const bw = 300, bh = 132, lx = 86;
    const bars = byOutlet.map((v, i) => {
      const w = v / maxO * (bw - lx - 60), y = 14 + i * 38;
      const dim = outlet != null && outlet !== i;
      return `<g class="obar${dim ? " dim" : ""}" data-o="${i}" tabindex="0" role="button" aria-label="${D.outlets[i]}: ${rs(v)}">
        <text x="${lx - 8}" y="${y + 17}" class="tick" text-anchor="end">${D.outlets[i]}</text>
        <rect x="${lx}" y="${y}" width="${Math.max(w, 1)}" height="24" rx="3"></rect>
        <text x="${lx + w + 6}" y="${y + 17}" class="val">${k2(v)}</text>
        <rect class="hit" x="0" y="${y - 4}" width="${bw}" height="32"></rect></g>`;
    }).join("");
    // Line chart
    const lw = 300, lh = 150, L = 42, R = 10, T = 12, B = 26;
    const X = i => L + i * (lw - L - R) / 5, Y = v => T + (1 - v / (maxM || 1)) * (lh - T - B);
    const pts = byMonth.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
    const grid = [0, 0.5, 1].map(f => `<line x1="${L}" x2="${lw - R}" y1="${Y(maxM * f)}" y2="${Y(maxM * f)}" class="gl"></line><text x="${L - 6}" y="${Y(maxM * f) + 4}" class="tick" text-anchor="end">${Math.round(maxM * f / 1000)}K</text>`).join("");
    const line = `${grid}<polyline points="${pts}" class="ln"></polyline>
      ${byMonth.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="4" class="pt"><title>${MONTHS[i]}: ${rs(v)}</title></circle><text x="${X(i)}" y="${lh - 8}" class="tick" text-anchor="middle">${MONTHS[i]}</text>`).join("")}`;
    const showing = [outlet != null ? D.outlets[outlet] : null, cat != null ? D.cats[cat] : null].filter(Boolean);
    box.innerHTML = `
      <div class="r-top"><div class="seg slicer" role="group" aria-label="Category slicer"><span class="label-sm">Category</span>
        ${["All", ...D.cats].map((c, i) => `<button type="button" data-c="${i - 1}" aria-pressed="${(cat ?? -1) === i - 1}">${c}</button>`).join("")}</div></div>
      <div class="r-cards">
        <div class="r-card"><b>${k2(t.sales)}</b><span>Total Sales</span><small>${rs(t.sales)}</small></div>
        <div class="r-card"><b>${k2(t.profit)}</b><span>Total Profit</span><small>${rs(t.profit)}</small></div>
        <div class="r-card"><b>${t.sales ? pc(t.profit / t.sales) : "(Blank)"}</b><span>Profit %</span><small>profit ÷ sales</small></div>
      </div>
      <div class="r-charts">
        <figure><figcaption>Total Sales by Outlet</figcaption><svg ${svgNS} viewBox="0 0 ${bw} ${bh}" class="r-svg">${bars}</svg></figure>
        <figure><figcaption>Total Sales by Month</figcaption><svg ${svgNS} viewBox="0 0 ${lw} ${lh}" class="r-svg">${line}</svg></figure>
      </div>
      <p class="r-status">${showing.length ? "Showing only: " + showing.map(esc).join(" · ") : "Showing everything. Click a bar, or pick a category."}</p>`;
    box.querySelectorAll(".obar").forEach(g => {
      const go = () => { const o = +g.dataset.o; outlet = outlet === o ? null : o; draw(); const el = box.querySelector(`.obar[data-o="${o}"]`); if (el) el.focus(); };
      g.onclick = go; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    });
    box.querySelectorAll(".slicer button").forEach(b => b.onclick = () => { const c = +b.dataset.c; cat = c < 0 ? null : c; draw(); });
  };
  box.classList.add("report");
  draw();
  reset(box, () => { outlet = cat = null; draw(); });
  tour(box, [
    { at: () => box.querySelector(".r-cards"), say: "Three <b>cards</b>, one measure each. Right now they add up all 1,873 rows." },
    { at: () => box.querySelector(".obar[data-o='0']"), say: "Click the <b>Campus</b> bar. Your turn ↑", click: () => box.querySelector(".obar[data-o='0'] .hit") },
    { at: () => box.querySelector(".r-cards"), say: () => `The cards now add up only Campus rows: ${rs(totals({ outlet: 0 }).sales)}. Look at the line chart too: it shows Campus month by month.` },
    { at: () => box.querySelector(".slicer"), say: "A <b>slicer</b> filters too. Pick a category, and everything changes again. Click a bar a second time to go back to all outlets." },
  ], id);
}
report("report1");
report("report2");
report("homeReport");

// ---------- The manager's questions (answers worked out from the data) ----------
(function manager() {
  if (!$("manager") || !D) return;
  const so = D.outlets.map((o, i) => totals({ outlet: i }).sales);
  const cp = D.cats.map((c, i) => { const t = totals({ cat: i }); return t.profit / t.sales; });
  const st = totals({ outlet: 2 }), stp = st.profit / st.sales, all = totals();
  const bestO = so.indexOf(Math.max(...so)), bestC = cp.indexOf(Math.max(...cp));
  const opts3 = [pc(all.profit / all.sales), pc(stp), pc(Math.max(...cp))];
  sorter("manager", [
    { q: "1. Which outlet sells the most?", opts: D.outlets, right: bestO,
      why: Object.fromEntries(D.outlets.map((o, i) => [i, `Look at the bar chart: ${o} is ${k2(so[i])}.`])), yes: `${D.outlets[bestO]}, with ${rs(so[bestO])}.` },
    { q: "2. Which category keeps the most of each rupee? (the highest profit %)", opts: D.cats, right: bestC,
      why: Object.fromEntries(D.cats.map((c, i) => [i, `Pick ${c} in the slicer: its Profit % is ${pc(cp[i])}.`])), yes: `${D.cats[bestC]}: ${pc(cp[bestC])}. Masala Chai costs little to make.` },
    { q: "3. What is Station's profit %?", opts: opts3, right: 1,
      why: { 0: "That's the whole café. Click Station's bar first.", 2: "That's the Tea category. Clear the slicer, then click Station's bar." }, yes: `${pc(stp)}: click Station's bar and read the Profit % card.` },
  ]);
})();

// ---------- Home page link to the CSV ----------
document.querySelectorAll("#csvBtn").forEach(a => { if (window.COURSE) a.href = COURSE.csv; });
