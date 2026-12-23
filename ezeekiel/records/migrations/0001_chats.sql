-- What visitors and Ezeekiel said to each other, and the messages he passed on. Everything goes after KEPT_DAYS (records.js).

CREATE TABLE chats (
  id TEXT PRIMARY KEY,               -- made up by the visitor's page, and different on every visit
  started TEXT NOT NULL,             -- all times are written as 2026-12-23T10:00:00.000Z
  latest TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0    -- 1 once Jhoncarlo has opened it
);
CREATE INDEX chats_latest ON chats (latest);

CREATE TABLE lines (
  id INTEGER PRIMARY KEY,
  chat TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  who TEXT NOT NULL CHECK (who IN ('visitor', 'ezeekiel')),
  words TEXT NOT NULL
);
CREATE INDEX lines_chat ON lines (chat, id);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,               -- made up by the page, so pressing "Send" twice never sends two emails
  chat TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  words TEXT NOT NULL,
  emailed INTEGER NOT NULL DEFAULT 0 -- 1 once the email is on its way
);
CREATE INDEX messages_chat ON messages (chat);
