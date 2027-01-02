import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'

/* NTSRV30 / XS-S5 — Clôture d'un ticket sur UN écran à défiler.

   Critère d'acceptation : un agent novice ne peut pas refermer un ticket en
   oubliant cause/remède (ou sans dire pourquoi il n'y en a pas — XS-S12),
   aucun raccourci ne contourne cette règle (D1, revue écran), et un envoi
   qui échoue au milieu ne fait perdre aucune saisie.
   SOLMVP41 — l'étape « Créer un article KB » est partie avec l'app kb
   (Groupe SOLMVP) ; ses tests dédiés partent avec elle. */

const CAUSES = [
  { id: 1, nom: 'Défaut composant' },
  { id: 2, nom: 'Usure normale' },
]
const REMEDES = [
  { id: 7, nom: 'Remplacement pièce' },
  { id: 8, nom: 'Reparamétrage' },
]

vi.mock('../../api/savApi', () => ({
  default: {
    getCausesDefaillance: vi.fn(() => Promise.resolve({ data: CAUSES })),
    getRemedesDefaillance: vi.fn(() => Promise.resolve({ data: REMEDES })),
    getPiecesCompatibles: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    updateTicket: vi.fn(() => Promise.resolve({ data: { id: 9 } })),
    cloturerTicket: vi.fn(() => Promise.resolve({ data: { id: 9 } })),
    resoudreTicket: vi.fn(() => Promise.resolve({ data: { id: 9 } })),
    getAlarmesDuTicket: vi.fn(() => Promise.resolve({ data: [] })),
    resoudreAlarme: vi.fn(() => Promise.resolve({ data: { id: 4 } })),
    noterTicket: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    addTicketPiece: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
    lienClientTicket: vi.fn(() => Promise.resolve({
      data: { token: 'jeton-9', url: 'https://exemple.test/suivi/jeton-9' },
    })),
  },
}))
vi.mock('../../api/stockApi', () => ({
  default: {
    getProduits: vi.fn(() => Promise.resolve({ data: [{ id: 31, nom: 'Fusible 16A', sku: 'F16' }] })),
  },
}))
vi.mock('../../api/recordsApi', () => ({
  default: { uploadAttachment: vi.fn(() => Promise.resolve({ data: { id: 1 } })) },
}))
vi.mock('../../api/installationsApi', () => ({
  default: {
    getInterventions: vi.fn(() => Promise.resolve({ data: [{ id: 5, compte_rendu: '' }] })),
    updateIntervention: vi.fn(() => Promise.resolve({ data: { id: 5 } })),
  },
}))
vi.mock('../../ui/file-utils', async (io) => ({ ...(await io()), compressImage: vi.fn((f) => Promise.resolve(f)) }))

import savApi from '../../api/savApi'
import recordsApi from '../../api/recordsApi'
import installationsApi from '../../api/installationsApi'
import TicketClotureWizard from './TicketClotureWizard'
import ClotureTicket from './ClotureTicket'

const TICKET = {
  id: 9,
  reference: 'SAV-2026-0009',
  description: 'Onduleur en défaut.',
  equipement_produit: 'Onduleur X',
  equipement_serie: 'SN-1',
}
const CASE_ENQUETE = "Préparer le lien d'enquête à envoyer au client"

afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear() })

const bouton = (name) => screen.getByRole('button', { name })
const cliquer = (name) => fireEvent.click(bouton(name))
const saisir = (libelle, value) => fireEvent.change(screen.getByLabelText(libelle), { target: { value } })

async function rendreEtChargerReferentiels(props = {}) {
  render(<TicketClotureWizard ticket={TICKET} {...props} />)
  await screen.findByRole('button', { name: 'Remplacement pièce' })
}

async function choisirCauseEtRemede(props = {}) {
  await rendreEtChargerReferentiels(props)
  cliquer('Défaut composant')
  cliquer('Remplacement pièce')
}

async function remplirTerrain() {
  await screen.findByRole('option', { name: 'Fusible 16A (F16)' })
  saisir('Produit de la pièce', '31')
  fireEvent.change(screen.getByLabelText('Photos à joindre'),
    { target: { files: [new File(['x'], 'onduleur.png', { type: 'image/png' })] } })
  fireEvent.change(await screen.findByRole('textbox', { name: 'Compte rendu' }),
    { target: { value: 'Fusible remplacé.' } })
}

