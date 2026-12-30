-- Uma operação pode alterar também o stock ou as refeições da preparação.
ALTER TABLE offline_receipts ADD COLUMN effects TEXT NOT NULL DEFAULT '{}';

INSERT INTO offline_revisions(kind, row_id) SELECT 'prep', id FROM preparations;
CREATE TRIGGER offline_prep_insert AFTER INSERT ON preparations BEGIN
  INSERT INTO offline_revisions(kind, row_id) VALUES ('prep', NEW.id);
END;
CREATE TRIGGER offline_prep_update AFTER UPDATE ON preparations BEGIN
  UPDATE offline_revisions SET revision = lower(hex(randomblob(16)))
    WHERE kind = 'prep' AND row_id = NEW.id;
END;
CREATE TRIGGER offline_prep_delete AFTER DELETE ON preparations BEGIN
  DELETE FROM offline_revisions WHERE kind = 'prep' AND row_id = OLD.id;
END;

-- Alterar um ingrediente também invalida a cópia da preparação que o contém.
CREATE TRIGGER offline_ingredient_insert AFTER INSERT ON prep_ingredients BEGIN
  UPDATE offline_revisions SET revision = lower(hex(randomblob(16)))
    WHERE kind = 'prep' AND row_id = NEW.prep_id;
END;
CREATE TRIGGER offline_ingredient_update AFTER UPDATE ON prep_ingredients BEGIN
  UPDATE offline_revisions SET revision = lower(hex(randomblob(16)))
    WHERE kind = 'prep' AND row_id = NEW.prep_id;
END;
CREATE TRIGGER offline_ingredient_delete AFTER DELETE ON prep_ingredients BEGIN
  UPDATE offline_revisions SET revision = lower(hex(randomblob(16)))
    WHERE kind = 'prep' AND row_id = OLD.prep_id;
END;
