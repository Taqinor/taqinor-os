import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../../api/axios'
import ConfirmProvider from '../../providers/ConfirmProvider'
import VirementEffectue from '../portail/client/VirementEffectue'
import DevisDossier from '../portail/dossier/DevisDossier'
import CommentPayer from '../portail/client/CommentPayer'
import PortailClientContrats from '../portail/client/PortailClientContrats'
import PortailClientDevis from '../portail/client/PortailClientDevis'
import PortailClientEquipe from '../portail/client/PortailClientEquipe'
import PortailClientLivraisons from '../portail/client/PortailClientLivraisons'
import { RetourGeste } from '../portail/client/SuiteDuGeste'
import { CIBLES } from '../portail/cibles'
import PortailClientSav from '../portail/client/PortailClientSav'
import InterventionRapportPublicPage from '../../pages/installations/InterventionRapportPublicPage'
import InterventionSuiviPublicPage from '../../pages/installations/InterventionSuiviPublicPage'
import TicketSuiviPage from '../../pages/sav/TicketSuiviPage'
import { Card } from '../../ui'
import { SANS_REPONSE } from './envoi'
import CoordonneesSociete from './CoordonneesSociete'
import { exempleContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(() => Promise.resolve({ data: {} })) } }))

const ouvrir = (page) => render(
  <MemoryRouter initialEntries={['/p/tok']}>
    <ConfirmProvider><Routes><Route path="/p/:token" element={page} /></Routes></ConfirmProvider>
  </MemoryRouter>)

beforeEach(() => { sessionStorage.clear(); vi.clearAllMocks() })

describe('A11Y — pages par lien', () => {
  it.each([['suivi', <InterventionSuiviPublicPage key="s" />], ['compte rendu', <InterventionRapportPublicPage key="r" />], ['ticket', <TicketSuiviPage key="t" />]])(
    'A11Y-1 : lien mort (%s) — un seul contenu principal, un titre de niveau 1', async (...[, page]) => {
      api.get.mockRejectedValue({ response: { status: 404, data: {} } })
      ouvrir(page)
      expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
      expect(screen.getAllByRole('main')).toHaveLength(1)
    })

  it('A11Y-2 : ouvrir un formulaire y met le clavier ; annuler le rend au bouton ; jamais au chargement', () => {
    const devis = { id: 2, reference: 'DEV-2', statut: 'envoye', url: null, repondable: true, reponse: null }
    render(<DevisDossier token="a" devis={[devis]} onRepondu={() => {}} />)
    expect(document.body).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Demander une modification' }))
    expect(screen.getByRole('textbox')).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByRole('button', { name: 'Demander une modification' })).toHaveFocus()
  })

  it('A11Y-3 : le bouton du virement nomme sa facture', () => {
    render(<VirementEffectue facture={{ id: 1, reference: 'FAC-1', montant_du: '1200.00' }} onAnnonce={() => {}} />)
    expect(screen.getByRole('button', { name: 'J’ai effectué le virement de la facture FAC-1' })).toBeInTheDocument()
  })

  it('A11Y-4 : une carte de liste est un élément de liste', () => {
    render(<ul><Card as="li">a</Card></ul>)
    expect(screen.getByRole('listitem')).toHaveTextContent('a')
  })
})

