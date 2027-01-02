import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ouvrirLigne } from '../../features/crm/relances/ouvrirLigne.testutil'
import { mount } from '../../test/relancesWidgetHarness'
import { screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* SUIVI-BLOCAGE (30/09/2026) — « après le script d'appel, ça bloque ».
   Quatre blocages PROUVÉS sur le cockpit réel avant correction :
     1. « Visite acceptée » : la réponse partait, le cockpit retirait la ligne,
        et la fenêtre de planification (enfant de la ligne) disparaissait avec
        elle — l'étape « Planifier la visite » se reposait en boucle ;
     2. une touche datée de DEMAIN (l'étape devis née juste après « Client
        joint », ou un appel passé en avance) : « Saisir l'issue de l'appel »
        désactivé, « Fait » caché — rien n'était enregistrable le jour même.
   Ces tests montent le VRAI cockpit (crmApi mocké) et exigent le contraire.
   SUIVI-REFUS : « Sauter » et « Reporter » refusés par le serveur (voir la fin
   du fichier). */

const ETAPES = exempleContrat('crm', 'relance_etape_v2').results
const APPEL = { ...ETAPES.find((e) => e.canal === 'appel' && e.cadence === 'contact') }

vi.mock('../../api/crmApi', async () => (await import('../../test/cadenceFriseMocks')).crmApiFrise({
    getRelanceEtapeMessage: vi.fn(() => Promise.resolve({ data: { message: 'Bonjour', langue: 'fr' } })),
    getAssignableUsers: vi.fn(() => Promise.resolve({ data: [] })),
    planifierVisiteLead: vi.fn(() => Promise.resolve({ data: { visite: { id: 1 }, prochaine_touche: null } })),
    getPanneauAppel: vi.fn(() => Promise.reject(new Error('indisponible'))),
}))
vi.mock('../../lib/toast', () => ({
  toastError: vi.fn(), toastInfo: vi.fn(), toastSuccess: vi.fn(),
}))

import crmApi from '../../api/crmApi'
import { toastError } from '../../lib/toast'
import { ouvrirPlanificationVisite } from '../../test/parcoursVisiteAcceptee'

// La saisie « Fait » est gardée dans la session : chaque test repart à vide.
afterEach(() => window.sessionStorage.clear())

const jourCasa = (decalage) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(Date.now() + decalage * 24 * 3600 * 1000))

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('SUIVI-BLOCAGE — cockpit « Relances du jour »', () => {
  beforeEach(() => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({
      data: { count: 1, results: [{ ...APPEL, due_date: jourCasa(0), overdue: false }] },
    })
  })

  it('« Visite acceptée » confirmée → la fenêtre de planification est à l’écran, rien n’est encore envoyé', async () => {
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    await ouvrirPlanificationVisite()
    expect(crmApi.marquerRelanceEtapeFait).not.toHaveBeenCalled()
    // La date saisie : UNE requête de planification, qui porte la touche
    // (`etape`) — le serveur la clôt « visite acceptée » lui-même.
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: jourCasa(3) } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await waitFor(() => expect(crmApi.planifierVisiteLead).toHaveBeenCalledWith(
      APPEL.lead, { date_prevue: jourCasa(3), etape: APPEL.id }))
    expect(crmApi.marquerRelanceEtapeFait).not.toHaveBeenCalled()
    // L5S-125 — la seule fiche est relue (la touche close en sort), pas la file.
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledTimes(2))
    expect(crmApi.getRelanceEtapesDues.mock.calls[1][0]).toEqual({ lead: APPEL.lead, scope: 'all' })
  })

  it('« Visite acceptée » puis « Date pas encore fixée » → la réponse part seule (le serveur pose « Planifier la visite »)', async () => {
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Visite acceptée' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Date pas encore fixée' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(
      APPEL.id, { outcome: 'visite_acceptee' }))
  })

  it('étape datée de DEMAIN, appel passé aujourd’hui → l’issue peut être saisie', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({
      data: { count: 1, results: [{ ...APPEL, due_date: jourCasa(1), overdue: false }] },
    })
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    // « Fait » nu reste caché (CAD44 : on ne coche pas un geste non fait)…
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Appeler/ }))
    // … mais l'issue d'un appel qui vient d'avoir lieu se saisit.
    const bouton = await screen.findByRole('button', { name: /Saisir l’issue de l’appel/ })
    expect(bouton).not.toBeDisabled()
    fireEvent.click(bouton)
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(
      APPEL.id, { outcome: 'joint' }))
  })

  it('l’étape « Préparer et envoyer le devis » née pour DEMAIN est traitable le jour même (tâche, sans script d’appel d’office)', async () => {
    const devis = {
      ...APPEL, id: APPEL.id + 2000, cadence: 'generique', ordre: 1, cle: 'devis',
      libelle: 'Préparer et envoyer le devis (ou fixer un rappel)', template_cle: '',
      due_date: jourCasa(1), overdue: false,
      due_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    }
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 1, results: [devis] } })
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    expect(screen.queryByTestId('panneau-script-appel')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sauter/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    expect(screen.getByText('Où en est le devis ?')).toBeInTheDocument()
    // Aucune réponse d'appel sur une tâche qui n'en est pas un.
    expect(screen.queryByRole('button', { name: 'Répondeur' })).not.toBeInTheDocument()
    fireEvent.click(within(document.querySelector('[data-dessous]')).getByRole('button', { name: 'Devis envoyé — passer à la suite' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(devis.id, {}))
  })
})

