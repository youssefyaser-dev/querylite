import { run, SAMPLE } from './src/sql.js';
const $ = (id) => document.getElementById(id);
const EX = ['SELECT * FROM orders LIMIT 5', "SELECT city, COUNT(*) AS orders, SUM(qty * price) AS revenue\nFROM orders\nGROUP BY city\nORDER BY revenue DESC", "SELECT customer, item, qty * price AS total\nFROM orders\nWHERE qty >= 2 AND city <> 'Alexandria'\nORDER BY total DESC", "SELECT item, AVG(price) AS avg_price, MAX(qty) FROM orders GROUP BY item"];
$('schema').innerHTML = `<div class="col"><b>orders</b></div>` + SAMPLE.orders.columns.map((c) => `<div class="col"><span>${c}</span><i>${typeof SAMPLE.orders.rows[0][c]}</i></div>`).join('');
$('ex').innerHTML = EX.map((q, i) => `<button data-i="${i}">${q.split('\n')[0].slice(0, 30)}…</button>`).join('');
function go() {
  try {
    const t0 = performance.now(), r = run($('sql').value, SAMPLE), ms = (performance.now() - t0).toFixed(1);
    $('out').innerHTML = `<table><thead><tr>${r.columns.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${r.rows.map((row) => `<tr>${row.map((v) => (v == null ? '<td class="null">null</td>' : `<td class="${typeof v === 'number' ? 'n' : ''}">${typeof v === 'number' ? +v.toFixed(2) : v}</td>`)).join('')}</tr>`).join('')}</tbody></table>`;
    $('info').className = ''; $('info').textContent = `${r.rows.length} row${r.rows.length === 1 ? '' : 's'} in ${ms} ms`;
  } catch (e) { $('out').innerHTML = ''; $('info').className = 'err'; $('info').textContent = e.message; }
}
$('ex').onclick = (e) => { const b = e.target.closest('button'); if (b) { $('sql').value = EX[b.dataset.i]; go(); } };
$('run').onclick = go; $('sql').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(); };
$('theme').onclick = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'dark' ? '' : 'dark'; };
$('sql').value = EX[1]; go(); window.__ready = true;
