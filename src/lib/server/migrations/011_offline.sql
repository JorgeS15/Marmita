-- Identidade local desta conta, mesmo se o servidor for reinstalado ou um id reutilizado.
CREATE TABLE offline_accounts (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16))))
);
CREATE TABLE offline_receipts (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op TEXT NOT NULL,
  digest TEXT NOT NULL,
  result_id INTEGER NOT NULL,
  revision TEXT,
  PRIMARY KEY (user_id, op)
) WITHOUT ROWID;

-- A precisão de updated_at é de um segundo. Usar revisões distintas mesmo para
-- duas edições no mesmo segundo, incluindo operações feitas no modo normal.
CREATE TABLE offline_revisions (
  kind TEXT NOT NULL,
  row_id INTEGER NOT NULL,
  revision TEXT NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  PRIMARY KEY (kind, row_id)
) WITHOUT ROWID;
INSERT INTO offline_revisions(kind, row_id) SELECT 'item', id FROM items;
CREATE TRIGGER offline_item_insert AFTER INSERT ON items BEGIN
  INSERT OR REPLACE INTO offline_revisions(kind, row_id) VALUES ('item', NEW.id);
END;
CREATE TRIGGER offline_item_update AFTER UPDATE ON items BEGIN
  UPDATE offline_revisions SET revision = lower(hex(randomblob(16))) WHERE kind = 'item' AND row_id = NEW.id;
END;
CREATE TRIGGER offline_item_delete AFTER DELETE ON items BEGIN
  DELETE FROM offline_revisions WHERE kind = 'item' AND row_id = OLD.id;
END;
INSERT INTO offline_revisions(kind, row_id) SELECT 'meal', id FROM plan_entries;
CREATE TRIGGER offline_meal_insert AFTER INSERT ON plan_entries BEGIN
  INSERT OR REPLACE INTO offline_revisions(kind, row_id) VALUES ('meal', NEW.id);
END;
-- Uma alteração do nome do item também copia o título para o plano.
-- Essa cópia, por si só, não altera os campos editáveis da refeição.
CREATE TRIGGER offline_meal_update AFTER UPDATE ON plan_entries
WHEN (NEW.item_id IS NULL AND OLD.title IS NOT NEW.title)
  OR OLD.item_id IS NOT NEW.item_id OR OLD.date IS NOT NEW.date OR OLD.slot IS NOT NEW.slot
  OR OLD.units IS NOT NEW.units OR OLD.person_id IS NOT NEW.person_id OR OLD.status IS NOT NEW.status
  OR OLD.prep_id IS NOT NEW.prep_id OR OLD.notes IS NOT NEW.notes OR OLD.thawed IS NOT NEW.thawed
BEGIN
  UPDATE offline_revisions SET revision = lower(hex(randomblob(16))) WHERE kind = 'meal' AND row_id = NEW.id;
END;
CREATE TRIGGER offline_meal_delete AFTER DELETE ON plan_entries BEGIN
  DELETE FROM offline_revisions WHERE kind = 'meal' AND row_id = OLD.id;
END;
