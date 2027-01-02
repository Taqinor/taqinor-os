import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gedApi from '../../../api/gedApi'
import { renderAvecAuth } from '../../../test/renderAvecAuth.jsx'
import { toast } from '../../../ui'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import ApprobationPage from './ApprobationPage.jsx'
import RetentionPage from './RetentionPage.jsx'
import TagsPage from './TagsPage.jsx'
import ChecklistPage from './ChecklistPage.jsx'
import AClasserPage from './AClasserPage.jsx'

/* UX45–UX47 — tests de rendu (smoke) + chemin d'erreur legal-hold (403).
   Toutes les données gedApi sont mockées : on vérifie que les écrans montent
   sans planter et que la levée d'un legal hold refusée (403) est surfacée en
   toast propre (jamais de JSON brut, jamais d'échec silencieux). */

vi.mock('../../../api/gedApi', () => ({
  default: {
    getDemandesApprobation: vi.fn(() => Promise.resolve({ data: [] })),
    getDemandesSignature: vi.fn(() => Promise.resolve({ data: [] })),
    getModelesDocument: vi.fn(() => Promise.resolve({ data: [] })),
    getDocumentsList: vi.fn(() => Promise.resolve({ data: [] })),
    // PACT135 — onglet Envoi en masse (les cas complets vivent dans ApprobationPage.test.jsx).
    getLotsEnvoi: vi.fn(() => Promise.resolve({ data: [] })),
    // XGED26/ZGED3 — analytique + tableau de bord (dégradent en `null`).
    getAnalytique: vi.fn(() => Promise.resolve({ data: null })),
    getTableauBordSignatures: vi.fn(() => Promise.resolve({ data: null })),
    getPolitiquesRetention: vi.fn(() => Promise.resolve({ data: [] })),
    getDocumentsEchus: vi.fn(() => Promise.resolve({ data: [] })),
    getArchivagesLegaux: vi.fn(() => Promise.resolve({ data: [] })),
    getLegalHolds: vi.fn(() => Promise.resolve({ data: [] })),
    getPartages: vi.fn(() => Promise.resolve({ data: [] })),
    getJournalAcces: vi.fn(() => Promise.resolve({ data: [] })),
    // PACT134 — onglet Dispositions (les cas complets vivent dans RetentionPage.test.jsx).
    getDemandesDisposition: vi.fn(() => Promise.resolve({ data: [] })),
    getQuotaEtat: vi.fn(() => Promise.resolve({
      data: { usage_octets: 0, quota_octets: 0, restant_octets: 0, depasse: false, illimite: true },
    })),
    getTags: vi.fn(() => Promise.resolve({ data: [] })),
    getTagAssignments: vi.fn(() => Promise.resolve({ data: [] })),
    getDocumentsAClasser: vi.fn(),
    neConcerneAucuneFiche: vi.fn(() => Promise.resolve({})),
    remettreAClasser: vi.fn(() => Promise.resolve({})),
    createLien: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    getLiens: vi.fn(() => Promise.resolve({ data: [] })),
    leverLegalHold: vi.fn(),
    // XGED2/XGED3 — circuit multi-signataires + champs positionnés.
    getRolesSignataire: vi.fn(() => Promise.resolve({ data: [] })),
    creerDemandeMultiSignataires: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    getChampsSignature: vi.fn(() => Promise.resolve({ data: [] })),
    createChampSignature: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    deleteChampSignature: vi.fn(() => Promise.resolve({ data: {} })),
    annulerDemandeSignature: vi.fn(() => Promise.resolve({ data: {} })),
    // WIR164 — checklist (XGED8), validation OCR (XGED13), tampons (XGED16).
    getDossiers: vi.fn(() => Promise.resolve({ data: [] })),
    getCabinets: vi.fn(() => Promise.resolve({ data: [] })),
    getExigences: vi.fn(() => Promise.resolve({ data: [] })),
    getDemandesDocument: vi.fn(() => Promise.resolve({ data: [] })),
    getUsers: vi.fn(() => Promise.resolve({ data: [
      { id: 4, username: 'vendeur', first_name: 'Samir', last_name: 'Essai', is_active: true },
      { id: 5, username: 'ancien', is_active: false },
      { id: 6, username: 'portail', is_active: true, portee: 'portail_client' },
      { id: 7, username: 'termine', is_active: true, portee: 'interne', acces_jusquau: '2020-01-01' },
    ] })),
    getValidationsOcr: vi.fn(() => Promise.resolve({ data: [] })),
    getTamponsSociete: vi.fn(() => Promise.resolve({ data: [] })),
    getStampsDisponibles: vi.fn(() => Promise.resolve({
      data: ['Payé', 'Validé', 'Confidentiel'],
    })),
    getChecklist: vi.fn(() => Promise.resolve({ data: [] })),
    createExigence: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    deleteExigence: vi.fn(() => Promise.resolve({ data: {} })),
    createDemandeDocument: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    relancerDemandeDocument: vi.fn(() => Promise.resolve({ data: {} })),
    validerOcr: vi.fn(() => Promise.resolve({ data: {} })),
    createTamponSociete: vi.fn(() => Promise.resolve({ data: { id: 9, libelle: 'Archivé RH' } })),
    deleteTamponSociete: vi.fn(() => Promise.resolve({ data: {} })),
    getVersions: vi.fn(() => Promise.resolve({ data: [{ id: 55, version: 1 }] })),
    createAnnotation: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    // XGED16/WIR249 — export du PDF annoté (blob), après apposition réussie.
    exportPdfAnnote: vi.fn(() => Promise.resolve({
      data: new Blob(['%PDF'], { type: 'application/pdf' }), headers: {},
    })),
  },
}))

vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
  }
})

// ADRG85 — RetentionPage lit `state.auth` (legal holds sous `ged_gouvernance`) :
// compte hérité au palier admin, qui garde tous les gestes.
function renderPage(ui) {
  return renderAvecAuth(ui, { role: 'admin' }, { theme: true })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('UX45 ApprobationPage', () => {
  it('rend les onglets sans planter', async () => {
    renderPage(<ApprobationPage />)
    expect((await screen.findAllByText('Approbations & revue')).length).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { name: 'Signatures' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Modèles' })).toBeInTheDocument()
  })

  it('XGED2 — le circuit multi-signataires ajoute/retire des destinataires ordonnés', async () => {
    gedApi.getDocumentsList.mockResolvedValue({
      data: [{ id: 4, nom: 'Bail.pdf' }],
    })
    renderPage(<ApprobationPage />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Signatures' }))
    await userEvent.click((await screen.findAllByRole('button', { name: /Circuit multi-signataires/i }))[0])

    // Un destinataire de départ + le routage séquentiel par défaut.
    expect((await screen.findAllByText(/Ordre de signature/i)).length).toBeGreaterThan(0)
    expect(screen.getAllByPlaceholderText('Nom')).toHaveLength(1)

    // Ajout d'un 2e destinataire (les ordres 1, 2 sont posés à la création).
    await userEvent.click(screen.getAllByRole('button', { name: /Ajouter un destinataire/i })[0])
    expect(screen.getAllByPlaceholderText('Nom')).toHaveLength(2)

    // Retrait du 2e destinataire.
    await userEvent.click(screen.getAllByRole('button', { name: /Retirer le destinataire 2/i })[0])
    expect(screen.getAllByPlaceholderText('Nom')).toHaveLength(1)
  })
})

describe('UX46 RetentionPage', () => {
  it('rend les politiques et les onglets sans planter', async () => {
    renderPage(<RetentionPage />)
    expect((await screen.findAllByText('Politiques de rétention')).length).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { name: 'Documents bloqués' })).toBeInTheDocument()
  })

  it('surfacer une levée de blocage refusée (403) en toast (jamais de JSON brut)', async () => {
    // Un hold ACTIF est listé ; sa levée renvoie 403 (garde légale).
    gedApi.getLegalHolds.mockResolvedValueOnce({
      data: [{
        id: 7, document: 3, document_nom: 'Contrat.pdf', motif: 'Litige',
        actif: true, date_pose: '2026-06-01T10:00:00Z', place_par_nom: 'Reda',
      }],
    })
    gedApi.leverLegalHold.mockRejectedValueOnce({
      response: { status: 403, data: { detail: 'Levée refusée : document sous archivage légal.' } },
    })

    renderPage(<ConfirmProvider><RetentionPage /></ConfirmProvider>)

    // Onglet Legal holds.
    await userEvent.click(await screen.findByRole('tab', { name: 'Documents bloqués' }))
    // L'action unique « Lever le hold » est un bouton d'action rapide de la ligne
    // (label = accessible name), présent même masqué visuellement.
    const levers = await screen.findAllByRole('button', { name: 'Lever le blocage' })
    await userEvent.click(levers[0])
    // AERR173 — la levée du gel demande d'abord confirmation.
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Lever le blocage' }))

    await waitFor(() => {
      expect(gedApi.leverLegalHold).toHaveBeenCalledWith(7)
    })
    // AERR55 — le 403 est dit par le toast global (intercepteur axios), pas répété.
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe('UX47 TagsPage', () => {
  it('rend la taxonomie et les onglets sans planter', async () => {
    renderPage(<TagsPage />)
    expect((await screen.findAllByText('Étiquettes')).length).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { name: 'Liens transverses' })).toBeInTheDocument()
  })
})

describe('WIR164 ChecklistPage', () => {
  it('rend les onglets checklist/exigences/demandes/OCR/tampons sans planter', async () => {
    renderPage(<ChecklistPage />)
    expect(await screen.findByRole('tab', { name: /Pièces attendues/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Exigences' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Demandes de pièces' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Validation OCR' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Tampons/ })).toBeInTheDocument()
  })

  it('crée un tampon société propre depuis le formulaire (WIR164)', async () => {
    renderPage(<ChecklistPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Tampons/ }))
    await userEvent.click(screen.getAllByRole('button', { name: /Nouveau tampon/i })[0])
    await userEvent.type(screen.getByPlaceholderText('Ex. Archivé RH'), 'Archivé RH')
    await userEvent.click(screen.getAllByRole('button', { name: 'Créer' })[0])
    await waitFor(() => {
      expect(gedApi.createTamponSociete).toHaveBeenCalledWith({ libelle: 'Archivé RH' })
      expect(toast.success).toHaveBeenCalledWith('Tampon créé.')
    })
  })

  it('appose un tampon sur la dernière version d’un document (WIR164)', async () => {
    gedApi.getDocumentsList.mockResolvedValueOnce({
      data: [{ id: 4, nom: 'Bail.pdf' }],
    })
    renderPage(<ChecklistPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Tampons/ }))
    await userEvent.click(screen.getAllByRole('button', { name: /Apposer un tampon/i })[0])

    await userEvent.click(screen.getByRole('combobox', { name: /Choisir un document/i }))
    await userEvent.click((await screen.findAllByText('Bail.pdf'))[0])
    await userEvent.click(screen.getByRole('combobox', { name: /Choisir un tampon/i }))
    await userEvent.click((await screen.findAllByText('Payé'))[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Apposer' })[0])

    await waitFor(() => {
      expect(gedApi.getVersions).toHaveBeenCalledWith(
        expect.objectContaining({ document: '4' }))
      expect(gedApi.createAnnotation).toHaveBeenCalledWith({
        version: 55, type_annotation: 'tampon', page: 0, x: 10, y: 10, contenu: 'Payé',
      })
      expect(toast.success).toHaveBeenCalledWith('Tampon apposé.')
    })
  })

  it('ERR-LISTES-PAGE1-17-SITES — tampon sur la DERNIÈRE version même sur la page 2', async () => {
    const versions = Array.from({ length: 51 }, (_, i) => ({ id: 500 + i, version: i + 1 }))
    gedApi.getVersions.mockImplementation(({ page = 1 } = {}) => Promise.resolve({
      data: {
        count: 51,
        next: page === 1 ? 'http://x/?page=2' : null,
        results: page === 1 ? versions.slice(0, 50) : versions.slice(50),
      },
    }))
    gedApi.getDocumentsList.mockResolvedValueOnce({ data: [{ id: 4, nom: 'Bail.pdf' }] })
    renderPage(<ChecklistPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Tampons/ }))
    await userEvent.click(screen.getAllByRole('button', { name: /Apposer un tampon/i })[0])
    await userEvent.click(screen.getByRole('combobox', { name: /Choisir un document/i }))
    await userEvent.click((await screen.findAllByText('Bail.pdf'))[0])
    await userEvent.click(screen.getByRole('combobox', { name: /Choisir un tampon/i }))
    await userEvent.click((await screen.findAllByText('Payé'))[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Apposer' })[0])
    await waitFor(() => expect(gedApi.getVersions).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2 })))
    await waitFor(() => expect(gedApi.createAnnotation).toHaveBeenCalledWith(
      expect.objectContaining({ version: 550 })))
    gedApi.getVersions.mockImplementation(() => Promise.resolve({ data: [{ id: 55, version: 1 }] }))
  })

  // XGED16/WIR249 — le bouton d'export du PDF annoté n'apparaît qu'APRÈS une
  // apposition réussie (le dialogue reste ouvert pour l'exporter).
  it('WIR249 — exporte le PDF annoté après avoir apposé un tampon', async () => {
    gedApi.getDocumentsList.mockResolvedValueOnce({
      data: [{ id: 4, nom: 'Bail.pdf' }],
    })
    renderPage(<ChecklistPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /Tampons/ }))
    await userEvent.click(screen.getAllByRole('button', { name: /Apposer un tampon/i })[0])

    await userEvent.click(screen.getByRole('combobox', { name: /Choisir un document/i }))
    await userEvent.click((await screen.findAllByText('Bail.pdf'))[0])
    await userEvent.click(screen.getByRole('combobox', { name: /Choisir un tampon/i }))
    await userEvent.click((await screen.findAllByText('Payé'))[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Apposer' })[0])

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Tampon apposé.'))

    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: /Télécharger le PDF annoté/i }))

    await waitFor(() => expect(gedApi.exportPdfAnnote).toHaveBeenCalledWith(55))

    // Ferme le dialogue via « Terminé » (plus « Apposer »/« Annuler »).
    await userEvent.click(within(dialog).getByRole('button', { name: 'Terminé' }))
  })
})

