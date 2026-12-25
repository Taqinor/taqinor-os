// Signature d'un acte, sous ses trois formes : sur place, sur papier, et à
// distance par le client (page publique /acte/:token) — puis le vrai pavé de
// signature. Les charges utiles viennent TOUTES des exemples du contrat
// (apps/documents/contract_samples/*.json), jamais d'un mock écrit à la main.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, documentContrat } from '../../../test/fixtures/contractSamples'
import { espionnerToasts } from './aidesDeTest'

const { documentsApiMock, apiMock, telechargement } = vi.hoisted(() => ({
  documentsApiMock: { acte: vi.fn(), signerActe: vi.fn(), marquerActeSigne: vi.fn() },
  apiMock: { etatActePublic: vi.fn(), pdfActePublic: vi.fn(), signerActePublic: vi.fn() },
  telechargement: vi.fn(),
}))
vi.mock('../../../api/documentsApi', () => ({ default: documentsApiMock }))
vi.mock('../../../api/actePublicApi', () => ({ default: apiMock }))
vi.mock('../../../utils/downloadBlob', () => ({ downloadBlob: telechargement }))
vi.mock('../../../features/ventes/PdfCanvas', () => ({
  default: ({ onError }) => (
    <button type="button" onClick={() => onError?.(new Error('pdf.js'))}>
      Document affiché
    </button>
  ),
}))
// Le pavé simulé : un clic = un tracé. La page publique lui passe ses textes
// (`libelles`) ; les dialogues de l'ERP, non.
vi.mock('../../../features/installations/SignaturePad', () => ({
  default: ({ onChange, libelles }) => (
    <button type="button" onClick={() => onChange('data:image/png;base64,AAAA')}>
      {libelles?.zone ?? 'Simuler un tracé'}
    </button>
  ),
}))

import SignatureActeDialog from './SignatureActeDialog'
import SignaturePapierDialog from './SignaturePapierDialog'
import ActePublicPage from './ActePublicPage'
import { LIEN_MORT, TEXTES } from './actePublicTextes'

const ACTE = { id: 31, titre: 'Contrat d\'installation' }
// ACTR30 — la ligne du dossier montrée à l'agent est en version 3 ; le détail
// relu à l'ouverture du dialogue est déjà en version 4 (régénéré entre-temps).
const LIGNE_V3 = { ...ACTE, version: 3 }
const detailV4 = () => ({
  data: { ...structuredClone(exempleContrat('documents', 'acte_contractuel')), version: 4 },
})

beforeEach(() => {
  vi.clearAllMocks()
  documentsApiMock.acte.mockResolvedValue({ data: exempleContrat('documents', 'acte_contractuel') })
})
afterEach(() => cleanup())

