import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { ZoneAnnonces } from '../coquille/CoquilleTaches'
import { MemoryRouter, useLocation } from 'react-router-dom'
import {
  EVENEMENT_CREEES, EVENEMENT_ECRITE, apercu, oublierApercus, retenirApercu, useApresCreation, useOuvrirFiche,
} from '../lib/fiche'
import { reinitialiserGestes } from '../lib/gestes'
import { ReactReduxContext } from 'react-redux'
import { retenirDetail } from '../horsligne/cacheDetails'
import Fiche from './Fiche'
import * as toast from '../../../lib/toast'
import { memoryStore } from '../../../lib/offlineOutbox'
import { creerFile, definirCompteFile, enfilerPoint, rejouerFile, remplacerFile } from '../horsligne/captureQueue'

const api = vi.hoisted(() => ({
  lireTache: vi.fn(), modifierTache: vi.fn(), planifierTache: vi.fn(), terminerTache: vi.fn(), rouvrirTache: vi.fn(),
  marquerEssentiel: vi.fn(), repeterRappel: vi.fn(), annulerGeste: vi.fn(), ajouterPoint: vi.fn(), modifierPoint: vi.fn(),
  retirerPoint: vi.fn(), listerTousLesProjets: vi.fn(), creerProjet: vi.fn(), modifierReglages: vi.fn(), trancherTache: vi.fn(),
  lireFicheLiee: vi.fn(),
}))
vi.mock('../../../api/tachesApi', async (importOriginal) => ({ ...(await importOriginal()), ...api }))

/* TCH84 — la fiche d'une tâche : champs, enregistrement par champ, erreur sous le champ,
   conflit entre deux appareils SANS perte, rappel ouvert. Réponses = échantillons du contrat. */

/** Critique serveur n° 7 — la fiche écrit ses champs en disant ses refus SOUS le champ (`erreurSousLeChamp`). */
const SOUS_LE_CHAMP = { erreurSousLeChamp: true }
const tache = exempleContrat('taches', 'tache')
const ecrite = exempleContrat('taches', 'tache_ecrite')
const recurrente = exempleContrat('taches', 'tache_recurrente_ecrite')
const rappel = exempleContrat('taches', 'rappel_repeter')
const erreurs = exempleContrat('taches', 'erreurs')
const AUJOURDHUI = '2026-11-17'

const erreurHttp = (data, status) => Object.assign(new Error('http'), { response: { status, data } })
const monter = (props = {}) => render(
  <div className="tch"><Fiche id={20} aujourdhui={AUJOURDHUI} onFermer={() => {}} {...props} /><ZoneAnnonces /></div>,
)

beforeEach(() => {
  api.lireTache.mockResolvedValue({ data: tache })
  api.modifierTache.mockResolvedValue({ data: ecrite })
  api.planifierTache.mockResolvedValue({ data: ecrite })
  api.terminerTache.mockResolvedValue({ data: recurrente })
  api.rouvrirTache.mockResolvedValue({ data: ecrite })
  api.marquerEssentiel.mockResolvedValue({ data: ecrite })
  api.repeterRappel.mockResolvedValue({ data: rappel })
  api.annulerGeste.mockResolvedValue({ data: {} })
  api.listerTousLesProjets.mockResolvedValue([exempleContrat('taches', 'projets_liste').results[0]])
  api.lireFicheLiee.mockResolvedValue({ data: {} })
})
afterEach(() => {
  vi.clearAllMocks()
  reinitialiserGestes()
})

