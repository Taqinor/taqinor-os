import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup, waitFor, fireEvent, within } from '@testing-library/react'

/* WIR66 — smoke de l'onglet Référentiels : il se monte, charge les trois
   référentiels (TVA / conditions / unités), affiche leurs lignes et permet
   d'en créer un nouveau. */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getTauxTva: vi.fn(async () => ({
      data: [{ id: 1, code: 'tva20', libelle: 'Normal', taux: '20', actif: true }],
    })),
    createTauxTva: vi.fn(async () => ({ data: {} })),
    updateTauxTva: vi.fn(async () => ({ data: {} })),
    deleteTauxTva: vi.fn(async () => ({ data: {} })),
    getConditionsPaiement: vi.fn(async () => ({
      data: [{ id: 2, libelle: 'Comptant', delai_jours: 0, fin_de_mois: false, escompte_pct: '0', actif: true }],
    })),
    createConditionPaiement: vi.fn(async () => ({ data: {} })),
    updateConditionPaiement: vi.fn(async () => ({ data: {} })),
    deleteConditionPaiement: vi.fn(async () => ({ data: {} })),
    getUnitesMesure: vi.fn(async () => ({
      data: [{ id: 3, code: 'm', libelle: 'Mètre', actif: true }],
    })),
    createUniteMesure: vi.fn(async () => ({ data: {} })),
    updateUniteMesure: vi.fn(async () => ({ data: {} })),
    deleteUniteMesure: vi.fn(async () => ({ data: {} })),
    // MRY28 — éditeur des cadences de relance, monté sous les trois
    // référentiels historiques (CadenceRelanceEditor.mry4f.test.jsx couvre
    // son propre comportement en détail).
    getMessages: vi.fn(async () => ({ data: [] })),
    getCadenceRelance: vi.fn(async () => ({ data: [] })),
    updateCadenceRelanceEtape: vi.fn(async () => ({ data: {} })),
  },
}))

import parametresApi from '../../api/parametresApi'
import { ThemeProvider } from '../../design/ThemeProvider'
import ReferentielsSection from './ReferentielsSection'
import { toast } from '../../ui/confirm'
import { renderAvecAuth } from '../../test/renderAvecAuth'

beforeEach(() => {
  parametresApi.getTauxTva.mockClear()
  parametresApi.createUniteMesure.mockClear()
  parametresApi.deleteUniteMesure.mockClear()
})
afterEach(() => cleanup())

const renderSection = async () => {
  await act(async () => {
    render(
      <ThemeProvider>
        <ReferentielsSection />
      </ThemeProvider>,
    )
  })
}

