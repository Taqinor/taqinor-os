// Nouveau fichier car : composant neuf
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

/* D-CHL5-94 — le client se corrige depuis la fiche, à tout statut ; le dialogue dit AVANT ce qui suit
   (contrat commité chantier_changement_client), et rien ne part tant qu'il ne l'a pas dit. */
vi.mock('../../../ui', async (origine) => (await import('../../../test/selectNatif')).avecSelectNatif(await origine()))
const http = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: http }))
const crm = vi.hoisted(() => ({ getClients: vi.fn() }))
vi.mock('../../../api/crmApi', () => ({ default: crm }))
const chantiers = vi.hoisted(() => ({}))
vi.mock('../../../api/installationsApi', () => ({ default: chantiers }))
vi.mock('../../../api/recordsApi', () => ({ default: { getAttachments: () => Promise.resolve({ data: [] }) } }))

import CorrigerClient from './CorrigerClient'
import FicheChantier from './FicheChantier'

const apercu = reponseContrat('installations', 'chantier_changement_client').data
const CLIENTS = [{ id: 7, nom: 'Bennani', prenom: 'Youssef' }, { id: 9, nom: 'Alaoui', prenom: 'Sara' }, { id: 11, nom: 'Tazi', prenom: '' }]
const CHANTIER = { id: 101, client: 7, statut: 'planifie', client_nom: 'Youssef Bennani', cloture_verrouillee: false }

const enveloppe = (auth, noeud) => (
  <Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}><MemoryRouter>{noeud}</MemoryRouter></Provider>
)
const monter = (onFait = vi.fn()) => {
  render(enveloppe({ role: 'responsable', permissions: ['installation_gerer'] }, <CorrigerClient installation={CHANTIER} onFait={onFait} />))
  return onFait
}
const ouvrir = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Corriger le client' }))
  const dialogue = await screen.findByRole('alertdialog')
  await waitFor(() => expect(within(dialogue).getByLabelText('Nouveau client')).toBeEnabled())
  return dialogue
}
const choisir = (dialogue, id) => fireEvent.change(within(dialogue).getByLabelText('Nouveau client'), { target: { value: String(id) } })
const changer = (dialogue) => fireEvent.click(within(dialogue).getByRole('button', { name: 'Changer le client' }))

beforeAll(polyfillResizeObserver)
beforeEach(() => {
  vi.clearAllMocks()
  http.get.mockResolvedValue({ data: apercu })
  crm.getClients.mockResolvedValue({ data: { results: CLIENTS, count: CLIENTS.length, next: null } })
  chantiers.updateInstallation = vi.fn(() => Promise.resolve({ data: { ...CHANTIER, client: 9 } }))
  chantiers.getChantierFil = vi.fn(() => Promise.resolve(reponseContrat('installations', 'chantier_fil')))
  chantiers.getChantierArgent = vi.fn(() => Promise.resolve({ data: null }))
})

