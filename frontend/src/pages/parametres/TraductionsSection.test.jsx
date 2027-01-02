import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, act, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* N94 — smoke de l'éditeur de traductions : il se monte, charge les surcharges,
   liste des clés du catalogue groupées par espace de noms, et affiche la valeur
   surchargée par-dessus la valeur statique. */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getTranslationOverrides: vi.fn(async () => ({
      data: { overrides: { fr: { 'common.save': 'Sauvegarder !' } } },
    })),
    saveTranslationOverrides: vi.fn(async () => ({ data: { overrides: {} } })),
  },
}))

import parametresApi from '../../api/parametresApi'
import { CATALOGS, I18nProvider } from '../../i18n'
import { ThemeProvider } from '../../design/ThemeProvider'
import TraductionsSection from './TraductionsSection'
import { NOMS_GROUPES } from './peConstants'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }

beforeEach(() => {
  window.localStorage.clear()
  parametresApi.getTranslationOverrides.mockClear()
})
afterEach(() => cleanup())

const renderSection = async (auth = ADMIN) => {
  await act(async () => {
    renderAvecAuth(
      <I18nProvider>
        <ThemeProvider>
          <TraductionsSection />
        </ThemeProvider>
      </I18nProvider>,
      auth, { routeur: false },
    )
  })
}

describe('N94 TraductionsSection', () => {
  it('chaque groupe de textes a un nom français', () => {
    const groupes = new Set(Object.keys(CATALOGS.fr).map((cle) => cle.split('.')[0]))
    expect([...groupes].filter((g) => !NOMS_GROUPES[g])).toEqual([])
  })

  it('se monte et charge les surcharges de la société', async () => {
    await renderSection()
    await waitFor(() =>
      expect(parametresApi.getTranslationOverrides).toHaveBeenCalled())
    // Le champ recherche et un groupe d'espace de noms sont rendus.
    expect(screen.getByLabelText('Rechercher une traduction')).toBeInTheDocument()
    // Le groupe de common.save doit exister (le catalogue contient common.save).
    const groupe = screen.getByText('Boutons et mots communs').closest('details')
    expect(groupe.open).toBe(false)
    // Chercher ouvre les groupes où le texte se trouve.
    fireEvent.change(screen.getByLabelText('Rechercher une traduction'), { target: { value: 'Sauvegarder !' } })
    expect(screen.getByText('Boutons et mots communs').closest('details').open).toBe(true)
  })

  it('affiche la valeur surchargée par-dessus le catalogue statique', async () => {
    await renderSection()
    // La cellule FR de common.save montre la surcharge, pas « Enregistrer ».
    const cell = await screen.findByLabelText('Traduction Français de common.save')
    expect(cell).toHaveValue('Sauvegarder !')
  })

  it('rend les trois colonnes de langue pour une clé', async () => {
    await renderSection()
    await screen.findByLabelText('Traduction Français de common.save')
    expect(screen.getByLabelText('Traduction English de common.save')).toHaveValue('Save')
    // AR : valeur statique du catalogue (pas de surcharge).
    expect(screen.getByLabelText('Traduction العربية de common.save')).toBeInTheDocument()
  })
})

describe('TP-39 traductions : réseau coupé', () => {
  it('la saisie reste et une phrase paraît près du bouton', async () => {
    parametresApi.saveTranslationOverrides.mockRejectedValueOnce(new Error('Network Error'))
    await renderSection()
    const cellule = await screen.findByLabelText('Traduction Français de common.save')
    fireEvent.change(cellule, { target: { value: 'Garder' } })
    fireEvent.click(screen.getByRole('button', { name: /^Enregistrer/ }))
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Non enregistré, votre saisie est gardée.')
    expect(cellule).toHaveValue('Garder')
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement et une phrase le dit.
describe('TP-42 TraductionsSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    await renderSection(LECTEUR)
    await screen.findByLabelText('Traduction Français de common.save')
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
  })
})
