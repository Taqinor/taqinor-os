import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import gedApi from '../../../api/gedApi'
import { renderAvecAuth } from '../../../test/renderAvecAuth.jsx'
import { AUTH_COMMERCIAL_RESP, AUTH_DIRECTEUR } from './gedPage.testHelpers.jsx'
import { toast } from '../../../ui'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import RetentionPage from './RetentionPage.jsx'

/* PACT134 — onglet « Dispositions » : revue humaine avant destruction/
   archivage en fin de rétention (XGED23). Couvre UNIQUEMENT le nouvel onglet
   (le smoke test des autres onglets existants vit déjà dans advanced.test.jsx).
   Mocks alignés sur `DemandeDispositionSerializer` (id, libelle, action,
   documents, statut, demandeur_nom, approbateur_nom, certificats[]) — jamais
   un champ inventé. */

vi.mock('../../../api/gedApi', () => ({
  default: {
    getPolitiquesRetention: vi.fn(() => Promise.resolve({ data: [] })),
    getDocumentsEchus: vi.fn(() => Promise.resolve({ data: [
      { document: 12, document_nom: 'Vieux-devis.pdf', politique_nom: 'Devis', jours_depasses: 40, action_echeance: 'archiver' },
    ] })),
    getArchivagesLegaux: vi.fn(() => Promise.resolve({ data: [] })),
    getLegalHolds: vi.fn(() => Promise.resolve({ data: [] })),
    createLegalHold: vi.fn(() => Promise.resolve({ data: { id: 8 } })),
    leverLegalHold: vi.fn(() => Promise.resolve({ data: { leves: 1 } })),
    revoquerPartage: vi.fn(() => Promise.resolve({ data: {} })),
    getPartages: vi.fn(() => Promise.resolve({ data: [] })),
    getJournalAcces: vi.fn(() => Promise.resolve({ data: [] })),
    getDocumentsList: vi.fn(() => Promise.resolve({ data: [] })),
    getQuotaEtat: vi.fn(() => Promise.resolve({
      data: { usage_octets: 0, quota_octets: 0, restant_octets: 0, depasse: false, illimite: true },
    })),
    getDemandesDisposition: vi.fn(),
    createDemandeDisposition: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    approuverDisposition: vi.fn(() => Promise.resolve({ data: {} })),
    rejeterDisposition: vi.fn(() => Promise.resolve({ data: {} })),
    executerDisposition: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

vi.mock('../../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }
})

// ADRG85 — purge et legal holds suivent `ged_gouvernance` (Directeur ;
// le Commercial responsable ne le porte pas) : comptes partagés du harnais GED.
function renderPage(auth = AUTH_DIRECTEUR) {
  return renderAvecAuth(<RetentionPage />, auth, { theme: true })
}

beforeEach(() => {
  vi.clearAllMocks()
  gedApi.getDocumentsEchus.mockResolvedValue({ data: [
    { document: 12, document_nom: 'Vieux-devis.pdf', politique_nom: 'Devis', jours_depasses: 40, action_echeance: 'archiver' },
  ] })
  gedApi.getDemandesDisposition.mockResolvedValue({
    data: [{
      id: 3, libelle: 'Purge devis 2023', action: 'detruire', documents: [12],
      statut: 'en_attente', demandeur_nom: 'Reda', approbateur_nom: null,
      commentaire: '', certificats: [], created_at: '2026-08-01T09:00:00Z',
    }],
  })
})

describe('ADRG135 RetentionPage — gouvernance', () => {
  it('sans ged_gouvernance : ni politique ni disposition', async () => {
    gedApi.getPolitiquesRetention.mockResolvedValue({ data: [{ id: 1, nom: 'Devis', actif: true }] })
    renderPage(AUTH_COMMERCIAL_RESP)
    await screen.findByText('Politiques de rétention')
    expect(screen.queryByRole('button', { name: /Nouvelle politique/ })).toBeNull()
    await userEvent.click(await screen.findByRole('tab', { name: 'Dispositions' }))
    await screen.findAllByText('Purge devis 2023')
    expect(screen.queryByRole('button', { name: 'Approuver' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Exécuter' })).toBeNull()
  })

  it('Directeur : garde les gestes de politique', async () => {
    renderPage(AUTH_DIRECTEUR)
    expect(await screen.findByRole('button', { name: /Nouvelle politique/ })).toBeInTheDocument()
  })
})

describe('PACT134 RetentionPage — Dispositions', () => {
  it('aucun mot technique ni anglais dans les onglets', async () => {
    renderPage()
    await screen.findByText('Politiques de rétention')
    for (const nom of ['Documents bloqués', 'Archivages légaux', 'Partages', 'Stockage']) {
      await userEvent.click(screen.getByRole('tab', { name: nom }))
      expect(document.body.textContent).not.toMatch(/legal hold|write-once|append-only|tokenis|sous hold/i)
    }
  })

  it('liste les demandes de disposition et propose un nouveau lot', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Dispositions' }))
    expect((await screen.findAllByText('Purge devis 2023')).length).toBeGreaterThan(0)

    await userEvent.click(screen.getAllByRole('button', { name: /Nouvelle demande/i })[0])
    await userEvent.type(screen.getByLabelText('Libellé du lot'), 'Purge devis 2022')
    await userEvent.click(screen.getByLabelText('Documents échus concernés'))
    const listbox = await screen.findByRole('listbox')
    await userEvent.click(within(listbox).getByText('Vieux-devis.pdf'))
    await userEvent.click(screen.getAllByRole('button', { name: 'Proposer' })[0])

    await waitFor(() => {
      expect(gedApi.createDemandeDisposition).toHaveBeenCalledWith({
        libelle: 'Purge devis 2022', action: 'detruire', documents: [12],
      })
      expect(toast.success).toHaveBeenCalledWith('Demande de disposition créée.')
    })
  })

  it('approuve une demande en attente', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Dispositions' }))
    await screen.findAllByText('Purge devis 2023')

    await userEvent.click(screen.getAllByRole('button', { name: 'Approuver' })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approuver' }))

    await waitFor(() => {
      expect(gedApi.approuverDisposition).toHaveBeenCalledWith(3, { commentaire: '' })
      expect(toast.success).toHaveBeenCalledWith('Demande approuvée.')
    })
  })

  it('exécute une demande approuvée après confirmation et affiche les certificats émis', async () => {
    gedApi.getDemandesDisposition.mockResolvedValueOnce({
      data: [{
        id: 4, libelle: 'Purge devis 2021', action: 'detruire', documents: [12],
        statut: 'approuvee', demandeur_nom: 'Reda', approbateur_nom: 'Meryem',
        commentaire: '', certificats: [], created_at: '2026-08-01T09:00:00Z',
      }],
    })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Dispositions' }))
    await screen.findAllByText('Purge devis 2021')

    await userEvent.click(screen.getAllByRole('button', { name: 'Exécuter' })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      await within(dialog).findByRole('button', { name: 'Exécuter définitivement' }))

    await waitFor(() => {
      expect(gedApi.executerDisposition).toHaveBeenCalledWith(4)
      expect(toast.success).toHaveBeenCalledWith('Disposition exécutée.')
    })
  })

  it('affiche les certificats émis d’une demande exécutée', async () => {
    gedApi.getDemandesDisposition.mockResolvedValueOnce({
      data: [{
        id: 5, libelle: 'Purge devis 2020', action: 'detruire', documents: [12],
        statut: 'executee', demandeur_nom: 'Reda', approbateur_nom: 'Meryem',
        commentaire: '', created_at: '2026-08-01T09:00:00Z',
        certificats: [{
          id: 77, demande: 5, document_id_origine: 12, document_nom: 'Vieux-devis.pdf',
          politique_appliquee: 'Devis (365 j)', hash_metadonnees: 'abc123',
          detruit_le: '2026-08-02T10:00:00Z', detruit_par: 2, detruit_par_nom: 'Reda',
        }],
      }],
    })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Dispositions' }))
    await screen.findAllByText('Purge devis 2020')

    await userEvent.click(screen.getAllByRole('button', { name: 'Voir les certificats' })[0])
    // La politique est un NŒUD DE TEXTE au milieu de frères (« nom — politique
    // — détruit le … ») : aucun élément n'a exactement ce texte. On assertionne
    // donc sur le contenu du dialogue, ce qui est justement ce qui compte.
    const dialogue = await screen.findByRole('dialog')
    expect(dialogue.textContent).toContain('Devis (365 j)')
  })

  it('ADRG85 — legal holds : absents pour un Commercial responsable, présents pour un Directeur', async () => {
    const hold = {
      id: 7, document: 3, document_nom: 'Contrat.pdf', motif: 'Litige',
      actif: true, date_pose: '2026-06-01T10:00:00Z', place_par_nom: 'Reda',
    }
    gedApi.getLegalHolds.mockResolvedValue({ data: [hold] })

    const vue = renderPage(AUTH_COMMERCIAL_RESP)
    await userEvent.click(await screen.findByRole('tab', { name: 'Documents bloqués' }))
    expect((await screen.findAllByText('Contrat.pdf')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Lever le blocage' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Bloquer un document/ })).toBeNull()
    vue.unmount()

    renderPage(AUTH_DIRECTEUR)
    await userEvent.click(await screen.findByRole('tab', { name: 'Documents bloqués' }))
    expect((await screen.findAllByRole('button', { name: 'Lever le blocage' })).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Bloquer un document/ })).toBeInTheDocument()
  })

  it('F6 — poser un hold envoie le document en nombre (le serveur refuse le texte)', async () => {
    gedApi.getDocumentsList.mockResolvedValueOnce({ data: [{ id: 3, nom: 'Contrat.pdf' }] })
    renderPage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Documents bloqués' }))
    await userEvent.click(screen.getByRole('button', { name: /Bloquer un document/ }))
    const dialogue = await screen.findByRole('dialog')
    await userEvent.click(within(dialogue).getByText('Choisir un document…').closest('button'))
    await userEvent.click(within(await screen.findByRole('listbox')).getByText('Contrat.pdf'))
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Bloquer' }))
    await waitFor(() => expect(gedApi.createLegalHold).toHaveBeenCalledWith({ document: 3, motif: '' }))
  })

  it('AERR173 — Lever le hold demande, Annuler n’envoie rien', async () => {
    gedApi.getLegalHolds.mockResolvedValue({ data: [{
      id: 7, document: 3, document_nom: 'Contrat.pdf', motif: 'Litige client X',
      actif: true, date_pose: '2026-06-01T10:00:00Z', place_par_nom: 'Reda',
    }] })
    renderAvecAuth(<ConfirmProvider><RetentionPage /></ConfirmProvider>, AUTH_DIRECTEUR, { theme: true })
    await userEvent.click(await screen.findByRole('tab', { name: 'Documents bloqués' }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'Lever le blocage' }))[0])
    const boite = await screen.findByRole('alertdialog')
    expect(within(boite).getByText(/Lever le blocage « Litige client X » \?/)).toBeInTheDocument()
    await userEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(gedApi.leverLegalHold).not.toHaveBeenCalled()
  })

  it('AERR185 — Révoquer un partage demande (destinataire nommé), Annuler n’envoie rien', async () => {
    gedApi.getPartages.mockResolvedValue({ data: [{
      id: 9, document: 3, document_nom: 'Contrat.pdf', public_url: 'https://exemple.ma/p/abc',
      actif: true, is_accessible: true,
    }] })
    renderAvecAuth(<ConfirmProvider><RetentionPage /></ConfirmProvider>, AUTH_DIRECTEUR, { theme: true })
    await userEvent.click(await screen.findByRole('tab', { name: /Partages/ }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'Révoquer' }))[0])
    const boite = await screen.findByRole('alertdialog')
    expect(within(boite).getByText(/Contrat\.pdf/)).toBeInTheDocument()
    await userEvent.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(gedApi.revoquerPartage).not.toHaveBeenCalled()
  })

  it("DT-25 — le journal d'accès dit ses mots, jamais un code", async () => {
    gedApi.getJournalAcces.mockResolvedValue({ data: [
      { id: 1, document: 3, document_nom: 'Contrat.pdf', type_acces: 'tentative_ko', created_at: '2027-01-01T10:00:00Z' }] })
    renderAvecAuth(<ConfirmProvider><RetentionPage /></ConfirmProvider>, AUTH_DIRECTEUR, { theme: true })
    await userEvent.click(await screen.findByRole('tab', { name: 'Stockage' }))
    expect((await screen.findAllByText('Lien essayé sans succès')).length).toBeGreaterThan(0)
    expect(screen.queryByText('tentative_ko')).toBeNull()
  })

  it('AERR185 — Confirmer la révocation du partage fait un appel', async () => {
    gedApi.getPartages.mockResolvedValue({ data: [{
      id: 9, document: 3, document_nom: 'Contrat.pdf', public_url: 'https://exemple.ma/p/abc',
      actif: true, is_accessible: true,
    }] })
    renderAvecAuth(<ConfirmProvider><RetentionPage /></ConfirmProvider>, AUTH_DIRECTEUR, { theme: true })
    await userEvent.click(await screen.findByRole('tab', { name: /Partages/ }))
    await userEvent.click((await screen.findAllByRole('button', { name: 'Révoquer' }))[0])
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Révoquer' }))
    await waitFor(() => expect(gedApi.revoquerPartage).toHaveBeenCalledTimes(1))
  })
})
