import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import userEvent from '@testing-library/user-event'
import { renderGedPage } from './gedPage.testHelpers.jsx'
import gedApi from '../../../api/gedApi'
import { toast } from '../../../ui'
import ApprobationPage from './ApprobationPage.jsx'

/* PACT135 — onglet « Envoi en masse » : un modèle fusionné avec N
   destinataires (CSV OU sélection de clients CRM) → un document + une
   demande de signature PAR destinataire, suivis sous un `LotEnvoi` (XGED27).
   Couvre UNIQUEMENT le nouvel onglet (le smoke test des autres onglets vit
   déjà dans advanced.test.jsx). Mocks alignés sur `LotEnvoiSerializer`
   (id, libelle, modele_nom, total, nb_envoyes, nb_vus, nb_signes,
   nb_refuses, nb_erreurs) — jamais un champ inventé ni un total recalculé
   côté client. */

vi.mock('../../../api/gedApi', () => ({
  default: {
    getDemandesApprobation: vi.fn(() => Promise.resolve({ data: [] })),
    getDemandesSignature: vi.fn(() => Promise.resolve({ data: [] })),
    getModelesDocument: vi.fn(() => Promise.resolve({ data: [
      { id: 2, nom: 'Attestation maintenance', categorie: 'contrat', actif: true,
        corps_html: '<p>Attestation {{ nom }}</p>' },
    ] })),
    // ADOC13 — génération depuis un modèle avec le contexte saisi.
    createModeleDocument: vi.fn(() => Promise.resolve({ data: { id: 3 } })),
    genererModele: vi.fn(() => Promise.resolve({ data: { document: 34, created: true } })),
    getDocumentsList: vi.fn(() => Promise.resolve({ data: [] })),
    // Où le PDF généré est rangé.
    getDocument: vi.fn(() => Promise.resolve({ data: { id: 34, folder: 7 } })),
    getDossier: vi.fn(() => Promise.resolve({ data: { id: 7, nom: 'Mailing', cabinet_nom: 'Modèles' } })),
    getRolesSignataire: vi.fn(() => Promise.resolve({ data: [] })),
    getLotsEnvoi: vi.fn(),
    // XGED26/ZGED3 — analytique + tableau de bord (dégradent en `null`).
    getAnalytique: vi.fn(() => Promise.resolve({ data: null })),
    getTableauBordSignatures: vi.fn(() => Promise.resolve({ data: null })),
    envoyerLotSignature: vi.fn(() => Promise.resolve({
      data: { id: 9, libelle: 'Relance 2026', total: 2, nb_envoyes: 2, nb_vus: 0, nb_signes: 0, nb_refuses: 0, nb_erreurs: 0,
        resultats: [{ ok: true, email_envoye: true }, { ok: true, email_envoye: true }] },
    })),
    // WIR204 — PDF signé final (blob) + prolongation d'échéance.
    preuveDeSignature: vi.fn(() => Promise.resolve({ data: new Blob(), headers: {} })),
    pdfSigneDemande: vi.fn(() => Promise.resolve({
      data: new Blob(['%PDF'], { type: 'application/pdf' }), headers: {},
    })),
    prolongerDemandeSignature: vi.fn(() => Promise.resolve({ data: {} })),
    // AERR65 — gestes irréversibles confirmés.
    marquerSigne: vi.fn(() => Promise.resolve({ data: {} })),
    annulerDemandeSignature: vi.fn(() => Promise.resolve({ data: {} })),
    // ADOC63 / ADOC76 — création mono / circuit multi-signataires.
    createDemandeSignature: vi.fn(),
    creerDemandeMultiSignataires: vi.fn(),
    getChampsSignature: vi.fn(() => Promise.resolve({ data: [] })),
    deleteChampSignature: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

vi.mock('../../../api/crmApi', async () => (await import('./gedPage.testHelpers.jsx')).crmApiClientAlpha())

vi.mock('../../../ui', async (importOriginal) =>
  (await import('./gedPage.testHelpers.jsx')).uiToastEspion(await importOriginal()))

const renderPage = () => renderGedPage(ApprobationPage)

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getLotsEnvoi.mockResolvedValue({
    data: [{
      id: 3, modele: 2, modele_nom: 'Attestation maintenance', libelle: 'Renouvellement 2025',
      total: 5, nb_envoyes: 5, nb_vus: 2, nb_signes: 1, nb_refuses: 0, nb_erreurs: 0,
      created_at: '2026-07-01T09:00:00Z',
    }],
  })
})

describe('PACT135 ApprobationPage — Envoi en masse', () => {
  it('liste les lots avec leurs compteurs', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Envoi en masse' }))
    expect((await screen.findAllByText('Renouvellement 2025')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Attestation maintenance').length).toBeGreaterThan(0)
  })

  it('envoie un lot par sélection de clients CRM et affiche les compteurs du lot créé', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Envoi en masse' }))
    await screen.findAllByText('Renouvellement 2025')

    await userEvent.click(screen.getAllByRole('button', { name: /Nouvel envoi/i })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Choisir un modèle' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Attestation maintenance'))

    // Bascule vers la sélection de clients CRM (par défaut : CSV).
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Choisir la source des destinataires' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Sélection de clients CRM'))

    await userEvent.click(within(dialog).getByLabelText('Clients'))
    const listbox = await screen.findByRole('listbox')
    await userEvent.click(within(listbox).getByText('Client Alpha'))
    await userEvent.click(within(dialog).getByRole('button', { name: /Lancer l.envoi/i }))

    await waitFor(() => {
      expect(gedApi.envoyerLotSignature).toHaveBeenCalledWith({
        modele: '2', libelle: '', csvFile: undefined, clientIds: ['5'],
      })
      expect(toast.success).toHaveBeenCalledWith('2 demande(s) créée(s) sur 2, 2 courriel(s) parti(s).')
    })
  })

  it('refuse l’envoi CSV sans fichier choisi', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Envoi en masse' }))
    await screen.findAllByText('Renouvellement 2025')

    await userEvent.click(screen.getAllByRole('button', { name: /Nouvel envoi/i })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Choisir un modèle' }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Attestation maintenance'))
    await userEvent.click(within(dialog).getByRole('button', { name: /Lancer l.envoi/i }))

    expect(gedApi.envoyerLotSignature).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Choisissez un fichier CSV.')
  })
})