describe('TCH84 — fiche d\'une tâche', () => {
  it('l\'étoile de la fiche envoie le numéro de la tâche, pas le texte de l\'adresse (400 sinon)', async () => {
    const user = userEvent.setup()
    monter({ id: String(tache.id) })
    await user.click(await screen.findByRole('checkbox', { name: 'Essentielle : Devis Settat' }))
    expect(api.marquerEssentiel).toHaveBeenCalledWith({ tache_id: tache.id, essentielle: false })
  })

  it('montre Quand · Échéance · Projet · Priorité · Essentielle · Notes · Check-list de la tâche lue', async () => {
    const user = userEvent.setup()
    monter()
    expect(await screen.findByRole('textbox', { name: 'Titre' })).toHaveValue('Devis Settat')
    expect(api.lireTache).toHaveBeenCalledWith(20)
    expect(screen.getByRole('button', { name: /Quand je la fais/ })).toHaveTextContent('Aujourd\'hui · 10:00')
    await user.click(screen.getByRole('button', { name: 'Échéance : jeu. 19' }))
    expect(screen.getByLabelText('Échéance')).toHaveValue('2026-11-19')
    expect(screen.getByRole('button', { name: /Projet/ })).toHaveTextContent('Ventes')
    await user.click(screen.getByRole('button', { name: 'Priorité : moyenne' }))
    expect(within(screen.getByRole('radiogroup', { name: 'Priorité' })).getByRole('radio', { name: 'Moyenne' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: 'Essentielle : Devis Settat' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('Appeler avant 11 h.')
    expect(screen.getByText('Prix')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Ajouter un point' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fait' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reporter à mer. 18' })).toBeInTheDocument()
  })

  it('passe visuelle n° 27/57 — Quand · Échéance · Projet · Priorité sont des PUCES (plus de formulaire en liste)', async () => {
    const user = userEvent.setup()
    const { container } = monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    const puces = container.querySelector('.puces.fiche-champs')
    expect([...puces.querySelectorAll('button.puce')].map((b) => b.textContent)).toEqual(
      ['Aujourd\'hui · 10:00', 'échéance jeu. 19', 'Ventes', 'Priorité moyenne'],
    )
    expect(within(puces).getByRole('button', { name: 'Projet : Ventes' })).toHaveAttribute('data-p', 'vert')
    expect(container.querySelector('.fiche-ligne')).toBeNull()
    expect(screen.queryByText('Quand je la fais')).toBeNull()
    // une priorité posée est MARQUÉE dans le choix qui s'ouvre sous la puce
    await user.click(within(puces).getByRole('button', { name: 'Priorité : moyenne' }))
    expect(screen.getByRole('radio', { name: 'Moyenne' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('radio', { name: 'Haute' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { priorite: 3, lock_version: 4 }, SOUS_LE_CHAMP))
  })

  it('passe visuelle n° 27 — sans échéance, sans projet, sans priorité : puces vides, aucun champ date nu', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, echeance: null, projet: null, priorite: 0 } })
    const { container } = monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    const vides = [...container.querySelectorAll('.fiche-champs .puce.vide')].map((b) => b.textContent)
    expect(vides).toEqual(['Échéance', 'Sans projet', 'Priorité'])
    expect(container.querySelector('input[type="date"]')).toBeNull()
  })

  it('passe visuelle n° 30/31 — UN seul titre ; ☆ et ⋯ dans l\'en-tête ; ⋯ = Abandonner · Supprimer', async () => {
    const user = userEvent.setup()
    api.trancherTache.mockResolvedValue({ data: { geste_id: 5 } })
    const onFermer = vi.fn()
    const { container } = monter({ onFermer })
    await screen.findByRole('textbox', { name: 'Titre' })
    // le titre ne s'écrit qu'une fois À L'ÉCRAN : celui de la barre est masqué (nom du dialogue gardé)
    expect(screen.getByRole('dialog', { name: 'Devis Settat' })).toBeInTheDocument()
    expect(container.querySelector('.fiche .feuille-entete .feuille-titre')).not.toBeNull()
    const actions = container.querySelector('.fiche-entete-actions')
    expect(within(actions).getByRole('checkbox', { name: 'Essentielle : Devis Settat' })).toBeInTheDocument()
    await user.click(within(actions).getByRole('button', { name: 'Actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Supprimer' }))
    expect(await screen.findByRole('alertdialog', { name: 'Supprimer « Devis Settat »' })).toBeInTheDocument()
    await user.click(within(actions).getByRole('button', { name: 'Actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Abandonner' }))
    await waitFor(() => expect(api.trancherTache).toHaveBeenCalledWith(20, { choix: 'abandonner', lock_version: 4 }))
    await waitFor(() => expect(onFermer).toHaveBeenCalled())
  })

  it('relecture adverse F4 n° 5 — Échap ferme le menu ⋯ de l\'en-tête, PAS la fiche', async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    const { container } = monter({ onFermer })
    await screen.findByRole('textbox', { name: 'Titre' })
    const actions = container.querySelector('.fiche-entete-actions')
    await user.click(within(actions).getByRole('button', { name: 'Actions' }))
    expect(await screen.findByRole('menuitem', { name: 'Abandonner' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'Abandonner' })).toBeNull())
    expect(onFermer).not.toHaveBeenCalled()
    // menu fermé : Échap ferme maintenant la fiche, comme avant
    await user.keyboard('{Escape}')
    expect(onFermer).toHaveBeenCalled()
  })

  it('passe visuelle n° 29/56 — « ✓ Fait » vert (bouton fait) ; « Plus » avec indice et chevron, nom lu « Plus »', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels: [] } }) // F5 : un rappel posé remplace l'indice
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    const fait = screen.getByRole('button', { name: 'Fait' })
    expect(fait).toHaveClass('bouton', 'fait')
    expect(fait).not.toHaveClass('plein')
    expect(fait.querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('button', { name: /^Reporter à/ })).toHaveClass('accent')
    const plus = screen.getByRole('button', { name: 'Plus' })
    expect(plus).toHaveTextContent('Répéter, durée, étiquettes, en attente de…')
    expect(screen.getByText('1/1')).toBeInTheDocument() // compte de la check-list
  })

  it('F5 — un rappel posé se lit sur la ligne « Plus » sans l\'ouvrir ; sans rappel, la ligne ne change pas', async () => {
    const rappel = { id: 31, ancre: '', decalage_jours: 0, statut: 'en_attente', jour: AUJOURDHUI, heure: '14:15' }
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels: [{ ...rappel, id: 32, jour: '2026-11-20', heure: '08:00' }, rappel] } })
    const { unmount } = monter()
    const plus = await screen.findByRole('button', { name: 'Plus' })
    await waitFor(() => expect(plus).toHaveTextContent('Rappel 14:15'))
    expect(plus).toHaveAccessibleDescription('Rappel 14:15 (+1)')
    unmount()
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels: [{ ...rappel, statut: 'envoye' }] } })
    monter()
    await screen.findByText('Encore 10 min')
    const sans = screen.getByRole('button', { name: 'Plus' })
    expect(sans).toHaveTextContent('Répéter, durée, étiquettes, en attente de…')
    expect(sans).not.toHaveAccessibleDescription()
  })

  it('T5 — « Connexion perdue » d\'un geste de check-list s\'efface au retour du réseau, ou au geste réussi suivant', async () => {
    api.retirerPoint.mockRejectedValue(new Error('Network Error'))
    const user = userEvent.setup()
    monter()
    const ajout = await screen.findByRole('textbox', { name: 'Ajouter un point' })
    const liste = ajout.closest('ul')
    const cocher = () => user.click(within(liste).getAllByRole('button', { name: /^Retirer le point/ })[0])
    await cocher()
    expect(await screen.findByText(/Connexion perdue/)).toBeInTheDocument()
    act(() => { window.dispatchEvent(new Event('online')) })
    expect(screen.queryByText(/Connexion perdue/)).toBeNull()

    await new Promise((r) => { queueMicrotask(r) })
    await cocher()
    expect(await screen.findByText(/Connexion perdue/)).toBeInTheDocument()
    api.retirerPoint.mockResolvedValue({ data: {} })
    await user.click(within(liste).getAllByRole('button', { name: /^Retirer le point/ })[0])
    await waitFor(() => expect(screen.queryByText(/Connexion perdue/)).toBeNull())
  })

  it('une tâche introuvable est dite, la fiche reste montée', async () => {
    api.lireTache.mockRejectedValue(erreurHttp(erreurs.introuvable, 404))
    const { container } = monter()
    expect(await screen.findByText('Introuvable.')).toBeInTheDocument()
    expect(container.querySelector('[data-fiche="20"]')).not.toBeNull()
  })

  it('Quand : « Demain » planifie avec le lock_version, l\'avertissement du serveur est dit, toast Annuler', async () => {
    const user = userEvent.setup()
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: /Quand je la fais/ }))
    await user.click(screen.getByRole('radio', { name: /Demain/ }))
    await waitFor(() => expect(api.planifierTache).toHaveBeenCalledTimes(1))
    expect(api.planifierTache).toHaveBeenCalledWith(20, expect.objectContaining({ jour_prevu: '2026-11-18', quelque_jour: false, lock_version: 4 }))
    expect(await screen.findByText('Prévue après l\'échéance.')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Prévue demain')
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(api.annulerGeste).toHaveBeenCalledWith(77))
  })

  it('une erreur du serveur s\'affiche SOUS le champ fautif', async () => {
    const user = userEvent.setup()
    api.planifierTache.mockRejectedValue(erreurHttp({ heure_debut: ['Une heure demande un jour prévu.'] }, 400))
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: /Quand je la fais/ }))
    await user.click(screen.getByRole('radio', { name: 'Sans jour' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Une heure demande un jour prévu.')
    expect(screen.getByRole('button', { name: /Quand je la fais/ }).getAttribute('aria-describedby')).toBe(alerte.id)
  })

  it('TT-74 : fermée par l\'ERP, la fiche dit pourquoi et propose « Rouvrir »', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, statut: 'annule', clos_par_erp: 'devis_refuse' } })
    const user = userEvent.setup()
    monter()
    expect(await screen.findByText('Close par l\'ERP : devis refusé')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Fait' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Rouvrir' }))
    expect(api.rouvrirTache).toHaveBeenCalledWith(20)
    await waitFor(() => expect(screen.queryByText(/Close par l'ERP/)).toBeNull())
  })

  it('F9 — abandonnée : la fiche le dit avec la date, « Reprendre » à la place de « Reporter » et « Fait »', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, statut: 'annule', clos_par_erp: '', annule_le: '2026-11-12T10:00:00+01:00' } })
    const user = userEvent.setup()
    monter()
    expect(await screen.findByText('Abandonnée le jeu. 12 nov.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Fait' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Reporter à/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Abandonner' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Reprendre' }))
    expect(api.rouvrirTache).toHaveBeenCalledWith(20)
  })

  it('Fait : la tâche est terminée, le bouton devient « Rouvrir », toast « Faite · Annuler »', async () => {
    const user = userEvent.setup()
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: 'Fait' }))
    expect(await screen.findByRole('button', { name: 'Rouvrir' })).toBeInTheDocument()
    expect(api.terminerTache).toHaveBeenCalledWith(20, {})
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Faite')
    await user.click(screen.getByRole('button', { name: 'Rouvrir' }))
    await waitFor(() => expect(api.rouvrirTache).toHaveBeenCalledWith(20))
  })

  it('conflit entre deux appareils : la saisie reste, « Prendre l\'autre » adopte l\'autre tâche sans la vider', async () => {
    const user = userEvent.setup()
    api.modifierTache.mockRejectedValueOnce(erreurHttp(erreurs.conflit_version, 409))
    monter()
    const champ = await screen.findByRole('textbox', { name: 'Notes' })
    await user.clear(champ)
    await user.type(champ, 'Rappeler Karim avant 9 h')
    await user.tab()
    expect(await screen.findByRole('group', { name: 'Conflit entre appareils' })).toBeInTheDocument()
    // F2 acceptation (P144.1) — l'heure vient de la réponse 409 (`actuel.updated_at` = 10:42), jamais de l'horloge
    expect(screen.getByRole('group', { name: 'Conflit entre appareils' })).toHaveTextContent('Modifiée sur ton autre appareil à 10:42')
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('Rappeler Karim avant 9 h')
    await user.click(screen.getByRole('button', { name: 'Prendre l\'autre' }))
    expect(screen.queryByRole('group', { name: 'Conflit entre appareils' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('Rappeler Karim avant 9 h')
    expect(api.modifierTache).toHaveBeenCalledTimes(1)
  })

  it('conflit : « Garder la mienne » renvoie la saisie avec la version de l\'autre', async () => {
    const user = userEvent.setup()
    api.modifierTache.mockRejectedValueOnce(erreurHttp(erreurs.conflit_version, 409))
    monter()
    const champ = await screen.findByRole('textbox', { name: 'Notes' })
    await user.clear(champ)
    await user.type(champ, 'Ma version')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Garder la mienne' }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledTimes(2))
    expect(api.modifierTache).toHaveBeenLastCalledWith(20, { notes: 'Ma version', lock_version: erreurs.conflit_version.lock_version })
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Conflit entre appareils' })).toBeNull())
  })

  describe('R2-044 — enregistrement continu des notes et du titre', () => {
    beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
    afterEach(() => { vi.useRealTimers() })

    it('les notes partent ~1 s après la dernière frappe, sans quitter le champ, une seule fois', async () => {
      monter()
      const champ = await screen.findByRole('textbox', { name: 'Notes' })
      fireEvent.change(champ, { target: { value: 'Appeler' } })
      await act(async () => { vi.advanceTimersByTime(500) })
      fireEvent.change(champ, { target: { value: 'Appeler Karim' } })
      await act(async () => { vi.advanceTimersByTime(900) })
      expect(api.modifierTache).not.toHaveBeenCalled()
      await act(async () => { vi.advanceTimersByTime(200) })
      expect(api.modifierTache).toHaveBeenCalledTimes(1)
      expect(api.modifierTache).toHaveBeenCalledWith(20, { notes: 'Appeler Karim', lock_version: 4 })
    })

    it('la frappe continue pendant l\'envoi : rien n\'est perdu, la suite part avec le verrou rendu (jamais un 409 de soi-même)', async () => {
      let rendre
      api.modifierTache.mockImplementationOnce(() => new Promise((ok) => { rendre = ok }))
      api.modifierTache.mockResolvedValueOnce({ data: { ...ecrite, tache: { ...(ecrite.tache ?? ecrite), notes: 'abc def', lock_version: 10 } } })
      monter()
      const champ = await screen.findByRole('textbox', { name: 'Notes' })
      fireEvent.change(champ, { target: { value: 'abc' } })
      await act(async () => { vi.advanceTimersByTime(1100) })
      expect(api.modifierTache).toHaveBeenCalledTimes(1)
      fireEvent.change(champ, { target: { value: 'abc def' } })
      await act(async () => { vi.advanceTimersByTime(1100) })
      expect(api.modifierTache).toHaveBeenCalledTimes(1) // la 2e attend la 1re
      await act(async () => { rendre({ data: { ...ecrite, tache: { ...(ecrite.tache ?? ecrite), notes: 'abc', lock_version: 9 } } }) })
      await waitFor(() => expect(api.modifierTache).toHaveBeenCalledTimes(2))
      expect(api.modifierTache).toHaveBeenLastCalledWith(20, { notes: 'abc def', lock_version: 9 })
      expect(champ).toHaveValue('abc def')
    })

    it('la page passe en arrière-plan : la frappe part tout de suite, par un envoi qui survit à la page (R4-23)', async () => {
      const envoi = vi.spyOn(window, 'fetch').mockResolvedValue({
        ok: true, json: async () => ({ ...ecrite, tache: { ...ecrite.tache, titre: 'Devis Settat signé', lock_version: 5 } }),
      })
      monter()
      const champ = await screen.findByRole('textbox', { name: 'Titre' })
      fireEvent.change(champ, { target: { value: 'Devis Settat signé' } })
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      act(() => { document.dispatchEvent(new Event('visibilitychange')) })
      expect(envoi).toHaveBeenCalledTimes(1)
      const [adresse, options] = envoi.mock.calls[0]
      expect(adresse).toBe('/api/django/taches/taches/20/')
      expect(options).toMatchObject({ method: 'PATCH', keepalive: true, credentials: 'include' })
      expect(JSON.parse(options.body)).toEqual({ titre: 'Devis Settat signé', lock_version: 4 })
      // la page revient : la réponse a rendu le verrou, la frappe suivante part avec lui (jamais un 409 de soi-même)
      await act(async () => {})
      fireEvent.change(champ, { target: { value: 'Devis Settat signé et envoyé' } })
      await act(async () => { vi.advanceTimersByTime(1100) })
      await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { titre: 'Devis Settat signé et envoyé', lock_version: 5 }))
      expect(api.modifierTache).toHaveBeenCalledTimes(1)
    })

    describe('R4-23 — une note tapée juste avant que la page s\'en aille n\'est jamais perdue', () => {
      afterEach(() => { window.localStorage.clear() })

      it('rechargement 200 ms après la frappe (`pagehide`) : notes ET titre partent en UN envoi keepalive, avec le verrou courant', async () => {
        const envoi = vi.spyOn(window, 'fetch').mockResolvedValue({ ok: true, json: async () => ecrite })
        monter()
        const notes = await screen.findByRole('textbox', { name: 'Notes' })
        fireEvent.change(screen.getByRole('textbox', { name: 'Titre' }), { target: { value: 'Devis Settat v2' } })
        fireEvent.change(notes, { target: { value: 'Recharge 200' } })
        await act(async () => { vi.advanceTimersByTime(200) })
        act(() => { window.dispatchEvent(new Event('pagehide')) })
        expect(envoi).toHaveBeenCalledTimes(1)
        expect(JSON.parse(envoi.mock.calls[0][1].body)).toEqual({ titre: 'Devis Settat v2', notes: 'Recharge 200', lock_version: 4 })
        // aucun second envoi par le chemin ordinaire (il partirait avec le même verrou : 409)
        await act(async () => { vi.advanceTimersByTime(1500) })
        expect(api.modifierTache).not.toHaveBeenCalled()
      })

      it('l\'envoi n\'a pas pu partir : la note revient à la réouverture de la fiche, « Note non enregistrée reprise », et part', async () => {
        vi.spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
        const premier = monter()
        const notes = await screen.findByRole('textbox', { name: 'Notes' })
        fireEvent.change(notes, { target: { value: 'Note de la dernière seconde' } })
        act(() => { window.dispatchEvent(new Event('pagehide')) })
        await act(async () => {})
        premier.unmount()
        api.modifierTache.mockClear()
        // la page rechargée : la fiche relit la tâche (sans la note) et reprend le brouillon
        monter()
        await waitFor(() => expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('Note de la dernière seconde'))
        expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Note non enregistrée reprise')
        await act(async () => { vi.advanceTimersByTime(1100) })
        await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { notes: 'Note de la dernière seconde', lock_version: 4 }))
      })

      it('l\'envoi était arrivé (le serveur a déjà la note) : rien n\'est repris ni dit, le brouillon s\'efface', async () => {
        vi.spyOn(window, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
        const premier = monter()
        fireEvent.change(await screen.findByRole('textbox', { name: 'Notes' }), { target: { value: 'Arrivée quand même' } })
        act(() => { window.dispatchEvent(new Event('pagehide')) })
        await act(async () => {})
        premier.unmount()
        api.lireTache.mockResolvedValue({ data: { ...tache, notes: 'Arrivée quand même', lock_version: 5 } })
        monter()
        await waitFor(() => expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('Arrivée quand même'))
        await act(async () => { vi.advanceTimersByTime(1500) })
        expect(screen.queryByText('Note non enregistrée reprise')).toBeNull()
        expect(api.modifierTache).not.toHaveBeenCalled()
        expect(Object.keys(window.localStorage).filter((c) => c.startsWith('taches:fiche:'))).toEqual([])
      })
    })

    it('fiche fermée avant la pause : la frappe part quand même pour cette tâche', async () => {
      const { unmount } = monter()
      const champ = await screen.findByRole('textbox', { name: 'Notes' })
      fireEvent.change(champ, { target: { value: 'Note de dernière seconde' } })
      unmount()
      await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { notes: 'Note de dernière seconde', lock_version: 4 }))
    })

    it('409 pendant l\'enregistrement continu : la frappe reste, plus d\'envoi jusqu\'au choix ; « Garder la mienne » envoie le texte d\'aujourd\'hui', async () => {
      api.modifierTache.mockRejectedValueOnce(erreurHttp(erreurs.conflit_version, 409))
      monter()
      const champ = await screen.findByRole('textbox', { name: 'Notes' })
      fireEvent.change(champ, { target: { value: 'v1' } })
      await act(async () => { vi.advanceTimersByTime(1100) })
      expect(await screen.findByRole('group', { name: 'Conflit entre appareils' })).toBeInTheDocument()
      fireEvent.change(champ, { target: { value: 'v1 et v2' } })
      await act(async () => { vi.advanceTimersByTime(1100) })
      expect(api.modifierTache).toHaveBeenCalledTimes(1)
      expect(champ).toHaveValue('v1 et v2')
      fireEvent.click(screen.getByRole('button', { name: 'Garder la mienne' }))
      await waitFor(() => expect(api.modifierTache).toHaveBeenCalledTimes(2))
      expect(api.modifierTache).toHaveBeenLastCalledWith(20, { notes: 'v1 et v2', lock_version: erreurs.conflit_version.lock_version })
    })
  })

  it('ouverte par un rappel envoyé : Encore 10 min · Encore 1 h · Demain 9 h', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels: [{ id: 31, jour: AUJOURDHUI, heure: '09:45', ancre: '', decalage_jours: 0, statut: 'envoye' }] } })
    monter()
    await screen.findByRole('button', { name: 'Encore 10 min' })
    expect(screen.getByRole('button', { name: 'Demain 9 h' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Ce rappel vient de sonner' })).toHaveTextContent('Rappel · 09:45')
    await user.click(screen.getByRole('button', { name: 'Encore 1 h' }))
    await waitFor(() => expect(api.repeterRappel).toHaveBeenCalledWith(31, { dans_minutes: 60 }))
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Rappel dans 1 h')
  })

  it('deux rappels ont sonné : la fiche parle du dernier', async () => {
    const r = { ancre: '', decalage_jours: 0, statut: 'envoye' }
    api.lireTache.mockResolvedValue({ data: { ...tache, rappels: [
      { ...r, id: 30, jour: '2020-01-02', heure: '18:00' }, { ...r, id: 31, jour: AUJOURDHUI, heure: '09:45' }] } })
    monter()
    expect(await screen.findByRole('group', { name: 'Ce rappel vient de sonner' })).toHaveTextContent('Rappel · 09:45')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Encore 10 min' }))
    await waitFor(() => expect(api.repeterRappel).toHaveBeenCalledWith(31, { dans_minutes: 10 }))
  })

  it('une tâche faite n\'offre plus de faire resonner son rappel', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, statut: 'fait', rappels: [{ id: 31, jour: AUJOURDHUI, heure: '09:45', ancre: '', decalage_jours: 0, statut: 'envoye' }] } })
    monter()
    await screen.findByRole('button', { name: 'Rouvrir' })
    expect(screen.queryByRole('button', { name: 'Encore 10 min' })).toBeNull()
  })

  it('une tâche sans rappel envoyé n\'a pas la rangée « Encore »', async () => {
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    expect(screen.queryByRole('button', { name: 'Encore 10 min' })).toBeNull()
  })

  it('R2-045 — le champ Notes invite : « Ajouter une note… », nommé « Notes », une ligne quand il est vide', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, notes: '' } })
    monter()
    const notes = await screen.findByRole('textbox', { name: 'Notes' })
    expect(notes).toHaveAttribute('placeholder', 'Ajouter une note…')
    expect(notes).toHaveAttribute('aria-label', 'Notes')
    expect(notes).toHaveAttribute('rows', '1')
    fireEvent.change(notes, { target: { value: 'Ligne 1\nLigne 2\nLigne 3' } })
    expect(notes).toHaveAttribute('rows', '3')
  })

  it('états extrêmes — un titre de 280 caractères se lit en entier : le champ grandit, une ligne collée reste une ligne, Entrée enregistre', async () => {
    const long = 'Relancer le client de Settat '.repeat(10).slice(0, 280)
    api.lireTache.mockResolvedValue({ data: { ...tache, titre: long } })
    const hauteur = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(224)
    try {
      monter()
      const champ = await screen.findByRole('textbox', { name: 'Titre' })
      await waitFor(() => expect(champ).toHaveValue(long))
      expect(champ.tagName).toBe('TEXTAREA')
      expect(champ).toHaveStyle({ height: '224px' })
      fireEvent.change(champ, { target: { value: 'Une\nphrase' } })
      expect(champ).toHaveValue('Une phrase')
      champ.focus()
      fireEvent.keyDown(champ, { key: 'Enter' })
      expect(champ).not.toHaveFocus()
      await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { titre: 'Une phrase', lock_version: 4 }))
    } finally {
      hauteur.mockRestore()
    }
  })

  it('R2-021b — `section="decouper"` : « Plus » est déplié et le curseur est dans « Découper en sous-tâches »', async () => {
    monter({ section: 'decouper' })
    const champ = await screen.findByRole('textbox', { name: 'Découper en sous-tâches' })
    await waitFor(() => expect(champ).toHaveFocus())
    expect(screen.getByRole('button', { name: 'Plus' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('R2-025b — `focus="titre"` met le curseur dans le titre ; `focus="heure"` ouvre Quand sur le champ Heure', async () => {
    const { unmount } = monter({ focus: 'titre' })
    const titre = await screen.findByRole('textbox', { name: 'Titre' })
    await waitFor(() => expect(titre).toHaveFocus())
    unmount()
    monter({ focus: 'heure' })
    await screen.findByRole('textbox', { name: 'Titre' })
    await waitFor(() => expect(screen.getByLabelText('Heure')).toHaveFocus())
    expect(screen.getByRole('button', { name: /Quand je la fais/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('R2-021b/025b — `useOuvrirFiche()(id, { section, focus })` pose `?tache=…&section=…` ou `&focus=…`', () => {
    let ouvrir
    let lieu
    function Ecran() { ouvrir = useOuvrirFiche(); lieu = useLocation(); return null }
    render(<MemoryRouter initialEntries={['/taches/aujourdhui']}><Ecran /></MemoryRouter>)
    act(() => { ouvrir(12, { section: 'decouper' }) })
    expect(new URLSearchParams(lieu.search).toString()).toBe('tache=12&section=decouper')
    act(() => { ouvrir(13, { focus: 'heure' }) })
    expect(new URLSearchParams(lieu.search).toString()).toBe('tache=13&focus=heure')
    act(() => { ouvrir(14) })
    expect(new URLSearchParams(lieu.search).toString()).toBe('tache=14')
  })

  it('R2-042 — taper une échéance : rien ne part pendant la frappe, la date entière part à la sortie du champ', async () => {
    const user = userEvent.setup()
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: 'Échéance : jeu. 19' }))
    const champ = screen.getByLabelText('Échéance')
    // le champ date rend une date « valide » dès le 1er chiffre de l'année : 0002-11-27, 0020-…, 0202-…, 2026-11-27
    for (const v of ['0002-11-27', '0020-11-27', '0202-11-27', '2026-11-27']) fireEvent.change(champ, { target: { value: v } })
    expect(api.modifierTache).not.toHaveBeenCalled()
    fireEvent.blur(champ)
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledTimes(1))
    expect(api.modifierTache).toHaveBeenCalledWith(20, { echeance: '2026-11-27', lock_version: 4 }, SOUS_LE_CHAMP)
  })

  it('R3-060 — « 16:30 » tapé puis Échap : l\'heure part au serveur, la fiche se ferme ; rien n\'est perdu en silence', async () => {
    const user = userEvent.setup()
    function Hote() {
      const [ouverte, setOuverte] = useState(true)
      return ouverte ? <Fiche id={20} aujourdhui={AUJOURDHUI} onFermer={() => setOuverte(false)} /> : <p>fiche fermée</p>
    }
    render(<div className="tch"><Hote /><ZoneAnnonces /></div>)
    await user.click(await screen.findByRole('button', { name: /Quand je la fais/ }))
    const champ = screen.getByLabelText('Heure')
    act(() => { champ.focus() })
    fireEvent.change(champ, { target: { value: '16:30' } })
    await user.keyboard('{Escape}')
    expect(screen.getByText('fiche fermée')).toBeInTheDocument()
    await waitFor(() => expect(api.planifierTache).toHaveBeenCalledTimes(1))
    expect(api.planifierTache).toHaveBeenCalledWith(20, expect.objectContaining({ jour_prevu: '2026-11-17', heure_debut: '16:30', lock_version: 4 }))
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Prévue')
  })

  it('R3-060 — fiche démontée sans Échap (retour arrière, autre écran) avec une heure ou une échéance tapées : elles partent', async () => {
    const user = userEvent.setup()
    const premier = monter()
    await user.click(await screen.findByRole('button', { name: /Quand je la fais/ }))
    fireEvent.change(screen.getByLabelText('Heure'), { target: { value: '16:30' } })
    premier.unmount()
    await waitFor(() => expect(api.planifierTache).toHaveBeenCalledWith(20, expect.objectContaining({ heure_debut: '16:30' })))
    const second = monter()
    await user.click(await screen.findByRole('button', { name: 'Échéance : jeu. 19' }))
    fireEvent.change(screen.getByLabelText('Échéance'), { target: { value: '2026-11-27' } })
    second.unmount()
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { echeance: '2026-11-27', lock_version: 4 }))
    expect(api.modifierTache).toHaveBeenCalledTimes(1)
  })

  it('R2-042 — une année partielle n\'est jamais envoyée : « Date incomplète. » sous le champ', async () => {
    const user = userEvent.setup()
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: 'Échéance : jeu. 19' }))
    const champ = screen.getByLabelText('Échéance')
    fireEvent.change(champ, { target: { value: '0202-11-27' } })
    fireEvent.blur(champ)
    expect(await screen.findByText('Date incomplète.')).toBeInTheDocument()
    expect(api.modifierTache).not.toHaveBeenCalled()
  })

  it('R2-042 — raccourcis Demain · Vendredi · Fin de mois · Aucune ; le message du serveur est traduit, jamais « YYYY-MM-DD »', async () => {
    const user = userEvent.setup()
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: 'Échéance : jeu. 19' }))
    const raccourcis = screen.getByRole('radiogroup', { name: "Choisir l'échéance" })
    expect(within(raccourcis).getAllByRole('radio').map((r) => r.querySelector('b').textContent))
      .toEqual(['Demain', 'Vendredi', 'Fin de mois', 'Aucune'])
    await user.click(within(raccourcis).getByRole('radio', { name: /^Vendredi/ }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenCalledWith(20, { echeance: '2026-11-20', lock_version: 4 }, SOUS_LE_CHAMP))
    await user.click(within(raccourcis).getByRole('radio', { name: /^Fin de mois/ }))
    await waitFor(() => expect(api.modifierTache).toHaveBeenLastCalledWith(20, { echeance: '2026-11-30', lock_version: 4 }, SOUS_LE_CHAMP))
    api.modifierTache.mockRejectedValueOnce(erreurHttp({ echeance: ['Date has wrong format. Use one of these formats instead: YYYY-MM-DD.'] }, 400))
    await user.click(within(raccourcis).getByRole('radio', { name: /^Demain/ }))
    expect(await screen.findByText('Date incomplète.')).toBeInTheDocument()
    expect(screen.queryByText(/YYYY/)).toBeNull()
  })

  it('R2-040 — chaque écriture réussie (Fait, Quand) et la fermeture préviennent les écrans : `taqinor:taches:ecrite`', async () => {
    const user = userEvent.setup()
    const recu = vi.fn()
    window.addEventListener('taqinor:taches:ecrite', recu)
    try {
      const { unmount } = monter()
      await screen.findByRole('textbox', { name: 'Titre' })
      expect(recu).not.toHaveBeenCalled() // une simple lecture ne dérange personne
      await user.click(screen.getByRole('button', { name: 'Fait' }))
      await waitFor(() => expect(recu).toHaveBeenCalledTimes(1))
      expect(recu.mock.calls[0][0].detail.tache).toEqual(recurrente.tache ?? recurrente)
      await user.click(screen.getByRole('button', { name: /Quand je la fais/ }))
      await user.click(screen.getByRole('radio', { name: /Demain/ }))
      await waitFor(() => expect(recu).toHaveBeenCalledTimes(2))
      unmount()
      expect(recu).toHaveBeenCalledTimes(3)
    } finally {
      window.removeEventListener('taqinor:taches:ecrite', recu)
    }
  })

  it('R2-040 — `useApresCreation` relit l\'écran après une création ET après une écriture de la fiche', () => {
    const rappel = vi.fn()
    function Ecran() { useApresCreation(rappel); return null }
    render(<Ecran />)
    act(() => { window.dispatchEvent(new CustomEvent(EVENEMENT_CREEES, { detail: { creees: [] } })) })
    act(() => { window.dispatchEvent(new CustomEvent(EVENEMENT_ECRITE, { detail: { tache: { id: 20 } } })) })
    expect(rappel).toHaveBeenCalledTimes(2)
    expect(rappel.mock.calls[1][0]).toEqual({ tache: { id: 20 } })
  })

  it('check-list : « Ajouter un point » écrit au serveur, le point apparaît sans relire la tâche', async () => {
    const user = userEvent.setup()
    api.ajouterPoint.mockResolvedValue({ data: { id: 72, libelle: 'Devis signé', fait: false, rang: 2048 } })
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.type(screen.getByRole('textbox', { name: 'Ajouter un point' }), 'Devis signé{Enter}')
    expect(await screen.findByText('Devis signé')).toBeInTheDocument()
    expect(api.ajouterPoint).toHaveBeenCalledWith({ tache_id: 20, libelle: 'Devis signé' })
    expect(api.lireTache).toHaveBeenCalledTimes(1)
  })
})

