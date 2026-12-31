-- Requests sent from the site's forms: a walkthrough of a visitor's own pull
-- request, or a note when Descry runs on Windows or Linux.
CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('waitlist', 'pr_walkthrough')),
  email TEXT NOT NULL,
  platforms TEXT CHECK (platforms IN ('windows', 'linux', 'both')),
  pr_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  done_at TEXT,
  user_agent TEXT,
  country TEXT
);

-- One pending request per email and pull request, and one pending waitlist
-- entry per email. The endpoint inserts with INSERT OR IGNORE, so a repeat
-- submission is accepted without adding a row.
CREATE UNIQUE INDEX requests_one_pending
  ON requests (type, email, COALESCE(pr_url, ''))
  WHERE status = 'pending';
