// Creates or updates the tables (all in the "relaxation" schema). Run once per database:
//   npm run db:migrate -w server        (reads DATABASE_URL from server/.dev.vars)
import { readFileSync } from 'node:fs'
import pg from 'pg'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set (server/.dev.vars).')
const client = new pg.Client({ connectionString: url })
await client.connect()
await client.query(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'))
await client.end()
console.log('Database is up to date.')
