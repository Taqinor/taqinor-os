import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ThemeProvider } from '../design/ThemeProvider.jsx'

/* ============================================================================
   NTP2P29 — wizard d'onboarding fournisseur guidé.
   CRITÈRE D'ACCEPTATION : un dossier partiellement rempli affiche sa
   progression et BLOQUE le passage à l'étape récapitulatif.
   Vérifie aussi : l'étape 1 lit l'identité légale du référentiel, l'étape 2
   montre un statut PAR document, et un dossier complet débloque l'étape 3.
   ========================================================================== */

// ADRG36 — le wizard lit `stock_modifier` : ce compte le porte.
// ADRG131 — « Soumettre » suit `valider_dossier_fournisseur` ; `droits.codes` = null ⇒ tout accordé.
const droits = vi.hoisted(() => ({ codes: null }))
vi.mock('../pages/stock/usePeutEcrireStock', () => ({
  default: (code = 'stock_modifier') => (droits.codes ? droits.codes.includes(code) : true),
}))
vi.mock('../api/stockApi', () => ({
  default: {
    getOnboardingFournisseur: vi.fn(),
    createDossierOnboarding: vi.fn(),
    createDocumentFournisseur: vi.fn(),
    televerserDocumentFournisseur: vi.fn(),
    validerDossierOnboarding: vi.fn(),
    updateDocumentFournisseur: vi.fn(),
  },
}))

import stockApi from '../api/stockApi'
import { documentContrat } from '../test/fixtures/contractSamples'
import OnboardingFournisseurWizard from './OnboardingFournisseurWizard.jsx'

const FOURNISSEUR = {
  id: 7, nom: 'SolarImport', ice: '001234567000012',
  identifiant_fiscal: '12345678', rc: 'RC-4455', rib: '',
}

const REQUIS = [
  'rc', 'attestation_fiscale', 'attestation_cnss', 'rib_certifie', 'assurance',
]

function reponse({ recus = [], expires = [], statut = 'En attente' } = {}) {
  const manquants = REQUIS.filter((t) => !recus.includes(t))
  return {
    data: {
      dossier: {
        id: 3, fournisseur: 7, statut: 'en_attente', statut_display: statut,
        documents: recus.map((t, i) => ({ id: i + 1, type_document: t })),
      },
      obligatoire: false,
      progression: {
        requis: REQUIS, recus, manquants, expires,
        progression_pct: Math.round(recus.length / REQUIS.length * 100),
        complet: manquants.length === 0,
      },
    },
  }
}

function renderWizard(fournisseur = FOURNISSEUR) {
  return render(
    <ThemeProvider>
      <OnboardingFournisseurWizard fournisseur={fournisseur} />
    </ThemeProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  droits.codes = null
})

