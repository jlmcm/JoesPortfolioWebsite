CREATE TABLE IF NOT EXISTS scores (
  nonce TEXT PRIMARY KEY,
  rules INTEGER NOT NULL,
  nickname TEXT NOT NULL,
  score INTEGER NOT NULL CHECK(score > 0),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS leaderboard_top
ON scores(rules, score DESC, created_at, nonce);