describe('A11Y — espace client à onglets et « Votre dossier »', () => {
  const servir = (reponses) => api.get.mockImplementation((url) => {
    const cle = Object.keys(reponses).find((k) => url.includes(k))
    return Promise.resolve({ data: cle ? reponses[cle] : { results: [] } })
  })

  it('A11Y-11 : au doigt, champs et liens-boutons font 44 px, le téléphone de la société aussi sur tablette', () => {
    expect(CIBLES).toBe('pointer-coarse:[&_:is(input,select,a)]:min-h-11')
    render(<CoordonneesSociete societe={{ telephone: '+212500000000' }} />)
    expect(screen.getByRole('link')).toHaveClass('min-h-11')
    expect(screen.getByRole('link').className).not.toMatch(/min-h-0/)
  })

  it('A11Y-12 : la réponse à un envoi prend le clavier, et se lit (vert foncé)', async () => {
    render(<RetourGeste ok="Invitation envoyée." erreur={null} />)
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.getByRole('status')).toHaveClass('text-success-text')
  })

  it('A11Y-12 : la preuve de livraison ouverte prend le clavier', async () => {
    servir({ '/preuve': {}, livraisons: { results: [{ id: 4, reference: 'BL-4', statut: 'livree', statut_display: 'Livrée', articles: [], pod_disponible: true }] } })
    ouvrir(<PortailClientLivraisons />)
    const bouton = await screen.findByRole('button', { name: 'Voir la preuve de livraison' })
    expect(bouton).toHaveAccessibleDescription('BL-4')
    fireEvent.click(bouton)
    await waitFor(() => expect(bouton).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByText('BL-4').closest('li')).toContainElement(document.activeElement))
  })

  it('A11Y-12 : devis signé — la liste reste en place et le clavier va à sa carte', async () => {
    const liste = exempleContrat('portail', 'mes_devis_liste')
    const d = { ...liste.results[0], deux_options: false, options: null, exige_identite_entreprise: false }
    api.get.mockResolvedValueOnce({ data: { results: [d] } })
      .mockResolvedValueOnce({ data: { results: [{ ...d, acceptable: false, accepte: true }] } })
    ouvrir(<PortailClientDevis />)
    const accepter = await screen.findByRole('button', { name: 'Accepter' })
    expect(accepter).toHaveAccessibleDescription(d.reference)
    fireEvent.click(accepter)
    fireEvent.change(screen.getByLabelText('Votre nom'), { target: { value: 'N A' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer l’acceptation' }))
    await waitFor(() => expect(document.getElementById(`devis-${d.id}`)).toHaveFocus())
  })

  it('A11Y-13 : plusieurs lignes, même bouton — chacun est décrit par sa ligne', async () => {
    servir({ contrats: { results: ['Rabat', 'Tanger'].map((chantier, id) => ({ id, chantier, actif: true })) } })
    ouvrir(<PortailClientContrats />)
    const champs = await screen.findAllByRole('textbox', { name: 'Message (facultatif)' })
    expect(champs[1]).toHaveAccessibleDescription('Tanger')
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleDescription('Rabat')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  it('A11Y-13 : « Refuser » et « Révoquer » disent quoi, et qui', async () => {
    const { unmount } = render(<DevisDossier token="a" onRepondu={() => {}} devis={['DEV-1', 'DEV-2'].map((reference, id) => (
      { id, reference, statut: 'envoye', url: null, repondable: true, reponse: null }))} />)
    expect(screen.getAllByRole('button', { name: 'Refuser' })[1]).toHaveAccessibleDescription('DEV-2')
    unmount()
    servir({ equipe: { peut_gerer: true, results: [{ id: 3, email: 'a@exemple.ma', statut: 'acceptee' }] } })
    ouvrir(<PortailClientEquipe />)
    expect(await screen.findByRole('button', { name: 'Révoquer' })).toHaveAccessibleDescription('a@exemple.ma')
    expect(screen.getByRole('listitem')).toHaveTextContent('a@exemple.ma')
  })

  it('A11Y-14 : texte à 200 % — les boutons passent à la ligne, « Copier » va sous sa valeur', () => {
    render(<VirementEffectue facture={{ id: 1, reference: 'FAC-1', montant_du: '1' }} onAnnonce={() => {}} />)
    expect(screen.getByRole('button')).toHaveClass('whitespace-normal', 'max-w-full')
    cleanup()
    render(<CommentPayer paiement={{ montant: '1', reference: 'FAC-1', virement: { rib: '0', beneficiaire: 'X' } }} />)
    expect(screen.getAllByRole('button')[0].parentElement).toHaveClass('flex-wrap')
  })
})

it('RES-6 : demande SAV du portail sans réponse — on le dit, et la page rechargée garde le texte', async () => {
  api.get.mockResolvedValue({ data: { results: [] } })
  api.post.mockRejectedValueOnce(new Error('Network Error'))
  const { unmount } = ouvrir(<PortailClientSav />)
  fireEvent.change(await screen.findByLabelText('Sujet'), { target: { value: 'Onduleur muet' } })
  fireEvent.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(SANS_REPONSE))
  unmount()
  ouvrir(<PortailClientSav />)
  expect(await screen.findByLabelText('Sujet')).toHaveValue('Onduleur muet')
})
