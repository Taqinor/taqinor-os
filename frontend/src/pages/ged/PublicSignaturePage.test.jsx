import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import gedApi from '../../api/gedApi'
import PublicSignaturePage from './PublicSignaturePage.jsx'

/* XGED1/XGED2 — cérémonie de signature publique : consultation → consentement
   → signature/refus. Toutes les données gedApi sont mockées ; on vérifie le
   déroulé heureux (signer), le garde-fou du consentement, le refus, et l'état
   « lien invalide » (jamais de faux succès). */

vi.mock('../../api/gedApi', () => ({
  default: {
    getSignaturePublique: vi.fn(),
    signerPublique: vi.fn(),
    refuserPublique: vi.fn(),
    getSignatairePublique: vi.fn(),
    signerSignataire: vi.fn(),
    refuserSignataire: vi.fn(),
    envoyerCodeSignataire: vi.fn(),
    validerCodeSignataire: vi.fn(),
    // ADOC67 — comportement ANONYME réel : la liste des versions est
    // authentifiée (401) ; la page ne doit plus s'en servir.
    getVersions: vi.fn(() => Promise.reject({ response: { status: 401 } })),
    apercuVersionUrl: (id) => `/api/django/ged/versions/${id}/apercu/`,
  },
}))

function renderAt(path, element) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/ged/signature/:token" element={element} />
          <Route path="/ged/signataire/:token" element={element} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('XGED1 PublicSignaturePage (mono-signataire)', () => {
  it('consulte, consent puis signe le document', async () => {
    gedApi.getSignaturePublique.mockResolvedValue({
      data: {
        document_nom: 'NDA.pdf', document_id: 7,
        signataire_nom: 'Amine', statut: 'en_attente', champs: [],
      },
    })
    gedApi.signerPublique.mockResolvedValue({ data: { statut: 'signe' } })

    renderAt('/ged/signature/tok-123', <PublicSignaturePage mode="signature" />)

    await waitFor(() => expect(screen.getByText('NDA.pdf')).toBeInTheDocument())

    // Le bouton Signer est désactivé tant qu'on n'a pas consenti.
    const signer = screen.getByRole('button', { name: /Signer le document/i })
    expect(signer).toBeDisabled()

    await userEvent.click(screen.getByRole('checkbox'))
    expect(signer).toBeEnabled()
    await userEvent.click(signer)

    await waitFor(() =>
      expect(gedApi.signerPublique).toHaveBeenCalledWith(
        'tok-123', expect.objectContaining({ consentement: true })))
    await waitFor(() =>
      expect(screen.getByText(/votre signature a bien été enregistrée/i))
        .toBeInTheDocument())
  })

  it('DT-17 — réseau coupé : « Connexion impossible », et « Réessayer » recharge la page', async () => {
    gedApi.getSignaturePublique.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({
      data: { document_nom: 'NDA.pdf', document_id: 7, statut: 'en_attente', champs: [] },
    })
    renderAt('/ged/signature/tok-1', <PublicSignaturePage mode="signature" />)
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Connexion impossible')
    expect(alerte).not.toHaveTextContent(/introuvable|expiré/)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('NDA.pdf')).toBeInTheDocument()
  })

  it('refuse avec un motif', async () => {
    gedApi.getSignaturePublique.mockResolvedValue({
      data: { document_nom: 'Contrat.pdf', document_id: 3, statut: 'en_attente', champs: [] },
    })
    gedApi.refuserPublique.mockResolvedValue({ data: { statut: 'refuse' } })

    renderAt('/ged/signature/tok-9', <PublicSignaturePage mode="signature" />)
    await waitFor(() => expect(screen.getByText('Contrat.pdf')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: /^Refuser$/i }))
    await userEvent.type(screen.getByLabelText(/Motif du refus/i), 'Montant erroné')
    await userEvent.click(screen.getByRole('button', { name: /Confirmer le refus/i }))

    await waitFor(() =>
      expect(gedApi.refuserPublique).toHaveBeenCalledWith(
        'tok-9', { motif: 'Montant erroné' }))
    await waitFor(() =>
      expect(screen.getByText(/refusé de signer/i)).toBeInTheDocument())
  })

  it('affiche un message honnête sur un lien invalide (404)', async () => {
    gedApi.getSignaturePublique.mockRejectedValue({ response: { status: 404 } })
    renderAt('/ged/signature/bad', <PublicSignaturePage mode="signature" />)
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/introuvable|expiré/i))
  })
})

