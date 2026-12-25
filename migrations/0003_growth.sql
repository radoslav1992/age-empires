-- The code in a player's public link. Null while they are not sharing.
ALTER TABLE cities ADD COLUMN share TEXT;
CREATE UNIQUE INDEX cities_share ON cities(share);

-- Diamonds from invited friends, added to the city the next time its owner opens the game.
ALTER TABLE cities ADD COLUMN gift INTEGER NOT NULL DEFAULT 0;

-- Whose link brought this player here, and whether that friend has been rewarded for it.
ALTER TABLE users ADD COLUMN invited_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN invite_done INTEGER NOT NULL DEFAULT 0;
CREATE INDEX users_invited ON users(invited_by);

-- The payment provider's own id for an order.
ALTER TABLE orders ADD COLUMN ref TEXT;
CREATE UNIQUE INDEX orders_ref ON orders(ref);
