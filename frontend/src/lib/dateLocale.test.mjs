// ADEV73 - todayLocalIso : date du jour a Casablanca, independante du fuseau du poste.
// Run: node --test src/lib/dateLocale.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dateDuJourMaroc, fuseauMaroc, heureMaroc, jourCourtMaroc, todayLocalIso } from './dateLocale.js'

test('23:30 UTC la veille, 2025 : lendemain à Casablanca en dur', () => {
  // ADEV113 — 07/10/2025 : UTC+1 dans toutes les bases tz (avant le décret
  // 2.26.530 du 20/09/2026, hors Ramadan) ; le mutant UTC rend la veille.
  const t = new Date('2025-10-07T23:30:00Z')
  assert.equal(todayLocalIso(t), '2025-10-08')
  assert.equal(t.toISOString().slice(0, 10), '2025-10-07')
})

test('P94-08 — heure du Maroc : GMT depuis le 20/09/2026, UTC+1 avant, quelle que soit la base du poste', async () => {
  const { heureMaroc, fuseauMaroc, jourCourtMaroc } = await import('./dateLocale.js')
  assert.equal(heureMaroc('2026-12-21T03:40:00Z'), '03:40')
  assert.equal(heureMaroc('2026-09-19T03:40:00Z'), '04:40')
  assert.equal(heureMaroc('illisible'), '')
  assert.equal(jourCourtMaroc('2026-12-22T23:30:00Z'), '22 déc.')
  assert.equal(jourCourtMaroc('2026-09-18T23:30:00Z'), '19 sept.')
  assert.equal(jourCourtMaroc('illisible'), '')
  assert.equal(todayLocalIso(new Date('2026-12-21T23:30:00Z'), fuseauMaroc('2026-12-21T23:30:00Z')), '2026-12-21')
})

test('fuseau de la société : le Maroc suit sa règle datée, un autre fuseau reste tel quel', async () => {
  const { dateHeureSociete, fuseauSociete } = await import('./dateLocale.js')
  assert.equal(dateHeureSociete('2026-12-21T05:01:00Z'), '21/12/2026 à 05:01')
  assert.equal(fuseauSociete('2026-12-21T05:01:00Z', 'Africa/Casablanca'), 'UTC')
  assert.equal(fuseauSociete('2026-12-21T05:01:00Z', 'Africa/Dakar'), 'Africa/Dakar')
})

test('milieu de journée : même date', () => {
  assert.equal(todayLocalIso(new Date('2026-10-08T12:00:00Z')), '2026-10-08')
})

test('00:30 UTC (01:30 à Casablanca) : même jour UTC et local', () => {
  assert.equal(todayLocalIso(new Date('2026-10-08T00:30:00Z')), '2026-10-08')
})

test('sans argument à 23:30, base de fuseaux du poste en retard (UTC+1) : le jour du serveur', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T23:30:00Z') })
  const Vrai = Intl.DateTimeFormat
  Intl.DateTimeFormat = function DateTimeFormat(langue, options) {
    const timeZone = options?.timeZone === 'Africa/Casablanca' ? 'Etc/GMT-1' : options?.timeZone
    return new Vrai(langue, { ...options, timeZone })
  }
  try {
    // Un autre poste : le module y est chargé à neuf, sans formateur déjà construit.
    const { todayLocalIso } = await import('./dateLocale.js?poste-en-retard')
    assert.equal(todayLocalIso(), '2026-12-21')
    // Une date de calendrier posée à minuit sur ce poste reste ce jour-là.
    assert.equal(todayLocalIso(new Date('2026-12-20T23:00:00Z')), '2026-12-21')
  } finally { Intl.DateTimeFormat = Vrai }
})

test('formatDateTime dans le fuseau de la société, base du poste en retard (UTC+1) : l’heure du Maroc', async () => {
  const { formatDate, formatDateTime } = await import('./format.js')
  const Vrai = Intl.DateTimeFormat
  Intl.DateTimeFormat = function DateTimeFormat(langue, options) {
    const timeZone = options?.timeZone === 'Africa/Casablanca' ? 'Etc/GMT-1' : options?.timeZone
    return new Vrai(langue, { ...options, timeZone })
  }
  try {
    const zone = { timeZone: 'Africa/Casablanca' }
    assert.equal(formatDateTime('2026-12-24T13:58:00Z', zone), '24/12/2026 13:58')
    assert.equal(formatDate('2026-12-24T23:30:00Z', zone), '24/12/2026')
    // Avant le retour à l'heure GMT, l'ancienne règle vaut toujours.
    assert.equal(formatDateTime('2026-07-01T10:00:00Z', zone), '01/07/2026 11:00')
  } finally { Intl.DateTimeFormat = Vrai }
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

test('à 23:30 au Maroc, un poste à UTC+1 est déjà demain : la date de calendrier reste celle du Maroc', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T23:30:00Z') })
  const ancien = process.env.TZ
  try {
    for (const poste of ['Etc/GMT-1', 'America/New_York', 'Asia/Tokyo']) {
      process.env.TZ = poste
      const d = dateDuJourMaroc()
      assert.deepEqual([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getDay()], [2026, 12, 20, 0], poste)
      assert.equal(todayLocalIso(d), '2026-12-20', poste)
    }
  } finally {
    if (ancien === undefined) delete process.env.TZ
    else process.env.TZ = ancien
  }
})

test('L5F-184 : 200 leads lus, un formateur construit par réglage, pas un par lead', () => {
  const Vrai = Intl.DateTimeFormat
  let construits = 0
  Intl.DateTimeFormat = function Compte(...args) { construits += 1; return new Vrai(...args) }
  try {
    for (let i = 0; i < 200; i += 1) {
      const instant = new Date(Date.UTC(2026, 11, 1, 9, i))
      todayLocalIso(instant, fuseauMaroc(instant)); heureMaroc(instant); jourCourtMaroc(instant); todayLocalIso()
    }
  } finally { Intl.DateTimeFormat = Vrai }
  assert.ok(construits <= 4, `${construits} formateurs construits`)
  assert.equal(heureMaroc('2026-12-01T09:05:00Z'), '09:05')
})
