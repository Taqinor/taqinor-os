import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import gedApi from '../../api/gedApi'
import PublicDepotPage from './PublicDepotPage.jsx'
import PublicPartagePage from './PublicPartagePage.jsx'

// D-PP-28 — l'arabe ne se montre qu'une fois relu : chaque test dit où l'on en est.
const relecture = vi.hoisted(() => ({ faite: false }))
vi.mock('../../features/ged/public/relecture', () => ({ get ARABE_RELU() { return relecture.faite } }))
const livrer = vi.hoisted(() => vi.fn())
// jsdom ne décode aucune image : chaque test dit ce que le téléphone en fait.
const decoder = vi.hoisted(() => vi.fn(async (f) => f))
vi.mock('../../ui/file-utils', async (original) => ({ ...(await original()), compressImage: decoder }))
vi.mock('../../utils/downloadBlob', async (original) => ({
  ...(await original()), downloadBlobInGesture: () => ({ win: null, deliver: livrer }),
}))

/* XGED7 — dépôt public : consulter le lien → déposer un fichier. */

vi.mock('../../api/gedApi', () => ({
  default: {
    getDepotPublic: vi.fn(),
    deposerPublique: vi.fn(),
    listerPartagePublic: vi.fn(),
    ouvrirPartagePublic: vi.fn(),
    getPartagePublic: vi.fn(),
  },
}))

function renderAt(path) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/ged/depot/:token" element={<PublicDepotPage />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

beforeEach(() => { vi.clearAllMocks() })

describe('XGED7 PublicDepotPage', () => {
  it('affiche le message et dépose un fichier', async () => {
    gedApi.getDepotPublic.mockResolvedValue({
      data: { message: 'Merci d’envoyer votre attestation.', quota_fichiers_restant: 2 },
    })
    gedApi.deposerPublique.mockResolvedValue({ data: { document: 5 } })

    renderAt('/ged/depot/dep-1')
    await waitFor(() =>
      expect(screen.getByText(/attestation/i)).toBeInTheDocument())

    const file = new File(['x'], 'piece.pdf', { type: 'application/pdf' })
    await userEvent.upload(screen.getByLabelText(/Fichier/i), file)
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le fichier' }))

    await waitFor(() =>
      expect(gedApi.deposerPublique).toHaveBeenCalledWith(
        'dep-1', expect.objectContaining({ file })))
    await waitFor(() =>
      expect(screen.getByText(/bien été déposé/i)).toBeInTheDocument())
  })

  it('affiche un message honnête sur un lien invalide', async () => {
    gedApi.getDepotPublic.mockRejectedValue({ response: { status: 404 } })
    renderAt('/ged/depot/bad')
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/introuvable|expiré/i))
    // SEM-09 — et ce qu'il faut faire ensuite.
    expect(screen.getByText("Demandez un nouveau lien à la personne qui vous l'a envoyé.")).toBeInTheDocument()
  })
})

