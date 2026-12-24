-- When the player proved they own the address, by a confirmation link or a password reset.
ALTER TABLE users ADD COLUMN email_verified_at INTEGER;

-- Links sent by email. Only a SHA-256 of each token is stored. Used links stay for a day with expires_at = 0,
-- because the rows also limit how many emails an account can trigger.
CREATE TABLE email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX email_tokens_user ON email_tokens(user_id, purpose, created_at);

-- Finds cities nobody has visited for a long time.
CREATE INDEX cities_updated ON cities(updated_at);
