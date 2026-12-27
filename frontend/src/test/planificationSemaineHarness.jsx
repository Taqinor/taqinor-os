import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

/* Harnais partagé des suites du « Planning » (`PlanificationPage.*.test.jsx`) : les
   doublures réseau, le montage de l'écran, l'état d'avant chaque test (`preparer()`) et
   les semaines servies que plusieurs suites réutilisent. Toute la logique réseau est mockée. */

const api = await vi.hoisted(async () => (await import('./planificationApi')).apiPlanification(['getRegimeSuggestion', 'creerInterventionsStandard', 'getChantierCout', 'getPlanningSemaine', 'planifierPose', 'deplacerPose', 'getInstallation', 'getLienWhatsappChantier', 'saisirIndisponibiliteEquipe', 'retirerIndisponibilitesEquipe', 'getConfirmationsDatePose', 'getIntervention', 'getInterventions', 'getEquipesTerrain', 'retirerDatePose', 'lirePositionSansAvis', 'enregistrerPosition']))
const crm = vi.hoisted(() => ({ getAssignableUsers: vi.fn() }))

vi.mock('../api/installationsApi', () => ({ default: api }))
vi.mock('../api/crmApi', () => ({ default: crm }))
vi.mock('../ui/confirm', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// La carte Leaflet ne se dessine pas sous jsdom : doublure qui montre ses repères.
vi.mock('../components/MapView', () => ({ default: ({ markers }) => <ul data-testid="carte-doublure">{markers.map((m) => <li key={m.id} data-lat={m.lat} data-lng={m.lng}>{m.label}</li>)}</ul> }))

import PlanificationPage, { OutilsChantierTab } from '../pages/installations/PlanificationPage'
import { decaler } from '../pages/installations/PlanningSemaine.helpers'
import { renderAvecAuth } from './renderAvecAuth'
import { reponseContrat } from './fixtures/contractSamples'

// La feuille du Planning APPLIQUÉE à l'écran rendu : les tests lisent les styles calculés
// des éléments, jamais le texte de la feuille. jsdom n'évalue pas `min-width` : les
// règles du bureau (le jugement se fait à 1440 px) sont remises au premier niveau.
export function appliquerFeuille() {
  const balise = document.createElement('style')
  // `css: false` (vitest.config.js) vide tout import de feuille : elle est injectée d'ici.
  balise.textContent = readFileSync(resolve(process.cwd(), 'src', 'styles', 'chantiers', '66-planning.css'), 'utf8')
  document.head.append(balise)
  for (const regle of [...balise.sheet.cssRules]) {
    if (regle.media?.mediaText !== '(min-width: 1101px)') continue
    for (const r of regle.cssRules) balise.sheet.insertRule(r.cssText, balise.sheet.cssRules.length)
  }
  document.body.className = 'chantiers-v2 ch-coque'
  document.body.dataset.cadre = 'plein'
  return balise.sheet
}
export const style = (el) => window.getComputedStyle(el)
// Ce que montre une case de la grille : les cartes, absences et alertes posées sur la même
// ligne et dont l'étendue (`data-du` → `data-au`) couvre son jour.
export const surLaCase = (c, sel = '.pl-rang') => [...c.parentElement.querySelectorAll('.pl-rang')]
  .filter((x) => x.dataset.du <= c.dataset.jour && c.dataset.jour <= x.dataset.au).flatMap((x) => [...(x.matches(sel) ? [x] : []), ...x.querySelectorAll(sel)])
// Une carte étirée écrit « Client — Ville » : le nom suffit à la retrouver.
export const carteDe = (client) => screen.getByText((t) => t === client || t.startsWith(`${client} — `), { selector: '.pl-carte__client' }).closest('.pl-carte')

// ACHT1331 — la vue « Planning » rend des liens vers la fiche : routeur requis.
// Le compte que l'exemple partagé propose pour régler le conflit.
export const PROPOSE = reponseContrat('installations', 'chantiers_planning_semaine').data.conflits[0].remede.technicien_id
export const renderPage = (role = 'responsable', permissions = [], adresse = '/') => renderAvecAuth(<PlanificationPage />, { role, permissions }, { adresse })

export const renderOutils = (role = 'responsable') => renderAvecAuth(<OutilsChantierTab />, { role }, { routeur: false })

export function preparer() {
  beforeEach(() => {
    api.getCalendrierInterventions.mockResolvedValue({ data: [] })
    api.getMaTournee.mockResolvedValue(reponseContrat('installations', 'ma_tournee_journee'))
    api.getPlanDeCharge.mockResolvedValue({ data: { techniciens: [], jours_ouvres: 5, capacite_heures: 40 } })
    api.getConflitsAffectation.mockResolvedValue({ data: { conflits: [] } })
    api.getNivellementCharge.mockResolvedValue({ data: { propositions: [] } })
    api.getPlanningCamionnettes.mockResolvedValue({ data: { camionnettes: [] } })
    api.getInstallations.mockResolvedValue({ data: [] })
    api.getIntervention.mockRejectedValue(new Error('non lue'))
    api.getInstallation.mockRejectedValue(new Error('non lue'))
    api.getInterventions.mockResolvedValue({ data: [] })
    api.getEquipesTerrain.mockResolvedValue({ data: [] })
    api.updateIntervention.mockResolvedValue({ data: {} })
    api.retirerDatePose.mockResolvedValue({ data: {} })
    api.getPlanningSemaine.mockResolvedValue(reponseContrat('installations', 'chantiers_planning_semaine'))
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: PROPOSE, username: 'karim.b', first_name: 'Karim' }] })
  })

  afterEach(() => {
    cleanup(); vi.clearAllMocks()
    document.head.querySelectorAll('style').forEach((b) => b.remove())
    document.body.className = ''
    delete document.body.dataset.cadre
  })
}
export const droits = ['installation_voir', 'installation_gerer', 'intervention_gerer', 'technicien_assign', 'crm_voir']

