// Page publique d'un acte (/acte/:token) : les charges utiles viennent TOUTES
// de l'exemple du contrat (apps/documents/contract_samples/acte_public.json)
// via contractSamples.js — jamais un mock écrit à la main.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'

const { documentsApiMock, telechargement } = vi.hoisted(() => ({
  documentsApiMock: {
    etatActePublic: vi.fn(),
    pdfActePublic: vi.fn(),
    signerActePublic: vi.fn(),
  },
  telechargement: vi.fn(),
}))
vi.mock('../../../api/documentsApi', () => ({ default: documentsApiMock }))
vi.mock('../../../utils/downloadBlob', () => ({ downloadBlob: telechargement }))
vi.mock('../../../features/ventes/PdfCanvas', () => ({
  default: ({ onError }) => (
    <button type="button" onClick={() => onError?.(new Error('pdf.js'))}>
      Document affiché
    </button>
  ),
}))
vi.mock('../../../features/installations/SignaturePad', () => ({
  default: ({ onChange, libelles }) => (
    <button type="button" onClick={() => onChange('data:image/png;base64,AAAA')}>
      {libelles.zone}
    </button>
  ),
}))

import ActePublicPage from './ActePublicPage'
import { LIEN_MORT, TEXTES } from './actePublicTextes'

