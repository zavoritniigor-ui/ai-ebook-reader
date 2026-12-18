// A Cloudflare D1 binding for unit tests, on a real SQLite: Node's own node:sqlite where the Node version has it, otherwise
// Python's sqlite3 (one short python3 run per statement, on a temporary database file). Only what functions/_meter.js uses:
// prepare(sql).bind(...).first() / .all() / .run(), and batch([...]).
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PY = `
import json, sqlite3, sys
con = sqlite3.connect(sys.argv[1]); con.row_factory = sqlite3.Row
out = []
for sql, params in json.loads(sys.stdin.read()):
    cur = con.execute(sql, params)
    rows = [dict(r) for r in cur.fetchall()] if cur.description else []
    out.append({"rows": rows, "changes": cur.rowcount if cur.rowcount >= 0 else 0})
con.commit()
print(json.dumps(out))
`;

async function engine() {
    try {
        if (process.env.D1_FAKE_PYTHON) throw new Error('python asked for');   // to try the Node 20 (CI) path on a newer Node
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        return list => list.map(([sql, params]) => {
            const st = db.prepare(sql);
            if (/^\s*(SELECT|INSERT[\s\S]*RETURNING)/i.test(sql)) return { rows: st.all(...params).map(r => ({ ...r })), changes: 0 };
            const info = st.run(...params);
            return { rows: [], changes: Number(info.changes) };
        });
    } catch (e) {
        const file = join(mkdtempSync(join(tmpdir(), 'd1-')), 'db.sqlite');
        return list => JSON.parse(execFileSync('python3', ['-c', PY, file], { input: JSON.stringify(list) }).toString());
    }
}

export async function fakeD1() {
    const exec = await engine();
    const stmt = (sql, params = []) => ({
        sql, params,
        bind: (...p) => stmt(sql, p),
        first: async () => exec([[sql, params]])[0].rows[0] || null,
        all: async () => ({ results: exec([[sql, params]])[0].rows }),
        run: async () => ({ meta: { changes: exec([[sql, params]])[0].changes } })
    });
    return {
        prepare: sql => stmt(sql),
        batch: async list => exec(list.map(s => [s.sql, s.params])).map(r => ({ results: r.rows, meta: { changes: r.changes } }))
    };
}
