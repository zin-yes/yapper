import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  upsertProfile,
  deleteProfile,
  setDefaultProfile,
  renameProfile,
  addHistory,
  resolveProfile,
  HISTORY_CAP
} from '../src/main/store-logic.ts'

const piper = (id, isDefault = false) => ({
  id,
  name: id,
  kind: 'piper',
  createdAt: 0,
  isDefault,
  piperModel: 'en_US-amy-medium'
})

test('upsertProfile adds a new profile', () => {
  const out = upsertProfile([], piper('a'))
  assert.equal(out.length, 1)
  assert.equal(out[0].id, 'a')
})

test('upsertProfile replaces an existing profile by id', () => {
  const out = upsertProfile([piper('a'), piper('b')], { ...piper('a'), name: 'renamed' })
  assert.equal(out.length, 2)
  assert.equal(out.find((p) => p.id === 'a').name, 'renamed')
})

test('upsertProfile with isDefault demotes all others (exclusivity)', () => {
  const start = [piper('a', true), piper('b', false)]
  const out = upsertProfile(start, piper('c', true))
  const defaults = out.filter((p) => p.isDefault)
  assert.equal(defaults.length, 1)
  assert.equal(defaults[0].id, 'c')
})

test('setDefaultProfile makes exactly one default', () => {
  const out = setDefaultProfile([piper('a', true), piper('b'), piper('c')], 'b')
  assert.deepEqual(
    out.filter((p) => p.isDefault).map((p) => p.id),
    ['b']
  )
})

test('deleteProfile removes by id', () => {
  const out = deleteProfile([piper('a'), piper('b')], 'a')
  assert.deepEqual(out.map((p) => p.id), ['b'])
})

test('renameProfile changes only the targeted profile', () => {
  const out = renameProfile([piper('a'), piper('b')], 'b', 'Bee')
  assert.equal(out.find((p) => p.id === 'b').name, 'Bee')
  assert.equal(out.find((p) => p.id === 'a').name, 'a')
})

test('addHistory prepends and caps length', () => {
  let hist = []
  for (let i = 0; i < HISTORY_CAP + 10; i++) {
    hist = addHistory(hist, {
      id: String(i),
      text: 't',
      voiceId: 'v',
      voiceName: 'V',
      createdAt: i
    })
  }
  assert.equal(hist.length, HISTORY_CAP)
  assert.equal(hist[0].id, String(HISTORY_CAP + 9)) // newest first
})

test('resolveProfile prefers requested id, then default, then undefined', () => {
  const profiles = [piper('a'), piper('b', true)]
  assert.equal(resolveProfile(profiles, 'a', 'b')?.id, 'a')
  assert.equal(resolveProfile(profiles, undefined, 'b')?.id, 'b')
  assert.equal(resolveProfile(profiles, undefined, null), undefined)
  assert.equal(resolveProfile(profiles, 'missing', 'b'), undefined)
})