// Lot 3 — l'exemple PARTAGÉ fait foi ; les attendus se calculent sur lui (il peut grandir).
export const lot3 = () => JSON.parse(JSON.stringify(reponseContrat('installations', 'chantiers_planning_semaine').data))
// La réponse d'un serveur d'AVANT le lot 3 : le même exemple, sans les clés ajoutées.
export const avantLot3 = () => {
  const d = lot3()
  Object.assign(d, { indisponibilites: null, meteo: null })
  delete d.peut_saisir_indisponibilite
  delete d.legende
  for (const ch of d.charge) for (const cle of ['nb_chantiers', 'premier_jour', 'dernier_jour', 'jours_indisponibles', 'raisons_indisponibles']) delete ch[cle]
  for (const c of d.equipes.flatMap((e) => e.jours.flatMap((x) => x.cartes))) { for (const cle of ['latitude', 'longitude', 'confirmation_client', 'nb_panneaux', 'materiel_manques', 'materiel_en_route', 'retard_jours']) delete c[cle] }
  return d
}

// La réponse du client est SERVIE sur la carte (`confirmation_client`) : on la change là.
export const cartesDe = (d, installation) => d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes)).filter((c) => c.installation_id === installation)

// ── Relecture du 24/12/2026 (verdict PROCHE) ──
// Villa Bennani (101) posée trois jours de suite, du mercredi 23 au vendredi 25.
export const poseLongue = () => {
  const d = lot3()
  const eq = d.equipes.find((e) => e.jours.some((j) => j.cartes.some((c) => c.installation_id === 101)))
  const modele = eq.jours[2].cartes.find((c) => c.installation_id === 101)
  eq.jours[2].cartes = [{ ...modele, jour_rang: 1, jour_total: 3 }]
  eq.jours[3].cartes = [{ ...modele, intervention_id: 9002, jour_rang: 2, jour_total: 3 }]
  eq.jours[4].cartes = [{ ...modele, intervention_id: 9003, jour_rang: 3, jour_total: 3 }]
  return d
}
export const servir = (d) => api.getPlanningSemaine.mockResolvedValue({ data: d })