const JETON = 'eyJhIjozMSwibCI6ImZyIn0.1tExEm.pLe-JeTon_dExemple'
const PDF = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
const etat = (variante = 'exemple') => structuredClone(exempleContrat('documents', 'acte_public', variante))
const refus = (variante, status) => ({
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

beforeEach(() => {
  vi.clearAllMocks()
  documentsApiMock.etatActePublic.mockResolvedValue({ data: etat() })
  documentsApiMock.pdfActePublic.mockResolvedValue({ data: PDF })
})
afterEach(() => cleanup())

describe('Page publique d’un acte', () => {
  it('acte émis : montre le document du serveur et le formulaire de signature', async () => {
    monter()
    expect(await screen.findByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(screen.getByText('TAQINOR')).toBeInTheDocument()
    expect(screen.getByText('Réf. CTR-2026-11-0007 · Document établi pour M. Youssef EL EXEMPLE')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Document affiché' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Signer ce document' })).toBeInTheDocument()
    expect(documentsApiMock.etatActePublic).toHaveBeenCalledWith(JETON)
    expect(documentsApiMock.pdfActePublic).toHaveBeenCalledWith(JETON)
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'ltr')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Télécharger le PDF/ }))
    expect(telechargement).toHaveBeenCalledWith(PDF, 'CTR-2026-11-0007.pdf')
  })

  it('signer : envoie exactement les clés de corps_signer, avec l’empreinte servie', async () => {
    documentsApiMock.signerActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    const user = userEvent.setup()
    monter()
    await remplir(user)
    // Une fois signé, le lien relu sert l'acte signé.
    documentsApiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    await waitFor(() => expect(documentsApiMock.signerActePublic).toHaveBeenCalledTimes(1))
    const [jeton, corps] = documentsApiMock.signerActePublic.mock.calls[0]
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
    expect(await screen.findByText(/Document signé le 4 décembre 2026 à 10:32 par Youssef EL EXEMPLE\./)).toBeInTheDocument()
    expect(screen.getByText(TEXTES.fr.modes.distance)).toBeInTheDocument()
    expect(screen.getByText(TEXTES.fr.merci)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Signer ce document' })).toBeNull()
    await waitFor(() => expect(documentsApiMock.pdfActePublic).toHaveBeenCalledTimes(2))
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
    expect(documentsApiMock.signerActePublic).not.toHaveBeenCalled()
  })

  it('acte déjà signé : dit quand, par qui et comment, sans formulaire', async () => {
    documentsApiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    monter()
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Document signé le 4 décembre 2026 à 10:32 par Youssef EL EXEMPLE.',
    )
    expect(screen.getByText(TEXTES.fr.modes.distance)).toBeInTheDocument()
    expect(screen.queryByText(TEXTES.fr.merci)).toBeNull()
    expect(await screen.findByRole('button', { name: /Télécharger le PDF/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
    expect(screen.queryByText(TEXTES.fr.remis)).toBeNull()
  })

  it('quitus : le document est remis, il ne se signe pas', async () => {
    documentsApiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_quitus') })
    monter()
    expect(await screen.findByText(TEXTES.fr.remis)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Document affiché' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
  })

  it('lien refusé (404) : le même message dans les deux langues, rien d’autre', async () => {
    documentsApiMock.etatActePublic.mockRejectedValue(refus('exemple_404', 404))
    monter()
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent(LIEN_MORT.fr)
    expect(alerte).toHaveTextContent(LIEN_MORT.ar)
    expect(documentsApiMock.pdfActePublic).not.toHaveBeenCalled()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('serveur injoignable : « Recharger » relit le lien', async () => {
    documentsApiMock.etatActePublic.mockRejectedValueOnce(new Error('Network Error'))
    const user = userEvent.setup()
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.panne)
    await user.click(screen.getByRole('button', { name: 'Recharger' }))
    expect(await screen.findByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(documentsApiMock.etatActePublic).toHaveBeenCalledTimes(2)
  })

  it('PDF non chargé : pas de formulaire — on ne signe que ce qu’on a pu lire', async () => {
    documentsApiMock.pdfActePublic.mockRejectedValue(new Error('Network Error'))
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.panne)
    expect(screen.getByRole('heading', { level: 1, name: etat().titre })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Télécharger le PDF/ })).toBeNull()
  })

  it('aperçu impossible sur l’appareil : le téléchargement et la signature restent', async () => {
    const user = userEvent.setup()
    monter()
    await user.click(await screen.findByRole('button', { name: 'Document affiché' }))
    expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.apercuIndisponible)
    expect(screen.getByRole('button', { name: /Télécharger le PDF/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Signer le document/ })).toBeInTheDocument()
  })

  it('409 déjà signé : la page relit le lien et montre la signature posée', async () => {
    documentsApiMock.signerActePublic.mockRejectedValue(refus('exemple_409_deja_signe', 409))
    const user = userEvent.setup()
    monter()
    await remplir(user)
    documentsApiMock.etatActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Document signé le/)
    expect(screen.queryByText(TEXTES.fr.merci)).toBeNull()
    expect(screen.queryByRole('button', { name: /Signer le document/ })).toBeNull()
  })

  it('409 document refait : message, relecture, et la case « j’ai lu » à recocher', async () => {
    documentsApiMock.signerActePublic.mockRejectedValue(refus('exemple_409_document_modifie', 409))
    const user = userEvent.setup()
    monter()
    await remplir(user)
    const refait = { ...etat(), version: 2, empreinte: 'b'.repeat(64) }
    documentsApiMock.etatActePublic.mockResolvedValue({ data: refait })
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.modifie)
    await waitFor(() => expect(documentsApiMock.pdfActePublic).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('checkbox', { name: TEXTES.fr.consentement })).not.toBeChecked()
    // La signature suivante porte l'empreinte du document relu.
    documentsApiMock.signerActePublic.mockResolvedValue({ data: etat('exemple_signe') })
    await user.click(screen.getByRole('checkbox', { name: TEXTES.fr.consentement }))
    await user.click(screen.getByRole('button', { name: /Signer le document/ }))
    await waitFor(() => expect(documentsApiMock.signerActePublic).toHaveBeenCalledTimes(2))
    expect(documentsApiMock.signerActePublic.mock.calls[1][1].empreinte).toBe(refait.empreinte)
  })

  it('refus du serveur sans relecture : 400, 429 et réseau gardent le formulaire', async () => {
    const user = userEvent.setup()
    monter()
    await remplir(user)
    const bouton = screen.getByRole('button', { name: /Signer le document/ })
    documentsApiMock.signerActePublic.mockRejectedValueOnce(refus('exemple_400_contenu_invalide', 400))
    await user.click(bouton)
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTES.fr.aVerifier)
    documentsApiMock.signerActePublic.mockRejectedValueOnce({ response: { status: 429, data: {} } })
    await user.click(bouton)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.tropDeTentatives))
    documentsApiMock.signerActePublic.mockRejectedValueOnce(new Error('Network Error'))
    await user.click(bouton)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(TEXTES.fr.reseau))
    expect(documentsApiMock.etatActePublic).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText(TEXTES.fr.nom)).toHaveValue('Youssef EL EXEMPLE')
  })

  it('lien arabe : page de droite à gauche, textes et pavé de signature en arabe', async () => {
    documentsApiMock.etatActePublic.mockResolvedValue({ data: { ...etat(), langue: 'ar' } })
    const signe = { ...etat('exemple_signe'), langue: 'ar' }
    documentsApiMock.signerActePublic.mockResolvedValue({ data: signe })
    const user = userEvent.setup()
    monter()
    await remplir(user, TEXTES.ar)
    documentsApiMock.etatActePublic.mockResolvedValue({ data: signe })
    expect(screen.getByRole('main')).toHaveAttribute('dir', 'rtl')
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'ar')
    await user.click(screen.getByRole('button', { name: new RegExp(TEXTES.ar.telecharger.replace(/[()]/g, '\\$&')) }))
    expect(telechargement).toHaveBeenCalledWith(PDF, 'CTR-2026-11-0007-ar.pdf')
    await user.click(screen.getByRole('button', { name: new RegExp(TEXTES.ar.bouton) }))
    expect(await screen.findByText(TEXTES.ar.merci)).toBeInTheDocument()
    expect(screen.getByText(TEXTES.ar.modes.distance)).toBeInTheDocument()
  })
})