describe('OnboardingFournisseurWizard (NTP2P29)', () => {
  it('étape 1 — affiche l’identité légale du référentiel', async () => {
    stockApi.getOnboardingFournisseur.mockResolvedValue(reponse())
    renderWizard()
    expect(await screen.findByText('001234567000012')).toBeTruthy()
    expect(screen.getByText('RC-4455')).toBeTruthy()
    // Un champ vide est annoncé comme tel, jamais masqué.
    expect(screen.getByText('manquant')).toBeTruthy()
  })

  it('étape 1 — un RIB absent de la réponse est réservé, pas manquant', async () => {
    stockApi.getOnboardingFournisseur.mockResolvedValue(reponse())
    const sansRib = { ...FOURNISSEUR }
    delete sansRib.rib
    renderWizard(sansRib)
    expect(await screen.findByText('réservé aux achats')).toBeTruthy()
    expect(screen.queryByText('manquant')).toBeNull()
  })

  it('affiche la progression et bloque le récapitulatif si incomplet', async () => {
    stockApi.getOnboardingFournisseur.mockResolvedValue(
      reponse({ recus: ['rc', 'attestation_cnss'] }))
    renderWizard()

    const progression = await screen.findByTestId('onboarding-progression')
    expect(progression.textContent).toContain('2/5')

    // Étape 1 → 2 autorisé.
    fireEvent.click(screen.getByTestId('onboarding-suivant'))
    await waitFor(() =>
      expect(screen.getByTestId('onboarding-piece-rc')).toBeTruthy())

    // Étape 2 → 3 BLOQUÉ tant que des pièces manquent.
    expect(screen.getByTestId('onboarding-suivant')).toBeDisabled()
    expect(screen.getByText(/Récapitulatif accessible une fois/i)).toBeTruthy()
  })

  it('étape 2 — un statut par document', async () => {
    stockApi.getOnboardingFournisseur.mockResolvedValue(
      reponse({ recus: ['rc'], expires: ['assurance'] }))
    renderWizard()
    await screen.findByTestId('onboarding-progression')
    fireEvent.click(screen.getByTestId('onboarding-suivant'))

    const rc = await screen.findByTestId('onboarding-piece-rc')
    expect(rc.textContent).toContain('reçue')
    expect(screen.getByTestId('onboarding-piece-assurance').textContent)
      .toContain('expirée')
    expect(screen.getByTestId('onboarding-piece-rib_certifie').textContent)
      .toContain('manquante')
  })

  it('un dossier complet débloque le récapitulatif et la soumission', async () => {
    stockApi.getOnboardingFournisseur.mockResolvedValue(
      reponse({ recus: REQUIS }))
    stockApi.validerDossierOnboarding.mockResolvedValue({ data: {} })
    renderWizard()

    const progression = await screen.findByTestId('onboarding-progression')
    expect(progression.textContent).toContain('100%')

    fireEvent.click(screen.getByTestId('onboarding-suivant'))
    await waitFor(() =>
      expect(screen.getByTestId('onboarding-piece-rc')).toBeTruthy())
    expect(screen.getByTestId('onboarding-suivant')).not.toBeDisabled()

    fireEvent.click(screen.getByTestId('onboarding-suivant'))
    const bouton = await screen.findByRole(
      'button', { name: /Soumettre pour validation/i })
    expect(bouton).not.toBeDisabled()
    fireEvent.click(bouton)
    await waitFor(() =>
      expect(stockApi.validerDossierOnboarding).toHaveBeenCalledWith(
        3, { valider: true }))
  })

  it('sans valider_dossier_fournisseur : pas de Soumettre', async () => {
    droits.codes = ['stock_voir', 'stock_modifier']  // Technicien responsable
    stockApi.getOnboardingFournisseur.mockResolvedValue(reponse({ recus: REQUIS }))
    renderWizard()
    await screen.findByTestId('onboarding-progression')
    fireEvent.click(screen.getByTestId('onboarding-suivant'))
    await waitFor(() => expect(screen.getByTestId('onboarding-piece-rc')).toBeTruthy())
    fireEvent.click(screen.getByTestId('onboarding-suivant'))
    expect(await screen.findByText(/pièce·s/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Soumettre pour validation/i })).toBeNull()
  })

  it('propose d’ouvrir un dossier quand il n’en existe aucun', async () => {
    stockApi.getOnboardingFournisseur.mockResolvedValue({
      data: { dossier: null, obligatoire: false, progression: { requis: REQUIS, recus: [], manquants: REQUIS, expires: [], progression_pct: 0, complet: false } },
    })
    stockApi.createDossierOnboarding.mockResolvedValue({ data: { id: 9 } })
    renderWizard()

    const bouton = await screen.findByRole(
      'button', { name: /Ouvrir un dossier/i })
    fireEvent.click(bouton)
    await waitFor(() =>
      expect(stockApi.createDossierOnboarding).toHaveBeenCalledWith(
        { fournisseur: 7 }))
  })

  // ASTK225 (FOUR-12) — la date d'expiration d'une pièce d'onboarding est
  // saisissable et envoyée avec le téléversement (réponse = le contrat).
  it('date d\'expiration envoyée', async () => {
    const element = documentContrat('stock', 'fournisseur_conformite')
      .routes.documents_fournisseur.exemple_element
    stockApi.getOnboardingFournisseur.mockResolvedValue(reponse({ recus: [] }))
    stockApi.createDocumentFournisseur.mockResolvedValue({ data: element })
    stockApi.televerserDocumentFournisseur.mockResolvedValue({ data: element })
    renderWizard()
    await screen.findByTestId('onboarding-progression')
    fireEvent.click(screen.getByTestId('onboarding-suivant'))
    const date = await screen.findByLabelText('Date d\'expiration Registre du commerce')
    fireEvent.change(date, { target: { value: element.date_expiration } })
    const fichier = new File(['%PDF'], 'rc.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Téléverser Registre du commerce'),
      { target: { files: [fichier] } })
    await waitFor(() => expect(stockApi.createDocumentFournisseur).toHaveBeenCalledWith({
      dossier: 3, type_document: 'rc', date_expiration: element.date_expiration,
    }))
    await waitFor(() => expect(stockApi.televerserDocumentFournisseur)
      .toHaveBeenCalledWith(element.id, expect.any(FormData)))
  })
})
