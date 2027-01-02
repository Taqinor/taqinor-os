import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import contrat from '../../../../../backend/django_core/apps/portail/contract_samples/a_traiter.json'
import virement from '../../../../../backend/django_core/apps/portail/contract_samples/virements_annonces.json'
import liens from '../../../../../backend/django_core/apps/portail/contract_samples/liens_envoyes.json'

vi.mock('../../../api/portailApi', () => ({ default: { admin: { aTraiter: { lire: vi.fn() } } } }))
vi.mock('./LiensEnvoyesAdmin', () => ({ default: ({ commerciale }) => commerciale && 'sa liste de liens' }))
import portailApi from '../../../api/portailApi'
import ATraiterPortail from './ATraiterPortail'
import LiensDeMesClients from './LiensDeMesClients'

const ouvrir = (data) => {
  portailApi.admin.aTraiter.lire.mockResolvedValue({ data })
  render(<MemoryRouter><ATraiterPortail /></MemoryRouter>)
}
const partie = (nom) => screen.findByRole('region', { name: nom })
afterEach(cleanup)

it('MATIN-1 — chaque attente mène là où le geste se fait, corrections du client comprises', async () => {
  ouvrir({ ...contrat.exemple, virements: [virement.exemple], liens: [liens.exemple] })
  const v = within(await partie(/Virements à vérifier/))
  expect(v.getByText(/Corrigé par le client/)).toBeInTheDocument()
  expect(v.getByRole('link', { name: /^Voir le reçu/ })).toHaveAttribute('href', virement.exemple.recu)
  expect(v.getByRole('link', { name: /^Ouvrir la facture/ })).toHaveAttribute('href', `/ventes/factures?facture=${virement.exemple.facture}`)
  expect(within(await partie(/Nouveaux liens/)).getByRole('link', { name: /^Envoyer le lien/ })).toHaveAttribute('href', '/portail/administration?onglet=liens-envoyes')
  const p = within(await partie(/Problèmes/))
  expect(p.getByText('À confier')).toBeInTheDocument()
  expect(p.getByRole('link', { name: /^Ouvrir/ })).toHaveAttribute('href', contrat.exemple.pannes[0].lien)
  expect(within(await partie(/Collègues invités/)).getByText('Pas encore inscrit')).toBeInTheDocument()
})

it('MATIN-1 — une partie interdite est tue, une partie vide le dit ; au-delà de cinq, tout s\'ouvre', async () => {
  const pannes = Array.from({ length: 7 }, (_, i) => ({ ...contrat.exemple.pannes[0], objet: `SAV-${i}` }))
  ouvrir({ virements: [], liens: null, pannes, invites: null })
  expect(await screen.findByText('Aucun virement à vérifier.')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: /Nouveaux liens|Collègues/ })).toBeNull()
  expect(screen.queryByText('SAV-6')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Montrer les 2 autres' }))
  expect(screen.getByText('SAV-6')).toBeInTheDocument()
})

it('MATIN-2 — la commerciale : ses demandes, et un clic jusqu\'à sa liste, jamais vers un écran fermé', async () => {
  portailApi.admin.aTraiter.lire.mockResolvedValue({ data: {
    virements: null, pannes: [contrat.exemple_commerciale], invites: null, liens: [liens.exemple, { ...liens.exemple, id: 99, annule: true }] } })
  render(<MemoryRouter><LiensDeMesClients /></MemoryRouter>)
  const l = within(await partie(/Nouveaux liens/))
  l.getAllByRole('link').forEach((a) => expect(a).toHaveAttribute('href', '/portail/liens-envoyes?onglet=liens-envoyes'))
  // Question U — le problème et où il en est, sans aucun geste.
  const p = within(await partie(/Problèmes/))
  expect(p.getByText('En cours')).toBeInTheDocument()
  expect(p.queryByRole('link')).toBeNull()
  fireEvent.click(l.getByRole('link', { name: /^Envoyer le lien/ }))
  expect(screen.getByText('sa liste de liens')).toBeInTheDocument()
})