describe('ADOC13 ApprobationPage — Générer depuis un modèle', () => {
  it('Générer envoie le contexte saisi', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Modèles' }))
    await screen.findAllByText('Attestation maintenance')
    await userEvent.click(screen.getAllByRole('button', { name: 'Générer un document' })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('nom'), 'ALPHA')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Générer' }))
    await waitFor(() => {
      expect(gedApi.genererModele).toHaveBeenCalledWith(2, { nom: 'ALPHA' })
    })
  })
})

describe('ApprobationPage — générer : champs exigés et rangement dit', () => {
  const ouvrir = async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Modèles' }))
    await screen.findAllByText('Attestation maintenance')
    await userEvent.click(screen.getAllByRole('button', { name: 'Générer un document' })[0])
    return screen.findByRole('dialog')
  }

  it('un champ vide est nommé et rien n’est envoyé', async () => {
    gedApi.getModelesDocument.mockResolvedValueOnce({ data: [{
      id: 2, nom: 'Attestation maintenance', actif: true,
      corps_html: '<p>{{ nom_du_client }} {{ ville }} {{ المدينة }}</p>',
    }] })
    const dialog = await ouvrir()
    await userEvent.type(within(dialog).getByLabelText('nom du client'), 'ALPHA')
    await userEvent.type(within(dialog).getByLabelText('ville'), '   ')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Générer' }))
    expect(gedApi.genererModele).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Remplissez : « ville », « المدينة ».')
    expect(within(dialog).getByLabelText('ville')).toHaveAttribute('aria-invalid', 'true')
  })

  it('dit où le PDF est rangé et offre de le voir', async () => {
    const dialog = await ouvrir()
    await userEvent.type(within(dialog).getByLabelText('nom'), 'ALPHA')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Générer' }))
    expect(await screen.findByText('Modèles / Mailing')).toBeInTheDocument()
    expect(gedApi.getDocument).toHaveBeenCalledWith(34)
    expect(gedApi.getDossier).toHaveBeenCalledWith(7)
    expect(screen.getByRole('link', { name: 'Voir le document' })).toHaveAttribute('href', '/ged?document=34')
  })

  it('rangement illisible : le lien reste offert, aucun dossier inventé', async () => {
    gedApi.getDocument.mockRejectedValueOnce(new Error('refus'))
    const dialog = await ouvrir()
    await userEvent.type(within(dialog).getByLabelText('nom'), 'ALPHA')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Générer' }))
    expect(await screen.findByRole('link', { name: 'Voir le document' })).toBeInTheDocument()
    expect(screen.queryByText(/Rangé dans/)).toBeNull()
  })
})

