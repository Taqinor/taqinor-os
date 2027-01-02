import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('../api/recordsApi', () => ({
  default: {
    getAttachments: vi.fn(),
    uploadAttachment: vi.fn(),
    deleteAttachment: vi.fn(() => Promise.resolve({})),
    restaurerAttachment: vi.fn(() => Promise.resolve({})),
    renommerAttachment: vi.fn(() => Promise.resolve({})),
  },
}))
vi.mock('../ui/Toaster', () => ({
  Toaster: () => null, toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}))
vi.mock('../hooks/useHasPermission', () => ({ useIsAdmin: () => true }))
const telephone = vi.hoisted(() => ({ oui: false }))
vi.mock('../hooks/useEstTelephone', () => ({ default: () => telephone.oui }))
const decoder = vi.hoisted(() => vi.fn(async (f) => f))
// jsdom ne décode aucune image : la compression rend le fichier tel quel.
vi.mock('../ui/file-utils', async (original) => ({ ...(await original()), compressImage: decoder }))
vi.mock('../api/axios', () => ({ default: { post: vi.fn(() => Promise.resolve({ data: {} })) } }))

vi.mock('../api/gedApi', () => ({ default: {
  getPieces: vi.fn(), searchDocuments: vi.fn(), getDocumentDejaLa: vi.fn(() => Promise.resolve({ data: { document: null } })),
  getPiecesDemandees: vi.fn(() => Promise.resolve({ data: [] })), getPiecesAttendues: vi.fn(() => Promise.resolve({ data: [] })), demanderPiece: vi.fn(), annulerDemandePiece: vi.fn(() => Promise.resolve({})),
  createLien: vi.fn(() => Promise.resolve({})), deleteLien: vi.fn(() => Promise.resolve({})),
} }))
const droit = vi.hoisted(() => ({ gerer: false, envoyer: false }))
vi.mock('../features/ged/droits', () => ({ useDroitGed: () => droit.gerer, usePeutEnvoyerUnLien: () => droit.envoyer }))

import api from '../api/axios'
import gedApi from '../api/gedApi'
import VoletPieces from './VoletPieces'
import recordsApi from '../api/recordsApi'
import { toast } from '../ui/Toaster'
import AttachmentsPanel from './AttachmentsPanel'
import { ConfirmProvider } from '../providers/ConfirmProvider'

beforeEach(() => { vi.clearAllMocks(); telephone.oui = false; droit.gerer = false; droit.envoyer = false })

/* AERR61 — un premier chargement rejeté disait « Aucune pièce jointe. » :
   l'utilisateur croyait le dossier vide et re-téléversait. */
