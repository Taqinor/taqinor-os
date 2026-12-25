import { describe, it, expect, vi, afterEach } from 'vitest'
import { screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* YHARD3 — « Historique à cette date » : depuis une ligne du Journal reliée à
   un objet (module + model + object_id connus), un bouton ouvre une
   reconstruction champ-par-champ à une date choisie (GET
   /api/django/audit/objets/<app_label.model>/<id>/as-of/). */

const { getStats, getEntries, getMeta, getObjectAsOf } = vi.hoisted(() => ({
  getStats: vi.fn(() => Promise.resolve({ data: { total: 1, buckets: [] } })),
  getEntries: vi.fn(() => Promise.resolve({
    data: {
      count: 1,
      results: [{
        id: 1, timestamp_local: '2026-07-01T10:00:00', utilisateur: 'sami',
        action_label: 'Modification', module: 'crm', model: 'client',
        object_id: 42, object_repr: 'Client Bennani', detail: 'nom modifié',
      }],
    },
  })),
  getMeta: vi.fn(() => Promise.resolve({ data: { users: [], actions: [], modules: [] } })),
  getObjectAsOf: vi.fn(() => Promise.resolve({
    data: {
      content_type: 'crm.client', object_id: '42', as_of: '2026-07-01T00:00:00Z',
      fields: { nom: 'Ancien Nom', email: 'client@x.ma' },
      covered_changes: 1,
    },
  })),
}))

vi.mock('../api/auditApi', () => ({
  default: { getStats, getEntries, getMeta, getObjectAsOf },
}))

import Journal from './Journal'
import { renderAvecAuth } from '../test/renderAvecAuth'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const renderJournal = () => renderAvecAuth(<Journal />, { permissions: ['journal_activite_voir'] })

describe('Journal — YHARD3 historique à cette date', () => {
  it('affiche le bouton historique pour une entrée reliée à un objet', async () => {
    renderJournal()
    expect(await screen.findByText('Client Bennani')).toBeInTheDocument()
    expect(screen.getByLabelText('Historique à cette date')).toBeInTheDocument()
  })

  it('base de fuseaux du navigateur en retard (UTC+1) : l’heure reste celle du Maroc', async () => {
    getEntries.mockResolvedValueOnce({ data: { count: 1, results: [{
      id: 2, timestamp_local: '2026-12-24T13:58:00+00:00', utilisateur: 'sami',
      action_label: 'Modification', object_repr: 'Chantier Bennani', detail: '',
    }] } })
    const Vrai = Intl.DateTimeFormat
    Intl.DateTimeFormat = function DateTimeFormat(langue, options) {
      const zone = options?.timeZone ?? 'Africa/Casablanca'
      return new Vrai(langue, { ...options, timeZone: zone === 'Africa/Casablanca' ? 'Etc/GMT-1' : zone })
    }
    try {
      renderJournal()
      const ligne = (await screen.findByText('Chantier Bennani')).closest('tr')
      expect(ligne).toHaveTextContent('24/12/2026 13:58')
    } finally { Intl.DateTimeFormat = Vrai }
  })

  it('ouvre la reconstruction as-of et affiche les champs', async () => {
    const user = userEvent.setup()
    renderJournal()
    await screen.findByText('Client Bennani')

    await user.click(screen.getByLabelText('Historique à cette date'))

    await waitFor(() => expect(getObjectAsOf).toHaveBeenCalledWith(
      'crm.client', 42, expect.any(String)))
    expect(await screen.findByText('Ancien Nom')).toBeInTheDocument()
    expect(screen.getByText('client@x.ma')).toBeInTheDocument()
  })
})