describe('R3-061 — la fiche s\'ouvre tout de suite sur ce que la ligne sait déjà', () => {
  const item = exempleContrat('taches', 'item')
  /** `lireTache` retenue par une PORTE : la réponse n'arrive que quand le test la lâche. */
  const retenirLecture = (reponse = tache) => {
    let lacher
    api.lireTache.mockImplementation(() => new Promise((ok) => { lacher = () => ok({ data: reponse }) }))
    return () => act(async () => { lacher() })
  }
  afterEach(() => { oublierApercus() })

  it('avant la réponse du serveur : titre, Quand, projet, priorité et ★ sont là ; notes et check-list réservent leur place', async () => {
    retenirApercu(item)
    const lacher = retenirLecture()
    const { container } = monter()
    // à la PREMIÈRE image, sans attendre : rien ne dit « Chargement… »
    expect(screen.getByRole('textbox', { name: 'Titre' })).toHaveValue('Devis Settat')
    expect(screen.getByRole('dialog', { name: 'Devis Settat' })).toBeInTheDocument()
    expect(screen.queryByText('Chargement…')).toBeNull()
    expect(screen.getByRole('button', { name: /Quand je la fais/ })).toHaveTextContent('Aujourd\'hui · 10:00')
    expect(screen.getByRole('button', { name: 'Projet : Ventes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Priorité : moyenne' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Essentielle : Devis Settat' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Fait' })).toBeInTheDocument()
    // les blocs qui arrivent ont leur squelette (la hauteur est réservée), aucun champ Notes vide qu'on écraserait
    expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull()
    expect(container.querySelector('.fiche-section [data-squelette="notes"]')).not.toBeNull()
    expect(container.querySelector('[data-squelette="checklist"]')).not.toBeNull()
    await lacher()
    expect(await screen.findByRole('textbox', { name: 'Notes' })).toHaveValue('Appeler avant 11 h.')
    expect(container.querySelector('[data-squelette]')).toBeNull()
    expect(screen.getByText('Prix')).toBeInTheDocument()
  })

  it('modifiable tout de suite (la version est connue) ; une lecture qui revient APRÈS une écriture ne la défait pas', async () => {
    const user = userEvent.setup()
    retenirApercu(item)
    const lacher = retenirLecture({ ...tache, jour_prevu: '2026-11-17' })
    api.planifierTache.mockResolvedValue({ data: { ...ecrite, tache: { ...(ecrite.tache ?? ecrite), jour_prevu: '2026-11-18', heure_debut: null, lock_version: 5 } } })
    monter()
    await user.click(screen.getByRole('button', { name: /Quand je la fais/ }))
    await user.click(screen.getByRole('radio', { name: /Demain/ }))
    await waitFor(() => expect(api.planifierTache).toHaveBeenCalledWith(20, expect.objectContaining({ jour_prevu: '2026-11-18', lock_version: 4 })))
    await waitFor(() => expect(screen.getByRole('button', { name: /Quand je la fais/ })).toHaveTextContent('Demain'))
    await lacher() // la lecture lancée à l'ouverture (version 4) arrive après l'écriture (version 5)
    expect(screen.getByRole('button', { name: /Quand je la fais/ })).toHaveTextContent('Demain')
  })

  it('TT-47 — l\'objet lié se voit et s\'ouvre en haut de la fiche, sans toucher « Plus »', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, lien: { etat: 'ok', libelle: 'Mehdi Idrissi', url: '/crm/leads/2398' } } })
    monter()
    const lien = await screen.findByRole('link', { name: 'Lié à : Mehdi Idrissi' })
    expect(lien).toHaveAttribute('href', '/crm/leads/2398')
    // en haut : avant les champs de la tâche
    expect(lien.compareDocumentPosition(screen.getByRole('button', { name: /Quand je la fais/ }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('button', { name: 'Plus' })).toHaveAttribute('aria-expanded', 'false')
  })

  it.each([['introuvable', 'Élément introuvable ou hors de ta portée'], ['efface', 'Lead effacé']])(
    'TT-47 — lien %s : « %s » en haut, rien à ouvrir',
    async (etat, message) => {
      api.lireTache.mockResolvedValue({ data: { ...tache, lien: { etat } } })
      monter()
      expect(await screen.findByText(message)).toBeInTheDocument()
      expect(document.querySelector('.fiche-lien a, .fiche-lien button')).toBeNull()
    },
  )

  it('TT-76 — liée à un lead : « Appeler » sous le lien, sans quitter la tâche', async () => {
    api.lireTache.mockResolvedValue({ data: { ...tache, lien: { cible: 'crm.lead', id: 9, etat: 'ok', libelle: 'Mehdi Idrissi', url: '/crm/leads?lead=9' } } })
    api.lireFicheLiee.mockResolvedValue({ data: { id: 9, telephone: '0661000001' } })
    monter()
    expect(await screen.findByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:0661000001')
    expect(api.lireFicheLiee).toHaveBeenCalledWith('crm.lead', 9)
  })

  it('sans aperçu (lien direct, rappel) : un squelette de fiche, pas une petite feuille « Chargement… » qui saute', () => {
    retenirLecture()
    const { container } = monter()
    expect(screen.queryByText('Chargement…')).toBeNull()
    expect(screen.getByText('Chargement de la tâche')).toHaveAttribute('role', 'status')
    expect(container.querySelector('[data-squelette="titre"]')).not.toBeNull()
  })

  it('le registre ne sert jamais la tâche d\'un autre compte : vidé à la déconnexion', () => {
    retenirApercu(item)
    expect(apercu(20)).toMatchObject({ titre: 'Devis Settat' })
    act(() => { window.dispatchEvent(new Event('taqinor:auth-logout')) })
    expect(apercu(20)).toBeNull()
    retenirLecture()
    monter()
    expect(screen.queryByRole('textbox', { name: 'Titre' })).toBeNull()
  })

  it('une activité de l\'ERP n\'est jamais retenue (même identifiant, autre objet)', () => {
    retenirApercu({ ...item, type: 'activite', titre: 'Rappeler Karim' })
    expect(apercu(20)).toBeNull()
  })
})

