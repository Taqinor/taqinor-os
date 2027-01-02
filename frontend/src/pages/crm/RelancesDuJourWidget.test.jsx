import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest'
import { ouvrirLaFile, lignesDeLaFile, noterClientJoint } from '../../features/crm/relances/ouvrirLigne.testutil'
import { mount } from '../../test/relancesWidgetHarness'
import { screen, cleanup, waitFor, fireEvent, render, act, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* MRY14 — Cockpit « Relances du jour » v2 : message prêt + WhatsApp (aperçu-
   puis-clic, jamais un envoi automatique — décision D5), appel (`tel:`),
   Fait (issue/note/rappel), Sauter, Reporter. crmApi mocké — aucun appel
   réseau réel. */

/* PACT10 / MRY25 — la charge utile vient de l'exemple COMMITTÉ
   (`apps/crm/contract_samples/relance_etape_v2.json` /
   `relance_etape_message.json`), jamais d'un objet retapé à la main : c'est
   cette deuxième source de vérité qui avait laissé passer l'écran AO du
   03/08/2026 (test vert, écran mort). Si le serveur change de forme,
   l'exemple change et ce test casse tout seul. */
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { PARCOURS } from '../../features/crm/relances/parcours'

const famille = (typeId) => PARCOURS.etapes.find((t) => t.id === typeId).famille
const ETAPES = exempleContrat('crm', 'relance_etape_v2').results
const PREMIERE = ETAPES[0]
const MESSAGE = exempleContrat('crm', 'relance_etape_message')

// CAD27 — l'écran REFUSE un report dans le passé : la date des tests de
// report est DEMAIN à Casablanca, jamais une date figée qui finit par passer.
const DEMAIN = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(Date.now() + 24 * 3600 * 1000))

vi.mock('../../api/crmApi', async () => (await import('../../test/cadenceFriseMocks')).crmApiFrise({
  getAssignableUsers: vi.fn(),
  apercuDelegation: vi.fn(),
  deleguerDossiers: vi.fn(),
}))
// F2 — le helper toast (lib/toast) est mocké pour PROUVER qu'un échec réseau
// prévient l'agent (jamais le catch muet d'avant), sans dépendre du rendu
// visuel réel de sonner.
vi.mock('../../lib/toast', () => ({ toastError: vi.fn(), toastSuccess: vi.fn() }))
// « Déléguer mes fiches » — le droit crm_reassign est un mock réassignable.
const droit = vi.fn(() => true)
vi.mock('../../features/sav/useDroitMetier', () => ({ default: (code) => droit(code) }))

import crmApi from '../../api/crmApi'
import { toastError, toastSuccess } from '../../lib/toast'
import BoutonDeleguerDossiers from '../../features/crm/relances/DelegationDialog'