describe('XGED26/ZGED3 ApprobationPage — Tableau de bord & Analytique', () => {
  it('affiche le kanban des demandes de signature par statut', async () => {
    gedApi.getTableauBordSignatures.mockResolvedValueOnce({ data: {
      colonnes: {
        en_attente: [{
          id: 1, document_id: 8, document_nom: 'Contrat.pdf', statut: 'en_attente',
          emetteur: 'reda', date_demande: '2026-07-01T09:00:00Z',
          expires_at: null, pourcentage_completion: 50,
        }],
        signe: [],
      },
      total: 1,
    } })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: /Tableau de bord/i }))
    expect(await screen.findByText('Contrat.pdf')).toBeInTheDocument()
    expect(screen.getByText('50%')).toBeInTheDocument()
  })

  it('affiche les KPIs d’approbation et de signature', async () => {
    gedApi.getAnalytique.mockResolvedValueOnce({ data: {
      approbations: { temps_cycle_moyen_jours: 2.5, par_statut: { approuve: 3 } },
      signatures: { taux_completion: 80, delai_moyen_envoi_signature_jours: 1.2, par_statut: { signe: 4 } },
    } })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: /Analytique/i }))
    expect(await screen.findByText('2.5 j')).toBeInTheDocument()
    expect(screen.getByText('80%')).toBeInTheDocument()
  })
})

