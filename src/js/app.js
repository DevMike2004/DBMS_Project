//******************************************************************************
//*** js/app.js — shared browser code for the pantry, shopping list and reports pages
//***
//*** Load it before a page's own script:   <script src="js/app.js"></script>
//***
//*** Two kinds of API data:
//***   - Backend A routes (/api/ingredients, /api/inventory, /api/shopping-list,
//***     /api/categories, /api/locations) return JSON           -> use fetchJson()
//***   - Backend B routes (/api/recipes, /api/reports/..., /api/cook-log) return
//***     HTML pages with tables made by makeTable() in helper.js -> use fetchPage()
//******************************************************************************

// Escape text before putting it into HTML (same idea as escapeHtml in helper.js)
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// "0.98" -> "$0.98". Use places = 4 for per-gram prices.
function money(value, places = 2) {
    if (value === null || value === undefined || value === '') return '';
    return '$' + Number(value).toFixed(places);
}

// "450.00" -> "450", "2.50" -> "2.5"  (drops trailing zeros)
function amount(value) {
    if (value === null || value === undefined || value === '') return '';
    return String(Number(value));
}

// Today's date as YYYY-MM-DD (for date inputs)
function today() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}


//******************************************************************************
//*** Talking to the server
//******************************************************************************

// For JSON routes. Returns the data, or throws an Error with the server's message.
//   const items = await fetchJson("/api/inventory");
//   await fetchJson("/api/inventory", { method: "POST", body: { ingredient_id: 3, ... } });
async function fetchJson(url, options = {}) {
    const res = await fetch(url, {
        method: options.method || "GET",
        headers: options.body ? { "Content-Type": "application/json" } : {},
        body: options.body ? JSON.stringify(options.body) : undefined
    });
    if (res.status === 401) {                // logged out: back to the login page
        location.href = "/";
        throw new Error("Please log in first.");
    }
    if (res.status === 204) return null;     // deleted, nothing to send back

    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }

    if (!res.ok) {
        throw new Error((data && data.error) || "Something went wrong (" + res.status + ").");
    }
    return data;
}

// For HTML routes. Returns the parsed page, or throws an Error with the page's message.
//   const doc = await fetchPage("/api/reports/spending");
//   doc.querySelectorAll(".table-card")
async function fetchPage(url) {
    const res = await fetch(url);
    if (res.status === 401) {
        location.href = "/";
        throw new Error("Please log in first.");
    }
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    if (!res.ok) {
        const p = doc.querySelector("main p, p");
        throw new Error(p ? p.textContent : "Something went wrong (" + res.status + ").");
    }
    return doc;
}

// Turn a makeTable() table into objects, using the database column names
//   [{ id: "6", title: "Spaghetti Marinara", cost_per_serving: "1.90", ... }, ...]
function tableToObjects(table) {
    if (!table) return [];
    const rows = Array.from(table.querySelectorAll("tr"));
    if (rows.length === 0) return [];
    const keys = Array.from(rows[0].querySelectorAll("th"))
        .map(th => th.dataset.field || th.textContent.toLowerCase());
    return rows.slice(1)
        .map(row => Array.from(row.querySelectorAll("td")))
        .filter(cells => cells.length === keys.length)            // skips the "No results" row
        .map(cells => Object.fromEntries(keys.map((k, i) =>
            [k, cells[i].dataset.value ?? cells[i].textContent])));
}


//******************************************************************************
//*** Building tables in the browser (same look as makeTable() on the server)
//******************************************************************************

// columns: [{ label: "Quantity", num: true, html: row => "..." }, ...]
//   html returns the cell's HTML; escape any text from the database with escapeHtml().
// Returns a <div class="table-card"> element.
function buildTable(heading, columns, rows, emptyText = "No results") {
    const card = document.createElement("div");
    card.className = "table-card";

    let html = `<h3>${escapeHtml(heading)}</h3><div class="table-scroll"><table class="data-table"><tr>`;
    html += columns.map(c => `<th${c.num ? ' class="num"' : ''}>${escapeHtml(c.label)}</th>`).join('');
    html += '</tr>';

    rows.forEach(row => {
        html += '<tr>' + columns.map(c => {
            const cls = [c.num ? 'num' : '', c.cls ? c.cls(row) : ''].filter(Boolean).join(' ');
            return `<td${cls ? ` class="${cls}"` : ''}>${c.html(row)}</td>`;
        }).join('') + '</tr>';
    });
    if (rows.length === 0) {
        html += `<tr><td class="empty" colspan="${columns.length}">${escapeHtml(emptyText)}</td></tr>`;
    }

    card.innerHTML = html + '</table></div>';
    return card;
}


//******************************************************************************
//*** Messages
//******************************************************************************

// Show a message in an element:  showMessage(el, "Saved.")  or  showMessage(el, err.message, true)
function showMessage(el, text, isError = false) {
    el.className = isError ? "error" : "message";
    el.textContent = text;
}

// Fill a <select> from a list:  fillSelect(sel, items, "id", "name", "Choose...")
function fillSelect(select, items, valueKey, textKey, placeholder) {
    select.innerHTML = '';
    if (placeholder !== undefined) {
        const opt = document.createElement("option");
        opt.value = '';
        opt.textContent = placeholder;
        select.appendChild(opt);
    }
    items.forEach(item => {
        const opt = document.createElement("option");
        opt.value = item[valueKey];
        opt.textContent = item[textKey];
        select.appendChild(opt);
    });
}
