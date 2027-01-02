import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import { mockMatchMedia } from '../../test/matchMedia'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* AERR118 — « Effacer l'objectif » demande une confirmation qui nomme
   l'indicateur, le membre et la période ; `deleteObjectif` ne part qu'après
   « Effacer ». Réponse = l'exemple COMMITTÉ du contrat cockpit_equipe. */

const { getCockpitEquipe, saveObjectif, deleteObjectif, suivi } = vi.hoisted(() => ({
  // L5S-168 — ce que lisent et écrivent le tableau du jour, « Confier » et la permanence.
  suivi: Object.fromEntries(['getControleSuivi', 'getAssignableUsers', 'getPermanences', 'savePermanences', 'apercuDelegation', 'deleguerDossiers', 'bulkLeads']
    .map((nom) => [nom, vi.fn()])),
  getCockpitEquipe: vi.fn(),
  saveObjectif: vi.fn(() => Promise.resolve({ data: {} })),
  deleteObjectif: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../api/crmApi', () => ({
  default: { getCockpitEquipe, saveObjectif, deleteObjectif, ...suivi },
}))
// L5S-172 — les routes des absences (contrat `absences.json`).
const absences = vi.hoisted(() => Object.fromEntries(['absences', 'apercuAbsence', 'declarerAbsence', 'retirerAbsence'].map((nom) => [nom, vi.fn()])))
vi.mock('../../features/crm/relances/suiviApi', async (original) => {
  const vrai = await original()
  return { ...vrai, default: { ...vrai.default, ...absences } }
})
// Le compte connecté, réglé par essai.
const compte = vi.hoisted(() => ({ auth: {} }))
vi.mock('react-redux', async (importOriginal) => ({ ...(await importOriginal()), useSelector: (lire) => lire(compte) }))

import CockpitEquipePage from './CockpitEquipePage'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

