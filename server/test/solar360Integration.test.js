import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { app } from '../src/app.js'
import { applySchema, pool } from '../src/db.js'

const KEY = 'test-key-0123456789'
const run = randomUUID()
let url

const call = async (body, key = KEY) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { 'X-Integration-Key': key }) },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}
const create = (entity, data) => call({ action: 'create', entity, data })

const SAMPLES = {
  prospects: {
    customerName: 'Ana',
    locationAddress: `1 Main St ${run}`,
    ownerName: 'Bo',
    phone: '+15550100',
    email: 'ana@example.com',
    lat: 39.1,
    lng: -84.51,
    status: 'new',
    pipelineStage: 'survey',
    systemSize: 8.5,
    concerns: ['shade', 'HOA'],
    technicianNotes: 'note',
    decisionReason: 'price',
  },
  leads: { prospectId: run, stage: 'open', qual: { score: 3 }, consultation: 'booked' },
  appointments: {
    customerName: 'Ana',
    address: `1 Main St ${run}`,
    date: '2027-01-05',
    time: '09:30',
    durationMin: 45,
    lat: 39.1,
    lng: -84.51,
    notes: 'gate',
    done: false,
  },
  customers: { name: 'Ana', phone: run },
}

before(async () => {
  process.env.SOLAR360_SYNC_KEY = KEY
  await applySchema()
  await new Promise((resolve) => app.listen(0, resolve))
  url = `http://localhost:${app.address().port}/functions/solar360Integration`
})

after(async () => {
  for (const table of ['Prospect', 'Lead', 'Appointment', 'Customer']) {
    await pool.query(`delete from "${table}" where "externalId" like $1`, [`%${run}%`])
  }
  await pool.end()
  app.closeAllConnections()
  app.close()
})

test('answers 401 without the right key', async () => {
  const read = { action: 'read', entity: 'customers' }
  assert.equal((await call(read, null)).status, 401)
  assert.equal((await call(read, 'wrong-key-0123456789')).status, 401)
  assert.equal((await fetch(url)).status, 401)
  try {
    process.env.SOLAR360_SYNC_KEY = 'short'
    assert.equal((await call(read, 'short')).status, 401)
    delete process.env.SOLAR360_SYNC_KEY
    assert.equal((await call(read, '')).status, 401)
  } finally {
    process.env.SOLAR360_SYNC_KEY = KEY
  }
  assert.equal((await call(read)).status, 200)
})

for (const [entity, sample] of Object.entries(SAMPLES)) {
  test(`creates, matches, reads and updates ${entity}`, async () => {
    const data = { ...sample, externalId: `volt360:${run}` }
    const created = await create(entity, data)
    assert.equal(created.status, 201)
    const { id, ...fields } = created.body.record
    assert.deepEqual(fields, data)

    const again = await create(entity, data)
    assert.equal(again.status, 200)
    assert.equal(again.body.created, false)
    assert.equal(again.body.record.id, id)

    const duplicate = await create(entity, { ...sample, externalId: `volt360:other-${run}` })
    assert.equal(duplicate.status, 409)
    assert.deepEqual(duplicate.body, {
      ok: false,
      code: 'duplicate_record',
      details: { existingId: id },
    })

    const field = Object.keys(sample)[0]
    const updated = await call({
      action: 'update',
      entity,
      id,
      data: { [field]: `changed ${run}`, externalId: 'volt360:hijack' },
    })
    assert.deepEqual(updated.body.record, { id, ...data, [field]: `changed ${run}` })
    assert.deepEqual((await call({ action: 'read', entity, id })).body.record, updated.body.record)
  })
}

test('refuses to update records the other app did not send', async () => {
  const { body } = await create('customers', { name: 'Own', externalId: `own:${run}` })
  const refused = await call({
    action: 'update',
    entity: 'customers',
    id: body.record.id,
    data: { name: 'Changed' },
  })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.code, 'read_only_record')
})

test('records without a SAME value are not duplicates of each other', async () => {
  assert.equal((await create('customers', { externalId: `volt360:a-${run}` })).status, 201)
  assert.equal((await create('customers', { externalId: `volt360:b-${run}` })).status, 201)
})

test('pages through a list', async () => {
  const page = (limit, offset) => call({ action: 'read', entity: 'customers', limit, offset })
  const both = (await page(2, 0)).body.records
  assert.equal(both.length, 2)
  assert.deepEqual((await page(1, 1)).body.records, [both[1]])
})

test('answers bad requests with the matching code', async () => {
  const expectRefusal = async (body, status, code) => {
    const response = await call(body)
    assert.deepEqual([response.status, response.body.code], [status, code])
  }
  await expectRefusal({ action: 'read', entity: 'users' }, 404, 'unknown_entity')
  await expectRefusal('null', 404, 'unknown_entity')
  await expectRefusal('{broken', 404, 'unknown_entity')
  await expectRefusal({ action: 'read', entity: 'leads', id: 'nope' }, 404, 'not_found')
  const { body } = await create('leads', { externalId: `volt360:action-${run}` })
  await expectRefusal(
    { action: 'delete', entity: 'leads', id: body.record.id },
    400,
    'unknown_action',
  )
  await expectRefusal({ action: 'create', entity: 'leads', data: {} }, 400, 'validation_failed')
  await expectRefusal(
    { action: 'create', entity: 'prospects', data: { externalId: `x:${run}`, lat: 'north' } },
    400,
    'validation_failed',
  )
})