describe('Couture r2 — un nom de projet refusé se dit SOUS le champ Projet, sans toast global en double', () => {
  it('Créer « … » depuis la fiche : creerProjet porte erreurSousLeChamp, le refus s\'affiche dans la fiche', async () => {
    api.creerProjet.mockRejectedValue(erreurHttp({ nom: ['Ce nom est trop long.'] }, 400))
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByRole('button', { name: /Projet/ }))
    await user.type(await screen.findByRole('combobox', { name: 'Chercher un projet' }), 'Chantier')
    await user.click(await screen.findByRole('option', { name: 'Créer « Chantier »' }))
    expect(api.creerProjet).toHaveBeenCalledWith({ nom: 'Chantier' }, { erreurSousLeChamp: true })
    expect(await screen.findByText('Ce nom est trop long.')).toBeInTheDocument()
  })
})

describe('TT-44 — « Reporter » mène au jour travaillé servi, le même que les autres voies', () => {
  const VENDREDI = '2026-11-20'
  const duVendredi = { ...tache, jour_prevu: VENDREDI, echeance: null, prochain_jour_ouvre: '2026-11-23' }
  const reportee = {
    ...ecrite,
    tache: { ...(ecrite.tache ?? ecrite), jour_prevu: '2026-11-23', lock_version: 5 },
    avertissements: [{ code: 'jour_non_travaille', message: 'Demain n\'est pas un jour travaillé.' }],
    geste_id: 91,
  }

  it('un vendredi, le pied et la tuile du sélecteur disent lundi, et c\'est lundi qui part', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: duVendredi })
    api.planifierTache.mockResolvedValue({ data: reportee })
    monter({ aujourdhui: VENDREDI })
    const pied = await screen.findByRole('button', { name: 'Reporter à lun. 23' })
    await user.click(screen.getByRole('button', { name: /Quand je la fais/ }))
    expect(screen.getByRole('radio', { name: /Reporter à lun\. 23/ })).toBeInTheDocument()
    await user.click(pied)
    await waitFor(() => expect(api.planifierTache).toHaveBeenCalledWith(20, expect.objectContaining({ jour_prevu: '2026-11-23' })))
  })

  it('après « Annuler » le report, la phrase du jour non travaillé n\'est plus là', async () => {
    const user = userEvent.setup()
    api.lireTache.mockResolvedValue({ data: duVendredi })
    api.planifierTache.mockResolvedValue({ data: reportee })
    monter({ aujourdhui: VENDREDI })
    await user.click(await screen.findByRole('button', { name: 'Reporter à lun. 23' }))
    expect(await screen.findByText('Demain n\'est pas un jour travaillé.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByText('Demain n\'est pas un jour travaillé.')).not.toBeInTheDocument())
  })

  it('sans le jour servi (lecture ancienne), aucun « Reporter » inventé', async () => {
    const { prochain_jour_ouvre: _absent, ...ancienne } = duVendredi
    api.lireTache.mockResolvedValue({ data: ancienne })
    monter({ aujourdhui: VENDREDI })
    await screen.findByRole('textbox', { name: 'Ajouter un point' })
    expect(screen.queryByRole('button', { name: /^Reporter à/ })).not.toBeInTheDocument()
  })

  it('C16 — une tâche faite n\'offre plus « Reporter » sur sa fiche', async () => {
    api.lireTache.mockResolvedValue({ data: { ...duVendredi, statut: 'fait' } })
    monter({ aujourdhui: VENDREDI })
    await screen.findByRole('button', { name: 'Rouvrir' })
    expect(screen.queryByRole('button', { name: /^Reporter à/ })).toBeNull()
  })
})