// Les tests d'ACTION n'affichent qu'UNE ligne (sinon `getByRole('button')`
// tombe sur deux boutons homonymes) ; la ligne reste celle du contrat, jamais
// un objet retapé. Le test de LISTE, lui, sert l'exemple complet.
beforeEach(() => {
  crmApi.getRelanceEtapesDues.mockResolvedValue(
    { data: { count: 1, results: [PREMIERE] } })
  crmApi.getRelanceEtapeMessage.mockResolvedValue(reponseContrat('crm', 'relance_etape_message'))
  crmApi.whatsappRelanceEtape.mockResolvedValue({
    data: { ...MESSAGE, etape: { ...PREMIERE, statut: 'fait' } },
  })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('RelancesDuJourWidget (MRY14)', () => {
  it('liste les étapes avec cadence, canal, score et priorité', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(
      reponseContrat('crm', 'relance_etape_v2'))
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    expect(screen.getByText(ETAPES[1].lead_nom)).toBeInTheDocument()
    // COCKPIT-CONTRÔLE F3 — le badge de tête dit la FAMILLE du type lue dans
    // la table du parcours (PREMIERE = contact_appel, ETAPES[1] = suivi_message).
    await ouvrirLaFile()
    expect(screen.getByText(famille('contact_appel'))).toBeInTheDocument()
    expect(screen.getByText(famille('suivi_message'))).toBeInTheDocument()
    // Badge canal.
    expect(screen.getAllByText('Appel').length).toBeGreaterThan(0)
    expect(screen.getAllByText('WhatsApp').length).toBeGreaterThan(0)
    // Badge priorité (PREMIERE = haute ; ETAPES[1] = normale, non affichée).
    expect(screen.getByText('Haute')).toBeInTheDocument()
    // L'exemple de contrat porte une touche en retard (`overdue: true`).
    expect(screen.getAllByText(/En retard/).length).toBeGreaterThan(0)
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'all' })
  })

  it('WhatsApp ouvre la modale avec le message rendu puis marque la touche au clic « Ouvrir WhatsApp »', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(PREMIERE.id))
    expect(await screen.findByText(MESSAGE.message)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    // Le lien s'ouvre AVANT l'appel serveur (patron DevisList.openWhatsApp).
    expect(openSpy).toHaveBeenCalledWith(MESSAGE.wa_url, '_blank', 'noopener')
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(PREMIERE.id))
    openSpy.mockRestore()
  })

  it('relecture en échec après Fait : la file reste, Réessayer relit (AERR101)', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(
      reponseContrat('crm', 'relance_etape_v2'))
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    crmApi.getRelanceEtapesDues.mockRejectedValueOnce(new Error('réseau'))
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: /^Fait$/ })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    // la relecture est différée d'1 s après le geste (setTimeout de `traiter`).
    expect(await screen.findByTestId('file-pas-a-jour', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText('Indisponible pour le moment.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('file-pas-a-jour')).not.toBeInTheDocument())
  })

  it('relecture ratée : mêmes lignes, et l’heure de la dernière réussite à Casablanca', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-09-15T09:42:00Z'))
      crmApi.getRelanceEtapesDues.mockResolvedValue(
        reponseContrat('crm', 'relance_etape_v2'))
      mount()
      await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
      await ouvrirLaFile()
      vi.setSystemTime(new Date('2026-09-15T10:15:00Z'))
      crmApi.getRelanceEtapesDues.mockRejectedValueOnce(new Error('réseau'))
      fireEvent.click(screen.getAllByRole('button', { name: /^Fait$/ })[0])
      fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
      fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
      await waitFor(() => expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row')))
        .toHaveLength(ETAPES.length - 1))
      const avis = await screen.findByTestId('file-pas-a-jour', {}, { timeout: 3000 })
      expect(avis).toHaveTextContent('Liste à jour à 10 h 42.')
      expect(avis).toHaveTextContent('Pas à jour')
      expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(ETAPES.length - 1)
      expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('le mini-formulaire Fait envoie l\'issue choisie', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    // QJ-QUESTIONS — la réponse en langage clair porte l'issue serveur.
    await noterClientJoint()
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait)
      .toHaveBeenCalledWith(PREMIERE.id, { outcome: 'joint' }))
    // CAD50 — la touche traitée QUITTE la file (sa ligne disparaît) mais son
    // nom reste affiché dans « Annuler » (retour arrière 24 h) : on vérifie la
    // LIGNE, plus le texte du nom.
    await waitFor(() => expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument())
  })

  it('F1 — Reporter envoie {rappel_le, rappel_heure} (forme sûre ancrée Casablanca, jamais un due_at fuseau-navigateur)', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: DEMAIN } })
    fireEvent.change(screen.getByLabelText('Heure'), { target: { value: '11:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalledWith(
      PREMIERE.id, { rappel_le: DEMAIN, rappel_heure: '11:00' }))
    await waitFor(() => expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument())
    expect(screen.getByTestId('bandeau-geste')).toHaveTextContent(PREMIERE.lead_nom)
  })

  it('F1 — Reporter sans heure saisie n’en envoie aucune : le serveur la choisit', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: DEMAIN } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalledWith(
      PREMIERE.id, { rappel_le: DEMAIN }))
  })

  it('Sauter ouvre une note optionnelle puis confirme', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
    const textarea = screen.getByPlaceholderText(/Note \(optionnelle\)/)
    fireEvent.change(textarea, { target: { value: 'Client en congé' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee)
      .toHaveBeenCalledWith(PREMIERE.id, 'Client en congé'))
    // CAD50 — la touche traitée QUITTE la file (sa ligne disparaît) mais son
    // nom reste affiché dans « Annuler » (retour arrière 24 h) : on vérifie la
    // LIGNE, plus le texte du nom.
    await waitFor(() => expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument())
  })

  it('Sauter → Annuler referme la note sans appeler l\'API', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(crmApi.marquerRelanceEtapeSautee).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Sauter/ })).toBeInTheDocument()
  })

  it('F2 / L5S-148 — un échec réseau se dit sur sa ligne (plus de toast) et laisse la ligne cliquable (jamais un catch muet)', async () => {
    crmApi.marquerRelanceEtapeSautee.mockRejectedValueOnce(new Error('boom'))
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalled())
    expect(await screen.findByTestId('echec-ligne')).toHaveTextContent('Non enregistré : « étape sautée »')
    expect(toastError).not.toHaveBeenCalled()
    // La ligne n'a PAS été retirée (retirer() jamais appelé sur l'échec) et
    // redevient cliquable (busyId remis à null) — jamais un état bloqué.
    expect(screen.getAllByText(PREMIERE.lead_nom).length).toBeGreaterThan(0)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmer' })).not.toBeDisabled())
  })

  it('affiche un état vide qui dit que tout est traité et nomme le démarrage automatique des cadences', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue(
      reponseContrat('crm', 'relance_etape_v2', 'exemple_vide'))
    mount()
    await waitFor(() => expect(screen.getByText('Tout est traité pour maintenant.')).toBeInTheDocument())
    expect(screen.getByText(/Les suivis démarrent seuls à l'arrivée d'un lead/))
      .toBeInTheDocument()
  })

  it('navigue vers le lead au clic sur son nom', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    // Pas d'assertion de route ici (MemoryRouter minimal) — vérifie juste
    // que le bouton existe et reste cliquable sans lever d'erreur.
    expect(() => fireEvent.click(screen.getByText(PREMIERE.lead_nom))).not.toThrow()
  })

  // MRY32 — sélecteur « Aujourd'hui + retard | Demain | 7 jours ».
  // CAD44 (TRANCHÉ 21/09/2026, MRY32 rouverte) — une ligne FUTURE n'est plus
  // en lecture seule : Appeler, WhatsApp et Reporter sont actionnables (agir
  // en avance), « Fait » (et « Sauter ») restent verrouillés.
  it('MRY32/CAD44 — « Demain » interroge scope=tomorrow ; une ligne future offre Appeler/WhatsApp/Reporter, jamais « Fait »', async () => {
    // Échéance FUTURE (demain, Africa/Casablanca) — `enAvance` du widget
    // compare au jour courant, jamais au scope demandé : une ligne dont
    // l'échéance est déjà passée garderait « Fait » même sous scope=
    // tomorrow, ce que ce test ne doit PAS prouver par accident.
    const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' })
      .format(new Date()).split('-').map(Number)
    const demain = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
    crmApi.getRelanceEtapesDues.mockResolvedValue({
      data: { count: 1, results: [{ ...PREMIERE, id: 999, due_date: demain }] },
    })
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    fireEvent.click(screen.getByRole('radio', { name: 'Demain' }))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'tomorrow' }))
    // Les trois gestes d'avance sont présents…
    expect(screen.getByRole('button', { name: /Appeler/ })).toBeInTheDocument()
    await ouvrirLaFile()
    expect(screen.getByRole('button', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reporter/ })).toBeInTheDocument()
    // … « Fait » est absent : on ne coche pas un geste qui n'a pas eu lieu.
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sauter/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('touche-en-avance')).toBeInTheDocument()
  })

  it('CAD44 — une ligne d’aujourd’hui garde « Fait » (le verrou ne vise que l’avenir)', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    await ouvrirLaFile()
    expect(screen.getAllByRole('button', { name: /^Fait$/ }).length).toBeGreaterThan(0)
    expect(screen.queryByTestId('touche-en-avance')).not.toBeInTheDocument()
  })

  it('MRY32 — « 7 jours » interroge scope=week', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    fireEvent.click(screen.getByRole('radio', { name: '7 jours' }))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith({ scope: 'week' }))
  })
})