describe('WIR204 ApprobationPage — PDF signé & prolongation d’échéance', () => {
  it('télécharge le PDF signé d’une demande déjà signée (statut signe)', async () => {
    gedApi.getDemandesSignature.mockResolvedValueOnce({ data: [
      { id: 4, document: 8, document_nom: 'Contrat.pdf', statut: 'signe',
        signataire_nom: 'Client X', signataire_email: 'x@y.com',
        date_demande: '2026-07-01T09:00:00Z' },
    ] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    const row = (await screen.findAllByText('Contrat.pdf')).map((el) => el.closest('tr')).find(Boolean)
    await userEvent.click(within(row).getByLabelText("Plus d'actions sur la ligne"))
    await userEvent.click(await screen.findByText('Télécharger le PDF signé'))

    await waitFor(() => expect(gedApi.pdfSigneDemande).toHaveBeenCalledWith(4))
  })

  it('n’affiche PAS le téléchargement pour une demande en_attente (statut requis : signe)', async () => {
    gedApi.getDemandesSignature.mockResolvedValueOnce({ data: [
      { id: 5, document: 8, document_nom: 'Devis.pdf', statut: 'en_attente',
        signataire_nom: 'Client Y', signataire_email: 'y@z.com',
        date_demande: '2026-07-01T09:00:00Z' },
    ] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    const row = (await screen.findAllByText('Devis.pdf')).map((el) => el.closest('tr')).find(Boolean)
    await userEvent.click(within(row).getByLabelText("Plus d'actions sur la ligne"))
    expect(screen.queryByText('Télécharger le PDF signé')).not.toBeInTheDocument()
    expect(await screen.findByText('Prolonger l’échéance')).toBeInTheDocument()
  })

  it('prolonge l’échéance d’une demande en_attente', async () => {
    gedApi.getDemandesSignature.mockResolvedValueOnce({ data: [
      { id: 5, document: 8, document_nom: 'Devis.pdf', statut: 'en_attente',
        signataire_nom: 'Client Y', signataire_email: 'y@z.com',
        date_demande: '2026-07-01T09:00:00Z' },
    ] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    const row = (await screen.findAllByText('Devis.pdf')).map((el) => el.closest('tr')).find(Boolean)
    await userEvent.click(within(row).getByLabelText("Plus d'actions sur la ligne"))
    await userEvent.click(await screen.findByText('Prolonger l’échéance'))

    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByLabelText('Nouvelle échéance')
    fireEvent.change(input, { target: { value: '2026-12-31T10:00' } })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Prolonger' }))

    await waitFor(() => expect(gedApi.prolongerDemandeSignature).toHaveBeenCalledWith(
      5, { expires_at: new Date('2026-12-31T10:00').toISOString() }))
  })
})

/* ADOC63 / ADOC76 — écran Approbation, versant signature.
   Réponses de forme RÉELLE (DemandeSignatureDocumentSerializer : id, token,
   lien_signature absolu, signataires[]) — jamais un champ inventé. */

const LIEN = 'https://erp.exemple.ma/ged/signature/tok-adoc63/'

describe('ADOC63 ApprobationPage — lien de signature', () => {
  it.each([
    [true, 'Le courriel est parti à a@x.ma.'],
    [false, /Aucun courriel n.est parti\. Copiez ce lien et envoyez-le vous-même/],
  ])('N1 — courriel parti : %s ; l’écran dit ce qui s’est passé, le lien se copie', async (parti, phrase) => {
    gedApi.createDemandeSignature.mockResolvedValue({
      data: {
        id: 12, document: 4, document_nom: 'Bail.pdf', statut: 'en_attente',
        signataire_nom: 'Client A', signataire_email: 'a@x.ma',
        token: 'tok-adoc63', lien_signature: LIEN, email_envoye: parti, signataires: [],
      },
    })
    gedApi.getDocumentsList.mockResolvedValue({ data: [{ id: 4, nom: 'Bail.pdf' }] })
    gedApi.getModelesDocument.mockResolvedValue({ data: [] })
    gedApi.getLotsEnvoi.mockResolvedValue({ data: [] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Faire signer un document/i }))[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByText('Choisir un document…').closest('button'))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Bail.pdf'))
    const champs = within(dialog).getAllByRole('textbox')
    await userEvent.type(champs[0], 'Client A')
    await userEvent.type(champs[1], 'a@x.ma')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer la demande' }))

    // F6 — l'identifiant part en NOMBRE : le serveur refuse « 4 » en texte.
    expect(gedApi.createDemandeSignature).toHaveBeenCalledWith({
      document: 4, signataire_nom: 'Client A', signataire_email: 'a@x.ma',
    })
    const lien = await screen.findByLabelText('Lien de signature de Client A')
    expect(screen.getByText(phrase)).toBeInTheDocument()
    expect(screen.queryByText(/a reçu ce lien/)).toBeNull()
    expect(lien).toHaveValue(LIEN)
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await userEvent.click(screen.getByRole('button', { name: 'Copier le lien de signature de Client A' }))
    expect(writeText).toHaveBeenCalledWith(LIEN)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Lien de signature copié.'))
  })
})

describe('F7 ApprobationPage — choix du document sans document', () => {
  async function ouvrirLaDemande() {
    gedApi.getModelesDocument.mockResolvedValue({ data: [] })
    gedApi.getLotsEnvoi.mockResolvedValue({ data: [] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Faire signer un document/i }))[0])
    return within(await screen.findByRole('dialog'))
  }

  it('dit qu’il n’y a aucun document et mène à l’ajout', async () => {
    gedApi.getDocumentsList.mockResolvedValue({ data: [] })
    const boite = await ouvrirLaDemande()
    expect(await boite.findByText(/Aucun document pour le moment/)).toBeInTheDocument()
    expect(boite.getByRole('link', { name: 'Ajouter un document' })).toHaveAttribute('href', '/ged')
    expect(boite.queryByText('Choisir un document…')).toBeNull()
  })

  it('tant que la liste n’est pas lue, ne la dit jamais vide', async () => {
    gedApi.getDocumentsList.mockReturnValue(new Promise(() => {}))
    const boite = await ouvrirLaDemande()
    expect(boite.getByText(/n’est pas encore chargée/)).toBeInTheDocument()
    expect(boite.queryByText(/Aucun document/)).toBeNull()
  })
})

describe('ERR-LISTES-PAGE1-17-SITES ApprobationPage — champs de signature', () => {
  it('lit TOUTES les pages des champs posés (51 objets ⇒ 51 lignes)', async () => {
    const tout = Array.from({ length: 51 }, (_, i) => ({
      id: i + 1, type_champ: 'signature', page: 1, requis: true,
    }))
    gedApi.getChampsSignature.mockImplementation(({ page = 1 } = {}) => Promise.resolve({
      data: {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
      },
    }))
    gedApi.creerDemandeMultiSignataires.mockResolvedValue({
      data: { id: 30, document: 4, statut: 'en_attente', lien_signature: null, signataires: [] },
    })
    gedApi.getDocumentsList.mockResolvedValue({ data: [{ id: 4, nom: 'Bail.pdf' }] })
    gedApi.getModelesDocument.mockResolvedValue({ data: [] })
    gedApi.getLotsEnvoi.mockResolvedValue({ data: [] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Circuit multi-signataires/i }))[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByText('Choisir un document…').closest('button'))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Bail.pdf'))
    await userEvent.type(within(dialog).getByPlaceholderText('Nom'), 'Sofia')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer le circuit' }))
    await waitFor(() => expect(
      screen.getAllByRole('button', { name: 'Supprimer le champ' })).toHaveLength(51))
    gedApi.getChampsSignature.mockImplementation(() => Promise.resolve({ data: [] }))
  })
})

describe('ADOC76 ApprobationPage — circuit multi-signataires', () => {
  it('le rôle est un choix fermé', async () => {
    gedApi.creerDemandeMultiSignataires.mockResolvedValue({
      data: { id: 30, document: 4, statut: 'en_attente', lien_signature: null, signataires: [] },
    })
    gedApi.getDocumentsList.mockResolvedValue({ data: [{ id: 4, nom: 'Bail.pdf' }] })
    gedApi.getModelesDocument.mockResolvedValue({ data: [] })
    gedApi.getLotsEnvoi.mockResolvedValue({ data: [] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Circuit multi-signataires/i }))[0])
    const dialog = await screen.findByRole('dialog')

    // Plus aucune saisie libre du rôle.
    expect(within(dialog).queryByPlaceholderText('Rôle')).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Rôle du destinataire 1' }))
    const options = within(await screen.findByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Signataire', 'Copie', 'Approbateur'])
    await userEvent.click(options[2])

    await userEvent.click(within(dialog).getByText('Choisir un document…').closest('button'))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Bail.pdf'))
    await userEvent.type(within(dialog).getByPlaceholderText('Nom'), 'Sofia')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer le circuit' }))

    await waitFor(() => expect(gedApi.creerDemandeMultiSignataires).toHaveBeenCalledWith(
      expect.objectContaining({
        destinataires: [expect.objectContaining({ nom: 'Sofia', role: 'approbateur', ordre: 1 })],
      })))
  })
})

describe('AERR173 ApprobationPage — supprimer un champ de signature', () => {
  it('AERR173 — supprimer un champ demande, Annuler n’envoie rien', async () => {
    gedApi.getChampsSignature.mockImplementation(() => Promise.resolve({ data: [
      { id: 1, type_champ: 'signature', page: 1, role: 'Client', requis: true },
    ] }))
    gedApi.creerDemandeMultiSignataires.mockResolvedValue({
      data: { id: 30, document: 4, statut: 'en_attente', lien_signature: null, signataires: [] },
    })
    gedApi.getDocumentsList.mockResolvedValue({ data: [{ id: 4, nom: 'Bail.pdf' }] })
    gedApi.getModelesDocument.mockResolvedValue({ data: [] })
    render(<MemoryRouter><ThemeProvider><ConfirmProvider><ApprobationPage /></ConfirmProvider></ThemeProvider></MemoryRouter>)
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Circuit multi-signataires/i }))[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByText('Choisir un document…').closest('button'))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Bail.pdf'))
    await userEvent.type(within(dialog).getByPlaceholderText('Nom'), 'Sofia')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer le circuit' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Supprimer le champ' }))
    const boite = await screen.findByRole('alertdialog')
    expect(within(boite).getByText(/Supprimer le champ Client \?/)).toBeInTheDocument()
    await userEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(gedApi.deleteChampSignature).not.toHaveBeenCalled()
    gedApi.getChampsSignature.mockImplementation(() => Promise.resolve({ data: [] }))
  })
})