describe('WIR66 ReferentielsSection', () => {
  it('charge et affiche les trois référentiels', async () => {
    await renderSection()
    await waitFor(() => expect(parametresApi.getTauxTva).toHaveBeenCalled())
    expect(await screen.findByText('Normal')).toBeInTheDocument()
    expect(screen.getByText('Comptant')).toBeInTheDocument()
    expect(screen.getByText('Mètre')).toBeInTheDocument()
    // D-APAR-1 : plus de drapeau ni de bouton « Par défaut » sur le référentiel.
    expect(screen.queryByText('Par défaut')).not.toBeInTheDocument()
    expect(screen.queryByTitle('Définir par défaut')).not.toBeInTheDocument()
  })

  it('crée une nouvelle unité de mesure', async () => {
    await renderSection()
    await screen.findByText('Mètre')
    const scope = screen.getByTestId('ref-unites')
    const [codeInput, libelleInput] = scope.querySelectorAll('input')
    fireEvent.change(codeInput, { target: { value: 'kg' } })
    fireEvent.change(libelleInput, { target: { value: 'Kilogramme' } })
    // Le scope contient déjà une ligne (Mètre) avec ses propres boutons
    // (interrupteur Actif + Supprimer) AVANT le bouton "Ajouter" du formulaire :
    // cibler par nom évite de cliquer le premier bouton venu (l'interrupteur).
    fireEvent.click(within(scope).getByRole('button', { name: /Ajouter/ }))
    await waitFor(() =>
      expect(parametresApi.createUniteMesure).toHaveBeenCalledWith(
        { code: 'kg', libelle: 'Kilogramme' }))
  })

  it('refus par champ à la création : aucun toast local en double (AERR53)', async () => {
    parametresApi.createUniteMesure.mockRejectedValueOnce({
      response: { status: 400, data: { nom: ['Ce champ est obligatoire.'] } } })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    await renderSection()
    await screen.findByText('Mètre')
    const scope = screen.getByTestId('ref-unites')
    const [codeInput, libelleInput] = scope.querySelectorAll('input')
    fireEvent.change(codeInput, { target: { value: 'kg' } })
    fireEvent.change(libelleInput, { target: { value: 'Kilogramme' } })
    fireEvent.click(within(scope).getByRole('button', { name: /Ajouter/ }))
    await waitFor(() => expect(parametresApi.createUniteMesure).toHaveBeenCalled())
    // Le toast global de l'intercepteur parle : aucun second toast local.
    expect(erreur).not.toHaveBeenCalled()
    expect(codeInput.value).toBe('kg') // la saisie reste
    erreur.mockRestore()
  })

  it('suppression d’unité refusée 404 : un toast local (AERR143)', async () => {
    parametresApi.deleteUniteMesure.mockRejectedValueOnce({ response: { status: 404, data: {} } })
    const erreur = vi.spyOn(toast, 'error').mockImplementation(() => {})
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await renderSection()
    await screen.findByText('Mètre')
    fireEvent.click(within(screen.getByTestId('ref-unites')).getByTitle('Supprimer'))
    await waitFor(() => expect(erreur).toHaveBeenCalledTimes(1))
    erreur.mockRestore()
    confirmer.mockRestore()
  })

  it('Supprimer puis Annuler : aucune suppression ; confirmer : un appel (AERR66)', async () => {
    const confirmer = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await renderSection()
    await screen.findByText('Mètre')
    const scope = screen.getByTestId('ref-unites')
    const supprimer = within(scope).getByTitle('Supprimer')
    fireEvent.click(supprimer)
    await waitFor(() => expect(confirmer).toHaveBeenCalled())
    expect(confirmer.mock.calls[0][0]).toContain('Mètre')
    expect(parametresApi.deleteUniteMesure).not.toHaveBeenCalled()
    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    confirmer.mockReturnValue(true)
    fireEvent.click(supprimer)
    await waitFor(() => expect(parametresApi.deleteUniteMesure).toHaveBeenCalledTimes(1))
    confirmer.mockRestore()
  })

  it('lit TOUTES les pages des trois référentiels (51 objets ⇒ le 51e est affiché)', async () => {
    const pagine = (fabrique) => async ({ page = 1 } = {}) => {
      const tout = Array.from({ length: 51 }, (_, i) => fabrique(i + 1))
      return { data: {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
      } }
    }
    parametresApi.getTauxTva.mockImplementation(pagine((n) => ({
      id: n, code: `t${n}`, libelle: `Taux ${n}`, taux: '1', actif: true })))
    parametresApi.getConditionsPaiement.mockImplementation(pagine((n) => ({
      id: n, libelle: `Cond ${n}`, delai_jours: 0, fin_de_mois: false, escompte_pct: '0', actif: true })))
    parametresApi.getUnitesMesure.mockImplementation(pagine((n) => ({
      id: n, code: `u${n}`, libelle: `Unité ${n}`, actif: true })))
    await renderSection()
    expect(await screen.findByText('Taux 51')).toBeInTheDocument()
    expect(await screen.findByText('Cond 51')).toBeInTheDocument()
    expect(await screen.findByText('Unité 51')).toBeInTheDocument()
  })
})

