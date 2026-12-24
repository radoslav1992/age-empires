-- Players. A guest is a user without an email; registering fills in the rest and keeps the city.
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT UNIQUE,
  password_hash TEXT,
  created_at    INTEGER NOT NULL,
  CHECK ((email IS NULL) = (password_hash IS NULL))
) STRICT;

-- Only a SHA-256 of each cookie token is stored, so a leaked table cannot be used to sign in.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_user ON sessions(user_id);

-- One city per player. `state` is the GameState JSON; `rev` rises with every write and guards against lost updates.
CREATE TABLE cities (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state      TEXT NOT NULL CHECK (json_valid(state)),
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
) STRICT;

-- Diamond purchases. An order credits its city once, when it goes from pending to paid.
CREATE TABLE orders (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack        TEXT NOT NULL,
  diamonds    INTEGER NOT NULL CHECK (diamonds > 0),
  price_cents INTEGER NOT NULL,
  provider    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_at  INTEGER NOT NULL,
  paid_at     INTEGER
) STRICT;
CREATE INDEX orders_user ON orders(user_id);
