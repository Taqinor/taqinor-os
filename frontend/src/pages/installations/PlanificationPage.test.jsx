import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

/* WR10 — PlanificationPage : câble les surfaces de scheduling/logistique
   (calendrier techniciens FG68, ma tournée FG73, plan de charge / conflits /
   nivellement FG299-301, camionnettes FG303, outils chantier N43/FG79/FG71).
   SOLMVP41 — le Gantt multi-chantier (FG74) est parti avec `gestion_projet`
   (Groupe SOLMVP). On vérifie : (1) les onglets restants existent (hooks e2e
   data-testid) ; (2) la synthèse coût/marge (admin-only) n'apparaît PAS pour
   un rôle non-admin. Toute la logique réseau est mockée. */

const api = await vi.hoisted(async () => (await import('../../test/planificationApi')).apiPlanification(['getRegimeSuggestion', 'creerInterventionsStandard', 'getChantierCout', 'getPlanningSemaine', 'planifierPose', 'getInstallation', 'getLienWhatsappChantier', 'saisirIndisponibiliteEquipe', 'retirerIndisponibilitesEquipe', 'getConfirmationsDatePose', 'getIntervention', 'getInterventions', 'getEquipesTerrain']))
const crm = vi.hoisted(() => ({ getAssignableUsers: vi.fn() }))

vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('../../api/crmApi', () => ({ default: crm }))
vi.mock('../../ui/confirm', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// La carte Leaflet ne se dessine pas sous jsdom : doublure qui montre ses repères.
vi.mock('../../components/MapView', () => ({ default: ({ markers }) => <ul data-testid="carte-doublure">{markers.map((m) => <li key={m.id} data-lat={m.lat} data-lng={m.lng}>{m.label}</li>)}</ul> }))

import { toast } from '../../ui'
import PlanificationPage, { OutilsChantierTab } from './PlanificationPage'
import { moveInterventionLocal } from './PlanificationPage.helpers'
import { ContexteCoque } from '../../features/installations/coque/contexteCoque'
import { renderAvecAuth } from '../../test/renderAvecAuth'
import { reponseContrat } from '../../test/fixtures/contractSamples'

// La feuille du Planning APPLIQUÉE à l'écran rendu : les tests lisent les styles calculés
// des éléments, jamais le texte de la feuille. jsdom n'évalue pas `min-width` : les
// règles du bureau (le jugement se fait à 1440 px) sont remises au premier niveau.
function appliquerFeuille() {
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
const style = (el) => window.getComputedStyle(el)
// Ce que montre une case de la grille : les cartes, absences et alertes posées sur la même
// ligne et dont l'étendue (`data-du` → `data-au`) couvre son jour.
const surLaCase = (c, sel = '.pl-rang') => [...c.parentElement.querySelectorAll('.pl-rang')]
  .filter((x) => x.dataset.du <= c.dataset.jour && c.dataset.jour <= x.dataset.au).flatMap((x) => [...(x.matches(sel) ? [x] : []), ...x.querySelectorAll(sel)])
// Une carte étirée écrit « Client — Ville » : le nom suffit à la retrouver.
const carteDe = (client) => screen.getByText((t) => t === client || t.startsWith(`${client} — `), { selector: '.pl-carte__client' }).closest('.pl-carte')

// ACHT1331 — la vue « Planning » rend des liens vers la fiche : routeur requis.
// Le compte que l'exemple partagé propose pour régler le conflit.
const PROPOSE = reponseContrat('installations', 'chantiers_planning_semaine').data.conflits[0].remede.technicien_id
const renderPage = (role = 'responsable', permissions = []) => renderAvecAuth(<PlanificationPage />, { role, permissions })

const renderOutils = (role = 'responsable') => renderAvecAuth(<OutilsChantierTab />, { role }, { routeur: false })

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
  api.getPlanningSemaine.mockResolvedValue(reponseContrat('installations', 'chantiers_planning_semaine'))
  crm.getAssignableUsers.mockResolvedValue({ data: [{ id: PROPOSE, username: 'karim.b', first_name: 'Karim' }] })
})

afterEach(() => {
  cleanup(); vi.clearAllMocks()
  document.head.querySelectorAll('style').forEach((b) => b.remove())
  document.body.className = ''
  delete document.body.dataset.cadre
})

describe('PlanificationPage (WR10)', () => {
  it('AU5-1 — la liste des équipes refusée ne déclenche pas le bandeau global : l\'écran s\'en passe', async () => {
    api.getEquipesTerrain.mockRejectedValue({ response: { status: 403, data: { detail: 'Accès réservé aux rôles du module.' } } })
    renderPage()
    await waitFor(() => expect(api.getEquipesTerrain).toHaveBeenCalled())
    for (const [, config] of api.getEquipesTerrain.mock.calls) expect(config).toMatchObject({ suppressErrorToast: true })
  })

  it('rend tous les onglets de planification', () => {
    renderPage()
    expect(screen.getByText('Calendrier techniciens')).toBeInTheDocument()
    expect(screen.getByText('Ma tournée')).toBeInTheDocument()
    expect(screen.getByText('Plan de charge')).toBeInTheDocument()
    expect(screen.getByText('Camionnettes')).toBeInTheDocument()
    expect(screen.getByText('Outils chantier')).toBeInTheDocument()
  })

  it('outils chantier : ne montre PAS la synthèse coût/marge pour un non-admin', async () => {
    renderOutils('responsable')
    await waitFor(() => expect(api.getInstallations).toHaveBeenCalled())
    // Les outils N43 (régime) + FG79 (interventions standard) restent visibles…
    expect(screen.getByText(/Suggestion de régime/)).toBeInTheDocument()
    // …mais la synthèse coût/marge (FG71, INTERNE) est masquée.
    expect(screen.queryByText(/Synthèse coût \/ marge/)).toBeNull()
  })

  it('outils chantier : montre la synthèse coût/marge pour un admin', async () => {
    renderOutils('admin')
    await waitFor(() => expect(api.getInstallations).toHaveBeenCalled())
    expect(screen.getByText(/Synthèse coût \/ marge/)).toBeInTheDocument()
  })
})

/* VX251 — dispatch au glisser-déposer : réaffecter une intervention d'un
   technicien à un autre. On teste le cœur PUR de la réaffectation
   (moveInterventionLocal) : le déplacement avant, l'aller-retour « Annuler »
   (état identique), et la robustesse quand l'intervention est introuvable. */
describe('VX251 · moveInterventionLocal (réaffectation dispatch)', () => {
  const board = () => ([
    { technicien: { id: 1, nom: 'Ali' }, interventions: [{ id: 10 }, { id: 11 }] },
    { technicien: { id: 2, nom: 'Sara' }, interventions: [{ id: 20 }] },
  ])

  it("déplace l'intervention de la colonne source vers la cible", () => {
    const next = moveInterventionLocal(board(), 10, '1', '2')
    expect(next[0].interventions.map((x) => x.id)).toEqual([11])
    expect(next[1].interventions.map((x) => x.id)).toEqual([20, 10])
  })

  it("l'aller-retour (déplacer puis annuler) restaure l'état d'origine", () => {
    const start = board()
    const moved = moveInterventionLocal(start, 10, '1', '2')
    const undone = moveInterventionLocal(moved, 10, '2', '1')
    expect(undone[0].interventions.map((x) => x.id).sort()).toEqual([10, 11])
    expect(undone[1].interventions.map((x) => x.id)).toEqual([20])
  })

  it('renvoie la liste inchangée si l’intervention est introuvable', () => {
    const start = board()
    expect(moveInterventionLocal(start, 999, '1', '2')).toBe(start)
  })
})

