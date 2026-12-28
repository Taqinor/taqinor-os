/* Nouveau fichier car : aucun test ne montait la page sur sa vue d'ouverture
   « À traiter » pour y demander des leads qu'elle masque (les parcours existants
   passent par `?view=liste`, sans vue d'urgence). */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

import crmApi from '../../../api/crmApi'
import {
  COLD_STAGE, SIGNED_STAGE, STAGE_LABELS,
} from '../../../features/crm/stages'
import { lead, monter, installerCadreLeadsPage, params, LISTE } from '../../../test/leadsPageHarness'
import { installerShimsJsdom } from '../../../test/shimsEcran'

installerCadreLeadsPage()

const JEU = [
  lead(1, 'Alpha'),
  lead(3, 'Signor', { stage: SIGNED_STAGE, telephone: '0661000003' }),
  lead(4, 'Frigo', { stage: COLD_STAGE }),
  lead(5, 'Perdita', { perdu: true }),
  lead(6, 'Archibald', { is_archived: true }),
]

// Le serveur ne rend les archivés que quand on les demande.
const serveur = () => crmApi.getLeads.mockImplementation(({ archived } = {}) => {
  const results = JEU.filter((l) => archived === 'all' || l.is_archived === (archived === 'only'))
  return Promise.resolve({ data: { ...LISTE, count: results.length, results, next: null } })
})

const ouvrir = async () => {
  installerShimsJsdom({ pointerCapture: true })
  monter()
  await screen.findAllByText('Alpha', {}, { timeout: 15000 })
  await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
}
const montre = async (nom) => expect((await screen.findAllByText(nom)).length).toBeGreaterThan(0)
const rangee = () => within(screen.getByRole('group', { name: 'Vues de la liste' }))
const aucuneVuePressee = () => {
  expect(params().get('vue')).toBeNull()
  expect(rangee().getByRole('button', { name: /^À traiter/ })).toHaveAttribute('aria-pressed', 'false')
}
const ouvrirFiltres = () => userEvent.click(screen.getByRole('button', { name: /^Filtres/ }))

beforeEach(() => {
  sessionStorage.clear()
  serveur()
})

describe('« À traiter » est un point de départ, jamais une cage (filtres)', () => {
  it('« Archivés » montre les leads archivés et la rangée de vues le dit', async () => {
    await ouvrir()
    await userEvent.click(screen.getByRole('button', { name: 'Voir les leads archivés' }))
    await montre('Archibald')
    await waitFor(aucuneVuePressee)
    expect(screen.getAllByRole('button', { name: /Archivés/ }).length).toBeGreaterThan(1)
  })

  it('« Perdus seuls » montre les leads perdus', async () => {
    await ouvrir()
    await ouvrirFiltres()
    await userEvent.click(screen.getByRole('button', { name: 'Plus de filtres' }))
    await userEvent.click(await screen.findByRole('radio', { name: 'Perdus seuls' }))
    await montre('Perdita')
    await waitFor(aucuneVuePressee)
  })

  it.each([[SIGNED_STAGE, 'Signor'], [COLD_STAGE, 'Frigo']])(
    'le filtre d’étape %s montre ses leads', async (etape, nom) => {
      await ouvrir()
      await ouvrirFiltres()
      await userEvent.click(screen.getByRole('combobox', { name: 'Filtrer par étape' }))
      await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[etape] }))
      await montre(nom)
      await waitFor(aucuneVuePressee)
    },
  )

  it('une adresse qui porte la vue et un filtre contraire suit le filtre', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?vue=a_traiter&archived=seuls' })
    await montre('Archibald')
    await waitFor(aucuneVuePressee)
  })

  it('choisir « À traiter » retire « Perdus seuls », qui n’a rien à traiter', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: '/crm/leads?perdus=seuls' })
    await montre('Perdita')
    await userEvent.click(rangee().getByRole('button', { name: /^À traiter/ }))
    await montre('Alpha')
    expect(screen.queryByText('Perdita')).toBeNull()
  })
})