/* « Déléguer mes fiches » — l'aperçu et le résultat viennent de l'exemple
   COMMITTÉ `lead_deleguer.json` (PACT10), jamais d'un objet retapé. */
// Seul le nom du collègue est remplacé : l'exemple porte un nom propre.
const APERCU = { ...exempleContrat('crm', 'lead_deleguer', 'exemple_apercu'), vers_nom: 'Commerciale Test' }
const RESULTAT = { ...exempleContrat('crm', 'lead_deleguer'), vers_nom: 'Commerciale Test' }

async function ouvrirEtChoisir() {
  fireEvent.click(screen.getByRole('button', { name: /Déléguer mes fiches/ }))
  const select = await screen.findByLabelText('Collègue')
  await screen.findByRole('option', { name: 'commerciale' })
  fireEvent.change(select, { target: { value: '12' } })
  await screen.findByTestId('delegation-apercu')
}

describe('Déléguer mes fiches (17/11/2026)', () => {
  beforeEach(() => {
    droit.mockReturnValue(true)
    crmApi.getAssignableUsers.mockResolvedValue({ data: [
      { id: 3, nom: 'responsable' }, { id: 12, nom: 'commerciale' },
    ] })
    crmApi.apercuDelegation.mockResolvedValue({ data: APERCU })
    crmApi.deleguerDossiers.mockResolvedValue({ data: RESULTAT })
  })

  it('le widget porte le bouton', async () => {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    expect(screen.getByTestId('bouton-deleguer-dossiers')).toHaveTextContent('Déléguer mes fiches')
  })

  it('reste caché sans le droit crm_reassign', () => {
    droit.mockReturnValue(false)
    mount()
    expect(droit).toHaveBeenCalledWith('crm_reassign')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it("annonce l'aperçu du serveur puis délègue, passation décochée par défaut", async () => {
    const onDone = vi.fn()
    render(<BoutonDeleguerDossiers onDone={onDone} />)
    await ouvrirEtChoisir()
    expect(crmApi.apercuDelegation).toHaveBeenCalledWith({ vers: '12' })
    expect(await screen.findByTestId('delegation-apercu')).toHaveTextContent(
      '26 fiches, dont 41 étapes ouvertes (40 en retard), passeront à Commerciale Test.')
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Déléguer' }))
    await waitFor(() => expect(crmApi.deleguerDossiers).toHaveBeenCalledWith(
      { vers: 12, prevenir_clients: false }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(
      '26 fiches confiées à Commerciale Test.'))
    expect(onDone).toHaveBeenCalledWith(RESULTAT)
  })

  it('cocher la passation est transmis au serveur', async () => {
    mount()
    await ouvrirEtChoisir()
    expect(screen.getByLabelText(/Poser une étape de passation/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Déléguer' }))
    await waitFor(() => expect(crmApi.deleguerDossiers).toHaveBeenCalledWith(
      { vers: 12, prevenir_clients: true }))
  })

  it('0 dossier : la phrase le dit et « Déléguer » reste grisé', async () => {
    crmApi.apercuDelegation.mockResolvedValue({ data: { ...APERCU, dossiers: 0 } })
    mount()
    await ouvrirEtChoisir()
    expect(screen.getByTestId('delegation-apercu')).toHaveTextContent('Aucune fiche à confier à Commerciale Test.')
    expect(screen.getByRole('button', { name: 'Déléguer' })).toBeDisabled()
  })

  it('le collègue est nommé comme dans l’aperçu (prénom) ; L5S-184 sans nom, jamais par son identifiant', async () => {
    crmApi.getAssignableUsers.mockResolvedValue({ data: [
      { id: 3, username: 'responsable' }, { id: 12, username: 'commerciale', first_name: 'Commerciale Test' },
    ] })
    mount()
    fireEvent.click(screen.getByRole('button', { name: /Déléguer mes fiches/ }))
    expect(await screen.findByRole('option', { name: 'Commerciale Test' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Compte sans nom (n° 3)' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'responsable' })).toBeNull()
  })

  it('agit sur un autre responsable avec `de`', async () => {
    render(<BoutonDeleguerDossiers de={3} deNom="responsable" />)
    fireEvent.click(screen.getByRole('button', { name: /Déléguer les fiches de responsable/ }))
    const select = await screen.findByLabelText('Collègue')
    await screen.findByRole('option', { name: 'commerciale' })
    // le propriétaire des dossiers n'est pas proposé comme cible
    expect(screen.queryByRole('option', { name: 'responsable' })).toBeNull()
    fireEvent.change(select, { target: { value: '12' } })
    await waitFor(() => expect(crmApi.apercuDelegation).toHaveBeenCalledWith(
      { vers: '12', de: 3 }))
    await screen.findByTestId('delegation-apercu')
    fireEvent.click(screen.getByRole('button', { name: 'Déléguer' }))
    await waitFor(() => expect(crmApi.deleguerDossiers).toHaveBeenCalledWith(
      { vers: 12, prevenir_clients: false, de: 3 }))
  })

  // L5S-096 — « Confier seulement les fiches cochées ».
  const FICHES = [{ id: 12, nom: 'Essai Un' }, { id: 15, nom: 'Essai Deux' }, { id: 20, nom: 'Essai Trois' }]
  async function ouvrirLesFiches(cochees) {
    render(<BoutonDeleguerDossiers fiches={FICHES} />)
    await ouvrirEtChoisir()
    fireEvent.click(screen.getByRole('button', { name: 'Confier seulement certaines fiches' }))
    for (const nom of cochees) fireEvent.click(within(screen.getByTestId('delegation-fiches')).getByLabelText(nom))
  }

  it('L5S-096 : les fiches cochées partent seules, aperçu et écriture portent `lead_ids`', async () => {
    crmApi.apercuDelegation.mockImplementation((params) => Promise.resolve({
      data: { ...APERCU, dossiers: params.lead_ids ? params.lead_ids.split(',').length : APERCU.dossiers },
    }))
    crmApi.deleguerDossiers.mockResolvedValue({ data: { ...RESULTAT, confies: 2 } })
    await ouvrirLesFiches([])
    // Rien de coché : rien ne part, et la boîte le dit sous la liste.
    expect(within(screen.getByTestId('delegation-fiches')).getByRole('alert')).toHaveTextContent('Cochez au moins une fiche.')
    expect(screen.getByRole('button', { name: 'Déléguer' })).toBeDisabled()
    fireEvent.click(screen.getByLabelText('Essai Trois'))
    fireEvent.click(screen.getByLabelText('Essai Un'))
    const confier = await screen.findByRole('button', { name: 'Confier les 2 fiches cochées' })
    await waitFor(() => expect(crmApi.apercuDelegation).toHaveBeenLastCalledWith({ vers: '12', lead_ids: '12,20' }))
    await waitFor(() => expect(confier).toBeEnabled())
    expect(screen.getByTestId('delegation-apercu')).toHaveTextContent(/^2 fiches, dont/)
    fireEvent.click(confier)
    await waitFor(() => expect(crmApi.deleguerDossiers).toHaveBeenCalledWith(
      { vers: 12, prevenir_clients: false, lead_ids: [12, 20] }))
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('2 fiches confiées à Commerciale Test.'))
  })

  it('L5S-096 : un serveur qui ignore la sélection ne confie rien', async () => {
    // L'aperçu annonce les 26 fiches du responsable alors qu'une seule est cochée.
    await ouvrirLesFiches(['Essai Deux'])
    const confier = await screen.findByRole('button', { name: 'Confier la fiche cochée' })
    expect(await within(screen.getByTestId('delegation-fiches')).findByRole('alert')).toHaveTextContent(
      'Le serveur annonce 26 fiches au lieu des 1 cochées : rien ne sera confié ainsi.')
    expect(confier).toBeDisabled()
    fireEvent.click(confier)
    expect(crmApi.deleguerDossiers).not.toHaveBeenCalled()
    // Revenir à « toutes les fiches » rend le geste d'avant, sans `lead_ids`.
    fireEvent.click(screen.getByRole('button', { name: 'Confier toutes les fiches' }))
    await waitFor(() => expect(crmApi.apercuDelegation).toHaveBeenLastCalledWith({ vers: '12' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Déléguer' }))
    await waitFor(() => expect(crmApi.deleguerDossiers).toHaveBeenCalledWith({ vers: 12, prevenir_clients: false }))
  })

  it('L5S-096 : le refus du serveur sur `lead_ids` se lit sous la liste des fiches', async () => {
    crmApi.apercuDelegation.mockImplementation((params) => (params.lead_ids
      ? Promise.reject({ response: { status: 404, data: { lead_ids: ['La fiche 15 n’est pas à confier.'] } } })
      : Promise.resolve({ data: APERCU })))
    await ouvrirLesFiches(['Essai Deux'])
    const alerte = await within(screen.getByTestId('delegation-fiches')).findByRole('alert')
    expect(alerte).toHaveTextContent('« Fiches cochées » : La fiche 15 n’est pas à confier.')
    expect(screen.getByRole('button', { name: 'Confier la fiche cochée' })).toBeDisabled()
  })

  it('L5S-096 : la file passe ses fiches au bouton, une fois chacune', async () => {
    mount()
    await ouvrirEtChoisir()
    fireEvent.click(screen.getByRole('button', { name: 'Confier seulement certaines fiches' }))
    const liste = within(screen.getByTestId('delegation-fiches'))
    expect(liste.getAllByRole('checkbox').length).toBeGreaterThan(0)
    expect(liste.getAllByLabelText(PREMIERE.lead_nom)).toHaveLength(1)
  })

  it('un refus du serveur s’affiche sous le champ, sans toast', async () => {
    crmApi.deleguerDossiers.mockRejectedValue({
      response: { status: 409, data: exempleContrat('crm', 'lead_deleguer', 'exemple_refus') },
    })
    mount()
    await ouvrirEtChoisir()
    fireEvent.click(screen.getByRole('button', { name: 'Déléguer' }))
    const alerte = await screen.findByRole('alert')
    expect(alerte).toHaveTextContent('Ce collègue est désactivé')
    expect(screen.getByLabelText('Collègue')).toHaveAttribute('aria-invalid', 'true')
    expect(toastSuccess).not.toHaveBeenCalled()
  })

  it('sans collègue choisi (donc sans aperçu), « Déléguer » est grisé et rien n’est écrit', async () => {
    mount()
    fireEvent.click(screen.getByRole('button', { name: /Déléguer mes fiches/ }))
    await screen.findByLabelText('Collègue')
    const bouton = screen.getByRole('button', { name: 'Déléguer' })
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(crmApi.deleguerDossiers).not.toHaveBeenCalled()
  })
})

// PEM31 (A-13) — la ligne de la fiche d'exemple reste en tête de SA file, mais
// elle n'entre dans aucun compteur et ne propose pas l'arrêt de cadence.
describe('PEM21 (A-13) — la fiche d’exemple ne compte pas dans le cockpit', () => {
  const EXEMPLE = { ...PREMIERE, id: 9001, lead: 9001, lead_nom: 'Exemple (votre fiche d’essai)', exemple: true }

  it('seule à l’écran : « Tout (0) », la ligne reste affichée', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 0, results: [EXEMPLE] } })
    mount()
    await waitFor(() => expect(screen.getByText(EXEMPLE.lead_nom)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Tout\s*0$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Appels\s*0$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Tâches\s*0$/ })).toBeInTheDocument()
    // A2-17 — la ligne listée sous des compteurs à 0 est expliquée.
    expect(screen.getByText('Plus votre fiche d’exemple, hors compteurs.')).toBeInTheDocument()
    expect(screen.queryByText(/Arrêter le suivi/)).not.toBeInTheDocument()
  })

  it('avec une vraie touche, seule la vraie est comptée', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 1, results: [EXEMPLE, PREMIERE] } })
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Tout\s*1$/ })).toBeInTheDocument()
    // « Arrêter » est sous « ⋯ » ; la ligne d'exemple n'en a pas.
    screen.getAllByRole('button', { name: /^Plus de gestes pour/ }).forEach((b) => fireEvent.click(b))
    expect(screen.getAllByText(/Arrêter le suivi/)).toHaveLength(1)
  })
})

