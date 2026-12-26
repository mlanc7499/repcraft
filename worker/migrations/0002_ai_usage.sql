-- Daily AI-estimate counts, so the free allowance is shared fairly. key is a SHA-256 of the day
-- and the caller's address ('*' is the total for the day); rows older than today are deleted.
CREATE TABLE ai_usage (
  key TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, day)
);
