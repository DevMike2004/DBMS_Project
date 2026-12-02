-- =============================================================
-- add_purchased_quantity.sql — bring an older kitchen database up to date
--
-- For databases built before purchased_quantity was added to schema.sql.
-- Adds the column and its trigger WITHOUT rebuilding, so your data is kept.
-- Safe to run more than once.
--
--   mysql -u root -p < add_purchased_quantity.sql
-- =============================================================
USE kitchen;

-- 1. Add the column only if it isn't there yet
SET @has_column = (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'kitchen'
      AND TABLE_NAME   = 'inventory_item'
      AND COLUMN_NAME  = 'purchased_quantity');

SET @sql = IF(@has_column = 0,
    'ALTER TABLE inventory_item ADD COLUMN purchased_quantity DECIMAL(10,2) NULL AFTER quantity',
    'SELECT ''purchased_quantity already exists'' AS note');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Fill it in for existing batches (same rule the trigger uses: amount bought = quantity)
SET @old_safe_updates = @@SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;
UPDATE inventory_item SET purchased_quantity = quantity WHERE purchased_quantity IS NULL;
SET SQL_SAFE_UPDATES = @old_safe_updates;

-- 3. Trigger so new purchases remember how much was bought (same as schema.sql)
DROP TRIGGER IF EXISTS trg_inventory_purchased_qty;
CREATE TRIGGER trg_inventory_purchased_qty
BEFORE INSERT ON inventory_item
FOR EACH ROW
SET NEW.purchased_quantity = COALESCE(NEW.purchased_quantity, NEW.quantity);

-- 4. Check
SELECT COUNT(*) AS batches, SUM(purchased_quantity IS NULL) AS still_missing
FROM inventory_item;