describe('AttachmentsPanel (AERR61)', () => {
  it('lecture rejetée : avis + Réessayer, jamais « Aucune pièce jointe »', async () => {
    recordsApi.getAttachments.mockRejectedValueOnce(new Error('boom'))
    render(<AttachmentsPanel model="crm.lead" id={1} />)

    expect(await screen.findByText(/Pièces jointes non chargées/)).toBeInTheDocument()
    expect(screen.queryByText('Aucune pièce jointe.')).not.toBeInTheDocument()

    recordsApi.getAttachments.mockResolvedValueOnce({
      data: [{ id: 7, filename: 'devis-signe.pdf', mime: 'application/pdf', size: 10, url: '/x' }],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByText('devis-signe.pdf')).toBeInTheDocument()
    expect(screen.queryByText(/Pièces jointes non chargées/)).not.toBeInTheDocument()
  })
})

describe('AttachmentsPanel (L5F-216)', () => {
  const fichier = (id) => ({ id, filename: `piece-${id}.pdf`, mime: 'application/pdf', size: 10, url: '/x' })

  it.each([
    [0, 'Pièces jointes'], [1, '1 pièce jointe'], [3, '3 pièces jointes'],
  ])('%i fichier(s) : le titre est accordé, sans « (s) »', async (n, attendu) => {
    recordsApi.getAttachments.mockResolvedValueOnce({ data: Array.from({ length: n }, (_, i) => fichier(i + 1)) })
    render(<AttachmentsPanel model="crm.lead" id={1} />)
    if (n) await screen.findByText('piece-1.pdf')
    else await screen.findByText('Aucune pièce jointe.')
    expect(screen.getByText(attendu)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('(s)')
  })
})

describe('AttachmentsPanel (AERR68)', () => {
  it('DT-26 — taille, auteur et date vivent sous le nom, jamais à côté', async () => {
    recordsApi.getAttachments.mockResolvedValueOnce({ data: [{ id: 7, filename: 'facture-electricite-residence.pdf',
      mime: 'application/pdf', size: 10, url: '/x', uploaded_by_nom: 'Salma', created_at: '2027-01-01T10:00:00Z' }] })
    render(<AttachmentsPanel model="sav.ticket" id={1} />)
    const lien = await screen.findByRole('link', { name: 'facture-electricite-residence.pdf' })
    expect(lien).toHaveTextContent('Salma · 01/01/2027')
  })

  it('la boîte de suppression nomme le fichier ; Annuler ne supprime rien', async () => {
    recordsApi.getAttachments.mockResolvedValueOnce({
      data: [{ id: 7, filename: 'devis-signe.pdf', mime: 'application/pdf', size: 10, url: '/x' }],
    })
    render(<ConfirmProvider><AttachmentsPanel model="crm.lead" id={1} /></ConfirmProvider>)
    fireEvent.click(await screen.findByLabelText('Supprimer devis-signe.pdf'))
    expect(await screen.findByText(/devis-signe\.pdf sera supprimé/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByText('Supprimer cette pièce jointe ?')).not.toBeInTheDocument())
    expect(recordsApi.deleteAttachment).not.toHaveBeenCalled()
  })
})

describe('AttachmentsPanel (DT-26)', () => {
  it('deux noms au même début restent distincts ; la limite de taille est écrite une fois', async () => {
    const noms = ['essai-l5-etape0-facture-lydec-janvier.pdf', 'essai-l5-etape0-facture-lydec-fevrier.pdf']
    recordsApi.getAttachments.mockResolvedValueOnce({
      data: noms.map((filename, id) => ({ id, filename, mime: 'application/pdf', size: 10, url: '/x' })),
    })
    const { container } = render(<AttachmentsPanel model="crm.lead" id={1} />)
    for (const [nom, fin] of [[noms[0], 'ec-janvier.pdf'], [noms[1], 'ec-fevrier.pdf']]) {
      expect((await screen.findByText(fin)).closest('a')).toHaveTextContent(nom)
    }
    expect(container.textContent.match(/10(,0)? Mo/g)).toHaveLength(1)
  })
})

describe('AttachmentsPanel (DT-08)', () => {
  const PIECE = { id: 7, filename: 'cin.pdf', mime: 'application/pdf', size: 10, url: '/x' }
  const supprimer = async (model) => {
    recordsApi.getAttachments.mockResolvedValueOnce({ data: [PIECE] }).mockResolvedValueOnce({ data: [] })
    render(<ConfirmProvider><AttachmentsPanel model={model} id={1} /></ConfirmProvider>)
    fireEvent.click(await screen.findByLabelText('Supprimer cin.pdf'))
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer' }))
    await screen.findByText('Aucune pièce jointe.')
  }

  it('lead : la pièce part à la corbeille et « Annuler » la remet sur la fiche', async () => {
    await supprimer('crm.lead')
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [message, options] = toast.success.mock.calls[0]
    expect(message).toContain('cin.pdf')
    expect(options.action.label).toBe('Annuler')
    recordsApi.getAttachments.mockResolvedValueOnce({ data: [PIECE] })
    await options.action.onClick()
    expect(recordsApi.restaurerAttachment).toHaveBeenCalledWith(7)
    expect(await screen.findByText('cin.pdf')).toBeInTheDocument()
  })

  it('une fiche sans corbeille ne promet pas de retour', async () => {
    await supprimer('ventes.devis')
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe('AttachmentsPanel — ajouter depuis le téléphone', () => {
  it('DT-30 — « Photo » ouvre l’appareil et la photo apparaît dans le volet ; « Fichier » en prend plusieurs', async () => {
    telephone.oui = true
    recordsApi.getAttachments.mockResolvedValueOnce({ data: [] })
    render(<AttachmentsPanel model="crm.lead" id={1} />)
    await screen.findByText('Aucune pièce jointe.')
    const appareil = screen.getByLabelText('Prendre une photo')
    expect(appareil).toHaveAttribute('capture', 'environment')
    expect(screen.getByLabelText('Choisir des fichiers')).not.toHaveAttribute('capture')
    expect(screen.getByLabelText('Choisir des fichiers')).toHaveAttribute('multiple')
    const ouvre = vi.spyOn(appareil, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Photo' }))
    expect(ouvre).toHaveBeenCalled()
    recordsApi.getAttachments.mockResolvedValueOnce({
      data: [{ id: 9, filename: 'toit.pdf', mime: 'application/pdf', size: 10, url: '/x' }] })
    const photo = new File(['x'], 'toit.webp', { type: 'image/webp' })
    fireEvent.change(appareil, { target: { files: [photo] } })
    expect(await screen.findByText('toit.pdf')).toBeInTheDocument()
    expect(api.post.mock.calls[0][1].get('model')).toBe('crm.lead')
  })
})

describe('AttachmentsPanel — plusieurs fichiers et réseau coupé', () => {
  const pdf = (nom) => new File(['x'], nom, { type: 'application/pdf' })
  const choisir = (fichiers) => fireEvent.change(
    document.querySelector('input[type=file]'), { target: { files: fichiers } })

  it('DT-32, DT-33 — réseau coupé puis rétabli : les trois partent sans être rechoisies ; la page demande de rester ouverte', async () => {
    recordsApi.getAttachments.mockResolvedValue({ data: [] })
    render(<AttachmentsPanel model="crm.lead" id={1} />)
    await screen.findByText('Aucune pièce jointe.')
    let couper
    api.post.mockRejectedValue(new Error('Network Error'))
      .mockImplementationOnce(() => new Promise((_, refuser) => { couper = refuser }))
    choisir([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')])
    expect(await screen.findByText('Gardez cette page ouverte.')).toBeInTheDocument()
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    couper(new Error('Network Error'))
    expect(await screen.findByText('Envoi terminé : 0 sur 3')).toBeInTheDocument()
    expect(screen.queryByText('Gardez cette page ouverte.')).toBeNull()
    expect(screen.getAllByText('Pas parti : plus de réseau.')).toHaveLength(3)
    api.post.mockReset()
    api.post.mockResolvedValue({ data: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer b.pdf' }))
    expect(await screen.findByText('Envoi terminé : 1 sur 3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tout réessayer' }))
    expect(await screen.findByText('Envoi terminé : 3 sur 3')).toBeInTheDocument()
    expect(api.post.mock.calls.map(([, corps]) => corps.get('file').name)).toEqual(['b.pdf', 'a.pdf', 'c.pdf'])
  })

  it('DT-32 — un fichier refusé dit pourquoi et ne propose pas de repartir ; les autres arrivent', async () => {
    recordsApi.getAttachments.mockResolvedValue({ data: [] })
    render(<AttachmentsPanel model="crm.lead" id={1} />)
    await screen.findByText('Aucune pièce jointe.')
    api.post.mockResolvedValueOnce({ data: {} })
      .mockRejectedValueOnce({ response: { status: 400, data: { detail: 'Type de fichier non reconnu.' } } })
    choisir([pdf('a.pdf'), pdf('b.pdf'), new File(['x'], 'c.docx', { type: 'application/msword' })])
    expect(await screen.findByText('Envoi terminé : 1 sur 3')).toBeInTheDocument()
    expect(screen.getByText('Type de fichier non reconnu.')).toBeInTheDocument()
    expect(screen.getByText(/non autorisé \(c\.docx\)/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
  })

  const photo = (nom, megas, type = 'image/jpeg') => Object.defineProperty(
    new File(['x'], nom, { type }), 'size', { value: megas * 1048576 })

  it('photo de 25 Mo : allégée puis envoyée sous son nom arabe ; trop lourde même allégée, elle le dit', async () => {
    recordsApi.getAttachments.mockResolvedValue({ data: [] })
    render(<AttachmentsPanel model="crm.lead" id={1} />)
    await screen.findByText('Aucune pièce jointe.')
    decoder.mockResolvedValueOnce(photo('صورة السطح.jpg', 1))
    choisir([photo('صورة السطح.jpg', 25), photo('IMG_2.jpg', 25), photo('IMG_3.HEIC', 2, '')])
    expect(await screen.findByText('Envoi terminé : 1 sur 3')).toBeInTheDocument()
    expect(api.post.mock.calls.map(([, corps]) => corps.get('file').name)).toEqual(['صورة السطح.jpg'])
    expect(screen.getByText(/^Photo trop lourde, même allégée/)).toBeInTheDocument()
    expect(screen.getByText(/^Photo au format HEIC/)).toBeInTheDocument()
  })

  it('envoi coupé : fermer la page prévient, quitter la fiche n’efface pas l’échec, un réseau lent se dit', async () => {
    recordsApi.getAttachments.mockResolvedValue({ data: [] })
    const { unmount } = render(<AttachmentsPanel model="crm.lead" id={1} />)
    await screen.findByText('Aucune pièce jointe.')
    const fermer = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
    expect(fermer()).toBe(false)
    api.post.mockRejectedValueOnce({ code: 'ECONNABORTED' })
    choisir([pdf('lent.pdf')])
    expect(await screen.findByText('Pas parti : le réseau est trop lent.')).toBeInTheDocument()
    let couper
    api.post.mockImplementationOnce(() => new Promise((_, refuser) => { couper = refuser }))
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer lent.pdf' }))
    await waitFor(() => expect(couper).toBeDefined())
    expect(fermer()).toBe(true)
    unmount()
    couper(new Error('Network Error'))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Pas envoyé : lent.pdf. Ajoutez-le de nouveau sur sa fiche.'))
  })
})

describe('VoletPieces — toutes les pièces d’une fiche', () => {
  const ligne = (id, champs) => ({
    source: 'piece', id, taille: 10, date: '2027-01-02T09:00:00Z', auteur: 'Hamza', origine: null,
    url: `/piece/${id}`, lien: null, peut_retirer: false, mime: 'application/pdf', ...champs,
  })
  const PIECES = [
    ligne(1, { nom: 'toit.jpg', mime: 'image/jpeg', peut_retirer: true,
      origine: { model: 'installations.installation', id: 3, libelle: 'chantier CHT-202701-0003' } }),
    ligne(2, { nom: 'cin.pdf' }),
    ligne(9, { source: 'document', nom: 'FAC-7.pdf',
      origine: { model: 'facturation.facture', id: 7, libelle: 'facture FAC-202701-0007' } }),
  ]
  const noms = () => [...document.querySelectorAll('a.att-name')].map((a) => a.getAttribute('aria-label'))

  it('DT-36 — jointes et bibliothèque ensemble, chacune dit son type, son origine, son auteur et sa date', async () => {
    gedApi.getPieces.mockResolvedValue({ data: PIECES })
    render(<VoletPieces model="crm.client" id={4} />)
    expect(await screen.findByText('Photo · vient du chantier CHT-202701-0003 · Hamza, 02/01/2027')).toBeInTheDocument()
    expect(screen.getByText('PDF · vient de la facture FAC-202701-0007 · Hamza, 02/01/2027')).toBeInTheDocument()
    expect(screen.getByText('PDF · Hamza, 02/01/2027')).toBeInTheDocument()
    expect(gedApi.getPieces).toHaveBeenCalledWith({ model: 'crm.client', id: 4 })
    fireEvent.click(screen.getByRole('button', { name: 'Photos 1' }))
    expect(noms()).toEqual(['toit.jpg'])
    fireEvent.click(screen.getByRole('button', { name: 'Devis et factures 1' }))
    expect(noms()).toEqual(['FAC-7.pdf'])
  })

  it('DT-36 — la photo s’ouvre en grand ; « Supprimer » seulement là où le serveur le permet', async () => {
    gedApi.getPieces.mockResolvedValue({ data: PIECES })
    render(<ConfirmProvider><VoletPieces model="crm.client" id={4} /></ConfirmProvider>)
    fireEvent.click(await screen.findByRole('button', { name: 'Aperçu de toit.jpg' }))
    expect(await screen.findByRole('img', { name: 'toit.jpg' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('img', { name: 'toit.jpg' })).toBeNull())
    expect(screen.getAllByRole('button', { name: /^Supprimer/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer toit.jpg' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(recordsApi.deleteAttachment).toHaveBeenCalledWith(1))
    expect(toast.success).toHaveBeenCalledWith('« toit.jpg » est dans la corbeille.', expect.anything())
  })
  it('DT-37 — un document se lie à la fiche par son nom', async () => {
    droit.gerer = true
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.searchDocuments.mockResolvedValue({ data: { results: [{ id: 31, nom: 'Contrat de pose.pdf', folder_nom: 'Chantiers' }] } })
    render(<VoletPieces model="crm.client" id={4} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Lier un document existant' }))
    fireEvent.change(await screen.findByLabelText('Nom du document'), { target: { value: 'pose' } })
    fireEvent.click(await screen.findByRole('button', { name: /Contrat de pose\.pdf/ }))
    await waitFor(() => expect(gedApi.createLien).toHaveBeenCalledWith({ document: 31, model: 'crm.client', id: 4 }))
    await waitFor(() => expect(gedApi.getPieces).toHaveBeenCalledTimes(2))
  })

  const choisir = (conteneur, nom) => {
    const fichier = new File(['%PDF'], nom, { type: 'application/pdf' })
    fichier.arrayBuffer = async () => new TextEncoder().encode('%PDF').buffer
    fireEvent.change(conteneur.querySelector('input[type="file"]'), { target: { files: [fichier] } })
  }
  const DEJA = { data: { document: { id: 31, nom: 'CIN Benzorgati.pdf', endroit: 'lead Benzorgati', url: '/x' } } }

  it('DT-55 — fichier déjà là : l’endroit est dit, on relie l’existant sans renvoyer', async () => {
    droit.gerer = true
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.getDocumentDejaLa.mockResolvedValueOnce(DEJA)
    const { container } = render(<VoletPieces model="crm.client" id={4} />)
    choisir(container, 'cin.pdf')
    expect(await screen.findByText('Déjà là : « CIN Benzorgati.pdf », sur lead Benzorgati.')).toBeInTheDocument()
    expect(gedApi.getDocumentDejaLa).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f]{64}$/))
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'Relier l’existant : CIN Benzorgati.pdf' }))
    await waitFor(() => expect(gedApi.createLien).toHaveBeenCalledWith({ document: 31, model: 'crm.client', id: 4 }))
    expect(screen.queryByText(/^Déjà là/)).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('DT-55 — ou l’on envoie quand même ; un avis en panne ne retient rien', async () => {
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.getDocumentDejaLa.mockResolvedValueOnce(DEJA)
    const { container } = render(<VoletPieces model="crm.client" id={4} />)
    choisir(container, 'cin.pdf')
    fireEvent.click(await screen.findByRole('button', { name: 'Envoyer quand même cin.pdf' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('button', { name: /Relier l’existant/ })).toBeNull() // sans le droit de relier
    gedApi.getDocumentDejaLa.mockRejectedValueOnce(new Error('panne'))
    await waitFor(() => expect(container.querySelector('input[type="file"]')).toBeEnabled())
    choisir(container, 'rib.pdf')
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
  })

  it('DT-56 — une photo sans nom parlant en reçoit un, modifiable ; l’ancien se garde', async () => {
    gedApi.getPieces.mockResolvedValue({ data: [] })
    api.post.mockResolvedValueOnce({ data: { id: 8, filename: 'IMG_1234.jpg', fiche_nom: 'Benzorgati' } })
      .mockResolvedValueOnce({ data: { id: 9, filename: 'CIN Benzorgati.pdf', fiche_nom: 'Benzorgati' } })
      .mockResolvedValueOnce({ data: { id: 10, filename: 'Scan 001.pdf', fiche_nom: 'Benzorgati' } })
    const { container } = render(<VoletPieces model="crm.client" id={4} />)
    choisir(container, 'IMG_1234.pdf')
    const nom = await screen.findByLabelText('Nouveau nom de IMG_1234.jpg')
    expect(nom.value).toMatch(/^Photo - Benzorgati - \d{4}-\d\d-\d\d \(IMG_1234\)\.jpg$/)
    expect(recordsApi.renommerAttachment).not.toHaveBeenCalled()
    fireEvent.change(nom, { target: { value: 'Toit sud.jpg' } })
    fireEvent.click(screen.getByRole('button', { name: 'Renommer' }))
    await waitFor(() => expect(recordsApi.renommerAttachment).toHaveBeenCalledWith(8, 'Toit sud.jpg'))
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Noms proposés' })).toBeNull())
    // Un nom qui dit déjà quelque chose ne provoque aucune question.
    choisir(container, 'CIN Benzorgati.pdf')
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(container.querySelector('input[type="file"]')).toBeEnabled())
    expect(screen.queryByRole('form', { name: 'Noms proposés' })).toBeNull()
    choisir(container, 'Scan 001.pdf')
    fireEvent.click(await screen.findByRole('button', { name: 'Garder le nom d’origine' }))
    expect(screen.queryByRole('form', { name: 'Noms proposés' })).toBeNull()
    expect(recordsApi.renommerAttachment).toHaveBeenCalledTimes(1)
  })

  it('DT-37 — « Retirer de la fiche » coupe le lien et ne supprime rien', async () => {
    droit.gerer = true
    gedApi.getPieces.mockResolvedValue({ data: [ligne(31, { source: 'document', nom: 'contrat.pdf', lien: 88 }), PIECES[0]] })
    render(<VoletPieces model="crm.client" id={4} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer contrat.pdf de la fiche' }))
    await waitFor(() => expect(gedApi.deleteLien).toHaveBeenCalledWith(88))
    expect(recordsApi.deleteAttachment).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Il reste dans la bibliothèque/), expect.anything())
    expect(screen.queryByRole('button', { name: 'Retirer toit.jpg de la fiche' })).toBeNull()
  })
  it('DT-40 — « Partager » un document : réservé à qui peut envoyer un lien, jamais sur une pièce jointe', async () => {
    gedApi.getPieces.mockResolvedValue({ data: [ligne(31, { source: 'document', nom: 'contrat.pdf', lien: 88 }), PIECES[0]] })
    const { unmount } = render(<VoletPieces model="crm.client" id={4} />)
    await screen.findByText('contrat.pdf')
    expect(screen.queryByRole('button', { name: /^Partager/ })).toBeNull()
    unmount()
    droit.envoyer = true
    render(<VoletPieces model="crm.client" id={4} />)
    await screen.findByText('contrat.pdf')
    expect(screen.getAllByRole('button', { name: /^Partager/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Partager contrat.pdf'])
  })

  const volet = () => render(<ConfirmProvider><VoletPieces model="crm.client" id={4} /></ConfirmProvider>)
  const demande = (id, champs) => ({ id, libelle: 'CIN', echeance: null, recue: false, adresse: '', peut_annuler: false, ...champs })

  it('DT-50 — demander une pièce : la ligne attendue apparaît, le lien est copié', async () => {
    droit.envoyer = true
    const copie = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: copie } })
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.demanderPiece.mockResolvedValue({ data: demande(5, { adresse: '/ged/depot/abc' }) })
    volet()
    fireEvent.click(await screen.findByRole('button', { name: 'Demander une pièce' }))
    fireEvent.change(await screen.findByLabelText('Quelle pièce ?'), { target: { value: ' CIN ' } })
    gedApi.getPiecesDemandees.mockResolvedValueOnce({ data: [demande(5, { adresse: '/ged/depot/abc' })] })
    fireEvent.click(screen.getByRole('button', { name: 'Demander et copier le lien' }))
    expect(await screen.findByText('· attendue')).toBeInTheDocument()
    expect(gedApi.demanderPiece).toHaveBeenCalledWith({ model: 'crm.client', id: 4, libelle: 'CIN', echeance: null })
    await waitFor(() => expect(copie).toHaveBeenCalledWith(`${window.location.origin}/ged/depot/abc`))
    vi.unstubAllGlobals()
  })

  it('SEM-10 — dans une fiche en édition, aucun geste sur les pièces n’enregistre la fiche', async () => {
    const enregistrer = vi.fn((e) => e.preventDefault())
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.getPiecesDemandees.mockResolvedValueOnce({ data: [demande(1, { peut_annuler: true })] })
    api.post.mockResolvedValueOnce({ data: { id: 8, filename: 'IMG_1234.jpg', fiche_nom: 'Benzorgati' } })
    const { container } = render(
      <ConfirmProvider><form onSubmit={enregistrer}><VoletPieces model="crm.client" id={4} /></form></ConfirmProvider>)
    choisir(container, 'IMG_1234.pdf')
    const nom = await screen.findByLabelText('Nouveau nom de IMG_1234.jpg')
    fireEvent.change(nom, { target: { value: 'Toit sud.jpg' } })
    fireEvent.keyDown(nom, { key: 'Enter' })
    await waitFor(() => expect(recordsApi.renommerAttachment).toHaveBeenCalledWith(8, 'Toit sud.jpg'))
    fireEvent.click(await screen.findByRole('button', { name: "Fermer la liste d'envoi" }))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler la demande : CIN' }))
    expect(enregistrer).not.toHaveBeenCalled()
  })

  it('DT-49 — un chantier nomme ce qui manque et le demande d’un geste', async () => {
    droit.envoyer = true
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.getPiecesDemandees.mockResolvedValueOnce({ data: [demande(1, { libelle: 'Schéma signé' })] })
    gedApi.getPiecesAttendues.mockResolvedValue({ data: [
      { libelle: 'CIN', presente: true }, { libelle: 'Photos du toit', presente: false },
      { libelle: 'Schéma signé', presente: false }] })
    render(<ConfirmProvider><VoletPieces model="installations.installation" id={4} /></ConfirmProvider>)
    expect(await screen.findByText('1 sur 3 pièces attendues')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Demander : Schéma signé' })).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Demander : Photos du toit' }))
    expect(await screen.findByLabelText('Quelle pièce ?')).toHaveValue('Photos du toit')
  })

  it('DT-50 — attendue, en retard, reçue ; annuler dit que le lien ne marchera plus', async () => {
    gedApi.getPieces.mockResolvedValue({ data: [] })
    gedApi.getPiecesDemandees.mockResolvedValueOnce({ data: [
      demande(1, { echeance: '2020-01-05', peut_annuler: true }), demande(2, { libelle: 'Facture', recue: true })] })
    volet()
    expect(await screen.findByText('· en retard, attendue le 05/01/2020')).toBeInTheDocument()
    expect(screen.getByText('· reçue')).toBeInTheDocument()
    // Sans le droit d'envoyer un lien : on lit, on ne demande pas.
    expect(screen.queryByRole('button', { name: 'Demander une pièce' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler la demande : CIN' }))
    expect(await screen.findByText(/le lien envoyé ne marchera plus/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler la demande' }))
    await waitFor(() => expect(gedApi.annulerDemandePiece).toHaveBeenCalledWith(1))
  })
})