describe('TicketClotureWizard (NTSRV30, XS-S5)', () => {
  it('charge les référentiels cause/remède à l\'ouverture', async () => {
    await rendreEtChargerReferentiels()
    expect(savApi.getCausesDefaillance).toHaveBeenCalled()
    expect(savApi.getRemedesDefaillance).toHaveBeenCalled()
    expect(bouton('Défaut composant')).toBeInTheDocument()
  })

  it('tout tient sur un seul écran, dans l\'ordre du terrain', async () => {
    await rendreEtChargerReferentiels()
    await screen.findByRole('textbox', { name: 'Compte rendu' })
    const titres = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titres).toEqual([
      'Photos (facultatif)', 'Pièce posée (facultatif)', 'Cause de la panne (obligatoire)',
      'Remède appliqué (obligatoire)', 'Compte rendu (facultatif)',
      'À distance ou sur site (obligatoire)', 'Enquête client (facultatif)',
    ])
    expect(screen.queryByRole('button', { name: 'Suivant' })).not.toBeInTheDocument()
    expect(screen.queryByText(/étape \d sur/)).not.toBeInTheDocument()
  })

  it('nomme chaque manque et amène au premier, sans rien envoyer', async () => {
    await rendreEtChargerReferentiels()
    cliquer('Clôturer le ticket')
    expect(screen.getByText('Choisissez la cause de la panne.')).toBeInTheDocument()
    expect(screen.getByText('Choisissez le remède appliqué.')).toBeInTheDocument()
    expect(screen.getByText('Il manque : la cause, le remède')).toBeInTheDocument()
    expect(bouton('Défaut composant')).toHaveFocus()
    expect(savApi.cloturerTicket).not.toHaveBeenCalled()
  })

  it('clôture en posant cause, remède et canal de résolution', async () => {
    await choisirCauseEtRemede()
    cliquer('À distance')
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(savApi.cloturerTicket).toHaveBeenCalledWith(9))
    await waitFor(() => expect(savApi.updateTicket).toHaveBeenCalledWith(9, {
      cause: 1, remede: 7, canal_resolution: 'a_distance',
    }))
    // Le lieu est dit au serveur AVANT la clôture : il décide du déplacement à facturer.
    expect(savApi.updateTicket.mock.calls[0]).toEqual([9, { canal_resolution: 'a_distance' }])
    expect(savApi.updateTicket.mock.invocationCallOrder[0])
      .toBeLessThan(savApi.cloturerTicket.mock.invocationCallOrder[0])
  })

  it('clôture refusée « à distance » puis corrigée « sur site » : le serveur l\'apprend avant le nouvel essai', async () => {
    savApi.cloturerTicket.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Refus' } } })
    await choisirCauseEtRemede()
    cliquer('À distance')
    cliquer('Clôturer le ticket')
    await screen.findByText(/Refus/)
    cliquer('Sur site')
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(savApi.cloturerTicket).toHaveBeenCalledTimes(2))
    expect(savApi.updateTicket.mock.calls[1]).toEqual([9, { canal_resolution: 'sur_site' }])
    expect(savApi.updateTicket.mock.invocationCallOrder[1])
      .toBeLessThan(savApi.cloturerTicket.mock.invocationCallOrder[1])
  })

  it('déclenche l\'enquête, affiche le lien client et le remet à la fiche', async () => {
    const onTermine = vi.fn()
    await choisirCauseEtRemede({ onTermine })
    cliquer('Clôturer le ticket')
    expect(await screen.findByText('https://exemple.test/suivi/jeton-9')).toBeInTheDocument()
    expect(savApi.lienClientTicket).toHaveBeenCalledWith(9)
    await waitFor(() => expect(onTermine).toHaveBeenCalledWith(
      { lienEnquete: 'https://exemple.test/suivi/jeton-9' }))
  })

  it('n\'appelle pas l\'enquête quand la case est décochée', async () => {
    const onTermine = vi.fn()
    await choisirCauseEtRemede({ onTermine })
    fireEvent.click(screen.getByLabelText(CASE_ENQUETE))
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.lienClientTicket).not.toHaveBeenCalled()
  })

  it.each(['cloture', 'resolu'])('D1 — aucun bouton ne termine (%s) sans cause ni remède', async (statutCible) => {
    await rendreEtChargerReferentiels({ statutCible })
    screen.getAllByRole('button').filter((b) => !b.hasAttribute('aria-pressed'))
      .forEach((b) => fireEvent.click(b))
    expect(screen.queryByRole('button', { name: 'Clôture rapide' })).not.toBeInTheDocument()
    await Promise.resolve()
    expect(savApi.cloturerTicket).not.toHaveBeenCalled()
    expect(savApi.resoudreTicket).not.toHaveBeenCalled()
  })

  it('affiche l\'erreur serveur au lieu d\'un message générique', async () => {
    savApi.cloturerTicket.mockRejectedValueOnce({
      response: { data: { detail: 'Transition interdite depuis Nouveau.' } },
    })
    await choisirCauseEtRemede()
    cliquer('Clôturer le ticket')
    expect(await screen.findByText(/Transition interdite depuis Nouveau\./)).toBeInTheDocument()
  })

  it('ACSV105 — refus « non facturé » renvoyé à la fiche après l\'envoi de la saisie', async () => {
    const message = 'Impossible de clôturer : ticket facturable sans facture.'
    savApi.cloturerTicket.mockRejectedValueOnce({
      response: { status: 409, data: { code: 'ticket_non_facture', detail: message } },
    })
    const onRefusNonFacture = vi.fn()
    const onTermine = vi.fn()
    await choisirCauseEtRemede({ onRefusNonFacture, onTermine })
    cliquer('Clôturer le ticket')
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer la saisie, puis clôturer sans facture' }))
    await waitFor(() => expect(onRefusNonFacture).toHaveBeenCalledWith(message))
    expect(onTermine).not.toHaveBeenCalled()
  })

  it('XS-S12 — « Cause non trouvée » et « Sans remède » : motif exigé, écrit au fil, champs vides', async () => {
    const onTermine = vi.fn()
    await rendreEtChargerReferentiels({ onTermine })
    cliquer('Cause non trouvée')
    cliquer('Sans remède')
    cliquer('Clôturer le ticket')
    expect(screen.getByText(
      'Il manque : le motif de la cause non trouvée, le motif du « sans remède »')).toBeInTheDocument()
    expect(savApi.cloturerTicket).not.toHaveBeenCalled()
    saisir('Pourquoi la cause n\'est pas trouvée', 'Panne intermittente')
    saisir('Pourquoi il n\'y a pas de remède', 'À surveiller')
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.noterTicket).toHaveBeenCalledWith(
      9, 'Cause non trouvée : Panne intermittente\nSans remède : À surveiller')
    expect(savApi.updateTicket).toHaveBeenCalledWith(9, { canal_resolution: 'sur_site' })
  })

  it('D1 — résoudre porte cause et remède, ou leur motif, dans le MÊME envoi que le statut', async () => {
    const onTermine = vi.fn()
    await rendreEtChargerReferentiels({ onTermine, statutCible: 'resolu' })
    cliquer('Usure normale')
    cliquer('Sans remède')
    saisir('Pourquoi il n\'y a pas de remède', 'À surveiller')
    cliquer('Résoudre le ticket')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.resoudreTicket).toHaveBeenCalledWith(
      9, { canal_resolution: 'sur_site', cause: 2, motif_remede: 'À surveiller' })
    expect(savApi.updateTicket).not.toHaveBeenCalled()
    expect(savApi.noterTicket).not.toHaveBeenCalledWith(9, expect.stringContaining('Sans remède'))
  })

  it('un seul appui envoie pièce, photo et compte rendu, après la résolution', async () => {
    const onTermine = vi.fn()
    await choisirCauseEtRemede({ onTermine, statutCible: 'resolu' })
    await remplirTerrain()
    cliquer('Résoudre le ticket')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.addTicketPiece).toHaveBeenCalledWith(
      9, { produit: '31', quantite: '1', decrement: false }, { idempotencyKey: expect.any(String) })
    expect(recordsApi.uploadAttachment).toHaveBeenCalledWith('sav.ticket', 9, expect.any(File))
    expect(installationsApi.updateIntervention).toHaveBeenCalledWith(5, { compte_rendu: 'Fusible remplacé.' })
    const rang = (f) => f.mock.invocationCallOrder[0]
    expect(rang(savApi.resoudreTicket)).toBeLessThan(rang(savApi.addTicketPiece))
  })

  it('à la clôture la pièce part avant le statut, pour que « non facturé » soit jugé avec elle', async () => {
    const message = 'Impossible de clôturer : ticket facturable sans facture.'
    savApi.cloturerTicket.mockRejectedValueOnce({
      response: { status: 409, data: { code: 'ticket_non_facture', detail: message } },
    })
    const onRefusNonFacture = vi.fn()
    const onEnvoiPartiel = vi.fn()
    await choisirCauseEtRemede({ onRefusNonFacture, onEnvoiPartiel })
    await remplirTerrain()
    cliquer('Clôturer le ticket')
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument()
    expect(savApi.addTicketPiece.mock.invocationCallOrder[0])
      .toBeLessThan(savApi.cloturerTicket.mock.invocationCallOrder[0])
    expect(savApi.updateTicket).not.toHaveBeenCalled()
    expect(onEnvoiPartiel).toHaveBeenCalled()
    cliquer('Enregistrer la saisie, puis clôturer sans facture')
    await waitFor(() => expect(onRefusNonFacture).toHaveBeenCalledWith(message))
    expect(savApi.addTicketPiece).toHaveBeenCalledTimes(1)
  })

  it('à la clôture, une pièce refusée arrête tout : le ticket n\'est pas clôturé sans elle', async () => {
    savApi.addTicketPiece.mockRejectedValueOnce({
      response: { status: 409, data: { detail: 'Stock insuffisant : 0 en main.' } },
    })
    await choisirCauseEtRemede()
    await remplirTerrain()
    cliquer('Clôturer le ticket')
    expect(await screen.findByText(/Stock insuffisant : 0 en main\./)).toBeInTheDocument()
    expect(savApi.cloturerTicket).not.toHaveBeenCalled()
  })

  it('interventions illisibles : le compte rendu reste possible, en note', async () => {
    installationsApi.getInterventions.mockRejectedValueOnce(new Error('coupé'))
    const onTermine = vi.fn()
    await choisirCauseEtRemede({ onTermine })
    fireEvent.change(await screen.findByRole('textbox', { name: 'Compte rendu' }), { target: { value: 'Fait.' } })
    expect(screen.getByText(/Interventions illisibles/)).toBeInTheDocument()
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.noterTicket).toHaveBeenCalledWith(9, 'Compte rendu : Fait.')
  })

  it('un envoi en échec ne perd rien, et réessayer ne renvoie que ce qui manque', async () => {
    savApi.addTicketPiece.mockRejectedValueOnce({
      response: { status: 409, data: { detail: 'Stock insuffisant : 0 en main.' } },
    })
    const onTermine = vi.fn()
    await choisirCauseEtRemede({ onTermine, statutCible: 'resolu' })
    await remplirTerrain()
    cliquer('Résoudre le ticket')
    expect(await screen.findByText(/Stock insuffisant : 0 en main\./)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Déjà parti' })).toHaveTextContent('Ticket résolu')
    expect(screen.getByRole('list', { name: 'Pas parti' })).toHaveTextContent('Pièce')
    expect(screen.getByRole('textbox', { name: 'Compte rendu' })).toHaveValue('Fusible remplacé.')
    expect(screen.getByLabelText('Produit de la pièce')).toHaveValue('31')
    expect(onTermine).not.toHaveBeenCalled()
    cliquer('Réessayer l\'envoi')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.resoudreTicket).toHaveBeenCalledTimes(1)
    expect(savApi.updateTicket).not.toHaveBeenCalled()
    expect(recordsApi.uploadAttachment).toHaveBeenCalledTimes(1)
    expect(installationsApi.updateIntervention).toHaveBeenCalledTimes(1)
    const cles = savApi.addTicketPiece.mock.calls.map((c) => c[2].idempotencyKey)
    expect(cles).toHaveLength(2)
    expect(cles[0]).toBe(cles[1])
  })

  it('refus « non facturé » avec une saisie en cours : elle est gardée puis enregistrée', async () => {
    const message = 'Impossible de clôturer : ticket facturable sans facture.'
    savApi.cloturerTicket.mockRejectedValueOnce({
      response: { status: 409, data: { code: 'ticket_non_facture', detail: message } },
    })
    const onRefusNonFacture = vi.fn()
    await choisirCauseEtRemede({ onRefusNonFacture })
    cliquer('Clôturer le ticket')
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument()
    expect(onRefusNonFacture).not.toHaveBeenCalled()
    expect(bouton('Défaut composant')).toHaveAttribute('aria-pressed', 'true')
    cliquer('Enregistrer la saisie, puis clôturer sans facture')
    await waitFor(() => expect(onRefusNonFacture).toHaveBeenCalledWith(message))
    expect(savApi.updateTicket).toHaveBeenCalledWith(9, {
      cause: 1, remede: 7, canal_resolution: 'sur_site',
    })
    expect(savApi.cloturerTicket).toHaveBeenCalledTimes(1)
  })
})

