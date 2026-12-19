import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'
import installationsApi from '../../../api/installationsApi'
import documentsApi from '../../../api/documentsApi'
import ReceptionChantier from './ReceptionChantier'

/* ACHT1380 — écran « Réception avec le client ». Les réponses viennent des
   exemples de contrat COMMITTÉS (jamais une charge inventée). Deux gardes :
   la signature est refusée en mots clairs sur un chantier annulé, et aucun solde
   n'est inventé (seul `argent.reste_ttc` servi s'affiche, rien sinon). */

vi.mock('../../../api/installationsApi', () => ({
  default: {
    getInstallation: vi.fn(), getRecette: vi.fn(), getRecettePompage: vi.fn(),
    getReservesChantier: vi.fn(), ajouterReserveChantier: vi.fn(), leverReserveChantier: vi.fn(),
    getPackRemise: vi.fn(), genererPackRemise: vi.fn(), getChantierArgent: vi.fn(),
  },
}))
vi.mock('../../../api/documentsApi', () => ({
  default: { dossierContrats: vi.fn(), emettreActe: vi.fn(), signerActe: vi.fn() },
}))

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
  if (argent instanceof Error) installationsApi.getChantierArgent.mockRejectedValue(argent)
  else installationsApi.getChantierArgent.mockResolvedValue(argent)
}
const monter = () => render(
  <MemoryRouter initialEntries={['/chantiers/reception?id=101']}><ReceptionChantier /></MemoryRouter>,
)

describe('ACHT1380 — Réception avec le client', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('affiche le reste à régler SERVI par argent, tel quel', async () => {
    preparer()
    monter()
    const ligne = await screen.findByText(/Reste à régler sur la vente/)
    expect(ligne.textContent).toMatch(/43\s?400 DH/)
    // Les essais se lisent en grille, mesure et verdict EN MOTS (jamais la seule couleur).
    const grille = screen.getByRole('heading', { name: /Ce que nous avons vérifié ensemble/ }).closest('section') ?? document.body
    expect(grille.textContent).toMatch(/Terre de l'installation/)
    expect(grille.textContent).toMatch(/8,4 Ω mesurés/)
    expect(grille.textContent).toMatch(/Relevé, sans verdict/)
    // Une seule source pour les réserves : jamais « avec réserves » à côté de « Aucune réserve ouverte ».
    expect(document.body.textContent).not.toMatch(/Conforme avec réserves/)
    expect(screen.getByRole('button', { name: 'Faire signer la réception' })).toBeDisabled()
    expect(screen.getByRole('button', { name: "Émettre l'acte de réception" })).toBeEnabled()
  })

  it("sans essai saisi : le dit en clair et mène à la saisie existante", async () => {
    preparer()
    installationsApi.getRecette.mockResolvedValue(reponseContrat('installations', 'recette_ci', 'exemple_vide'))
    monter()
    expect(await screen.findByText(/Aucune fiche de recette : aucun essai n'est encore saisi/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Saisir les essais/ })).toHaveAttribute('href', '/chantiers?id=101')
    expect(screen.queryByRole('list', { name: /essais/i })).toBeNull()
  })

  it("n'invente aucun solde quand argent ne sert rien (sans devis) ni pour un rôle refusé", async () => {
    preparer({ argent: reponseContrat('installations', 'chantier_argent', 'exemple_sans_devis') })
    const { unmount } = monter()
    await screen.findByRole('heading', { name: 'Signature de la réception' })
    expect(screen.queryByText(/Reste à régler/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/\b0 DH|NaN/)
    unmount()

    const refus = Object.assign(new Error('403'), { response: { status: 403, data: reponseContrat('installations', 'chantier_argent', 'exemple_technicien_refus').data } })
    preparer({ argent: refus })
    monter()
    await screen.findByRole('heading', { name: 'Signature de la réception' })
    expect(screen.queryByText(/Reste à régler/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/\bDH\b/)
  })

  it('refuse la signature sur un chantier annulé, en mots clairs', async () => {
    preparer({ inst: chantier({ annule: true }), dos: dossier(true) })
    monter()
    expect(await screen.findByText('Ce chantier est annulé : la réception ne peut plus être signée.')).toBeInTheDocument()
    const bouton = screen.getByRole('button', { name: 'Faire signer la réception' })
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(documentsApi.signerActe).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: "Émettre l'acte de réception" })).toBeNull()
    expect(document.body.textContent).not.toMatch(/Request failed|status code|\bErreur \d|annule\b|pv_reception/)
  })
})
