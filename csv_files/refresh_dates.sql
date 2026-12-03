-- =============================================================
-- refresh_dates.sql — move pantry dates up to today
--
-- Run any time (e.g. the morning of the demo):
--   mysql -u root -p < refresh_dates.sql
--
-- Only touches batches still in the pantry (quantity > 0).
-- Used-up batches (quantity 0) keep their old dates as price history.
-- Each batch keeps its shelf life (days from purchase to expiration),
-- and is placed in one of three groups based on its id:
--
--   expired         ~1 in 5 short-life items (milk, meat, produce...)
--                   expired 1-4 days ago
--   expiring soon   ~1 in 5 short-life items, expire in 1-5 days
--   fresh           everything else, bought recently, well within shelf life
--
-- Items with a long shelf life (over 60 days: spices, cans, pasta...)
-- or no expiration date are always fresh.
-- Running it again re-dates everything relative to the new today.
-- =============================================================
USE kitchen;

SET @old_safe_updates = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;     -- MySQL Workbench blocks multi-row updates without this

START TRANSACTION;      -- if one query fails, all revert changes

-- 1. Work out each batch's shelf life and group BEFORE changing any dates
DROP TEMPORARY TABLE IF EXISTS refresh_plan;
CREATE TEMPORARY TABLE refresh_plan AS
SELECT  id,
        DATEDIFF(expiration_date, purchase_date) AS shelf_days,     -- NULL = doesn't expire
        CASE
            WHEN expiration_date IS NULL                              THEN 'no_expiry'
            WHEN DATEDIFF(expiration_date, purchase_date) > 60        THEN 'fresh'
            -- MOD is the same as '%' in other languages
            WHEN MOD(id, 5) = 0                                       THEN 'expired'
            WHEN MOD(id, 5) = 1                                       THEN 'soon'
            ELSE                                                           'fresh'
        END AS plan
FROM    inventory_item
WHERE   quantity > 0;

-- 2. New dates (each uses only the plan table and today, never the half-updated row)
UPDATE inventory_item i
JOIN   refresh_plan p ON p.id = i.id
SET
    i.expiration_date = CASE p.plan
        WHEN 'no_expiry' THEN NULL
        -- expired 1-4 days ago
        -- INTERVAL is used here to create the dates
        WHEN 'expired'   THEN CURRENT_DATE - INTERVAL (1 + MOD(i.id, 4)) DAY
        -- expires in 1-5 days
        WHEN 'soon'      THEN CURRENT_DATE + INTERVAL (1 + MOD(FLOOR(i.id / 5), 5)) DAY
        -- bought up to half its shelf life ago, so at least half its life is left
        ELSE CURRENT_DATE - INTERVAL MOD(i.id * 7, GREATEST(1, FLOOR(p.shelf_days / 2))) DAY
                          + INTERVAL p.shelf_days DAY
    END,
    i.purchase_date = CASE p.plan
        -- no expiration: bought sometime in the last 60 days
        WHEN 'no_expiry' THEN CURRENT_DATE - INTERVAL MOD(i.id * 7, 60) DAY
        -- bought one shelf life before it expired
        WHEN 'expired'   THEN CURRENT_DATE - INTERVAL (1 + MOD(i.id, 4) + p.shelf_days) DAY
        WHEN 'soon'      THEN LEAST(CURRENT_DATE,
                                    CURRENT_DATE + INTERVAL (1 + MOD(FLOOR(i.id / 5), 5)) DAY - INTERVAL p.shelf_days DAY)
        ELSE CURRENT_DATE - INTERVAL MOD(i.id * 7, GREATEST(1, FLOOR(p.shelf_days / 2))) DAY
    END;

COMMIT;     -- commit the changes of the transaction

SET SQL_SAFE_UPDATES = @old_safe_updates;
DROP TEMPORARY TABLE IF EXISTS refresh_plan;

-- 3. Summary of what's in the pantry now
SELECT  CASE
            WHEN expiration_date IS NULL                         THEN 'Does not expire'
            WHEN expiration_date <  CURRENT_DATE                 THEN 'Expired'
            WHEN expiration_date <= CURRENT_DATE + INTERVAL 7 DAY THEN 'Expiring within 7 days'
            ELSE                                                      'Fresh'
        END       AS status,
        COUNT(*)  AS batches
FROM    inventory_item
WHERE   quantity > 0
GROUP BY status
ORDER BY FIELD(status, 'Fresh', 'Does not expire', 'Expiring within 7 days', 'Expired');