describe('AERR65 ApprobationPage — confirmation des gestes irréversibles', () => {
  const ouvrirAction = async (libelle) => {
    gedApi.getDemandesSignature.mockResolvedValueOnce({ data: [
      { id: 6, document: 14, document_nom: 'Contrat 2026-14.pdf', statut: 'en_attente',
        signataire_nom: 'Client Z', signataire_email: 'z@x.ma',
        date_demande: '2026-07-01T09:00:00Z' },
    ] })
    render(<MemoryRouter><ThemeProvider><ConfirmProvider><ApprobationPage /></ConfirmProvider></ThemeProvider></MemoryRouter>)
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    const row = (await screen.findAllByText('Contrat 2026-14.pdf')).map((el) => el.closest('tr')).find(Boolean)
    await userEvent.click(within(row).getByLabelText("Plus d'actions sur la ligne"))
    await userEvent.click(await screen.findByText(libelle))
    return screen.findByRole('alertdialog')
  }

  it('Marquer comme signée puis Annuler : aucun appel ; la boîte nomme le document', async () => {
    const boite = await ouvrirAction('Marquer comme signée')
    expect(within(boite).getByText(/Contrat 2026-14\.pdf/)).toBeInTheDocument()
    await userEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(gedApi.marquerSigne).not.toHaveBeenCalled()
  })

  it('Marquer comme signée puis Confirmer : un seul appel', async () => {
    const boite = await ouvrirAction('Marquer comme signée')
    await userEvent.click(within(boite).getByRole('button', { name: 'Marquer comme signée' }))
    await waitFor(() => expect(gedApi.marquerSigne).toHaveBeenCalledTimes(1))
    expect(gedApi.marquerSigne).toHaveBeenCalledWith(6)
  })

  it('Annuler la demande puis Garder : aucun appel', async () => {
    const boite = await ouvrirAction('Annuler la demande')
    expect(within(boite).getByText(/Contrat 2026-14\.pdf/)).toBeInTheDocument()
    await userEvent.click(within(boite).getByRole('button', { name: 'Garder' }))
    expect(gedApi.annulerDemandeSignature).not.toHaveBeenCalled()
  })
})

