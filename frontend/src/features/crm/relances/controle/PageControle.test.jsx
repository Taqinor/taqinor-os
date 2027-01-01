import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../../../test/fixtures/contractSamples'

/* L5S-161/162/163/165/166 — le contrôle en page entière, monté par son bloc (`pleine`). Charge utile : les
   exemples committés de `controle_suivi.json`, noms remplacés par des noms neutres. */
vi.mock('../../../../api/crmApi', () => ({
  default: {
    getControleSuivi: vi.fn(), getRelanceEtapesSuivi: vi.fn(), recontacterLead: vi.fn(),
    initialiserRelance: vi.fn(), updateLead: vi.fn(), reporterRelanceEtape: vi.fn(),
  },
}))
vi.mock('../../../../hooks/useHasPermission', () => ({ useIsAdminOrResponsable: () => true }))
vi.mock('../../../../lib/toast', () => ({ toastSuccess: vi.fn(), toastError: vi.fn(), toastInfo: vi.fn() }))

import crmApi from '../../../../api/crmApi'
import ControleSuiviPanel from '../../../../pages/crm/ControleSuiviPanel'

const BASE = exempleContrat('crm', 'controle_suivi')
const ALERTE = exempleContrat('crm', 'controle_suivi', 'exemple_alerte')
const LISTE = exempleContrat('crm', 'controle_suivi', 'exemple_liste')
const SANS = { ...ALERTE.exceptions.sans_prochaine_etape.lignes[0], lead: 71, lead_nom: 'Compte A' }
const FROID = { ...BASE.exceptions.mises_au_froid.lignes[0], lead: 72, lead_nom: 'Compte B' }
const ETAPE = { ...BASE.exceptions.en_retard.lignes[0], lead: 73, lead_nom: 'Compte C' }
const DONNEES = {
  ...BASE,
  exceptions: {
    ...BASE.exceptions,
    sans_prochaine_etape: { total: 1, sans_responsable: 0, lignes: [SANS] },
    mises_au_froid: { total: 1, lignes: [FROID] },
  },
}

let servi
/** `n` lignes d'étape distinctes, à la forme de la liste du contrat. */
const lignes = (n, debut = 0) => Array.from({ length: n }, (_, i) => ({
  ...LISTE.lignes[0], etape: 9000 + debut + i, lead: 900 + debut + i, lead_nom: `Compte ${debut + i}`,
}))

beforeEach(() => {
  servi = DONNEES
  crmApi.getControleSuivi.mockImplementation(({ liste, page, owner }) => {
    if (!liste) return Promise.resolve({ data: servi })
    const total = liste === 'en_retard' ? (owner ? 1 : 2) : servi.verdict.comptes[liste]
    const toutes = liste === 'en_retard' ? [ETAPE, ...lignes(1)].slice(0, total) : lignes(total)
    return Promise.resolve({ data: { ...servi, liste: { ...LISTE, cle: liste, page, total, lignes: toutes.slice((page - 1) * 50, page * 50) } } })
  })
})
afterEach(() => { cleanup(); vi.clearAllMocks(); window.localStorage.clear() })

async function monter() {
  render(<MemoryRouter><ControleSuiviPanel pleine /></MemoryRouter>)
  return screen.findByTestId('controle-page')
}
const bouton = (zone, name) => within(zone).getByRole('button', { name })
const listesLues = () => crmApi.getControleSuivi.mock.calls.map(([p]) => p).filter((p) => p.liste)

describe('Contrôle en page entière : les nombres', () => {
  it('« points à voir » = retards + fiches sans suite, les deux nombres de la page', async () => {
    await monter()
    expect(screen.getByRole('heading', { name: '3 points à voir' })).toBeInTheDocument()
    expect(screen.getByTestId('controle-nuit')).toHaveTextContent('2')
    expect(screen.getByTestId('controle-carte-sans-suite')).toHaveTextContent('1 fiche')
  })

  it('une barre par personne, dans l’ordre servi, longue de son nombre sur le plus grand ; zéro ne s’ouvre pas', async () => {
    await monter()
    const part = (id) => screen.getByTestId(`controle-barre-${id}`).querySelector('i').style.getPropertyValue('--part')
    expect([...screen.getByTestId('controle-nuit').querySelectorAll('li')].map((li) => li.dataset.testid))
      .toEqual(DONNEES.commerciaux.map((c) => `controle-barre-${c.id}`))
    expect(part(7)).toBe('1')
    expect(part(3)).toBe('0')
    expect(within(screen.getByTestId('controle-barre-3')).queryByRole('button')).toBeNull()
  })

  it('une barre ouvre les retards de cette personne seulement', async () => {
    await monter()
    fireEvent.click(within(screen.getByTestId('controle-barre-7')).getByRole('button'))
    const zone = await screen.findByTestId('controle-retards-ouverts')
    await within(zone).findByText('Compte C')
    expect(within(zone).getAllByTestId('controle-exception-ligne')).toHaveLength(1)
    expect(listesLues()).toEqual([{ jours: 14, liste: 'en_retard', page: 1, owner: 7 }])
  })

  it('les six sorts font le total annoncé, et chacun ouvre autant de lignes que son nombre', async () => {
    await monter()
    const sorts = ['faites', 'tentees_sans_joindre', 'reportees', 'sautees', 'retirees', 'ouvertes']
    const comptes = DONNEES.verdict.comptes
    expect(screen.getByTestId('controle-sorts')).toHaveTextContent(`${comptes.total} étapes`)
    let somme = 0
    for (const cle of sorts) {
      const rang = screen.getByTestId(`controle-sort-${cle}`)
      const b = within(rang).getByRole('button')
      somme += Number(b.textContent)
      fireEvent.click(b)
      await waitFor(() => expect(within(rang).getAllByTestId('controle-exception-ligne')).toHaveLength(comptes[cle]))
    }
    expect(somme).toBe(comptes.total)
  })

  it('au-delà d’une page, « Voir la suite » lit la suivante et garde les lignes lues', async () => {
    servi = { ...DONNEES, verdict: { ...DONNEES.verdict, comptes: { ...DONNEES.verdict.comptes, faites: 60, total: 79 } } }
    await monter()
    const rang = screen.getByTestId('controle-sort-faites')
    fireEvent.click(within(rang).getByRole('button'))
    fireEvent.click(await within(rang).findByRole('button', { name: 'Voir la suite (encore 10 lignes)' }))
    await waitFor(() => expect(within(rang).getAllByTestId('controle-exception-ligne')).toHaveLength(60))
  })

  it('une liste qui n’arrive pas le dit et se relance, sans toucher aux nombres', async () => {
    await monter()
    crmApi.getControleSuivi.mockRejectedValueOnce(new Error('réseau'))
    const rang = screen.getByTestId('controle-sort-faites')
    fireEvent.click(within(rang).getByRole('button'))
    await within(rang).findByText('La liste n’est pas arrivée.')
    fireEvent.click(bouton(rang, 'Réessayer'))
    await waitFor(() => expect(within(rang).getAllByTestId('controle-exception-ligne')).toHaveLength(31))
  })

  it('une panne est écrite, jamais « Rien à signaler »', async () => {
    crmApi.getControleSuivi.mockRejectedValue(new Error('réseau'))
    render(<MemoryRouter><ControleSuiviPanel pleine /></MemoryRouter>)
    await screen.findByTestId('controle-panne')
    expect(screen.queryByText('Rien à signaler')).toBeNull()
  })
})
