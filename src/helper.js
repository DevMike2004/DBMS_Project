// Michael Allen
// DBMS
// December 3, 2027
// Final Project
//*** Purpose: Create helper functions for backend
//*** routes/helpers.js — shared functions for building HTML responses
//***
//*** Use in any route file:
//***   const { escapeHtml, makeTable, makePage, errorPage, isId } = require('./helpers');

// SECURITY: escape text before putting it in HTML
function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c =>       // regex operation to find certain characters
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));      // replace each with html entity code
    // The characters will still be displayed but reads them as text not html
    // Helps avoid things like entering <script> into the html web address
}

//******************************************************************************
//*** Helpers for makeTable: readable headings and formatted cells
//******************************************************************************

// cost_per_serving -> Cost Per Serving   (id stays ID)
function columnLabel(name) {
    if (name === 'id') return 'ID';
    return name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// true for numbers, and for numeric strings like "12.50" (MySQL DECIMALs come back as strings)
function isNumeric(value) {
    return typeof value === 'number' || /^-?\d+(\.\d+)?$/.test(String(value ?? ''));
}

// Build one <TD>. Returns the cell's HTML.
// When the shown text differs from the raw value (like $0.98 for 0.98), the raw value
// is kept in data-value so pages that read the table still get the plain value.
function makeCell(name, value) {
    const raw = value ?? '';

    // Money columns: total_cost, cost_per_serving, est_cost, avg_price_per_unit, total_spent...
    if (/cost|price|spent/.test(name) && raw !== '' && isNumeric(raw)) {
        const places = /per_unit|unit_cost/.test(name) ? 4 : 2;   // per-gram prices need 4 places
        return `<TD class="num" data-value="${escapeHtml(raw)}">$${Number(raw).toFixed(places)}</TD>`;
    }

    // Tags column ("Dinner, Vegan") -> small boxes
    if (name === 'tags' && raw !== '') {
        const chips = String(raw).split(',').map(t => `<span class="chip">${escapeHtml(t.trim())}</span>`).join('');
        return `<TD data-value="${escapeHtml(raw)}">${chips}</TD>`;
    }

    // Status column (Have / Short / Missing) -> green or red
    if (name === 'status') {
        const cls = raw === 'Have' ? 'status-ok' : 'status-short';
        return `<TD class="${cls}">${escapeHtml(raw)}</TD>`;
    }

    // Numbers line up on the right
    if (raw !== '' && isNumeric(raw)) {
        return `<TD class="num">${escapeHtml(raw)}</TD>`;
    }

    return `<TD>${escapeHtml(raw)}</TD>`;
}


// Build a table from query results: column headings from fields, one row per result
//   const [result, fields] = await pool.execute(sql, params);
//   makeTable("Heading", result, fields)
// The table sits in a card (see "Result tables" in css/styles.css).
// Each heading keeps the original column name in data-field (e.g. "cost_per_serving"),
// so pages that read the table can use the same names as the database.
function makeTable(heading, result, fields) {
    let html = `<div class="table-card">`;
    html += `<H3>${escapeHtml(heading)}</H3>`;
    html += `<div class="table-scroll"><TABLE class="data-table">`;

    // Decide which columns hold numbers (right-aligned) by looking at the first row
    const numeric = fields.map(f => result.length > 0 && isNumeric(result[0][f.name]));

    //*** print column headings
    html += "<TR>";
    for (let i = 0; i < fields.length; i++) {
        const name = fields[i].name;
        const cls = numeric[i] ? ' class="num"' : '';
        html += `<TH${cls} data-field="${escapeHtml(name)}">${escapeHtml(columnLabel(name))}</TH>`;
    }
    html += "</TR>";

    //*** print rows of table data
    for (let i = 0; i < result.length; i++) {
        html += "<TR>";
        for (let j = 0; j < fields.length; j++) {
            html += makeCell(fields[j].name, result[i][fields[j].name]);
        }
        html += "</TR>";
    }
    if (result.length === 0) {
        html += `<TR><TD class="empty" colspan=${fields.length}>No results</TD></TR>`;
    }

    html += "</TABLE></div></div>";
    return html;
}

// Wrap tables in a full page with a link back to the main menu
function makePage(body) {
    return "<HTML><HEAD><link rel=\"stylesheet\" href=\"/css/styles.css\"></HEAD>"
         + "<BODY class=\"site-page\">"
         + "<div class=\"home-bar\"><a href=\"/\" class=\"home-button\">Home</a></div>"
         + "<main class=\"page-content\">" + body + "</main>"
         + "</BODY></HTML>";
}

// Send an error page with a status code (400, 404, 500...)
function errorPage(res, status, message) {
    res.status(status).send(makePage(`<H1>Error</H1><P>${escapeHtml(message)}</P>`));
}

// true if the value is a whole number greater than 0 (ids, servings)
function isId(value) {
    return Number.isInteger(Number(value)) && Number(value) > 0;
}

module.exports = { escapeHtml, makeTable, makePage, errorPage, isId };
