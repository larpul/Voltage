import { readFile } from 'node:fs/promises'
import pg from 'pg'

const JSON_COLUMNS = new Set(['systemSize', 'concerns', 'qual', 'consultation'])

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })
// Without a listener, a dropped idle connection would stop the process.
pool.on('error', (error) => console.error('Idle database connection failed', error.code))

export async function applySchema() {
  await pool.query(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'))
}

const quote = (name) => pg.escapeIdentifier(name)
const toParam = ([column, value]) => (JSON_COLUMNS.has(column) ? JSON.stringify(value) : value)

/** Table and column names must come from code, never from a request. */
export function tableFor(name) {
  const table = quote(name)
  const rows = async (sql, params) => (await pool.query(sql, params)).rows

  return {
    list: (limit, offset) =>
      rows(`select * from ${table} order by "created_date", "id" limit $1 offset $2`, [
        limit,
        offset,
      ]),

    // A missing value matches nothing, because SQL never treats null as equal.
    filter: (where) => {
      const entries = Object.entries(where)
      const conditions = entries.map(([column], i) => `${quote(column)} = $${i + 1}`)
      return rows(
        `select * from ${table} where ${conditions.join(' and ')} limit 1`,
        entries.map(toParam),
      )
    },

    create: async (record) => {
      const entries = Object.entries(record)
      const columns = entries.map(([column]) => quote(column))
      const values = entries.map((_, i) => `$${i + 1}`)
      const [created] = await rows(
        `insert into ${table} (${columns.join(', ')}) values (${values.join(', ')}) returning *`,
        entries.map(toParam),
      )
      return created
    },

    update: async (id, changes) => {
      const entries = Object.entries(changes)
      const assignments = entries.map(([column], i) => `${quote(column)} = $${i + 2}`)
      await rows(
        `update ${table} set ${[...assignments, '"updated_date" = now()'].join(', ')} where "id" = $1`,
        [id, ...entries.map(toParam)],
      )
    },
  }
}