describe('XGED2 PublicSignaturePage (signataire d’un circuit)', () => {
  it('consulte via le jeton du destinataire', async () => {
    gedApi.getSignatairePublique.mockResolvedValue({
      data: {
        document_nom: 'Circuit.pdf', document_id: 12, nom: 'Sofia',
        role: 'approbateur', statut: 'notifie', demande_statut: 'en_cours',
        otp_requis: false, champs: [],
      },
    })
    renderAt('/ged/signataire/sig-1', <PublicSignaturePage mode="signataire" />)
    await waitFor(() => expect(screen.getByText('Circuit.pdf')).toBeInTheDocument())
    expect(gedApi.getSignatairePublique).toHaveBeenCalledWith('sig-1')
    // Le bouton de signature est présent (OTP non requis).
    expect(screen.getByRole('button', { name: /Signer le document/i })).toBeInTheDocument()
  })
})

describe('ADOC64 PublicSignaturePage — code exigé dès le chargement', () => {
  it('le bloc code s’affiche au chargement quand otp_requis', async () => {
    // Payload de forme réelle (`_signataire_publique_payload`).
    gedApi.getSignatairePublique.mockResolvedValue({
      data: {
        document_nom: 'Bail.pdf', document_id: 12, nom: 'Sofia',
        role: 'signataire', ordre: 1, statut: 'notifie',
        demande_statut: 'en_attente', auth_extra: 'sms',
        otp_requis: true, otp_degrade: false,
      },
    })
    renderAt('/ged/signataire/sig-otp', <PublicSignaturePage mode="signataire" />)
    expect(await screen.findByRole('button', { name: 'Recevoir un code' })).toBeInTheDocument()
    // Le formulaire de signature n'est pas proposé tant que le code n'est pas validé.
    expect(screen.queryByRole('button', { name: /Signer le document/i })).not.toBeInTheDocument()
  })

  it('passerelle absente : relit la cérémonie et propose la signature', async () => {
    const base = {
      document_nom: 'Bail.pdf', document_id: 12, nom: 'Sofia', role: 'signataire',
      ordre: 1, statut: 'notifie', demande_statut: 'en_attente', auth_extra: 'sms',
    }
    gedApi.getSignatairePublique
      .mockResolvedValueOnce({ data: { ...base, otp_requis: true, otp_degrade: false } })
      .mockResolvedValueOnce({ data: { ...base, otp_requis: false, otp_degrade: true } })
    gedApi.envoyerCodeSignataire.mockResolvedValue({ data: {
      envoye: false, mode: 'aucune', degrade: true,
      detail: 'Passerelle SMS indisponible : authentification dégradée, signature sans OTP.',
    } })
    renderAt('/ged/signataire/sig-deg', <PublicSignaturePage mode="signataire" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Recevoir un code' }))
    expect(await screen.findByRole('button', { name: /Signer le document/i })).toBeInTheDocument()
    expect(screen.queryByLabelText('Code reçu')).not.toBeInTheDocument()
  })
})

describe('ADOC67 PublicSignaturePage — aperçu par le jeton', () => {
  it('rend l’aperçu depuis apercu_url sans appeler /ged/versions/', async () => {
    gedApi.getSignaturePublique.mockResolvedValue({
      data: {
        document_nom: 'NDA.pdf', document_id: 7, signataire_nom: 'Amine',
        statut: 'en_attente', champs: [],
        apercu_url: '/api/django/ged/signature/tok-ap/document/',
        apercu_mime: 'application/pdf',
      },
    })
    renderAt('/ged/signature/tok-ap', <PublicSignaturePage mode="signature" />)
    const iframe = await screen.findByTitle('Aperçu du document')
    expect(iframe).toHaveAttribute('src', '/api/django/ged/signature/tok-ap/document/')
    expect(gedApi.getVersions).not.toHaveBeenCalled()
    expect(screen.queryByText(/L’aperçu du document n’est pas disponible/)).not.toBeInTheDocument()
  })
})