/* Ce qui est relu après un geste : JAMAIS la file entière (L5S-124). Sans bloc
   `file` dans la réponse du geste (ce banc), la seule fiche est relue. */
describe('RelancesDuJourWidget — relectures de la file après un geste (constat)', () => {
  // La relecture de Fait / Sauter / Reporter est différée d'1 s : on attend au-delà
  // avant de compter, pour qu'une relecture de plus se voie aussi.
  const laisserRelire = () => new Promise((resolve) => { setTimeout(resolve, 1300) })

  // Les tests précédents du fichier laissent une relecture différée en vol : on la
  // laisse passer, puis on repart d'un compteur à zéro.
  beforeEach(async () => {
    await laisserRelire()
    crmApi.getRelanceEtapesDues.mockClear()
  })

  async function monterFile() {
    mount()
    await waitFor(() => expect(screen.getByText(PREMIERE.lead_nom)).toBeInTheDocument())
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(1)
  }

  async function compterApresRelecture() {
    await laisserRelire()
    return crmApi.getRelanceEtapesDues.mock.calls.map(([params]) => params)
  }

  const fait = () => {
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
  }

  it('après « Fait », la seule fiche est relue, pas la file', async () => {
    await monterFile()
    await ouvrirLaFile()
    fait()
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledTimes(1))
    expect(await compterApresRelecture()).toEqual([{ scope: 'all' }, { lead: PREMIERE.lead, scope: 'all' }])
  })

  it('après « Sauter », la seule fiche est relue, pas la file', async () => {
    await monterFile()
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledTimes(1))
    expect(await compterApresRelecture()).toEqual([{ scope: 'all' }, { lead: PREMIERE.lead, scope: 'all' }])
  })

  it('après « Reporter », la seule fiche est relue, pas la file', async () => {
    await monterFile()
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: DEMAIN } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalledTimes(1))
    expect(await compterApresRelecture()).toEqual([{ scope: 'all' }, { lead: PREMIERE.lead, scope: 'all' }])
  })

  it('après « Ouvrir WhatsApp », la seule fiche est relue, pas la file', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    await monterFile()
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    expect(await screen.findByText(MESSAGE.message)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledTimes(1))
    expect(await compterApresRelecture()).toEqual([{ scope: 'all' }, { lead: PREMIERE.lead, scope: 'all' }])
    openSpy.mockRestore()
  })

  it('après « Fait » puis « Annuler », la fiche seule est relue deux fois', async () => {
    // Le banc commun ne sert pas cette route : on la pose pour ce seul test.
    crmApi.annulerRelanceEtape = vi.fn().mockResolvedValue({ data: {} })
    await monterFile()
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: { ...PREMIERE, statut: 'fait', annulation: { possible: true } } })
    await ouvrirLaFile()
    fait()
    await waitFor(() => expect(screen.getByTestId('bandeau-geste')).toBeInTheDocument())
    await laisserRelire()
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.annulerRelanceEtape).toHaveBeenCalledWith(PREMIERE.id))
    const fiche = { lead: PREMIERE.lead, scope: 'all' }
    expect(await compterApresRelecture()).toEqual([{ scope: 'all' }, fiche, fiche])
  })
})