describe('ChecklistPage — relances de pièces', () => {
  const demande = (extra) => ({
    id: 8, libelle: 'Facture d’électricité', folder_nom: 'Pièces', statut: 'en_attente',
    nombre_relances: 0, destinataire_nom: 'Client Alpha', destinataire_email: 'alpha@exemple.test', ...extra,
  })
  const ouvrir = async (d) => {
    gedApi.getDemandesDocument.mockResolvedValue({ data: [d] })
    renderPage(<ChecklistPage />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Demandes de pièces' }))
    await screen.findAllByText('Facture d’électricité')
  }

  it('sans compte à prévenir : pas de « Relancer », un e-mail à écrire soi-même', async () => {
    await ouvrir(demande({ relance_possible: false }))
    expect(screen.queryByRole('button', { name: 'Relancer' })).toBeNull()
    expect(screen.getAllByText(/À relancer vous-même/).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'alpha@exemple.test' })[0].getAttribute('href'))
      .toMatch(/^mailto:alpha@exemple\.test\?subject=/)
  })

  it('n’annonce « Relance envoyée » que si le compteur a monté', async () => {
    gedApi.relancerDemandeDocument.mockResolvedValueOnce({ data: { nombre_relances: 0 } })
    await ouvrir(demande({ relance_possible: true }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Relancer' })[0])
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('le nombre de relances a son libellé sur la carte de téléphone', async () => {
    await ouvrir(demande({ relance_possible: true }))
    const carte = document.querySelector('[data-dt-cards]')
    expect(within(carte).getByText('Relances')).toBeInTheDocument()
  })
})

describe('ChecklistPage — à qui demander la pièce', () => {
  const ouvrir = async () => {
    gedApi.getDossiers.mockResolvedValue({ data: [{ id: 3, nom: 'Pièces' }] })
    renderPage(<ChecklistPage />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Demandes de pièces' }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'Nouvelle demande' }))[0])
    const dialog = await screen.findByRole('dialog')
    await choisir(dialog, 'Dossier', 'Pièces')
    await userEvent.type(within(dialog).getByLabelText('Pièce demandée'), 'CIN')
    return dialog
  }
  const choisir = async (dialog, champ, option) => {
    await userEvent.click(within(dialog).getByRole('combobox', { name: champ }))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText(option))
  }
  const creer = (dialog) => userEvent.click(within(dialog).getByRole('button', { name: 'Créer' }))

  it('une personne de la société part comme compte, jamais un compte fermé, terminé ou de portail', async () => {
    const dialog = await ouvrir()
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Personne' }))
    const liste = await screen.findByRole('listbox')
    expect(within(liste).getAllByRole('option').map((o) => o.textContent)).toEqual(['Samir Essai'])
    await userEvent.click(within(liste).getByText('Samir Essai'))
    await creer(dialog)
    await waitFor(() => expect(gedApi.createDemandeDocument).toHaveBeenCalledWith({
      folder: '3', exigence: undefined, libelle: 'CIN', utilisateur: '4',
      destinataire_nom: '', destinataire_email: '', echeance: undefined,
    }))
  })

  it('sans personne choisie : rien n’est envoyé', async () => {
    const dialog = await ouvrir()
    await creer(dialog)
    expect(gedApi.createDemandeDocument).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Choisissez la personne, ou passez à « Un contact externe ».')
  })

  it('un contact externe part avec son nom et son e-mail, sans compte', async () => {
    const dialog = await ouvrir()
    await choisir(dialog, 'Demander à', 'Un contact externe')
    await userEvent.type(within(dialog).getByLabelText('Nom du contact'), 'Client Alpha')
    await userEvent.type(within(dialog).getByLabelText('E-mail du contact'), 'alpha@exemple.test')
    await creer(dialog)
    await waitFor(() => expect(gedApi.createDemandeDocument).toHaveBeenCalledWith({
      folder: '3', exigence: undefined, libelle: 'CIN', utilisateur: undefined,
      destinataire_nom: 'Client Alpha', destinataire_email: 'alpha@exemple.test', echeance: undefined,
    }))
  })
})

describe('AClasserPage (DT-54)', () => {
  const DOC = {
    source: 'document', id: 12, nom: 'CIN_Benzorgati.pdf', mime: 'application/pdf', taille: 20, date: '2027-01-02T09:00:00Z',
    auteur: 'Meryem', url: '/api/django/ged/versions/3/apercu/',
    propositions: [
      { model: 'crm.client', id: 4, libelle: 'client Benzorgati' }, { model: 'crm.lead', id: 7, libelle: 'lead Benzorgati' }],
  }
  const servir = (total, documents) => gedApi.getDocumentsAClasser.mockResolvedValueOnce({ data: { total, documents } })

  it('un clic relie le document à la fiche proposée, et il sort de la liste', async () => {
    servir(1, [DOC])
    servir(0, [])
    renderPage(<AClasserPage />)
    expect(await screen.findByText('À classer · 1')).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Relier CIN_Benzorgati.pdf à client Benzorgati' })[0])
    expect(gedApi.createLien).toHaveBeenCalledWith({ document: 12, model: 'crm.client', id: 4 })
    expect(await screen.findAllByText('Rien à classer')).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Relier/ })).toBeNull()
  })

  it('« Ne concerne aucune fiche » sort le document de la liste, et « Annuler » l’y remet', async () => {
    servir(1, [DOC])
    servir(0, [])
    servir(1, [DOC])
    renderPage(<AClasserPage />)
    await userEvent.click((await screen.findAllByRole('button', { name: 'CIN_Benzorgati.pdf ne concerne aucune fiche' }))[0])
    expect(gedApi.neConcerneAucuneFiche).toHaveBeenCalledWith(12)
    expect(await screen.findAllByText('Rien à classer')).not.toHaveLength(0)
    const [message, options] = toast.success.mock.lastCall
    expect(message).toBe('« CIN_Benzorgati.pdf » ne concerne aucune fiche. Il reste à sa place.')
    await act(async () => { await options.action.onClick() })
    expect(gedApi.remettreAClasser).toHaveBeenCalledWith(12)
    expect(await screen.findByText('À classer · 1')).toBeInTheDocument()
  })

  it('un refus laisse le document dans la liste', async () => {
    servir(1, [DOC])
    gedApi.neConcerneAucuneFiche.mockRejectedValueOnce(new Error('réseau'))
    renderPage(<AClasserPage />)
    await userEvent.click((await screen.findAllByRole('button', { name: 'CIN_Benzorgati.pdf ne concerne aucune fiche' }))[0])
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Le document n’a pas pu être classé.'))
    expect(screen.getByText('À classer · 1')).toBeInTheDocument()
  })

  it('sans proposition, la fiche se cherche ; au-delà de la page, le reste est annoncé', async () => {
    servir(31, [{ ...DOC, propositions: [] }])
    renderPage(<AClasserPage />)
    await userEvent.click((await screen.findAllByRole('button', { name: 'Chercher la fiche pour CIN_Benzorgati.pdf' }))[0])
    expect(await screen.findByRole('textbox', { name: 'Nom de la fiche' })).toBeInTheDocument()
    expect(screen.getByText(/Les plus récents sont montrés \(1 sur 31\)/)).toBeInTheDocument()
  })
})
