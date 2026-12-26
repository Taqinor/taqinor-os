import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import ReceptionChantier from './ReceptionChantier'

/* Nouveau fichier car : `ReceptionChantier.test.jsx` atteignait 2000 lignes. Ici, ce que la réception
   offre au client : ses messages WhatsApp prêts et l'accès à son espace. */

vi.mock('../../../api/installationsApi', () => ({
  default: {
    getInstallation: vi.fn(), getRecette: vi.fn(), getRecettePompage: vi.fn(),
    getReservesChantier: vi.fn(), ajouterReserveChantier: vi.fn(), leverReserveChantier: vi.fn(),
    retirerReserveChantier: vi.fn(), modifierReserveChantier: vi.fn(), noterRemiseClient: vi.fn(), creerAccesClient: vi.fn(), joindrePhotoReserveChantier: vi.fn(),
    getPackRemise: vi.fn(), genererPackRemise: vi.fn(), getChantierArgent: vi.fn(), getChantierReception: vi.fn(),
  },
}))
vi.mock('../../../api/documentsApi', () => ({
  default: {
    dossierContrats: vi.fn(), emettreActe: vi.fn(), signerActe: vi.fn(), acte: vi.fn(),
    pdfActe: vi.fn(), whatsappActe: vi.fn(),
  },
}))
vi.mock('../../../api/recordsApi', () => ({ default: { uploadAttachment: vi.fn() } }))
vi.mock('../../../utils/downloadBlob', () => ({ downloadBlob: vi.fn() }))
// File hors ligne du terminal : état piloté par le test (jamais IndexedDB).
const file = vi.hoisted(() => ({ etat: { online: true, pending: 0, pendingPhotos: 0 } }))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => file.etat }))

const chantier = (extra = {}) => {
  const { data } = reponseContrat('installations', 'chantier_pret_a_poser')
  return { data: { id: 101, reference: 'CHT-202612-0101', type_installation: 'residentiel', ...data, ...extra } }
}
const dossier = (annule = false) => {
  const { data } = reponseContrat('documents', 'dossier_contractuel')
  if (!annule) return { data }
  return { data: {
    ...data,
    chantier: { ...data.chantier, annule: true },
    actes: data.actes.map((a) => (a.type === 'pv_reception'
      ? { ...a, statut: 'annule', peut_emettre: false, peut_signer: false } : a)),
  } }
}

function preparer({ argent = reponseContrat('installations', 'chantier_argent'), inst = chantier(), dos = dossier() } = {}) {
  installationsApi.getInstallation.mockResolvedValue(inst)
  installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci'))
  installationsApi.getReservesChantier.mockResolvedValue({ data: [] })
  installationsApi.getPackRemise.mockResolvedValue({ data: { pieces: [], complet: false, persiste: true } })
  documentsApi.dossierContrats.mockResolvedValue(dos)
  // Par défaut la route de la réception ne répond pas (lecture refusée) : l'écran s'en passe.
  installationsApi.getChantierReception.mockRejectedValue({ response: { status: 403 } })
  if (argent instanceof Error) installationsApi.getChantierArgent.mockRejectedValue(argent)
  else installationsApi.getChantierArgent.mockResolvedValue(argent)
}
const monter = () => render(<MemoryRouter initialEntries={['/chantiers/reception?id=101']}><ConfirmProvider><ReceptionChantier /></ConfirmProvider></MemoryRouter>)

