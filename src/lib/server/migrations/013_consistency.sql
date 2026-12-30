-- Não inferir datas anteriores nem movimentos a partir de dados históricos.
ALTER TABLE prep_outputs ADD COLUMN moved INTEGER NOT NULL DEFAULT 0;
ALTER TABLE prep_outputs ADD COLUMN prior_dates TEXT;
CREATE TABLE push_attempts (
  subscription_id INTEGER NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  date TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  retry_at INTEGER,
  PRIMARY KEY(subscription_id, kind, date)
);
CREATE TRIGGER push_reset_attempts AFTER UPDATE OF user_id ON push_subscriptions
WHEN OLD.user_id <> NEW.user_id BEGIN
  DELETE FROM push_attempts WHERE subscription_id=NEW.id;
END;
