// Michael Allen
// DBMS
// December 3, 2027
// Final Project
// Purpose: Create the backend for the cooking functionality routes
//*** cooking.js — cooking routes (Backend B)
//***
//*** Mounted in server.js:   app.use('/api', require('./cooking'));
//***
//***   POST   /api/recipes/:id/cook     cook a recipe (one transaction; changes nothing if anything is short)
//***   GET    /api/cook-log             recently cooked recipes (?limit=, default 20)

const express = require('express');
const router = express.Router();

const pool = require('./mysql');
const { escapeHtml, makeTable, makePage, errorPage, isId } = require('./helper');

// Quantities are DECIMAL(10,2). MySQL sends them as strings, so do the math in
// whole hundredths to avoid floating-point rounding (0.1 + 0.2 problems).
const toHundredths = value => Math.round(Number(value) * 100);
const fromHundredths = value => (value / 100).toFixed(2);


// POST /api/recipes/:id/cook
//   1. check every ingredient is on hand (unexpired batches only)
//   2. take each ingredient from the batches that expire soonest first
//   3. add a cook_log row
// All in one transaction: if anything is short or fails, nothing changes.
router.post("/recipes/:id/cook", async (req, res) => {
    const id = req.params.id;
    if (!isId(id)) return errorPage(res, 400, "Recipe id must be a whole number.");

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const [recipe] = await conn.execute("SELECT id, title FROM recipe WHERE id = ?", [id]);
        if (recipe.length === 0) {
            await conn.rollback();
            return errorPage(res, 404, "Recipe not found.");
        }

        // What the recipe needs
        const [needs] = await conn.execute(
            `SELECT ri.ingredient_id, i.name, i.base_unit, ri.quantity
               FROM recipe_ingredient ri
               JOIN ingredient i ON i.id = ri.ingredient_id
              WHERE ri.recipe_id = ?
              ORDER BY i.name`, [id]);

        // Usable batches of those ingredients, soonest expiration first (no expiration last).
        // FOR UPDATE locks these rows until commit, so two cooks can't use the same stock.
        const [batches] = await conn.execute(
            `SELECT ii.id, ii.ingredient_id, ii.quantity
               FROM inventory_item ii
               JOIN recipe_ingredient ri
                 ON ri.ingredient_id = ii.ingredient_id AND ri.recipe_id = ?
              WHERE ii.quantity > 0
                AND (ii.expiration_date IS NULL OR ii.expiration_date >= CURRENT_DATE)
              ORDER BY ii.ingredient_id, ii.expiration_date IS NULL, ii.expiration_date,
                       ii.purchase_date, ii.id
                FOR UPDATE`, [id]);

        // Group the batches by ingredient (they stay in expiration order)
        const batchesFor = {};
        for (const b of batches) {
            (batchesFor[b.ingredient_id] ||= []).push({ id: b.id, qty: toHundredths(b.quantity) });
        }

        // 1. Check everything before changing anything
        const missing = [];
        for (const need of needs) {
            const have = (batchesFor[need.ingredient_id] || []).reduce((sum, b) => sum + b.qty, 0);
            const short = toHundredths(need.quantity) - have;
            if (short > 0) missing.push(`${need.name} (need ${fromHundredths(short)} ${need.base_unit})`);
        }
        if (missing.length > 0) {
            await conn.rollback();
            console.log("Cook refused for recipe", id + ": short on", missing.join(", "));
            return errorPage(res, 400, "Not enough ingredients: " + missing.join(", "));
        }

        // 2. Take from the soonest-expiring batches first
        const used = [];
        for (const need of needs) {
            let remaining = toHundredths(need.quantity);
            for (const batch of batchesFor[need.ingredient_id] || []) {
                if (remaining <= 0) break;
                const take = Math.min(batch.qty, remaining);
                const left = batch.qty - take;

                // SECURITY: prepared statement (the '?' placeholder)
                await conn.execute("UPDATE inventory_item SET quantity = ? WHERE id = ?",
                                   [fromHundredths(left), batch.id]);
                remaining -= take;
                used.push({ ingredient: need.name, batch_id: batch.id,
                            used: fromHundredths(take), unit: need.base_unit,
                            left_in_batch: fromHundredths(left) });
            }
        }

        // 3. Log it
        const [log] = await conn.execute("INSERT INTO cook_log (recipe_id) VALUES (?)", [id]);

        await conn.commit();
        console.log("Recipe cooked:", id, recipe[0].title, "(cook_log", log.insertId + ")");

        const usedFields = ["ingredient", "batch_id", "used", "unit", "left_in_batch"].map(name => ({ name }));
        res.send(makePage("<H1>Recipe cooked</H1>"
                        + `<P>${escapeHtml(recipe[0].title)} was cooked (cook log #${log.insertId}).</P>`
                        + makeTable("Ingredients used", used, usedFields)));
    } catch (err) {
        await conn.rollback();   // undo everything if any step failed
        console.error("SQL Error in POST /recipes/:id/cook:", err);
        errorPage(res, 500, "An error occurred while cooking the recipe.");
    } finally {
        conn.release();
    }
});

// GET /api/cook-log?limit=20
router.get("/cook-log", async (req, res) => {
    const limit = req.query.limit ?? 20;
    if (!isId(limit)) return errorPage(res, 400, "limit must be a whole number above 0.");

    try {
        // pool.query (not execute) because MySQL rejects a placeholder LIMIT in prepared statements
        const [result, fields] = await pool.query(
            `SELECT cl.id, DATE_FORMAT(cl.cooked_at, '%Y-%m-%d %H:%i') AS cooked_at,
                    r.id AS recipe_id, r.title
               FROM cook_log cl
               JOIN recipe r ON r.id = cl.recipe_id
              ORDER BY cl.cooked_at DESC, cl.id DESC
              LIMIT ?`, [Math.min(Number(limit), 500)]);

        console.log("Cook log listed:", result.length);
        res.send(makePage(makeTable("Recently cooked", result, fields)));
    } catch (err) {
        console.error("SQL Error in GET /cook-log:", err);
        errorPage(res, 500, "An error occurred while fetching the cook log.");
    }
});

module.exports = router;
