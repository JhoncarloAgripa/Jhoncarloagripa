// The database of chats and messages. The server writes to it, and Jhoncarlo's inbox reads it.

export const KEPT_DAYS = 7; // both pages tell visitors this number, so change it in content/portfolio.json too
export const PER_PAGE = 30;

const DAY = 86_400_000;

export class Records {
  #database;
  #now;

  constructor(database, now = Date.now) {
    this.#database = database;
    this.#now = now;
  }

  #run(sql, ...values) {
    return this.#database.prepare(sql).bind(...values);
  }

  #time() {
    return new Date(this.#now()).toISOString();
  }

  /** The chat itself, new or continued. Something new in it makes it unread again. */
  #open(chat, at) {
    return this.#run(
      `INSERT INTO chats (id, started, latest) VALUES (?1, ?2, ?2)
       ON CONFLICT (id) DO UPDATE SET latest = excluded.latest, seen = 0`, chat, at);
  }

  // ---------- For the server ----------

  /** Keeps a question and, when there was one, its answer. */
  async exchange(chat, question, answer) {
    const at = this.#time();
    const line = (who, words) => this.#run("INSERT INTO lines (chat, at, who, words) VALUES (?1, ?2, ?3, ?4)", chat, at, who, words);
    await this.#database.batch([this.#open(chat, at), line("visitor", question), ...(answer ? [line("ezeekiel", answer)] : [])]);
  }

  /** Keeps a message for Jhoncarlo. Says whether this same message was emailed before. */
  async message({ id, chat, name, email, words }) {
    const at = this.#time();
    await this.#database.batch([
      this.#open(chat, at),
      this.#run("INSERT INTO messages (id, chat, at, name, email, words) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (id) DO NOTHING", id, chat, at, name, email, words),
    ]);
    const kept = await this.#run("SELECT emailed FROM messages WHERE id = ?1", id).first();
    return kept.emailed === 1;
  }

  async emailed(id, chat) {
    await this.#run("UPDATE messages SET emailed = 1 WHERE id = ?1 AND chat = ?2", id, chat).run();
  }

  /** Deletes the chats in which nothing was said for KEPT_DAYS, with their messages. */
  async clear() {
    const before = new Date(this.#now() - KEPT_DAYS * DAY).toISOString();
    await this.#run("DELETE FROM chats WHERE latest < ?1", before).run();
  }

  // ---------- For the inbox ----------

  /** One page of chats, newest first, and whether there are more. */
  async list({ find = "", withMessage = false, page = 1 } = {}) {
    const { results } = await this.#run(
      `SELECT id, latest, seen,
         (SELECT words FROM lines WHERE chat = chats.id AND who = 'visitor' ORDER BY id LIMIT 1) AS opening,
         (SELECT count(*) FROM lines WHERE chat = chats.id AND who = 'visitor') AS questions,
         (SELECT group_concat(name, ', ') FROM messages WHERE chat = chats.id) AS writers,
         (SELECT count(*) FROM messages WHERE chat = chats.id AND emailed = 0) AS notEmailed
       FROM chats
       WHERE (?1 = ''
           OR EXISTS (SELECT 1 FROM lines WHERE chat = chats.id AND instr(lower(words), lower(?1)))
           OR EXISTS (SELECT 1 FROM messages WHERE chat = chats.id AND instr(lower(name || ' ' || email || ' ' || words), lower(?1))))
         AND (?2 = 0 OR EXISTS (SELECT 1 FROM messages WHERE chat = chats.id))
       ORDER BY latest DESC LIMIT ?3 OFFSET ?4`,
      find, withMessage ? 1 : 0, PER_PAGE + 1, (page - 1) * PER_PAGE).all();
    return { chats: results.slice(0, PER_PAGE), more: results.length > PER_PAGE };
  }

  async unread() {
    return (await this.#run("SELECT count(*) AS n FROM chats WHERE seen = 0").first()).n;
  }

  /** One whole chat, lines and messages in the order they came, or null. Reading it marks it as seen. */
  async read(id) {
    const chat = await this.#run("SELECT id, started, latest FROM chats WHERE id = ?1", id).first();
    if (!chat) return null;
    const lines = await this.#run("SELECT at, who, words FROM lines WHERE chat = ?1 ORDER BY id", id).all();
    const messages = await this.#run("SELECT at, name, email, words, emailed FROM messages WHERE chat = ?1 ORDER BY at", id).all();
    await this.#run("UPDATE chats SET seen = 1 WHERE id = ?1", id).run();
    return { ...chat, said: [...lines.results, ...messages.results].sort((a, b) => a.at.localeCompare(b.at)) };
  }

  async remove(id) {
    await this.#run("DELETE FROM chats WHERE id = ?1", id).run();
  }
}