describe('ReferentielsSection — escompte selon le profil (D-CHL5-69)', () => {
  const conditions = async (auth) => {
    // La clé `escompte_pct` n'est pas servie à ces profils.
    parametresApi.getConditionsPaiement.mockResolvedValueOnce({
      data: [{ id: 2, libelle: 'À 30 jours', delai_jours: 30, fin_de_mois: false, actif: true }] })
    await act(async () => { renderAvecAuth(<ReferentielsSection />, auth, { theme: true }) })
    return within(await screen.findByTestId('ref-conditions'))
  }
  it('Technicien responsable : « réservé », sans champ de saisie, et rien d’envoyé', async () => {
    const bloc = await conditions({ role: 'responsable', role_nom: 'Technicien responsable', permissions: ['parametres_voir', 'parametres_modifier'] })
    expect(bloc.getByText(/30 j — escompte réservé/)).toBeInTheDocument()
    expect(bloc.queryByPlaceholderText('Escompte %')).toBeNull()
    fireEvent.change(bloc.getByPlaceholderText('Libellé'), { target: { value: 'Comptant' } })
    fireEvent.click(bloc.getByRole('button', { name: /Ajouter/ }))
    await waitFor(() => expect(parametresApi.createConditionPaiement).toHaveBeenCalledWith({ libelle: 'Comptant', delai_jours: 0 }))
  })
  it('Technicien : aucune mention de l’escompte', async () => {
    const bloc = await conditions({ role: 'normal', role_nom: 'Technicien', permissions: ['parametres_voir'] })
    expect(bloc.getByText('30 j')).toBeInTheDocument()
    expect(bloc.queryByText(/escompte/i)).toBeNull()
    expect(bloc.queryByPlaceholderText('Escompte %')).toBeNull()
  })
})

// TP-11 — lecture ratée : dit près de la liste, avec « Réessayer ».
describe('TP-11 référentiels illisibles', () => {
  it.each([
    ['getTauxTva', 'Taux relu'],
    ['getConditionsPaiement', 'Condition relue'],
    ['getUnitesMesure', 'Unité relue'],
  ])('%s : « Chargement impossible » puis relecture', async (methode, ligne) => {
    parametresApi[methode].mockImplementationOnce(() => Promise.reject({ response: { status: 500 } }))
    await renderSection()
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    parametresApi[methode].mockImplementationOnce(async () => ({
      data: [{ id: 9, code: 'X', libelle: ligne, taux: '20', actif: true }],
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(ligne)).toBeInTheDocument()
    expect(screen.queryByText('Chargement impossible.')).toBeNull()
  })
})

// TP-42 — sans le droit d'écrire, la section le dit et n'offre aucun geste.
describe('TP-42 référentiels en lecture seule', () => {
  const monter = async (permissions) => {
    parametresApi.getCadenceRelance.mockResolvedValueOnce({
      data: [{ id: 5, cadence: 'devis_envoye', position: 1, libelle: 'Rappel', jours: 2, canal: 'appel', actif: true }],
    })
    // Les tests de pagination ci-dessus laissent leurs propres réponses.
    parametresApi.getTauxTva.mockResolvedValueOnce({
      data: [{ id: 1, code: 'tva20', libelle: 'Normal', taux: '20', actif: true }],
    })
    await act(async () => {
      renderAvecAuth(<ReferentielsSection />,
        { role: 'responsable', role_nom: 'Chef', permissions }, { theme: true })
    })
    await screen.findByText('Normal')
    await screen.findByDisplayValue('Rappel')
  }

  it('lecteur : phrase, ni ajout ni suppression, interrupteurs figés', async () => {
    await monter(['parametres_voir'])
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ajouter/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Supprimer/ })).toBeNull()
    for (const s of screen.getAllByRole('switch')) expect(s).toBeDisabled()
    expect(screen.getByDisplayValue('Rappel')).toBeDisabled()
  })

  it('avec le droit de modifier les paramètres : rien ne change', async () => {
    await monter(['parametres_voir', 'parametres_modifier'])
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
    expect(screen.getAllByRole('button', { name: /Ajouter/ }).length).toBeGreaterThan(3)
    expect(screen.getByDisplayValue('Rappel')).toBeEnabled()
  })
})

describe('Référentiels à 390 px', () => {
  it('les champs d’ajout et l’onglet de cadence au long nom passent à la ligne', async () => {
    await renderSection()
    for (const [bloc, champ] of [['ref-tva', 'Code'], ['ref-conditions', 'Libellé'], ['ref-unites', 'Code']]) {
      // Saisie > son cadre (refus du serveur) > la rangée qui passe à la ligne.
      expect(within(screen.getByTestId(bloc)).getByPlaceholderText(champ).parentElement.parentElement)
        .toHaveClass('flex-wrap')
    }
    expect(screen.getByRole('tab', { name: /Générique/ })).toHaveClass('whitespace-normal')
  })
})
