import { tableFor } from './db.js'

const ENTITIES = {
  prospects: 'Prospect',
  leads: 'Lead',
  appointments: 'Appointment',
  customers: 'Customer',
}
const FIELDS = {
  prospects: [
    'customerName',
    'locationAddress',
    'ownerName',
    'phone',
    'email',
    'lat',
    'lng',
    'status',
    'pipelineStage',
    'systemSize',
    'concerns',
    'technicianNotes',
    'decisionReason',
  ],
  leads: ['prospectId', 'stage', 'qual', 'consultation'],
  appointments: [
    'customerName',
    'address',
    'date',
    'time',
    'durationMin',
    'lat',
    'lng',
    'notes',
    'done',
  ],
  customers: ['name', 'phone'],
}
// Two records with the same values here are the same record.
const SAME = {
  prospects: ['locationAddress'],
  leads: ['prospectId'],
  appointments: ['address', 'date', 'time'],
  customers: ['phone'],
}

const pick = (entity, item) =>
  Object.fromEntries(
    [...FIELDS[entity], 'externalId']
      .filter((field) => item[field] !== undefined)
      .map((field) => [field, item[field]]),
  )
const refuse = (status, code, details) =>
  Response.json({ ok: false, code, details }, { status })
const digest = async (value) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))

async function allowed(req) {
  const key = process.env.SOLAR360_SYNC_KEY || ''
  if (key.length < 16) return false
  const [sent, expected] = await Promise.all([
    digest(req.headers.get('X-Integration-Key') || ''),
    digest(key),
  ])
  return sent.reduce((difference, byte, i) => difference | (byte ^ expected[i]), 0) === 0
}

export async function solar360Integration(req) {
  if (!(await allowed(req))) return refuse(401, 'unauthorized')
  const body = (await req.json().catch(() => null)) ?? {}
  const { action, entity, id, data, limit = 50, offset = 0 } = body
  if (!Object.hasOwn(ENTITIES, entity || '')) return refuse(404, 'unknown_entity')
  const table = tableFor(ENTITIES[entity])
  const present = (item) => ({ id: item.id, ...pick(entity, item) })
  const byId = async () => (await table.filter({ id: String(id) }))[0]

  try {
    if (action === 'read' && !id) {
      const records = await table.list(Math.min(Number(limit) || 50, 200), Number(offset) || 0)
      return Response.json({ ok: true, records: records.map(present) })
    }
    if (action === 'create') {
      if (!data?.externalId) return refuse(400, 'validation_failed')
      const [known] = await table.filter({ externalId: String(data.externalId) })
      if (known) return Response.json({ ok: true, created: false, record: present(known) })
      const [match] = await table.filter(
        Object.fromEntries(SAME[entity].map((field) => [field, data[field]])),
      )
      if (match) return refuse(409, 'duplicate_record', { existingId: match.id })
      const created = await table.create(pick(entity, data))
      return Response.json({ ok: true, created: true, record: present(created) }, { status: 201 })
    }
    const current = id && (await byId())
    if (!current) return refuse(404, 'not_found')
    if (action === 'read') return Response.json({ ok: true, record: present(current) })
    if (action !== 'update') return refuse(400, 'unknown_action')
    // Only records the other app sent may be changed from there.
    if (!String(current.externalId || '').startsWith('volt360:')) {
      return refuse(409, 'read_only_record')
    }
    const { externalId, ...changes } = pick(entity, data || {})
    await table.update(current.id, changes)
    return Response.json({ ok: true, record: present(await byId()) })
  } catch (error) {
    // Postgres class 22: a value does not fit its column, so retrying cannot help.
    if (error.code?.startsWith('22')) return refuse(400, 'validation_failed')
    console.error('solar360Integration failed', error.name, error.code)
    return refuse(503, 'unavailable')
  }
}
