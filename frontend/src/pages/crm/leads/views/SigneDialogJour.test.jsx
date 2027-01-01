/* Nouveau fichier car : le seul test de SigneDialog (`../SigneDialogEntreprise`)
   porte sur l'identité d'entreprise ; aucun ne fige le jour proposé par défaut. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import process from 'node:process'

vi.mock('../../../../api/ventesApi', async (importOriginal) =>
  (await import('../../../../test/etendreApi')).etendreApi(importOriginal, {
    getDevis: vi.fn(() => Promise.resolve({
      data: { results: [{ id: 1, reference: 'DEV-EXEMPLE-1', statut: 'envoye', total_ttc: 1000, nb_options: 1 }] },
    })),
  }))

import SigneDialog from '../SigneDialog'

const fuseau = process.env.TZ
afterEach(() => { cleanup(); vi.useRealTimers(); process.env.TZ = fuseau ?? 'UTC' })

describe('SigneDialog — « aujourd’hui »', () => {
  it('la date proposée est le jour du Maroc, même sur un poste déjà au lendemain', async () => {
    process.env.TZ = 'Asia/Tokyo'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-04T23:30:00Z'))
    render(<SigneDialog lead={{ id: 5, nom: 'Exemple' }} onClose={() => {}} onConfirmed={() => {}} />)
    await screen.findByLabelText('Devis accepté')
    expect(document.querySelector('input[type="date"]')).toHaveValue('2027-01-04')
  })
})
