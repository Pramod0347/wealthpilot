import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  figure, indicatorBadge, istDay, madeAt, readClaim, riskTone, rsiTone, trendLabel, trendTone,
} from '../src/lib/researchLabels.ts'

test('trend labels sent by the backend get the right tone', () => {
  assert.equal(trendTone('Bullish'), 'good')
  assert.equal(trendTone('Bullish (Golden Alignment)'), 'good')
  assert.equal(trendTone('Bearish Crossover'), 'bad')
  assert.equal(trendTone('Neutral'), 'none')
  assert.equal(trendLabel('Bearish (Death Cross Alignment)'), 'Falling')
  assert.equal(trendLabel(undefined), 'Mixed')
})

test('RSI and risk labels', () => {
  assert.equal(rsiTone('Overbought'), 'warn')
  assert.equal(rsiTone('Neutral'), 'none')
  assert.equal(riskTone('Low Risk'), 'good')
  assert.equal(riskTone('Elevated Risk'), 'bad')
  assert.equal(riskTone('Not enough data'), 'none')
})

test('missing or unused measures get no risk badge', () => {
  assert.equal(indicatorBadge('NOT_AVAILABLE'), null)
  assert.equal(indicatorBadge('NOT_USED'), null)
  assert.deepEqual(indicatorBadge('HIGH'), { label: 'High risk', tone: 'bad' })
})

test('zero is a figure, missing is not', () => {
  assert.equal(figure(0, 'x'), '0x')
  assert.equal(figure(null, 'x'), 'Not available')
  assert.equal(figure(22.137, 'x', 1), '22.1x')
  assert.equal(figure(-31.7, '%'), '-31.7%')
})

test('old and new claims read the same way', () => {
  assert.deepEqual(readClaim('Old text'), { text: 'Old text', source_ids: [] })
  assert.deepEqual(readClaim({ text: 'New', source_ids: ['n1'] }), { text: 'New', source_ids: ['n1'] })
})

test('days follow Indian time', () => {
  assert.equal(istDay(new Date('2026-12-23T20:00:00Z')), '2026-12-24')
  const now = new Date('2026-12-23T10:00:00Z')
  assert.match(madeAt('2026-12-23T04:42:00Z', now), /^today, 10:12/)
  assert.match(madeAt('2026-12-18T04:42:00Z', now), /^18 Dec, 10:12/)
})
