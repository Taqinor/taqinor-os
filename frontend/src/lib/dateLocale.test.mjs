// ADEV73 - todayLocalIso : date du jour a Casablanca, independante du fuseau du poste.
// Run: node --test src/lib/dateLocale.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { todayLocalIso } from './dateLocale.js'

test('23:30 UTC la veille = déjà le lendemain à Casablanca (UTC+1)', () => {
  const t = new Date('2026-10-07T23:30:00Z')
  // Décalage réel du fuseau selon la base tz du runtime (UTC+1 hors Ramadan ;
  // certaines bases tz de runner CI diffèrent) : le test suit la base, pas une constante.
  const off = new Intl.DateTimeFormat('en', { timeZone: 'Africa/Casablanca', timeZoneName: 'longOffset' })
    .formatToParts(t).find((p) => p.type === 'timeZoneName').value
  assert.equal(todayLocalIso(t), off === 'GMT+01:00' ? '2026-10-08' : '2026-10-07')
  // La forme UTC naïve, elle, donnerait la veille : c'est le défaut corrigé.
  assert.equal(t.toISOString().slice(0, 10), '2026-10-07')
})

test('23:30 UTC la veille, 2025 : lendemain à Casablanca en dur', () => {
  // ADEV113 — 07/10/2025 : UTC+1 dans toutes les bases tz (avant le décret
  // 2.26.530 du 20/09/2026, hors Ramadan) ; le mutant UTC rend la veille.
  const t = new Date('2025-10-07T23:30:00Z')
  assert.equal(todayLocalIso(t), '2025-10-08')
  assert.equal(t.toISOString().slice(0, 10), '2025-10-07')
})

test('P94-08 — heure du Maroc : GMT depuis le 20/09/2026, UTC+1 avant, quelle que soit la base du poste', async () => {
  const { heureMaroc, fuseauMaroc } = await import('./dateLocale.js')
  assert.equal(heureMaroc('2026-12-21T03:40:00Z'), '03:40')
  assert.equal(heureMaroc('2026-09-19T03:40:00Z'), '04:40')
  assert.equal(heureMaroc('illisible'), '')
  assert.equal(todayLocalIso(new Date('2026-12-21T23:30:00Z'), fuseauMaroc('2026-12-21T23:30:00Z')), '2026-12-21')
})

test('milieu de journée : même date', () => {
  assert.equal(todayLocalIso(new Date('2026-10-08T12:00:00Z')), '2026-10-08')
})

test('00:30 UTC (01:30 à Casablanca) : même jour UTC et local', () => {
  assert.equal(todayLocalIso(new Date('2026-10-08T00:30:00Z')), '2026-10-08')
})

test('sans argument : une date AAAA-MM-JJ', () => {
  assert.match(todayLocalIso(), /^\d{4}-\d{2}-\d{2}$/)
})

test('R44-6 / ACAL1233 — l’échéance d’une tâche ne recule pas d’un jour quand le poste est à New York', async () => {
  const { jourEcheanceSociete } = await import('./dateLocale.js')
  const ancien = process.env.TZ
  try {
    process.env.TZ = 'America/New_York'
    assert.equal(jourEcheanceSociete('2026-11-27'), '27/11/2026')
    assert.equal(jourEcheanceSociete('2026-11-27', '2026-11-27T15:00:00Z'), '27/11/2026')
    assert.equal(jourEcheanceSociete('2026-12-02', '2026-12-02T14:29:00Z'), '02/12/2026')
    assert.equal(jourEcheanceSociete(null), '—')
  } finally {
    if (ancien === undefined) delete process.env.TZ
    else process.env.TZ = ancien
  }
})

test('LOT69 — dateMaroc / dateHeureMaroc : le même instant donne le même texte quel que soit le fuseau du poste (TZ)', async () => {
  const { dateMaroc, dateHeureMaroc } = await import('./format.js')
  // 23:30 UTC le 24/12/2026 : déjà le 25 à Paris, encore le 24 au Maroc (GMT depuis le 20/09/2026).
  assert.equal(dateMaroc('2026-12-24T23:30:00Z'), '24/12/2026')
  assert.equal(dateHeureMaroc('2026-12-24T23:30:00Z'), '24/12/2026 23:30')
  // Avant le retour à GMT : UTC+1.
  assert.equal(dateMaroc('2026-09-18T23:30:00Z'), '19/09/2026')
  // Un jour pur (sans heure) reste ce jour, même sur un poste à l'ouest de Greenwich.
  assert.equal(dateMaroc('2026-12-24'), '24/12/2026')
  assert.equal(dateMaroc(null), '—')
  assert.equal(dateMaroc('illisible'), '—')
})
