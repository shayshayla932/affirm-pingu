-- Puff: Sign in with Apple (required on iOS when Google sign-in is offered)
ALTER TABLE users ADD COLUMN apple_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_apple ON users(apple_sub);
