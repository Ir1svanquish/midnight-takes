export class StudioStore {
  constructor(storage, hourlyCalls) {
    this.storage = storage;
    this.sql = storage.sql;
    this.hourlyCalls = hourlyCalls;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS til_cases (
      player TEXT PRIMARY KEY, expires INTEGER NOT NULL, state TEXT NOT NULL
    )`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS til_case_expiry ON til_cases(expires)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS model_budget (
      id INTEGER PRIMARY KEY, expires INTEGER NOT NULL, calls INTEGER NOT NULL
    )`);
  }

  get(player) {
    const row = this.sql.exec('SELECT state FROM til_cases WHERE player = ?', player).toArray()[0];
    if (!row) return undefined;
    const state = JSON.parse(row.state);
    state.used = new Set(state.used);
    return state;
  }

  set(player, state) {
    const { pool, used, ...saved } = state;
    this.sql.exec(`INSERT INTO til_cases (player, expires, state) VALUES (?, ?, ?)
      ON CONFLICT(player) DO UPDATE SET expires = excluded.expires, state = excluded.state`,
    player, state.until, JSON.stringify({ ...saved, used: [...used] }));
  }

  prune(now, player) {
    this.sql.exec('DELETE FROM til_cases WHERE expires <= ?', now);
    this.sql.exec(`DELETE FROM til_cases WHERE player IN (
      SELECT player FROM til_cases WHERE player != ? ORDER BY expires DESC, player LIMIT -1 OFFSET 499
    )`, player);
  }

  take(_name, now = Date.now()) {
    return this.storage.transactionSync(() => {
      const row = this.sql.exec('SELECT expires, calls FROM model_budget WHERE id = 1').toArray()[0];
      if (row && row.expires > now) {
        if (row.calls >= this.hourlyCalls) return false;
        this.sql.exec('UPDATE model_budget SET calls = calls + 1 WHERE id = 1');
      } else {
        this.sql.exec('INSERT OR REPLACE INTO model_budget (id, expires, calls) VALUES (1, ?, 1)', now + 3600000);
      }
      return true;
    });
  }
}
