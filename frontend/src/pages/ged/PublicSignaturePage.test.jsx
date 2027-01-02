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

  it('réseau coupé au moment de signer : on parle de la connexion, et le nom connu est déjà écrit', async () => {
    gedApi.getSignaturePublique.mockResolvedValue({
      data: { document_nom: 'NDA.pdf', document_id: 7, signataire_nom: 'Amine', statut: 'en_attente', champs: [] },
    })
    gedApi.signerPublique.mockRejectedValueOnce(new Error('Network Error'))
    renderAt('/ged/signature/tok-1', <PublicSignaturePage mode="signature" />)
    expect(await screen.findByRole('textbox')).toHaveValue('Amine')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: /Signer le document/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez votre connexion internet')
    expect(screen.getByRole('checkbox')).toBeChecked()
  })

  it('trop d’essais ou serveur qui redémarre : une phrase claire, jamais la page HTML du serveur', async () => {
    const page = (status) => ({ response: { status, data: `<html><title>${status} Bad Gateway</title></html>` } })
    gedApi.getSignaturePublique.mockRejectedValueOnce(page(429)).mockResolvedValue({
      data: { document_nom: 'NDA.pdf', document_id: 7, statut: 'en_attente', champs: [] },
    })
    renderAt('/ged/signature/tok-1', <PublicSignaturePage mode="signature" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/^\s*Trop d’essais en peu de temps. Patientez une minute, puis réessayez.\s*Réessayer$/)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await userEvent.type(await screen.findByRole('textbox'), 'Nadia')
    await userEvent.click(screen.getByRole('checkbox'))
    for (const [status, phrase] of [[429, /Patientez une minute/], [502, /La signature n’a pas pu être enregistrée/]]) {
      gedApi.signerPublique.mockRejectedValueOnce(page(status))
      await userEvent.click(screen.getByRole('button', { name: 'Signer le document' }))
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(phrase))
      expect(document.body).not.toHaveTextContent(/html|Bad Gateway/)
    }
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

describe('SEM-11 — un lien qui ne sert plus dit pourquoi, et ne remercie que pour une vraie signature', () => {
  const fin = (code, detail) => ({ response: { status: 410, data: { detail, code } } })
  const NOUVEAU = "Demandez un nouveau lien à la personne qui vous l'a envoyé."
  const ouvrir = (err, mode = 'signature') => {
    gedApi.getSignaturePublique.mockRejectedValue(err)
    gedApi.getSignatairePublique.mockRejectedValue(err)
    renderAt(`/ged/${mode}/tok-fin`, <PublicSignaturePage mode={mode} />)
  }

  it.each(['signature', 'signataire'])('déjà signé (%s) : merci, sans rien demander', async (mode) => {
    ouvrir(fin('signe', 'Vous avez déjà signé ce document.'), mode)
    expect(await screen.findByText('Merci ! Votre signature a bien été enregistrée.')).toBeInTheDocument()
    expect(screen.queryByText(NOUVEAU)).toBeNull()
  })

  it('déjà refusé : la décision, pas un merci de signature', async () => {
    ouvrir(fin('refuse', 'Vous avez déjà refusé de signer ce document.'))
    expect(await screen.findByText(/Vous avez refusé de signer ce document/)).toBeInTheDocument()
    expect(screen.queryByText(/signature a bien été/)).toBeNull()
  })

  it.each([
    ['annule', 'Cette demande de signature a été annulée.', 'signature'],
    ['expire', 'Ce lien de signature a expiré.', 'signature'],
    ['expire', 'Ce lien de signature a expiré.', 'signataire'],
    ['close', 'Cette demande de signature est close.', 'signataire'],
    [undefined, 'Une raison que la page ne connaît pas.', 'signature'],
  ])('%s : « %s » (%s), et comment avoir un nouveau lien', async (code, phrase, mode) => {
    ouvrir(fin(code, phrase), mode)
    expect(await screen.findByRole('alert')).toHaveTextContent(phrase)
    expect(screen.getByText(NOUVEAU)).toBeInTheDocument()
    expect(screen.queryByText(/Merci/)).toBeNull()
    expect(screen.queryByText(/Consultez le document/)).toBeNull()
  })

  it('annulé pendant que la page est ouverte : ni merci, ni nom, ni titre', async () => {
    gedApi.getSignaturePublique.mockResolvedValue({ data: {
      document_nom: 'NDA.pdf', document_id: 7, signataire_nom: 'Amine', statut: 'en_attente', champs: [] } })
    gedApi.signerPublique.mockRejectedValue(fin('annule', 'Cette demande de signature a été annulée.'))
    renderAt('/ged/signature/tok-vif', <PublicSignaturePage mode="signature" />)
    await userEvent.click(await screen.findByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Signer le document' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cette demande de signature a été annulée.')
    expect(screen.queryByText(/Merci|Amine|NDA\.pdf/)).toBeNull()
  })
})

describe('XGED2 PublicSignaturePage (signataire d’un circuit)', () => {
  it('consulte via le jeton du destinataire', async () => {
    gedApi.getSignatairePublique.mockResolvedValue({
      data: {
        document_nom: 'Circuit.pdf', document_id: 12, nom: 'Sofia',
        role: 'signataire', statut: 'notifie', demande_statut: 'en_cours',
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

describe('SIG-2 — lire avant de signer, et savoir si c’est à soi', () => {
  const lire = (plus) => {
    gedApi.getSignatairePublique.mockResolvedValue({ data: {
      document_nom: 'Contrat.pdf', nom: 'Karim', role: 'signataire', statut: 'notifie', demande_statut: 'en_attente',
      champs: [], societe: 'Solaire Essai', telephone: '+212600000000', apercu_mime: 'application/pdf',
      apercu_url: '/api/django/ged/signataire/t/document/', ...plus,
    } })
    renderAt('/ged/signataire/t', <PublicSignaturePage mode="signataire" />)
  }

  it('dit qui envoie, et ouvre le document entier', async () => {
    lire()
    expect(await screen.findByRole('link', { name: 'Ouvrir le document' }))
      .toHaveAttribute('href', '/api/django/ged/signataire/t/document/')
    expect(screen.getByText('Solaire Essai')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Signer le document' })).toBeInTheDocument()
  })

  it.each([
    ['pas encore son tour', { statut: 'en_attente' }, /Une autre personne doit signer avant vous/],
    ['simple copie', { role: 'copie' }, /Vous n’avez rien à signer/],
  ])('%s : le document se lit, rien à remplir', async (_cas, plus, phrase) => {
    lire(plus)
    expect(await screen.findByText(phrase)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir le document' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Signer|Refuser/ })).not.toBeInTheDocument()
  })
})