describe('Retouches après essai sur le serveur', () => {
  it('sans intervention, le compte rendu part en note, à part des motifs, et ne repart pas', async () => {
    installationsApi.getInterventions.mockResolvedValueOnce({ data: [] })
    savApi.addTicketPiece.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Stock insuffisant.' } } })
    const onTermine = vi.fn()
    await rendreEtChargerReferentiels({ onTermine, statutCible: 'resolu' })
    cliquer('Cause non trouvée')
    saisir('Pourquoi la cause n\'est pas trouvée', 'panne disparue')
    cliquer('Remplacement pièce')
    await remplirTerrain()
    expect(screen.getByText(/sera écrit en note sur le ticket/)).toBeInTheDocument()
    cliquer('Résoudre le ticket')
    await screen.findByText(/Stock insuffisant\./)
    cliquer('Réessayer l\'envoi')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    expect(savApi.resoudreTicket).toHaveBeenCalledWith(
      9, { canal_resolution: 'sur_site', motif_cause: 'panne disparue', remede: 7 })
    expect(savApi.noterTicket.mock.calls).toEqual([[9, 'Compte rendu : Fusible remplacé.']])
    expect(installationsApi.updateIntervention).not.toHaveBeenCalled()
  })

  it('la case « Décrémenter le stock » n\'est pas étirée par la règle tactile des boutons', async () => {
    await rendreEtChargerReferentiels()
    await screen.findByRole('option', { name: 'Fusible 16A (F16)' })
    saisir('Produit de la pièce', '31')
    for (const name of [/Décrémenter le stock/, /lien d'enquête/]) {
      expect(screen.getByRole('checkbox', { name })).toHaveClass('min-h-0')
    }
  })
})

describe('ClotureTicket (dialogue de la fiche)', () => {
  it('un seul titre, nom accessible du dialogue, avec l\'appareil dessous', async () => {
    render(<ClotureTicket ticket={TICKET} cible="resolu" onFermer={vi.fn()} onTermine={vi.fn()} />)
    await screen.findByRole('button', { name: 'Remplacement pièce' })
    expect(screen.getByRole('dialog', { name: 'Résoudre SAV-2026-0009' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { name: /SAV-2026-0009|Assistant/ })).toHaveLength(1)
    expect(screen.getAllByText('Onduleur X — SN-1')).toHaveLength(1)
  })

  it('fermer après un envoi partiel fait relire le ticket par la fiche', async () => {
    savApi.addTicketPiece.mockRejectedValueOnce({
      response: { status: 409, data: { detail: 'Stock insuffisant : 0 en main.' } },
    })
    const onFermer = vi.fn()
    const onTermine = vi.fn()
    render(<ClotureTicket ticket={TICKET} cible="resolu" onFermer={onFermer} onTermine={onTermine} />)
    await screen.findByRole('button', { name: 'Remplacement pièce' })
    cliquer('Défaut composant')
    cliquer('Remplacement pièce')
    await remplirTerrain()
    cliquer('Résoudre le ticket')
    await screen.findByText(/Stock insuffisant : 0 en main\./)
    cliquer('Fermer')
    expect(onFermer).toHaveBeenCalled()
    expect(onTermine).toHaveBeenCalledTimes(1)
  })

  it('pendant l\'envoi la fenêtre reste ouverte : l\'échec d\'une photo lente se lit', async () => {
    let echouer
    recordsApi.uploadAttachment.mockImplementationOnce(() => new Promise((_, rejeter) => { echouer = rejeter }))
    const onFermer = vi.fn()
    render(<ClotureTicket ticket={TICKET} cible="resolu" onFermer={onFermer} onTermine={vi.fn()} />)
    await screen.findByRole('button', { name: 'Remplacement pièce' })
    cliquer('Défaut composant')
    cliquer('Remplacement pièce')
    await remplirTerrain()
    cliquer('Résoudre le ticket')
    await waitFor(() => expect(echouer).toBeTruthy())
    cliquer('Fermer')
    expect(bouton('Annuler')).toBeDisabled()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onFermer).not.toHaveBeenCalled()
    echouer(new Error('coupé'))
    expect(await screen.findByRole('list', { name: 'Pas parti' })).toHaveTextContent('onduleur.png')
    cliquer('Fermer')
    expect(onFermer).toHaveBeenCalledTimes(1)
  })

  it('fermer sans rien avoir envoyé ne relit rien', async () => {
    const onFermer = vi.fn()
    const onTermine = vi.fn()
    render(<ClotureTicket ticket={TICKET} cible="cloture" onFermer={onFermer} onTermine={onTermine} />)
    await screen.findByRole('button', { name: 'Remplacement pièce' })
    cliquer('Fermer')
    expect(onFermer).toHaveBeenCalled()
    expect(onTermine).not.toHaveBeenCalled()
  })
})

describe('D11 / XS-S7 — brouillon gardé sur le téléphone', () => {
  const magasin = (id = 3, societe = 1) => {
    const etat = { auth: { user: { id, company_id: societe }, role: 'admin', permissions: [] } }
    return { getState: () => etat, subscribe: () => () => {}, dispatch: () => {} }
  }
  const CLE = 'taqinor:draft:sav-cloture:1:3:9'
  const gardes = () => JSON.parse(localStorage.getItem(CLE))
  const monter = (store = magasin(), props = {}) => render(
    <Provider store={store}><TicketClotureWizard ticket={TICKET} {...props} /></Provider>)
  const pret = () => screen.findByRole('textbox', { name: 'Compte rendu' })
  const horsReseau = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

  async function taper(texte = 'Connecteur remplacé.') {
    fireEvent.change(await pret(), { target: { value: texte } })
    await screen.findByRole('button', { name: 'Remplacement pièce' })
    cliquer('Défaut composant')
    cliquer('Sans remède')
    saisir('Pourquoi il n\'y a pas de remède', 'À surveiller')
    await waitFor(() => expect(gardes()?.data.motifRemede).toBe('À surveiller'), { timeout: 2500 })
  }
  const poser = (data, savedAt = new Date().toISOString(), cle = CLE) =>
    localStorage.setItem(cle, JSON.stringify({ savedAt, data }))

  it('le texte survit à un rechargement, « Reprendre » le rend', async () => {
    monter()
    await taper()
    cleanup()
    monter()
    expect(screen.getByText('Brouillon retrouvé')).toBeInTheDocument()
    cliquer('Reprendre')
    expect(await pret()).toHaveValue('Connecteur remplacé.')
    expect(await screen.findByRole('button', { name: 'Défaut composant' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Pourquoi il n\'y a pas de remède')).toHaveValue('À surveiller')
    // Rien d'autre que la saisie : ni jeton, ni montant, ni pièce, ni photo.
    expect(Object.keys(gardes().data).sort()).toEqual(
      ['cause', 'compteRendu', 'motifRemede', 'sansRemede'])
  })

  it('« Effacer » supprime le brouillon et rend un écran vide', async () => {
    poser({ compteRendu: 'ancien' })
    monter()
    cliquer('Effacer')
    expect(await pret()).toHaveValue('')
    expect(localStorage.getItem(CLE)).toBeNull()
  })

  it.each([
    ['un autre compte', magasin(4, 1)],
    ['une autre société', magasin(3, 2)],
  ])('le brouillon n\'apparaît jamais pour %s', async (_, store) => {
    poser({ compteRendu: 'secret' })
    monter(store)
    expect(await pret()).toHaveValue('')
    expect(screen.queryByText('Brouillon retrouvé')).not.toBeInTheDocument()
  })

  it('au-delà de 7 jours il est effacé, y compris celui d\'un autre ticket', async () => {
    const vieux = new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString()
    poser({ compteRendu: 'vieux' }, vieux)
    poser({ compteRendu: 'vieux' }, vieux, 'taqinor:draft:sav-cloture:1:3:12')
    monter()
    expect(screen.queryByText('Brouillon retrouvé')).not.toBeInTheDocument()
    expect(localStorage.getItem(CLE)).toBeNull()
    expect(localStorage.getItem('taqinor:draft:sav-cloture:1:3:12')).toBeNull()
  })

  it('un envoi réussi efface le brouillon', async () => {
    const onTermine = vi.fn()
    monter(magasin(), { onTermine })
    await taper()
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    await new Promise((r) => { setTimeout(r, 1000) })
    expect(localStorage.getItem(CLE)).toBeNull()
  })

  it('un envoi en échec garde le brouillon et dit « échec, réessayer »', async () => {
    savApi.resoudreTicket.mockRejectedValueOnce(new Error('coupé'))
    monter(magasin(), { statutCible: 'resolu' })
    await taper()
    cliquer('Résoudre le ticket')
    expect(await screen.findByText(/Échec, réessayer\. Rien n'est parti/)).toBeInTheDocument()
    expect(gardes().data.compteRendu).toBe('Connecteur remplacé.')
  })

  it('réseau coupé : en attente, gardé ; au retour UN seul envoi', async () => {
    const coupe = horsReseau()
    const onTermine = vi.fn()
    monter(magasin(), { statutCible: 'resolu', onTermine })
    await taper()
    expect(screen.getByText('Pas de réseau : le texte est gardé sur ce téléphone.')).toBeInTheDocument()
    cliquer('Résoudre le ticket')
    expect(screen.getByText(/^En attente/)).toBeInTheDocument()
    expect(bouton('Résoudre le ticket')).toBeDisabled()
    expect(savApi.resoudreTicket).not.toHaveBeenCalled()
    expect(gardes().data.compteRendu).toBe('Connecteur remplacé.')
    coupe.mockRestore()
    fireEvent(window, new Event('online'))
    fireEvent(window, new Event('online'))
    await waitFor(() => expect(onTermine).toHaveBeenCalled())
    fireEvent(window, new Event('online'))
    expect(savApi.resoudreTicket).toHaveBeenCalledTimes(1)
  })

  it('dit que les photos non envoyées ne survivent pas au rechargement, et leur état', async () => {
    recordsApi.uploadAttachment.mockRejectedValueOnce(new Error('coupé'))
    monter(magasin(), { statutCible: 'resolu' })
    await taper()
    await remplirTerrain()
    expect(screen.getByText(/ne sont pas gardées si la page est rechargée/)).toBeInTheDocument()
    cliquer('Résoudre le ticket')
    expect(await screen.findByText('Échec, réessayer')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Déjà parti' })).toHaveTextContent('Ticket résolu : envoyé')
    // Déjà parti : plus rien à garder pour lui (pas de note écrite deux fois).
    await waitFor(() => expect(localStorage.getItem(CLE)).toBeNull())
  })
})

describe('D9 / XS-F8 — alarme liée à la clôture', () => {
  const CASE = /Marquer aussi l'alarme E07 comme résolue/
  const ALARME = { data: [{ id: 4, code: 'E07' }] }

  it('la case n’est pas cochée et rien n’est résolu tout seul', async () => {
    savApi.getAlarmesDuTicket.mockResolvedValueOnce(ALARME)
    render(<TicketClotureWizard ticket={TICKET} />)
    expect(await screen.findByRole('checkbox', { name: CASE })).not.toBeChecked()
    expect(screen.getByText('Cochez seulement si l’alarme a disparu.')).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Défaut composant' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remplacement pièce' }))
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(savApi.cloturerTicket).toHaveBeenCalled())
    expect(savApi.resoudreAlarme).not.toHaveBeenCalled()
  })

  it('cochée, l’alarme est résolue après la clôture', async () => {
    savApi.getAlarmesDuTicket.mockResolvedValueOnce(ALARME)
    render(<TicketClotureWizard ticket={TICKET} />)
    fireEvent.click(await screen.findByRole('checkbox', { name: CASE }))
    fireEvent.click(await screen.findByRole('button', { name: 'Défaut composant' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remplacement pièce' }))
    cliquer('Clôturer le ticket')
    await waitFor(() => expect(savApi.resoudreAlarme).toHaveBeenCalledWith(4))
  })
})