describe('pages publiques — panne et consignes du dépôt', () => {
  const LIEN = {
    societe: 'Atlas Énergie', telephone: '', envoye_par: 'Salma', expires_at: '2027-02-01T12:00:00Z', message: 'Votre CIN',
    quota_fichiers_restant: null, formats: ['application/pdf', 'image/jpeg'], taille_max_octets: 2 * 1048576,
  }

  it('DT-19 — dit qui demande et quoi ; un .docx ou un fichier trop lourd est refusé avant l’envoi, une fois', async () => {
    const user = userEvent.setup({ applyAccept: false })
    gedApi.getDepotPublic.mockResolvedValue({ data: LIEN })
    renderAt('/ged/depot/dep-2')
    expect(await screen.findByRole('heading', { name: 'Atlas Énergie vous demande un document' })).toBeInTheDocument()
    expect(screen.getByText('PDF, JPEG, 2 Mo au plus.')).toBeInTheDocument()
    const champ = screen.getByLabelText('Fichier')
    // SEM-08 — le bouton est le nôtre : il ouvre le champ, qui ne redit plus « No file chosen ».
    expect(champ).toHaveClass('sr-only')
    expect(screen.getByText('Choisir des fichiers')).toHaveAttribute('for', champ.id)
    await user.upload(champ, new File(['x'], 'contrat.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert')).toHaveTextContent("« contrat.docx » n'est pas accepté. Envoyez un fichier PDF, JPEG.")
    const envoyer = screen.getByRole('button', { name: 'Envoyer le fichier' })
    expect(envoyer).toBeDisabled()
    await user.upload(champ, new File([new Uint8Array(3 * 1048576)], 'plan.pdf', { type: 'application/pdf' }))
    expect(screen.getByRole('alert')).toHaveTextContent('« plan.pdf » est trop lourd (3 Mo). La limite est de 2 Mo.')
    await user.upload(champ, new File(['x'], 'cin.pdf', { type: '' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(envoyer).toBeEnabled()
    expect(gedApi.deposerPublique).not.toHaveBeenCalled()
  })

  it('DT-31 — cinq fichiers dont un refusé : quatre arrivent, le cinquième dit pourquoi ; un envoi coupé repart', async () => {
    const user = userEvent.setup({ applyAccept: false })
    gedApi.getDepotPublic.mockResolvedValue({ data: LIEN })
    gedApi.deposerPublique.mockResolvedValue({ data: {} }).mockRejectedValueOnce(new Error('Network Error'))
    renderAt('/ged/depot/dep-5')
    const pdf = (n) => new File(['x'], n, { type: 'application/pdf' })
    await user.upload(await screen.findByLabelText('Fichier'),
      [pdf('a.pdf'), pdf('b.pdf'), new File(['x'], 'c.docx', { type: 'application/msword' }), pdf('d.pdf'), pdf('e.pdf')])
    await user.click(screen.getByRole('button', { name: 'Envoyer les 4 fichiers' }))
    expect(await screen.findByText('Envoi terminé : 3 sur 5')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer a.pdf' }))
    expect(await screen.findByText('Envoi terminé : 4 sur 5')).toBeInTheDocument()
    expect(screen.getByText(/« c\.docx » n'est pas accepté/)).toBeInTheDocument()
    expect(screen.getByText(/Vos 4 fichiers ont bien été déposés/)).toBeInTheDocument()
  })

  it('le nombre de fichiers encore acceptés baisse après chaque dépôt, jusqu’à fermer le choix', async () => {
    const user = userEvent.setup()
    gedApi.getDepotPublic.mockClear().mockResolvedValue({ data: { ...LIEN, quota_fichiers_restant: 3 } })
    let reste = 3
    const recu = async () => ({ data: { quota_fichiers_restant: (reste -= 1), deja_recus: 3 - reste } })
    gedApi.deposerPublique.mockImplementation(recu)
      .mockImplementationOnce(recu).mockRejectedValueOnce(new Error('Network Error'))
    gedApi.getDepotPublic.mockResolvedValueOnce({ data: { ...LIEN, quota_fichiers_restant: 3 } })
      .mockRejectedValueOnce(new Error('Network Error'))
    renderAt('/ged/depot/dep-8')
    const pdf = (n) => new File(['x'], n, { type: 'application/pdf' })
    await user.upload(await screen.findByLabelText('Fichier'), [pdf('a.pdf'), pdf('b.pdf')])
    expect(screen.getByText('Fichiers encore acceptés : 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Envoyer les 2 fichiers' }))
    expect(await screen.findByText('Fichiers encore acceptés : 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer b.pdf' }))
    expect(await screen.findByText('Fichiers encore acceptés : 1')).toBeInTheDocument()
    expect(screen.getByText('Fichiers déjà reçus par ce lien : 2.')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Fichier'), [pdf('c.pdf'), pdf('d.pdf')])
    expect(screen.getByRole('alert')).toHaveTextContent('« d.pdf » dépasse le nombre de fichiers accepté.')
    await user.click(screen.getByRole('button', { name: 'Envoyer le fichier' }))
    expect(gedApi.deposerPublique.mock.calls.at(-1)[1].file.name).toBe('c.pdf')
    expect(await screen.findByText('Ce lien a reçu tous les fichiers prévus : 3.')).toBeInTheDocument()
    expect(screen.getByLabelText('Fichier')).toBeDisabled()
    expect(gedApi.getDepotPublic).toHaveBeenCalledTimes(2)
  })

  it('un envoi raté relit le lien : réponse perdue comptée, lien rempli ailleurs fermé', async () => {
    const user = userEvent.setup()
    gedApi.getDepotPublic.mockReset().mockResolvedValueOnce({ data: { ...LIEN, quota_fichiers_restant: 3 } })
      .mockResolvedValueOnce({ data: { ...LIEN, quota_fichiers_restant: 2 } })
      .mockRejectedValueOnce({ response: { status: 410 } })
    gedApi.deposerPublique.mockReset().mockRejectedValueOnce(new Error('Network Error'))
      .mockRejectedValueOnce({ response: { status: 410, data: { detail: 'Ce lien de dépôt a expiré ou n\'accepte plus de fichiers.' } } })
    renderAt('/ged/depot/dep-9')
    const pdf = (n) => new File(['x'], n, { type: 'application/pdf' })
    await user.upload(await screen.findByLabelText('Fichier'), pdf('a.pdf'))
    await user.click(screen.getByRole('button', { name: 'Envoyer le fichier' }))
    expect(await screen.findByText('Fichiers encore acceptés : 2')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Fichier'), pdf('b.pdf'))
    await user.click(screen.getByRole('button', { name: 'Envoyer le fichier' }))
    expect(await screen.findByText(/introuvable ou a expiré/)).toBeInTheDocument()
    expect(screen.queryByText(/tous les fichiers prévus/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Fichier')).toBeDisabled()
  })

  it('lien rempli : rouvert, il dit que tout est arrivé, sans erreur ni nouveau lien à demander', async () => {
    gedApi.getDepotPublic.mockReset().mockRejectedValueOnce({ response: { status: 410, data: {
      detail: "Ce lien de dépôt a expiré ou n'accepte plus de fichiers.", code: 'rempli', deja_recus: 3 } } })
    renderAt('/ged/depot/dep-10')
    expect(await screen.findByText('Ce lien a reçu tous les fichiers prévus : 3.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/nouveau lien/)).not.toBeInTheDocument()
  })

  it('photo de 25 Mo et photo HEIC : allégées et converties avant l’envoi', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const jpeg = new File(['x'], 'IMG_1.jpg', { type: 'image/jpeg' })
    decoder.mockResolvedValue(jpeg)
    gedApi.getDepotPublic.mockResolvedValue({ data: LIEN })
    gedApi.deposerPublique.mockResolvedValue({ data: {} })
    renderAt('/ged/depot/dep-6')
    const lourde = new File(['x'], 'IMG_1.jpg', { type: 'image/jpeg' })
    Object.defineProperty(lourde, 'size', { value: 25 * 1048576 })
    await user.upload(await screen.findByLabelText('Fichier'), [lourde, new File(['x'], 'IMG_2.HEIC', { type: '' })])
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Envoyer les 2 fichiers' }))
    expect(await screen.findByText('Merci ! Vos 2 fichiers ont bien été déposés.')).toBeInTheDocument()
    expect(gedApi.deposerPublique.mock.calls.map((c) => c[1].file)).toEqual([jpeg, jpeg])
  })

  it('photo que le navigateur ne sait pas lire : refus clair, rien n’est envoyé, pas de « Merci »', async () => {
    const user = userEvent.setup({ applyAccept: false })
    decoder.mockImplementation(async (f) => f)
    gedApi.getDepotPublic.mockResolvedValue({ data: LIEN })
    renderAt('/ged/depot/dep-7')
    await user.upload(await screen.findByLabelText('Fichier'), new File(['x'], 'IMG_2.HEIC', { type: 'image/heic' }))
    await user.click(screen.getByRole('button', { name: 'Envoyer le fichier' }))
    expect(await screen.findByText(/^Photo au format HEIC.*capture d’écran/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
    expect(screen.queryByText(/Merci/)).toBeNull()
    expect(gedApi.deposerPublique).not.toHaveBeenCalled()
  })

  it('DT-17 — réseau coupé : « Connexion impossible », et « Réessayer » recharge la page', async () => {
    gedApi.getDepotPublic.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ data: LIEN })
    renderAt('/ged/depot/dep-3')
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Connexion impossible')
    expect(alerte).not.toHaveTextContent(/introuvable|expiré/)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Votre CIN')).toBeInTheDocument()
  })
})

/* ASEC77 — partage GED public (même module : pages publiques GED) : 403 ⇒
 * formulaire, POST {password} ⇒ PDF, gel serveur ⇒ « Trop d'essais ». */

const MDP_FAUX = { response: { status: 403, data: { detail: 'Mot de passe requis ou incorrect pour ce document.' } } }
const GEL = { response: { status: 403, data: { detail: "Trop d'essais, réessayez plus tard." } } }
const COUPURE = new Error('Network Error')
const INFOS = {
  societe: 'Atlas Énergie', telephone: '0661223344', envoye_par: 'Salma', expires_at: '2027-02-01T12:00:00Z',
  mot_de_passe_requis: false, document_nom: 'Devis villa.pdf', mime: 'application/pdf',
}
const GARDE = { ...INFOS, mot_de_passe_requis: true, document_nom: '', mime: '' }

function renderPartage(path) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/ged/partage/:token" element={<PublicPartagePage />} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

beforeEach(() => {
  livrer.mockClear()
  gedApi.getPartagePublic.mockResolvedValue({ data: INFOS })
})

describe('DT-57 — pages publiques en arabe', () => {
  beforeEach(() => { relecture.faite = true })
  afterEach(() => { relecture.faite = false })

  it('D-PP-28 — avant la relecture : ni bouton ni arabe, même pour un client arabophone', async () => {
    relecture.faite = false
    gedApi.getDepotPublic.mockResolvedValue({ data: { societe: 'Taqinor', formats: [], langue: 'ar' } })
    renderAt('/ged/depot/dep-1')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Taqinor vous demande un document')
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'ltr')
    expect(screen.queryByRole('button', { name: 'العربية' })).toBeNull()
  })

  it('FR-7 — relu : le client arabophone arrive en arabe, et garde le français s’il le choisit', async () => {
    gedApi.getDepotPublic.mockResolvedValue({ data: { societe: 'Taqinor', formats: [], langue: 'ar' } })
    const { unmount } = renderAt('/ged/depot/dep-1')
    await waitFor(() => expect(screen.getByRole('main')).toHaveAttribute('dir', 'rtl'))
    await userEvent.click(screen.getByRole('button', { name: 'Français' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Taqinor vous demande un document')
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'ltr')
    unmount()
    gedApi.getDepotPublic.mockResolvedValue({ data: { societe: 'Taqinor', formats: [], langue: 'fr' } })
    renderAt('/ged/depot/dep-1')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Taqinor vous demande un document')
    expect(screen.getByRole('button', { name: 'العربية' })).toBeInTheDocument()
  })

  it('« العربية » passe la page de droite à gauche ; « facture-12.pdf » et les nombres gardent leur ordre', async () => {
    gedApi.getDepotPublic.mockResolvedValue({ data: {
      societe: 'Taqinor', message: 'Votre facture, SVP', formats: ['application/pdf'], taille_max_octets: 10485760, quota_fichiers_restant: 2 } })
    gedApi.deposerPublique.mockResolvedValue({ data: { document: 5 } })
    renderAt('/ged/depot/dep-1')
    const page = await screen.findByRole('main')
    expect(page).toHaveAttribute('dir', 'ltr')
    await userEvent.click(screen.getByRole('button', { name: 'العربية' }))
    expect(page).toHaveAttribute('dir', 'rtl')
    expect(page).toHaveAttribute('lang', 'ar')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('\u2068Taqinor\u2069 تطلب منكم وثيقة')
    expect(screen.getByText('Votre facture, SVP')).toHaveAttribute('dir', 'auto')
    await userEvent.upload(screen.getByLabelText('الملف'), new File(['x'], 'facture-12.pdf', { type: 'application/pdf' }))
    // Isolé : le nom se lit d'un bloc, dans son propre sens, au milieu de l'arabe.
    expect(screen.getByText('جاهز للإرسال: \u2068facture-12.pdf\u2069')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'إرسال الملف' }))
    expect(await screen.findByText('شكرًا! تم استلام ملفكم.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Français' }))
    expect(screen.getByText('Merci ! Votre fichier a bien été déposé.')).toBeInTheDocument()
  })

  it('?lang=ar — un refus connu se lit en arabe, un refus inconnu en français, jamais une clé', async () => {
    gedApi.getDepotPublic.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'Ce lien de dépôt est introuvable ou a été révoqué.' } } })
    const { unmount } = renderAt('/ged/depot/dep-1?lang=ar')
    expect(await screen.findByRole('alert')).toHaveTextContent('رابط الإرسال هذا غير موجود أو تم إلغاؤه.')
    unmount()
    gedApi.getDepotPublic.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Motif jamais traduit.' } } })
    renderAt('/ged/depot/dep-1?lang=ar')
    expect(await screen.findByRole('alert')).toHaveTextContent('Motif jamais traduit.')
  })

  it('?lang=ar — un fichier vide est arrêté ici, un fichier refusé par le serveur le dit en arabe', async () => {
    gedApi.getDepotPublic.mockResolvedValueOnce({ data: { societe: 'Taqinor', formats: ['application/pdf'], taille_max_octets: 10485760 } })
    gedApi.deposerPublique.mockRejectedValueOnce({ response: { status: 400, data: { detail: 'Format non supporté (PDF, PNG, JPEG ou WebP uniquement).' } } })
    renderAt('/ged/depot/dep-1?lang=ar')
    const pdf = (contenu, nom) => new File(contenu, nom, { type: 'application/pdf' })
    await userEvent.upload(await screen.findByLabelText('الملف'), [pdf([], 'vide.pdf'), pdf(['x'], 'faux.pdf')])
    expect(screen.getByRole('alert')).toHaveTextContent('الملف «\u2068vide.pdf\u2069» فارغ.')
    await userEvent.click(screen.getByRole('button', { name: 'إرسال الملف' }))
    expect(await screen.findByText(/صيغة غير مقبولة/)).toBeInTheDocument()
    expect(gedApi.deposerPublique).toHaveBeenCalledTimes(1)
  })
})

describe('ASEC77 PublicPartagePage', () => {
  it('DT-16 — dit qui envoie quoi et jusqu’à quand ; le fichier ne part qu’au geste', async () => {
    const pdf = new Blob(['%PDF-'], { type: 'application/pdf' })
    gedApi.ouvrirPartagePublic.mockResolvedValueOnce({ data: pdf, headers: {} })
    renderPartage('/ged/partage/tok-3')
    expect(await screen.findByText('Devis villa.pdf')).toBeInTheDocument()
    expect(screen.getByText('Atlas Énergie')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Un document envoyé par Salma' })).toBeInTheDocument()
    expect(screen.getByText("Ce lien marche jusqu'au 1er février 2027.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/212661223344')
    expect(gedApi.ouvrirPartagePublic).not.toHaveBeenCalled()
    expect(screen.queryByLabelText(/Mot de passe/i)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Télécharger' }))
    await waitFor(() => expect(livrer).toHaveBeenCalledWith(pdf, 'Devis villa.pdf'))
  })

  it('DT-52 — plusieurs documents : un seul, ou tous en un fichier', async () => {
    gedApi.getPartagePublic.mockResolvedValue({ data: { ...INFOS, nombre: 2, documents: [
      { id: 1, nom: 'plan.pdf', mime: 'application/pdf' }, { id: 2, nom: 'toit.jpg', mime: 'image/jpeg' }] } })
    gedApi.ouvrirPartagePublic.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    renderPartage('/ged/partage/tok-9')
    expect(await screen.findByRole('heading', { name: '2 documents envoyés par Salma' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger toit.jpg' }))
    await waitFor(() => expect(gedApi.ouvrirPartagePublic).toHaveBeenLastCalledWith('tok-9', undefined, { document: 2 }))
    await waitFor(() => expect(livrer).toHaveBeenLastCalledWith(expect.anything(), 'toit.jpg'))
    await userEvent.click(screen.getByRole('button', { name: 'Tout télécharger' }))
    await waitFor(() => expect(gedApi.ouvrirPartagePublic).toHaveBeenLastCalledWith('tok-9', undefined, { tout: 1 }))
    await waitFor(() => expect(livrer).toHaveBeenLastCalledWith(expect.anything(), 'documents.zip'))
  })

  it('plusieurs documents protégés : le bon mot de passe les montre, puis chacun se télécharge', async () => {
    gedApi.getPartagePublic.mockResolvedValue({ data: { ...GARDE, nombre: 2, documents: [] } })
    gedApi.listerPartagePublic.mockResolvedValue({ data: { documents: [
      { id: 1, nom: 'plan.pdf', mime: 'application/pdf' }, { id: 2, nom: 'toit.jpg', mime: 'image/jpeg' }] } })
    gedApi.ouvrirPartagePublic.mockClear().mockResolvedValue({ data: new Blob(['x']), headers: {} })
    renderPartage('/ged/partage/tok-9')
    await userEvent.type(await screen.findByLabelText(/Mot de passe/i), 's3cret')
    await userEvent.click(screen.getByRole('button', { name: 'Voir les documents' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Télécharger toit.jpg' }))
    expect(gedApi.listerPartagePublic).toHaveBeenCalledWith('tok-9', 's3cret')
    await waitFor(() => expect(gedApi.ouvrirPartagePublic).toHaveBeenCalledWith('tok-9', 's3cret', { document: 2 }))
    expect(screen.queryByLabelText(/Mot de passe/i)).not.toBeInTheDocument()
    await waitFor(() => expect(livrer).toHaveBeenLastCalledWith(expect.anything(), 'toit.jpg'))
    expect(screen.getByRole('button', { name: 'Tout télécharger' })).toBeEnabled()
  })

  it('demande le mot de passe, envoyé hors de l’adresse, sans dire le nom du document', async () => {
    gedApi.getPartagePublic.mockResolvedValue({ data: GARDE })
    gedApi.ouvrirPartagePublic.mockResolvedValueOnce({ data: new Blob(['x']), headers: {} })
    renderPartage('/ged/partage/tok-1')
    await userEvent.type(await screen.findByLabelText(/Mot de passe/i), 's3cret')
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger' }))
    await waitFor(() => expect(gedApi.ouvrirPartagePublic).toHaveBeenCalledWith('tok-1', 's3cret'))
    await waitFor(() => expect(livrer).toHaveBeenCalled())
  })

  it.each([[MDP_FAUX, /incorrect/], [GEL, "Trop d'essais, réessayez plus tard."]])('affiche le refus du serveur tel quel (%#)', async (refus, texte) => {
    gedApi.getPartagePublic.mockResolvedValue({ data: GARDE })
    gedApi.ouvrirPartagePublic.mockRejectedValueOnce(refus)
    renderPartage('/ged/partage/tok-2')
    await userEvent.type(await screen.findByLabelText(/Mot de passe/i), 'faux')
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(texte)
    expect(livrer).not.toHaveBeenCalled()
  })

  it('lien coupé pendant que la page est ouverte — le geste le dit, aucun fichier ne part, la page se ferme', async () => {
    gedApi.getPartagePublic.mockResolvedValue({ data: GARDE })
    gedApi.ouvrirPartagePublic.mockRejectedValueOnce({
      response: { status: 404, data: { detail: 'Ce lien de partage est introuvable ou a été révoqué.' } } })
    renderPartage('/ged/partage/tok-1')
    await userEvent.type(await screen.findByLabelText(/Mot de passe/i), 's3cret')
    await userEvent.click(screen.getByRole('button', { name: 'Télécharger' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('a été révoqué')
    expect(screen.getByText(/Demandez un nouveau lien/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Télécharger' })).toBeNull()
    expect(screen.queryByLabelText(/Mot de passe/i)).toBeNull()
    expect(livrer).not.toHaveBeenCalled()
  })

  it('affiche un message honnête sur un lien expiré', async () => {
    gedApi.getPartagePublic.mockRejectedValue({
      response: { status: 410, data: { detail: "Ce lien de partage a expiré ou n'est plus disponible." } },
    })
    renderPartage('/ged/partage/vieux')
    expect(await screen.findByRole('alert')).toHaveTextContent(/expiré/i)
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('DT-17 — réseau coupé, à la lecture puis au téléchargement : « Réessayer », jamais « lien mort »', async () => {
    gedApi.getPartagePublic.mockRejectedValueOnce(COUPURE)
    renderPartage('/ged/partage/tok-4')
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Connexion impossible')
    expect(alerte).not.toHaveTextContent(/introuvable|expiré/)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    gedApi.ouvrirPartagePublic.mockRejectedValueOnce(COUPURE).mockResolvedValueOnce({ data: new Blob(['x']), headers: {} })
    await userEvent.click(await screen.findByRole('button', { name: 'Télécharger' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Connexion impossible')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(livrer).toHaveBeenCalledTimes(1))
  })
})