describe('Signature d’un acte', () => {
  it('sur place : envoie exactement les clés de corps_signer', async () => {
    documentsApiMock.acte.mockResolvedValue(detailV4())
    documentsApiMock.signerActe.mockResolvedValue({ data: {} })
    const onSigned = vi.fn()
    const user = userEvent.setup()
    render(<SignatureActeDialog open acte={LIGNE_V3} onOpenChange={vi.fn()} onSigned={onSigned} />)
    const nom = await screen.findByLabelText('Nom du signataire')
    await waitFor(() => expect(nom).toHaveValue('M. Youssef EL EXEMPLE'))
    expect(screen.getByLabelText('Lieu de signature')).toHaveValue('Bouskoura')
    expect(screen.getByRole('button', { name: /Enregistrer la signature/ })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Simuler un tracé' }))
    await user.click(screen.getByRole('button', { name: /Enregistrer la signature/ }))
    const corps = documentsApiMock.signerActe.mock.calls[0][1]
    expect(documentsApiMock.signerActe.mock.calls[0][0]).toBe(31)
    expect(Object.keys(corps).sort()).toEqual(
      Object.keys(documentContrat('documents', 'acte_contractuel').corps_signer).sort(),
    )
    expect(corps).toEqual({
      signature_client: 'data:image/png;base64,AAAA',
      signataire_nom: 'M. Youssef EL EXEMPLE',
      lieu: 'Bouskoura',
      version: 3,
    })
    await waitFor(() => expect(onSigned).toHaveBeenCalled())
  })

  it('sur place : un refus serveur s’affiche en place', async () => {
    documentsApiMock.signerActe.mockRejectedValue({
      response: { data: exempleContrat('documents', 'acte_contractuel', 'exemple_409_deja_signe') },
    })
    const user = userEvent.setup()
    render(<SignatureActeDialog open acte={ACTE} onOpenChange={vi.fn()} onSigned={vi.fn()} />)
    await waitFor(() => expect(screen.getByLabelText('Nom du signataire')).toHaveValue('M. Youssef EL EXEMPLE'))
    await user.click(screen.getByRole('button', { name: 'Simuler un tracé' }))
    await user.click(screen.getByRole('button', { name: /Enregistrer la signature/ }))
    expect(await screen.findByText('Cet acte est déjà signé.')).toBeInTheDocument()
  })

  it('sur papier : envoie exactement les clés de corps_marquer_signe', async () => {
    documentsApiMock.acte.mockResolvedValue(detailV4())
    documentsApiMock.marquerActeSigne.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<SignaturePapierDialog open acte={LIGNE_V3} onOpenChange={vi.fn()} onDone={vi.fn()} />)
    await waitFor(() => expect(screen.getByLabelText('Nom du signataire')).toHaveValue('M. Youssef EL EXEMPLE'))
    const date = screen.getByLabelText('Date de signature')
    await user.clear(date)
    await user.type(date, '2026-11-24')
    await user.click(screen.getByRole('button', { name: 'Marquer signé' }))
    const corps = documentsApiMock.marquerActeSigne.mock.calls[0][1]
    expect(Object.keys(corps).sort()).toEqual(
      Object.keys(documentContrat('documents', 'acte_contractuel').corps_marquer_signe).sort(),
    )
    expect(corps.signe_le).toBe('2026-11-24')
    expect(corps.version).toBe(3)
  })

  // ACTR70 — client société : la personne qui signe pour elle, jamais la raison sociale.
  const acteSociete = (representant) => {
    const detail = structuredClone(exempleContrat('documents', 'acte_contractuel'))
    detail.contenu.client = {
      ...detail.contenu.client, type: 'entreprise', nom_complet: 'SARL SOLEIL DU SUD', representant,
    }
    return { data: detail }
  }

  it('sur place : un client société pré-remplit son représentant, jamais la raison sociale', async () => {
    documentsApiMock.acte.mockResolvedValue(acteSociete('Karim Alaoui, Gérant'))
    documentsApiMock.signerActe.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    render(<SignatureActeDialog open acte={ACTE} onOpenChange={vi.fn()} onSigned={vi.fn()} />)
    const nom = await screen.findByLabelText('Nom du signataire')
    await waitFor(() => expect(nom).toHaveValue('Karim Alaoui, Gérant'))
    await user.click(screen.getByRole('button', { name: 'Simuler un tracé' }))
    await user.click(screen.getByRole('button', { name: /Enregistrer la signature/ }))
    expect(documentsApiMock.signerActe.mock.calls[0][1].signataire_nom).toBe('Karim Alaoui, Gérant')
  })

  it('sur place : société sans représentant connu — champ vide, bouton désactivé jusqu’à la frappe', async () => {
    documentsApiMock.acte.mockResolvedValue(acteSociete(''))
    const user = userEvent.setup()
    render(<SignatureActeDialog open acte={ACTE} onOpenChange={vi.fn()} onSigned={vi.fn()} />)
    const nom = await screen.findByLabelText('Nom du signataire')
    await waitFor(() => expect(screen.getByLabelText('Lieu de signature')).toHaveValue('Bouskoura'))
    expect(nom).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Simuler un tracé' }))
    const bouton = screen.getByRole('button', { name: /Enregistrer la signature/ })
    expect(bouton).toBeDisabled()
    await user.type(nom, 'Karim Alaoui')
    expect(bouton).toBeEnabled()
  })

  it('sur papier : un client société pré-remplit son représentant ; vide s’il manque', async () => {
    documentsApiMock.acte.mockResolvedValue(acteSociete('Karim Alaoui, Gérant'))
    documentsApiMock.marquerActeSigne.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    const { unmount } = render(<SignaturePapierDialog open acte={ACTE} onOpenChange={vi.fn()} onDone={vi.fn()} />)
    await waitFor(() => expect(screen.getByLabelText('Nom du signataire')).toHaveValue('Karim Alaoui, Gérant'))
    await user.click(screen.getByRole('button', { name: 'Marquer signé' }))
    expect(documentsApiMock.marquerActeSigne.mock.calls[0][1].signataire_nom).toBe('Karim Alaoui, Gérant')
    unmount()
    documentsApiMock.acte.mockResolvedValue(acteSociete(''))
    render(<SignaturePapierDialog open acte={{ ...ACTE, id: 32 }} onOpenChange={vi.fn()} onDone={vi.fn()} />)
    await waitFor(() => expect(documentsApiMock.acte).toHaveBeenCalledWith(32))
    await act(async () => {})
    expect(screen.getByLabelText('Nom du signataire')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Marquer signé' })).toBeDisabled()
  })

  // ACTR75 — le Directeur rouvre un acte signé (règle du 03/12/2026) : les dialogues le disent.
  it('les dialogues disent que le Directeur peut rouvrir', async () => {
    const { unmount } = render(<SignatureActeDialog open acte={ACTE} onOpenChange={vi.fn()} onSigned={vi.fn()} />)
    expect(await screen.findByText(/ne se rouvre plus,\s+sauf par le Directeur/)).toBeInTheDocument()
    unmount()
    render(<SignaturePapierDialog open acte={ACTE} onOpenChange={vi.fn()} onDone={vi.fn()} />)
    expect(await screen.findByText(/ne se rouvre plus,\s+sauf par le Directeur/)).toBeInTheDocument()
  })

  // ACTR71 — signer, marquer signé : ce que le geste a raté reste affiché, sans toast de succès.
  describe('avertissements du geste de signature', () => {
    const RATE = 'Le PDF n’a pas pu être rangé dans les documents du chantier : l’acte reste signé.'
    const signe = (rates) => ({
      data: { ...structuredClone(exempleContrat('documents', 'acte_contractuel')), avertissements_geste: rates },
    })
    const toasts = espionnerToasts()

    it('sur place : le raté du geste remplace « Signature enregistrée »', async () => {
      documentsApiMock.signerActe.mockResolvedValue(signe([RATE]))
      const onSigned = vi.fn()
      const user = userEvent.setup()
      render(<SignatureActeDialog open acte={ACTE} onOpenChange={vi.fn()} onSigned={onSigned} />)
      await waitFor(() => expect(screen.getByLabelText('Nom du signataire')).toHaveValue('M. Youssef EL EXEMPLE'))
      await user.click(screen.getByRole('button', { name: 'Simuler un tracé' }))
      await user.click(screen.getByRole('button', { name: /Enregistrer la signature/ }))
      await waitFor(() => expect(onSigned).toHaveBeenCalled())
      expect(toasts.avertir).toHaveBeenCalledWith(RATE, expect.objectContaining({ duration: Infinity }))
      expect(toasts.succes).not.toHaveBeenCalled()
    })

    it('sur papier : raté ⇒ avertissement durable ; rien de raté ⇒ « Acte marqué signé sur papier. »', async () => {
      documentsApiMock.marquerActeSigne.mockResolvedValueOnce(signe([RATE])).mockResolvedValueOnce(signe([]))
      const user = userEvent.setup()
      for (const attendu of ['avertissement', 'succes']) {
        const onDone = vi.fn()
        const { unmount } = render(<SignaturePapierDialog open acte={ACTE} onOpenChange={vi.fn()} onDone={onDone} />)
        await waitFor(() => expect(screen.getByLabelText('Nom du signataire')).toHaveValue('M. Youssef EL EXEMPLE'))
        await user.click(screen.getByRole('button', { name: 'Marquer signé' }))
        await waitFor(() => expect(onDone).toHaveBeenCalled())
        if (attendu === 'avertissement') {
          expect(toasts.avertir).toHaveBeenCalledWith(RATE, expect.objectContaining({ duration: Infinity }))
          expect(toasts.succes).not.toHaveBeenCalled()
        } else {
          expect(toasts.succes).toHaveBeenCalledWith('Acte marqué signé sur papier.', undefined)
          expect(toasts.avertir).toHaveBeenCalledTimes(1)
        }
        unmount()
      }
    })
  })

  // ACTR45 — la date de « Signé sur papier » vit entre l'émission et aujourd'hui.
  describe('sur papier : date bornée par l’émission', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-20T10:00:00Z'))
    })
    afterEach(() => vi.useRealTimers())

    it('min = jour d’émission, max = aujourd’hui ; hors bornes, « Marquer signé » reste désactivé', async () => {
      documentsApiMock.marquerActeSigne.mockResolvedValue({ data: {} })
      const emis = { ...ACTE, emis_le: '2026-12-05T09:00:00Z' }
      render(<SignaturePapierDialog open acte={emis} onOpenChange={vi.fn()} onDone={vi.fn()} />)
      await waitFor(() => expect(screen.getByLabelText('Nom du signataire')).toHaveValue('M. Youssef EL EXEMPLE'))
      const date = screen.getByLabelText('Date de signature')
      const bouton = screen.getByRole('button', { name: 'Marquer signé' })
      expect(date).toHaveAttribute('min', '2026-12-05')
      expect(date).toHaveAttribute('max', '2026-12-20')
      expect(date).toHaveValue('2026-12-20')
      expect(bouton).toBeEnabled()
      // Faute d'année : un an avant l'émission.
      fireEvent.change(date, { target: { value: '2025-12-05' } })
      expect(bouton).toBeDisabled()
      expect(screen.getByRole('alert')).toHaveTextContent('La date ne peut pas précéder l’émission (5 décembre 2026).')
      // Demain : refusé aussi, sans la phrase de l'émission.
      fireEvent.change(date, { target: { value: '2026-12-21' } })
      expect(bouton).toBeDisabled()
      expect(screen.queryByRole('alert')).toBeNull()
      // Le jour même de l'émission : permis.
      fireEvent.change(date, { target: { value: '2026-12-05' } })
      expect(bouton).toBeEnabled()
      expect(documentsApiMock.marquerActeSigne).not.toHaveBeenCalled()
    })

    it('acte sans date d’émission servie : aucun min, le max reste aujourd’hui', async () => {
      render(<SignaturePapierDialog open acte={ACTE} onOpenChange={vi.fn()} onDone={vi.fn()} />)
      const date = await screen.findByLabelText('Date de signature')
      expect(date).not.toHaveAttribute('min')
      expect(date).toHaveAttribute('max', '2026-12-20')
    })
  })
})