// Même personne, deux lignes : la carte de son équipe et celle à son nom.
export const surDeuxLignes = () => {
  const d = lot3()
  const modele = d.equipes[0].jours[2].cartes[0]
  d.equipes[0].jours[3].cartes = [{ ...modele, intervention_id: 801, installation_id: 501, client: 'Usine Test', conflit: true, confirmation_client: null }]
  d.equipes.push({ equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', initiale: 'H', nb_membres: null,
    jours: d.jours.map((j, i) => ({ date: j.date, cartes: i === 3 ? [{ ...modele, intervention_id: 802, installation_id: 502, client: 'Omar Test', conflit: true, confirmation_client: null }] : [] })) })
  d.charge.push({ ...d.charge[0], equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', jours_occupes: 1, premier_jour: '2026-12-24', dernier_jour: '2026-12-24', jours_en_double: ['2026-12-24'], jours_indisponibles: [], raisons_indisponibles: [] })
  d.conflits.push({ ...d.conflits[0], date: '2026-12-24', genre: 'personne', equipe_id: null, equipe_nom: 'Hamza Chef', personnes: ['Hamza Chef'], cartes: [801, 802], remede: null })
  return d
}

// Une ligne au nom d'une personne, membre d'une équipe déjà servie.
export const lignePersonne = (d, nom, id = 77) => {
  d.equipes.push({ equipe_id: null, technicien_id: id, nom, initiale: nom[0], nb_membres: null, lecture_partielle: false, jours: d.jours.map((j) => ({ date: j.date, cartes: [] })) })
  d.charge.push({ ...d.charge[0], equipe_id: null, technicien_id: id, nom, nb_cartes: 0, nb_chantiers: 0, jours_occupes: 0, premier_jour: null, dernier_jour: null, jours_en_double: [], jours_indisponibles: [], raisons_indisponibles: [] })
  return d
}
export const bandeDe = (nom) => screen.getByText(nom, { selector: '.pl-equipe__nom' }).closest('.pl-bande')

// ── Tour 3 ──
export const KARIM = { id: 9, nom: 'Équipe Karim', chef: PROPOSE, membres: [PROPOSE, 32], actif: true }
export const ouvrirRemede = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
  await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
}
// Un remède de la semaine servie tombe la semaine suivante, que le serveur sert sans conflit.
export const deuxSemaines = (d, date = '2026-12-29') => {
  d.conflits[0].remede = { ...d.conflits[0].remede, date, equipe_id: d.equipes[1].equipe_id, equipe_nom: d.equipes[1].nom }
  const jours = d.jours.map((_, i) => ({ date: decaler('2026-12-28', i) }))
  const suivante = { ...lot3(), debut: '2026-12-28', jours, conflits: [], indisponibilites: [], a_placer: [], equipes: d.equipes.map((e) => ({ ...e, jours: jours.map((j) => ({ ...j, cartes: [] })) })) }
  api.getPlanningSemaine.mockImplementation((l) => Promise.resolve({ data: l === '2026-12-28' ? suivante : d }))
  return suivante
}

// Riad Fassi (302) : une pose d'un jour, sans conflit.
export const sansConflit = () => {
  const d = lot3()
  d.conflits = []
  d.equipes[0].jours[0].cartes = d.equipes[0].jours[0].cartes.filter((c) => c.intervention_id === 302).map((c) => ({ ...c, conflit: false }))
  return d
}

// Équipe Hamza absente mercredi 23, où Villa Bennani est posée.
export const poseSurAbsence = () => {
  const d = lot3()
  d.conflits = []
  for (const j of d.equipes[0].jours) j.cartes = j.cartes.filter((c) => c.intervention_id === 303)
  d.indisponibilites = [{ ...d.indisponibilites[0], equipe_id: 7, equipe_nom: 'Équipe Hamza', toute_l_equipe: true, libelle: 'Relecture T4 formation', du: '2026-12-23', au: '2026-12-24', jours: ['2026-12-23', '2026-12-24'] }]
  d.charge[0] = { ...d.charge[0], jours_en_double: [], jours_indisponibles: ['2026-12-23', '2026-12-24'] }
  return d
}
export const sansPhrase = { response: { status: 403, data: { error: { code: 'permission_denied', message: 'Vous n’avez pas ce droit.', fields: null, request_id: 'r1' } } } }

// Hôtel Al Kasbah : durée prévue 4 jours, TROIS journées de pose, fin prévue dépassée de 2 jours.
export const kasbah = (statuts) => {
  const d = sansConflit()
  const c = { ...d.equipes[0].jours[0].cartes[0], intervention_id: 503, installation_id: 72, client: 'Hôtel Al Kasbah', reference: 'CHT-202612-0005', jour_rang: 3, jour_total: 4, retard_jours: 2 }
  for (const e of d.equipes) for (const j of e.jours) j.cartes = []
  d.equipes[0].jours[5].cartes = [c]
  servir(d)
  const jours = ['2026-12-20', '2026-12-21', '2026-12-26']
  api.getInterventions.mockResolvedValue({ data: jours.map((date_prevue, i) => ({ id: 501 + i, type_intervention: 'pose', statut: statuts[i], date_prevue, technicien: 41, equipe_ref: 7 })) })
  api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 503 } } } })
  api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
}

export { api, crm }
