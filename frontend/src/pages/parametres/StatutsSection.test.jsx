import { describe, it, expect, afterEach, vi } from 'vitest'
import { screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('../../api/parametresApi', () => ({
  default: { getStatutsEffective: vi.fn(), saveStatuts: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import StatutsSection from './StatutsSection'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

// TP-11 — une lecture ratée ne laisse ni liste vide ni « Enregistrer ».
describe('TP-11 statuts illisibles', () => {
  afterEach(cleanup)

  it('dit « Chargement impossible » par liste, sans « Enregistrer », puis relit', async () => {
    parametresApi.getStatutsEffective.mockImplementation(
      () => Promise.reject({ response: { status: 500 } }))
    afficher(<StatutsSection />)
    expect(await screen.findAllByText('Chargement impossible.')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    parametresApi.getStatutsEffective.mockImplementation(() => Promise.resolve({
      data: { results: [{ cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }] },
    }))
    screen.getAllByRole('button', { name: 'Réessayer' }).forEach(b => fireEvent.click(b))
    expect(await screen.findAllByDisplayValue('Ouvert')).toHaveLength(3)
    expect(screen.queryByText('Chargement impossible.')).toBeNull()
  })
})

describe('TP-39 statuts : le résultat reste à côté du bouton', () => {
  afterEach(cleanup)

  const servir = () => parametresApi.getStatutsEffective.mockImplementation((domaine) =>
    Promise.resolve({ data: { results: domaine === 'sav'
      ? [{ cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }] : [] } }))

  it('réseau coupé : la saisie reste et une phrase paraît', async () => {
    servir()
    parametresApi.saveStatuts.mockImplementation(
      () => Promise.reject(new Error('Network Error')))
    afficher(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut a')
    fireEvent.change(champ, { target: { value: 'En cours' } })
    // TP-38 — seule la liste modifiée montre son bouton.
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Non enregistré, votre saisie est gardée.')
    expect(champ).toHaveValue('En cours')
  })

  it('« Enregistré ! » reste jusqu’à la prochaine modification', async () => {
    servir()
    parametresApi.saveStatuts.mockImplementation(() => Promise.resolve({ data: {
      results: [{ cle: 'a', libelle: 'Neuf', libelle_defaut: 'Ouvert', actif: true }] } }))
    afficher(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut a')
    fireEvent.change(champ, { target: { value: 'Neuf' } })
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await screen.findByRole('button', { name: /Enregistré !/ })
    await new Promise(r => setTimeout(r, 2700))
    expect(screen.getByRole('button', { name: /Enregistré !/ })).toBeInTheDocument()
    fireEvent.change(champ, { target: { value: 'Autre' } })
    expect(screen.queryByRole('button', { name: /Enregistré !/ })).toBeNull()
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement (la phrase est dite par la page).
describe('TP-42 StatutsSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    afficher(<StatutsSection />, LECTEUR)
    await screen.findAllByDisplayValue('Ouvert')
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(screen.queryByTestId('section-lecture-seule')).toBeNull()
  })
})

// TP-40 — le bon de commande n'a pas de phrase : aucun écran ne lit encore ces
// libellés, sa portée n'est donc pas établie.
describe('TP-40 — portée des statuts', () => {
  afterEach(cleanup)

  it('paraît pour les chantiers et le SAV seulement', async () => {
    parametresApi.getStatutsEffective.mockImplementation(
      () => Promise.resolve({ data: { results: [
        { cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true }] } }))
    afficher(<StatutsSection />)
    const champs = await screen.findAllByLabelText('Libellé du statut a')
    // TP-38 — aucun bouton tant que rien n'a changé ; un par liste modifiée.
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    champs.forEach(c => fireEvent.change(c, { target: { value: 'Neuf' } }))
    expect(screen.getAllByRole('button', { name: /^Enregistrer$/ })).toHaveLength(3)
    expect(screen.getAllByText(/Les dossiers gardent leur statut/)).toHaveLength(2)
  })
})

describe('StatutsSection : noms', () => {
  afterEach(cleanup)
  const deux = () => parametresApi.getStatutsEffective.mockImplementation((domaine) =>
    Promise.resolve({ data: { results: domaine === 'sav' ? [
      { cle: 'a', libelle: 'Ouvert', libelle_defaut: 'Ouvert', actif: true },
      { cle: 'b', libelle: 'Clos', libelle_defaut: 'Clos', actif: true },
    ] : [] } }))

  it('refuse le nom d’un autre statut, avec une phrase', async () => {
    deux()
    parametresApi.saveStatuts.mockReset()
    afficher(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut a')
    fireEvent.change(champ, { target: { value: ' clos ' } })
    expect(screen.getByText(/Un autre statut porte déjà ce nom/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByText(/Non enregistré/)).toBeInTheDocument()
    expect(parametresApi.saveStatuts).not.toHaveBeenCalled()
    expect(champ).toHaveValue(' clos ')
  })

  it('un champ vidé dit qu’il reprend le nom d’origine', async () => {
    deux()
    afficher(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut a')
    fireEvent.change(champ, { target: { value: '' } })
    expect(screen.getByText('Champ vide : le nom d’origine « Ouvert » sera utilisé.'))
      .toBeInTheDocument()
  })
})

describe('StatutsSection : à 390 px', () => {
  it('« modifié » tient avec le champ, pas seul sur une ligne', async () => {
    parametresApi.getStatutsEffective.mockImplementation((domaine) => Promise.resolve({
      data: {
        results: domaine === 'sav' ? [{
          cle: 'nouveau', libelle: 'Reçu', libelle_defaut: 'Nouveau', actif: true, personnalise: true,
        }] : [],
      },
    }))
    afficher(<StatutsSection />)
    const champ = await screen.findByLabelText('Libellé du statut nouveau')
    const marque = screen.getByText('modifié')
    // Posée sur le bord du champ (hors flux) sur téléphone : aucune ligne en plus.
    const pose = marque.closest('.absolute')
    expect(pose).not.toBeNull()
    expect(pose.parentElement).toContainElement(champ)
    expect(pose.parentElement).not.toHaveClass('flex-col')
  })
})