describe('VX251 · onglet dispatch (glisser-déposer)', () => {
  const calendrier = () => api.getCalendrierInterventions.mockResolvedValue({
    data: [
      { technicien: { id: 1, nom: 'Ali' }, interventions: [
        { id: 10, installation_reference: 'CH-010', client_nom: 'Client A', date_prevue: '2026-07-15' },
      ] },
      { technicien: { id: 2, nom: 'Sara' }, interventions: [] },
    ],
  })

  it('rend des cartes intervention déplaçables + l’invite de réaffectation', async () => {
    calendrier()
    renderPage('responsable', ['installation_voir', 'technicien_assign'])
    // Bascule sur l'onglet « Calendrier techniciens ».
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    await waitFor(() => expect(api.getCalendrierInterventions).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.getByText(/Glissez une intervention vers un autre technicien/)).toBeInTheDocument())
    // La carte porte une poignée de déplacement accessible.
    expect(screen.getByLabelText(/Déplacer l'intervention CH-010/)).toBeInTheDocument()
  })

  // ADRG21 — glisser une carte change son technicien : `technicien_assign`.
  it('sans technicien_assign : cartes non glissables, lecture seule', async () => {
    calendrier()
    renderPage('normal', ['installation_voir', 'installation_gerer', 'intervention_gerer'])
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    await waitFor(() => expect(screen.getByText(/Assigner techniciens/)).toBeInTheDocument())
    expect(screen.queryByText(/Glissez une intervention vers un autre technicien/)).toBeNull()
    expect(screen.queryByLabelText(/Déplacer l'intervention CH-010/)).toBeNull()
  })
})

// ADRG151 — calendrier, tournée et plan de charge : lecture du module (`installation_voir`).
describe('PlanificationPage — droit de lecture du module (ADRG151)', () => {
  it('Commercial responsable : aucun GET calendrier, tournée ni plan de charge', async () => {
    renderPage('responsable', ['crm_voir', 'crm_modifier', 'ventes_voir', 'ventes_creer'])
    // P42-03 — les vues qui répondraient 403 ne sont plus proposées.
    for (const nom of ['Ma tournée', 'Plan de charge', 'Calendrier techniciens', 'Camionnettes']) expect(screen.queryByText(nom)).toBeNull()
    expect(api.getCalendrierInterventions).not.toHaveBeenCalled()
    expect(api.getMaTournee).not.toHaveBeenCalled()
    expect(api.getPlanDeCharge).not.toHaveBeenCalled()
    expect(api.getPlanningSemaine).not.toHaveBeenCalled()
  })

  it('Admin Ventes : la semaine est lue, les vues d’interventions (403) ne sont pas proposées', async () => {
    renderAvecAuth(<PlanificationPage />, { role: 'responsable', role_nom: 'Admin Ventes', permissions: ['ventes_voir', 'crm_voir', 'users_voir'] })
    await waitFor(() => expect(api.getPlanningSemaine).toHaveBeenCalled())
    expect(screen.queryByText('Ma tournée')).toBeNull()
    expect(screen.getByText('Outils chantier')).toBeInTheDocument()
    expect(api.getMaTournee).not.toHaveBeenCalled()
    // AU5-1 — la semaine porte un conflit et son remède : ses interventions (403) ne sont pas demandées.
    await screen.findAllByText(/Équipe Hamza/)
    expect(api.getInterventions).not.toHaveBeenCalled()
  })

  it('Technicien responsable : le calendrier est chargé', async () => {
    renderPage('responsable', ['installation_voir', 'installation_gerer', 'intervention_gerer'])
    // ACHT1331 — « Planning » est la vue par défaut ; le calendrier reste à un onglet.
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    await waitFor(() => expect(api.getCalendrierInterventions).toHaveBeenCalled())
  })
})

// ACHT1331 — vue « Planning » de la semaine, tout vient du contrat chantiers_planning_semaine.
describe('PlanificationPage — Planning de la semaine (ACHT1331)', () => {
  const droits = ['installation_voir', 'installation_gerer', 'intervention_gerer', 'technicien_assign', 'crm_voir']

  it('grille de la semaine depuis le contrat ; un seul bouton or', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    renderPage('responsable', droits)
    expect(await screen.findByText('Semaine du 21 décembre')).toBeInTheDocument()
    expect(api.getPlanningSemaine).toHaveBeenCalledWith(null)
    const abr = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']
    data.jours.forEach((j, i) => {
      const entete = screen.getByText(String(Number(j.date.slice(8, 10))), { selector: '.pl-grille__jour strong' })
      expect(entete.parentElement).toHaveTextContent(abr[i])
    })
    expect(screen.getByText('Usine Atlas Plast')).toBeInTheDocument()
    expect([...document.querySelectorAll('.pl-carte__detail')].map((e) => e.textContent)).toContain('Casablanca\u00a0· Pose')
    // Carte d'un jour : la puissance se lit dans l'infobulle (la maquette écrit « Fès · pose »).
    expect(carteDe('Villa Bennani').title).toContain('6,96 kWc')
    expect(screen.getByTitle('Deux chantiers le même jour')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Régler le conflit/ })).toHaveLength(1)
    expect(document.querySelectorAll('.pl-conflit__action')).toHaveLength(1)
    expect(screen.getByText(/Décaler .* au jeudi 24 décembre avec Karim/)).toBeInTheDocument()
    expect(screen.getByText('Villa Idrissi — Mohammedia')).toBeInTheDocument()
    expect(screen.getByText('Attend le matériel')).toBeInTheDocument()
    expect(screen.queryByText(/planifiee|confirmee|materiel\b/)).toBeNull()
  })

  it('ACHT1426 · `peut_modifier` servi faux : ni « Régler le conflit » ni « Planifier »', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    const fige = JSON.parse(JSON.stringify(data))
    fige.equipes.forEach((e) => e.jours.forEach((j) => j.cartes.forEach((c) => { c.peut_modifier = false })))
    fige.a_placer.forEach((p) => { p.peut_modifier = false })
    api.getPlanningSemaine.mockResolvedValue({ data: fige })
    renderPage('responsable', droits)
    expect(await screen.findByText('Semaine du 21 décembre')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Régler le conflit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Planifier/ })).toBeNull()
    expect(document.querySelector('.pl-placer__item[draggable="true"]')).toBeNull()
    // Sans le droit, la carte prête montre la poignée de la maquette mais elle n'est pas un bouton.
    expect(document.querySelector('button.pl-placer__poignee')).toBeNull()
  })

  // Lot 3 — l'exemple PARTAGÉ fait foi ; les attendus se calculent sur lui (il peut grandir).
  const lot3 = () => JSON.parse(JSON.stringify(reponseContrat('installations', 'chantiers_planning_semaine').data))
  // La réponse d'un serveur d'AVANT le lot 3 : le même exemple, sans les clés ajoutées.
  const avantLot3 = () => {
    const d = lot3()
    Object.assign(d, { indisponibilites: null, meteo: null })
    delete d.peut_saisir_indisponibilite
    delete d.legende
    for (const ch of d.charge) for (const cle of ['nb_chantiers', 'premier_jour', 'dernier_jour', 'jours_indisponibles', 'raisons_indisponibles']) delete ch[cle]
    for (const c of d.equipes.flatMap((e) => e.jours.flatMap((x) => x.cartes))) { for (const cle of ['latitude', 'longitude', 'confirmation_client', 'nb_panneaux', 'materiel_manques', 'retard_jours']) delete c[cle] }
    return d
  }
  // Un bloc par indisponibilité d'une équipe de la grille et par SUITE de jours (bloc étiré).
  const nbBlocs = (d, garde = () => true) => d.indisponibilites
    .filter((x) => garde(x) && d.equipes.some((e) => e.equipe_id != null && e.equipe_id === x.equipe_id))
    .reduce((n, x) => n + x.jours.filter((j) => !x.jours.includes(new Date(Date.parse(j) - 864e5).toISOString().slice(0, 10))).length, 0)

  it('ACHT1527 · charge lue sur `premier_jour` / `dernier_jour`, conflit nommé par une personne, légende servie', async () => {
    const d = lot3()
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const lignes = [...document.querySelectorAll('.pl-charge__ligne')].map((l) => l.textContent)
    expect(lignes).toHaveLength(d.charge.length)
    // Lundi et mercredi, mardi libre : les deux jours, pas la plage (G10 de la relecture du 24/12).
    expect(lignes).toContain('Équipe Hamza2jours · lun. 21, mer. 23')
    expect(lignes).toContain('Équipe Youssef0jour · congé ven. 25')
    const barre = document.querySelectorAll('.pl-charge__barre')[lignes.indexOf('Équipe Youssef0jour · congé ven. 25')]
    expect([...barre.children].map((b) => b.getAttribute('data-etat'))).toEqual(['libre', 'libre', 'libre', 'libre', 'indisponible', 'libre'])
    expect(screen.getByText(/avec Karim Bennis \(Équipe Karim\)\. Pourquoi : Karim Bennis n’a ni chantier ni absence ce jour-là, et figure parmi les moins chargés\./)).toBeInTheDocument()
    expect(d.legende.length).toBeGreaterThan(0)
    expect([...document.querySelectorAll('.pl-legende > span')].map((e) => e.textContent)).toEqual(d.legende.map((l) => l.libelle))
    expect([...document.querySelectorAll('.pl-legende__forme')].map((e) => e.getAttribute('data-forme'))).toEqual(d.legende.map((l) => l.cle))
    // Chaque forme servie est réellement dessinée : une règle propre à SA forme s'applique
    // à l'élément rendu (jsdom ne calcule pas un contour écrit avec un jeton).
    const regles = [...appliquerFeuille().cssRules].filter((r) => r.selectorText?.includes('data-forme'))
    for (const e of document.querySelectorAll('.pl-legende__forme')) {
      expect(regles.some((r) => e.matches(r.selectorText)), e.dataset.forme).toBe(true)
    }
  })

  it('ACHT1900 · la grille montre l’indisponibilité servie : hachures « Congé / Toute l’équipe », absence d’une personne nommée', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const blocs = [...document.querySelectorAll('.pl-indispo')]
    expect(blocs).toHaveLength(nbBlocs(lot3()))
    const conge = blocs.find((b) => b.getAttribute('data-toute') === 'oui' && b.textContent.includes('Congé'))
    expect(conge).toHaveTextContent('CongéToute l’équipe')
    // La case d'une équipe indisponible ne se dit pas « Libre ».
    expect(conge.closest('.pl-bande').querySelector(`.pl-case[data-jour="${conge.dataset.du}"] .pl-case__vide`)).toBeNull()
    const garage = blocs.filter((b) => b.getAttribute('data-toute') === 'non')
    expect(garage).toHaveLength(nbBlocs(lot3(), (x) => !x.toute_l_equipe))
    expect(garage.some((b) => b.textContent.startsWith('Véhicule au garageOmar Idrissi'))).toBe(true)
    // Mercredi 23 : la carte de Villa Bennani reste à côté de l'absence d'un poseur.
    const rangBennani = carteDe('Villa Bennani').closest('.pl-rang')
    const caseBennani = rangBennani.closest('.pl-bande').querySelector(`.pl-case[data-jour="${rangBennani.dataset.du}"]`)
    expect(surLaCase(caseBennani, '.pl-indispo')[0]).toHaveTextContent('Omar Idrissi')
  })

  it('ACHT1900 · le responsable saisit une indisponibilité (équipe, du, au, motif) ; le refus est dit avec son champ', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    api.saisirIndisponibiliteEquipe.mockRejectedValueOnce({ response: { status: 400, data: { au: ['La date de fin doit être postérieure ou égale à la date de début.'] } } })
    api.saisirIndisponibiliteEquipe.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Équipe : choisissez l’équipe indisponible.')
    expect(api.saisirIndisponibiliteEquipe).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '8')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-25' } })
    expect(screen.getByLabelText('Au')).toHaveValue('2026-12-25')
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'arret')
    await userEvent.type(screen.getByLabelText('Motif'), 'véhicule au garage')
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Au : La date de fin doit être postérieure ou égale à la date de début.')
    expect(api.saisirIndisponibiliteEquipe).toHaveBeenCalledWith(8, { du: '2026-12-25', au: '2026-12-25', type: 'arret', motif: 'véhicule au garage' })
    const lectures = api.getPlanningSemaine.mock.calls.length
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    await waitFor(() => expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lectures))
    await waitFor(() => expect(screen.queryByText('Équipe indisponible', { selector: 'h2' })).toBeNull())
  })

  it('ACHT1900 · retirer une indisponibilité passe par une confirmation puis la route de retrait', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    api.retirerIndisponibilitesEquipe.mockResolvedValue({ status: 204 })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Retirer l’indisponibilité : Congé, Équipe Youssef' }))
    expect(api.retirerIndisponibilitesEquipe).not.toHaveBeenCalled()
    expect(await screen.findByText(/Congé · Équipe Youssef, le vendredi 25 décembre\./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retirer' }))
    await waitFor(() => expect(api.retirerIndisponibilitesEquipe).toHaveBeenCalledWith(8, [41, 42]))
  })

  it('ACHT1900 · sans `peut_saisir_indisponibilite` (ou clé absente) : ni saisie ni retrait, les hachures restent', async () => {
    const d = lot3()
    d.peut_saisir_indisponibilite = false
    api.getPlanningSemaine.mockResolvedValue({ data: d })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByRole('button', { name: /^Équipe indisponible/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Retirer l’indisponibilité/ })).toBeNull()
    expect(document.querySelectorAll('.pl-indispo')).toHaveLength(nbBlocs(d))
    cleanup()
    // Serveur d'avant le lot 3 : `indisponibilites: null`, aucune hachure, aucun geste.
    api.getPlanningSemaine.mockResolvedValue({ data: avantLot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-indispo')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Équipe indisponible/ })).toBeNull()
  })

  it('ACHT1901 · ligne météo : seul le jour à risque porte une pastille, la carte le redit ; rien sans prévision', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: lot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getByText('Météo sur les sites')).toBeInTheDocument()
    const caseDu = (x) => [...document.querySelectorAll('.pl-meteo__jour')].find((m) => m.dataset.du <= x && x <= m.dataset.au)
    const d = lot3()
    // Une pastille les jours à risque, et eux seuls ; sa bulle dit les textes servis.
    d.jours.forEach((j) => {
      const textes = d.meteo.risques.filter((r) => r.date === j.date).map((r) => r.texte)
      const pastille = caseDu(j.date).querySelector('.pl-meteo__risque')
      if (textes.length) expect(pastille).toHaveAttribute('title', textes.join(' '))
      else expect(pastille).toBeNull()
    })
    expect(caseDu(d.jours[0].date)).toHaveTextContent('Pluie · Fès')
    expect(screen.getByText('Riad Fassi').closest('.pl-carte')).toHaveTextContent('Pluie annoncée')
    expect(screen.getByText('Usine Atlas Plast').closest('.pl-carte')).not.toHaveTextContent(/annoncé/)
    // Ni ciel ni température ne sont servis : jamais « Soleil · 19° ».
    expect(document.querySelector('.pl-grille')).not.toHaveTextContent(/Soleil|°/)
    cleanup()
    const vent = lot3()
    vent.meteo.risques[0].causes = ['pluie', 'vent']
    vent.meteo.risques.push({ ...vent.meteo.risques[0], installation_id: 105, intervention_id: 301, ville: 'Mohammedia', causes: ['vent'] })
    api.getPlanningSemaine.mockResolvedValue({ data: vent })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-meteo__jour')).toHaveTextContent('Pluie et Vent fort · 2 sites')
    expect(screen.getByText('Usine Atlas Plast').closest('.pl-carte')).toHaveTextContent('Vent fort annoncé')
  })

  // La réponse du client est SERVIE sur la carte (`confirmation_client`) : on la change là.
  const cartesDe = (d, installation) => d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes)).filter((c) => c.installation_id === installation)
  const avecReponse = (installation, confirmation) => {
    const d = lot3()
    for (const c of cartesDe(d, installation)) c.confirmation_client = confirmation
    return d
  }

  it('ACHT1902 · la carte de pose suit `confirmation_client` : à confirmer, autre date proposée, confirmée', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Villa Bennani')).toHaveAttribute('data-attente', 'oui')
    expect(carteDe('Villa Bennani')).toHaveTextContent('Client à confirmer')
    expect(carteDe('Usine Atlas Plast')).not.toHaveAttribute('data-attente')
    cleanup()
    api.getPlanningSemaine.mockResolvedValue({ data: avecReponse(101, { etat: 'autre_date_proposee', date: '2026-12-23', date_proposee: '2026-12-28' }) })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Villa Bennani')).toHaveTextContent('Le client propose le lun. 28 décembre')
    for (const reponse of [{ etat: 'confirmee', date: '2026-12-23', date_proposee: null }, null]) {
      cleanup()
      api.getPlanningSemaine.mockResolvedValue({ data: avecReponse(101, reponse) })
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(carteDe('Villa Bennani')).not.toHaveAttribute('data-attente')
    }
  })

  it('ACHT1902 · serveur sans `confirmation_client` : aucune carte « à confirmer », le planning reste lisible', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: avantLot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-carte[data-attente]')).toBeNull()
  })

  it('ACHT1511 · « Carte » n’apparaît que si une position est servie ; elle place les chantiers et compte ceux sans position', async () => {
    const d = lot3()
    const cartes = d.equipes.flatMap((e) => e.jours.flatMap((j) => j.cartes))
    const places = new Set(cartes.filter((c) => c.latitude != null).map((c) => c.installation_id))
    const sans = new Set(cartes.filter((c) => c.latitude == null).map((c) => c.installation_id))
    expect(sans.size).toBe(1)
    api.getPlanningSemaine.mockResolvedValue({ data: d })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Carte' }))
    const liste = await screen.findByTestId('carte-doublure')
    expect(liste.children).toHaveLength(places.size)
    const fassi = within(liste).getByText('Riad Fassi — Fès · lun. 21 · Équipe Hamza · Client à confirmer')
    expect(fassi).toHaveAttribute('data-lat', String(cartes.find((c) => c.client === 'Riad Fassi').latitude))
    expect(screen.getByText('1 chantier sans position : il n’est pas sur la carte.')).toBeInTheDocument()
    expect(document.querySelector('.pl-grille')).toBeNull()
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Semaine' }))
    expect(document.querySelector('.pl-grille')).not.toBeNull()
  })

  // Lot 2 cohérence 3 : chantier daté SANS intervention (intervention_id / jour_* à null).
  const avecCartesSansIntervention = (n) => {
    const fige = JSON.parse(JSON.stringify(reponseContrat('installations', 'chantiers_planning_semaine').data))
    const cartes = fige.equipes[0].jours[0].cartes
    for (let i = 0; i < n; i += 1) {
      cartes.push({ intervention_id: null, installation_id: 900 + i, reference: `CHT-900${i}`, client: `Sans pose ${i}`, ville: 'Rabat', type: 'pose', type_libelle: 'Pose', puissance_kwc: null, statut: 'confirmee', jour_rang: null, jour_total: null, conflit: false, peut_modifier: true })
    }
    api.getPlanningSemaine.mockResolvedValue({ data: fige })
  }

  it('rejeu lot 2 R3 · la case du conflit porte ses deux cartes et l’alerte, jamais « Libre »', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const cases = [...document.querySelectorAll('.pl-case')]
    const conflit = cases.filter((c) => c.getAttribute('data-conflit') === 'oui')
    expect(conflit).toHaveLength(1)
    expect(surLaCase(conflit[0], '.pl-carte')).toHaveLength(2)
    expect(surLaCase(conflit[0], '.pl-case__alerte').map((e) => e.textContent)).toEqual(['En doubleDeux chantiers le même jour'])
    // Une case qui porte une carte (ou une indisponibilité) ne dit jamais l'état vide ; une case vide le dit une fois.
    for (const c of cases) {
      const vide = c.querySelectorAll('.pl-case__vide').length
      expect(vide).toBe(surLaCase(c, '.pl-carte, .pl-indispo').length ? 0 : 1)
    }
  })

  it('ACHT1404 écart 1 · une case sans chantier dit « Libre » (maquette), plus « Aucun chantier »', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const vides = [...document.querySelectorAll('.pl-case')].filter((c) => surLaCase(c, '.pl-carte, .pl-indispo').length === 0)
    expect(vides.length).toBeGreaterThan(0)
    for (const c of vides) expect(c.querySelector('.pl-case__vide')).toHaveTextContent(/^Libre$/)
    expect(screen.queryByText('Aucun chantier')).toBeNull()
  })

  it('ACHT1404 écart 2 · le détail d’une carte ne commence jamais une ligne par « · » ; le nom n’est pas coupé', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const details = [...document.querySelectorAll('.pl-carte__detail')].map((e) => e.textContent)
    expect(details.length).toBeGreaterThan(0)
    // Aucun « · » précédé d'une espace sécable : le retour à la ligne se fait APRÈS le point.
    for (const d of details) expect(d).not.toMatch(/ ·/)
    expect(document.querySelector('.pl-carte__morceau')).toBeNull()
    // Styles calculés sur la carte rendue : le nom et le détail passent à la ligne, sans ellipse.
    appliquerFeuille()
    for (const el of document.querySelectorAll('.pl-carte__client, .pl-carte__detail')) {
      expect(style(el).whiteSpace).toBe('normal')
      expect(style(el).textOverflow).not.toBe('ellipsis')
    }
  })

  it('tour 2 · en plein cadre, la grille défile dans son cadre : la légende et les têtes de jour restent en vue', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const de = (sel) => style(document.querySelector(sel))
    expect(de('.pl-semaine').height).toBe('calc(100vh - 104px)')
    expect(de('.pl-grille').overflowY).toBe('auto')
    expect(de('.pl-grille').minHeight).toMatch(/^0(px)?$/)
    expect(document.querySelector('.pl-grille').contains(document.querySelector('.pl-legende'))).toBe(false)
    expect(document.querySelector('.pl-semaine').contains(document.querySelector('.pl-legende'))).toBe(true)
    expect(de('.pl-grille__jour').position).toBe('sticky')
    // La colonne de côté descend aussi bas que le panneau ; « À placer » prend la place libre.
    expect(de('.pl-cote').height).toBe('calc(100vh - 104px)')
    expect(de('.pl-placer').flexGrow).toBe('1')
    // La grille se fait défiler au clavier.
    expect(screen.getByRole('region', { name: 'Grille de la semaine' })).toHaveAttribute('tabindex', '0')
  })

  it('ACHT1404 écart 4 · sélecteur « Affichage » Semaine / Mois ; « Autres vues » reste joignable ; pas de « Carte » sans position servie', async () => {
    api.getPlanningSemaine.mockResolvedValue({ data: avantLot3() })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const groupe = screen.getByRole('group', { name: 'Affichage' })
    expect(within(groupe).getByRole('button', { name: 'Semaine' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(groupe).queryByRole('button', { name: 'Carte' })).toBeNull()
    expect(screen.getByText('Autres vues')).toBeInTheDocument()
    await userEvent.click(within(groupe).getByRole('button', { name: 'Mois' }))
    expect(await screen.findByTestId('planning-mois')).toBeInTheDocument()
    expect(screen.getByText('Décembre 2026')).toBeInTheDocument()
    // Décembre 2026 : du lundi 30 novembre au lundi 28 décembre, cinq lectures de la même route.
    const lus = api.getPlanningSemaine.mock.calls.map((c) => c[0])
    expect(lus).toEqual(expect.arrayContaining(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']))
    expect(document.querySelector('.pl-grille')).toBeNull()
    await userEvent.click(screen.getAllByRole('button', { name: 'Lundi 21 décembre : ouvrir la semaine' })[0])
    expect(await screen.findByText('Semaine du 21 décembre')).toBeInTheDocument()
    expect(api.getPlanningSemaine).toHaveBeenCalledWith('2026-12-21')
  })

  it('ACHT1404 écart 4 · recherche de l’en-tête : la carte qui ne correspond pas est estompée, jamais retirée ; « Tout est à jour · heure »', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getByText(/^Tout est à jour · \d{2}:\d{2}$/)).toBeInTheDocument()
    const champ = screen.getByRole('searchbox', { name: 'Rechercher dans le planning' })
    expect(champ).toHaveAttribute('placeholder', 'Chantier, équipe, ville ou référence')
    await userEvent.type(champ, 'fes')
    expect(screen.getByText('Riad Fassi').closest('.pl-carte')).not.toHaveAttribute('data-hors-recherche')
    expect(screen.getByText('Usine Atlas Plast').closest('.pl-carte')).toHaveAttribute('data-hors-recherche', 'oui')
    expect(screen.getByText('Villa Idrissi — Mohammedia').closest('.pl-placer__item')).toHaveAttribute('data-hors-recherche', 'oui')
    await userEvent.clear(champ)
    await userEvent.type(champ, 'équipe hamza')
    expect(document.querySelector('.pl-carte[data-hors-recherche]')).toBeNull()
  })

  it('plein cadre : « Autres vues » va à droite de l’en-tête, hors de la rangée de recherche', async () => {
    const [emplacementRecherche, emplacementActions] = [document.createElement('div'), document.createElement('div')]
    document.body.append(emplacementRecherche, emplacementActions)
    try {
      renderAvecAuth(<ContexteCoque.Provider value={{ plein: true, emplacementRecherche, emplacementActions }}><PlanificationPage /></ContexteCoque.Provider>, { role: 'responsable', permissions: droits })
      expect(await within(emplacementRecherche).findByText(/^Tout est à jour · \d{2}:\d{2}$/)).toBeInTheDocument()
      expect(within(emplacementActions).getByText('Autres vues')).toBeInTheDocument()
      expect(within(emplacementRecherche).queryByText('Autres vues')).toBeNull()
    } finally { emplacementRecherche.remove(); emplacementActions.remove() }
  })

  it('ACHT1404 écart 4 · lecture en échec : pas de « Tout est à jour »', async () => {
    api.getPlanningSemaine.mockRejectedValue(new Error('réseau'))
    renderPage('responsable', droits)
    expect(await screen.findByRole('alert')).toHaveTextContent('n’a pas pu être lu')
    expect(screen.queryByText(/Tout est à jour/)).toBeNull()
  })

  it('lot 2 · carte sans intervention : rendue, non glissable, sans « jour N sur M », ouvre Planifier', async () => {
    avecCartesSansIntervention(1)
    renderPage('responsable', droits)
    const lien = await screen.findByText('Sans pose 0')
    const bloc = lien.closest('[data-sans-intervention]')
    expect(bloc).not.toBeNull()
    expect(bloc.querySelector('[draggable="true"]')).toBeNull()
    expect(bloc).not.toHaveAttribute('draggable')
    expect(bloc.textContent).not.toMatch(/Jour \d+ sur/)
    await userEvent.click(screen.getByRole('button', { name: 'Planifier Sans pose 0' }))
    expect(await screen.findByText('Planifier la pose · Sans pose 0')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveTextContent('l’acompte encaissé est exigé')
  })

  it('rejeu lot 2 V1 · « Planifier » vit dans la tuile de la carte, dans sa case du jour, et reste cliquable', async () => {
    avecCartesSansIntervention(1)
    renderPage('responsable', droits)
    await screen.findByText('Sans pose 0')
    const bouton = screen.getByRole('button', { name: 'Planifier Sans pose 0' })
    const bloc = bouton.closest('.pl-carte-bloc')
    expect(bloc).not.toBeNull()
    expect(bloc).toHaveAttribute('data-du', '2026-12-21')
    expect(bloc.closest('.pl-bande')).not.toBeNull()
    expect(bloc.querySelector('.pl-carte')).toHaveTextContent('Sans pose 0')
    expect(bouton).toHaveClass('pl-bouton')
    await userEvent.click(bouton)
    expect(await screen.findByText('Planifier la pose · Sans pose 0')).toBeInTheDocument()
  })

  it('lot 2 · deux cartes sans intervention : aucun avertissement de clé React', async () => {
    avecCartesSansIntervention(2)
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderPage('responsable', droits)
    expect(await screen.findByText('Sans pose 1')).toBeInTheDocument()
    expect(screen.getByText('Sans pose 0')).toBeInTheDocument()
    const cle = erreurs.mock.calls.filter((a) => String(a[0]).includes('same key') || String(a[0]).includes('unique "key"'))
    erreurs.mockRestore()
    expect(cle).toHaveLength(0)
  })

  it('ACHT1404 · « À placer » : poignée de glisser au lieu du bouton « Planifier », aide au glisser', async () => {
    renderPage('responsable', droits)
    expect(await screen.findByText('Glissez une carte sur un jour libre de la grille.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Planifier' })).toBeNull()
    const carte = screen.getByText('Villa Idrissi — Mohammedia').closest('.pl-placer__item')
    expect(carte).toHaveAttribute('draggable', 'true')
    expect(screen.getByText('Boulangerie Nour — Salé').closest('.pl-placer__item')).not.toHaveAttribute('draggable')
    await userEvent.click(screen.getByRole('button', { name: 'Planifier Villa Idrissi' }))
    expect(await screen.findByText('Planifier la pose · Villa Idrissi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('')
  })

  it('ACHT1404 écart 5 · « À placer » : poignée sur la carte prête, cadenas sur celle qui attend, phrase « Glissez… » quand une carte se glisse', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    const sansPrete = JSON.parse(JSON.stringify(data))
    sansPrete.a_placer = sansPrete.a_placer.filter((p) => !p.prete)
    api.getPlanningSemaine.mockResolvedValue({ data: sansPrete })
    renderPage('responsable', droits)
    // Relecture du 24/12 (G8) : aucune carte ne se glisse, la phrase ne le promet donc pas.
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByText('Glissez une carte sur un jour libre de la grille.')).toBeNull()
    expect(screen.getByText('prêts à poser, sans date')).toBeInTheDocument()
    const attente = screen.getByText('Boulangerie Nour — Salé').closest('.pl-placer__item')
    expect(attente.querySelector('.pl-placer__cadenas')).not.toBeNull()
    expect(attente.querySelector('.pl-placer__poignee')).toBeNull()
    expect(attente).toHaveAttribute('aria-disabled', 'true')
    cleanup()
    api.getPlanningSemaine.mockResolvedValue({ data })
    renderPage('responsable', droits)
    const prete = (await screen.findByText('Villa Idrissi — Mohammedia')).closest('.pl-placer__item')
    expect(prete.querySelector('.pl-placer__poignee')).not.toBeNull()
    expect(prete.querySelector('.pl-placer__cadenas')).toBeNull()
    // La poignée précède le texte, comme la maquette (icône à gauche).
    expect(prete.firstElementChild).toHaveClass('pl-placer__poignee')
  })

  it('ACHT1404 écart 6 · charge chiffrée comme la maquette (« jours · lun. 21 au … »), plus « N interventions » ; conflit dit en phrase', async () => {
    // Sans `premier_jour` / `dernier_jour` servis, la plage se lit sur les cartes de la grille.
    const data = avantLot3()
    api.getPlanningSemaine.mockResolvedValue({ data })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const ligne = document.querySelector('.pl-charge__ligne')
    // Le contrat : Équipe Hamza occupée lundi 21 et mercredi 23 (deux jours qui ne se suivent pas).
    expect(ligne).toHaveTextContent('Équipe Hamza2jours · lun. 21, mer. 23')
    expect(document.querySelector('.pl-charge')).not.toHaveTextContent(/intervention/)
    expect(document.querySelector('.pl-charge__double')).toHaveTextContent(/^Lundi en double$/)
    expect(screen.getByRole('img', { name: 'Équipe Hamza : 2 jours, lundi 21, mercredi 23, lundi en double' })).toBeInTheDocument()
    expect(screen.getByText('L’Équipe Hamza a deux chantiers le même jour')).toBeInTheDocument()
    cleanup()
    // Des jours qui se suivent s'écrivent en plage, comme « lun. 21 au jeu. 24 » de la maquette.
    const suite = JSON.parse(JSON.stringify(data))
    suite.equipes[0].jours[1].cartes = [{ ...suite.equipes[0].jours[2].cartes[0], intervention_id: 399 }]
    suite.charge[0].jours_occupes = 3
    api.getPlanningSemaine.mockResolvedValue({ data: suite })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-charge__ligne')).toHaveTextContent('Équipe Hamza3jours · lun. 21 au mer. 23')
  })

  it('ACHT1404 · déposer une carte « À placer » sur un jour ouvre le dialogue à cette date', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Glissez une carte sur un jour libre de la grille.')
    const cases = document.querySelectorAll('.pl-case')
    fireEvent.dragOver(cases[2], { dataTransfer: { getData: () => '' } })
    expect(cases[2]).toHaveAttribute('data-survol', 'oui')
    fireEvent.drop(cases[2], { dataTransfer: { getData: () => '102' } })
    expect(await screen.findByText('Planifier la pose · Villa Idrissi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-23')
    expect(api.planifierPose).not.toHaveBeenCalled()
  })

  // ── Relecture du 24/12/2026 (verdict PROCHE) ──
  // Villa Bennani (101) posée trois jours de suite, du mercredi 23 au vendredi 25.
  const poseLongue = () => {
    const d = lot3()
    const eq = d.equipes.find((e) => e.jours.some((j) => j.cartes.some((c) => c.installation_id === 101)))
    const modele = eq.jours[2].cartes.find((c) => c.installation_id === 101)
    eq.jours[2].cartes = [{ ...modele, jour_rang: 1, jour_total: 3 }]
    eq.jours[3].cartes = [{ ...modele, intervention_id: 9002, jour_rang: 2, jour_total: 3 }]
    eq.jours[4].cartes = [{ ...modele, intervention_id: 9003, jour_rang: 3, jour_total: 3 }]
    return d
  }
  const servir = (d) => api.getPlanningSemaine.mockResolvedValue({ data: d })

  it('forme 2 · une pose de plusieurs jours est UNE carte étirée, qui dit ses jours', async () => {
    servir(poseLongue())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const rang = carteDe('Villa Bennani').closest('.pl-rang')
    expect(rang).toHaveAttribute('data-du', '2026-12-23')
    expect(rang).toHaveAttribute('data-au', '2026-12-25')
    expect(rang.style.gridColumn).toBe('4 / 7')
    expect(rang).toHaveTextContent('Villa Bennani — CasablancaPose · 12 panneaux · 6,96 kWc · jours 1 à 3')
    // Les trois jours couverts ne se disent pas « Libre ».
    for (const j of ['2026-12-23', '2026-12-24', '2026-12-25']) {
      expect(rang.closest('.pl-bande').querySelector(`.pl-case[data-jour="${j}"] .pl-case__vide`)).toBeNull()
    }
  })

  it('G3 · une pose à confirmer est en pointillé sur TOUS ses jours, dans la semaine, le mois et la carte', async () => {
    const d = poseLongue()
    // Un jour d'écart : la pose se lit en deux cartes, les deux attendent la même réponse.
    const eq = d.equipes.find((e) => e.jours.some((j) => j.cartes.some((c) => c.installation_id === 101)))
    eq.jours[3].cartes = []
    for (const j of eq.jours) for (const c of j.cartes) Object.assign(c, { latitude: 33.5, longitude: -7.6 })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const bennani = () => screen.getAllByText('Villa Bennani', { selector: '.pl-carte__client' }).map((e) => e.closest('.pl-carte'))
    expect(bennani().map((c) => c.dataset.attente)).toEqual(['oui', 'oui'])
    const vues = within(screen.getByRole('group', { name: 'Affichage' }))
    await userEvent.click(vues.getByRole('button', { name: 'Carte' }))
    expect((await screen.findByTestId('carte-doublure')).textContent).toMatch(/Villa Bennani[^]*Client à confirmer/)
    await userEvent.click(vues.getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    const duMois = [...mois.querySelectorAll('.pl-mois__carte')].filter((c) => c.textContent.startsWith('Villa Bennani'))
    expect(duMois.length).toBeGreaterThan(1)
    for (const c of duMois) expect(c).toHaveAttribute('data-attente', 'oui')
    // Un chantier sans question en cours reste plein.
    expect([...mois.querySelectorAll('.pl-mois__carte')].find((c) => c.textContent === 'Usine Atlas Plast')).not.toHaveAttribute('data-attente')
  })

  // Même personne, deux lignes : la carte de son équipe et celle à son nom.
  const surDeuxLignes = () => {
    const d = lot3()
    const modele = d.equipes[0].jours[2].cartes[0]
    d.equipes[0].jours[3].cartes = [{ ...modele, intervention_id: 801, installation_id: 501, client: 'Usine Test', conflit: true, confirmation_client: null }]
    d.equipes.push({ equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', initiale: 'H', nb_membres: null,
      jours: d.jours.map((j, i) => ({ date: j.date, cartes: i === 3 ? [{ ...modele, intervention_id: 802, installation_id: 502, client: 'Omar Test', conflit: true, confirmation_client: null }] : [] })) })
    d.charge.push({ ...d.charge[0], equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', jours_occupes: 1, premier_jour: '2026-12-24', dernier_jour: '2026-12-24', jours_en_double: ['2026-12-24'], jours_indisponibles: [], raisons_indisponibles: [] })
    d.conflits.push({ ...d.conflits[0], date: '2026-12-24', genre: 'personne', equipe_id: null, equipe_nom: 'Hamza Chef', personnes: ['Hamza Chef'], cartes: [801, 802], remede: null })
    return d
  }

  it('G2 · une personne sur deux chantiers le même jour, à cheval sur deux lignes, est signalée partout', async () => {
    servir(surDeuxLignes())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const jeudi = [...document.querySelectorAll('.pl-case[data-jour="2026-12-24"][data-conflit="oui"]')]
    expect(jeudi).toHaveLength(2)
    // Dans la ligne de son équipe, l'alerte la NOMME ; dans la sienne, son nom est déjà en tête.
    expect(jeudi.flatMap((c) => surLaCase(c, '.pl-case__alerte').map((e) => e.textContent))).toEqual(['Hamza Chef : deux chantiers', 'En doubleDeux chantiers le même jour'])
    expect(screen.getByText('Aussi : Hamza Chef a deux chantiers jeudi 24.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Hamza Chef : 1 jour.*jeudi en double$/ })).toBeInTheDocument()
    // Le conflit de l'équipe garde sa carte et son remède.
    expect(screen.getByRole('button', { name: 'Régler le conflit de lundi' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    expect(mois.querySelector('[data-jour="2026-12-24"]')).toHaveTextContent('Hamza Chef : deux chantiers')
  })

  it('G2 · seul un conflit de personne : la carte de conflit la nomme, à une ou à plusieurs', async () => {
    const d = surDeuxLignes()
    d.conflits = [{ ...d.conflits.at(-1), personnes: ['Hamza Chef', 'Omar Idrissi'], equipe_nom: 'Hamza Chef, Omar Idrissi' }]
    servir(d)
    renderPage('responsable', droits)
    expect(await screen.findByText('Hamza Chef et Omar Idrissi ont deux chantiers le même jour')).toBeInTheDocument()
    expect(screen.queryByText(/^Aussi/)).toBeNull()
  })

  it('G1 · ligne lue en partie (technicien) : jamais « Libre » ni « 0 jour »', async () => {
    const d = lot3()
    const vide = d.equipes.find((e) => e.jours.every((j) => j.cartes.length === 0))
    vide.lecture_partielle = true
    servir(d)
    renderPage('technicien', ['installation_voir'])
    await screen.findByText('Semaine du 21 décembre')
    const bande = screen.getByText(vide.nom, { selector: '.pl-equipe__nom' }).closest('.pl-bande')
    expect(bande).not.toHaveTextContent('Libre')
    expect(bande).toHaveTextContent('Non visible')
    const charge = screen.getByRole('img', { name: new RegExp(`^${vide.nom} : non visible`) })
    expect(charge).not.toHaveTextContent('0')
    // Sa propre équipe se lit en entier : « Libre » y reste vrai.
    expect(screen.getAllByText('Libre').length).toBeGreaterThan(0)
  })

  it('clés servies · « 2 manquent », retard, raison d’une absence et « Proposé ici » sur la ligne du remède', async () => {
    const d = lot3()
    cartesDe(d, 101)[0].retard_jours = 2
    d.equipes.push({ ...d.equipes[1], equipe_id: d.conflits[0].remede.equipe_id, nom: 'Équipe Karim' })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(carteDe('Riad Fassi')).toHaveTextContent('2 manquent')
    expect(carteDe('Villa Bennani')).toHaveTextContent('En retard de 2 jours')
    expect(carteDe('Villa Bennani')).not.toHaveTextContent('manque')
    expect(screen.getByText('congé jusqu’au ven. 25')).toBeInTheDocument()
    const propose = screen.getByText('Proposé ici : Riad Fassi').closest('.pl-rang')
    expect(propose).toHaveAttribute('data-du', d.conflits[0].remede.date)
    expect(propose.closest('.pl-bande')).toHaveTextContent('Équipe Karim')
  })

  it('G4 · serveur sans `technicien_id` : « Karim Bennis » se retrouve parmi deux Karim', async () => {
    const d = lot3()
    delete d.conflits[0].remede.technicien_id
    servir(d)
    crm.getAssignableUsers.mockResolvedValue({ data: [
      { id: 30, username: 'a', first_name: 'Karim', last_name: 'Chef', nom: 'Karim Chef' },
      { id: 31, username: 'b', first_name: 'Karim', last_name: 'Bennis', nom: 'Karim Bennis' },
    ] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue('31'))
  })

  it('G4 · `technicien_id` servi : c’est ce compte, même quand le nom ne se retrouve pas', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 22, username: 'a', first_name: 'Karim', last_name: 'Bennis' }, { id: PROPOSE, username: 'b', first_name: 'K.', last_name: 'B.' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
  })

  it('G4 · proposé introuvable : le choix est demandé, « garder l’actuel » n’est jamais envoyé en silence', async () => {
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 7, username: 'h', first_name: 'Hamza' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await screen.findByRole('option', { name: 'Choisir le technicien' })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Technicien : Karim Bennis n’a pas pu être présélectionné')
    expect(api.planifierPose).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByLabelText('Technicien'), 'garder')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenCalledWith(103, { date_pose_prevue: '2026-12-24' }))
  })

  it('G5 · dimanche servi : septième colonne en Semaine et en Mois ; six colonnes sans travail ce jour-là', async () => {
    const d = lot3()
    d.jours.push({ date: '2026-12-27' })
    const carte = { ...d.equipes[0].jours[2].cartes[0], intervention_id: 990, installation_id: 990, client: 'Pose Dominicale' }
    d.equipes.forEach((e, i) => e.jours.push({ date: '2026-12-27', cartes: i === 0 ? [carte] : [] }))
    api.getPlanningSemaine.mockImplementation((debut) => Promise.resolve({ data: !debut || debut === '2026-12-21' ? d : { ...lot3(), debut, equipes: [], conflits: [] } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelectorAll('.pl-grille__jour')).toHaveLength(7)
    expect(carteDe('Pose Dominicale').closest('.pl-rang')).toHaveAttribute('data-du', '2026-12-27')
    const vues = () => within(screen.getByRole('group', { name: 'Affichage' }))
    await userEvent.click(vues().getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    expect([...mois.querySelectorAll('.pl-mois__tete')].at(-1)).toHaveTextContent('Dim.')
    expect(mois.querySelectorAll('[data-jour="2026-12-27"]')).toHaveLength(1)
    expect(mois.querySelector('[data-jour="2026-12-27"]')).toHaveTextContent('Pose Dominicale')
    cleanup()
    api.getPlanningSemaine.mockImplementation((debut) => Promise.resolve({ data: { ...lot3(), ...(debut ? { debut } : {}) } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelectorAll('.pl-grille__jour')).toHaveLength(6)
    await userEvent.click(vues().getByRole('button', { name: 'Mois' }))
    expect((await screen.findByTestId('planning-mois')).querySelectorAll('.pl-mois__tete')).toHaveLength(6)
  })

  it('G9 · retirer le congé d’UNE personne ne dit pas que l’équipe redevient disponible', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const x = lot3().indisponibilites.find((k) => !k.toute_l_equipe)
    const bloc = [...document.querySelectorAll('.pl-indispo[data-toute="non"]')][0]
    await userEvent.click(within(bloc).getByRole('button', { name: /^Retirer/ }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent(`${x.personnes.join(' et ')} redevient disponible ces jours-là.`)
    expect(dialogue).not.toHaveTextContent('L’équipe redevient')
  })

  it('G10 · charge jeudi et samedi : les deux jours, jamais la plage qui compte le vendredi libre', async () => {
    const d = surDeuxLignes()
    const h = d.equipes.at(-1)
    h.jours[5].cartes = [{ ...h.jours[3].cartes[0], intervention_id: 803 }]
    Object.assign(d.charge.at(-1), { jours_occupes: 2, dernier_jour: '2026-12-26' })
    servir(d)
    renderPage('responsable', droits)
    const ligne = await screen.findByRole('img', { name: /^Hamza Chef : 2 jours/ })
    expect(ligne).toHaveTextContent('jours · jeu. 24, sam. 26')
    expect(ligne).not.toHaveTextContent('24 au')
  })

  it('G11 · la liste des techniciens dit le poste de chacun', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 31, username: 'b', first_name: 'Karim', last_name: 'Bennis', nom: 'Karim Bennis', poste: 'Poseur' }, { id: 5, username: 'd', first_name: 'Sara', last_name: '', nom: 'Sara', poste: 'Directrice' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    expect(await screen.findByRole('option', { name: 'Karim · Poseur' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voir aussi 1 compte du bureau' }))
    expect(screen.getByRole('option', { name: 'Sara · Directrice' })).toBeInTheDocument()
  })

  it('G6 · semaine sans aucune position : la vue Carte reste et dit pourquoi elle est vide', async () => {
    const d = lot3()
    for (const c of d.equipes.flatMap((e) => e.jours.flatMap((x) => x.cartes))) { c.latitude = null; c.longitude = null }
    servir(d)
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Carte' }))
    expect(await screen.findByText(/^Aucun chantier de cette semaine n’a de position/)).toBeInTheDocument()
  })

  it('G7 · calendrier techniciens : le client en tête de la carte, la référence sur sa ligne', async () => {
    api.getCalendrierInterventions.mockResolvedValue({ data: [{ technicien: { id: 1, nom: 'Ali' }, interventions: [
      { id: 10, installation_reference: 'CHT-202612-0105', client_nom: 'Client A', date_prevue: '2026-07-15' }] }] })
    renderPage('responsable', droits)
    await userEvent.click(screen.getByText('Calendrier techniciens'))
    const [client, reference, quand] = (await screen.findByTestId('iv-libelle-10')).children
    // Tour 2 (8) : la date sous le nom ; à sa droite, elle ne lui laissait qu'une lettre.
    expect(quand).toHaveTextContent(/2026/)
    expect(client).toHaveTextContent(/^Client A$/)
    expect(reference).toHaveTextContent(/^CHT-202612-0105$/)
  })

  it('forme · bandes à la hauteur du contenu, barre sur une ligne, plan et note de la carte séparés', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    // Plus de part `1fr` ni de plancher de 112 px : une équipe sans carte ne prend pas la hauteur de la plus chargée.
    expect(style(document.querySelector('.pl-grille')).gridAutoRows).toBe('auto')
    for (const sel of ['.pl-case', '.pl-equipe']) expect(style(document.querySelector(sel)).minHeight).not.toBe('112px')
    expect(style(document.querySelector('.pl-conflit__action')).height).toBe('52px')
    for (const sel of ['.pl-barre__titre', '.pl-barre__sous', '.pl-barre__geste', '.pl-vues__choix']) {
      expect(style(document.querySelector(sel)).whiteSpace, sel).toBe('nowrap')
    }
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Carte' }))
    const plan = (await screen.findByTestId('carte-doublure'))
    expect(style(plan).display).toBe('flex')
    expect(style(plan).flexDirection).toBe('column')
  })

  // Une ligne au nom d'une personne, membre d'une équipe déjà servie.
  const lignePersonne = (d, nom, id = 77) => {
    d.equipes.push({ equipe_id: null, technicien_id: id, nom, initiale: nom[0], nb_membres: null, lecture_partielle: false, jours: d.jours.map((j) => ({ date: j.date, cartes: [] })) })
    d.charge.push({ ...d.charge[0], equipe_id: null, technicien_id: id, nom, nb_cartes: 0, nb_chantiers: 0, jours_occupes: 0, premier_jour: null, dernier_jour: null, jours_en_double: [], jours_indisponibles: [], raisons_indisponibles: [] })
    return d
  }
  const bandeDe = (nom) => screen.getByText(nom, { selector: '.pl-equipe__nom' }).closest('.pl-bande')

  it('tour 2 (1) · le nombre d’équipes ne compte ni les personnes seules ni « Sans équipe »', async () => {
    const d = lignePersonne(lot3(), 'Hamza Ouazzani')
    const nb = lot3().equipes.length
    d.equipes.push({ equipe_id: null, technicien_id: null, nom: 'Sans équipe', initiale: 'S', nb_membres: null, jours: d.jours.map((j) => ({ date: j.date, cartes: [] })) })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelectorAll('.pl-bande')).toHaveLength(nb + 2)
    expect(document.querySelector('.pl-barre__sous')).toHaveTextContent(new RegExp(`· ${nb} équipes?$`))
  })

  it('tour 2 (2) · au-delà de trois lignes, la pastille reste au-dessus du nom, à sa taille', async () => {
    const d = lot3()
    for (const id of [90, 91, 92]) d.equipes.push({ ...d.equipes[1], equipe_id: id, nom: `Équipe ${id}` })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const bande = bandeDe('Équipe 92')
    expect(style(bande.querySelector('.pl-equipe')).flexDirection).toBe('column')
    expect(style(bande.querySelector('.pl-equipe__initiale')).width).toBe('34px')
    expect(style(bande.querySelector('.pl-equipe__nom')).fontSize).toBe('14px')
  })

  it('tour 2 (4) · le cadre du conflit tient ses cartes et l’alerte, sans attendre la hauteur des autres jours', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const pile = document.querySelector('.pl-pile[data-conflit="oui"]')
    expect(pile.querySelectorAll('.pl-carte')).toHaveLength(2)
    expect(pile.lastElementChild).toHaveTextContent(/^En doubleDeux chantiers le même jour$/)
    expect(document.querySelector('.pl-cadre-haut')).toBeNull()
    appliquerFeuille()
    expect(style(pile).alignSelf).toBe('start')
    expect(style(pile).borderTopWidth).toBe('2px')
    // La case, haute comme la bande, ne porte plus le cadre.
    expect(style(document.querySelector('.pl-case[data-conflit="oui"]')).outlineStyle).not.toBe('solid')
  })

  it('tour 2 (4) · conflit sous une carte étirée : le cadre commence en haut du jour et passe DERRIÈRE la carte, dont le texte reste entier', async () => {
    const d = poseLongue()
    const eq = d.equipes.find((e) => e.jours.some((j) => j.cartes.some((c) => c.installation_id === 101)))
    const longue = eq.jours[3].cartes.find((c) => c.installation_id === 101)
    const autre = { ...longue, intervention_id: 950, installation_id: 950, client: 'Usine Test', jour_rang: 1, jour_total: 1 }
    eq.jours[3].cartes.push(autre)
    d.conflits.push({ ...d.conflits[0], date: '2026-12-24', equipe_id: eq.equipe_id, equipe_nom: eq.nom, cartes: [longue.intervention_id, 950], remede: null })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const etiree = carteDe('Villa Bennani').closest('.pl-rang')
    const pile = carteDe('Usine Test').closest('.pl-pile')
    const haut = document.querySelector('.pl-cadre-haut')
    expect(haut.style.gridColumn).toBe(pile.style.gridColumn)
    // Le haut s'arrête au rang où la pile commence : les deux morceaux se touchent.
    expect(haut.style.gridRow.split(' / ')[1]).toBe(pile.style.gridRow.split(' / ')[0])
    expect(haut.compareDocumentPosition(etiree) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(pile.lastElementChild).toHaveTextContent('Deux chantiers le même jour')
  })

  it('tour 2 (5) · l’absence d’une personne est hachurée comme celle d’une équipe, et nommée', async () => {
    servir(lot3())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const [une, equipe] = ['non', 'oui'].map((t) => document.querySelector(`.pl-indispo[data-toute="${t}"]`))
    expect(style(une).background).toMatch(/repeating-linear-gradient/)
    expect(style(une).background).toBe(style(equipe).background)
    expect(style(une).borderStyle).toBe(style(equipe).borderStyle)
  })

  it('tour 2 (6) · « Proposé ici » se voit même pour une personne sans ligne, et se dit hors de la semaine', async () => {
    const d = lot3()
    Object.assign(d.conflits[0].remede, { equipe_id: null, equipe_nom: null })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const bande = bandeDe('Karim Bennis')
    expect(bande).toHaveTextContent('Proposé ici : Riad Fassi')
    // Le serveur n'a rien servi d'autre sur cette personne : ses jours ne se disent pas « Libre ».
    expect(bande).not.toHaveTextContent('Libre')
    cleanup()
    const plusTard = lot3()
    Object.assign(plusTard.conflits[0].remede, { date: '2026-12-29', equipe_id: plusTard.equipes[1].equipe_id })
    servir(plusTard)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(within(bandeDe(plusTard.equipes[1].nom)).getByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' })).toHaveTextContent('Proposémar. 29')
    expect(document.querySelector('.pl-propose')).toBeNull()
  })

  it('tour 2 (6) · « À placer » dit le nombre de panneaux dès qu’il est servi', async () => {
    const d = lot3()
    d.a_placer[0].nb_panneaux = 10
    servir(d)
    renderPage('responsable', droits)
    const [avec, sans] = (await screen.findAllByText(/kWc$/, { selector: '.pl-placer__detail' })).map((e) => e.textContent)
    expect(avec).toMatch(/^10 panneaux · 5,8/)
    expect(sans).not.toContain('panneau')
  })

  it('tour 2 (7) · une personne absente l’est sur SA ligne comme sur celle de son équipe', async () => {
    const x = lot3().indisponibilites.find((k) => k.toute_l_equipe)
    const [nom] = x.personnes
    servir(lignePersonne(lot3(), nom))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    for (const n of [nom, x.equipe_nom]) {
      const c = bandeDe(n).querySelector(`.pl-case[data-jour="${x.jours[0]}"]`)
      expect(c.querySelector('.pl-case__vide'), n).toBeNull()
      expect(surLaCase(c, '.pl-indispo'), n).toHaveLength(1)
    }
    expect(bandeDe(nom)).not.toHaveTextContent('Toute l’équipe')
    expect(bandeDe(nom)).toHaveTextContent('congé jusqu’au ven. 25')
    // Retirer se fait sur la ligne de l'équipe, une seule fois ; la charge dit la même absence.
    expect(within(bandeDe(nom)).queryByRole('button', { name: /^Retirer/ })).toBeNull()
    const charge = screen.getByRole('img', { name: new RegExp(`^${nom} : `) })
    expect(charge).toHaveTextContent('congé ven. 25')
    expect(charge.querySelectorAll('[data-etat="indisponible"]')).toHaveLength(x.jours.length)
  })

  it('tour 2 (8) · une pose déplacée se remet où elle était : jour et technicien d’avant, présélectionnés', async () => {
    const avant = { date_prevue: '2099-01-05', technicien: 41, technicien_nom: 'Youssef Amrani' }
    api.getIntervention.mockResolvedValue({ data: avant })
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: PROPOSE, username: 'k', first_name: 'Karim' }, { id: 41, username: 'y', first_name: 'Youssef' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    const bouton = await screen.findByRole('button', { name: 'Remettre au lun. 5' })
    expect(bouton.closest('[role="status"]')).toHaveTextContent('Riad Fassi : pose déplacée du lun. 5 au jeu. 24 décembre.')
    await userEvent.click(bouton)
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue('41'))
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2099-01-05')
    // Rien n'est écrit avant la confirmation.
    expect(api.planifierPose).toHaveBeenCalledTimes(1)
    api.getIntervention.mockResolvedValue({ data: { ...avant, technicien: PROPOSE } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenLastCalledWith(103, { date_pose_prevue: '2099-01-05', technicien: 41 }))
  })

  it('tour 2 (8) · jour d’avant déjà passé : aucun bouton « Remettre » que le serveur refuserait', async () => {
    api.getIntervention.mockResolvedValue({ data: { date_prevue: '2020-01-06', technicien: null, technicien_nom: null } })
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByText(/L’ancien jour est passé\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remettre/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Changer la date' })).toBeInTheDocument()
  })

  // ── Tour 3 ──
  const KARIM = { id: 9, nom: 'Équipe Karim', chef: PROPOSE, membres: [PROPOSE, 32], actif: true }
  const ouvrirRemede = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
  }
  // Un remède de la semaine servie tombe la semaine suivante, que le serveur sert sans conflit.
  const deuxSemaines = (d, date = '2026-12-29') => {
    d.conflits[0].remede = { ...d.conflits[0].remede, date, equipe_id: d.equipes[1].equipe_id, equipe_nom: d.equipes[1].nom }
    const jours = d.jours.map((_, i) => ({ date: new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10) }))
    const suivante = { ...lot3(), debut: '2026-12-28', jours, conflits: [], indisponibilites: [], a_placer: [], equipes: d.equipes.map((e) => ({ ...e, jours: jours.map((j) => ({ ...j, cartes: [] })) })) }
    api.getPlanningSemaine.mockImplementation((l) => Promise.resolve({ data: l === '2026-12-28' ? suivante : d }))
    return suivante
  }

  it('tour 3 · techniciens : le terrain seul (poste ou membre d’équipe), le bureau à un geste, personne de retiré', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 5, username: 'd', first_name: 'Sara', poste: 'Directrice' }, { id: 6, username: 'a', first_name: 'Admin' }, { id: PROPOSE, username: 'b', first_name: 'Karim' }, { id: 40, username: 'e', first_name: 'Anas', poste: 'Électricien' }] })
    renderPage('responsable', droits)
    await ouvrirRemede()
    const options = () => [...screen.getByLabelText('Technicien').querySelectorAll('option')].map((o) => o.textContent)
    await waitFor(() => expect(options()).toEqual(['Garder le technicien actuel', 'Karim · Équipe Karim', 'Anas · Électricien']))
    await userEvent.click(screen.getByRole('button', { name: 'Voir aussi 2 comptes du bureau' }))
    expect(options()).toEqual(['Garder le technicien actuel', 'Karim · Équipe Karim', 'Anas · Électricien', 'Sara · Directrice', 'Admin'])
  })

  it('tour 3 (E5) · la proposition de la semaine suivante est annoncée, y mène, et y a sa case pointillée à valider', async () => {
    const d = lot3()
    deuxSemaines(d)
    renderPage('responsable', droits)
    const renvoi = await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' })
    expect(renvoi.closest('.pl-bande')).toHaveTextContent(d.equipes[1].nom)
    await userEvent.click(renvoi)
    await screen.findByText('Semaine du 28 décembre')
    const bande = bandeDe(d.equipes[1].nom)
    const boite = bande.querySelector('.pl-propose')
    expect(boite).toHaveTextContent('Proposé ici : Riad Fassi')
    expect(boite).toHaveAttribute('data-du', '2026-12-29')
    appliquerFeuille()
    expect(style(boite).borderTopStyle).toBe('dashed')
    await userEvent.click(within(boite).getByRole('button', { name: 'Valider la proposition : Riad Fassi' }))
    expect(await screen.findByText('Replanifier la pose · Riad Fassi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-29')
  })

  it('tour 3 (G4) · deux conflits, un même créneau : une seule proposition, le second attend', async () => {
    const d = lot3()
    const c = d.equipes[0].jours[2].cartes[0]
    d.equipes[0].jours[2].cartes.push({ ...c, intervention_id: 888, installation_id: 188, client: 'Omar Test' })
    d.conflits.push({ ...d.conflits[0], date: '2026-12-23', cartes: [c.intervention_id, 888], remede: { ...d.conflits[0].remede, installation_id: 188 } })
    d.equipes.push({ ...d.equipes[1], equipe_id: d.conflits[0].remede.equipe_id, nom: 'Équipe Karim' })
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect([...document.querySelectorAll('.pl-propose__titre')].map((e) => e.textContent)).toEqual(['Proposé ici : Riad Fassi'])
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('mercredi 23. Son créneau sera cherché une fois le premier conflit réglé.')
  })

  it('tour 3 (G3) · la pose est rangée sur l’équipe annoncée, et « Remettre » rend l’ancienne', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    api.getIntervention.mockResolvedValue({ data: { date_prevue: '2099-01-05', technicien: PROPOSE, technicien_nom: 'Karim', equipe_ref: 7 } })
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 302 } } } })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await ouvrirRemede()
    expect(screen.getByText('Équipe : Équipe Karim. La pose s’affichera sur sa ligne.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Remettre au lun. 5' }))
    expect(dit).toHaveBeenCalledWith('Pose planifiée le jeudi 24 décembre.')
    expect(api.updateIntervention).toHaveBeenCalledWith(302, { equipe_ref: 9 }, { suppressErrorToast: true })
    api.getIntervention.mockResolvedValue({ data: { date_prevue: '2026-12-24', technicien: PROPOSE, technicien_nom: 'Karim', equipe_ref: 9 } })
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.updateIntervention).toHaveBeenLastCalledWith(302, { equipe_ref: 7 }, { suppressErrorToast: true }))
  })

  it('tour 3 (G1, G2) · équipe absente : le refus du serveur est dit, jamais « Pose planifiée »', async () => {
    const raison = 'Pose refusée le 24/12/2026 : Équipe Karim indisponible : formation. Choisissez une autre date ou une autre équipe.'
    const refus = { response: { status: 409, data: { date_prevue: [raison] } } }
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    api.planifierPose.mockRejectedValueOnce(refus)
    renderPage('responsable', droits)
    await ouvrirRemede()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(`Date de pose : ${raison}`)
    expect(api.updateIntervention).not.toHaveBeenCalled()
    // Date acceptée, équipe refusée : les deux sont dits, et fermer relit la grille.
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 302 } } } })
    api.updateIntervention.mockRejectedValue(refus)
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(`La date du jeudi 24 décembre est enregistrée, mais pas l’équipe (Équipe Karim) : ${raison}`))
    expect(dit).not.toHaveBeenCalled()
    const lectures = api.getPlanningSemaine.mock.calls.length
    await userEvent.click(screen.getByText('Fermer', { selector: '.pl-bouton' }))
    await waitFor(() => expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lectures))
  })

  // Riad Fassi (302) : une pose d'un jour, sans conflit.
  const sansConflit = () => {
    const d = lot3()
    d.conflits = []
    d.equipes[0].jours[0].cartes = d.equipes[0].jours[0].cartes.filter((c) => c.intervention_id === 302).map((c) => ({ ...c, conflit: false }))
    return d
  }

  it('tour 3 (G6) · une pose sans conflit se redate par un bouton ou en la glissant', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [{ id: 8, nom: 'Équipe Youssef', chef: 41, membres: [41] }] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 41, username: 'y', first_name: 'Youssef' }] })
    servir(sansConflit())
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-21')
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    const rang = carteDe('Riad Fassi').closest('.pl-rang')
    const porte = {}
    const dataTransfer = { setData: (k, v) => { porte[k] = v }, getData: (k) => porte[k] ?? '' }
    // Même ligne : seul le jour change.
    fireEvent.dragStart(rang, { dataTransfer })
    fireEvent.drop(bandeDe('Équipe Hamza').querySelector('.pl-case[data-jour="2026-12-24"]'), { dataTransfer })
    expect(await screen.findByText('Replanifier la pose · Riad Fassi')).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-24')
    expect(screen.queryByText(/^Équipe : /)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    // Autre ligne : l'équipe de la ligne est annoncée, son chef présélectionné, rien n'est écrit seul.
    fireEvent.dragStart(rang, { dataTransfer })
    fireEvent.drop(bandeDe('Équipe Youssef').querySelector('.pl-case[data-jour="2026-12-22"]'), { dataTransfer })
    expect(await screen.findByText(/^Équipe : Équipe Youssef\./)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue('41'))
    expect(api.planifierPose).not.toHaveBeenCalled()
  })

  it('tour 3 (G6) · sans le droit de planifier : ni bouton ni glisser', async () => {
    servir(sansConflit())
    renderPage('technicien', ['installation_voir'])
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryByRole('button', { name: /^Changer la date/ })).toBeNull()
    expect(carteDe('Riad Fassi').closest('.pl-rang')).not.toHaveAttribute('draggable', 'true')
  })

  it('tour 3 (G5) · saisir une absence sur un jour pris prévient avant, et le redit après', async () => {
    api.saisirIndisponibiliteEquipe.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '7')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-23' } })
    const phrase = 'Déjà placé ces jours-là : Villa Bennani (mer. 23). Ce chantier ne bouge pas tout seul : changez sa date.'
    expect(await screen.findByText(phrase)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-24' } })
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-12-24' } })
    await waitFor(() => expect(screen.queryByText(/^Déjà placé/)).toBeNull())
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-23' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect(await screen.findByText(`Équipe Hamza indisponible. ${phrase}`)).toBeInTheDocument()
  })

  it('tour 3 (G7) · la recherche amène la première carte trouvée sous les yeux', async () => {
    const vus = []
    Element.prototype.scrollIntoView = function () { vus.push(this) }
    try {
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(vus).toHaveLength(0)
      fireEvent.change(screen.getByLabelText('Rechercher dans le planning'), { target: { value: 'bennani' } })
      expect(vus.at(-1)).toBe(carteDe('Villa Bennani'))
      fireEvent.change(screen.getByLabelText('Rechercher dans le planning'), { target: { value: 'idrissi' } })
      expect(vus.at(-1)).toHaveTextContent('Villa Idrissi')
      expect(vus.at(-1)).toHaveClass('pl-placer__item')
    } finally { delete Element.prototype.scrollIntoView }
  })

  it('tour 3 (G10) · la liste dit qui est absent le jour choisi, et l’écran le dit de l’équipe visée', async () => {
    const d = lot3()
    d.indisponibilites = [{ ...d.indisponibilites[0], equipe_id: 9, equipe_nom: 'Équipe Karim', toute_l_equipe: true, libelle: 'formation', du: '2026-12-24', au: '2026-12-24', jours: ['2026-12-24'] }]
    servir(d)
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: PROPOSE, username: 'b', first_name: 'Karim' }, { id: 40, username: 'e', first_name: 'Anas', poste: 'Électricien' }] })
    renderPage('responsable', droits)
    await ouvrirRemede()
    expect(await screen.findByRole('option', { name: 'Karim · Équipe Karim · absent ce jour-là' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Anas · Électricien' })).toBeInTheDocument()
    expect(screen.getByText('Équipe Karim : formation le jeudi 24 décembre. Choisissez un autre jour ou une autre personne.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-23' } })
    expect(screen.queryByText(/^Équipe Karim : formation/)).toBeNull()
  })

  it('tour 3 (G8) · la ligne d’une personne dont l’équipe pose ce jour-là n’est pas « Libre »', async () => {
    const d = lot3()
    d.equipes.push({ equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', initiale: 'H', nb_membres: null, lecture_partielle: false, jours: d.jours.map((j) => ({ ...j, cartes: [] })) })
    d.charge.push({ equipe_id: null, technicien_id: 77, nom: 'Hamza Chef', jours_occupes: 0, jours_en_double: [] })
    servir(d)
    api.getEquipesTerrain.mockResolvedValue({ data: [{ id: 7, nom: 'Équipe Hamza', chef: 77, membres: [77] }] })
    renderPage('responsable', droits)
    const jour = (x) => bandeDe('Hamza Chef').querySelector(`.pl-case[data-jour="${x}"]`)
    await screen.findByText('Semaine du 21 décembre')
    await waitFor(() => expect(jour('2026-12-23')).toHaveTextContent('Avec Équipe Hamza'))
    expect(jour('2026-12-25')).toHaveTextContent('Libre')
    expect(screen.getByRole('img', { name: /^Hamza Chef : / }).querySelector('.pl-charge__absence')).toHaveTextContent('Avec Équipe Hamza : lun. 21, mer. 23')
  })

  it('tour 3 (E7) · un poseur absent sur deux : dit dans la charge, sans hachurer l’équipe', async () => {
    const d = lot3()
    d.indisponibilites = [{ ...d.indisponibilites[0], toute_l_equipe: false, personnes: ['Hamza Ouazzani'], libelle: 'congé', jours: ['2026-12-25'] }]
    d.charge[1].jours_indisponibles = []
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const charge = screen.getByRole('img', { name: /^Équipe Youssef : / })
    expect(charge.querySelector('.pl-charge__absence')).toHaveTextContent('Hamza Ouazzani : congé ven. 25')
    expect(charge.querySelector('[data-etat="indisponible"]')).toBeNull()
  })

  it('tour 3 (G11) · un compte qui ne voit pas tout ne lit pas « Aucun chantier sans date »', async () => {
    const d = lot3()
    d.a_placer = []
    d.equipes[1].lecture_partielle = true
    servir(d)
    renderPage('technicien', ['installation_voir'])
    expect(await screen.findByText('Aucun chantier sans date parmi ceux que vous suivez.')).toBeInTheDocument()
  })

  it('tour 3 (E2, G9) · « À placer » en 13 px, et la petite fenêtre de retrait garde sa marge haute', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const item = document.querySelector('.pl-placer__item')
    expect(style(item.querySelector('.pl-placer__detail')).fontSize).toBe('13px')
    expect(style(document.querySelector('.pl-placer .pl-cote__titre span')).fontFamily).toMatch(/Hanken Grotesk/)
    await userEvent.click(screen.getAllByRole('button', { name: /^Retirer l’indisponibilité/ })[0])
    const fenetre = await screen.findByRole('alertdialog')
    expect(fenetre).toHaveClass('chantiers-v2', 'pl-dialogue')
  })

  it('ACHT1527 · l’entrée « conflit » de la légende servie montre un cadre plein et le signe ⚠', async () => {
    const d = lot3()
    const libelle = 'Cadre rouge et ⚠ : équipe ou personne prise deux fois le même jour'
    d.legende = [...d.legende.filter((l) => l.cle !== 'conflit'), { cle: 'conflit', libelle }]
    servir(d)
    renderPage('responsable', droits)
    const entree = (await screen.findByText(libelle)).closest('.pl-legende > span')
    appliquerFeuille()
    const cadre = entree.querySelector('[data-forme="conflit"]')
    expect([style(cadre).borderTopStyle, style(cadre).borderTopWidth]).toEqual(['solid', '2px'])
    expect(entree.querySelector('.pl-legende__alerte svg')).not.toBeNull()
    expect(document.querySelectorAll('.pl-legende__alerte')).toHaveLength(1)
  })

  // ── Tour 4 ──
  const chercher = (texte) => fireEvent.change(screen.getByLabelText('Rechercher dans le planning'), { target: { value: texte } })

  it('tour 4 (J1) · le menu « Plus » du rail passe devant le panneau collant du planning', async () => {
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const rail = document.createElement('nav')
    rail.className = 'ch-rail'
    document.body.append(rail)
    try {
      expect(style(rail).zIndex).toMatch(/^(auto)?$/)
      appliquerFeuille()
      expect(style(document.querySelector('.pl-semaine')).position).toBe('sticky')
      expect(style(rail).zIndex).toContain('+ 2')
    } finally { rail.remove() }
  })

  it('tour 4 (M1) · recherche sans résultat : c’est dit, et le chantier posé une autre semaine s’ouvre d’un geste', async () => {
    const d = lot3()
    deuxSemaines(d)
    api.getInstallations.mockImplementation(({ search }) => Promise.resolve({ data: { count: search === 'Lahcen' ? 1 : 0, results: search === 'Lahcen' ? [{ id: 9, client_nom: 'Ferme Aït Lahcen', date_pose: '2026-12-28' }] : [] } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    chercher('bennani')
    expect(screen.queryByText(/^Aucun résultat/)).toBeNull()
    chercher('zzzz')
    expect(await screen.findByText('Aucun résultat cette semaine pour « zzzz ». Aucun autre chantier ne correspond.')).toBeInTheDocument()
    chercher('Lahcen')
    expect(screen.getByText('Aucun résultat cette semaine pour « Lahcen ».')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Ferme Aït Lahcen : lundi 28 décembre, y aller' }))
    expect(await screen.findByText('Semaine du 28 décembre')).toBeInTheDocument()
    expect(api.getInstallations).toHaveBeenCalledWith(expect.objectContaining({ search: 'Lahcen', annule: 'sans' }))
  })

  it('tour 4 (M1) · la recherche lit toutes les pages de la réponse, pas la première seule', async () => {
    const page = (n) => ({ data: { count: 4, next: n === 1 ? 'suite' : null, results: [2 * n - 1, 2 * n].map((id) => ({ id, client_nom: `Client ${id}`, date_pose: '2026-12-28' })) } })
    api.getInstallations.mockImplementation(({ page: n = 1 }) => Promise.resolve(page(n)))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    chercher('Client')
    // Le troisième vient de la page 2.
    expect(await screen.findByRole('button', { name: 'Client 3 : lundi 28 décembre, y aller' })).toBeInTheDocument()
    expect(screen.getByText('Et 1 autre : précisez la recherche.')).toBeInTheDocument()
    expect(api.getInstallations).toHaveBeenCalledWith(expect.objectContaining({ search: 'Client', page: 2 }))
  })

  it('tour 4 (M1) · en vue Mois aussi, et le bouton ouvre le mois du chantier', async () => {
    api.getInstallations.mockResolvedValue({ data: [{ id: 9, client_nom: 'Ferme Aït Lahcen', date_pose: '2027-02-02' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Mois' }))
    await screen.findByTestId('planning-mois')
    chercher('Lahcen')
    await userEvent.click(await screen.findByRole('button', { name: 'Ferme Aït Lahcen : mardi 2 février 2027, y aller' }))
    expect(await screen.findByText('Février 2027')).toBeInTheDocument()
  })

  it('tour 4 (M2) · redater sur un jour déjà pris prévient avant l’envoi, sans l’empêcher', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [KARIM] })
    servir(sansConflit())
    renderPage('responsable', droits)
    // Équipe Hamza porte Villa Bennani le mercredi 23 ; Riad Fassi reste sur sa ligne.
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    const phrase = /^Équipe Hamza est déjà sur Villa Bennani le mercredi 23 décembre\. Deux chantiers le même jour font un conflit/
    expect(screen.queryByText(/est déjà sur/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-23' } })
    expect(await screen.findByText(phrase)).toHaveClass('pl-avis')
    expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeEnabled()
    // Confiée à Karim, libre ce jour-là : plus d'avis.
    await userEvent.selectOptions(screen.getByLabelText('Technicien'), String(PROPOSE))
    expect(screen.queryByText(phrase)).toBeNull()
  })

  // Équipe Hamza absente mercredi 23, où Villa Bennani est posée.
  const poseSurAbsence = () => {
    const d = lot3()
    d.conflits = []
    for (const j of d.equipes[0].jours) j.cartes = j.cartes.filter((c) => c.intervention_id === 303)
    d.indisponibilites = [{ ...d.indisponibilites[0], equipe_id: 7, equipe_nom: 'Équipe Hamza', toute_l_equipe: true, libelle: 'Relecture T4 formation', du: '2026-12-23', au: '2026-12-24', jours: ['2026-12-23', '2026-12-24'] }]
    d.charge[0] = { ...d.charge[0], jours_en_double: [], jours_indisponibles: ['2026-12-23', '2026-12-24'] }
    return d
  }

  it('tour 4 (M4) · une pose qui tombe sur une absence est un conflit : grille, panneau, charge et mois', async () => {
    servir(poseSurAbsence())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const jour = (x) => bandeDe('Équipe Hamza').querySelector(`.pl-case[data-jour="${x}"]`)
    expect(jour('2026-12-23')).toHaveAttribute('data-conflit', 'oui')
    expect(jour('2026-12-24')).not.toHaveAttribute('data-conflit')
    expect(surLaCase(jour('2026-12-23'), '.pl-case__alerte')[0]).toHaveTextContent('Équipe indisponible ce jour')
    expect(carteDe('Villa Bennani')).toHaveAttribute('data-conflit', 'oui')
    const panneau = document.querySelector('.pl-conflit')
    expect(panneau).toHaveTextContent('Un conflit mercredi 23')
    expect(panneau).toHaveTextContent('L’Équipe Hamza n’est pas disponible mercredi 23')
    expect(panneau).toHaveTextContent('Relecture T4 formation : la pose de Villa Bennani tombe ce jour-là. Changez sa date ou son équipe.')
    const charge = screen.getByRole('img', { name: /^Équipe Hamza : / })
    expect(charge.querySelectorAll('[data-etat="absence"]')).toHaveLength(1)
    expect(charge).toHaveTextContent('Mercredi : posé pendant l’absence')
    await userEvent.click(within(panneau).getByRole('button', { name: 'Régler le conflit de mercredi' }))
    expect(await screen.findByText('Replanifier la pose · Villa Bennani')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    expect(mois.querySelector('[data-jour="2026-12-23"][data-conflit="oui"]')).toHaveTextContent('Équipe Hamza indisponible')
  })

  it('tour 4 (F6) · le motif garde ses capitales : seule sa première lettre change', async () => {
    servir(poseSurAbsence())
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-charge').textContent).toMatch(/relecture T4 formation/i)
    expect(document.body.textContent).not.toMatch(/t4 formation/)
    await userEvent.click(screen.getByRole('button', { name: 'Régler le conflit de mercredi' }))
    expect(await screen.findByText(/^Équipe Hamza : relecture T4 formation le mercredi 23 décembre\./)).toBeInTheDocument()
  })

  // Villa Bennani posée sur deux jours, mercredi 23 (303) et jeudi 24 (304).
  const deuxJours = () => {
    const d = poseSurAbsence()
    d.indisponibilites = []
    d.charge[0].jours_indisponibles = []
    const c = { ...d.equipes[0].jours[2].cartes[0], jour_rang: 1, jour_total: 2 }
    d.equipes[0].jours[2].cartes = [c]
    d.equipes[0].jours[3].cartes = [{ ...c, intervention_id: 304, jour_rang: 2 }]
    servir(d)
    const pose = { type_intervention: 'pose', type_intervention_display: 'Pose', statut: 'a_preparer', technicien: 41, technicien_nom: 'Youssef', equipe_ref: 7 }
    api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 304, date_prevue: '2026-12-24' }, { ...pose, id: 303, date_prevue: '2026-12-23' }] })
    api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 303 } } } })
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    return c.installation_id
  }

  it('tour 4 (M5) · une pose de plusieurs jours se redate en entier, par le bouton ou en la glissant', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    const chantier = deuxJours()
    renderPage('responsable', droits)
    const bouton = await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' })
    const rang = bouton.closest('.pl-rang')
    expect(rang).toHaveAttribute('draggable', 'true')
    await userEvent.click(bouton)
    const champ = await screen.findByLabelText('Premier jour de la pose')
    expect(champ).toHaveValue('2026-12-23')
    // Samedi puis lundi : le dimanche n'est pas travaillé.
    fireEvent.change(champ, { target: { value: '2026-12-26' } })
    expect(screen.getByText('Pose de 2 jours, déplacée en entier : samedi 26 décembre, lundi 28 décembre.')).toBeInTheDocument()
    expect(api.planifierPose).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(dit).toHaveBeenCalledWith('Pose planifiée du samedi 26 décembre au lundi 28 décembre.'))
    expect(api.planifierPose).toHaveBeenCalledWith(chantier, { date_pose_prevue: '2026-12-26', date_pose_fin_prevue: '2026-12-28' })
    expect(api.updateIntervention.mock.calls).toEqual([[304, { date_prevue: '2026-12-28' }, { suppressErrorToast: true }]])
  })

  it('tour 4 (M5) · un jour refusé en route : ce qui a bougé et ce qui n’a pas suivi sont dits', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    deuxJours()
    api.updateIntervention.mockRejectedValueOnce({ response: { status: 409, data: { date_prevue: ['Pose refusée le 28/12/2026.'] } } })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-26' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La pose est déplacée en partie : elle commence le samedi 26 décembre, mais le jour du lundi 28 décembre n’a pas suivi : Pose refusée le 28/12/2026.')
    expect(dit).not.toHaveBeenCalled()
  })

  it('tour 4 (M5) · jours de la pose illisibles : rien n’est écrit, jamais une moitié', async () => {
    deuxJours()
    api.getInterventions.mockRejectedValue(new Error('coupée'))
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('rien n’a été déplacé')
    expect(api.planifierPose).not.toHaveBeenCalled()
  })

  it('tour 4 (M6) · un remède posé après le raccordement déjà fixé le dit, au panneau et dans la fenêtre', async () => {
    const d = lot3()
    const c = d.equipes[0].jours[0].cartes.find((x) => x.intervention_id === 302)
    d.equipes[0].jours[1].cartes.push({ ...c, intervention_id: 390, type: 'raccordement', type_libelle: 'Raccordement', conflit: false })
    servir(d)
    api.getInterventions.mockResolvedValue({ data: [{ id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', statut: 'a_preparer', date_prevue: '2026-12-22' }] })
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('Déplace aussi son raccordement du mardi 22 décembre, prévu avant cette pose.')
    await ouvrirRemede()
    expect(await screen.findByText(/^Raccordement prévu le mardi 22 décembre, avant la fin de cette pose/)).toHaveClass('pl-avis')
    fireEvent.change(screen.getByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    expect(screen.queryByText(/^Raccordement prévu/)).toBeNull()
  })

  it('tour 4 (F1, F4, F5, F2) · renvoi à côté de la pastille, bouton et légende sur une ligne, titre dégagé', async () => {
    const d = lot3()
    deuxSemaines(d)
    renderPage('responsable', droits)
    const renvoi = await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' })
    appliquerFeuille()
    expect(renvoi.parentElement).toBe(renvoi.closest('.pl-bande').querySelector('.pl-equipe__initiale').parentElement)
    expect(style(renvoi).marginTop).toBe('-5px')
    expect(style(screen.getByRole('button', { name: 'Changer la date : Riad Fassi' })).whiteSpace).toBe('nowrap')
    for (const x of document.querySelectorAll('.pl-legende > span')) expect(style(x).whiteSpace).toBe('nowrap')
    expect(document.querySelector('.pl-legende__alerte')).toHaveAttribute('data-court', 'Conflit')
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: { wa_url: 'https://wa.me/212600000000?text=x' } })
    await ouvrirRemede()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(style(await screen.findByText('Prévenir Riad Fassi')).paddingTop).toBe('18px')
  })

  it('tour 4 (F7) · deux chantiers « ne bougent pas tout seuls »', async () => {
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '7')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-21' } })
    expect(await screen.findByText(/Ces chantiers ne bougent pas tout seuls : changez leur date\./)).toBeInTheDocument()
  })

  // ── P43-03 · rejeu des droits ──
  // Droits réels du rôle système (ADMIN_VENTES_PERMISSIONS) : aucun code des chantiers, `crm_creer`
  // suffit pourtant au serveur pour servir `peut_saisir_indisponibilite: true`.
  const VENTES = ['crm_voir', 'crm_creer', 'crm_modifier', 'ventes_voir', 'ventes_creer', 'stock_voir', 'stock_modifier', 'users_voir', 'reporting_export']
  const ECRITURES = /^(Équipe indisponible|Indisponibilité|Changer la date|Planifier|Replanifier|Régler le conflit|Valider|Retirer|Générer)/

  it('P43-03 · Admin Ventes : la semaine se lit, aucun geste d’écriture n’est offert', async () => {
    const { data } = reponseContrat('installations', 'chantiers_planning_semaine')
    expect(data.peut_saisir_indisponibilite).toBe(true)
    // Témoin : le Responsable, lui, a ces gestes sur la même semaine.
    const temoin = renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.getAllByRole('button', { name: ECRITURES }).length).toBeGreaterThan(2)
    expect(document.querySelector('[draggable="true"]')).not.toBeNull()
    temoin.unmount()
    renderAvecAuth(<PlanificationPage />, { role: 'responsable', role_nom: 'Admin Ventes', permissions: VENTES })
    await screen.findByText('Semaine du 21 décembre')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
    expect(document.querySelector('[draggable="true"]')).toBeNull()
    await userEvent.click(screen.getByText('Outils chantier'))
    await screen.findByTestId('outils-chantier')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
  })

  it('P43-03 · Commercial et Technicien : aucun geste d’écriture, outils compris', async () => {
    const commercial = renderAvecAuth(<PlanificationPage />, { role: 'normal', role_nom: 'Commercial', permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'ventes_creer'] })
    await userEvent.click(screen.getByText('Outils chantier'))
    await screen.findByTestId('outils-chantier')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
    commercial.unmount()
    renderAvecAuth(<OutilsChantierTab />, { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer'] }, { routeur: false })
    await screen.findByTestId('outils-chantier')
    expect(screen.queryAllByRole('button', { name: ECRITURES })).toEqual([])
  })

  it('P43-03 · sans le droit d’affecter, la fenêtre change la date sans proposer de technicien', async () => {
    renderPage('responsable', droits.filter((x) => x !== 'technicien_assign'))
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    const choix = within(await screen.findByLabelText('Technicien')).getAllByRole('option').map((o) => o.textContent)
    expect(choix).toEqual(['Garder le technicien actuel'])
  })

  // Le corps exact d'un 403 : la phrase, le code machine, et l'enveloppe commune `error`.
  const REFUS_403 = { response: { status: 403, data: { detail: 'Seul le bureau modifie la fiche du chantier.', code: 'droit_manquant', error: { code: 'permission_denied', message: 'Seul le bureau modifie la fiche du chantier.', fields: null, request_id: 'r1' } } } }
  const sansPhrase = { response: { status: 403, data: { error: { code: 'permission_denied', message: 'Vous n’avez pas ce droit.', fields: null, request_id: 'r1' } } } }

  it.each([['detail', REFUS_403, 'Seul le bureau modifie la fiche du chantier.'], ['enveloppe seule', sansPhrase, 'Vous n’avez pas ce droit.']])('P43-03 · un 403 (%s) se dit par la phrase du serveur, jamais « [object Object] »', async (_nom, refus, phrase) => {
    api.saisirIndisponibiliteEquipe.mockRejectedValueOnce(refus)
    const absence = renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: /^Équipe indisponible/ }))
    await userEvent.selectOptions(screen.getByLabelText('Équipe'), '7')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-23' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    expect((await screen.findByRole('alert')).textContent).toBe(phrase)
    absence.unmount()
    api.planifierPose.mockRejectedValueOnce(refus)
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    fireEvent.change(await screen.findByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(phrase)
    expect(document.body.textContent).not.toMatch(/\[object|droit_manquant|permission_denied/)
  })

  it('tour 5 · « Remettre » rend à chaque journée sa date d’avant, même si elles se sont croisées', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T10:00:00') })
    try {
      crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 41, username: 'y', first_name: 'Youssef' }] })
      deuxJours()
      renderPage('responsable', droits)
      await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
      fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      const remettre = await screen.findByRole('button', { name: 'Remettre au mer. 23' })
      // La base les rend croisées : la journée 304 est passée devant la 303.
      const pose = { type_intervention: 'pose', statut: 'a_preparer', technicien: 41, equipe_ref: 7 }
      api.getInterventions.mockResolvedValue({ data: [{ ...pose, id: 303, date_prevue: '2026-12-29' }, { ...pose, id: 304, date_prevue: '2026-12-28' }] })
      api.planifierPose.mockResolvedValue({ data: { planning: { intervention_pose: { id: 304 } } } })
      api.updateIntervention.mockClear()
      await userEvent.click(remettre)
      expect(await screen.findByText('Pose de 2 jours, déplacée en entier : mercredi 23 décembre, jeudi 24 décembre.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      await waitFor(() => expect(api.updateIntervention.mock.calls.map(([id, x]) => [id, x.date_prevue])).toEqual([[303, '2026-12-23'], [304, '2026-12-24']]))
    } finally { vi.useRealTimers() }
  })

  it('tour 5 (F3) · redéposer une pose au même jour n’écrit rien et ne s’annonce pas', async () => {
    deuxJours()
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await screen.findByLabelText('Premier jour de la pose')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Date de pose : cette pose est déjà du mercredi 23 décembre au jeudi 24 décembre, rien n’a été changé.')
    expect(api.planifierPose).not.toHaveBeenCalled()
    expect(document.querySelector('.pl-placee')).toBeNull()
  })

  it('tour 5 (M1) · après un enregistrement, « Proposé ici » reste sur la semaine affichée, recalculé', async () => {
    api.saisirIndisponibiliteEquipe.mockResolvedValue({ data: {} })
    const d = lot3()
    const suivante = deuxSemaines(d)
    suivante.peut_saisir_indisponibilite = true
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Riad Fassi proposé ici le mar. 29 décembre' }))
    await screen.findByText('Proposé ici : Riad Fassi')
    // Le serveur recalcule : la proposition passe au mercredi 30.
    d.conflits[0].remede.date = '2026-12-30'
    await userEvent.click(screen.getByRole('button', { name: /^Équipe indisponible/ }))
    fireEvent.change(screen.getByLabelText('Équipe'), { target: { value: String(d.equipes[1].equipe_id) } })
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-29' } })
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’indisponibilité' }))
    await waitFor(() => expect(document.querySelector('.pl-propose')).toHaveAttribute('data-du', '2026-12-30'))
    expect(screen.getByText('Semaine du 28 décembre')).toBeInTheDocument()
  })

  it('tour 5 (F1) · « Charge de la semaine » ne descend plus : la colonne fait la fenêtre, « À placer » défile', async () => {
    const d = lot3()
    d.conflits = [21, 22, 23, 24, 25].map((n) => ({ ...d.conflits[0], date: `2026-12-${n}`, conflit_id: `c${n}`, remede: n === 21 ? d.conflits[0].remede : null }))
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const [cote, placer, charge] = ['.pl-cote', '.pl-placer', '.pl-charge'].map((x) => document.querySelector(x))
    expect(style(cote).height).toBe('calc(100vh - 104px)')
    expect(style(placer).overflowY).toBe('auto')
    expect([style(placer).flexGrow, style(placer).flexShrink, style(charge).flexGrow, style(charge).flexShrink]).toEqual(['1', '1', '0', '0'])
    // Cinq conflits : trois dits, les autres comptés, le panneau ne pousse pas la charge.
    const panneau = document.querySelector('.pl-conflit')
    expect(within(panneau).getAllByText(/^Aussi : /)).toHaveLength(2)
    expect(panneau).toHaveTextContent('Et 2 autres, encadrés en rouge dans la grille.')
  })

  it('tour 5 (F2) · un chantier en retard porte un bord rouge, dans la semaine et dans le mois', async () => {
    kasbah(['terminee', 'validee', 'a_preparer'])
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    appliquerFeuille()
    const rouge = 'var(--ch-refus)'
    expect(style(carteDe('Hôtel Al Kasbah')).borderLeftColor).toBe(rouge)
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    const carte = within(await screen.findByTestId('planning-mois')).getAllByRole('link', { name: /^Hôtel Al Kasbah/ })[0]
    expect(style(carte).borderLeftColor).toBe(rouge)
    expect(carte).toHaveAttribute('title', expect.stringContaining('en retard de 2 jours'))
  })

  it('tour 5 · la même personne n’est pas renvoyée : le responsable du chantier ne change pas', async () => {
    api.getEquipesTerrain.mockResolvedValue({ data: [{ id: 7, nom: 'Équipe Hamza', chef: 41, membres: [41] }] })
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 41, username: 'y', first_name: 'Youssef' }] })
    deuxJours()
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Villa Bennani' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien').querySelector('option[value="41"]')).not.toBeNull())
    await userEvent.selectOptions(screen.getByLabelText('Technicien'), '41')
    fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-29' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.updateIntervention).toHaveBeenCalled())
    expect(api.planifierPose.mock.calls[0][1]).not.toHaveProperty('technicien')
    expect(api.updateIntervention.mock.calls[0][1]).not.toHaveProperty('technicien')
  })

  it('tour 5 (F1, mois) · une semaine du mois est haute comme son jour le plus chargé : aucun texte coupé', async () => {
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    appliquerFeuille()
    expect(style(mois).gridAutoRows).toBe('minmax(max-content, 1fr)')
    expect(style(mois.querySelector('.pl-mois__jour')).minHeight).toBe('88px')
  })

  // Hôtel Al Kasbah : durée prévue 4 jours, TROIS journées de pose, fin prévue dépassée de 2 jours.
  const kasbah = (statuts) => {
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

  it('tour 5 (J1) · chantier en retard, pose commencée : le jour restant se reporte, par le bouton ou en le glissant', async () => {
    const dit = vi.spyOn(toast, 'success').mockImplementation(() => {})
    kasbah(['terminee', 'validee', 'a_preparer'])
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Hôtel Al Kasbah' }))
    const champ = await screen.findByLabelText('Reprise de la pose')
    expect(champ).toHaveValue('2026-12-26')
    fireEvent.change(champ, { target: { value: '2026-12-29' } })
    expect(screen.getByText('Déjà commencé, ne bouge pas : dimanche 20 décembre, lundi 21 décembre. Le jour restant se déplace : mardi 29 décembre.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(dit).toHaveBeenCalledWith('Pose planifiée le mardi 29 décembre.'))
    expect(api.planifierPose).toHaveBeenCalledWith(72, { date_pose_prevue: '2026-12-29' })
    expect(api.updateIntervention).not.toHaveBeenCalled()
    // Glissée sur un autre jour : même fenêtre, le jour déposé est proposé.
    api.planifierPose.mockClear()
    const rang = carteDe('Hôtel Al Kasbah').closest('.pl-rang')
    const boite = { data: {}, setData(k, v) { this.data[k] = v }, getData(k) { return this.data[k] } }
    fireEvent.dragStart(rang, { dataTransfer: boite })
    fireEvent.drop(rang.closest('.pl-bande').querySelector('.pl-case[data-jour="2026-12-25"]'), { dataTransfer: boite })
    expect(await screen.findByLabelText('Reprise de la pose')).toHaveValue('2026-12-25')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenCalledWith(72, { date_pose_prevue: '2026-12-25' }))
  })

  it('tour 5 (J1) · ce qui bloque pour de bon est dit, jamais « réessayez »', async () => {
    kasbah(['terminee', 'validee', 'sur_site'])
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Hôtel Al Kasbah' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Tous les jours de cette pose sont déjà commencés ou faits (dimanche 20 décembre, lundi 21 décembre, samedi 26 décembre) : il ne reste aucun jour à déplacer.')
    expect(alerte).not.toHaveTextContent(/réessayez/)
    expect(screen.getByRole('button', { name: 'Replanifier la pose' })).toBeDisabled()
  })

  it('tour 5 (J1) · journées passées jamais marquées commencées : elles bougent aussi, et l’écran le dit', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T10:00:00') })
    try {
      kasbah(['a_preparer', 'prete', 'a_preparer'])
      renderPage('responsable', droits)
      await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Hôtel Al Kasbah' }))
      fireEvent.change(await screen.findByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
      fireEvent.change(screen.getByLabelText('Premier jour de la pose'), { target: { value: '2026-12-21' } })
      expect(screen.getByText('Le lundi 21 décembre est passé : choisissez aujourd’hui ou un jour à venir.')).toBeInTheDocument()
      fireEvent.change(screen.getByLabelText('Premier jour de la pose'), { target: { value: '2026-12-28' } })
      expect(screen.getByText(/^Dimanche 20 décembre, lundi 21 décembre : jours passés, jamais marqués commencés, donc déplacés aussi\./)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
      await waitFor(() => expect(api.updateIntervention).toHaveBeenCalled())
      expect(api.planifierPose.mock.calls[0][1].date_pose_prevue).toBe('2026-12-28')
    } finally { vi.useRealTimers() }
  })

  it('tour 3 (E6) · une absence de trois jours se dit une fois dans la charge, du premier au dernier jour', async () => {
    const d = lot3()
    const jours = ['2026-12-22', '2026-12-23', '2026-12-24']
    d.indisponibilites = [{ ...d.indisponibilites[0], libelle: 'véhicule au garage', du: jours[0], au: jours[2], jours }]
    d.charge[1].jours_indisponibles = jours
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    const charge = screen.getByRole('img', { name: /^Équipe Youssef : / })
    expect(charge.querySelector('.pl-charge__ligne')).toHaveTextContent(/^Équipe Youssef0jour$/)
    expect(charge.querySelector('.pl-charge__absence')).toHaveTextContent(/^Véhicule au garage mar\. 22 au jeu\. 24$/)
  })

  it('tour 3 (E8) · la vue Mois montre les absences hachurées, nommées, et la proposition', async () => {
    const d = lot3()
    const suivante = deuxSemaines(d)
    const vide = { ...suivante, indisponibilites: [], conflits: [] }
    api.getPlanningSemaine.mockImplementation((l) => Promise.resolve({ data: l === null || l === '2026-12-21' ? d : { ...vide, debut: l, equipes: [] } }))
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    await userEvent.click(within(screen.getByRole('group', { name: 'Affichage' })).getByRole('button', { name: 'Mois' }))
    const mois = await screen.findByTestId('planning-mois')
    const jour = (x) => mois.querySelector(`[data-jour="${x}"]`)
    expect(mois.querySelectorAll('.pl-mois__absence')).toHaveLength(d.indisponibilites.flatMap((x) => x.jours).length)
    expect(jour('2026-12-25').querySelector('.pl-mois__absence')).toHaveTextContent(/^Congé · Équipe Youssef$/)
    expect(jour('2026-12-22').querySelector('.pl-mois__absence')).toHaveTextContent(/^Véhicule au garage · Omar Idrissi$/)
    expect(jour('2026-12-29')).toHaveTextContent('Proposé ici : Riad Fassi')
    appliquerFeuille()
    expect(style(jour('2026-12-25').querySelector('.pl-mois__absence')).background).toMatch(/repeating-linear-gradient/)
  })

  it('tour 3 · « À placer » : les panneaux non servis se lisent sur la fiche du chantier', async () => {
    api.getInstallation.mockImplementation((id) => (id === '102' ? Promise.resolve({ data: { entete: { resume_materiel: '10 panneaux · 5,8 kWc · 1 onduleur 5 kW' } } }) : Promise.reject(new Error('non lue'))))
    renderPage('responsable', droits)
    expect(await screen.findByText(/^10 panneaux · 5,8/, { selector: '.pl-placer__detail' })).toBeInTheDocument()
    expect(screen.getByText(/^16/, { selector: '.pl-placer__detail' })).not.toHaveTextContent('panneau')
  })

  it('tour 5 (M3) · météo par jour : risque, position à renseigner, pas encore disponible ; la bande ne disparaît jamais', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })
    try {
      const d = lot3()
      const bennani = d.equipes[0].jours[2].cartes[0]
      const situee = { ...bennani, installation_id: 900, intervention_id: 900, client: 'Riad Situé', latitude: '34.0', longitude: '-5.0' }
      d.equipes[1].jours[4].cartes = [situee]
      servir(d)
      const { unmount } = renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      const etats = () => [...document.querySelectorAll('.pl-meteo__jour')].map((x) => [x.dataset.du.slice(8), x.dataset.au.slice(8), x.dataset.etat])
      expect(etats()).toEqual([['21', '21', 'risque'], ['22', '22', 'vide'], ['23', '23', 'sans'], ['24', '24', 'vide'], ['25', '25', 'calme'], ['26', '26', 'vide']])
      // Sans position : jamais la météo d'une autre ville.
      const jour = (n) => document.querySelector(`.pl-meteo__jour[data-du="2026-12-${n}"]`)
      expect(jour(23)).toHaveTextContent(`Météo inconnue pour 1 chantier : position à renseigner (${bennani.client})`)
      // Aucun écran ne saisit la position : aucun lien vers une fiche sans ce champ (PLA6-M1).
      expect(jour(23).querySelector('a')).toBeNull()
      expect(screen.getByText('Aucun risque annoncé')).toBeInTheDocument()
      unmount()
      // Aucune prévision lue, puis au-delà des huit jours lus : la bande reste et le dit.
      d.meteo = null
      d.equipes[1].jours[5].cartes = [{ ...situee, intervention_id: 901 }]
      servir(d)
      const deux = renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(etats().slice(-1)).toEqual([['25', '26', 'attente']])
      expect(screen.getAllByText('Prévision pas encore disponible')).toHaveLength(2)
      deux.unmount()
      vi.setSystemTime(new Date('2026-12-10T10:00:00'))
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(etats().map((x) => x[2])).toEqual(['attente', 'vide', 'attente', 'vide', 'attente'])
    } finally { vi.useRealTimers() }
  })

  it('tour 6 (M1) · « Aucun risque annoncé » seulement si TOUS les chantiers du jour ont une position', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T10:00:00') })
    try {
      const d = lot3()
      const c = d.equipes[0].jours[2].cartes[0]
      const situee = { ...c, installation_id: 900, intervention_id: 900, client: 'Riad Situé', latitude: '34.0', longitude: '-5.0' }
      d.equipes[1].jours[4].cartes = [situee, { ...c, installation_id: 901, intervention_id: 901, client: 'Villa Sans Point', latitude: null, longitude: null }]
      servir(d)
      renderPage('responsable', droits)
      await screen.findByText('Semaine du 21 décembre')
      expect(screen.queryByText('Aucun risque annoncé')).toBeNull()
      expect(document.querySelector('.pl-meteo__jour[data-du="2026-12-25"]')).toHaveTextContent('Météo inconnue pour 1 chantier : position à renseigner (Villa Sans Point)')
    } finally { vi.useRealTimers() }
  })

  // Tour 6 (M2) — le dossier réseau manque : la carte se glisse quand même.
  const sansDossier = (fiche) => {
    const d = lot3()
    const p = { ...d.a_placer.find((x) => x.prete), prete: false, prete_libelle: null, manques: ['dossier_82_21'] }
    d.a_placer = [{ ...d.a_placer.find((x) => !x.prete), manques: ['acompte', 'dossier_82_21'] }, p]
    servir(d)
    api.getInstallation.mockImplementation((id) => (String(id) === String(p.installation_id) ? fiche : Promise.reject(new Error('non lue'))))
    return p
  }
  const point = (valeur) => ({ pret_a_poser: { points: [{ cle: 'dossier_82_21', ok: false, valeur }] } })

  it.each([
    ['« Non concerné » n’est jamais un manque', { regime_8221: 'non_concerne', ...point('à renseigner') }, null],
    ['à renseigner', { regime_8221: 'declaration', ...point('à renseigner') }, 'Dossier réseau à renseigner'],
    ['à déposer', { regime_8221: 'non_concerne', ...point('Dossier requis non approuvé (À déposer).') }, 'Dossier réseau : à déposer'],
  ])('tour 6 (M2) · dossier réseau %s : la carte « À placer » reste glissable', async (_nom, chantier, dit) => {
    const p = sansDossier(Promise.resolve({ data: chantier }))
    renderPage('responsable', droits)
    const carte = (await screen.findByText((t) => t.startsWith(p.client), { selector: '.pl-placer__titre' })).closest('.pl-placer__item')
    expect(carte).toHaveAttribute('draggable', 'true')
    expect(carte).toHaveTextContent('Prête : matériel et acompte en règle')
    // Posable d'abord : la carte qui se glisse est la première vue.
    expect(document.querySelector('.pl-placer__item')).toBe(carte)
    expect(document.querySelectorAll('.pl-placer__item')[1]).toHaveTextContent("Attend l'acompte")
    await waitFor(() => expect(api.getInstallation).toHaveBeenCalledTimes(2))
    if (dit) expect(await within(carte).findByRole('link', { name: `${dit} : ouvrir la fiche de ${p.client}` })).toHaveAttribute('href', `/chantiers?id=${p.installation_id}`)
    else expect(carte).not.toHaveTextContent('Dossier réseau')
    fireEvent.drop(document.querySelector('.pl-case[data-jour="2026-12-26"]'), { dataTransfer: { getData: () => String(p.installation_id) } })
    expect(await screen.findByText(`Planifier la pose · ${p.client}`)).toBeInTheDocument()
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-26')
  })

  // Tour 6 (M3) — Riad Fassi : pose du lundi 21, raccordement du mardi 22, proposé le jeudi 24.
  const avecRaccordement = () => {
    servir(lot3())
    api.getInterventions.mockResolvedValue({ data: [
      { id: 302, type_intervention: 'pose', statut: 'a_preparer', date_prevue: '2026-12-21' },
      { id: 390, type_intervention: 'raccordement', type_intervention_display: 'Raccordement', statut: 'a_preparer', date_prevue: '2026-12-22' }] })
  }

  it('tour 6 (M3) · la proposition dit d’emblée ce qu’elle déplace, et la validation le déplace', async () => {
    avecRaccordement()
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    renderPage('responsable', droits)
    // Le raccordement n'est sur aucune carte servie : la proposition le lit comme la fenêtre.
    await waitFor(() => expect(document.querySelector('.pl-conflit')).toHaveTextContent('Déplace aussi son raccordement du mardi 22 décembre'))
    await ouvrirRemede()
    expect(await screen.findByLabelText('Déplacer aussi son raccordement au vendredi 25 décembre')).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.updateIntervention).toHaveBeenCalledWith(390, { date_prevue: '2026-12-25' }, { suppressErrorToast: true }))
  })

  it('tour 6 (M3) · case décochée : le raccordement ne bouge pas ; refusé, c’est dit', async () => {
    avecRaccordement()
    api.getLienWhatsappChantier.mockResolvedValue({ data: {} })
    const un = renderPage('responsable', droits)
    await ouvrirRemede()
    await userEvent.click(await screen.findByLabelText(/^Déplacer aussi son raccordement/))
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.updateIntervention.mock.calls.filter(([id]) => id === 390)).toEqual([])
    un.unmount()
    api.updateIntervention.mockImplementation((id) => (id === 390 ? Promise.reject(sansPhrase) : Promise.resolve({ data: {} })))
    renderPage('responsable', droits)
    await ouvrirRemede()
    await screen.findByLabelText(/^Déplacer aussi son raccordement/)
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La pose est déplacée, mais pas son raccordement (mardi 22 décembre) : Vous n’avez pas ce droit.')
  })

  it('tour 6 (M3) · un créneau où l’équipe est déjà prise n’est pas proposé : le panneau dit pourquoi', async () => {
    const d = lot3()
    const { remede } = d.conflits[0]
    const c = d.equipes[0].jours[2].cartes[0]
    const eq = { ...d.equipes[1], equipe_id: remede.equipe_id, technicien_id: null, nom: 'Équipe Karim', jours: d.equipes[1].jours.map((j) => ({ ...j, cartes: j.date === remede.date ? [{ ...c, installation_id: 950, intervention_id: 950, client: 'École Test' }] : [] })) }
    d.equipes = [...d.equipes.filter((e) => e.equipe_id !== remede.equipe_id), eq]
    servir(d)
    renderPage('responsable', droits)
    await screen.findByText('Semaine du 21 décembre')
    expect(document.querySelector('.pl-propose')).toBeNull()
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('Aucun créneau sûr à proposer pour Riad Fassi : Équipe Karim est déjà sur École Test le jeudi 24 décembre')
  })

  it('tour 6 (F1, F2) · l’enregistrement se dit aussitôt, ne se ferme pas à moitié, et relit la grille avant le message', async () => {
    servir(sansConflit())
    let ecrire
    let lien
    api.planifierPose.mockReturnValue(new Promise((r) => { ecrire = r }))
    api.getLienWhatsappChantier.mockReturnValue(new Promise((r) => { lien = r }))
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date : Riad Fassi' }))
    fireEvent.change(await screen.findByLabelText('Date de pose'), { target: { value: '2026-12-22' } })
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByText('Enregistrement en cours…')).toHaveAttribute('role', 'status')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    const lectures = api.getPlanningSemaine.mock.calls.length
    ecrire({ data: {} })
    expect(await screen.findByText('Pose enregistrée. Le message au client se prépare…')).toBeInTheDocument()
    await waitFor(() => expect(api.getPlanningSemaine.mock.calls.length).toBeGreaterThan(lectures))
    // Fermée avant le message : le bandeau « Remettre » est là, la fenêtre ne revient pas.
    await userEvent.click(screen.getByText('Fermer', { selector: '.pl-bouton' }))
    expect(document.querySelector('.pl-placee')).toHaveTextContent('Riad Fassi : pose déplacée du')
    lien({ data: { wa_url: 'https://wa.me/?text=x' } })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('tour 6 (F3) · un technicien sans équipe lit une phrase, pas une case « Non visible » par jour', async () => {
    const d = lot3()
    d.equipes = d.equipes.map((e) => ({ ...e, lecture_partielle: true, jours: e.jours.map((j) => ({ ...j, cartes: [] })) }))
    d.conflits = []
    servir(d)
    renderPage('technicien', ['installation_voir'])
    expect(await screen.findByText(/^Votre compte n’est rattaché à aucune équipe/)).toBeInTheDocument()
    expect(screen.queryByText(/Non visible/)).toBeNull()
    expect(document.querySelectorAll('.pl-bande')).toHaveLength(0)
  })

  it('tour 6 (P45-07) · un compte en lecture seule lit qui fixe les dates et qui règle le conflit', async () => {
    servir(lot3())
    renderPage('responsable', ['installation_voir'])
    expect(await screen.findByText('Lecture seule avec votre compte : un responsable des chantiers fixe les dates.')).toBeInTheDocument()
    expect(document.querySelector('.pl-conflit')).toHaveTextContent('un responsable des chantiers règle ce conflit')
    expect(screen.queryByText('Glissez une carte sur un jour libre de la grille.')).toBeNull()
  })

  it('tour 6 (F2) · « Passer outre » ouvert d’ici garde sa marge haute', () => {
    renderPage('responsable', droits)
    const commune = document.createElement('div')
    commune.setAttribute('role', 'alertdialog'); commune.className = 'safe-top'
    document.body.append(commune)
    // jsdom ne calcule pas `env()` : on vérifie que la règle d'ici vise bien la fenêtre commune.
    expect([...appliquerFeuille().cssRules].some((r) => r.selectorText?.startsWith('body:has(.pl-page)') && commune.matches(r.selectorText))).toBe(true)
    commune.remove()
  })

  it('ACHT1404 · une carte non prête dit quand elle se place, depuis `manques`', async () => {
    renderPage('responsable', droits)
    expect(await screen.findByText('Se place dès que le matériel est en règle.')).toBeInTheDocument()
  })

  it('régler le conflit passe par planifier-pose et dit le refus en clair', async () => {
    api.planifierPose.mockRejectedValue({ response: { status: 409, data: { detail: "L'acompte n'est pas encaissé.", field: 'date_prevue', code: 'acompte_non_encaisse' } } })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    expect(screen.getByLabelText('Date de pose')).toHaveValue('2026-12-24')
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    await waitFor(() => expect(api.planifierPose).toHaveBeenCalledWith(103, { date_pose_prevue: '2026-12-24', technicien: PROPOSE }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Date de pose : L'acompte n'est pas encaissé.")
    expect(screen.queryByText('karim.b')).toBeNull()
    // Le serveur n'exige l'acompte qu'à la PREMIÈRE date : replanifier ne le promet pas.
    expect(screen.getByRole('dialog')).not.toHaveTextContent('acompte encaissé est exigé')
  })

  it('lot 2 · régler un conflit REplanifie ; deux comptes au même prénom se distinguent', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [
      { id: 8, username: 'youssef.a', first_name: 'Youssef', poste: 'Chef d’équipe' },
      { id: 9, username: 'youssef.t', first_name: 'Youssef', poste: 'Technicien' },
      { id: PROPOSE, username: 'karim.b', first_name: 'Karim', poste: 'Technicien' },
    ] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    expect(await screen.findByRole('heading', { name: /^Replanifier la pose · / })).toBeInTheDocument()
    await screen.findByRole('option', { name: 'Karim · Technicien' })
    const options = [...screen.getByLabelText('Technicien').querySelectorAll('option')].map((o) => o.textContent)
    expect(options).toEqual(['Garder le technicien actuel', 'Youssef · Chef d’équipe', 'Youssef · Technicien', 'Karim · Technicien'])
  })

  it('rejeu 3 G · deux Youssef : prénom + nom, puis courriel ; jamais l’identifiant de connexion', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [
      { id: 8, username: 'demo_tech', first_name: 'Youssef', last_name: 'Alaoui', poste: 'Technicien' },
      { id: 9, username: 'demo_tech2', first_name: 'Youssef', last_name: 'Technicien', poste: 'Technicien' },
      { id: 10, username: 'demo_k', first_name: 'Karim', email: 'k@exemple.ma' },
      { id: 11, username: 'demo_k2', first_name: 'Karim', email: 'k2@exemple.ma' },
    ] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await screen.findByRole('option', { name: 'Youssef Alaoui · Technicien' })
    const options = [...screen.getByLabelText('Technicien').querySelectorAll('option')].map((o) => o.textContent)
    // Deux Karim, un seul nom court servi : l'écran demande le choix au lieu de garder l'ancien.
    expect(options).toEqual(['Choisir le technicien', 'Garder le technicien actuel', 'Youssef Alaoui · Technicien', 'Youssef Technicien · Technicien', 'Karim · k@exemple.ma', 'Karim · k2@exemple.ma'])
    expect(options.join(' ')).not.toMatch(/demo_/)
  })

  it('le technicien proposé est dit « à confirmer » et le client n’est pas prévenu seul', async () => {
    crm.getAssignableUsers.mockResolvedValue({ data: [{ id: 7, username: 'hamza.i', first_name: 'Hamza' }] })
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    expect(await screen.findByText('Technicien proposé : Karim Bennis — technicien à confirmer : choisissez-le dans la liste.')).toBeInTheDocument()
    expect(screen.getByLabelText('Technicien')).toHaveValue('')
    expect(screen.getByText(/Le client n’est pas prévenu automatiquement/)).toBeInTheDocument()
  })

  it('après la planification, le message WhatsApp est prêt ; rien ne part seul', async () => {
    api.planifierPose.mockResolvedValue({ data: {} })
    api.getLienWhatsappChantier.mockResolvedValue({ data: { wa_url: 'https://wa.me/212661223344?text=Bonjour' } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    renderPage('responsable', droits)
    await userEvent.click(await screen.findByRole('button', { name: 'Régler le conflit de lundi' }))
    await waitFor(() => expect(screen.getByLabelText('Technicien')).toHaveValue(String(PROPOSE)))
    expect(screen.getByText('Technicien proposé : Karim Bennis, présélectionné — technicien à confirmer.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Replanifier la pose' }))
    expect(await screen.findByText(/la pose de votre installation solaire est planifiée le jeudi 24 décembre/)).toBeInTheDocument()
    expect(api.getLienWhatsappChantier).toHaveBeenCalledWith(103, expect.stringContaining('planifiée'))
    expect(ouvrir).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(ouvrir).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/212661223344\?text=/), '_blank', 'noopener')
    ouvrir.mockRestore()
  })
})
