-- Historical seasons: league-key rows gain a season column so S17/MCC S7 can
-- live beside the current S18/MCC S8. Existing rows are season 18.

CREATE TABLE leagues_new (
  league_key   TEXT NOT NULL,
  season       INTEGER NOT NULL,
  league_name  TEXT NOT NULL,
  current_week INTEGER NOT NULL DEFAULT 1,
  last_updated TEXT NOT NULL DEFAULT '',
  synced_at    TEXT NOT NULL,
  PRIMARY KEY (league_key, season)
);

INSERT INTO leagues_new (league_key, season, league_name, current_week, last_updated, synced_at)
SELECT league_key, 18, league_name, current_week, last_updated, synced_at FROM leagues;

DROP TABLE leagues;
ALTER TABLE leagues_new RENAME TO leagues;

CREATE TABLE matches_new (
  league_key TEXT NOT NULL,
  season     INTEGER NOT NULL,
  id         TEXT NOT NULL,
  team_a     TEXT NOT NULL,
  team_b     TEXT NOT NULL,
  score_a    INTEGER NOT NULL DEFAULT 0,
  score_b    INTEGER NOT NULL DEFAULT 0,
  date       TEXT,
  postponed  INTEGER NOT NULL DEFAULT 0,
  sort_index INTEGER NOT NULL,
  PRIMARY KEY (league_key, season, id)
);

INSERT INTO matches_new (league_key, season, id, team_a, team_b, score_a, score_b, date, postponed, sort_index)
SELECT league_key, 18, id, team_a, team_b, score_a, score_b, date, postponed, sort_index FROM matches;

DROP TABLE matches;
ALTER TABLE matches_new RENAME TO matches;

CREATE INDEX idx_matches_league_season_sort ON matches (league_key, season, sort_index);