describe('SIG-3 — le bureau sait où en est chaque signature', () => {
  const voir = async (demande) => {
    gedApi.getDemandesSignature.mockResolvedValueOnce({ data: [{
      id: 9, document: 8, document_nom: 'Contrat.pdf', signataire_nom: '', signataire_email: '', signataires: [],
      date_demande: '2026-07-01T09:00:00Z', ...demande }] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    return (await screen.findAllByText('Contrat.pdf')).map((el) => el.closest('tr')).find(Boolean)
  }
  const personne = (nom, statut, plus) => ({ id: nom, nom, role: 'signataire', statut, ...plus })

  it('télécharge la page de preuve d’une demande signée', async () => {
    const ligne = await voir({ statut: 'signe', signataire_nom: 'Leïla' })
    await userEvent.click(within(ligne).getByLabelText("Plus d'actions sur la ligne"))
    await userEvent.click(await screen.findByText('Télécharger la page de preuve'))
    await waitFor(() => expect(gedApi.preuveDeSignature).toHaveBeenCalledWith(9))
  })

  it.each([
    ['refus simple', { statut: 'refuse', signataire_nom: 'Leïla', motif_refus: 'Montant faux' }, 'Montant faux'],
    ['refus d’un circuit', { statut: 'refuse', signataires: [personne('Leïla', 'signe'),
      personne('Karim', 'refuse', { motif_refus: 'Montant faux' })] }, 'Karim : Montant faux'],
    ['circuit en cours', { statut: 'en_attente', signataires: [personne('Leïla', 'signe'), personne('Karim', 'notifie')] },
      '1 sur 2 ont signé'],
    ['échéance passée', { statut: 'en_attente', signataire_nom: 'Leïla', expires_at: '2020-03-02T09:00:00Z' },
      'Lien terminé le 02/03/2020'],
  ])('%s', async (_cas, demande, phrase) => {
    const ligne = await voir(demande)
    expect(within(ligne).getByText(phrase)).toBeInTheDocument()
    expect(within(ligne).getByText({ refuse: 'Refusée', en_attente: 'En attente' }[demande.statut])).toBeInTheDocument()
  })
})

describe('FR-3 — arriver sur les signatures depuis Documents', () => {
  it('ouvre l’onglet et la demande, document déjà choisi, une seule fois', async () => {
    gedApi.getDocumentsList.mockResolvedValue({ data: [{ id: 8, nom: 'contrat.pdf' }] })
    gedApi.createDemandeSignature.mockResolvedValue({ data: { id: 4 } })
    const user = userEvent.setup()
    renderGedPage(ApprobationPage, '/ged/approbation?onglet=signatures&signer=8')
    const fenetre = await screen.findByRole('dialog', { name: 'Faire signer' })
    expect(await within(fenetre).findByText('contrat.pdf')).toBeInTheDocument()
    const [nom, email] = within(fenetre).getAllByRole('textbox')
    await user.type(nom, 'Karim Alami')
    await user.type(email, 'karim@exemple.ma')
    await user.click(within(fenetre).getByRole('button', { name: 'Créer la demande' }))
    await waitFor(() => expect(gedApi.createDemandeSignature).toHaveBeenCalledWith({
      document: 8, signataire_nom: 'Karim Alami', signataire_email: 'karim@exemple.ma',
    }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('tab', { name: 'Signatures' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: 'Faire signer un document' })).toBeInTheDocument()
  })
})

describe('ApprobationPage — gestes acceptés par le serveur', () => {
  const revue = (extra) => ({
    id: 4, document: 8, document_nom: 'Devis.pdf', demandeur_nom: 'Reda', approbateur_nom: null,
    statut: 'en_attente', created_at: '2026-09-01T09:00:00Z', ...extra,
  })

  it.each([
    [null, 'En attente d’un approbateur'], ['Meryem', 'En attente de Meryem'],
  ])('refusé par le serveur : aucun geste, on dit qui est attendu (%s)', async (nom, texte) => {
    gedApi.getDemandesApprobation.mockResolvedValue({ data: [revue({ peut_decider: false, approbateur_nom: nom })] })
    renderPage()
    expect((await screen.findAllByText(texte)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Approuver' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Rejeter' })).toBeNull()
  })

  it('accepté par le serveur : Approuver et Rejeter', async () => {
    gedApi.getDemandesApprobation.mockResolvedValue({ data: [revue({ peut_decider: true })] })
    renderPage()
    expect((await screen.findAllByRole('button', { name: 'Approuver' })).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Rejeter' }).length).toBeGreaterThan(0)
  })

  it('sans modèle : pas d’envoi en masse, et on peut créer un modèle', async () => {
    gedApi.getModelesDocument.mockResolvedValue({ data: [] })
    gedApi.getLotsEnvoi.mockResolvedValue({ data: [] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Envoi en masse' }))
    expect((await screen.findAllByText(/Il faut d’abord un modèle/)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Nouvel envoi/ })).toBeNull()

    await userEvent.click(screen.getByRole('tab', { name: 'Modèles' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Nouveau modèle/ }))[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Nom du modèle'), 'Attestation')
    await userEvent.click(within(dialog).getByLabelText('Texte du document'))
    await userEvent.paste('Bonjour [Nom du client] <merci>\n\nFait le [date], [Nom & prénom], [تاريخ الإصدار] [&]{x}')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer' }))
    await waitFor(() => expect(gedApi.createModeleDocument).toHaveBeenCalledWith({
      nom: 'Attestation', categorie: '',
      corps_html: '<p>Bonjour {{ nom_du_client }} &lt;merci&gt;</p><p>Fait le {{ date }}, {{ nom_prenom }}, {{ تاريخ_الإصدار }} [&amp;]&#123;x}</p>',
    }))
  })
})
