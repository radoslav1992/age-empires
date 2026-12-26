-- Purchases a player withdrew from, at most once per order. The row is written together with the change to the city.
-- What still has to be done is empty: refunded_cents until the money is on its way back, and mailed_at until the
-- confirmation was sent. `email` is null when no confirmation is due.
CREATE TABLE withdrawals (
  id             TEXT PRIMARY KEY,
  order_id       TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  email          TEXT,
  diamonds       INTEGER NOT NULL CHECK (diamonds > 0),
  created_at     INTEGER NOT NULL,
  refunded_cents INTEGER,
  mailed_at      INTEGER
) STRICT;