const JETON = 'eyJhIjozMSwibCI6ImZyIn0.1tExEm.pLe-JeTon_dExemple'
const PDF = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
const etat = (variante = 'exemple') => structuredClone(exempleContrat('documents', 'acte_public', variante))
// L'heure suit les données de fuseau de l'appareil (Africa/Casablanca, 09:32 UTC) :
// le test fige la forme — date, « à HH:MM », nom — pas le décalage du jour.
const SIGNE_LE = /Document signé le 4 décembre 2026 à (09|10):32 par Youssef EL EXEMPLE\./
const refusPublic = (variante, status) => ({
  response: { status, data: exempleContrat('documents', 'acte_public', variante) },
})

function monter() {
  return render(
    <MemoryRouter initialEntries={[`/acte/${JETON}`]}>
      <Routes>
        <Route path="/acte/:token" element={<ActePublicPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

// Remplit le formulaire comme le client : nom, tracé, case « j'ai lu ».
async function remplir(user, t = TEXTES.fr) {
  await user.type(await screen.findByLabelText(t.nom), 'Youssef EL EXEMPLE')
  await user.click(screen.getByRole('button', { name: t.zoneSignature }))
  await user.click(screen.getByRole('checkbox', { name: t.consentement }))
}

describe('Signature à distance : la page publique d’un acte', () => {
  beforeEach(() => {
    apiMock.etatActePublic.mockResolvedValue({ data: etat() })
    apiMock.pdfActePublic.mockResolvedValue({ data: PDF })
  })

  it('acte émis : montre le document du serveur et le formulaire de signature', async () => {
    monter()
    expect(await screen.findByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(screen.getByText('TAQINOR')).toBeInTheDocument()
    expect(screen.getByText('Réf. CTR-2026-11-0007 · Document établi pour M. Youssef EL EXEMPLE')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Document affiché' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Signer ce document' })).toBeInTheDocument()
    expect(apiMock.etatActePublic).toHaveBeenCalledWith(JETON)
    expect(apiMock.pdfActePublic).toHaveBeenCalledWith(JETON)
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'ltr')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Télécharger le PDF/ }))
    expect(telechargement).toHaveBeenCalledWith(PDF, 'CTR-2026-11-0007.pdf')
  })

  it('signer : envoie exactement les clés de corps_signer, avec l’empreinte servie', async () => {
    apiMock.signerActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    const user = userEvent.setup()
    monter()
    await remplir(user)
    // Une fois signé, le lien relu sert l'acte signé.
    apiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    await waitFor(() => expect(apiMock.signerActePublic).toHaveBeenCalledTimes(1))
    const [jeton, corps] = apiMock.signerActePublic.mock.calls[0]
    expect(jeton).toBe(JETON)
    expect(Object.keys(corps).sort()).toEqual(
      Object.keys(documentContrat('documents', 'acte_public').corps_signer).sort(),
    )
    expect(corps).toEqual({
      signataire_nom: 'Youssef EL EXEMPLE',
      signature_client: 'data:image/png;base64,AAAA',
      consentement: true,
      empreinte: etat().empreinte,
    })
    // Le serveur répond l'acte signé : bandeau, remerciement, plus de formulaire,
    // et le même lien est relu (il sert désormais le PDF signé).
    expect(await screen.findByText(SIGNE_LE)).toBeInTheDocument()
    expect(screen.getByText(TEXTES.fr.modes.distance)).toBeInTheDocument()
    expect(screen.getByText(TEXTES.fr.merci)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Signer ce document' })).toBeNull()
    await waitFor(() => expect(apiMock.pdfActePublic).toHaveBeenCalledTimes(2))
  })

  it('ne signe rien tant qu’il manque le nom, le tracé ou la case', async () => {
    const user = userEvent.setup()
    monter()
    const bouton = await screen.findByRole('button', { name: /Signer le document/ })
    await user.click(bouton)
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.manqueNom)
    await user.type(screen.getByLabelText(TEXTES.fr.nom), 'Youssef EL EXEMPLE')
    await user.click(bouton)
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.manqueSignature)
    await user.click(screen.getByRole('button', { name: TEXTES.fr.zoneSignature }))
    await user.click(bouton)
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.manqueConsentement)
    expect(apiMock.signerActePublic).not.toHaveBeenCalled()
  })

  it('acte déjà signé : dit quand, par qui et comment, sans formulaire', async () => {
    apiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    monter()
    expect(await screen.findByRole('status')).toHaveTextContent(SIGNE_LE)
    expect(screen.getByText(TEXTES.fr.modes.distance)).toBeInTheDocument()
    expect(screen.queryByText(TEXTES.fr.merci)).toBeNull()
    expect(await screen.findByRole('button', { name: /Télécharger le PDF/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
    expect(screen.queryByText(TEXTES.fr.remis)).toBeNull()
  })

  it('quitus : le document est remis, il ne se signe pas', async () => {
    apiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_quitus') })
    monter()
    expect(await screen.findByText(TEXTES.fr.remis)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Document affiché' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
  })

  it('lien refusé (404) : le même message dans les deux langues, rien d’autre', async () => {
    apiMock.etatActePublic.mockRejectedValue(refusPublic('exemple_404', 404))
    monter()
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(LIEN_MORT.fr)
    expect(alerte).toHaveTextContent(LIEN_MORT.ar)
    expect(apiMock.pdfActePublic).not.toHaveBeenCalled()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('serveur injoignable : « Recharger » relit le lien', async () => {
    apiMock.etatActePublic.mockRejectedValueOnce(new Error('Network Error'))
    const user = userEvent.setup()
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.panne)
    await user.click(screen.getByRole('button', { name: 'Recharger' }))
    expect(await screen.findByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(apiMock.etatActePublic).toHaveBeenCalledTimes(2)
  })

  it('429 au chargement : trop de tentatives dans les deux langues', async () => {
    apiMock.etatActePublic.mockRejectedValueOnce({ response: { status: 429, data: {} } })
    const user = userEvent.setup()
    monter()
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(TEXTES.fr.tropDeTentatives)
    expect(alerte).toHaveTextContent(TEXTES.ar.tropDeTentatives)
    expect(screen.getByText(TEXTES.ar.tropDeTentatives)).toHaveAttribute('lang', 'ar')
    expect(screen.getByText(TEXTES.ar.tropDeTentatives)).toHaveAttribute('dir', 'rtl')
    // Ce n'est pas une panne de réseau : la page ne le dit pas.
    expect(alerte).not.toHaveTextContent(TEXTES.fr.panne)
    expect(alerte).not.toHaveTextContent(TEXTES.ar.panne)
    expect(apiMock.pdfActePublic).not.toHaveBeenCalled()
    // « Recharger » se lit aussi en arabe, et relit le lien.
    await user.click(screen.getByRole('button', { name: TEXTES.ar.recharger }))
    expect(await screen.findByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(apiMock.etatActePublic).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['500', { response: { status: 500, data: {} } }],
    ['503', { response: { status: 503, data: {} } }],
    ['réseau coupé', new Error('Network Error')],
  ])('panne au chargement (%s) : le message de panne en français et en arabe', async (_cas, refus) => {
    apiMock.etatActePublic.mockRejectedValue(refus)
    monter()
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(TEXTES.fr.panne)
    expect(alerte).toHaveTextContent(TEXTES.ar.panne)
    expect(screen.getByText(TEXTES.ar.panne)).toHaveAttribute('lang', 'ar')
    expect(alerte).not.toHaveTextContent(TEXTES.fr.tropDeTentatives)
    expect(alerte).not.toHaveTextContent(LIEN_MORT.fr)
    expect(screen.getByRole('button', { name: TEXTES.fr.recharger })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: TEXTES.ar.recharger })).toBeInTheDocument()
    // Rien de l'acte n'est à l'écran : ni titre, ni document, ni formulaire.
    expect(screen.queryByRole('heading')).toBeNull()
    expect(apiMock.pdfActePublic).not.toHaveBeenCalled()
  })

  it('PDF non chargé : pas de formulaire — on ne signe que ce qu’on a pu lire', async () => {
    apiMock.pdfActePublic.mockRejectedValue(new Error('Network Error'))
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.panne)
    expect(screen.getByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Télécharger le PDF/ })).toBeNull()
  })

  it('aperçu impossible sur l’appareil : le téléchargement reste, la signature attend la lecture', async () => {
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByRole('button', { name: 'Document affiché' }))
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.apercuIndisponible)
    expect(screen.getByRole('button', { name: /Télécharger le PDF/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
  })

  it('aperçu en échec : la signature vient après le téléchargement', async () => {
    const user = userEvent.setup()
    monter()
    // Aperçu réussi : le formulaire est là d'emblée.
    expect(await screen.findByRole('heading', { level: 2, name: TEXTES.fr.titreSigner })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Document affiché' }))
    // L'aperçu échoue : rien à signer tant que le document n'a pas pu être lu.
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.apercuIndisponible)
    expect(screen.queryByRole('heading', { level: 2, name: TEXTES.fr.titreSigner })).toBeNull()
    expect(screen.queryByLabelText(TEXTES.fr.nom)).toBeNull()
    expect(telechargement).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Télécharger le PDF/ }))
    expect(telechargement).toHaveBeenCalledWith(PDF, 'CTR-2026-11-0007.pdf')
    expect(screen.getByRole('heading', { level: 2, name: TEXTES.fr.titreSigner })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Signer le document/ })).toBeInTheDocument()
    // Le message reste : le document se lit toujours par le téléchargement.
    expect(screen.getByText(TEXTES.fr.apercuIndisponible)).toBeInTheDocument()
  })

  it('aperçu en échec puis document refait : le clic se redemande sur le nouveau document', async () => {
    apiMock.signerActePublic.mockRejectedValue(refusPublic('exemple_409_document_modifie', 409))
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByRole('button', { name: 'Document affiché' }))
    await user.click(screen.getByRole('button', { name: /Télécharger le PDF/ }))
    await remplir(user)
    apiMock.etatActePublic.mockResolvedValue({ data: { ...etat(), version: 2, empreinte: 'b'.repeat(64) } })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    // Le document relu s'affiche de nouveau, puis son aperçu échoue aussi : le
    // téléchargement de l'ANCIEN document ne vaut pas lecture du nouveau.
    await waitFor(() => expect(apiMock.pdfActePublic).toHaveBeenCalledTimes(2))
    await user.click(await screen.findByRole('button', { name: 'Document affiché' }))
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Télécharger le PDF/ }))
    expect(screen.getByRole('button', { name: /Signer le document/ })).toBeInTheDocument()
  })

  it('409 déjà signé : la page relit le lien et montre la signature posée', async () => {
    apiMock.signerActePublic.mockRejectedValue(refusPublic('exemple_409_deja_signe', 409))
    const user = userEvent.setup()
    monter()
    await remplir(user)
    apiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Document signé le/)
    expect(screen.queryByText(TEXTES.fr.merci)).toBeNull()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
  })

  it('409 document refait : rien ne se signe tant que le nouveau document n’est pas à l’écran', async () => {
    apiMock.signerActePublic.mockRejectedValue(refusPublic('exemple_409_document_modifie', 409))
    const user = userEvent.setup()
    monter()
    await remplir(user)
    const refait = { ...etat(), version: 2, empreinte: 'b'.repeat(64) }
    apiMock.etatActePublic.mockResolvedValue({ data: refait })
    // Le nouveau PDF met du temps à arriver (le serveur le refait).
    let livrer
    apiMock.pdfActePublic.mockImplementationOnce(() => new Promise((resolve) => { livrer = resolve }))
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.modifie)
    await waitFor(() => expect(apiMock.pdfActePublic).toHaveBeenCalledTimes(2))
    // L'état relu porte déjà la nouvelle empreinte : l'ancien document n'est plus
    // affiché et le formulaire a disparu — on ne signe pas ce qu'on n'a pas lu.
    expect(screen.queryByRole('button', { name: 'Document affiché' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
    await act(async () => { livrer({ data: PDF }) })
    // Le nouveau document est là : formulaire neuf, tout est à refaire dessus.
    expect(await screen.findByRole('button', { name: 'Document affiché' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.modifie)
    expect(screen.getByLabelText(TEXTES.fr.nom)).toHaveValue('')
    expect(screen.getByRole('checkbox', { name: TEXTES.fr.consentement })).not.toBeChecked()
    // La signature suivante porte l'empreinte du document relu.
    apiMock.signerActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await remplir(user)
    apiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    await waitFor(() => expect(apiMock.signerActePublic).toHaveBeenCalledTimes(2))
    expect(apiMock.signerActePublic.mock.calls[1][1].empreinte).toBe(refait.empreinte)
    // Signé : l'avis « document mis à jour » n'a plus lieu d'être.
    expect(await screen.findByRole('status')).toHaveTextContent(SIGNE_LE)
    expect(screen.queryByText(TEXTES.fr.modifie)).toBeNull()
  })

  it('refus du serveur sans relecture : 400, 429 et réseau gardent le formulaire', async () => {
    const user = userEvent.setup()
    monter()
    await remplir(user)
    const bouton = screen.getByRole('button', { name: /Signer le document/ })
    apiMock.signerActePublic.mockRejectedValueOnce(refusPublic('exemple_400_contenu_invalide', 400))
    await user.click(bouton)
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.aVerifier)
    apiMock.signerActePublic.mockRejectedValueOnce({ response: { status: 429, data: {} } })
    await user.click(bouton)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.tropDeTentatives))
    apiMock.signerActePublic.mockRejectedValueOnce(new Error('Network Error'))
    await user.click(bouton)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.reseau))
    expect(apiMock.etatActePublic).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText(TEXTES.fr.nom)).toHaveValue('Youssef EL EXEMPLE')
  })

  it('lien arabe : page de droite à gauche, textes et pavé de signature en arabe', async () => {
    apiMock.etatActePublic.mockResolvedValue({ data: { ...etat(), langue: 'ar' } })
    const signe = { ...etat('exemple_signe'), langue: 'ar' }
    apiMock.signerActePublic.mockResolvedValue({ data: signe })
    const user = userEvent.setup()
    monter()
    await remplir(user, TEXTES.ar)
    apiMock.etatActePublic.mockResolvedValue({ data: signe })
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'rtl')
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'ar')
    // Le PDF se dessine dans un cadre de gauche à droite, même sur la page arabe
    // (sinon ses lettres sortent mal espacées — vu dans un vrai navigateur).
    expect(screen.getByRole('button', { name: 'Document affiché' }).parentElement).toHaveAttribute('dir', 'ltr')
    await user.click(screen.getByRole('button', { name: new RegExp(TEXTES.ar.telecharger.replace(/[()]/g, '\\$&')) }))
    expect(telechargement).toHaveBeenCalledWith(PDF, 'CTR-2026-11-0007-ar.pdf')
    await user.click(screen.getByRole('button', { name: new RegExp(TEXTES.ar.bouton) }))
    expect(await screen.findByText(TEXTES.ar.merci)).toBeInTheDocument()
    expect(screen.getByText(TEXTES.ar.modes.distance)).toBeInTheDocument()
  })
})

