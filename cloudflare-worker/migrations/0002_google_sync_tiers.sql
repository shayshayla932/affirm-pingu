-- Puff: Google sign-in, cloud sync, subscription tiers, daily chat usage
ALTER TABLE users ADD COLUMN google_sub TEXT;
ALTER TABLE users ADD COLUMN display_name TEXT;
ALTER TABLE users ADD COLUMN tier TEXT NOT NULL DEFAULT 'free';      -- free | plus | pro
ALTER TABLE users ADD COLUMN tier_expires_at TEXT;                   -- ISO time, NULL = no expiry
ALTER TABLE users ADD COLUMN tier_source TEXT;                       -- revenuecat | manual | legacy

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google ON users(google_sub);

-- One JSON snapshot of the user's app data (diary, profile, affirmations, chat…)
CREATE TABLE IF NOT EXISTS user_data (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,          -- ms since epoch, set by the server
  bytes INTEGER NOT NULL DEFAULT 0
);

-- Chat rounds per user per local day (free tier limit)
CREATE TABLE IF NOT EXISTS usage_daily (
  user_id INTEGER NOT NULL,
  day TEXT NOT NULL,                    -- YYYY-MM-DD in the user's timezone
  chats INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
