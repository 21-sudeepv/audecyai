-- D1 table for AI audit requests from audecyai.com (bind the database to the Pages project as LEADS_DB)
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL,
  phone TEXT,
  industry TEXT,
  assets TEXT,
  fleet TEXT,
  pains TEXT,
  notes TEXT,
  page TEXT,
  country TEXT
);
CREATE INDEX IF NOT EXISTS leads_created ON leads (created_at);