describe('Réception — messages au client et accès à son espace', () => {
  beforeAll(polyfillResizeObserver)
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('D-CHL5-43 · réserve levée : le message au client s’ouvre en un toucher, ou le motif se dit', async () => {
    preparer()
    const reception = reponseContrat('installations', 'chantier_reception').data
    const levee = reception.reserves.find((r) => r.id === 16)
    const { wa_url: lien } = reception.messages_client.reserves_levees[0]
    const avant = { ...reception, reserves: [{ ...levee, statut: 'ouverte', levee_le: null }], messages_client: { motif: null, reserves_levees: [] } }
    installationsApi.getChantierReception.mockResolvedValue({ data: avant })
    installationsApi.leverReserveChantier.mockImplementation(async () => {
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, reserves: [levee] } })
      return { data: levee }
    })
    const { unmount } = monter()
    const bouton = await screen.findByRole('button', { name: 'Lever' })
    expect(screen.queryByRole('link', { name: /Prévenir le client/ })).toBeNull()
    fireEvent.click(bouton)
    fireEvent.click(await screen.findByRole('button', { name: 'Lever la réserve' }))
    expect(await screen.findByText('Réserve levée.')).toBeInTheDocument()
    const pret = (await screen.findAllByRole('link', { name: 'Prévenir le client par WhatsApp' })).at(-1)
    expect(pret).toHaveAttribute('href', lien)
    unmount()

    const motif = 'Aucun numéro de contact sur la fiche'
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, reserves: [levee], messages_client: { motif, reserves_levees: [] } } })
    monter()
    fireEvent.click(await screen.findByRole('button', { name: '1 levée' }))
    expect(await screen.findByText(`Pas de message au client : ${motif}`)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Prévenir le client/ })).toBeNull()
  })
  it('D-CHL5-44 · réception signée : « votre dossier est prêt » en un toucher, ou ce qui manque se dit', async () => {
    const base = dossier().data
    preparer({ dos: { data: { ...base, actes: base.actes.map((a) => (a.type === 'pv_reception' ? { ...a, statut: 'signe' } : a)) } } })
    const reception = reponseContrat('installations', 'chantier_reception').data
    const nom = 'Dire au client que son dossier est prêt'
    installationsApi.getChantierReception.mockResolvedValue({ data: reception })
    monter()
    await screen.findByText('Réception signée')
    expect(screen.getByRole('link', { name: nom })).toHaveAttribute('href', reception.messages_client.dossier.wa_url)
    cleanup()

    const motif = 'il manque au dossier : Garanties matériel & production'
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, messages_client: { ...reception.messages_client, dossier: { wa_url: null, motif } } } })
    monter()
    expect(await screen.findByText(`Pas de message au client : ${motif}`)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: nom })).toBeNull()
    cleanup()

    // Pour qui n'écrit pas au client (`messages_client` null) : ni lien ni phrase.
    installationsApi.getChantierReception.mockResolvedValue({ data: { ...reception, messages_client: null } })
    monter()
    await screen.findByText('Réception signée')
    expect(screen.queryByRole('link', { name: nom })).toBeNull()
    expect(screen.queryByText(/Pas de message au client/)).toBeNull()
  })
  it('D-CHL5-46 · « Créer l’accès du client » : un geste, le résultat dit ; accès existant ou droit absent, pas de bouton', async () => {
    preparer()
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const { data: cree } = reponseContrat('installations', 'chantier_acces_client')
    const servir = (acces_client) => installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, acces_client } })
    const bouton = () => screen.queryByRole('button', { name: "Créer l'accès du client" })
    servir(recu.acces_client)
    monter()
    await screen.findByRole('button', { name: "Créer l'accès du client" })

    // Refusé (client sans e-mail) : la phrase du serveur, et le bouton reste.
    installationsApi.creerAccesClient.mockRejectedValueOnce({ response: { status: 409, data: { detail: "Ajoutez l'e-mail du client." } } })
    fireEvent.click(bouton())
    expect(await screen.findByText("Ajoutez l'e-mail du client.")).toBeInTheDocument()
    await waitFor(() => expect(bouton()).toBeEnabled())

    installationsApi.creerAccesClient.mockImplementation(async () => { servir(cree.acces_client); return { data: cree } })
    fireEvent.click(bouton())
    expect(await screen.findByText(cree.detail)).toBeInTheDocument()
    expect(installationsApi.creerAccesClient).toHaveBeenLastCalledWith(101)
    expect(bouton()).toBeNull()
    cleanup()

    for (const [acces, phrase] of [
      [{ etat: 'actif', peut_creer: false }, 'Le client a déjà un accès à son espace.'],
      [{ etat: 'absent', peut_creer: false }, /un administrateur peut le créer/],
      [{ etat: 'retire', peut_creer: false }, /il se rouvre dans « Portail client »/],
    ]) {
      servir(acces)
      monter()
      expect(await screen.findByText(phrase)).toBeInTheDocument()
      expect(bouton()).toBeNull()
      cleanup()
    }
  })
  it('la carte des identifiants dit l’état réel de l’accès : partie dès qu’il existe, à la création comme à la réouverture', async () => {
    preparer()
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: true, pieces: [
      { type: 'monitoring', libelle: 'Accès monitoring / application', reference: null, present: false, obligatoire: false, detail: '' },
    ] } })
    const recu = reponseContrat('installations', 'chantier_reception', 'exemple_avant_signature').data
    const { data: cree } = reponseContrat('installations', 'chantier_acces_client')
    const servir = (acces_client) => installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, acces_client } })
    const carte = () => document.querySelector('.ch-reception__identifiants')
    servir(recu.acces_client)
    installationsApi.creerAccesClient.mockImplementation(async () => { servir(cree.acces_client); return { data: cree } })
    monter()
    const bouton = await screen.findByRole('button', { name: "Créer l'accès du client" })
    await waitFor(() => expect(carte()).toHaveTextContent("Identifiants de l'applicationPas encore créés."))
    expect(carte()).not.toHaveTextContent('ailleurs')
    fireEvent.click(bouton)
    expect(await screen.findByText(cree.detail)).toBeInTheDocument()
    await waitFor(() => expect(carte()).toBeNull())
    cleanup()

    for (const [etat, phrase] of [['actif', 'Le client a déjà un accès à son espace.'], ['retire', /il se rouvre dans « Portail client »/]]) {
      servir({ etat, peut_creer: false })
      monter()
      expect(await screen.findByText(phrase)).toBeInTheDocument()
      expect(carte()).toBeNull()
      cleanup()
    }
  })
})
