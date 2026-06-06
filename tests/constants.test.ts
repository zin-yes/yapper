import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IPC, CLONE_SCRIPT, MIN_SAMPLE_SECONDS, PIPER_CATALOG } from '../src/shared/constants.ts'

test('every IPC channel is a unique, non-empty string', () => {
  const values = Object.values(IPC)
  for (const v of values) {
    assert.equal(typeof v, 'string')
    assert.ok(v.length > 0)
  }
  assert.equal(new Set(values).size, values.length, 'IPC channel names must be unique')
})

test('clone script provides enough sentences to read', () => {
  assert.ok(CLONE_SCRIPT.length >= 3)
  assert.ok(CLONE_SCRIPT.every((s) => typeof s === 'string' && s.length > 0))
})

test('minimum sample length is positive', () => {
  assert.ok(MIN_SAMPLE_SECONDS > 0)
})

test('the default voice is present in the catalog', () => {
  assert.ok(PIPER_CATALOG.some((c) => c.model === 'en_US-amy-medium'))
})