const coupure = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })

describe('TT-58 — cocher quand le réseau manque, depuis la fiche', () => {
  let file
  beforeEach(() => {
    file = creerFile({ store: memoryStore() })
    remplacerFile(file)
    definirCompteFile(42, 7)
  })
  afterEach(() => { remplacerFile(null); definirCompteFile(null) })

  const cocher = async () => {
    const user = userEvent.setup()
    monter()
    await screen.findByRole('textbox', { name: 'Titre' })
    await user.click(screen.getByRole('button', { name: 'Fait' }))
  }

  it('la coche part dans la file, la tâche est montrée faite, un seul message ; rejeu : une seule requête', async () => {
    api.terminerTache.mockRejectedValueOnce(coupure())
    await cocher()
    await waitFor(async () => expect(await file.pending()).toHaveLength(1))
    expect(await screen.findByRole('button', { name: 'Rouvrir' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Partira dès le retour du réseau')
    expect(api.terminerTache.mock.calls[0][2]).toEqual({ suppressErrorToast: true })

    api.terminerTache.mockClear()
    await rejouerFile(file)
    await rejouerFile(file)
    expect(api.terminerTache).toHaveBeenCalledTimes(1)
    expect(await file.pending()).toHaveLength(0)
  })

  it('un refus du serveur garde son message et rien n\'est mis en file', async () => {
    const toasts = vi.spyOn(toast, 'toastError')
    api.terminerTache.mockRejectedValueOnce(erreurHttp({ detail: 'Refusé par le serveur.' }, 403))
    await cocher()
    await waitFor(() => expect(toasts).toHaveBeenCalledWith('Refusé par le serveur.'))
    expect(await file.pending()).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Fait' })).toBeInTheDocument()
    toasts.mockRestore()
  })
})

describe('la fiche ouverte ou touchée sans réseau', () => {
  let file
  const reseau = (valeur) => {
    Object.defineProperty(window.navigator, 'onLine', { value: valeur, configurable: true })
    act(() => { window.dispatchEvent(new Event(valeur ? 'online' : 'offline')) })
  }
  const coupe = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
  const ligne = {
    type: 'tache', id: 20, titre: 'Devis Settat', statut: 'a_faire', jour_prevu: AUJOURDHUI, moment: '', heure_debut: null,
    echeance: null, priorite: 0, essentielle: false, projet: null, lien: null, lock_version: 3, checklist: null,
  }
  beforeEach(() => {
    oublierApercus()
    file = creerFile({ store: memoryStore() })
    remplacerFile(file)
    definirCompteFile(42, 7)
    retenirApercu(ligne)
    reseau(false)
  })
  afterEach(() => { reseau(true); remplacerFile(null); definirCompteFile(null); oublierApercus() })

  it('dit d\'une phrase calme ce qui manque, jamais « Connexion perdue » en rouge, et se lit seule au retour', async () => {
    api.lireTache.mockRejectedValueOnce(coupe())
    monter()
    expect(await screen.findByText('Hors ligne : ses notes et sa check-list s\'afficheront au retour du réseau.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/Connexion perdue/)).toBeNull()
    reseau(true)
    expect(await screen.findByRole('textbox', { name: 'Notes' })).toHaveValue('Appeler avant 11 h.')
    expect(screen.queryByText(/s'afficheront au retour/)).toBeNull()
  })

  it('PT-19 — notes et check-list gardées sur l\'appareil : elles se lisent sans réseau, et un point s\'y coche', async () => {
    const store = { getState: () => ({ auth: { user: { id: 42, company_id: 7 } } }), subscribe: () => () => {}, dispatch: () => {} }
    retenirDetail(42, 7, { id: 20, notes: 'Code du portail 4512', elements_checklist: [{ id: 1, libelle: 'Harnais', fait: true }, { id: 2, libelle: 'Échelle', fait: false }] }, new Date('2026-11-17T09:12:00Z'))
    api.lireTache.mockRejectedValue(coupe())
    render(<ReactReduxContext.Provider value={{ store }}><div className="tch"><Fiche id={20} aujourdhui={AUJOURDHUI} onFermer={() => {}} /><ZoneAnnonces /></div></ReactReduxContext.Provider>)
    expect(await screen.findByText('Hors ligne : notes et check-list lues à 09:12.')).toBeInTheDocument()
    expect(screen.getByText('Code du portail 4512')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'Ajouter un point' })).toBeNull()
    expect(screen.getByText('1/2')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Fait : Échelle' }))
    expect(await screen.findByRole('checkbox', { name: 'Rouvrir : Échelle' })).toBeChecked()
    expect(screen.getByText('2/2')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Partira dès le retour du réseau')
    const [op] = await file.pending()
    expect(op.payload).toMatchObject({ pointId: 2, faits: 2, corps: { fait: true }, titre: 'Échelle (Devis Settat)' })
    expect(api.modifierPoint).not.toHaveBeenCalled()
  })

  it('un point coché sans réseau reste coché quand la fiche se relit avant son arrivée', async () => {
    const lue = { ...exempleContrat('taches', 'tache'), id: 20, elements_checklist: [{ id: 2, libelle: 'Échelle', fait: false, fait_le: null, rang: 1024 }] }
    await enfilerPoint(ligne, { id: 2, libelle: 'Échelle' }, { fait: true, faits: 1 })
    reseau(true)
    api.lireTache.mockResolvedValue({ data: lue })
    monter()
    expect(await screen.findByRole('checkbox', { name: 'Rouvrir : Échelle' })).toBeChecked()
  })

  it('« Quand je la fais » : le report part dans la file, comme depuis la liste ; un seul message', async () => {
    api.lireTache.mockRejectedValue(coupe())
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByRole('button', { name: /Quand je la fais/ }))
    await user.click(screen.getByRole('radio', { name: /^Demain/ }))
    await waitFor(async () => expect((await file.pending()).map((op) => op.op_type)).toEqual(['reporter']))
    const [op] = await file.pending()
    expect(op.payload.corps).toMatchObject({ jour_prevu: '2026-11-18', lock_version: 3 })
    expect(api.planifierTache).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Quand je la fais/ })).toHaveTextContent(/mer\. 18|Demain/)
    expect(await screen.findByRole('group', { name: 'Geste effectué' })).toHaveTextContent('Partira dès le retour du réseau')
  })

  it('un geste sans file (essentielle) dit « Possible une fois connecté »', async () => {
    api.lireTache.mockRejectedValue(coupe())
    api.marquerEssentiel.mockRejectedValue(coupe())
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByRole('checkbox', { name: 'Essentielle : Devis Settat' }))
    expect(await screen.findByText('Possible une fois connecté')).toBeInTheDocument()
    expect(screen.queryByText(/Connexion perdue/)).toBeNull()
  })
})

describe('TT-102 — titre et notes tapés : le sens de lecture suit le texte', () => {
  it('le titre et les notes de la fiche portent dir="auto"', async () => {
    monter()
    expect(await screen.findByRole('textbox', { name: 'Titre' })).toHaveAttribute('dir', 'auto')
    expect(await screen.findByRole('textbox', { name: 'Notes' })).toHaveAttribute('dir', 'auto')
  })

})