/* SUIVI-REFUS (30/09/2026) — double clic sur « Reporter » : le serveur répond
   400 `{erreurs: {etape: "Cette étape est déjà traitée — rechargez la liste."}}`
   (SUIVI E8). Avant : le parent avalait l'erreur de « Sauter » et « Reporter »
   (seul « Fait » la relançait) → panneau refermé « comme réussi » + toast
   générique « Action impossible pour le moment. ». Attendu, comme « Fait » : le
   panneau reste ouvert et le message EXACT du serveur s'affiche sous le geste,
   sans toast générique en plus (le toast ne reste que pour réseau/5xx). */
const DEJA_TRAITEE = 'Cette étape est déjà traitée — rechargez la liste.'
const MESSAGE_ROLE = 'Votre rôle ne permet pas de traiter les relances (responsable ou administrateur requis).'
const refus = (status, data) => ({ response: { status, data } })
const refus400 = (erreurs) => refus(400, { erreurs })

describe('SUIVI-REFUS — cockpit « Relances du jour » : Sauter / Reporter refusés', () => {
  beforeEach(() => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({
      data: { count: 1, results: [{ ...APPEL, due_date: jourCasa(0), overdue: false }] },
    })
  })

  async function ouvrirReporter() {
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    fireEvent.click(screen.getByRole('button', { name: /Reporter/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: jourCasa(1) } })
  }
  async function ouvrirSauter() {
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    fireEvent.click(screen.getByRole('button', { name: /Sauter/ }))
  }
  const confirmer = () => fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))

  it('« Reporter » refusé (400 erreurs.etape) : panneau ouvert, message exact sous le geste, aucun toast générique', async () => {
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
    await ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(crmApi.reporterRelanceEtape).toHaveBeenCalledTimes(1)
    expect(crmApi.reporterRelanceEtape).toHaveBeenCalledWith(
      APPEL.id, { rappel_le: jourCasa(1) })
    // Rien n'est refermé « comme réussi » : ni le panneau, ni la ligne.
    expect(screen.getByLabelText('Reporter au')).toHaveValue(jourCasa(1))
    expect(screen.getAllByTestId('relance-etape-row')[0]).toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
    // Le bouton redevient cliquable (le parent remet `busyId` à null).
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmer' })).not.toBeDisabled())
  })

  it('« Sauter » refusé (400 erreurs.etape) : panneau ouvert, message exact sous le geste, aucun toast générique', async () => {
    crmApi.marquerRelanceEtapeSautee.mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
    await ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('suite-sauter')).toBeInTheDocument()
    expect(screen.getAllByTestId('relance-etape-row')[0]).toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
    // La touche n'a pas été traitée : rien à « Annuler ».
    expect(screen.queryByTestId('bandeau-geste')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmer' })).not.toBeDisabled())
  })

  it('« Fait » refusé (400 erreurs.etape) : même traitement — message sous le geste, pas de toast générique en plus', async () => {
    crmApi.marquerRelanceEtapeFait.mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
    mount()
    ouvrirLigne(await screen.findByTestId('relance-etape-row'))
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Client joint' }))
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('« Reporter » refusé pour son rôle (403) : phrase de rôle sous le geste, pas de toast', async () => {
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(refus(403, { detail: 'Interdit.' }))
    await ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(MESSAGE_ROLE)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('« Reporter » : la date refusée par le serveur (erreurs.rappel_le) s’affiche sous « Reporter au »', async () => {
    const refusDate = '« Reporter au » : le 22/09/2026 est déjà passé — choisissez aujourd’hui ou une date à venir.'
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(refus400({ rappel_le: refusDate }))
    await ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-report-date')).toHaveTextContent(refusDate)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('« Sauter » : un échec RÉSEAU se dit sur sa ligne (L5S-148) ET garde la phrase claire sous le geste', async () => {
    crmApi.marquerRelanceEtapeSautee.mockRejectedValueOnce(new Error('Network Error'))
    await ouvrirSauter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent('Pas de connexion au serveur')
    expect(screen.getByTestId('echec-ligne')).toHaveTextContent(/^Non enregistré/)
    expect(toastError).not.toHaveBeenCalled()
    expect(screen.getAllByTestId('relance-etape-row')[0]).toBeInTheDocument()
  })

  it('« Reporter » : une 500 se dit sur sa ligne (L5S-148) ET garde la phrase claire sous le geste', async () => {
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(refus(500, {}))
    await ouvrirReporter()
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent('Le serveur n’a pas pu enregistrer')
    expect(screen.getByTestId('echec-ligne')).toHaveTextContent(/^Non enregistré/)
    expect(toastError).not.toHaveBeenCalled()
  })

  // La relecture du cockpit part UNE SECONDE après un geste réussi (une touche
  // peut naître du report / de la clôture). On la prouve par ce qu'elle
  // AFFICHE — une autre touche — et non en comptant les appels du mock partagé :
  // les rechargements différés des tests précédents (instances déjà démontées)
  // l'appellent aussi et faussent tout compteur.
  const SUIVANTE = 'Lead relu (suivante)'
  const servirLaSuivante = () => crmApi.getRelanceEtapesDues.mockResolvedValue({
    data: {
      count: 1,
      results: [{ ...APPEL, id: APPEL.id + 500, lead_nom: SUIVANTE, due_date: jourCasa(0), overdue: false }],
    },
  })

  it('succès « Reporter » inchangé : la ligne est retirée, puis la fiche relue', async () => {
    await ouvrirReporter()
    servirLaSuivante()
    confirmer()
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalledWith(
      APPEL.id, { rappel_le: jourCasa(1) }))
    await waitFor(() => expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument())
    expect(toastError).not.toHaveBeenCalled()
    expect(await screen.findByText(SUIVANTE, {}, { timeout: 4000 })).toBeInTheDocument()
  })

  it('succès « Sauter » inchangé : la ligne est retirée, « Annuler » (24 h) proposé, puis la fiche relue', async () => {
    await ouvrirSauter()
    servirLaSuivante()
    confirmer()
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledWith(APPEL.id, ''))
    await waitFor(() => expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument())
    expect(screen.getByTestId('bandeau-geste')).toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
    expect(await screen.findByText(SUIVANTE, {}, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe('L5S-125 — message, langue, visite : la seule fiche est relue', () => {
  const A = { ...APPEL, id: 901, lead: 9001, lead_nom: 'Client Test A', due_date: jourCasa(0), overdue: false }
  const B = { ...A, id: 902, lead: 9002, lead_nom: 'Client Test B' }
  const lectures = () => crmApi.getRelanceEtapesDues.mock.calls.map(([p]) => p)
  const noms = () => [...document.querySelectorAll('.cs-ligne__nom')].map((n) => n.textContent)
  const laDeux = () => document.querySelector(`[data-ligne="${B.id}"] .cs-ligne__phrase`)

  // La file au montage, puis le serveur ne rend plus que la fiche A, changée.
  async function monterA(changee) {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 2, results: [A, B] } })
    mount()
    await screen.findByText(B.lead_nom)
    ouvrirLigne(document.querySelector(`[data-ligne="${A.id}"]`))
    crmApi.getRelanceEtapesDues.mockClear()
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 1, results: [changee] } })
  }
  const attendreFusion = async (libelle) => {
    await waitFor(() => expect(screen.getByText(libelle)).toBeInTheDocument())
    expect(lectures()).toEqual([{ lead: A.lead, scope: 'all' }])
    expect(noms()).toEqual([A.lead_nom, B.lead_nom])
  }

  it('message ouvert : 0 relecture entière, la ligne d’à côté ne bouge pas', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: { message: 'Bonjour', langue: 'fr', wa_url: 'https://wa.me/0?text=a' } })
    crmApi.whatsappRelanceEtape.mockResolvedValue({ data: {} })
    await monterA({ ...A, libelle: 'Après le message' })
    const voisine = laDeux()
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    const envoyer = await screen.findByRole('button', { name: 'Ouvrir WhatsApp' })
    await waitFor(() => expect(envoyer).not.toBeDisabled())
    fireEvent.click(envoyer)
    await attendreFusion('Après le message')
    expect(laDeux()).toBe(voisine)
    ouvrir.mockRestore()
  })

  it('langue changée : la fiche seule est relue', async () => {
    crmApi.getRelanceEtapeMessageLangue = vi.fn(() => Promise.resolve({ data: { message: 'Salam', langue: 'darija' } }))
    crmApi.definirLangueRelanceEtape = vi.fn(() => Promise.resolve({ data: {} }))
    await monterA({ ...A, libelle: 'Après la langue', lead_langue: 'darija' })
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Darija' }))
    fireEvent.click(await screen.findByTestId('enregistrer-langue-client'))
    await waitFor(() => expect(lectures()).toEqual([{ lead: A.lead, scope: 'all' }]))
    await waitFor(() => expect(document.querySelector(`[data-ligne="${A.id}"] .cs-ligne__phrase`))
      .toHaveTextContent('Après la langue'))
  })

  it('visite planifiée : la fiche seule est relue, le défilement reste', async () => {
    await monterA({ ...A, libelle: 'Après la visite' })
    const voisine = laDeux()
    document.documentElement.scrollTop = 120
    await ouvrirPlanificationVisite()
    fireEvent.change(screen.getByLabelText(/Date prévue/), { target: { value: jourCasa(3) } })
    fireEvent.click(screen.getByRole('button', { name: 'Planifier la visite' }))
    await attendreFusion('Après la visite')
    expect(laDeux()).toBe(voisine)
    expect(document.documentElement.scrollTop).toBe(120)
    document.documentElement.scrollTop = 0
  })
})
