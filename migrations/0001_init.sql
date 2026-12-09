-- Schedule data moves out of src/schedule-*.json into D1, refreshed by the
-- Worker cron trigger. One row per league plus one row per match.

CREATE TABLE leagues (
  league_key   TEXT PRIMARY KEY,          -- 'id' | 'ph' | 'my' | 'mcc'
  league_name  TEXT NOT NULL,
  current_week INTEGER NOT NULL DEFAULT 1,
  last_updated TEXT NOT NULL DEFAULT '',
  synced_at    TEXT NOT NULL
);

CREATE TABLE matches (
  league_key TEXT NOT NULL,
  id         TEXT NOT NULL,               -- 'w1d1m1', positional like the JSON
  team_a     TEXT NOT NULL,
  team_b     TEXT NOT NULL,
  score_a    INTEGER NOT NULL DEFAULT 0,
  score_b    INTEGER NOT NULL DEFAULT 0,
  date       TEXT,
  postponed  INTEGER NOT NULL DEFAULT 0,
  sort_index INTEGER NOT NULL             -- preserves ALL_MATCHES order for the UI
);

-- PRIMARY KEY already covers (league_key, id) lookups; this index serves the
-- ordered read of a whole league.
CREATE INDEX idx_matches_league_sort ON matches (league_key, sort_index);
