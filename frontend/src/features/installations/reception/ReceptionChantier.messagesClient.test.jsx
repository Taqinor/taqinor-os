import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { MemoryRouter } from 'react-router-dom'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import ReceptionChantier from './ReceptionChantier'
import { dossier, preparer } from './aidesDeTest'

const feuille = readFileSync(`${globalThis.process.cwd()}/src/styles/chantiers/71-reception.css`, 'utf8')

/* Nouveau fichier car : `ReceptionChantier.test.jsx` atteignait 2000 lignes. Ici, ce que la réception
   offre au client : ses messages WhatsApp prêts et l'accès à son espace. */

vi.mock('../../../api/installationsApi')
vi.mock('../../../api/documentsApi')
vi.mock('../../../api/recordsApi', () => ({ default: { uploadAttachment: vi.fn() } }))
vi.mock('../../../utils/downloadBlob', () => ({ downloadBlob: vi.fn() }))
// File hors ligne du terminal : état piloté par le test (jamais IndexedDB).
const file = vi.hoisted(() => ({ etat: { online: true, pending: 0, pendingPhotos: 0 } }))
vi.mock('../offline/useFieldOutbox', () => ({ useFieldOutbox: () => file.etat }))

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
    installationsApi.getPackRemise.mockResolvedValue({ data: { complet: false, persiste: false, pieces: [] } })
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
    // La carte de la maquette porte le geste : rien d'autre ne le répète dessous.
    const bouton = await screen.findByRole('button', { name: "Créer maintenant l'accès du client" })
    expect(bouton).toHaveTextContent(/^Créer maintenant$/)
    expect(carte()).toContainElement(bouton)
    expect(carte()).toHaveTextContent("Identifiants de l'applicationà créer avec le clientCréer maintenant")
    expect(screen.queryByRole('button', { name: "Créer l'accès du client" })).toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByText(cree.detail)).toBeInTheDocument()
    expect(installationsApi.creerAccesClient).toHaveBeenLastCalledWith(101)
    await waitFor(() => expect(carte()).toBeNull())
    cleanup()

    // Compte sans ce droit : la carte dit qui le fait, sans bouton mort ni seconde phrase.
    servir({ etat: 'absent', peut_creer: false })
    monter()
    await waitFor(() => expect(carte()).toHaveTextContent(/à créer avec le client par un administrateur$/))
    expect(screen.queryByRole('button', { name: /Créer/ })).toBeNull()
    expect(screen.queryByText(/n'a pas encore d'accès à son espace/)).toBeNull()
    cleanup()

    for (const [etat, phrase] of [['actif', 'Le client a déjà un accès à son espace.'], ['retire', /il se rouvre dans « Portail client »/]]) {
      servir({ etat, peut_creer: false })
      monter()
      expect(await screen.findByText(phrase)).toBeInTheDocument()
      expect(carte()).toBeNull()
      cleanup()
    }
  })
  it('ce que reçoit le client : les deux phrases de la maquette, tues quand aucun message ne peut lui partir', async () => {
    const emis = dossier().data
    const aSigner = { data: { ...emis, actes: emis.actes.map((a) => (a.type === 'pv_reception' ? { ...a, statut: 'emis', peut_emettre: false, peut_signer: true } : a)) } }
    const recu = reponseContrat('installations', 'chantier_reception').data
    const lire = async (argent, messages_client) => {
      preparer({ dos: aSigner, argent: reponseContrat('installations', 'chantier_argent', argent) })
      installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves: [], messages_client } })
      monter()
      const reserves = await screen.findByText(/^Une réserve n'empêche pas de signer\./)
      const lu = [reserves.textContent, document.querySelector('.ch-reception__apres').textContent.replace(/\s+/g, ' ')]
      cleanup()
      return lu
    }
    const pret = { motif: null, reserves_levees: [], dossier: null }
    expect(await lire('exemple_deux_paiements', pret)).toEqual([
      "Une réserve n'empêche pas de signer. Le client est prévenu quand elle est levée.",
      'Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent, le solde de 24 300 DH est à facturer.'])
    // La prochaine facture n'est pas tout ce qui reste : on ne l'appelle pas « le solde ».
    expect((await lire('exemple', pret))[1]).toBe('Après la signature : le client reçoit son dossier par WhatsApp, ses garanties démarrent. Reste à régler sur la vente : 43 400 DH · à facturer : 40 % à la livraison du matériel.')
    const muet = await lire('exemple_deux_paiements', { ...pret, motif: 'Aucun numéro de contact sur la fiche' })
    expect(muet[0]).toBe("Une réserve n'empêche pas de signer.")
    expect(muet[1]).not.toMatch(/WhatsApp|garanties démarrent/)
  })
  it('« Dicter » écrit dans le champ de la réserve ; « Ajouter » paraît avec le texte', async () => {
    let ecoute = null
    window.SpeechRecognition = class { constructor() { ecoute = this } start() {} stop() {} }
    try {
      preparer()
      monter()
      const dicter = await screen.findByRole('button', { name: 'Dicter la réserve' })
      expect(dicter).toHaveTextContent(/^Dicter$/)
      expect(screen.queryByRole('button', { name: 'Ajouter' })).toBeNull()
      fireEvent.click(dicter)
      expect(dicter).toHaveTextContent(/^Arrêter$/)
      act(() => ecoute.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'Goulotte à refixer' }], { isFinal: true })] }))
      expect(screen.getByLabelText('Ajouter une réserve')).toHaveValue('Goulotte à refixer')
      expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled()
    } finally { delete window.SpeechRecognition }
  })
  it('FID6-5 · la réserve ajoutée est amenée sous les yeux et sa phrase se lit au-dessus de la liste', async () => {
    preparer()
    const recu = reponseContrat('installations', 'chantier_reception').data
    const base = { ...recu.reserves[0], statut: 'ouverte', bloquante: false, retrait: null }
    const servir = (...reserves) => installationsApi.getChantierReception.mockResolvedValue({ data: { ...recu, reserves } })
    const nouvelle = { ...base, id: 902, description: 'Joint à reprendre' }
    servir({ ...base, id: 901 })
    installationsApi.ajouterReserveChantier.mockImplementation(async () => { servir({ ...base, id: 901 }, nouvelle); return { data: nouvelle } })
    const vues = []
    Element.prototype.scrollIntoView = function voir(choix) { vues.push([this.textContent, choix]) }
    try {
      monter()
      const champ = await screen.findByLabelText('Ajouter une réserve')
      expect(vues).toEqual([])
      fireEvent.change(champ, { target: { value: nouvelle.description } })
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
      await waitFor(() => expect(vues).toHaveLength(1))
      expect(vues[0][0]).toContain(nouvelle.description)
      expect(vues[0][1]).toEqual({ block: 'nearest' })
      const phrase = screen.getByText(`Réserve notée : « ${nouvelle.description} ». Elle s'affiche dans la liste ci-dessous.`)
      expect(phrase.compareDocumentPosition(document.querySelector('.ch-reception__liste')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    } finally { delete Element.prototype.scrollIntoView }
  })
  it('les deux lignes d’une pièce remise se touchent : l’écart ne vaut qu’entre les colonnes, le filet reste dégagé', () => {
    const grille = feuille.slice(feuille.indexOf('.ch-reception__coche:has(small):has(.ch-reception__droit) {'))
    expect(grille.slice(0, grille.indexOf('}'))).toMatch(/gap: 0 12px;/)
  })
})