beforeEach(() => {
  compte.auth = { role: 'normal', permissions: ['crm_voir'] }
  // Le membre qui porte l'objectif effacé (id 31) reçoit un nom neutre, après lecture.
  const { data } = reponseContrat('crm', 'cockpit_equipe', 'exemple')
  const membres = data.membres.map((m) => (
    Object.values(m.objectifs).some((o) => o.objectif_id === 31) ? { ...m, nom: 'Commerciale Test' } : m
  ))
  getCockpitEquipe.mockResolvedValue({ data: { ...data, membres } })
  suivi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi', 'exemple_vide'))
  suivi.getAssignableUsers.mockResolvedValue({ data: [] })
  suivi.getPermanences.mockResolvedValue({ data: { equipe: 7, permanences: [] } })
  absences.absences.mockResolvedValue({ data: { absences: [] } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CockpitEquipePage — AERR118', () => {
  it('Effacer l’objectif : rien sans confirmation nommée', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    await screen.findByText('Octobre 2026')
    const ligne = within(screen.getByRole('region', { name: 'Objectifs' })).getAllByRole('row').find((r) => within(r).queryByText('Commerciale Test'))
    await user.click(within(ligne).getByText(/\/ 40/))
    await user.click(await screen.findByRole('button', { name: 'Effacer l’objectif' }))

    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Commerciale Test')
    expect(boite).toHaveTextContent('Octobre 2026')
    await user.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(deleteObjectif).not.toHaveBeenCalled()

    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    await user.click(screen.getByRole('button', { name: 'Effacer l’objectif' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Effacer' }))
    await waitFor(() => expect(deleteObjectif).toHaveBeenCalledWith(31))
    expect(deleteObjectif).toHaveBeenCalledTimes(1)
  })
})

/* Gel : ce qui se lit avec 0, 1 et 3 personnes (formes = contrat committé,
   seuls le nombre et le nom des membres changent). */
const CONTRAT = exempleContrat('crm', 'cockpit_equipe', 'exemple')
const PERSONNES = [
  { id: 101, nom: 'Commerciale A', est_responsable: true },
  { id: 102, nom: 'Commercial B', est_responsable: false },
  { id: 103, nom: 'Commerciale C', est_responsable: false },
]
// L'exemple du contrat sert la journée de chacun (`jour`) et les comptes à vider (`comptes_a_vider`) : ces deux
// clés ont leurs propres essais plus bas. Ici, la réponse d'un serveur qui ne les sert pas (l'écran lit alors le
// contrôle du suivi) ; un essai qui les veut les pose lui-même.
const { jour: _jour, ...MEMBRE_SANS_JOURNEE } = CONTRAT.membres[1]
const { comptes_a_vider: _comptes, ...CONTRAT_SANS_COMPTES } = CONTRAT
const equipeDe = (n) => ({
  ...CONTRAT_SANS_COMPTES,
  membres: PERSONNES.slice(0, n).map((p, i) => ({ ...MEMBRE_SANS_JOURNEE, ...p, fonction: i === 0 ? 'Fonction test' : '' })),
})
// Un serveur d'avant L5S-080 et L5S-168 : ni journée par personne, ni comptes à vider. L'écran compose alors.
const ancienneEquipeDe = (n) => {
  const { comptes_a_vider: _comptes, ...equipe } = equipeDe(n)
  return { ...equipe, membres: equipe.membres.map((m) => ({ ...m, jour: undefined })) }
}
const monterEquipe = async (donnees) => {
  getCockpitEquipe.mockResolvedValue({ data: donnees })
  render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Équipe' })
}

describe('CockpitEquipePage — 0, 1 et 3 personnes', () => {
  it('aucune équipe dirigée (exemple_vide) : une phrase, aucun tableau, aucun geste', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByText('Vous ne dirigez aucune équipe commerciale.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  // L5S-279 — « refusé » (403) et « aucune équipe dirigée » (`equipe: null`) sont deux écrans.
  it('L5S-279 refus du serveur (403) : la phrase dit qui ouvre la page, jamais « aucune équipe »', async () => {
    getCockpitEquipe.mockRejectedValue({ response: { status: 403, data: { detail: 'refus' } } })
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    const refus = await screen.findByRole('alert')
    expect(refus).toHaveTextContent('Vous n’avez pas accès au cockpit d’équipe.')
    expect(refus).toHaveTextContent(/responsable d’une équipe commerciale, le directeur\s+commercial et la Direction/)
    expect(screen.queryByText(/Vous ne dirigez aucune équipe/)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('L5S-279 un technicien (aucun droit sur le CRM, « equipe: null » servi) lit le refus, pas « aucune équipe »', async () => {
    compte.auth = { role: 'normal', permissions: ['chantier_voir'] }
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Vous n’avez pas accès au cockpit d’équipe.')
    expect(screen.queryByText(/Vous ne dirigez aucune équipe/)).not.toBeInTheDocument()
  })

  it('L5S-279 un responsable d’équipe sans droit sur le CRM ouvre quand même son équipe', async () => {
    compte.auth = { role: 'normal', permissions: ['chantier_voir'] }
    await monterEquipe(equipeDe(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('L5S-279 aucune équipe dirigée : ce n’est pas un refus (aucune alerte)', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByText('Vous ne dirigez aucune équipe commerciale.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/pas accès/)).not.toBeInTheDocument()
  })

  it.each([0, 1, 3])('%i personne(s) : trois tableaux, une ligne par personne dans l’ordre servi, puis « Équipe »', async (n) => {
    await monterEquipe(equipeDe(n))
    const tableaux = ['Objectifs', 'Discipline de suivi', 'Pipeline']
      .map((nom) => within(screen.getByRole('region', { name: nom })).getByRole('table'))
    const noms = PERSONNES.slice(0, n)
    for (const t of tableaux) {
      const lignes = within(t).getAllByRole('row').slice(1)
      expect(lignes).toHaveLength(n + 1)
      noms.forEach((p, i) => {
        expect(within(lignes[i]).getByRole('link', { name: p.nom }))
          .toHaveAttribute('href', `/crm/leads?owner=${p.id}`)
        expect(within(lignes[i]).queryByText('Responsable') !== null).toBe(p.est_responsable)
      })
      expect(lignes[n].cells[0]).toHaveTextContent('Équipe')
      expect(within(lignes[n]).queryByRole('link')).not.toBeInTheDocument()
      expect(within(lignes[n]).queryByRole('button')).not.toBeInTheDocument()
    }
    expect(screen.queryByText('Fonction test') !== null).toBe(n > 0)
  })

  it.each([0, 1, 3])('%i personne(s), aucun compte fermé ni liste ouverte : aucun geste « Confier »', async (n) => {
    await monterEquipe({ ...equipeDe(n), comptes_a_vider: [] })
    expect(screen.queryByRole('button', { name: /confier|déléguer/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('CockpitEquipePage — premier chargement raté', () => {
  it('le dit, et « Réessayer » affiche le cockpit', async () => {
    const user = userEvent.setup()
    getCockpitEquipe.mockRejectedValueOnce(new Error('panne de test'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Le cockpit d’équipe n’a pas pu être chargé.')
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Octobre 2026')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

/* L5S-286 — restes de la refonte sur le cockpit d'équipe : titre unique au téléphone, titres de pièce
   décollés du bord, tableaux qui disent qu'ils défilent en gardant la colonne des noms. */
describe('CockpitEquipePage — L5S-286', () => {
  const CONFIG = { nav: { items: [] }, routes: [] }
  afterEach(() => { delete window.matchMedia })

  it('L5S-286 au téléphone dans la coque : un seul titre visible (celui de l’ERP), le h1 de la page reste lu', async () => {
    mockMatchMedia(true)
    getCockpitEquipe.mockResolvedValue({ data: equipeDe(1) })
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage configCoque={CONFIG} /></ConfirmProvider></MemoryRouter>)
    const titre = await screen.findByRole('heading', { level: 1, name: 'Équipe' })
    expect(titre).toHaveClass('sr-only')
  })

  it('L5S-286 chaque pièce porte sa marge et son titre de carte ; le tableau dit qu’il reste des colonnes', async () => {
    await monterEquipe(equipeDe(3))
    const pieces = ['Objectifs', 'Discipline de suivi', 'Pipeline'].map((nom) => screen.getByRole('region', { name: nom }))
    for (const piece of pieces) {
      expect(piece).toHaveClass('cs-piece', 'cs-bloc--equipe')
      expect(within(piece).getByRole('heading', { level: 2 })).toHaveClass('cs-carte__titre')
      const zone = within(piece).getByRole('table').parentElement
      expect(zone).toHaveClass('cs-tableau')
      Object.defineProperty(zone, 'scrollWidth', { configurable: true, value: 900 })
      Object.defineProperty(zone, 'clientWidth', { configurable: true, value: 326 })
      // L'écoute du défilement se pose après l'affichage : on redonne le geste jusqu'à ce qu'elle réponde.
      await waitFor(() => { fireEvent.scroll(zone); expect(zone).toHaveAttribute('data-suite', 'oui') })
    }
  })
})

/* L5S-168 à 171 — la seule vue d'équipe. Charges utiles : les exemples committés des contrats ; seuls les
   identifiants et les noms sont remplacés. */
describe('CockpitEquipePage — le travail du jour et ce qui se confie', () => {
  const CONTROLE = exempleContrat('crm', 'controle_suivi')
  const FERME = { id: 109, nom: 'Compte fermé' }
  const par = (id, nom, plus) => ({ ...CONTROLE.par_commercial[0], id, nom, ...plus })
  const LIGNE = CONTROLE.exceptions.en_retard.lignes[0]
  const RETARDS = Array.from({ length: 10 }, (_, i) => ({ ...LIGNE, etape: 700 + i, lead: 900 + i, lead_nom: `Client ${i}` }))
  const controle = (plus = {}) => ({
    ...CONTROLE,
    commerciaux: [{ id: 101, nom: 'Commerciale A' }, { id: 102, nom: 'Commercial B' }],
    par_commercial: [
      par(102, 'Commercial B', { aujourdhui: 4, en_retard_actuel: 10, touches_faites: 8 }),
      par(101, 'Commerciale A', { aujourdhui: 5, en_retard_actuel: 0, touches_faites: 21 }),
    ],
    ...plus,
  })
  const servir = (donnees) => suivi.getControleSuivi.mockImplementation((params) => Promise.resolve({
    data: params.liste ? { ...donnees, liste: { cle: params.liste, page: 1, par_page: 50, total: 10, lignes: RETARDS } } : donnees,
  }))
  const monter = async (donnees = controle(), equipe = equipeDe(3)) => {
    servir(donnees)
    suivi.getAssignableUsers.mockResolvedValue({ data: PERSONNES })
    compte.auth = { role: 'responsable', permissions: [] }
    await monterEquipe(equipe)
    // « En retard » vient du contrôle : son nombre dit que les deux lectures sont arrivées.
    await waitFor(() => expect(within(screen.getByTestId('equipe-jour-102')).getByRole('button', { name: /^10 retards/ })).toBeInTheDocument())
  }
  const cellules = (testId) => [...screen.getByTestId(testId).cells].slice(1).map((c) => c.textContent)
  const panneauRetards = () => screen.getByRole('region', { name: 'Retards de Commercial B' })

  it.each([
    ['servie', CONTRAT.equipe_totaux.suivi.regle_retards],
    ['nulle', null],
  ])('R3 la règle du retard %s : écrite sous le tableau qu’elle explique, ou rien', async (_cas, regle) => {
    const equipe = equipeDe(3)
    await monter(controle(), { ...equipe, equipe_totaux: { ...equipe.equipe_totaux, suivi: { ...equipe.equipe_totaux.suivi, regle_retards: regle } } })
    if (regle) expect(screen.getByTestId('regle-retards')).toHaveTextContent(regle)
    else expect(screen.queryByTestId('regle-retards')).not.toBeInTheDocument()
  })

  it('L5S-168 une rangée par personne dans l’ordre servi, nombres du serveur, total = leur somme (sans journée servie)', async () => {
    await monter(controle(), ancienneEquipeDe(3))
    const rangs = screen.getAllByTestId(/^equipe-jour-\d+$/)
    expect(rangs.map((r) => within(r).getByRole('link').textContent)).toEqual(PERSONNES.map((p) => p.nom))
    const fiches = CONTRAT.membres[1].pipeline.leads_ouverts
    expect(cellules('equipe-jour-101')).toEqual(['5', '0', String(fiches), '21'])
    expect(cellules('equipe-jour-102')).toEqual(['4', '10', String(fiches), '8'])
    // Absente du contrôle, que ce compte lit en entier : aucune étape ; son retard vient du cockpit d'équipe.
    const retardC = CONTRAT.membres[1].suivi.relances_en_retard
    expect(cellules('equipe-jour-103')).toEqual(['0', String(retardC), String(fiches), '0'])
    expect(cellules('equipe-jour-total')).toEqual(['9', String(10 + retardC), String(3 * fiches), '29'])
    expect(screen.getByText('9 étapes prévues')).toBeInTheDocument()
  })

  it.each([
    [[0, 2, 1], 'Les retards sont ceux du contrôle du suivi, dont 3 rappels posés à la main : ceux-là n’ont pas de ligne d’étape dans la file.'],
    [[0, 0, 0], 'Les retards sont ceux du contrôle du suivi : aucun rappel posé à la main n’est en retard.'],
    [[0, undefined, 1], 'Les retards sont ceux du contrôle du suivi.'],
  ])('D-SUIVI-24 le pied du tableau dit la part de rappels posés à la main (%j), jamais « comme dans la file »', async (parts, phrase) => {
    servir(controle())
    suivi.getAssignableUsers.mockResolvedValue({ data: PERSONNES })
    compte.auth = { role: 'responsable', permissions: [] }
    const donnees = equipeDe(3)
    donnees.membres = donnees.membres.map((m, i) => ({ ...m, suivi: { ...m.suivi, rappels_manuels_en_retard: parts[i] } }))
    await monterEquipe(donnees)
    expect(await screen.findByText(phrase)).toBeInTheDocument()
    expect(screen.queryByText(/comme dans la file/)).not.toBeInTheDocument()
  })

  it('L5S-168 la journée servie : les colonnes de la maquette, leur total, et qui n’a rien fait depuis des jours', async () => {
    servir(controle())
    suivi.getAssignableUsers.mockResolvedValue({ data: PERSONNES })
    compte.auth = { role: 'responsable', permissions: [] }
    const donnees = equipeDe(3)
    const JOURS = [[5, 7, 19, 0], [2, 1, 3, 9], [0, 4, 0, null]]
    donnees.membres = donnees.membres.map((m, i) => {
      const [faites, restantes, jointes, sans] = JOURS[i]
      return { ...m, jour: { faites_aujourdhui: faites, restantes, jointes_30_jours: jointes, jours_sans_activite: sans } }
    })
    await monterEquipe(donnees)
    await waitFor(() => expect(cellules('equipe-jour-102')[2]).toBe('10'))
    const table = screen.getByRole('table', { name: 'Le travail du jour, par personne' })
    expect(within(table).getAllByRole('columnheader').map((c) => c.textContent))
      .toEqual(['Personne', 'Faites', 'Restantes', 'En retard', 'Fiches suivies', 'Jointes, 30 jours'])
    const fiches = CONTRAT.membres[1].pipeline.leads_ouverts
    expect(cellules('equipe-jour-101')).toEqual(['5', '7', '0', String(fiches), '19'])
    const total = cellules('equipe-jour-total')
    expect([total[0], total[1], total[4]]).toEqual(['7', '12', '22'])
    expect(screen.getByText('12 étapes restantes')).toBeInTheDocument()
    expect(screen.getByTestId('equipe-jour-101')).not.toHaveTextContent('activité')
    expect(screen.getByTestId('equipe-jour-102')).toHaveTextContent('sans activité depuis 9 jours')
    expect(screen.getByTestId('equipe-jour-103')).toHaveTextContent('aucune activité')
  })

  it('L5S-171 les comptes servis par le serveur : fermé ou sans connexion, avec leurs nombres, sans aucune lecture de plus', async () => {
    const user = userEvent.setup()
    servir(controle())
    suivi.getAssignableUsers.mockResolvedValue({ data: PERSONNES })
    compte.auth = { role: 'responsable', permissions: [] }
    await monterEquipe({ ...equipeDe(1), comptes_a_vider: [
      { id: 109, nom: 'Compte fermé', actif: false, fiches: 3, etapes_dues: 2 },
      { id: 110, nom: 'Compte dormant', actif: true, fiches: 1, etapes_dues: 0 },
    ] })
    const ferme = await screen.findByTestId('equipe-compte-ferme-109')
    expect(ferme).toHaveTextContent('Le compte de Compte fermé est fermé')
    expect(ferme).toHaveTextContent('3 fiches attendent une autre personne, avec 2 étapes à faire.')
    const dormant = screen.getByTestId('equipe-compte-ferme-110')
    expect(dormant).toHaveTextContent('Le compte de Compte dormant n’a pas servi depuis 30 jours')
    expect(dormant).toHaveTextContent('1 fiche attend une autre personne.')
    expect(suivi.apercuDelegation).not.toHaveBeenCalled()
    await user.click(within(dormant).getByRole('button', { name: 'Confier ses fiches' }))
    expect(await screen.findByTestId('delegation-dialog')).toHaveTextContent('À qui confier les fiches de Compte dormant ?')
  })

  it.each([['19 cas', 19, '16 sur 19'], ['20 cas', 20, '84 %'], ['peu de cas, sans leur compte servi', undefined, '84 %']])('L5S-164 premier contact, %s : %s → « %s »', async (_nom, mesures, dit) => {
    servir(controle())
    suivi.getAssignableUsers.mockResolvedValue({ data: PERSONNES })
    compte.auth = { role: 'responsable', permissions: [] }
    const donnees = equipeDe(1)
    donnees.membres[0].suivi = {
      ...donnees.membres[0].suivi, premier_contact_5min_pct: 84.2, premier_contact_mesures: mesures ?? 7,
      // Sans le compte servi (serveur d'avant L5S-164), seul le pourcentage se lit.
      premier_contact_sous_objectif: mesures ? 16 : undefined,
    }
    await monterEquipe(donnees)
    const ligne = within(screen.getByRole('region', { name: 'Discipline de suivi' })).getAllByRole('row')[1]
    expect(ligne.cells[1]).toHaveTextContent(dit)
  })

  it('L5S-168 ce que le serveur n’a pas servi s’écrit « – », jamais zéro, et la panne est dite', async () => {
    suivi.getControleSuivi.mockRejectedValue(new Error('panne'))
    await monterEquipe(ancienneEquipeDe(1))
    expect(await screen.findByText(/Pas à jour : le contrôle du suivi/)).toBeInTheDocument()
    expect(cellules('equipe-jour-101')[0]).toBe('–')
    expect(cellules('equipe-jour-101')[3]).toBe('–')
    expect(cellules('equipe-jour-total')[0]).toBe('–')
  })

  it('L5S-168 la « Vue d’équipe » de l’ancien bloc est sur la page, et la route n’est lue qu’une fois', async () => {
    await monter()
    for (const id of ['equipe-tuiles', 'equipe-barres', 'equipe-legende-jours']) expect(screen.getByTestId(id)).toBeInTheDocument()
    expect(suivi.getControleSuivi.mock.calls).toEqual([[{ jours: 14 }]])
  })

  it('L5S-168 tout ce que l’ancien bloc d’équipe montrait se lit sur la page, et ses trois périodes se choisissent', async () => {
    await monter()
    for (const nom of ['En retard maintenant', 'À temps', 'Reportées', 'Tâches en attente']) {
      await waitFor(() => expect(within(screen.getByTestId('equipe-tuiles')).getByText(nom)).toBeInTheDocument())
    }
    for (const nom of ['Par commercial', 'Jour par jour']) expect(screen.getByRole('region', { name: nom })).toBeInTheDocument()
    for (const jours of [7, 30, 14]) {
      fireEvent.click(screen.getByRole('radio', { name: `${jours} jours` }))
      await waitFor(() => expect(suivi.getControleSuivi).toHaveBeenLastCalledWith({ jours }))
    }
  })

  it('L5S-170 trois fiches cochées sur dix : le corps porte ces trois numéros', async () => {
    const user = userEvent.setup()
    suivi.bulkLeads.mockResolvedValue({ data: { updated: 3, unchanged: 0, skipped: [] } })
    await monter()
    await user.click(screen.getByRole('button', { name: '10 retards de Commercial B, ouvrir la liste' }))
    expect(await within(panneauRetards()).findAllByRole('checkbox')).toHaveLength(10)
    expect(suivi.getControleSuivi).toHaveBeenCalledWith({ jours: 14, owner: 102, liste: 'en_retard', page: 1 })
    const confier = within(panneauRetards()).getAllByRole('button', { name: 'Confier' })[0]
    expect(confier).toBeDisabled()
    for (const i of [1, 4, 7]) await user.click(within(panneauRetards()).getByRole('checkbox', { name: `Choisir Client ${i}` }))
    expect(within(panneauRetards()).getByText('3 fiches choisies')).toBeInTheDocument()
    const vers = within(panneauRetards()).getByLabelText('Confier à')
    expect(within(vers).queryByRole('option', { name: 'Commercial B' })).not.toBeInTheDocument()
    await user.selectOptions(vers, '103')
    await user.click(confier)
    await waitFor(() => expect(suivi.bulkLeads).toHaveBeenCalledTimes(1))
    expect(suivi.bulkLeads.mock.calls[0][0]).toEqual({ ids: [901, 904, 907], action: 'reassign', owner: 103 })
    await waitFor(() => expect(getCockpitEquipe).toHaveBeenCalledTimes(2))
    expect(within(panneauRetards()).getByText('Cochez des fiches pour les confier.')).toBeInTheDocument()
  })

  it('L5S-170 un refus se lit sous « Confier à » et garde les fiches cochées', async () => {
    const user = userEvent.setup()
    suivi.bulkLeads.mockRejectedValue({ response: { status: 404, data: { detail: 'Responsable introuvable dans cette société.' } } })
    await monter()
    await user.click(screen.getByRole('button', { name: '10 retards de Commercial B, ouvrir la liste' }))
    await user.click(await within(panneauRetards()).findByRole('checkbox', { name: 'Choisir Client 2' }))
    const vers = within(panneauRetards()).getByLabelText('Confier à')
    await user.selectOptions(vers, '101')
    await user.click(within(panneauRetards()).getAllByRole('button', { name: 'Confier' })[0])
    expect(await within(panneauRetards()).findByRole('alert')).toHaveTextContent('Responsable introuvable dans cette société.')
    expect(vers).toHaveAccessibleDescription('Responsable introuvable dans cette société.')
    expect(within(panneauRetards()).getByRole('checkbox', { name: 'Choisir Client 2' })).toBeChecked()
  })

  it('L5S-171 compte fermé qui porte des fiches : la boîte s’ouvre avec cette personne déjà choisie', async () => {
    const user = userEvent.setup()
    const apercu = exempleContrat('crm', 'lead_deleguer', 'exemple_apercu')
    suivi.apercuDelegation.mockResolvedValue({ data: apercu })
    const base = controle()
    await monter({ ...base, commerciaux: [...base.commerciaux, FERME] }, ancienneEquipeDe(3))
    const carte = await screen.findByTestId('equipe-compte-ferme-109')
    expect(suivi.apercuDelegation.mock.calls).toEqual([[{ de: 109 }]])
    expect(carte).toHaveTextContent('Le compte de Compte fermé est fermé')
    expect(carte).toHaveTextContent(`${apercu.dossiers} fiches attendent une autre personne, avec ${apercu.etapes_en_retard} étapes en retard.`)
    await user.click(within(carte).getByRole('button', { name: 'Confier ses fiches' }))
    expect(await screen.findByTestId('delegation-dialog')).toHaveTextContent('À qui confier les fiches de Compte fermé ?')
  })

  it('L5S-171 un compte fermé sans fiche ne se montre pas ; un compte actif jamais', async () => {
    suivi.apercuDelegation.mockResolvedValue({ data: { ...exempleContrat('crm', 'lead_deleguer', 'exemple_apercu'), dossiers: 0 } })
    const base = controle()
    await monter({ ...base, commerciaux: [...base.commerciaux, FERME] }, ancienneEquipeDe(3))
    await waitFor(() => expect(suivi.apercuDelegation).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('À confier')).not.toBeInTheDocument()
  })

  it('L5S-168 permanence : nommer écrit les deux demi-journées du week-end ; un refus se lit dessous', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T10:00:00Z') })
    const user = userEvent.setup()
    suivi.savePermanences.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Ce commercial n\'est pas un membre actif de l\'équipe.' } } })
    await monter()
    const piece = screen.getByRole('region', { name: 'Permanence du week-end' })
    expect(await within(piece).findAllByText('Personne n’est encore nommé')).toHaveLength(2)
    await user.click(within(piece).getByRole('button', { name: 'Nommer' }))
    await user.click(within(piece).getByRole('button', { name: 'Commercial B' }))
    expect(await within(piece).findByRole('alert')).toHaveTextContent('pas un membre actif')
    const lignes = [['2027-01-02', 'matin'], ['2027-01-03', 'apres_midi']]
      .map(([date, demi]) => ({ date, demi_journee: demi, commercial: 102 }))
    suivi.savePermanences.mockResolvedValue({ data: { equipe: 7, permanences: lignes.map((l) => ({ ...l, commercial_nom: 'Commercial B', libelle: '' })) } })
    await new Promise((r) => { setTimeout(r, 450) })
    await user.click(within(piece).getByRole('button', { name: 'Commercial B' }))
    await waitFor(() => expect(within(piece).getByRole('button', { name: 'Changer' })).toBeInTheDocument())
    expect(suivi.savePermanences).toHaveBeenLastCalledWith(CONTRAT.equipe.id, { permanences: lignes })
    vi.useRealTimers()
  })

  describe('L5S-172 absences', () => {
    const PROMIS = { etape: 512, lead: 1517, nom: 'Prospect Essai', libelle: 'Rappeler le client', canal: 'appel', due_date: '2026-10-06', rappel_promis: true, raison: 'rappel_promis' }
    const APERCU = {
      utilisateur: 102, date_debut: '2026-10-05', date_fin: '2026-10-09', retour_le: '2026-10-12',
      rappels_promis: 3, autres_etapes: 12, etapes_deplacables: 12, a_traiter: [PROMIS, { ...PROMIS, etape: 513 }, { ...PROMIS, etape: 514 }],
    }
    const PRISE = {
      id: 12, utilisateur: 102, utilisateur_nom: 'Commercial B', date_debut: '2026-10-05', date_fin: '2026-10-09',
      motif: 'conge', motif_libelle: 'Congé', remplacant: 101, remplacant_nom: 'Commerciale A',
    }
    const ouvrir = async () => {
      await monter()
      const piece = screen.getByRole('region', { name: 'Absences' })
      await within(piece).findByText('Aucune absence prévue.')
      fireEvent.click(within(piece).getByRole('button', { name: 'Déclarer une absence' }))
      return { piece, boite: await screen.findByRole('dialog') }
    }
    const remplir = (boite, champs) => Object.entries(champs)
      .forEach(([nom, value]) => fireEvent.change(within(boite).getByLabelText(nom), { target: { value } }))

    it('qui, du, au, puis « Reporter » : quatre gestes ; les rappels promis sont listés à part avec le remplaçant', async () => {
      absences.apercuAbsence.mockResolvedValue({ data: APERCU })
      absences.declarerAbsence.mockResolvedValue({ data: { absence: PRISE, etapes_reportees: 12, a_traiter: [PROMIS] } })
      const { piece, boite } = await ouvrir()
      expect(within(boite).getByRole('button', { name: 'Enregistrer l’absence' })).toBeDisabled()
      remplir(boite, { 'Personne absente': '102', 'Premier jour': '2026-10-05', 'Dernier jour': '2026-10-09' })
      expect(await within(boite).findByTestId('absence-apercu')).toHaveTextContent('3 rappels promis et 12 étapes tombent pendant ces dates.')
      expect(absences.apercuAbsence.mock.calls).toEqual([[{ utilisateur: '102', date_debut: '2026-10-05', date_fin: '2026-10-09' }]])
      expect(within(within(boite).getByTestId('absence-a-traiter')).getAllByRole('listitem')).toHaveLength(3)
      remplir(boite, { 'Remplacé par': '101' })
      expect(within(boite).getByTestId('absence-a-traiter')).toHaveTextContent('À faire à la main, avec Commerciale A')
      absences.absences.mockResolvedValue({ data: { absences: [PRISE] } })
      // Le report ne compte que les étapes déplaçables : aucun rappel promis.
      fireEvent.click(within(boite).getByRole('button', { name: /^Reporter 12 étapes au .*12/ }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(absences.declarerAbsence.mock.calls).toEqual([[{
        utilisateur: 102, date_debut: '2026-10-05', date_fin: '2026-10-09', motif: 'conge', remplacant: 101, reporter_au_retour: true,
      }]])
      expect(await within(piece).findByRole('listitem')).toHaveTextContent('Commercial B')
    })

    it('des dates fausses : la phrase du serveur est sous « Dernier jour », rien ne s’enregistre, la saisie reste', async () => {
      absences.apercuAbsence.mockRejectedValue({ response: { status: 409, data: { erreurs: { date_fin: '« Dernier jour » : il précède le premier jour.' } } } })
      const { boite } = await ouvrir()
      remplir(boite, { 'Personne absente': '102', 'Premier jour': '2026-10-09', 'Dernier jour': '2026-10-05' })
      const champ = within(boite).getByLabelText('Dernier jour')
      await waitFor(() => expect(champ).toHaveAttribute('aria-invalid', 'true'))
      expect(champ).toHaveAccessibleDescription(/il précède le premier jour/)
      expect(champ).toHaveValue('2026-10-05')
      expect(within(boite).getByRole('button', { name: 'Enregistrer l’absence' })).toBeDisabled()
    })

    it('retirer demande un second clic ; un refus se lit et la ligne reste ; une fermeture de la société se lit seulement', async () => {
      const FERMETURE = { ...PRISE, id: 13, utilisateur: null, utilisateur_nom: null, remplacant: null, remplacant_nom: null }
      absences.absences.mockResolvedValue({ data: { absences: [PRISE, FERMETURE] } })
      absences.retirerAbsence.mockRejectedValueOnce({ response: { status: 409, data: { erreurs: { date_fin: 'Cette absence est terminée.' } } } }).mockResolvedValue({})
      await monter()
      const piece = screen.getByRole('region', { name: 'Absences' })
      expect(await within(piece).findByText('Toute la société')).toBeInTheDocument()
      const deuxClics = async () => {
        fireEvent.click(within(piece).getByRole('button', { name: 'Retirer : Commercial B' }))
        fireEvent.click(await within(piece).findByRole('button', { name: 'Confirmer le retrait : Commercial B' }))
      }
      fireEvent.click(within(piece).getByRole('button', { name: 'Retirer : Commercial B' }))
      expect(absences.retirerAbsence).not.toHaveBeenCalled()
      fireEvent.click(await within(piece).findByRole('button', { name: 'Confirmer le retrait : Commercial B' }))
      expect(await within(piece).findByRole('alert')).toHaveTextContent('Cette absence est terminée.')
      expect(within(piece).getByText('Commercial B')).toBeInTheDocument()
      absences.absences.mockResolvedValue({ data: { absences: [FERMETURE] } })
      await deuxClics()
      await waitFor(() => expect(within(piece).queryByText('Commercial B')).toBeNull())
      expect(absences.retirerAbsence.mock.calls).toEqual([[12], [12]])
    })
  })

  it.each([
    ['admin', true], ['responsable', false], ['normal', false],
  ])('L5S-169 aucune équipe, rôle %s : bouton vers le réglage = %s', async (role, bouton) => {
    compte.auth = { role, permissions: [] }
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    const vide = await screen.findByTestId('cockpit-equipe-aucune')
    const lien = within(vide).queryByRole('link', { name: 'Régler l’équipe' })
    expect(Boolean(lien)).toBe(bouton)
    if (lien) expect(lien).toHaveAttribute('href', '/parametres?onglet=leads')
    expect(vide).toHaveTextContent(bouton ? 'L’équipe n’est pas encore réglée' : 'Vous ne dirigez aucune équipe commerciale.')
    // Les chiffres de l'ancien bloc restent lisibles aux responsables, même sans équipe réglée.
    expect(Boolean(screen.queryByTestId('relances-equipe-panel'))).toBe(role !== 'normal')
  })
})
