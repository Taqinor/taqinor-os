// Les routes du suivi que le serveur sert avant leur bouton : poser l'étape
// suivante, annuler un report, les absences. API seulement, sur une fiche
// d'essai neuve ; l'absence est posée loin devant et retirée.
import { test, expect } from '@playwright/test'
import { API_DJANGO as API, isoDansJours, lireJson, uniq } from './helpers.js'

test.describe.configure({ mode: 'serial' })

let leadId = null
let absenceId = null

test.afterAll(async ({ request }) => {
  if (absenceId) await request.delete(`/api/django/crm/relance-etapes/absences/${absenceId}/`).catch(() => null)
  if (leadId) await request.delete(`${API}/crm/leads/${leadId}/`).catch(() => null)
})

/** Joue `poster(date)` jusqu'au premier jour que l'agenda accepte : un
 *  week-end ou un férié est refusé (409), et la suite tourne n'importe quand. */
async function premierJourOuvert(poster, depart, quoi) {
  let res = null
  for (let n = depart; n < depart + 10; n += 1) {
    res = await poster(isoDansJours(n))
    if (res.status() !== 409) break
  }
  return lireJson(res, quoi)
}

test('poser l’étape suivante, la reporter, puis annuler le report', async ({ request }) => {
  // Sans téléphone, aucun plan ne démarre : la fiche naît sans étape ouverte,
  // le seul cas où « poser une suite » s'applique.
  const lead = await lireJson(await request.post(`${API}/crm/leads/`, {
    data: { nom: uniq('Essai suite') },
  }), 'fiche d’essai')
  leadId = lead.id

  const etape = await premierJourOuvert((jour) => request.post(
    `/api/django/crm/leads/${leadId}/relance/poser-suite/`,
    { data: { type: 'appel', rappel_le: jour, rappel_heure: '11:00' } }), 1, 'étape posée')
  expect(etape.lead).toBe(leadId)
  expect(etape.statut).toBe('a_faire')

  const reportee = await premierJourOuvert((jour) => request.post(
    `${API}/crm/relance-etapes/${etape.id}/reporter/`,
    { data: { rappel_le: jour, rappel_heure: '11:00' } }), 12, 'étape reportée')
  expect(reportee.due_date).not.toBe(etape.due_date)
  expect(reportee.annulation_report, 'jeton du report').toBeTruthy()

  const revenue = await lireJson(await request.post(
    `/api/django/crm/relance-etapes/${etape.id}/annuler-report/`,
    { data: { jeton: reportee.annulation_report } }), 'report annulé')
  expect(revenue.due_date).toBe(etape.due_date)
  expect(revenue.nb_reports).toBe(etape.nb_reports)
})

test('déclarer une absence, la relire, la retirer', async ({ request }) => {
  const moi = await lireJson(await request.get(`${API}/auth/me/`), 'mon compte')
  const [debut, fin] = [isoDansJours(300), isoDansJours(304)]

  const apercu = await lireJson(await request.get(
    `/api/django/crm/relance-etapes/absences/apercu/?utilisateur=${moi.id}&date_debut=${debut}&date_fin=${fin}`),
  'aperçu de l’absence')
  expect(apercu.date_debut).toBe(debut)
  expect(apercu.retour_le > fin, 'le retour suit la fin').toBe(true)

  const posee = await lireJson(await request.post('/api/django/crm/relance-etapes/absences/', {
    data: { utilisateur: moi.id, date_debut: debut, date_fin: fin },
  }), 'absence déclarée')
  absenceId = posee.absence.id

  const ids = async () => (await lireJson(await request.get(
    '/api/django/crm/relance-etapes/absences/'), 'absences')).absences.map((a) => a.id)
  expect(await ids()).toContain(absenceId)

  const retrait = await request.delete(`/api/django/crm/relance-etapes/absences/${absenceId}/`)
  expect(retrait.status(), 'absence retirée').toBe(204)
  expect(await ids()).not.toContain(absenceId)
  absenceId = null
})
