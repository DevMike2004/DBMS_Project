// Michael Allen
// DBMS
// December 3, 2026
// Final Project
//*** Purpose: define the routes and functionalities for the reports page
//*** reports.js — report routes (Backend B)
//***
//*** Mounted in server.js:   app.use('/api', require('./reports'));
//***
//***   GET    /api/reports/most-cooked                  recipes ranked by times cooked (?limit=, default 10)
//***   GET    /api/reports/spending                     spending per month (?months= to show only the last N)
//***   GET    /api/reports/price-history/:ingredientId  price of each purchase over time
//***
//*** Spending uses inventory_item.purchased_quantity (the amount bought), not quantity
//*** (the amount left), so batches that have been cooked still count.

const express = require('express');
const router = express.Router();

const pool = require('./mysql');
const { makeTable, makePage, errorPage, isId } = require('./helper');


// GET /api/reports/most-cooked?limit=10
router.get("/reports/most-cooked", async (req, res) => {
    const limit = req.query.limit ?? 10;
    if (!isId(limit)) return errorPage(res, 400, "limit must be a whole number above 0.");

    try {
        const [result, fields] = await pool.query(
            `SELECT r.id, r.title, COUNT(*) AS times_cooked,
                    DATE_FORMAT(MAX(cl.cooked_at), '%Y-%m-%d') AS last_cooked
               FROM cook_log cl
               JOIN recipe r ON r.id = cl.recipe_id
              GROUP BY r.id, r.title
              ORDER BY times_cooked DESC, r.title
              LIMIT ?`, [Math.min(Number(limit), 500)]);

        console.log("Most-cooked report:", result.length, "recipes");
        res.send(makePage(makeTable("Most cooked recipes", result, fields)));
    } catch (err) {
        console.error("SQL Error in GET /reports/most-cooked:", err);
        errorPage(res, 500, "An error occurred while building the most-cooked report.");
    }
});

// GET /api/reports/spending  and  GET /api/reports/spending?months=6
router.get("/reports/spending", async (req, res) => {
    const months = req.query.months;
    if (months !== undefined && !isId(months)) {
        return errorPage(res, 400, "months must be a whole number above 0.");
    }

    // Only the last N months (counting this one) when ?months= is given
    const where = ["unit_cost IS NOT NULL"];
    const params = [];
    if (months !== undefined) {
        where.push("purchase_date >= DATE_FORMAT(CURRENT_DATE - INTERVAL ? MONTH, '%Y-%m-01')");
        params.push(String(Number(months) - 1));
    }

    try {
        const [result, fields] = await pool.execute(
            `SELECT DATE_FORMAT(purchase_date, '%Y-%m') AS month,
                    COUNT(*) AS purchases,
                    ROUND(SUM(COALESCE(purchased_quantity, quantity) * unit_cost), 2) AS total_spent
               FROM inventory_item
              WHERE ${where.join(" AND ")}
              GROUP BY month
              ORDER BY month`, params);

        console.log("Spending report:", result.length, "months");
        res.send(makePage(makeTable("Spending by month", result, fields)));
    } catch (err) {
        console.error("SQL Error in GET /reports/spending:", err);
        errorPage(res, 500, "An error occurred while building the spending report.");
    }
});

// GET /api/reports/price-history/:ingredientId
router.get("/reports/price-history/:ingredientId", async (req, res) => {
    const id = req.params.ingredientId;
    if (!isId(id)) return errorPage(res, 400, "Ingredient id must be a whole number.");

    try {
        const [ingredient, ingFields] = await pool.execute(
            `SELECT id, name, base_unit, avg_price_per_unit
               FROM ingredient WHERE id = ?`, [id]);
        if (ingredient.length === 0) return errorPage(res, 404, "Ingredient not found.");

        const [result, fields] = await pool.execute(
            `SELECT DATE_FORMAT(purchase_date, '%Y-%m-%d') AS purchase_date,
                    COALESCE(purchased_quantity, quantity) AS quantity_bought,
                    unit_cost,
                    ROUND(COALESCE(purchased_quantity, quantity) * unit_cost, 2) AS total_cost
               FROM inventory_item
              WHERE ingredient_id = ? AND unit_cost IS NOT NULL
              ORDER BY purchase_date, id`, [id]);

        console.log("Price history for ingredient", id + ":", result.length, "purchases");
        res.send(makePage(makeTable("Ingredient", ingredient, ingFields)
                        + makeTable("Price history", result, fields)));
    } catch (err) {
        console.error("SQL Error in GET /reports/price-history/:ingredientId:", err);
        errorPage(res, 500, "An error occurred while building the price history.");
    }
});

module.exports = router;