describe('D-CHL5-94 — CorrigerClient', () => {
  it('dit ce qui suit avant de changer, puis enregistre le client choisi et lui seul', async () => {
    const onFait = monter()
    expect(crm.getClients).not.toHaveBeenCalled()
    const dialogue = await ouvrir()
    expect(within(dialogue).queryByRole('option', { name: 'Bennani Youssef' })).toBeNull()
    choisir(dialogue, 9)
    const listes = [['documents_deplaces', /portail du nouveau client/], ['a_reemettre', /À réémettre/], ['signes_inchanges', /inchangés/]]
    for (const [cle, titre] of listes) {
      const liste = await within(dialogue).findByRole('list', { name: titre })
      expect(within(liste).getAllByRole('listitem').map((li) => li.textContent)).toEqual(apercu[cle])
    }
    expect(http.get).toHaveBeenCalledWith('/installations/chantiers/101/changement-client/', expect.objectContaining({ params: { client: '9' } }))
    expect(chantiers.updateInstallation).not.toHaveBeenCalled()
    changer(dialogue)
    await waitFor(() => expect(onFait).toHaveBeenCalledTimes(1))
    expect(chantiers.updateInstallation).toHaveBeenCalledWith(101, { client: 9 }, { suppressErrorToast: true })
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('rien ne part sans client choisi, ni tant que ce qui suit n’est pas arrivé', async () => {
    http.get.mockReturnValue(new Promise(() => {}))
    monter()
    const dialogue = await ouvrir()
    changer(dialogue)
    expect(within(dialogue).getByRole('alert')).toHaveTextContent('Choisissez le nouveau client.')
    choisir(dialogue, 9)
    changer(dialogue)
    expect(within(dialogue).getByRole('alert')).toHaveTextContent('Attendez de voir')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(chantiers.updateInstallation).not.toHaveBeenCalled()
  })

  it('la réponse d’un premier choix ne s’affiche pas sous le second', async () => {
    let premiere
    http.get.mockImplementationOnce(() => new Promise((r) => { premiere = r }))
      .mockResolvedValueOnce({ data: { ...apercu, documents_deplaces: [], a_reemettre: [], signes_inchanges: [] } })
    monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    choisir(dialogue, 11)
    expect(await within(dialogue).findByText(/Aucun document ne change de client/)).toBeInTheDocument()
    premiere({ data: apercu })
    await Promise.resolve()
    expect(within(dialogue).queryByText(apercu.documents_deplaces[0])).toBeNull()
  })

  it('un refus du serveur se lit sur la carte et le choix est gardé', async () => {
    chantiers.updateInstallation.mockRejectedValue({ response: { status: 400, data: { detail: 'Le chantier est clôturé.' } } })
    const onFait = monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    await within(dialogue).findByRole('list', { name: /À réémettre/ })
    changer(dialogue)
    expect(await screen.findByRole('alert')).toHaveTextContent('Le chantier est clôturé.')
    expect(onFait).not.toHaveBeenCalled()
    expect(within(await ouvrir()).getByLabelText('Nouveau client')).toHaveValue('9')
  })

  it('« Annuler » du passe-outre n’est pas dit comme un échec', async () => {
    chantiers.updateInstallation.mockRejectedValue({ response: { status: 409, data: { detail: 'Chantier clôturé.', passe_outre: 'directeur' } } })
    monter()
    const dialogue = await ouvrir()
    choisir(dialogue, 9)
    await within(dialogue).findByRole('list', { name: /À réémettre/ })
    changer(dialogue)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Corriger le client' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('liste des clients illisible : dit, avec « Réessayer »', async () => {
    crm.getClients.mockRejectedValueOnce(new Error('coupure'))
    monter()
    fireEvent.click(screen.getByRole('button', { name: 'Corriger le client' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("La liste des clients n'a pas pu être lue.")
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByLabelText('Nouveau client')).toBeEnabled())
  })
})

describe('D-CHL5-94 — qui voit « Corriger le client » sur la fiche', () => {
  const BUREAU = { role: 'responsable', role_nom: 'Responsable', permissions: ['installation_voir', 'installation_gerer'] }
  const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: [...BUREAU.permissions, 'passe_outre_directeur'] }
  const TECHNICIEN = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }
  it.each([
    ['bureau, avant clôture', BUREAU, {}, true],
    ['bureau, après clôture', BUREAU, { statut: 'cloture', cloture_verrouillee: true }, false],
    ['Directeur, après clôture', DIRECTEUR, { statut: 'cloture', cloture_verrouillee: true }, true],
    ['Technicien', TECHNICIEN, { peut_modifier: false }, false],
  ])('%s', async (_nom, auth, etat, attendu) => {
    render(enveloppe(auth, <FicheChantier installation={{ ...CHANTIER, ...etat }} />))
    const carte = await screen.findByRole('region', { name: 'Le client' })
    expect(within(carte).queryAllByRole('button', { name: 'Corriger le client' })).toHaveLength(attendu ? 1 : 0)
  })
})
