import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../../test/fixtures/contractSamples'
import FeuilleJournee from './ImpressionJournee'
import { BUDGET_MM, pageJournee } from './pageJournee'
import useImpressionJournee from './useImpressionJournee'

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))
const api = (await import('../../../api/axios')).default
const { default: Aujourdhui } = await import('../../../pages/taches/Aujourdhui')

/* TT-77 — « Imprimer ma journée » : une feuille A4 tirée de la journée DÉJÀ lue, sans aucune requête. */

const donnees = () => structuredClone(exempleContrat('taches', 'aujourdhui'))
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
    const d = donnees()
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
    const d = donnees()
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
      ? Promise.resolve({ data: donnees() }) : Promise.reject(new Error(url))))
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