const TRACE = 'data:image/png;base64,AAAA'
function tracer(zone) {
  fireEvent.pointerDown(zone, { clientX: 20, clientY: 40, pointerId: 1 })
  fireEvent.pointerMove(zone, { clientX: 120, clientY: 90, pointerId: 1 })
  fireEvent.pointerUp(zone, { clientX: 120, clientY: 90, pointerId: 1 })
}
const redimensionner = () => act(() => { window.dispatchEvent(new Event('resize')) })

describe('Le vrai pavé de signature (SignaturePad)', () => {
  let SignaturePad
  let cadre
  let espions
  beforeAll(async () => {
    SignaturePad = (await vi.importActual('../../../features/installations/SignaturePad')).default
  })
  beforeEach(() => {
    cadre = { width: 320, height: 180 }
    espions = [
      vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(
        () => ({ left: 0, top: 0, right: cadre.width, bottom: cadre.height, x: 0, y: 0, ...cadre }),
      ),
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
        scale: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
        stroke: vi.fn(), clearRect: vi.fn(),
      })),
      vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(TRACE),
    ]
  })
  afterEach(() => espions.forEach((e) => e.mockRestore()))

  it('remonte le tracé au parent, puis le garde quand la fenêtre bouge sans changer le cadre', () => {
    const onChange = vi.fn()
    render(<SignaturePad onChange={onChange} height={180} />)
    const zone = screen.getByRole('img', { name: /Zone de signature/ })
    expect(screen.getByText(/Signature vide/)).toBeInTheDocument()
    tracer(zone)
    expect(onChange).toHaveBeenLastCalledWith(TRACE)
    const largeur = zone.width
    // Barre d'adresse repliée, clavier ouvert : `resize` part, le cadre est le même.
    redimensionner()
    redimensionner()
    expect(zone.width).toBe(largeur)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/Signature vide/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Effacer' })).toBeEnabled()
  })

  it('cadre réellement redimensionné (téléphone tourné) : le tracé perdu est rendu au parent', () => {
    const onChange = vi.fn()
    render(<SignaturePad onChange={onChange} height={180} />)
    const zone = screen.getByRole('img', { name: /Zone de signature/ })
    tracer(zone)
    cadre = { width: 640, height: 180 }
    redimensionner()
    expect(zone.width).toBe(640 * (window.devicePixelRatio || 1))
    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(screen.getByText(/Signature vide/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Effacer' })).toBeDisabled()
  })

  it('« Effacer » vide le cadre et le dit au parent', () => {
    const onChange = vi.fn()
    render(<SignaturePad onChange={onChange} />)
    tracer(screen.getByRole('img', { name: /Zone de signature/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(screen.getByText(/Signature vide/)).toBeInTheDocument()
  })

  it('libelles : les trois textes du pavé se remplacent (page publique en arabe)', () => {
    render(
      <SignaturePad onChange={vi.fn()} libelles={{ zone: 'إطار التوقيع', effacer: 'مسح', vide: 'الإطار فارغ.' }} />,
    )
    expect(screen.getByRole('img', { name: 'إطار التوقيع' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'مسح' })).toBeInTheDocument()
    expect(screen.getByText('الإطار فارغ.')).toBeInTheDocument()
  })
})
