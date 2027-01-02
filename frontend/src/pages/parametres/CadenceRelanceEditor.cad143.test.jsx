import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'

/* CAD143 — onglet EN LECTURE pour la cadence « Générique » (historique,
   encore active sur de vrais leads d'avant le protocole v3, mais qu'aucun
   appelant ne DÉMARRE plus). Aucune écriture depuis cet onglet : pas
   d'Input/Select/Switch, pas de PATCH possible. */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getMessages: vi.fn(async () => ({ data: [] })),
    getCadenceRelance: vi.fn(async (cadence) => ({
      data: cadence === 'generique'
        ? [
          {
            id: 91, cadence: 'generique', ordre: 1, delai_jours: 2,
            delai_minutes: 0, heure_cible: null, canal: 'whatsapp',
            libelle: 'Relance J+2', template_cle: '', actif: true,
          },
          {
            id: 92, cadence: 'generique', ordre: 2, delai_jours: 35,
            delai_minutes: 0, heure_cible: null, canal: 'visite',
            libelle: 'Relance J+35', template_cle: '', actif: true,
          },
        ]
        : [],
    })),
    updateCadenceRelanceEtape: vi.fn(async () => ({ data: {} })),
  },
}))

import parametresApi from '../../api/parametresApi'
import CadenceRelanceEditor from './CadenceRelanceEditor'
import { monterEditeur, declarerHooksCadence } from './cadenceRelance.testHelpers.jsx'

declarerHooksCadence(parametresApi)

const renderEditor = () => monterEditeur(CadenceRelanceEditor)

describe('CAD143 onglet Générique en lecture', () => {
  it('affiche un quatrième onglet libellé « historique — ne plus assigner »', async () => {
    await renderEditor()
    expect(screen.getByRole('tab', {
      name: 'Générique — historique, ne plus assigner',
    })).toBeInTheDocument()
    // Les trois onglets existants restent inchangés.
    expect(screen.getByRole('tab', { name: 'Contact' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Après devis' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Réveil' })).toBeInTheDocument()
    // PARAM-CADENCE (décision fondateur 25/09/2026) — deux onglets de plus,
    // réalignés ici : le compte total d'onglets passe de 4 à 6 (Contact,
    // Après devis, Réveil, Après l'appel (avant devis), Visite technique,
    // Générique), sans qu'aucun des quatre onglets ci-dessus ne bouge.
    expect(screen.getByRole('tab', {
      name: "Après l'appel (avant devis)",
    })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Visite technique' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab')).toHaveLength(6)
  })

  it('bascule vers l\'onglet et lit la cadence "generique"', async () => {
    await renderEditor()
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {
      name: 'Générique — historique, ne plus assigner',
    }))
    await waitFor(() =>
      expect(parametresApi.getCadenceRelance).toHaveBeenCalledWith('generique', expect.anything()))
    expect(await screen.findByText('Relance J+2')).toBeInTheDocument()
    expect(screen.getByText('Relance J+35')).toBeInTheDocument()
  })

  it('lit TOUTES les pages de la cadence en lecture (51 objets ⇒ page 2 lue)', async () => {
    const tout = Array.from({ length: 51 }, (_, i) => ({
      id: 200 + i, cadence: 'generique', ordre: i + 1, delai_jours: i + 1,
      delai_minutes: 0, heure_cible: null, canal: 'whatsapp',
      libelle: `Relance J+${i + 1}`, template_cle: '', actif: true,
    }))
    const origine = parametresApi.getCadenceRelance.getMockImplementation()
    parametresApi.getCadenceRelance.mockImplementation(async (cadence, { page = 1 } = {}) => ({
      data: cadence !== 'generique' ? [] : {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
      },
    }))
    await renderEditor()
    const { default: userEvent } = await import('@testing-library/user-event')
    await userEvent.setup().click(screen.getByRole('tab', {
      name: 'Générique — historique, ne plus assigner',
    }))
    expect(await screen.findByText('Relance J+51')).toBeInTheDocument()
    parametresApi.getCadenceRelance.mockImplementation(origine)
  })

  it('ne rend AUCUN contrôle éditable (lecture seule)', async () => {
    await renderEditor()
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {
      name: 'Générique — historique, ne plus assigner',
    }))
    await screen.findByText('Relance J+2')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(parametresApi.updateCadenceRelanceEtape).not.toHaveBeenCalled()
  })

  it('n\'affiche jamais de bouton "Active" cliquable — juste un statut texte', async () => {
    await renderEditor()
    const { default: userEvent } = await import('@testing-library/user-event')
    const user = userEvent.setup()
    await user.click(screen.getByRole('tab', {
      name: 'Générique — historique, ne plus assigner',
    }))
    await screen.findByText('Relance J+2')
    expect(screen.getAllByText('Active')).toHaveLength(2)
  })

  it('une lecture ratée se dit, jamais « Aucune relance »', async () => {
    const sert = parametresApi.getCadenceRelance.getMockImplementation()
    parametresApi.getCadenceRelance.mockImplementation(async () => { throw { response: { status: 500 } } })
    await renderEditor()
    expect(await screen.findByText('Chargement impossible.')).toBeInTheDocument()
    expect(screen.queryByText('Aucune relance pour cette cadence.')).toBeNull()
    parametresApi.getCadenceRelance.mockImplementation(sert)
  })
})
