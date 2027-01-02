import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { reinitialiserGestes } from '../lib/gestes'
import FeuilleJournee from './ImpressionJournee'
import { BUDGET_MM, pageJournee } from './pageJournee'
import useImpressionJournee from './useImpressionJournee'

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const api = (await import('../../../api/axios')).default
const { default: Aujourdhui } = await import('../../../pages/taches/Aujourdhui')

/* TCH79 — menu ⋯ d'Aujourd'hui (Alléger, Réorganiser, Sélectionner, En faire mon accueil) et feuille
   « Alléger ma journée » : rien coché d'avance, « 3 retournées aux projets » annoncé. Sur aujourdhui.json
   et journee_ecrite.json. */

const contrat = (nom) => structuredClone(exempleContrat('taches', nom))
const unJour = () => {
  const d = contrat('aujourdhui')
  d.carte_du_moment = null
  d.propose.pour_objectif = []
  return d
}

function servir(donnees) {
  api.get.mockResolvedValue({ data: donnees })
  api.post.mockImplementation((url) => {
    if (url === '/taches/journee/alleger/') return Promise.resolve({ data: { ...contrat('journee_ecrite'), renvoyees: [41, 42, 43] } })
    if (url === '/taches/taches/lot/') return Promise.resolve({ data: { appliquees: [20, 42], refusees: [], geste_id: 78 } })
    return Promise.resolve({ data: {} })
  })
  api.post.mockClear()
}

async function ouvrirMenu(nom) {
  await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
  await userEvent.click(await screen.findByRole('menuitem', { name: nom }))
}

const monter = () => render(<MemoryRouter><Aujourdhui /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  reinitialiserGestes()
  window.localStorage.clear()
  Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
})

describe('TCH79 — menu ⋯ d\'Aujourd\'hui', () => {
  it('propose les actions de l\'écran puis celles de la coquille ; R4-02 : « Faire le bilan » tant que la journée n\'est pas close', async () => {
    servir(unJour())
    monter()
    await screen.findByText('Devis Settat')
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    const noms = (await screen.findAllByRole('menuitem')).map((n) => n.textContent)
    expect(noms).toEqual([
      'Alléger ma journée', 'Faire le bilan', 'Réorganiser', 'Sélectionner', 'Imprimer ma journée', 'En faire mon accueil',
      'Revue de la semaine', 'Mon rythme', 'Supprimées', 'Réglages',
    ])
  })

  it('R4-02 — « ⋯ › Faire le bilan » ouvre le bilan du soir ; la journée close, il n\'est plus proposé', async () => {
    servir(unJour())
    api.get.mockImplementation((url) => Promise.resolve({
      data: String(url).includes('journee/cloture/') ? contrat('journee_cloture') : unJour(),
    }))
    const { unmount } = monter()
    await screen.findByText('Devis Settat')
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Faire le bilan' }))
    expect(await screen.findByRole('dialog', { name: 'Bilan du soir' })).toBeInTheDocument()
    unmount()
    const close = unJour()
    close.plan = { ...close.plan, cloture_le: '2026-11-17T18:40:00+01:00' }
    servir(close)
    monter()
    await screen.findByText('Devis Settat')
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    const noms = (await screen.findAllByRole('menuitem')).map((n) => n.textContent)
    expect(noms).not.toContain('Faire le bilan')
  })

  it('« En faire mon accueil » poste la route d\'Aujourd\'hui sur auth/mobile-home-route/', async () => {
    servir(unJour())
    monter()
    await screen.findByText('Devis Settat')
    await ouvrirMenu('En faire mon accueil')
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/auth/mobile-home-route/', { route: '/taches/aujourdhui' }))
  })

  it('hors ligne, Alléger et l\'accueil sont grisés : rien n\'est posté', async () => {
    servir(unJour())
    monter()
    await screen.findByText('Devis Settat')
    api.post.mockClear()
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true })
    act(() => { window.dispatchEvent(new Event('offline')) })
    await ouvrirMenu('Alléger ma journée')
    expect(screen.queryByRole('dialog', { name: 'Alléger ma journée' })).toBeNull()
    await ouvrirMenu('En faire mon accueil')
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.getAllByRole('status').some((n) => n.textContent.includes('Possible une fois connecté'))).toBe(true)
  })
})

