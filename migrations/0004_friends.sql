-- Friendships. Each one is stored twice, once for either side, so that a list needs only one lookup.
-- `seen` is 0 until the player has looked at a friend who was added by the other side.
CREATE TABLE friends (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  seen       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, friend_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX friends_friend ON friends(friend_id);

-- Who helped whose city, at most once a day (days since 1970, UTC). `seen` turns 1 when the owner has received their share.
CREATE TABLE helps (
  city   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  helper TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day    INTEGER NOT NULL,
  seen   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (city, helper, day)
) STRICT, WITHOUT ROWID;
CREATE INDEX helps_helper ON helps(helper);
CREATE INDEX helps_day ON helps(day);

-- What the rankings show of a city. `ranked` is 1 for players who chose to appear in the world ranking.
CREATE TABLE scores (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  era     INTEGER NOT NULL,
  score   INTEGER NOT NULL,
  ranked  INTEGER NOT NULL DEFAULT 0
) STRICT, WITHOUT ROWID;
CREATE INDEX scores_ranked ON scores(score DESC) WHERE ranked = 1;
