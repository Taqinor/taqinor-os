import {
  definirProfil, rendreParametresAvecRouteur,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import parametresApi from '../../api/parametresApi'
import ventesApi from '../../api/ventesApi'
import { champsChanges, champsEnConflit } from './ecrituresConcurrentes'

/* S-8 — deux personnes sur « Messages & relances » : la seconde n'écrase plus
   en silence ce que la première vient d'enregistrer. */

const NIVEAUX = [
  { id: 4, ordre: 1, nom: 'Rappel', delai_jours: 7, message: '' },
  { id: 5, ordre: 2, nom: 'Relance', delai_jours: 15, message: '' },
]
const MESSAGE = {
  cle: 'devis', label: 'Devis', corps_fr: 'Bonjour', corps_darija: '',
  default_fr: 'Bonjour', default_darija: '', placeholders: [],
}
const ouvrir = async () => {
  rendreParametresAvecRouteur('/parametres?onglet=messages')
  return screen.findByDisplayValue('Rappel')
}
const niveauxServis = (liste) => ventesApi.getNiveauxRelance.mockResolvedValue({ data: liste })
const enregistrerNiveaux = () => fireEvent.click(screen.getByRole('button', { name: 'Enregistrer les niveaux' }))

describe('Deux personnes sur le même réglage', () => {
  beforeEach(() => {
    definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' })
    ventesApi.saveNiveauRelance.mockResolvedValue({ data: {} })
    parametresApi.getMessages.mockResolvedValue({ data: [MESSAGE] })
    parametresApi.saveMessage.mockResolvedValue({ data: {} })
    niveauxServis(NIVEAUX)
  })
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('n’envoie que le champ changé : le reste n’est pas remis à l’ancienne valeur', async () => {
    await ouvrir()
    niveauxServis([{ ...NIVEAUX[0], delai_jours: 10 }, NIVEAUX[1]])
    fireEvent.change(screen.getAllByLabelText('Nom').at(-1), { target: { value: 'Relance B' } })
    enregistrerNiveaux()
    await waitFor(() => expect(ventesApi.saveNiveauRelance).toHaveBeenCalledTimes(1))
    expect(ventesApi.saveNiveauRelance).toHaveBeenCalledWith(5, { nom: 'Relance B' })
    await waitFor(() => expect(screen.getAllByLabelText('Jours de retard')[0]).toHaveValue(10))
  })

  it('même champ changé ailleurs : prévient, puis garde ou remplace', async () => {
    await ouvrir()
    niveauxServis([{ ...NIVEAUX[0], delai_jours: 10 }, NIVEAUX[1]])
    fireEvent.change(screen.getAllByLabelText('Jours de retard')[0], { target: { value: '12' } })
    enregistrerNiveaux()
    expect(await screen.findByText(/Jours du niveau 1 « 10 »/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ne pas enregistrer' }))
    await waitFor(() => expect(screen.queryByText(/Jours du niveau 1/)).toBeNull())
    expect(ventesApi.saveNiveauRelance).not.toHaveBeenCalled()
    expect(screen.getAllByLabelText('Jours de retard')[0]).toHaveValue(12)
    // Le bouton ignore un second clic pendant 400 ms (double-tap).
    await waitFor(() => {
      if (!screen.queryByText(/Jours du niveau 1/)) enregistrerNiveaux()
      expect(screen.getByRole('button', { name: 'Garder ma version' })).toBeInTheDocument()
    }, { interval: 150, timeout: 3000 })
    fireEvent.click(screen.getByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(ventesApi.saveNiveauRelance).toHaveBeenCalledWith(4, { delai_jours: 12 }))
  })

  it('ajouter un niveau ouvre le niveau créé, pas un autre ; un bloc fermé le reste', async () => {
    await ouvrir()
    const blocs = () => screen.getAllByLabelText('Nom').map((c) => c.closest('details'))
    const ajouter = () => fireEvent.click(screen.getByRole('button', { name: 'Ajouter un niveau' }))
    ventesApi.saveNiveauRelance.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    await act(async () => ajouter())
    expect(blocs().map((b) => b.open)).toEqual([false, false])
    ventesApi.saveNiveauRelance.mockResolvedValueOnce({ data: { id: 6 } })
    niveauxServis([...NIVEAUX, { id: 6, ordre: 3, nom: 'Niveau 3', delai_jours: 7, message: '' }])
    await act(async () => ajouter())
    await waitFor(() => expect(blocs().map((b) => b.open)).toEqual([false, false, true]))
    blocs()[2].open = false
    fireEvent.change(screen.getAllByLabelText('Nom')[0], { target: { value: 'Autre' } })
    expect(blocs()[2].open).toBe(false)
  })

  it('un message WhatsApp changé ailleurs : prévient avant d’écraser', async () => {
    await ouvrir()
    fireEvent.change(await screen.findByLabelText('Français'), { target: { value: 'Texte B' } })
    parametresApi.getMessages.mockResolvedValue({ data: [{ ...MESSAGE, corps_fr: 'Texte A' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText(/Français « Texte A »/)).toBeInTheDocument()
    expect(parametresApi.saveMessage).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(parametresApi.saveMessage)
      .toHaveBeenCalledWith({ cle: 'devis', corps_fr: 'Texte B' }))
  })

  it('un nombre lu « 7 » et saisi 7 n’est pas un changement ; la même valeur n’est pas un conflit', () => {
    expect(champsChanges({ j: 7, m: null }, { j: '7', m: '' }, ['j', 'm'])).toEqual({})
    expect(champsEnConflit({ j: 9 }, { j: 7 }, { j: 9 })).toEqual([])
  })
})

describe('M-8 — quitter la page avec une saisie hors du formulaire principal', () => {
  afterEach(cleanup)

  it('avertit, et rien n’avertit sans saisie', async () => {
    definirProfil({ id: 1, nom: 'Démo' })
    ventesApi.getNiveauxRelance.mockResolvedValue({ data: NIVEAUX })
    parametresApi.getMessages.mockResolvedValue({ data: [MESSAGE] })
    const { router } = rendreParametresAvecRouteur('/parametres?onglet=messages')
    fireEvent.change(await screen.findByLabelText('Français'), { target: { value: 'Texte B' } })
    await act(() => router.navigate('/ailleurs'))
    expect(await screen.findByText('Modifications non enregistrées')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Rester sur la page' }))
    fireEvent.change(await screen.findByLabelText('Français'), { target: { value: 'Bonjour' } })
    await act(() => router.navigate('/ailleurs'))
    expect(await screen.findByText('Autre page')).toBeInTheDocument()
  })
})
