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

describe('Contrôle en page entière : les gestes des lignes', () => {
  it('chaque ligne de chaque liste montrée porte au moins un geste', async () => {
    const page = await monter()
    const rangs = within(page).getAllByTestId('controle-exception-ligne')
    expect(rangs.length).toBeGreaterThan(3)
    for (const r of rangs) expect(within(r).getAllByRole('button').length).toBeGreaterThan(0)
  })

  it('« Reprendre » envoie le canal `reprise` et la ligne part sans attendre la relecture', async () => {
    crmApi.recontacterLead.mockResolvedValue({ data: exempleContrat('crm', 'lead_recontact', 'exemple_reprise') })
    await monter()
    const zone = screen.getByTestId('controle-froid')
    crmApi.getControleSuivi.mockImplementation(() => new Promise(() => {}))
    fireEvent.click(bouton(zone, 'Reprendre'))
    await waitFor(() => expect(within(zone).queryByText('Compte B')).toBeNull())
    expect(crmApi.recontacterLead.mock.calls[0].slice(0, 2)).toEqual([72, { canal: 'reprise' }])
    expect(screen.getByTestId('controle-liste-mises_au_froid')).toHaveFocus()
  })

  it('« Classer » demande sa raison, met au Froid et retire la fiche de « Sans suite »', async () => {
    crmApi.updateLead.mockResolvedValue({ data: {} })
    await monter()
    const zone = screen.getByTestId('controle-sans-suite')
    fireEvent.click(bouton(zone, 'Classer'))
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    fireEvent.click(bouton(zone, 'Trop cher pour lui'))
    await waitFor(() => expect(within(zone).queryByText('Compte A')).toBeNull())
    expect(crmApi.updateLead).toHaveBeenCalledWith(71, { stage: 'COLD', parc_raison: 'trop_cher' })
  })

  it('« Poser une suite » : un suivi déjà fait ne pose rien, l’écran le dit et garde la fiche', async () => {
    crmApi.initialiserRelance.mockResolvedValueOnce({ data: [{ id: 1, statut: 'fait' }] })
    await monter()
    const zone = screen.getByTestId('controle-sans-suite')
    fireEvent.click(bouton(zone, 'Poser une suite'))
    fireEvent.click(bouton(zone, 'Prise de contact'))
    expect(await within(zone).findByRole('alert')).toHaveTextContent('rien n’a été posé')
    expect(within(zone).getByText('Compte A')).toBeInTheDocument()

    crmApi.initialiserRelance.mockResolvedValueOnce({ data: [{ id: 2, statut: 'a_faire' }] })
    fireEvent.click(bouton(zone, 'Réveil'))
    await waitFor(() => expect(within(zone).queryByText('Compte A')).toBeNull())
    expect(crmApi.initialiserRelance.mock.calls[1].slice(0, 2)).toEqual([71, { cadence: 'reveil' }])
  })

  it('un refus du serveur se lit sur la ligne, qui reste', async () => {
    crmApi.recontacterLead.mockRejectedValue({ response: { status: 409, data: { detail: 'Lead archivé : restaurez-le pour le rouvrir.' } } })
    await monter()
    const zone = screen.getByTestId('controle-froid')
    fireEvent.click(bouton(zone, 'Reprendre'))
    expect(await within(zone).findByRole('alert')).toHaveTextContent('Lead archivé')
    expect(within(zone).getByText('Compte B')).toBeInTheDocument()
  })

  it('un report sort une étape de « En retard », jamais des tâches en attente', async () => {
    crmApi.reporterRelanceEtape.mockResolvedValue({ data: {} })
    await monter()
    const reporter = async (zone) => {
      fireEvent.click(within(zone).getAllByRole('button', { name: 'Reporter' })[0])
      fireEvent.change(within(zone).getByLabelText('Reporter au'), { target: { value: '2099-01-05' } })
      fireEvent.click(bouton(zone, 'Reporter à cette date'))
      await waitFor(() => expect(within(zone).queryByTestId('reporter-rapide')).toBeNull())
    }
    const taches = screen.getByTestId('controle-bloc-taches_en_attente')
    await reporter(taches)
    expect(within(taches).getAllByTestId('controle-exception-ligne')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Voir toutes les étapes en retard' }))
    const retards = await screen.findByTestId('controle-retards-ouverts')
    await within(retards).findByText('Compte C')
    crmApi.getControleSuivi.mockImplementation(() => new Promise(() => {}))
    await reporter(retards)
    expect(within(retards).queryByText('Compte C')).toBeNull()
  })
})
