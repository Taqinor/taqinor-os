import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup } from '@testing-library/react'

/* TP-15 — aucune valeur tronquée à 1440 px. jsdom ne mesure pas les largeurs
   (mesure faite au navigateur) : ce test verrouille les places données. */
vi.mock('../../api/parametresApi', () => ({
  default: {
    getMessages: vi.fn(async () => ({ data: [] })),
    getCadenceRelance: vi.fn(async () => ({
      data: [{
        id: 1, ordre: 1, libelle: 'Appel', delai_jours: 120, delai_minutes: 1439,
        heure_cible: null, canal: 'appel', template_cle: '', actif: true,
      }],
    })),
  },
}))

import CadenceRelanceEditor from './CadenceRelanceEditor'
import { monterEditeur } from './cadenceRelance.testHelpers.jsx'

describe('TP-15 — largeurs de l’éditeur de cadence', () => {
  afterEach(cleanup)

  it('délais, libellé et gabarit ont la place de leur valeur', async () => {
    await monterEditeur(CadenceRelanceEditor)
    expect(screen.getByLabelText('Délai (min)')).toHaveClass('sm:w-28')
    expect(screen.getByLabelText('Délai (j)')).toHaveClass('sm:w-28')
    const libelle = screen.getByLabelText('Libellé')
    expect(libelle).toHaveClass('w-full')
    expect(libelle.closest('.basis-full')).not.toBeNull()
    expect(screen.getByRole('combobox', { name: 'Gabarit de message' })).toHaveClass('w-full')
  })

  it('la bande d’onglets passe à la ligne au lieu de dépasser', async () => {
    await monterEditeur(CadenceRelanceEditor)
    expect(screen.getByRole('tablist')).toHaveClass('flex-wrap', 'h-auto')
  })
})