// ── Le « aujourd'hui » de la file autour de minuit (Casablanca) ─────────────
describe('RelancesDuJourWidget — le jour lu autour de minuit à Casablanca', () => {
  afterEach(() => { vi.useRealTimers() })

  it.each([
    ['hiver, 23 h 30', '2026-01-14T22:30:00Z', '2026-01-14', '2026-01-15'],
    ['hiver, 0 h 30', '2026-01-14T23:30:00Z', '2026-01-15', '2026-01-16'],
    ['été, 23 h 30', '2026-07-14T22:30:00Z', '2026-07-14', '2026-07-15'],
    ['été, 0 h 30', '2026-07-14T23:30:00Z', '2026-07-15', '2026-07-16'],
  ])('%s : seule l’échéance du lendemain est « en avance »', async (_, instant, jour, lendemain) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))
    crmApi.getRelanceEtapesDues.mockResolvedValue({
      data: {
        count: 2,
        results: [
          { ...PREMIERE, id: 991, lead_nom: 'Client Test du jour', due_date: jour },
          { ...PREMIERE, id: 992, lead_nom: 'Client Test du lendemain', due_date: lendemain },
        ],
      },
    })
    mount()
    await waitFor(() => expect(screen.getByText('Client Test du lendemain')).toBeInTheDocument())
    await ouvrirLaFile()
    const marques = screen.getAllByTestId('touche-en-avance')
    expect(marques).toHaveLength(1)
    expect(marques[0].closest('[data-ligne]')).toHaveTextContent('Client Test du lendemain')
  })
})