describe('TCH79 — feuille « Alléger ma journée »', () => {
  it('rien n\'est coché d\'avance ; on coche ce qu\'on garde ; « 3 retournées aux projets » est annoncé', async () => {
    servir(unJour())
    monter()
    await screen.findByText('Devis Settat')
    await ouvrirMenu('Alléger ma journée')
    const feuille = await screen.findByRole('dialog', { name: 'Alléger ma journée' })
    // R2-026 — l'aide tient en une ligne ; rien coché : « Tout renvoyer aux projets », jamais un « Garder ces 0 » mort
    expect(feuille).toHaveTextContent('Coche ce que tu gardes ; le reste retourne à ses projets, sans report.')
    const cases = within(feuille).getAllByRole('checkbox')
    expect(cases.map((c) => c.getAttribute('aria-checked'))).toEqual(cases.map(() => 'false'))
    expect(within(feuille).getByRole('button', { name: 'Tout renvoyer aux projets' })).not.toHaveAttribute('aria-disabled')
    expect(within(feuille).queryByRole('button', { name: 'Garder ces 0' })).toBeNull()
    await userEvent.click(within(feuille).getByRole('checkbox', { name: /Timbres/ }))
    await userEvent.click(within(feuille).getByRole('button', { name: 'Garder celle-ci' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/taches/journee/alleger/', { jour: '2026-11-17', garder: [42] }, expect.anything(),
    ))
    expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent('3 retournées aux projets')
    expect(screen.queryByRole('dialog', { name: 'Alléger ma journée' })).toBeNull()
  })

  it('le matin, trop pour le temps libre : la carte ouvre la feuille avec les proposées, l\'échéance passée déjà cochée', async () => {
    const d = contrat('aujourdhui')
    const [modele] = d.propose.pour_objectif
    d.essentiel = []
    d.journee = []
    d.ce_soir = []
    d.plan = { ...d.plan, planifie_le: null }
    d.propose.charge = { ...d.propose.charge, surcharge: true, minutes_estimees: 300, disponible_minutes: 120 }
    d.propose.pour_objectif = [
      { ...modele, id: 7, titre: 'Payer fournisseur', echeance: '2026-11-16', estimation_minutes: 60 },
      { ...modele, id: 8, titre: 'Ranger le dépôt', echeance: null, estimation_minutes: 60 },
      { ...modele, id: 9, titre: 'Trier les photos', echeance: null, estimation_minutes: 180 },
    ]
    d.carte_du_moment = { type: 'garder', proposition: null, donnees: { n: 3, objectif: 5, trop: { minutes: 300, disponible_minutes: 120 } } }
    servir(d)
    monter()
    await userEvent.click(await screen.findByRole('button', { name: 'Alléger ma journée' }))
    const feuille = await screen.findByRole('dialog', { name: 'Alléger ma journée' })
    expect(within(feuille).getAllByRole('checkbox').map((c) => c.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false'])
    expect(feuille).toHaveTextContent('Coché : 1 h pour 2 h de libre')
    await userEvent.click(within(feuille).getByRole('checkbox', { name: /Ranger le dépôt/ }))
    expect(feuille).toHaveTextContent('Coché : 2 h pour 2 h de libre')
    await userEvent.click(within(feuille).getByRole('button', { name: 'Garder ces 2' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/taches/journee/alleger/', { jour: '2026-11-17', garder: [7, 8], proposees: [7, 8, 9] }, expect.anything(),
    ))
    expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent("2 prévues aujourd'hui")
  })

  it('les activités ERP et les tâches à échéance aujourd\'hui ne sont pas proposées (elles restent)', async () => {
    const d = unJour()
    d.journee[0].echeance = '2026-11-17'
    servir(d)
    monter()
    await screen.findByText('Devis Settat')
    await ouvrirMenu('Alléger ma journée')
    const feuille = await screen.findByRole('dialog', { name: 'Alléger ma journée' })
    expect(within(feuille).queryByText('Timbres')).toBeNull()
    expect(within(feuille).queryByText('Rappeler Benali')).toBeNull()
    expect(within(feuille).getByText('Devis Settat')).toBeInTheDocument()
  })

  it('hors ligne : Garder est grisé', async () => {
    servir(unJour())
    monter()
    await screen.findByText('Devis Settat')
    await ouvrirMenu('Alléger ma journée')
    await screen.findByRole('dialog', { name: 'Alléger ma journée' })
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true })
    act(() => { window.dispatchEvent(new Event('offline')) })
    const feuille = screen.getByRole('dialog', { name: 'Alléger ma journée' })
    expect(within(feuille).getByRole('checkbox', { name: /Timbres/ })).toBeDisabled()
    await userEvent.click(within(feuille).getByRole('button', { name: 'Tout renvoyer aux projets' }))
    expect(api.post).not.toHaveBeenCalledWith('/taches/journee/alleger/', expect.anything(), expect.anything())
  })

  it('R2-026 — rien coché : « Tout renvoyer aux projets » renvoie tout (garder vide)', async () => {
    servir(unJour())
    monter()
    await screen.findByText('Devis Settat')
    await ouvrirMenu('Alléger ma journée')
    const feuille = await screen.findByRole('dialog', { name: 'Alléger ma journée' })
    await userEvent.click(within(feuille).getByRole('button', { name: 'Tout renvoyer aux projets' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/taches/journee/alleger/', { jour: '2026-11-17', garder: [] }, expect.anything(),
    ))
  })

  it('R2-026 — rien à alléger (bilan fait, ou aucune tâche que la feuille peut renvoyer) : l’entrée n’est pas offerte', async () => {
    const bilanFait = unJour()
    bilanFait.plan = { ...bilanFait.plan, cloture_le: '2026-11-17T19:00:00+01:00' }
    servir(bilanFait)
    const { unmount } = monter()
    await screen.findByText('Devis Settat')
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    expect((await screen.findAllByRole('menuitem')).map((n) => n.textContent)).not.toContain('Alléger ma journée')
    unmount()
    const rien = unJour()
    for (const cle of ['essentiel', 'journee', 'ce_soir']) rien[cle] = rien[cle].filter((it) => it.type !== 'tache')
    servir(rien)
    monter()
    await screen.findByText('Rappeler Benali')
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    expect((await screen.findAllByRole('menuitem')).map((n) => n.textContent)).not.toContain('Alléger ma journée')
  })
})

describe('TCH79 — Réorganiser et Sélectionner', () => {
  const deuxTaches = () => {
    const d = unJour()
    d.journee = [d.journee[0], { ...d.journee[0], id: 43, titre: 'Appeler Lydec' }]
    return d
  }

  it('Réorganiser : ▼ descend la tâche AU TOUCHER et poste reordonner/ avec ses voisines', async () => {
    servir(deuxTaches())
    monter()
    await screen.findByText('Timbres')
    await ouvrirMenu('Réorganiser')
    await userEvent.click(screen.getByRole('button', { name: 'Descendre « Timbres »' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/taches/taches/42/reordonner/', { liste: 'jour', avant_id: 43, apres_id: null }, { erreurSousLeChamp: true }))
    const titres = [...document.querySelectorAll('[data-ligne^="tache:4"] .titre')].map((n) => n.textContent)
    expect(titres).toEqual(['Appeler Lydec', 'Timbres'])
    expect(screen.getAllByRole('status').some((n) => n.textContent.includes('Timbres : position 2 sur 2'))).toBe(true)
  })

  it('Réorganiser : un refus du serveur remet la ligne et le dit', async () => {
    servir(deuxTaches())
    api.post.mockRejectedValue(Object.assign(new Error('x'), { response: { status: 400, data: { detail: 'Refusé.' }, headers: {} } }))
    monter()
    await screen.findByText('Timbres')
    await ouvrirMenu('Réorganiser')
    await userEvent.click(screen.getByRole('button', { name: 'Descendre « Timbres »' }))
    await waitFor(() => {
      const titres = [...document.querySelectorAll('[data-ligne^="tache:4"] .titre')].map((n) => n.textContent)
      expect(titres).toEqual(['Timbres', 'Appeler Lydec'])
    })
    // R3-026 — le refus se VOIT, en mots humains (jamais « Avant id : Valeur inconnue. »)
    expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Impossible de déplacer cette tâche ici.')
    expect(document.body.textContent).not.toContain('Refusé.')
  })

  it('R3-026 — Réorganiser : une tâche FAITE n\'est jamais une voisine (ni sautée sur place, ni envoyée)', async () => {
    const d = deuxTaches()
    d.journee = [d.journee[0], { ...d.journee[0], id: 44, titre: 'Déjà faite', statut: 'fait' }, d.journee[1]]
    servir(d)
    monter()
    await screen.findByText('Timbres')
    await ouvrirMenu('Réorganiser')
    await userEvent.click(screen.getByRole('button', { name: 'Descendre « Timbres »' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/taches/taches/42/reordonner/', { liste: 'jour', avant_id: 43, apres_id: null }, { erreurSousLeChamp: true }))
    const titres = [...document.querySelectorAll('[data-ligne^="tache:4"] .titre')].map((n) => n.textContent)
    expect(titres.indexOf('Appeler Lydec')).toBeGreaterThanOrEqual(0)
    expect(titres.indexOf('Appeler Lydec')).toBeLessThan(titres.indexOf('Timbres'))
  })

  it('R4-10 (R3-007/R3-026) — une ligne À HEURE ne bouge pas au rang (le serveur la range par son heure) : l\'écran le DIT et rien ne part ; une ligne sans heure ne prend jamais une ligne à heure pour voisine', async () => {
    const d = deuxTaches()
    d.journee = [
      { ...d.journee[0], id: 45, titre: 'Rendez-vous chantier', heure_debut: '09:00' },
      { ...d.journee[0], id: 42, titre: 'Timbres', heure_debut: null },
      { ...d.journee[1], heure_debut: null },
    ]
    servir(d)
    monter()
    await screen.findByText('Timbres')
    await ouvrirMenu('Réorganiser')
    await userEvent.click(screen.getByRole('button', { name: 'Descendre « Rendez-vous chantier »' }))
    expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent("Rangée par son heure : change l'heure pour la déplacer.")
    expect(api.post).not.toHaveBeenCalledWith('/taches/taches/45/reordonner/', expect.anything(), expect.anything())
    // « Timbres » (sans heure) monte : elle est déjà la première SANS heure — rien ne part, rien ne saute
    await userEvent.click(screen.getByRole('button', { name: 'Monter « Timbres »' }))
    expect(api.post).not.toHaveBeenCalledWith('/taches/taches/42/reordonner/', expect.anything(), expect.anything())
    const titres = [...document.querySelectorAll('[data-ligne^="tache:4"] .titre')].map((n) => n.textContent)
    expect(titres).toEqual(['Rendez-vous chantier', 'Timbres', 'Appeler Lydec'])
    // et descend sous « Appeler Lydec », seule voisine sans heure
    await userEvent.click(screen.getByRole('button', { name: 'Descendre « Timbres »' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/taches/taches/42/reordonner/', { liste: 'jour', avant_id: 43, apres_id: null }, { erreurSousLeChamp: true }))
  })

  it('Sélectionner : on coche deux tâches, « 2 sélectionnées », Terminer poste lot/', async () => {
    servir(deuxTaches())
    monter()
    await screen.findByText('Timbres')
    await ouvrirMenu('Sélectionner')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner : Timbres' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner : Appeler Lydec' }))
    const barre = screen.getByRole('toolbar', { name: 'Actions sur la sélection' })
    expect(barre).toHaveTextContent('2 sélectionnées')
    await userEvent.click(within(barre).getByRole('button', { name: 'Terminer' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/taches/taches/lot/', { ids: [42, 43], action: 'terminer', versions: { 42: 1, 43: 1 } }, expect.anything(),
    ))
    await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull())
  })

  it('deux lots de suite : le second part avec la version rendue par le premier, jamais refusé à tort', async () => {
    servir(deuxTaches())
    api.post.mockImplementation(async (url) => ({
      data: url.endsWith('/lot/') ? { appliquees: [42], refusees: [], geste_id: 9, versions: { 42: 2 } } : {},
    }))
    monter()
    await screen.findByText('Timbres')
    const terminer = async () => {
      await ouvrirMenu('Sélectionner')
      await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner : Timbres' }))
      await userEvent.click(within(screen.getByRole('toolbar', { name: 'Actions sur la sélection' })).getByRole('button', { name: 'Terminer' }))
      await waitFor(() => expect(screen.queryByRole('toolbar')).toBeNull())
    }
    await terminer()
    await terminer()
    const lots = api.post.mock.calls.filter(([url]) => url.endsWith('/lot/')).map(([, corps]) => corps.versions)
    expect(lots).toEqual([{ 42: 1 }, { 42: 2 }])
  })
})

/* TT-77 — « Imprimer ma journée » : une feuille A4 tirée de la journée DÉJÀ lue, sans aucune requête. */

const VIDE = { jour: '2027-01-02', essentiel: [], journee: [], ce_soir: [], rendez_vous: [], obligations: [] }
const tache = (id, titre, champs = {}) => ({ type: 'tache', id, titre, statut: 'a_faire', projet: null, ...champs })
const journee = (champs) => ({ ...VIDE, ...champs })
const feuille = (d, contexte) => render(<FeuilleJournee donnees={d} contexte={contexte} />, { container: document.body }).container
const titres = (el) => [...el.querySelectorAll('h2')].map((h) => h.textContent)
const lignes = (el) => [...el.querySelectorAll('li')].map((li) => li.textContent)

describe('la feuille « Ma journée »', () => {
  it('titre le jour affiché, en toutes lettres', () => {
    expect(feuille(VIDE).querySelector('h1').textContent).toBe('Ma journée · samedi 2 janvier 2027')
  })

  it('dit la journée vide', () => {
    const el = feuille(VIDE)
    expect(el.textContent).toContain("Rien de prévu aujourd'hui.")
    expect(titres(el)).toEqual([])
  })

  it('range les groupes non vides : rendez-vous, essentielles, prévues, à rendre', () => {
    const d = contrat('aujourdhui')
    d.journee.push(tache(900, 'Rapport', { echeance: d.jour }))
    expect(titres(feuille(d))).toEqual(['Rendez-vous', 'Essentielles', 'Prévues', 'À rendre'])
  })

  it('ne laisse aucun titre de groupe vide', () => {
    expect(titres(feuille(journee({ journee: [tache(1, 'Timbres')] })))).toEqual(['Prévues'])
  })

  it('met les lignes à heure d’abord, dans l’ordre des heures, ce soir compris', () => {
    const d = journee({
      journee: [tache(1, 'Sans heure'), tache(2, 'Midi', { heure_debut: '12:00' })],
      ce_soir: [tache(3, 'Tôt', { heure_debut: '08:00' }), tache(4, 'Soir')],
    })
    expect(lignes(feuille(d))).toEqual(['08:00 Tôt', '12:00 Midi', 'Sans heure', 'Soir'])
  })

  it('chaque ligne : case vide, heure, titre, projet, durée, « à rendre le … »', () => {
    const d = journee({ journee: [tache(1, 'Devis', {
      heure_debut: '10:00', projet: { nom: 'Ventes' }, estimation_minutes: 90, echeance: '2027-01-05', echeance_heure: '17:00',
    })] })
    const el = feuille(d)
    expect(el.querySelectorAll('li .tch-impr-case')).toHaveLength(1)
    expect(lignes(el)).toEqual(['10:00 DevisVentes · 1 h 30 · à rendre le mardi 5 janvier à 17:00'])
  })

  it('ne propose rien : ni Proposé, ni À revoir, ni En attente, ni faites', () => {
    const d = contrat('aujourdhui')
    d.essentiel.push(tache(901, 'Déjà faite', { statut: 'fait' }))
    const texte = feuille(d).textContent
    for (const absent of ['Déclaration TVA', 'Site web', 'Retour Lydec', 'Dossier subvention', 'Déjà faite']) {
      expect(texte).not.toContain(absent)
    }
    expect(texte).toContain('Devis Settat')
  })

  it('n’imprime pas une ligne reportée, sauf si son échéance la garde ici', () => {
    const d = journee({ journee: [tache(1, 'Partie'), tache(2, 'Restée')] })
    const contexte = { estampilles: { 'tache:1': '→ lun. 4', 'tache:2': '→ lun. 4' }, restes: new Set(['tache:2']) }
    expect(lignes(feuille(d, contexte))).toEqual(['Restée'])
  })

  it('une tâche confidentielle : ni son titre ni son projet', () => {
    const d = journee({ essentiel: [tache(1, 'Dossier médical', { confidentielle: true, projet: { nom: 'Santé' } })] })
    const el = feuille(d)
    expect(lignes(el)).toEqual(['Tâche confidentielle'])
    expect(el.textContent).not.toMatch(/médical|Santé/)
  })

  it('les rendez-vous : à l’heure, journée entière et visites', () => {
    const d = journee({
      rendez_vous: [{ cle: 'a', titre: 'Banque', agenda: 'M365', debut: '2027-01-02T11:00:00+01:00', fin: '2027-01-02T12:00:00+01:00' },
        { cle: 'b', titre: 'Salon', agenda: 'M365', journee_entiere: true }],
      obligations: [{ famille: 'visite', id: 1, titre: 'Visite — Karim' }, { famille: 'touches', nb: 4 }],
    })
    const el = feuille(d)
    expect(lignes(el)).toEqual(['11:00–12:00 BanqueM365', 'Visite — KarimToute la journée', 'SalonM365 · Toute la journée',
      'Suivi des relances : 4'])
    expect(titres(el)).toEqual(['Rendez-vous', 'Prévues'])
  })

  it('au-delà d’une page : « et {n} autres » en dernière ligne, sans dépasser le plafond', () => {
    const long = 'Titre très long '.repeat(20)
    const d = journee({ journee: Array.from({ length: 60 }, (_, i) => tache(i, long)) })
    const page = pageJournee(d)
    const imprimees = page.groupes.reduce((n, g) => n + g.lignes.length, 0)
    expect(page.autres).toBe(60 - imprimees)
    expect(page.hauteur).toBeLessThanOrEqual(BUDGET_MM)
    const el = feuille(d)
    expect(el.querySelector('.tch-impr').lastElementChild.textContent).toBe(`et ${page.autres} autres`)
  })

  it('huit tâches courtes tiennent toutes', () => {
    const d = journee({ journee: Array.from({ length: 8 }, (_, i) => tache(i, `T${i}`)) })
    expect(pageJournee(d).autres).toBe(0)
  })
})

describe('imprimer', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('la feuille n’existe que le temps de l’impression', () => {
    let imprimerEcran
    let vue = null
    window.print = vi.fn(() => { vue = document.body.querySelector(':scope > .tch-impr')?.textContent })
    function Ecran() {
      const { imprimer, feuille: papier } = useImpressionJournee(journee({ journee: [tache(1, 'Timbres')] }))
      imprimerEcran = imprimer
      return <>{papier}</>
    }
    render(<Ecran />)
    expect(document.querySelector('.tch-impr')).toBeNull()
    act(() => { imprimerEcran() })
    expect(window.print).toHaveBeenCalledTimes(1)
    expect(vue).toContain('Timbres')
    act(() => { window.dispatchEvent(new Event('afterprint')) })
    expect(document.querySelector('.tch-impr')).toBeNull()
  })
})

describe('depuis l’écran Aujourd’hui', () => {
  it('⋯ « Imprimer ma journée » imprime la journée déjà lue, hors ligne, sans requête de plus', async () => {
    api.get.mockImplementation((url) => (url === '/taches/aujourdhui/'
      ? Promise.resolve({ data: contrat('aujourdhui') }) : Promise.reject(new Error(url))))
    let papier = ''
    window.print = vi.fn(() => { papier = document.querySelector('body > .tch-impr').textContent })
    render(<MemoryRouter><Aujourdhui /></MemoryRouter>)
    await screen.findAllByText(/Devis Settat/)
    const lectures = api.get.mock.calls.length
    Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true })
    await userEvent.click(screen.getByRole('button', { name: "Plus d'actions" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Imprimer ma journée' }))
    Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true })
    expect(papier).toContain('Devis Settat')
    expect(api.get.mock.calls.length).toBe(lectures)
    act(() => { window.dispatchEvent(new Event('afterprint')) })
    expect(document.querySelector('.tch-impr')).toBeNull()
  })
})