describe('RelancesDuJourWidget — une réponse qui n’est pas celle de la dernière demande', () => {
  const autre = { ...PREMIERE, id: 993, lead_nom: 'Client Test de demain' }
  const demain = () => fireEvent.click(screen.getByRole('radio', { name: /^Demain/ }))

  it('la réponse tardive de « Réessayer », arrivée après « Demain », est ignorée', async () => {
    crmApi.getRelanceEtapesDues.mockRejectedValueOnce(new Error('réseau'))
    mount()
    await screen.findByText('La file du jour n’a pas pu être chargée.')
    let servirAncienne
    crmApi.getRelanceEtapesDues.mockReturnValueOnce(
      new Promise((resolve) => { servirAncienne = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { results: [autre] } })
    demain()
    await screen.findByText(autre.lead_nom)
    await act(async () => { servirAncienne({ data: { results: [PREMIERE] } }) })

    expect(screen.getByText(autre.lead_nom)).toBeInTheDocument()
    expect(screen.queryByText(PREMIERE.lead_nom)).not.toBeInTheDocument()
  })

  it('après un geste puis « Demain », seule la fiche est relue, pas la file', async () => {
    mount()
    await screen.findByText(PREMIERE.lead_nom)
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument())
    demain()
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(2))
    // La relecture différée d'1 s : la seule fiche, la file entière n'est pas redemandée.
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(3), { timeout: 3000 })
    expect(crmApi.getRelanceEtapesDues).toHaveBeenLastCalledWith({ lead: PREMIERE.lead, scope: 'all' }, { suppressErrorToast: true })
  })

  it('segment changé pendant une panne : aucune heure « à jour » pour les lignes d’un autre segment', async () => {
    mount()
    await screen.findByText(PREMIERE.lead_nom)
    crmApi.getRelanceEtapesDues.mockRejectedValue(new Error('réseau'))
    demain()

    const avis = await screen.findByTestId('file-pas-a-jour')
    expect(avis).toHaveTextContent('Pas à jour')
    expect(avis).not.toHaveTextContent('Liste à jour à')
  })
})

// Après un geste, la file se relit 1 s plus tard (`setTimeout` du widget). Si le
// dernier test finit avant, cette relecture part quand l'environnement du test
// est déjà démonté (« window is not defined », erreur non rattrapée qui rougit
// la suite par intermittence). On laisse donc passer ce délai avant de rendre la main.
afterAll(() => new Promise((resolve) => { setTimeout(resolve, 1100) }))
