import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ouvrirLigne, lignesDeLaFile, ouvrirLaFile } from '../../features/crm/relances/ouvrirLigne.testutil'
import { mount } from '../../test/relancesSuiviHarness'
import { authSuivi, isAdminOrResponsableMock } from '../../test/relancesSuiviMocks'
import { screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react'

/* MRY31 — écran « Suivi des relances ». Charge utile venant de l'exemple
   COMMITTÉ (`apps/crm/contract_samples/relance_etapes_suivi.json`, PACT10),
   jamais un objet retapé à la main : c'est cette deuxième source de vérité
   qui avait laissé passer l'écran AO mort du 03/08/2026 (test vert, écran
   mort). Si le serveur change de forme, l'exemple change et ce test casse
   tout seul. */
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const DONNEES = exempleContrat('crm', 'relance_etapes_suivi')
const ETAPES = DONNEES.results

vi.mock('../../api/crmApi', async () => (await import('../../test/relancesSuiviMocks')).crmApiSuivi({
  marquerRelanceEtapeFait: vi.fn(() => Promise.resolve({ data: {} })),
  marquerRelanceEtapeSautee: vi.fn(() => Promise.resolve({ data: {} })),
  reporterRelanceEtape: vi.fn(() => Promise.resolve({ data: {} })),
  aToucheExempleAFaire: vi.fn(() => Promise.resolve(false)),
  getMessagePremiereTouche: vi.fn(() => Promise.resolve({ data: {
    message: 'Bonjour', crochets: [], wa_url: 'https://wa.me/212600000000?text=Bonjour' } })),
  annulerRelanceEtape: vi.fn(() => Promise.resolve({ data: {} })),
  arreterCadence: vi.fn(() => Promise.resolve({ data: {} })),
  getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
}))

// SUIVI-REFUS — seul `toastError` est remplacé (pour prouver qu'un refus NOMMÉ
// n'ajoute pas de toast générique) ; les autres exports du helper restent réels.
vi.mock('../../lib/toast', async (importOriginal) => ({
  ...(await importOriginal()),
  toastError: vi.fn(),
}))

import crmApi from '../../api/crmApi'
import { toastError } from '../../lib/toast'
import { render, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import RelancesSuiviPage from './RelancesSuiviPage'
import { estEnRetard, fusionnerLignes } from '../../features/crm/relances/fusionSuivi'
import RelancesEquipePanel from './RelancesEquipePanel'
import { PieceRepliee } from '../../features/crm/relances/marqueSuivi'
import api from '../../api/axios'
import { oublier } from '../../features/onboarding/priseEnMain/viser'
import moi from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import { jourTitre, suivreLeJour } from '../../features/crm/relances/datesSuivi'

// L5S-245 — la carte « prise en main » lit `api` en direct, hors du mock de `crmApi` :
// réponse neutre (non accordée, aucune fiche d'exemple), aucun réseau réel.
beforeEach(() => {
  isAdminOrResponsableMock.mockReturnValue(false)
  crmApi.getRelanceEtapesSuivi.mockResolvedValue(reponseContrat('crm', 'relance_etapes_suivi'))
  vi.spyOn(api, 'get').mockImplementation((url) => Promise.resolve({
    data: url.includes('fiche-exemple')
      ? { fiche: null } : exempleContrat('onboarding', 'prise_en_main_moi', 'exemple_non_accorde'),
  }))
})
afterEach(() => { oublier(); cleanup(); vi.clearAllMocks(); vi.useRealTimers() })

// Bornes Casablanca — recalculées ICI indépendamment de l'écran (jamais un
// import de son détail interne) pour que le test reste une vraie preuve, pas
// une tautologie — même esprit que `CadenceFrise.mry15.test.jsx` (F3).
// Un `TabsTrigger` Radix s'active sur mousedown (bouton 0) — jamais sur un
// simple `click` synthétique (piège DOM RTL, même famille que le pointerdown
// des menus Radix) : les deux événements, dans cet ordre.
function activerOnglet(name) {
  const tab = screen.getByRole('tab', { name })
  fireEvent.mouseDown(tab, { button: 0 })
  fireEvent.click(tab)
}

function casaISO(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(d)
}
function decalerJours(yyyyMmDd, delta) {
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10)
}

describe('RelancesSuiviPage (MRY31)', () => {
  it('groupe les touches par jour, affiche le résumé serveur et une touche « Fait » avec son auteur', async () => {
    mount()
    // Onglet « 7 derniers jours » : AUCUN filtrage côté écran (contrairement
    // à l'onglet par défaut « Aujourd'hui + retard », qui compare au jour
    // réel d'exécution) — la seule façon de tester le regroupement/les
    // badges sans dépendre de la date du jour où la CI tourne.
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(2))

    // `resume` vient TEL QUEL du serveur (jamais recompté écran) : 1/0/1/0.
    expect(screen.getByText(/À faire\s*:\s*1/)).toBeInTheDocument()
    expect(screen.getByText(/En retard\s*:\s*0/)).toBeInTheDocument()
    expect(screen.getByText(/Faites\s*:\s*1/)).toBeInTheDocument()
    expect(screen.getByText(/Sautées\s*:\s*0/)).toBeInTheDocument()

    // Les deux étapes du contrat partagent le même `due_date` : UN seul
    // groupe de jour attendu, calculé indépendamment de l'écran.
    const d = new Date(`${ETAPES[0].due_date}T00:00:00`)
    const semaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(d)
    const jour = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' }).format(d)
    const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(d)
    expect(screen.getByText(new RegExp(`${semaine} ${jour} ${mois}`, 'i'))).toBeInTheDocument()

    // La touche « fait » (id 412 du contrat) affiche l'auteur du marquage.
    // Le badge complet (« Fait · HH:MM · auteur ») : le seul nom de l'auteur
    // apparaît AUSSI dans la puce responsable de chaque ligne.
    await ouvrirLaFile()
    expect(screen.getByText(new RegExp(`^Fait · \\d{2}:\\d{2} · ${ETAPES[0].traite_par_nom}$`))).toBeInTheDocument()
  })

  it('« Demain » appelle l\'API avec les bornes de demain (Africa/Casablanca)', async () => {
    mount()
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalled())
    const today = casaISO(new Date())
    const demain = decalerJours(today, 1)
    // Une touche du protocole datée de DEMAIN, à faire (l'exemple committé
    // date d'un autre jour : il serait filtré hors de l'onglet).
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{ ...ETAPES[0], id: 778, due_date: demain, statut: 'a_faire', overdue: false }],
        resume: { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    activerOnglet('Demain')
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledWith(
      expect.objectContaining({ date_debut: demain, date_fin: demain }),
    ))
    // CAD44 puis SUIVI-BLOCAGE (30/09/2026) — les lignes « Demain » ne se
    // lisent plus seulement : même règle que le cockpit (CADX). Sur une touche
    // du protocole à venir : Appeler / WhatsApp / Reporter ouverts, « Fait »
    // caché jusqu'à l'échéance (ou jusqu'au geste réellement fait).
    await ouvrirLaFile()
    await waitFor(() => expect(screen.queryAllByRole('button', { name: /Appeler/ }).length).toBeGreaterThan(0))
    expect(screen.queryAllByRole('button', { name: /Reporter/ }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^Fait$/ })).not.toBeInTheDocument()
    expect(screen.getAllByTestId('touche-en-avance').length).toBeGreaterThan(0)
  })

  it('le filtre Responsable est masqué au rôle normal', async () => {
    isAdminOrResponsableMock.mockReturnValue(false)
    mount()
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalled())
    expect(screen.queryByLabelText('Responsable')).not.toBeInTheDocument()
  })

  it('le filtre Responsable est visible aux rôles responsable/admin, par défaut « Toute l\'équipe » (CAD112)', async () => {
    isAdminOrResponsableMock.mockReturnValue(true)
    mount()
    await waitFor(() => expect(screen.getByLabelText('Responsable')).toBeInTheDocument())
    // CAD112 — aligné sur le Cockpit (`RelancesDuJourWidget.jsx`), qui n'a
    // aucun filtre propriétaire : à « Moi », un admin ouvrant le Suivi ne
    // voyait que SES touches quand le même admin, sur l'onglet HOMONYME
    // « Aujourd'hui + retard » du cockpit, voyait toute l'équipe.
    expect(screen.getByText("Toute l'équipe")).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledWith(
      expect.not.objectContaining({ owner: expect.anything() }),
    ))
  })
})

describe('RelancesSuiviPage — CAD112 (deux onglets homonymes « Aujourd\'hui + retard »)', () => {
  // `casaISO`/`decalerJours` : déjà déclarées plus haut dans ce fichier
  // (helpers de test « Demain », mêmes calculs que ceux internes de l'écran).

  it('la fenêtre de « Aujourd\'hui + retard » couvre 62 jours en arrière (une touche J-35 y entre, comme dans le Cockpit sans borne basse)', async () => {
    mount()
    const today = casaISO(new Date())
    const borneBasse = decalerJours(today, -62)
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledWith(
      expect.objectContaining({ date_debut: borneBasse, date_fin: today }),
    ))
  })

  it('une touche en retard de 35 jours (J-35), renvoyée par le serveur, s\'affiche sur cet onglet', async () => {
    const j35 = decalerJours(casaISO(new Date()), -35)
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{ ...ETAPES[0], id: 777, due_date: j35, statut: 'a_faire', overdue: true }],
        resume: { a_faire: 1, en_retard: 1, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    mount()
    expect(await screen.findAllByTestId('relance-etape-row')).toHaveLength(1)
  })
})

/* SUIVI-REFUS (30/09/2026) — l'écran de suivi avalait, comme le cockpit et la
   frise, le refus serveur de « Sauter » et « Reporter » (double clic → 400
   `erreurs.etape`, SUIVI E8) : panneau refermé comme réussi + toast générique.
   Comme « Fait » : panneau ouvert, message exact sous le geste, liste NON
   relue sur un refus, aucun toast générique. */
describe('RelancesSuiviPage — SUIVI-REFUS (Sauter / Reporter refusés)', () => {
  const DEJA_TRAITEE = 'Cette étape est déjà traitée — rechargez la liste.'
  const refus400 = (erreurs) => ({ response: { status: 400, data: { erreurs } } })

  // Une touche À FAIRE d'aujourd'hui : actionnable (ni lecture seule, ni à venir).
  const AUJOURDHUI = () => casaISO(new Date())
  const touche = () => ({
    ...ETAPES.find((e) => e.statut === 'a_faire'),
    id: 780, due_date: AUJOURDHUI(), overdue: false, statut: 'a_faire',
  })
  beforeEach(() => {
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [touche()],
        resume: { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
  })

  async function monterEtOuvrir(geste) {
    mount()
    expect(await screen.findAllByTestId('relance-etape-row')).toHaveLength(1)
    await ouvrirLaFile()
    fireEvent.click(screen.getByRole('button', { name: geste }))
  }
  const confirmer = () => fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
  const demain = () => decalerJours(AUJOURDHUI(), 1)

  it('L5S-286 « Fait aujourd’hui » et l’ordre réel de la page, sur le seul onglet du jour ; rien n’est lu avant l’ouverture', async () => {
    const faite = { ...touche(), id: 901, lead_nom: 'Client Fait', statut: 'fait', traite_le: new Date().toISOString(), annulation: { possible: true, motif: '' } }
    crmApi.getRelanceEtapesDues.mockImplementation((p) => Promise.resolve({ data: { count: 1, results: p?.scope === 'faites' ? [faite] : [touche()] } }))
    crmApi.annulerRelanceEtape.mockResolvedValue({ data: { ...faite, statut: 'a_faire', traite_le: null } })
    mount()
    // Sa place est prise dès le chargement : les lignes n'arrivent pas plus bas.
    expect(screen.getByTestId('ordre-suivi')).toBeInTheDocument()
    expect(screen.queryByTestId('relance-etape-row')).not.toBeInTheDocument()
    await screen.findAllByTestId('relance-etape-row')
    expect(screen.getByTestId('ordre-suivi')).toHaveTextContent('Ordre : jour par jour, les retards les plus anciens d’abord, puis par heure.')
    const section = screen.getByTestId('fait-aujourdhui')
    expect(document.querySelector('.cs-file')).toContainElement(section)
    expect(crmApi.getRelanceEtapesDues).not.toHaveBeenCalled()
    fireEvent.click(within(section).getByRole('button', { name: /^Fait aujourd/ }))
    expect(await within(section).findByText('Client Fait')).toBeInTheDocument()
    expect(within(section).getByText(/^1 étape/)).toBeInTheDocument()
    expect(crmApi.getRelanceEtapesDues.mock.calls[0][0]).toMatchObject({ scope: 'faites' })
    fireEvent.click(within(section).getByRole('button', { name: /^Annuler/ }))
    await waitFor(() => expect(crmApi.annulerRelanceEtape).toHaveBeenCalledWith(901))
    activerOnglet('Demain')
    await waitFor(() => expect(screen.queryByTestId('fait-aujourdhui')).not.toBeInTheDocument())
  })

  it('« Reporter » refusé (400 erreurs.etape) : panneau ouvert, message exact, liste non relue, aucun toast générique', async () => {
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
    await monterEtOuvrir(/Reporter/)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: demain() } })
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(crmApi.reporterRelanceEtape).toHaveBeenCalledWith(
      780, { rappel_le: demain() })
    expect(screen.getByLabelText('Reporter au')).toHaveValue(demain())
    expect(toastError).not.toHaveBeenCalled()
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmer' })).not.toBeDisabled())
  })

  it('« Sauter » refusé (400 erreurs.etape) : panneau ouvert, message exact, liste non relue, aucun toast générique', async () => {
    crmApi.marquerRelanceEtapeSautee.mockRejectedValueOnce(refus400({ etape: DEJA_TRAITEE }))
    await monterEtOuvrir(/Sauter/)
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(DEJA_TRAITEE)
    expect(screen.getByTestId('suite-sauter')).toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1)
  })

  it('« Reporter » : un échec RÉSEAU se dit sur sa ligne (L5S-148) ET garde la phrase claire sous le geste', async () => {
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(new Error('Network Error'))
    // La fiche relue dit l'étape inchangée : l'échec est vérifié avant d'être dit.
    crmApi.getRelanceEtapesDues.mockResolvedValueOnce({ data: { count: 1, results: [touche()] } })
    await monterEtOuvrir(/Reporter/)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: demain() } })
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent('Pas de connexion au serveur')
    expect(screen.getByTestId('echec-ligne')).toHaveTextContent(/^Non enregistré/)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('« Reporter » : erreur réseau et fiche illisible : « peut-être enregistré », sur la ligne comme sous le geste', async () => {
    crmApi.reporterRelanceEtape.mockRejectedValueOnce(new Error('Network Error'))
    crmApi.getRelanceEtapesDues.mockRejectedValueOnce(new Error('Network Error'))
    await monterEtOuvrir(/Reporter/)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: demain() } })
    confirmer()
    expect(await screen.findByTestId('erreur-outcome')).toHaveTextContent(/^Peut-être enregistré/)
    expect(screen.getByTestId('echec-ligne')).toHaveTextContent(/^Peut-être enregistré/)
  })

  // SUIVI-RELOAD (02/11/2026) — ces deux succès relisaient toute la PÉRIODE
  // (~1,5 Mo) ; ils relisent désormais le seul LEAD concerné, et la touche
  // elle-même vient de la réponse du geste.
  it('succès « Reporter » : le panneau se referme, seules les touches du LEAD sont relues — jamais la période', async () => {
    crmApi.reporterRelanceEtape.mockResolvedValue({
      data: { ...touche(), due_date: demain(), due_at: `${demain()}T09:00:00Z` },
    })
    await monterEtOuvrir(/Reporter/)
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: demain() } })
    confirmer()
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith(
      { lead: touche().lead }, { suppressErrorToast: true }))
    await waitFor(() => expect(screen.queryByLabelText('Reporter au')).not.toBeInTheDocument())
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('erreur-outcome')).not.toBeInTheDocument()
    expect(toastError).not.toHaveBeenCalled()
  })

  it('succès « Sauter » : la touche sautée vient de sa réponse (badge « Sautées : 1 »), le lead est relu, la période non', async () => {
    const sautee = { ...touche(), statut: 'sautee', statut_libelle: 'Sautée' }
    crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: sautee })
    // Le serveur, relu sur le LEAD, confirme la même touche sautée.
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 1, results: [sautee] } })
    await monterEtOuvrir(/Sauter/)
    confirmer()
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledWith(780, ''))
    await waitFor(() => expect(screen.getByText(/Sautées\s*:\s*1/)).toBeInTheDocument())
    // Le DELTA des compteurs serveur suit la touche : « À faire » retombe à 0.
    expect(screen.getByText(/À faire\s*:\s*0/)).toBeInTheDocument()
    expect(crmApi.getRelanceEtapesDues).toHaveBeenCalledWith(
      { lead: touche().lead }, { suppressErrorToast: true })
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1)
    expect(toastError).not.toHaveBeenCalled()
  })
})

/* SUIVI-FILTRE + SUIVI-ÉQUIPE (fondateur, 29/10/2026) — cases à cocher par
   statut (filtrage d'ÉCRAN sur les lignes servies, compteurs serveur intacts,
   choix dans l'URL) et la vue d'équipe réservée aux rôles responsable/admin. */
describe('RelancesSuiviPage — filtre par statut et vue d\'équipe (29/10/2026)', () => {
  function SondeUrl() {
    const { search } = useLocation()
    return <output data-testid="sonde-url">{search}</output>
  }
  function monterAvecUrl(url = '/crm/relances') {
    return render(
      <MemoryRouter initialEntries={[url]}>
        <RelancesSuiviPage />
        <SondeUrl />
      </MemoryRouter>,
    )
  }
  const lignesVisibles = () => lignesDeLaFile(screen.queryAllByTestId('relance-etape-row'))
  // SE13 — les cases sont rangées sous le bouton « Afficher » : on l'ouvre avant d'y lire.
  const boutonAfficher = () => screen.getByRole('button', { name: /^Afficher :/ })
  const caseStatut = (name) => {
    if (boutonAfficher().getAttribute('aria-expanded') === 'false') fireEvent.click(boutonAfficher())
    return screen.getByRole('checkbox', { name })
  }

  it('onglet du jour : une ancienne faite aujourd’hui reste avec « Annuler » ; « Faites » montre autant de lignes qu’elle en annonce', async () => {
    const auj = casaISO(new Date())
    const ancienne = { ...ETAPES[0], id: 901, lead_nom: 'Faite ce jour', due_date: decalerJours(auj, -5), traite_le: new Date().toISOString() }
    const hier = { ...ETAPES[0], id: 902, lead_nom: 'Faite avant', due_date: decalerJours(auj, -5), traite_le: new Date(Date.now() - 4 * 864e5).toISOString() }
    const ouverte = { ...ETAPES[1], id: 903, lead_nom: 'Encore à faire', due_date: auj }
    // Le serveur compte toute la fenêtre de 62 jours : 2 faites, dont une seule est du jour.
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: {
      ...DONNEES, results: [ancienne, hier, ouverte], resume: { a_faire: 1, en_retard: 0, fait: 2, sautee: 0, annulee: 0 } } })
    monterAvecUrl()
    await waitFor(() => expect(lignesVisibles()).toHaveLength(2))
    expect(screen.queryByText('Faite avant')).not.toBeInTheDocument()
    caseStatut('Faites')
    expect(screen.getByText(/Faites\s*:\s*1$/)).toBeInTheDocument()
    fireEvent.click(caseStatut('Faites'))
    await waitFor(() => expect(lignesVisibles()).toHaveLength(1))
    expect(screen.queryByText('Aucune étape sur cette période.')).not.toBeInTheDocument()
    const ligne = screen.getByText('Faite ce jour').closest('[data-testid="relance-etape-row"]')
    expect(within(ligne).getByRole('button', { name: /^Annuler/ })).toBeInTheDocument()
  })

  it.each(['Aujourd\'hui + retard', 'Demain', '7 prochains jours', '7 derniers jours'])(
    'L5S-255 %s : « Annulées automatiquement » annonce autant de lignes qu’elle en montre', async (nom) => {
      const auj = casaISO(new Date())
      const annulee = (id, jours) => ({ ...ETAPES[1], id, lead: id, lead_nom: `Client ${id}`, statut: 'annulee', overdue: false, due_date: decalerJours(auj, jours), traite_le: new Date().toISOString() })
      // La fenêtre servie à l'onglet du jour remonte à 62 jours : neuf annulées, dont trois prévues aujourd'hui.
      const duJour = [1, 2, 3].map((i) => annulee(910 + i, 0))
      const servies = { 'Aujourd\'hui + retard': [...duJour, ...[1, 2, 3, 4, 5, 6].map((i) => annulee(920 + i, -i))], Demain: [annulee(931, 1)],
        '7 prochains jours': [annulee(931, 1), annulee(932, 3)], '7 derniers jours': [annulee(941, -1), annulee(942, -2), annulee(943, -6)] }[nom]
      const ouverte = { ...ETAPES[1], id: 950, lead: 950, lead_nom: 'Client 950', due_date: nom === 'Demain' || nom === '7 prochains jours' ? decalerJours(auj, 1) : auj }
      crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: {
        ...DONNEES, results: [...servies, ouverte], resume: { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: servies.length } } })
      monterAvecUrl()
      activerOnglet(nom)
      const attendues = nom.startsWith('Aujourd') ? 3 : servies.length
      await waitFor(() => expect(lignesVisibles()).toHaveLength(attendues + 1))
      fireEvent.click(caseStatut('Annulées automatiquement'))
      await waitFor(() => expect(lignesVisibles()).toHaveLength(attendues))
      expect(screen.getByText(/^Annulées automatiquement\s*:/)).toHaveTextContent(new RegExp(`: ${attendues}$`))
    })

  it('cocher « Faites » ne garde que les touches faites et écrit ?statut=fait ; les compteurs restent ceux du serveur', async () => {
    monterAvecUrl()
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(lignesVisibles()).toHaveLength(2))
    fireEvent.click(caseStatut('Faites'))
    await waitFor(() => expect(lignesVisibles()).toHaveLength(1))
    await ouvrirLaFile()
    expect(screen.getByText(new RegExp(`^Fait · \\d{2}:\\d{2} · ${ETAPES[0].traite_par_nom}$`))).toBeInTheDocument()
    expect(screen.getByTestId('sonde-url').textContent).toBe('?statut=fait')
    // `resume` vient TEL QUEL du serveur, quel que soit le filtre d'écran…
    expect(screen.getByText(/À faire\s*:\s*1/)).toBeInTheDocument()
    expect(screen.getByText(/Faites\s*:\s*1/)).toBeInTheDocument()
    // …et le serveur n'est PAS re-sollicité (montage + onglet = 2 appels).
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(2)

    // Deux cases = l'UNION des lignes, l'URL dans l'ordre des compteurs.
    fireEvent.click(caseStatut('À faire'))
    await waitFor(() => expect(lignesVisibles()).toHaveLength(2))
    expect(screen.getByTestId('sonde-url').textContent).toBe('?statut=a_faire&statut=fait')

    // « Tout afficher » efface le filtre et disparaît.
    fireEvent.click(screen.getByRole('button', { name: 'Tout afficher' }))
    await waitFor(() => expect(screen.getByTestId('sonde-url').textContent).toBe(''))
    expect(lignesVisibles()).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Tout afficher' })).not.toBeInTheDocument()
  })

  it('L5S-185 chaque filtre de l’ancienne page est là : quatre périodes, cinq statuts, « Responsable », « Tout afficher »', async () => {
    isAdminOrResponsableMock.mockReturnValue(true)
    monterAvecUrl('/crm/relances?statut=fait')
    await waitFor(() => expect(boutonAfficher()).toHaveTextContent('Afficher : 1 statut'))
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(["Aujourd'hui + retard", 'Demain', '7 prochains jours', '7 derniers jours'])
    expect(screen.getByRole('combobox', { name: 'Responsable' })).toBeInTheDocument()
    expect(caseStatut('Faites')).toBeChecked()
    expect(screen.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label')))
      .toEqual(['À faire', 'En retard', 'Faites', 'Sautées', 'Annulées automatiquement'])
    expect(screen.getByRole('button', { name: 'Tout afficher' })).toBeInTheDocument()
  })

  it('« Afficher » dit combien de statuts sont cochés, et Échap referme le panneau', async () => {
    monterAvecUrl('/crm/relances?statut=a_faire&statut=fait')
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(lignesVisibles()).toHaveLength(2))
    expect(boutonAfficher()).toHaveTextContent('Afficher : 2 statuts')
    expect(screen.queryByRole('checkbox', { name: 'Faites' })).not.toBeInTheDocument()
    fireEvent.click(caseStatut('Faites'))
    expect(boutonAfficher()).toHaveTextContent('Afficher : 1 statut')
    fireEvent.keyDown(caseStatut('À faire'), { key: 'Escape' })
    expect(boutonAfficher()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('checkbox', { name: 'Faites' })).not.toBeInTheDocument()
    // Un appui hors du panneau le referme aussi.
    fireEvent.click(boutonAfficher())
    fireEvent.pointerDown(document.body)
    expect(boutonAfficher()).toHaveAttribute('aria-expanded', 'false')
  })

  it('L5S-286 la tête de file, hors de la pièce : le compte et les pastilles ; les périodes et « Afficher » dedans', async () => {
    monterAvecUrl()
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(document.querySelector('.cs-suivi-tete h2')).toHaveTextContent(/^2 relances$/))
    const tete = document.querySelector('.cs-suivi-tete')
    const barre = document.querySelector('.cs-suivi-barre')
    expect(tete).toContainElement(await screen.findByRole('group', { name: 'Filtrer par type' }))
    expect(tete).not.toContainElement(screen.getAllByRole('tab')[0])
    expect(barre).toContainElement(screen.getAllByRole('tab')[0])
    expect(barre).toContainElement(boutonAfficher())
    // Tête puis périodes, et la file juste après : aucune rangée de cases entre les deux.
    const piece = document.querySelector('.cs-file')
    expect(piece).not.toContainElement(tete)
    expect(piece).toContainElement(barre)
    expect(barre.nextElementSibling).toBe(document.getElementById('suivi-liste'))
  })

  it('?statut=en_retard dans l\'URL s\'applique au chargement : seule la touche ouverte déjà échue reste', async () => {
    // ACVI72 — le retard est celui que le serveur sert : la touche « à faire »
    // porte `overdue`, la touche « fait » jamais.
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        ...DONNEES,
        results: ETAPES.map((e) => ({ ...e, overdue: e.statut === 'a_faire' })),
      },
    })
    monterAvecUrl('/crm/relances?statut=en_retard')
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(lignesVisibles()).toHaveLength(1))
    expect(screen.queryByText(/^Fait · /)).not.toBeInTheDocument()
    expect(caseStatut('En retard')).toHaveAttribute('aria-checked', 'true')
    expect(caseStatut('Faites')).toHaveAttribute('aria-checked', 'false')
  })

  it('en retard suit overdue servi, pas le calendrier', async () => {
    // ACVI72 — échue vendredi, lue samedi non ouvré : le serveur dit `false`.
    expect(estEnRetard({ statut: 'a_faire', due_date: '2026-10-30', overdue: false }, '2026-10-31')).toBe(false)
    expect(estEnRetard({ statut: 'a_faire', due_date: '2026-10-30', overdue: true }, '2026-10-31')).toBe(true)
    expect(estEnRetard({ statut: 'fait', due_date: '2026-10-30', overdue: true }, '2026-10-31')).toBe(false)
    monterAvecUrl('/crm/relances?statut=en_retard')
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(2))
    // Le contrat sert `overdue: false` sur une touche à faire d'une date passée.
    await waitFor(() => expect(lignesVisibles()).toHaveLength(0))
  })

  it('L5S-286 tous ont la pièce Contrôle ; la pièce Équipe aux responsables seuls, sur la même lecture', async () => {
    crmApi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi'))
    const equipe = () => screen.queryByRole('button', { name: /^Équipe : .*\d+ personne/ })
    for (const responsable of [false, true]) {
      crmApi.getControleSuivi.mockClear()
      isAdminOrResponsableMock.mockReturnValue(responsable)
      mount()
      await screen.findByTestId('controle-chiffre-retard')
      expect(screen.getByTestId('suivi-controle-suivi')).toBeInTheDocument()
      expect(Boolean(equipe())).toBe(responsable)
      expect(screen.queryByTestId('relances-equipe-panel')).not.toBeInTheDocument()
      expect(crmApi.getControleSuivi.mock.calls).toEqual([[{ jours: 14 }]])
      cleanup()
    }
    crmApi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi', 'exemple_vide'))
  })
})

/* SUIVI-ÉQUIPE — le composant « Vue d'équipe » lui-même
   (`RelancesEquipePanel.jsx`), testé ICI, dans le module de test de l'écran qui
   le porte (AMET84 : aucun fichier de test neuf). Charge utile = l'exemple
   COMMITTÉ du contrat `controle_suivi` (PACT10), jamais un objet retapé à la
   main : si le serveur change de forme, l'exemple change et ces tests cassent
   tout seuls. Le mock `getControleSuivi` est partagé avec les suites de
   l'écran : chaque test le règle, et le rend à la société vide après lui. */
describe('RelancesEquipePanel (SUIVI-ÉQUIPE)', () => {
  const DONNEES_EQUIPE = exempleContrat('crm', 'controle_suivi')
  const PAR_COMMERCIAL = DONNEES_EQUIPE.par_commercial
  // Le sélecteur de période est un `Segmented` (role=radiogroup) : clic sur l'option.
  const choisirPeriode = (name) => fireEvent.click(screen.getByRole('radio', { name }))
  const ligne = (id) => screen.getByTestId(`equipe-ligne-${id}`)

  beforeEach(() => {
    crmApi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi'))
  })
  afterEach(() => {
    crmApi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi', 'exemple_vide'))
  })

  it('repliée sous la barre « Équipe », son titre n’est plus écrit une seconde fois', () => {
    render(<PieceRepliee.Provider value><RelancesEquipePanel owner="" /></PieceRepliee.Provider>)
    expect(screen.getByRole('heading', { name: /Vue d'équipe/ })).toHaveClass('sr-only')
  })

  it('appelle le contrôle sur 14 jours par défaut sans owner, puis avec la période choisie et le responsable reçu', async () => {
    const { rerender } = render(<RelancesEquipePanel owner="" />)
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledWith({ jours: 14 }))
    choisirPeriode('7 jours')
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledWith({ jours: 7 }))
    rerender(<RelancesEquipePanel owner="7" />)
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledWith({ jours: 7, owner: '7' }))
  })

  it('D3 « À temps » sous 20 cas : ni pourcentage du jour, ni celui de la période d’avant', async () => {
    crmApi.getControleSuivi.mockResolvedValue({ data: { ...DONNEES_EQUIPE, verdict: { ...DONNEES_EQUIPE.verdict, du: 19, a_temps: 15, a_temps_pct: 78.9 } } })
    render(<RelancesEquipePanel owner="" />)
    const tuile = await screen.findByTestId('equipe-tuile-a-temps')
    expect(tuile).toHaveTextContent('15 sur 19')
    expect(tuile).not.toHaveTextContent('%')
    expect(tuile).not.toHaveTextContent('période précédente')
  })

  it('les quatre tuiles et les barres rendent les chiffres SERVIS, tels quels, dans l\'ordre servi', async () => {
    render(<RelancesEquipePanel owner="" />)
    await waitFor(() => expect(screen.getByTestId('equipe-tuiles')).toBeInTheDocument())
    expect(screen.getByTestId('equipe-tuile-retard'))
      .toHaveTextContent(String(DONNEES_EQUIPE.exceptions.en_retard.total))
    expect(screen.getByTestId('equipe-tuile-a-temps')).toHaveTextContent(/85[,.]7/)
    expect(screen.getByTestId('equipe-tuile-a-temps')).toHaveTextContent(/78[,.]0/)
    expect(screen.getByTestId('equipe-tuile-reportees'))
      .toHaveTextContent(String(DONNEES_EQUIPE.verdict.reportees))
    expect(screen.getByTestId('equipe-tuile-attente'))
      .toHaveTextContent(String(DONNEES_EQUIPE.exceptions.taches_en_attente.total))

    // Une barre par ligne servie, dans l'ordre servi (le serveur trie).
    const lignes = screen.getAllByTestId(/^equipe-ligne-/)
    expect(lignes).toHaveLength(PAR_COMMERCIAL.length)
    expect(lignes.map((l) => within(l).getByRole('button').textContent))
      .toEqual(PAR_COMMERCIAL.map((c) => c.nom))

    // Segments depuis la base : le retard d'abord ; un compteur à 0 n'a pas de segment.
    const premiere = PAR_COMMERCIAL[0]
    const segments = [...lignes[0].querySelectorAll('[data-serie]')].map((s) => s.dataset.serie)
    expect(segments).toEqual(['ouvert', 'en_retard', 'a_temps', 'sautees'].filter((k) => premiere[k]))
    expect(lignes[0]).toHaveTextContent(`${premiere.en_retard_actuel} en retard`)
    expect(lignes[0]).toHaveTextContent(`${premiere.aujourdhui} aujourd'hui`)

    // La légende dit le MOT ; la frise a son tableau équivalent (ChartFrame).
    expect(screen.getByTestId('equipe-legende-commercial')).toHaveTextContent('Toujours en retard')
    expect(screen.getByTestId('equipe-legende-jours')).toHaveTextContent('Ouvertes, pas encore en retard')
    expect(screen.getByText(`Étapes dues jour par jour sur ${DONNEES_EQUIPE.periode_jours} jours`))
      .toBeInTheDocument()
  })

  it('cliquer un commercial borne la file à lui ; re-cliquer revient à toute l\'équipe', async () => {
    const onChoisirOwner = vi.fn()
    const premiere = PAR_COMMERCIAL[0]
    const { rerender } = render(<RelancesEquipePanel owner="" onChoisirOwner={onChoisirOwner} />)
    await waitFor(() => expect(ligne(premiere.id)).toBeInTheDocument())
    expect(within(ligne(premiere.id)).getByRole('button')).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(within(ligne(premiere.id)).getByRole('button'))
    expect(onChoisirOwner).toHaveBeenCalledWith(premiere.id)

    rerender(<RelancesEquipePanel owner={String(premiere.id)} onChoisirOwner={onChoisirOwner} />)
    await waitFor(() => expect(within(ligne(premiere.id)).getByRole('button'))
      .toHaveAttribute('aria-pressed', 'true'))
    fireEvent.click(within(ligne(premiere.id)).getByRole('button'))
    expect(onChoisirOwner).toHaveBeenLastCalledWith('')
  })

  it('société vide (`exemple_vide`) : le bloc le dit, aucun chiffre inventé', async () => {
    crmApi.getControleSuivi.mockResolvedValue(reponseContrat('crm', 'controle_suivi', 'exemple_vide'))
    render(<RelancesEquipePanel owner="" />)
    await waitFor(() => expect(screen.getByTestId('equipe-vide')).toBeInTheDocument())
    expect(screen.queryByTestId('equipe-tuiles')).not.toBeInTheDocument()
  })

  it('refus serveur : un message, jamais des barres vides qui mentent', async () => {
    crmApi.getControleSuivi.mockRejectedValue(new Error('500'))
    render(<RelancesEquipePanel owner="" />)
    await waitFor(() => expect(screen.getByText(/Vue d.équipe indisponible/)).toBeInTheDocument())
    expect(screen.queryByTestId('equipe-tuiles')).not.toBeInTheDocument()
  })
})

/* ============================================================================
   SUIVI-RELOAD (02/11/2026) — incident de production. La commerciale ouvrait
   WhatsApp depuis une touche, revenait cocher « Fait », et recevait un
   « problème de connexion » puis un écran SANS aucune suite : elle se
   déconnectait et se reconnectait pour retrouver sa file. Cause relevée dans
   les journaux du serveur : chaque geste — l'ouverture de WhatsApp comprise —
   relisait la PÉRIODE entière (jusqu'à 62 jours, ~1,5 Mo), la relecture
   dépassait le délai d'attente du navigateur pendant que les ouvriers du
   serveur redémarraient, et l'écran remplaçait TOUTE la liste par
   « Indisponible pour le moment. ». Les deux règles qui en sortent sont
   prouvées ici.
   ========================================================================== */
describe('RelancesSuiviPage — SUIVI-RELOAD (geste ciblé, liste jamais vidée)', () => {
  const AUJOURDHUI = () => casaISO(new Date())
  // Une touche WhatsApp À FAIRE d'aujourd'hui : le geste de la commerciale.
  const touche = () => ({
    ...ETAPES.find((e) => e.canal === 'whatsapp'),
    id: 782, due_date: AUJOURDHUI(), overdue: false, statut: 'a_faire',
    traite_le: null, traite_par_nom: null, message_ouvert_le: null,
  })
  const MESSAGE = exempleContrat('crm', 'relance_etape_message')

  beforeEach(() => {
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [touche()],
        resume: { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: MESSAGE })
    vi.spyOn(window, 'open').mockReturnValue(null)
  })

  it('deux étapes à égalité (jour, heure, rang) : un geste sur la première ne les échange pas', async () => {
    const premiere = { ...touche(), id: 782, lead: 1, lead_nom: 'Client Test A' }
    const seconde = { ...touche(), id: 783, lead: 2, lead_nom: 'Client Test B' }
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [premiere, seconde],
        resume: { a_faire: 2, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    const ouverte = { ...premiere, message_ouvert_le: new Date().toISOString() }
    crmApi.whatsappRelanceEtape.mockResolvedValue({ data: { ...MESSAGE, etape: ouverte } })
    mount()
    const noms = () => screen.getAllByTestId('relance-etape-row')
      .map((r) => r.textContent.match(/Client Test [AB]/)?.[0])
    await screen.findAllByTestId('relance-etape-row')
    expect(noms()).toEqual(['Client Test A', 'Client Test B'])

    fireEvent.click(within(screen.getAllByTestId('relance-etape-row')[0])
      .getByRole('button', { name: /WhatsApp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' }))
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(noms()).toEqual(['Client Test A', 'Client Test B'])
  })

  it('ouvrir WhatsApp ne relit AUCUNE liste : la touche à jour vient de la réponse du POST', async () => {
    const ouverte = { ...touche(), message_ouvert_le: new Date().toISOString() }
    crmApi.whatsappRelanceEtape.mockResolvedValue({ data: { ...MESSAGE, etape: ouverte } })
    mount()
    expect(await screen.findAllByTestId('relance-etape-row')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' }))
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(782))
    expect(window.open).toHaveBeenCalledWith(MESSAGE.wa_url, '_blank', 'noopener')

    // La touche a été FUSIONNÉE depuis la réponse : le panneau « Fait » dit
    // désormais que le message a été ouvert (RLC3) au lieu de demander la
    // confirmation « message non ouvert ».
    await ouvrirLaFile()
    fireEvent.click(await screen.findByRole('button', { name: /^Fait$/ }))
    expect(await screen.findByTestId('rappel-message-ouvert'))
      .toHaveTextContent(/Message ouvert à \d{2}:\d{2} depuis l/)
    expect(screen.queryByTestId('confirmer-sans-ouverture')).not.toBeInTheDocument()

    // Le geste le plus fréquent de la journée ne coûte AUCUNE lecture de
    // liste : ni la période (le montage seulement), ni même le lead.
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1)
    expect(crmApi.getRelanceEtapesDues).not.toHaveBeenCalled()
  })

  it('un rafraîchissement en échec GARDE les touches affichées, le dit, et « Réessayer » relit la période', async () => {
    // Horloge simulée, mais sur le jour réel : l'onglet du jour filtre par date.
    const jour = new Date().toISOString().slice(0, 10)
    const reussie = new Date(`${jour}T09:42:00Z`)
    // Attendue écrite, pas calculée par `Intl` « Africa/Casablanca » : une base de fuseaux ancienne
    // rend UTC+1, alors que l'écran dit l'heure GMT du Maroc depuis le 20/09/2026 (`fuseauMaroc`).
    const heureReussie = '09 h 42'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(reussie)
    crmApi.whatsappRelanceEtape.mockResolvedValue({ data: { ...MESSAGE } })
    crmApi.getRelanceEtapesDues.mockRejectedValue(new Error('Network Error'))
    mount()
    expect(await screen.findAllByTestId('relance-etape-row')).toHaveLength(1)

    // Réponse sans `etape` : on retombe sur la relecture du LEAD… qui échoue,
    // plus tard que la dernière lecture réussie.
    vi.setSystemTime(new Date(`${jour}T10:15:00Z`))
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' }))
    await waitFor(() => expect(crmApi.getRelanceEtapesDues).toHaveBeenCalled())

    // L'écran ne se vide PAS (c'était le « plus aucune suite » de l'incident)
    // et ne ment pas : il dit que la liste n'est pas rafraîchie.
    expect(await screen.findByTestId('suivi-pas-a-jour'))
      .toHaveTextContent(/Liste non rafraîchie/)
    expect(screen.getByTestId('suivi-pas-a-jour'))
      .toHaveTextContent(`Les étapes affichées sont à jour à ${heureReussie} ;`)
    expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(1)
    expect(screen.queryByText('Les étapes de la période n’ont pas pu être chargées.')).not.toBeInTheDocument()

    // « Réessayer » relit la période EN PLACE ; au succès, l'avis disparaît.
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByTestId('suivi-pas-a-jour')).not.toBeInTheDocument())
    expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(1)
    // La pièce Contrôle relit avec la file : une fois au montage, une fois après la relecture en place.
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledTimes(2))
  })

  it('un chargement de NOUVELLE fenêtre en échec reste une erreur, et « Réessayer » la recharge', async () => {
    // Les lignes de l'ancienne fenêtre ne répondent pas à la question posée
    // par le nouvel onglet : là, et là seulement, l'écran dit qu'il n'a rien.
    crmApi.getRelanceEtapesSuivi.mockRejectedValueOnce(new Error('Network Error'))
    mount()
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Les étapes de la période n’ont pas pu être chargées.')
    expect(screen.queryByTestId('suivi-pas-a-jour')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findAllByTestId('relance-etape-row')).not.toHaveLength(0)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

/* AMET84 — ces tests de `features/crm/relances/fusionSuivi.js` vivent dans le
   module de test de l’écran qui la consomme (la garde `check_test_placement`
   refuse un fichier de test NEUF hors tâche cochée).
   La fusion du « Suivi des relances », en FONCTION PURE : c'est elle qui tient
   la promesse « les compteurs restent ceux du serveur » sans relire la
   période. Testée sans écran (aucun rendu à dérouler pour une règle de
   calcul). */
describe('fusionnerLignes (SUIVI-RELOAD)', () => {
  const BORNES = { date_debut: '2026-09-01', date_fin: '2026-09-30' }
  const TODAY = '2026-09-15'
  const ligne = (p) => ({
    due_at: null, ordre: 1, statut: 'a_faire', overdue: p.due_date < TODAY, ...p,
  })
  const donnees = (results, resume) => ({ count: results.length, results, resume })

  it('une touche faite quitte « à faire » (et « en retard ») et entre dans « faites »', () => {
    const avant = donnees(
      [ligne({ id: 1, lead: 7, due_date: '2026-09-10' })],
      { a_faire: 4, en_retard: 2, fait: 1, sautee: 0, annulee: 0 },
    )
    const apres = fusionnerLignes(
      avant, new Set([1]),
      [ligne({ id: 1, lead: 7, due_date: '2026-09-10', statut: 'fait' })],
      BORNES, TODAY,
    )
    // La ligne était ouverte et échue (10/09 < 15/09) : les deux seaux baissent.
    expect(apres.resume).toEqual({ a_faire: 3, en_retard: 1, fait: 2, sautee: 0, annulee: 0 })
    expect(apres.results.map((e) => e.statut)).toEqual(['fait'])
    // Jamais de doublon d'id, et le compte suit la liste.
    expect(apres.count).toBe(1)
  })

  it('une touche reportée HORS de la fenêtre servie quitte la liste ET les compteurs', () => {
    const avant = donnees(
      [ligne({ id: 1, lead: 7, due_date: '2026-09-10' })],
      { a_faire: 1, en_retard: 1, fait: 0, sautee: 0, annulee: 0 },
    )
    const apres = fusionnerLignes(
      avant, new Set([1]),
      [ligne({ id: 1, lead: 7, due_date: '2026-10-20' })],
      BORNES, TODAY,
    )
    expect(apres.results).toEqual([])
    expect(apres.resume).toEqual({ a_faire: 0, en_retard: 0, fait: 0, sautee: 0, annulee: 0 })
  })

  it('une touche qui NAÎT se range à sa place (jour, puis heure NULLS LAST, puis ordre)', () => {
    const avant = donnees(
      [
        ligne({ id: 1, lead: 7, due_date: '2026-09-10', due_at: '2026-09-10T08:00:00Z' }),
        ligne({ id: 2, lead: 9, due_date: '2026-09-12' }),
      ],
      { a_faire: 2, en_retard: 2, fait: 0, sautee: 0, annulee: 0 },
    )
    const apres = fusionnerLignes(
      avant, new Set([1]),
      [
        ligne({ id: 1, lead: 7, due_date: '2026-09-10', due_at: '2026-09-10T08:00:00Z', statut: 'fait' }),
        ligne({ id: 3, lead: 7, due_date: '2026-09-10', due_at: '2026-09-10T07:00:00Z' }),
      ],
      BORNES, TODAY,
    )
    // 3 (07:00) avant 1 (08:00), tous deux avant la journée du 12.
    expect(apres.results.map((e) => e.id)).toEqual([3, 1, 2])
    expect(apres.resume).toEqual({ a_faire: 2, en_retard: 2, fait: 1, sautee: 0, annulee: 0 })
  })

  it('la fiche d’exemple n’entre dans aucun compteur, ni avant ni après un geste', () => {
    const exemple = ligne({ id: 9, lead: 3, due_date: '2026-09-10', exemple: true })
    const resume = { a_faire: 1, en_retard: 1, fait: 0, sautee: 0, annulee: 0 }
    const avant = donnees([exemple, ligne({ id: 1, lead: 7, due_date: '2026-09-10' })], resume)
    const apres = fusionnerLignes(
      avant, new Set([9]), [{ ...exemple, statut: 'fait', overdue: false }], BORNES, TODAY)
    expect(apres.resume).toEqual(resume)
    expect(apres.count).toBe(1)
    expect(apres.results).toHaveLength(2)
  })

  it('un compteur ne descend jamais sous zéro, et une liste absente est rendue telle quelle', () => {
    const avant = donnees(
      [ligne({ id: 1, lead: 7, due_date: '2026-09-10' })],
      { a_faire: 0, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
    )
    const apres = fusionnerLignes(avant, new Set([1]), [], BORNES, TODAY)
    expect(apres.resume.a_faire).toBe(0)
    expect(fusionnerLignes(null, new Set([1]), [], BORNES, TODAY)).toBeNull()
  })
})

// ── PEM48 — la page hôte passe axe (onglets reliés, tableaux au clavier) ────
describe('RelancesSuiviPage — accessibilité (PEM48)', () => {
  afterEach(() => { delete crmApi.getMesureCadence })

  it('l’onglet choisi désigne un panneau présent et les tableaux larges se font défiler au clavier', async () => {
    crmApi.getMesureCadence = vi.fn().mockResolvedValue(reponseContrat('crm', 'mesure_cadence'))
    const { container } = mount()
    await screen.findByTestId('mesure-par-segment')
    for (const nom of [screen.getAllByRole('tab')[0].textContent, '7 derniers jours']) {
      activerOnglet(nom)
      const onglet = screen.getByRole('tab', { selected: true })
      expect(document.getElementById(onglet.getAttribute('aria-controls'))).not.toBeNull()
    }
    const enveloppes = container.querySelectorAll('.overflow-x-auto')
    expect(enveloppes).toHaveLength(2)
    for (const enveloppe of enveloppes) {
      expect(enveloppe.getAttribute('tabindex')).toBe('0')
      expect(enveloppe.getAttribute('aria-label')).toBeTruthy()
    }
  })
})

// ── PEM28 — « Ma prise en main » à côté de la file (maquette Main) ───────────
describe('RelancesSuiviPage (PEM28 — prise en main)', () => {
  const MOI = '/onboarding/prise-en-main/moi/'
  const carte = () => screen.queryByRole('complementary', { name: 'Ma prise en main' })
  const aujourdhui = casaISO(new Date())
  const ligne = (id, lead, plus) => ({ ...ETAPES[0], id, lead, due_date: aujourdhui, statut: 'a_faire', overdue: false, ...plus })
  const file = () => ({ data: { ...DONNEES, results: [ligne(1, 10), ligne(2, 11), ligne(3, 12, { exemple: true })] } })
  let lecture
  let post
  const servir = (reponse) => {
    lecture = vi.spyOn(api, 'get').mockImplementation((url) => (url === MOI
      ? reponse() : Promise.reject(new Error(url))))
    post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  }
  beforeEach(() => { sessionStorage.clear(); crmApi.getRelanceEtapesSuivi.mockResolvedValue(file()) })
  // Démonter d'abord : une relecture tardive ne doit pas retomber sur le vrai `api.get` rendu.
  afterEach(() => { cleanup(); lecture.mockRestore(); post.mockRestore() })

  it('ouvrir la file par le menu ou l’adresse coche le geste : une écriture, puis une relecture', async () => {
    window.dispatchEvent(new Event('taqinor:auth-logout')) // une nouvelle session
    const aFaire = JSON.parse(JSON.stringify(moi.exemple))
    Object.assign(aFaire.paliers[0].gestes[0], { etat: 'a_faire', fait_le: null })
    expect(aFaire.paliers[0].gestes[0].cle).toBe('ouvrir_file_du_jour')
    servir(() => Promise.resolve({ data: aFaire }))
    const ouvertures = () => post.mock.calls.filter(([url]) => url.endsWith('/ouvertures/'))
    const lectures = () => lecture.mock.calls.filter(([url]) => url === MOI)
    const { unmount } = mount()
    await waitFor(() => expect(lectures()).toHaveLength(2))
    expect(ouvertures()).toEqual([[
      '/onboarding/prise-en-main/ouvertures/', { cle: 'ouvrir_file_du_jour' }, { suppressErrorToast: true }]])
    unmount()
    mount()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    await new Promise((r) => setTimeout(r, 100))
    expect(ouvertures()).toHaveLength(1)
  })

  it.each([
    ['sa ligne est à venir : « 7 prochains jours » s’ouvre et la montre', true],
    ['aucune ligne à venir : la fiche d’exemple prend le relais', false],
  ])('A3-09, %s', async (_cas, aVenir) => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    crmApi.getRelanceEtapesSuivi.mockImplementation(({ date_debut }) => Promise.resolve({ data: {
      ...DONNEES,
      results: date_debut > aujourdhui && aVenir ? [ligne(3, 12, { exemple: true })] : [],
    } }))
    crmApi.aToucheExempleAFaire.mockImplementation(({ date_debut }) =>
      Promise.resolve(date_debut > aujourdhui && aVenir))
    mount()
    await screen.findByText('Aucune étape sur cette période.')
    const detail = { montrer: vi.fn(), sinon: vi.fn() }
    const demande = new CustomEvent('relances:montrer-exemple', { cancelable: true, detail })
    expect(window.dispatchEvent(demande)).toBe(false)
    await waitFor(() => expect(aVenir ? detail.montrer : detail.sinon).toHaveBeenCalled())
    expect(screen.getByRole('tab', { name: '7 prochains jours' })).toHaveAttribute('aria-selected', String(aVenir))
    // Ouverte d’emblée, la ligne porte son panneau : on compte les lignes de la file.
    if (aVenir) await waitFor(() => expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(1))
  })

  it('la ligne d’exemple à faire est ouverte d’emblée : tous les repères de ses gestes, sans un clic ; les autres restent repliées', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    const appel = { canal: 'appel', est_tache: false, cle: 'appel_ouverture', lead_telephone: '+212600000000' }
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [
      ligne(1, 10, appel), ligne(3, 12, { ...appel, exemple: true })] } })
    mount()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    const [exemple, vraie] = lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))
    for (const ancre of ['geste-noter-appel', 'geste-envoyer-whatsapp', 'geste-fixer-rappel']) {
      const reperes = document.querySelectorAll(`[data-aide="${ancre}"]`)
      expect(reperes).toHaveLength(1)
      expect(exemple).toContainElement(reperes[0])
      expect(reperes[0]).toBeEnabled()
    }
    expect(exemple).toHaveAttribute('data-ouverte', 'oui')
    expect(vraie).not.toHaveAttribute('data-ouverte')
    expect(vraie.querySelector('[data-dessous]')).toBeNull()
  })

  it('K20 — « Appel noté » : la ligne d’exemple faite garde WhatsApp tant que le geste reste à faire', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [
      ligne(1, 10), ligne(3, 12, { exemple: true, statut: 'fait', lead_telephone: '+212600000000' })] } })
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    try {
      mount()
      await screen.findByRole('complementary', { name: 'Ma prise en main' })
      const [exemple, vraie] = lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))
      const bouton = within(exemple).getByRole('button', { name: 'WhatsApp' })
      expect(bouton).toHaveAttribute('data-aide', 'geste-envoyer-whatsapp')
      // Jamais un vrai client : sa ligne ne porte aucun repère.
      expect(vraie.querySelector('[data-aide]')).toBeNull()
      await waitFor(() => expect(crmApi.getMessagePremiereTouche).toHaveBeenCalledWith(12))
      fireEvent.click(bouton)
      expect(ouvrir).toHaveBeenCalledWith('https://wa.me/212600000000?text=Bonjour', '_blank', 'noopener')
      expect(post).toHaveBeenCalledWith('/crm/leads/12/whatsapp-ouvert/', undefined, { suppressErrorToast: true })
    } finally { ouvrir.mockRestore() }
  })

  it('la fiche d’exemple est la première ligne et n’entre pas dans le compte', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    mount()
    expect(await screen.findByText('2 leads dans votre file, plus votre fiche d’exemple.')).toBeInTheDocument()
    const premier = screen.getAllByRole('heading', { level: 3 }).find((h) => !h.closest('aside'))
    expect(premier).toHaveTextContent('Exemple')
    // La pastille « Exemple » est sur SA ligne, et sur elle seule.
    const [exemple, ...vraies] = lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))
    expect(within(exemple).getByText('Exemple', { exact: true })).toBeInTheDocument()
    vraies.forEach((l) => expect(within(l).queryByText('Exemple', { exact: true })).toBeNull())
    expect(carte()).toBeInTheDocument()
    expect(lecture).toHaveBeenCalledWith(MOI, { suppressErrorToast: true })
  })

  it('une lecture au montage, une copie, aucune relecture sans cause', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    let copies = 0
    const compter = () => { copies += 1 }
    window.addEventListener('priseEnMain:copie', compter)
    try {
      mount()
      await screen.findByRole('complementary', { name: 'Ma prise en main' })
      await new Promise((r) => setTimeout(r, 100))
    } finally { window.removeEventListener('priseEnMain:copie', compter) }
    expect(lecture.mock.calls.filter(([url]) => url === MOI)).toHaveLength(1)
    // La lecture range sa copie (une fois par couche, au plus deux) : au-delà, c'est une boucle.
    expect(copies).toBeLessThanOrEqual(2)
  })

  it('Z10 N-02 — un geste fait dans la file relit la carte sur place, sans rechargement', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: ligne(1, 10, { statut: 'sautee' }) })
    const lectures = () => lecture.mock.calls.filter(([url]) => url === MOI)
    mount()
    await screen.findByRole('complementary', { name: 'Ma prise en main' })
    expect(lectures()).toHaveLength(1)
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: /Sauter/ })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(lectures()).toHaveLength(2))
  })

  it('sans accord, aucun changement (ni à l’échec de la route)', async () => {
    const rendus = []
    for (const reponse of [
      () => new Promise(() => {}), // l'écran d'aujourd'hui : rien n'est encore répondu
      () => Promise.resolve({ data: moi.exemple_non_accorde }),
      () => Promise.reject(new Error('500')),
    ]) {
      servir(reponse)
      const { container, unmount } = mount()
      await screen.findAllByTestId('relance-etape-row')
      await waitFor(() => expect(lecture).toHaveBeenCalledWith(MOI, { suppressErrorToast: true }))
      await new Promise((r) => setTimeout(r, 0))
      expect(carte()).not.toBeInTheDocument()
      expect(post).not.toHaveBeenCalled()
      // Les identifiants générés par React changent d'un montage à l'autre.
      rendus.push(container.innerHTML.replace(/(id|aria-controls|aria-labelledby)="[^"]*"/g, ''))
      unmount()
      lecture.mockRestore()
    }
    expect(rendus[1]).toBe(rendus[0])
    expect(rendus[2]).toBe(rendus[0])
  })

  it('fonction éteinte pour la société : aucune lecture, même écran que sans accord', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    authSuivi.modulesDesactives = ['prise_en_main']
    try {
      mount()
      await screen.findAllByTestId('relance-etape-row')
      await new Promise((r) => setTimeout(r, 0))
      expect(lecture.mock.calls.filter(([url]) => url === MOI)).toEqual([])
      expect(carte()).not.toBeInTheDocument()
      expect(screen.queryByText(/plus votre fiche d’exemple/)).toBeNull()
    } finally { authSuivi.modulesDesactives = [] }
  })

  it('le geste suivant s’ouvre sans son repère à l’écran, « Plus tard » replie', async () => {
    // K23 — le repère du geste suivant n'existe pas à l'écran (ancre retirée ou renommée) :
    // même réponse que l'échantillon, seule l'ancre de ce geste est remplacée.
    const sansRepere = JSON.parse(JSON.stringify(moi.exemple))
    sansRepere.paliers.flatMap((p) => p.gestes).find((g) => g.cle === sansRepere.geste_suivant).ancre = 'geste-repere-retire'
    servir(() => Promise.resolve({ data: sansRepere }))
    mount()
    const prise = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    const suivant = sansRepere.paliers.flatMap((p) => p.gestes).find((g) => g.cle === sansRepere.geste_suivant)
    expect(document.querySelector(`[data-aide="${suivant.ancre}"]`)).toBeNull()
    fireEvent.click(within(prise).getByRole('link', { name: suivant.titre }))
    expect(post).toHaveBeenCalledWith('/onboarding/prise-en-main/ouvertures/', { cle: suivant.cle }, { suppressErrorToast: true })
    expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(3)
    fireEvent.click(within(prise).getByRole('button', { name: 'Plus tard' }))
    expect(post).toHaveBeenCalledWith('/onboarding/prise-en-main/plus-tard/', undefined, { suppressErrorToast: true })
  })

  it('A2-02 — une seule action dorée : la carte au repos, la réponse d’une ligne quand elle est ouverte', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    const { container } = mount()
    const prise = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    const dores = () => [...container.querySelectorAll('button, a')]
      .filter((n) => /(^| )(bg-primary|bg-\[#e2b54a\])( |$)/.test(n.className))
    await waitFor(() => expect(dores()).toHaveLength(1))
    expect(prise).toContainElement(dores()[0])
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: /Sauter/ })[0])
    expect(dores()).toEqual([screen.getByRole('button', { name: 'Confirmer' })])
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(dores()).toHaveLength(1)
    expect(prise).toContainElement(dores()[0])
  })

  it('les repères vont à la ligne d’exemple, même sans numéro, jamais à un vrai client joignable', async () => {
    const tel = { canal: 'appel', lead_telephone: '+212600000001' }
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES,
      results: [ligne(1, 10, tel), ligne(2, 11, tel), ligne(3, 12, { exemple: true, canal: 'appel', lead_telephone: '' })] } })
    servir(() => Promise.resolve({ data: moi.exemple }))
    mount()
    const repere = await waitFor(() => {
      const el = document.querySelector('[data-aide="geste-noter-appel"]')
      expect(el).not.toBeNull()
      return el
    })
    expect(document.querySelectorAll('[data-aide="geste-noter-appel"]')).toHaveLength(1)
    expect(repere.closest('li')).not.toBeNull()
    expect(within(repere.closest('li')).queryByText('Exemple')).not.toBeNull()
  })

  it('sans ligne d’exemple à l’écran, aucun vrai client ne porte de repère tant qu’elle s’exerce', async () => {
    const tel = { canal: 'appel', lead_telephone: '+212600000001' }
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [ligne(1, 10, tel), ligne(2, 11, tel)] } })
    servir(() => Promise.resolve({ data: moi.exemple }))
    mount()
    await waitFor(() => expect(carte()).not.toBeNull())
    expect(document.querySelector('[data-aide="geste-noter-appel"]')).toBeNull()
  })

  it('la croix la retire pour la session', async () => {
    servir(() => Promise.resolve({ data: moi.exemple }))
    const { unmount } = mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Fermer la prise en main' }))
    expect(carte()).not.toBeInTheDocument()
    unmount()
    mount()
    await screen.findByText('2 leads dans votre file, plus votre fiche d’exemple.')
    expect(carte()).not.toBeInTheDocument()
  })

  it('la fiche d’exemple se retire en un geste confirmé dans la ligne, jamais une vraie fiche', async () => {
    const fiche = {
      lead: 12, client: 4, etape: 3, nom: 'Exemple (votre fiche d’essai)',
      telephone: '+212600000000', avis: null,
    }
    lecture = vi.spyOn(api, 'get').mockImplementation((url) => Promise.resolve(
      { data: url === MOI ? moi.exemple : { fiche } }))
    post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
    const suppression = vi.spyOn(api, 'delete')
      .mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Retrait refusé par le serveur.' } } })
      .mockResolvedValue({})
    mount()
    const retirer = await screen.findByRole('button', { name: 'Retirer la fiche d’exemple' })
    expect(screen.getAllByRole('button', { name: 'Retirer la fiche d’exemple' })).toHaveLength(1)
    fireEvent.click(retirer)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(suppression).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Oui, la retirer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Retrait refusé par le serveur.')
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [ligne(1, 10), ligne(2, 11)] } })
    fireEvent.click(screen.getByRole('button', { name: 'Oui, la retirer' }))
    expect(await screen.findByText('Votre fiche d’exemple est retirée')).toBeInTheDocument()
    expect(suppression).toHaveBeenCalledWith('/crm/fiche-exemple/', { suppressErrorToast: true })
    await waitFor(() => expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(2))
    suppression.mockRestore()
  })
})

/* La LIGNE dans le suivi : ce qu'elle dit, les gestes offerts, le corps exact de
   chaque appel d'API, pour un appel, un message, une tâche, une étape faite
   aujourd'hui et une étape future. */

const ligneV2 = exempleContrat('crm', 'relance_etape_v2').results
const TACHE_V2 = exempleContrat('crm', 'relance_etape_v2', 'exemple_generique')
  .results.find((e) => e.est_tache)
const APERCU_SUIVI = exempleContrat('crm', 'relance_etape_message')
const FAUX_NUMERO = '+212600000000'
const AUJOURDHUI = casaISO(new Date())
const DU_JOUR = { due_date: AUJOURDHUI, due_at: `${AUJOURDHUI}T09:00:00Z`, overdue: false }

const APPEL_J = { ...ligneV2[0], ...DU_JOUR }
const MESSAGE_J = {
  ...ligneV2[1], ...DU_JOUR, lead_telephone: FAUX_NUMERO, lead_whatsapp: FAUX_NUMERO,
}
const TACHE_J = { ...TACHE_V2, ...DU_JOUR }
const FAITE = {
  ...ETAPES[0], ...DU_JOUR, id: 9001, lead: 9001, lead_nom: 'Client Test Fait',
  statut: 'fait', traite_le: new Date().toISOString(),
}
const DEMAIN = decalerJours(AUJOURDHUI, 1)
const FUTURE = {
  ...ligneV2[0], id: 9002, lead: 9002, lead_nom: 'Client Test Futur', overdue: false,
  due_date: DEMAIN, due_at: `${DEMAIN}T09:00:00Z`,
}
const TOUTES = [APPEL_J, MESSAGE_J, TACHE_J, FAITE, FUTURE]

const rangee = (etape) => ouvrirLigne(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))
  .find((r) => r.textContent.includes(etape.lead_nom)))
// « Arrêter » est rangé sous « ⋯ » ; une étape close garde ses contrôles DANS sa ligne (L5S-280).
const controles = (etape) => {
  const li = rangee(etape)
  const plus = li.querySelector('.cs-plus__bouton')
  if (!plus) return li.querySelector('.cs-ligne__rang > [data-testid="cad50-controls"]')
  if (plus.getAttribute('aria-expanded') === 'false') fireEvent.click(plus)
  return li.querySelector('.cs-plus__menu')
}
const cliquer = (etape, nom) => fireEvent.click(within(rangee(etape)).getByRole('button', { name: nom }))
const choisir = (nom) => fireEvent.click(screen.getByRole('button', { name: nom }))
const colonnes = (etape) => [...rangee(etape).querySelectorAll('.cs-ligne__gestes > [data-code]')].map((b) => b.textContent.trim())
const gestes = (etape) => within(rangee(etape).querySelector('[data-dessous]')).queryAllByRole('button')
  .filter((b) => !b.textContent.includes(etape.lead_nom))
  .map((b) => b.textContent.trim())
const lecturesPeriode = () => crmApi.getRelanceEtapesSuivi.mock.calls.length

async function ouvrirSuivi() {
  crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: TOUTES } })
  // La relecture du seul lead reste en attente : ce qui change à l'écran vient
  // alors de la seule réponse du geste.
  crmApi.getRelanceEtapesDues.mockImplementation(() => new Promise(() => {}))
  crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: {} })
  crmApi.marquerRelanceEtapeSautee.mockResolvedValue({ data: {} })
  crmApi.reporterRelanceEtape.mockResolvedValue({ data: {} })
  crmApi.annulerRelanceEtape.mockResolvedValue({ data: {} })
  crmApi.arreterCadence.mockResolvedValue({ data: {} })
  crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: APERCU_SUIVI })
  crmApi.whatsappRelanceEtape.mockResolvedValue({ data: {} })
  mount()
  await waitFor(() => expect(screen.getAllByTestId('relance-etape-row').length).toBeGreaterThan(0))
}

describe('la ligne dans le suivi — ce qui se lit et les gestes offerts', () => {
  it.each([
    ['un appel', APPEL_J, 'Appel'],
    ['un message', MESSAGE_J, 'WhatsApp'],
    ['une tâche', TACHE_J, 'Appel'],
    ['une étape faite aujourd’hui', FAITE, 'WhatsApp'],
  ])('%s montre le nom, le libellé, le canal et la marque de tâche', async (_, etape, canal) => {
    await ouvrirSuivi()
    const l = within(rangee(etape))
    expect(rangee(etape)).toHaveTextContent(etape.lead_nom)
    expect(rangee(etape)).toHaveTextContent(etape.libelle)
    expect(l.getByTestId('badge-famille').textContent).not.toBe('')
    expect(l.getAllByText(canal).length).toBeGreaterThan(0)
    expect(l.queryByTestId('badge-tache') !== null).toBe(Boolean(etape.est_tache))
  })

  it('un appel', async () => {
    await ouvrirSuivi()
    expect(colonnes(APPEL_J)).toEqual(['Appeler', 'Pas joint', 'Il a répondu', 'Reporter'])
    expect(gestes(APPEL_J)).toEqual(['Script d’appel', 'WhatsApp', 'Pièce reçue', 'Sauter', 'Fait'])
    expect(within(controles(APPEL_J)).getByRole('button', { name: 'Arrêter le suivi' })).toBeInTheDocument()
  })

  it('un message', async () => {
    await ouvrirSuivi()
    expect(gestes(MESSAGE_J)).toEqual(['Proposer la visiteSemez la visite', 'Appeler', 'Sauter', 'Fait'])
  })

  it('constat : une tâche n\'offre pas « Sauter »', async () => {
    await ouvrirSuivi()
    expect(gestes(TACHE_J)).toEqual(['Appeler', 'WhatsApp', 'Fait'])
  })

  it('constat : une étape faite aujourd\'hui offre « Annuler » mais pas « Arrêter la cadence »', async () => {
    await ouvrirSuivi()
    expect(gestes(FAITE)).toEqual([])
    const bloc = within(controles(FAITE))
    expect(bloc.getByRole('button', { name: 'Annuler' })).toBeInTheDocument()
    expect(bloc.queryByRole('button', { name: 'Arrêter le suivi' })).toBeNull()
  })

  it('une étape future : ni « Fait » ni « Sauter »', async () => {
    await ouvrirSuivi()
    activerOnglet('Demain')
    await waitFor(() => expect(rangee(FUTURE)).toBeDefined())
    expect(colonnes(FUTURE)).toEqual(['Appeler', 'Reporter'])
    expect(gestes(FUTURE)).toEqual(['Script d’appel', 'WhatsApp', 'Pièce reçue'])
    expect(within(rangee(FUTURE)).getByTestId('touche-en-avance')).toBeInTheDocument()
  })
})

describe('la ligne dans le suivi — corps exact de chaque geste', () => {
  it('L5S-189 « Pas sur WhatsApp » ne propose jamais Perdu, même après la case cochée sur « Numéro invalide »', async () => {
    crmApi.getMotifsPerte.mockResolvedValue({ data: [{ id: 2, nom: 'Numéro invalide', archived: false, est_junk: true }] })
    const ouvert = { ...MESSAGE_J, message_ouvert_le: `${AUJOURDHUI}T08:00:00Z` }
    TOUTES[1] = ouvert
    try {
      await ouvrirSuivi()
      cliquer(ouvert, 'Fait')
      choisir('Autre réponse')
      choisir('Numéro invalide')
      fireEvent.click(await screen.findByRole('checkbox', { name: /Marquer le lead perdu/ }))
      choisir('Pas sur WhatsApp')
      const l = within(rangee(ouvert))
      expect(l.queryByRole('checkbox', { name: /perdu/i })).toBeNull()
      expect(l.queryByTestId('proposition-perdu-junk')).toBeNull()
      expect(l.queryByTestId('motif-perte')).toBeNull()
      expect(l.queryAllByRole('button', { name: /perdu|classer la fiche/i })).toEqual([])
      choisir('Confirmer')
      await waitFor(() => expect(crmApi.marquerRelanceEtapeFait.mock.calls)
        .toEqual([[ouvert.id, { outcome: 'non_joint', note: 'Pas sur WhatsApp' }]]))
    } finally {
      TOUTES[1] = MESSAGE_J
    }
  })

  it.each([
    ['un appel', APPEL_J, 'Client joint', false, { outcome: 'joint' }],
    ['un message déjà ouvert depuis l’ERP', MESSAGE_J, 'Le client a répondu', false, { outcome: 'joint' }],
    ['une tâche', TACHE_J, 'Le client revient — reprendre', false, {}],
  ])('« Fait » sur %s', async (_, etape, reponseClient, __, corps) => {
    await ouvrirSuivi()
    cliquer(etape, 'Fait')
    choisir(reponseClient)
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeFait).toHaveBeenCalledWith(etape.id, corps))
  })

  it.each([
    ['un appel', APPEL_J],
    ['un message', MESSAGE_J],
  ])('« Sauter » sur %s', async (_, etape) => {
    await ouvrirSuivi()
    cliquer(etape, 'Sauter')
    choisir('Confirmer')
    await waitFor(() => expect(crmApi.marquerRelanceEtapeSautee).toHaveBeenCalledWith(etape.id, ''))
  })

  it.each([
    ['un appel', APPEL_J, null],
    ['un message', MESSAGE_J, null],
    ['une tâche', TACHE_J, null],
    ['une étape future', FUTURE, 'Demain'],
  ])('« Reporter » sur %s', async (_, etape, onglet) => {
    await ouvrirSuivi()
    if (onglet) {
      activerOnglet(onglet)
      await waitFor(() => expect(rangee(etape)).toBeDefined())
    }
    const date = decalerJours(AUJOURDHUI, 2)
    cliquer(etape, 'Reporter')
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: date } })
    choisir('Reporter à cette date')
    await waitFor(() => expect(crmApi.reporterRelanceEtape)
      .toHaveBeenCalledWith(etape.id, { rappel_le: date, rappel_heure: '11:00' }))
  })

  it.each([
    ['un appel', APPEL_J],
    ['un message', MESSAGE_J],
    ['une tâche', TACHE_J],
  ])('ouvrir WhatsApp sur %s', async (_, etape) => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    await ouvrirSuivi()
    cliquer(etape, 'WhatsApp')
    await waitFor(() => expect(crmApi.getRelanceEtapeMessage).toHaveBeenCalledWith(etape.id))
    const envoyer = await screen.findByRole('button', { name: 'Ouvrir WhatsApp' })
    await waitFor(() => expect(envoyer).toBeEnabled())
    fireEvent.click(envoyer)
    await waitFor(() => expect(crmApi.whatsappRelanceEtape).toHaveBeenCalledWith(etape.id))
    expect(ouvrir).toHaveBeenCalledWith(APERCU_SUIVI.wa_url, '_blank', 'noopener')
    ouvrir.mockRestore()
  })

  // E1, N7 — les jours viennent de la racine de la réponse ; la date dite est celle que le serveur rend.
  const reporterDemain = async (reponse) => {
    const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    const plage = { debut: '00:00', fin: '23:59', pause: null }
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [ligneE1], jours_ouvres: [{ date, appel: plage, message: plage }] } })
    crmApi.reporterRelanceEtape.mockImplementationOnce(reponse)
    mount()
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: 'Reporter' })[0])
    const p = within(await screen.findByTestId('panneau-reporter'))
    fireEvent.click(within(p.getByRole('group', { name: 'Jour' })).getAllByRole('button')[0])
    await waitFor(() => expect(crmApi.reporterRelanceEtape).toHaveBeenCalled())
  }
  const ligneE1 = { ...ETAPES[0], id: 951, statut: 'a_faire', due_date: casaISO(new Date()), overdue: false }

  it('L5S-185 une veille de plus d’un mois : « Dernier geste » dit que le suivi est arrêté et un réveil daté', async () => {
    const plage = { debut: '00:00', fin: '23:59', pause: null }
    const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [ligneE1], jours_ouvres: [{ date, appel: plage, message: plage }] } })
    crmApi.reporterRelanceEtape.mockResolvedValueOnce({ data: { ...ligneE1, cadence: 'reveil', due_date: '2099-01-05', due_at: '2099-01-05T09:00:00Z' } })
    mount()
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: 'Reporter' })[0])
    const p = within(await screen.findByTestId('panneau-reporter'))
    fireEvent.click(p.getByRole('button', { name: /Mettre en veille/ }))
    fireEvent.click(within(p.getByRole('group', { name: 'Jour' })).getAllByRole('button')[0])
    expect(await screen.findByTestId('bandeau-geste')).toHaveTextContent('le suivi est arrêté et un réveil est daté')
  })

  it('E1 « Reporter » : « Dernier geste » dit la date rendue par le serveur, pas celle qui a été choisie', async () => {
    await reporterDemain(() => Promise.resolve({ data: { ...ligneE1, due_date: '2099-01-05', due_at: '2099-01-05T09:00:00Z' } }))
    expect(await screen.findByTestId('bandeau-geste')).toHaveTextContent(/lundi 5/)
  })

  const dit = 'Le dimanche est fermé : choisissez un jour travaillé.'
  it.each([[{ due_at: dit }], [{ rappel_le: dit, due_at: dit }]])('E1 un report refusé (409, %o) se lit une fois sous le champ, le panneau reste ouvert', async (erreurs) => {
    await reporterDemain(() => Promise.reject({ response: { status: 409, data: { erreurs } } }))
    expect(await screen.findByTestId('refus-report')).toHaveTextContent(`« Reporter au » : ${dit}`)
    expect(screen.getByTestId('refus-report').textContent.split(dit)).toHaveLength(2)
    expect(screen.queryByTestId('bandeau-geste')).toBeNull()
  })

  it('« Annuler » sur une étape faite aujourd\'hui', async () => {
    await ouvrirSuivi()
    fireEvent.click(within(controles(FAITE)).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(crmApi.annulerRelanceEtape).toHaveBeenCalledWith(FAITE.id))
  })

  it('« Arrêter la cadence » envoie le lead et le motif', async () => {
    await ouvrirSuivi()
    const bloc = within(controles(APPEL_J))
    fireEvent.click(bloc.getByRole('button', { name: 'Arrêter le suivi' }))
    fireEvent.change(screen.getByTestId('cad50-arreter-motif'), { target: { value: 'Client injoignable' } })
    fireEvent.click(bloc.getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(crmApi.arreterCadence)
      .toHaveBeenCalledWith(APPEL_J.lead, { motif: 'Client injoignable' }))
  })
})

describe('la ligne dans le suivi — la pièce Contrôle se relit après un geste', () => {
  async function ouvrirEnRoleNormal() {
    isAdminOrResponsableMock.mockReturnValue(false)
    await ouvrirSuivi()
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledTimes(1))
  }

  it.each([
    ['« Fait »', () => { cliquer(APPEL_J, 'Fait'); choisir('Client joint'); choisir('Confirmer') }],
    ['« Sauter »', () => { cliquer(APPEL_J, 'Sauter'); choisir('Confirmer') }],
    ['« Reporter »', () => {
      cliquer(APPEL_J, 'Reporter')
      fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: DEMAIN } })
      choisir('Reporter à cette date')
    }],
    ['« Annuler »', () => {
      fireEvent.click(within(controles(FAITE)).getByRole('button', { name: 'Annuler' }))
    }],
    ['« Arrêter »', () => {
      const bloc = within(controles(APPEL_J))
      fireEvent.click(bloc.getByRole('button', { name: 'Arrêter le suivi' }))
      fireEvent.change(screen.getByTestId('cad50-arreter-motif'), { target: { value: 'Client injoignable' } })
      fireEvent.click(bloc.getByRole('button', { name: 'Confirmer' }))
    }],
  ])('après %s réussi, le contrôle est relu', async (_, geste) => {
    await ouvrirEnRoleNormal()
    geste()
    await waitFor(() => expect(crmApi.getControleSuivi).toHaveBeenCalledTimes(2))
  })
})

describe('la ligne dans le suivi — un seul titre « Contrôle » sous 1280 px', () => {
  it('bloc déplié : le bouton porte le titre visible, celui de la pièce reste pour le lecteur d’écran seul', async () => {
    isAdminOrResponsableMock.mockReturnValue(false)
    await ouvrirSuivi()
    const bascule = screen.getByRole('button', { name: /^Contrôle/, expanded: false })
    fireEvent.click(bascule)
    expect(bascule).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('heading', { name: 'Contrôle du suivi' })).toHaveClass('sr-only')
  })
})

describe('la ligne dans le suivi — la réponse du geste remplace la ligne', () => {
  const faite = (etape) => ({
    ...etape, statut: 'fait', statut_libelle: 'Fait',
    traite_le: new Date().toISOString(), traite_par_nom: 'la commerciale',
  })

  it('« Fait » : la ligne dit « Fait » sans relire la période', async () => {
    await ouvrirSuivi()
    crmApi.marquerRelanceEtapeFait.mockResolvedValue({ data: faite(APPEL_J) })
    const avant = lecturesPeriode()
    cliquer(APPEL_J, 'Fait')
    choisir('Client joint')
    choisir('Confirmer')
    await waitFor(() => expect(rangee(APPEL_J)).toHaveTextContent('la commerciale'))
    expect(within(rangee(APPEL_J)).queryByRole('button', { name: 'Fait' })).toBeNull()
    expect(lecturesPeriode()).toBe(avant)
  })

  it('« Annuler » : la ligne redevient à faire sans relire la période', async () => {
    await ouvrirSuivi()
    crmApi.annulerRelanceEtape.mockResolvedValue({
      data: { ...FAITE, statut: 'a_faire', statut_libelle: 'À faire', traite_le: null },
    })
    const avant = lecturesPeriode()
    fireEvent.click(within(controles(FAITE)).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(within(rangee(FAITE)).getByRole('button', { name: 'Fait' })).toBeInTheDocument())
    expect(lecturesPeriode()).toBe(avant)
  })
})

// ── Le « aujourd'hui » du suivi autour de minuit (Casablanca) ───────────────
describe('RelancesSuiviPage — le jour lu autour de minuit à Casablanca', () => {
  afterEach(() => { vi.useRealTimers() })

  it.each([
    ['hiver, 23 h 30', '2026-01-14T22:30:00Z', '2026-01-14', '2026-01-15'],
    ['hiver, 0 h 30', '2026-01-14T23:30:00Z', '2026-01-15', '2026-01-16'],
    ['été, 23 h 30', '2026-08-03T22:30:00Z', '2026-08-03', '2026-08-04'],
    ['été, 0 h 30', '2026-08-03T23:30:00Z', '2026-08-04', '2026-08-05'],
  ])('%s : les bornes envoyées partent de ce jour-là', async (_, instant, jour, lendemain) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))
    mount()
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledWith(
      expect.objectContaining({ date_fin: jour })))
    activerOnglet('Demain')
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledWith(
      expect.objectContaining({ date_debut: lendemain, date_fin: lendemain })))
  })
})

// ── Le titre d'un jour, lu juste avant et juste après minuit ────────────────
describe('RelancesSuiviPage — le titre du jour autour de minuit à Casablanca', () => {
  afterEach(() => { vi.useRealTimers() })

  it.each([
    ['hiver, 23 h 30', '2026-01-14T22:30:00Z', '2026-01-14', 'mercredi 14 janvier'],
    ['hiver, 0 h 30', '2026-01-14T23:30:00Z', '2026-01-15', 'jeudi 15 janvier'],
    ['été, 23 h 30', '2026-07-14T22:30:00Z', '2026-07-14', 'mardi 14 juillet'],
    ['été, 0 h 30', '2026-07-14T23:30:00Z', '2026-07-15', 'mercredi 15 juillet'],
  ])('%s : le groupe du jour s’intitule comme ce jour', async (_, instant, jour, titre) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(instant))
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [{ ...ETAPES[0], id: 993, due_date: jour, statut: 'a_faire', overdue: false }],
        resume: { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    mount()
    expect(await screen.findByRole('heading', { level: 3, name: titre })).toBeInTheDocument()
  })
})

// ── Les libellés de canal de la mesure et les périodes de l'équipe ──────────
describe('RelancesSuiviPage — libellés de canal et de période', () => {
  afterEach(() => { delete crmApi.getMesureCadence })

  it('le tableau « Taux de joint » nomme chaque canal, et garde la clé inconnue telle quelle', async () => {
    const reponse = reponseContrat('crm', 'mesure_cadence')
    const base = reponse.data.taux_joint_par_creneau[0]
    crmApi.getMesureCadence = vi.fn().mockResolvedValue({
      data: {
        ...reponse.data,
        taux_joint_par_creneau: ['appel', 'whatsapp', 'email', 'visite', 'pigeon']
          .map((canal, i) => ({ ...base, ordre: i + 1, canal })),
      },
    })
    mount()
    const tableau = await screen.findByTestId('mesure-taux-joint')
    const colonne = within(tableau).getAllByRole('row').slice(1)
      .map((rangeeLue) => within(rangeeLue).getAllByRole('cell')[1].textContent)
    expect(colonne).toEqual(['Appel', 'WhatsApp', 'E-mail', 'Visite', 'pigeon'])
  })

  it('la vue d’équipe propose 7, 14 et 30 jours, dans cet ordre', async () => {
    render(<RelancesEquipePanel owner="" />)
    const periode = await screen.findByRole('radiogroup', { name: 'Période de la vue d\'équipe' })
    expect(within(periode).getAllByRole('radio').map((r) => r.textContent))
      .toEqual(['7 jours', '14 jours', '30 jours'])
  })
})

describe('RelancesSuiviPage — le jour change pendant que l’écran reste ouvert', () => {
  const dernierJourDemande = () => crmApi.getRelanceEtapesSuivi.mock.calls.at(-1)[0].date_fin

  it('après minuit à Casablanca, « Aujourd’hui » passe au lendemain sans rechargement', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-01-14T22:59:00Z'))
    const { unmount } = mount()
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalled())
    expect(dernierJourDemande()).toBe('2026-01-14')

    await vi.advanceTimersByTimeAsync(61_000)
    await waitFor(() => expect(dernierJourDemande()).toBe('2026-01-15'))
    unmount()
    // La minuterie de minuit est annulée au démontage : un jour entier passe, aucune
    // lecture ne part. (On ne compte pas TOUTES les minuteries : jsdom et la
    // bibliothèque de test en posent, qui ne sont pas à l'écran.)
    const lectures = crmApi.getRelanceEtapesSuivi.mock.calls.length
    const relire = vi.fn()
    suivreLeJour(relire)() // la page rend ce même nettoyage à React
    await vi.advanceTimersByTimeAsync(25 * 3_600_000)
    expect(relire).not.toHaveBeenCalled()
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(lectures)
  })

  it('au retour sur l’onglet le lendemain, la liste du nouveau jour est relue', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-14T10:00:00Z'))
    mount()
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1))

    fireEvent(document, new Event('visibilitychange'))
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z'))
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(dernierJourDemande()).toBe('2026-01-15'))
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(2)
  })

  async function ouvrirLaSemaineLeQuatorze() {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-14T10:00:00Z'))
    mount()
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(screen.getAllByTestId('relance-etape-row').length).toBeGreaterThan(0))
    return screen.getAllByTestId('relance-etape-row')
  }
  function passerAuLendemain() {
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z'))
    fireEvent(document, new Event('visibilitychange'))
  }

  it('la relecture du nouveau jour échoue : les mêmes lignes restent, avec l’avis « à jour à »', async () => {
    const avant = await ouvrirLaSemaineLeQuatorze()
    crmApi.getRelanceEtapesSuivi.mockRejectedValue(new Error('panne'))
    passerAuLendemain()

    expect(await screen.findByTestId('suivi-pas-a-jour')).toHaveTextContent('à jour à')
    const apres = screen.getAllByTestId('relance-etape-row')
    expect(apres).toHaveLength(avant.length)
    apres.forEach((ligne, i) => expect(ligne).toBe(avant[i]))
  })

  it('un « Reporter » ouvert garde sa date quand le jour change', async () => {
    await ouvrirLaSemaineLeQuatorze()
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: /^Reporter/ })[0])
    fireEvent.click(screen.getByRole('button', { name: /^Date précise/ }))
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2026-01-20' } })
    const lectures = crmApi.getRelanceEtapesSuivi.mock.calls.length
    let servir
    crmApi.getRelanceEtapesSuivi.mockReturnValueOnce(new Promise((resolve) => { servir = resolve }))
    passerAuLendemain()

    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(lectures + 1))
    // Pendant la relecture, puis après elle : la saisie n'a pas bougé.
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0) }) })
    expect(screen.getByLabelText('Reporter au')).toHaveValue('2026-01-20')
    await act(async () => { servir(reponseContrat('crm', 'relance_etapes_suivi')) })
    expect(screen.getByLabelText('Reporter au')).toHaveValue('2026-01-20')
  })

  // L5S-241 — l'onglet PAR DÉFAUT filtre à l'écran (« aujourd'hui ou en retard ») :
  // la veille non faite ne doit pas disparaître avant la lecture du nouveau jour.
  async function ouvrirLeJourParDefaut() {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-07T10:00:00Z'))
    mount()
    await waitFor(() => expect(screen.getAllByTestId('relance-etape-row').length).toBeGreaterThan(0))
    return screen.getAllByTestId('relance-etape-row')
  }
  function passerAuHuit() {
    vi.setSystemTime(new Date('2026-09-08T08:00:00Z'))
    fireEvent(document, new Event('visibilitychange'))
  }

  it('onglet par défaut, relecture du nouveau jour en échec : les lignes de la veille restent', async () => {
    const avant = await ouvrirLeJourParDefaut()
    crmApi.getRelanceEtapesSuivi.mockRejectedValue(new Error('panne'))
    passerAuHuit()

    expect(await screen.findByTestId('suivi-pas-a-jour')).toHaveTextContent('à jour à')
    const apres = screen.getAllByTestId('relance-etape-row')
    expect(apres).toHaveLength(avant.length)
    apres.forEach((ligne, i) => expect(ligne).toBe(avant[i]))
  })

  it('onglet par défaut, relecture du nouveau jour réussie : les lignes restent jusqu’à elle, un « Reporter » ouvert garde sa date', async () => {
    const avant = await ouvrirLeJourParDefaut()
    await ouvrirLaFile()
    fireEvent.click(screen.getAllByRole('button', { name: /^Reporter/ })[0])
    fireEvent.change(screen.getByLabelText('Reporter au'), { target: { value: '2026-09-20' } })
    const lectures = crmApi.getRelanceEtapesSuivi.mock.calls.length
    let servir
    crmApi.getRelanceEtapesSuivi.mockReturnValueOnce(new Promise((resolve) => { servir = resolve }))
    passerAuHuit()

    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(lectures + 1))
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0) }) })
    // Pendant la relecture : mêmes lignes, même saisie.
    expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(avant.length)
    expect(screen.getByLabelText('Reporter au')).toHaveValue('2026-09-20')
    // Le serveur sert le nouveau jour : l'étape de la veille, encore à faire, est en retard.
    const reponse = reponseContrat('crm', 'relance_etapes_suivi')
    reponse.data.results = reponse.data.results.map((e) => (e.statut === 'a_faire' ? { ...e, overdue: true } : e))
    await act(async () => { servir(reponse) })
    expect(screen.getAllByTestId('relance-etape-row').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Reporter au')).toHaveValue('2026-09-20')
  })
})

describe('RelancesSuiviPage — l’année s’écrit quand ce n’est pas l’année en cours', () => {
  it('début janvier : un jour et une date d’origine de décembre portent leur année, pas ceux de janvier', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-05T10:00:00Z'))
    const ligne = (id, jour, origine) => ({
      ...ETAPES[0], id, due_date: jour, statut: 'a_faire', overdue: false,
      nb_reports: 1, due_initial_at: origine,
    })
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: {
        results: [
          ligne(991, '2026-12-28', '2026-12-21T10:00:00Z'),
          ligne(992, '2027-01-04', '2027-01-02T10:00:00Z'),
        ],
        resume: { a_faire: 2, en_retard: 0, fait: 0, sautee: 0, annulee: 0 },
      },
    })
    mount()
    activerOnglet('7 derniers jours')
    expect(await screen.findByRole('heading', { level: 3, name: 'lundi 28 décembre 2026' }))
      .toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'lundi 4 janvier' })).toBeInTheDocument()
    await ouvrirLaFile()
    expect(screen.getByTitle('Prévue à l\'origine le 21/12/2026')).toBeInTheDocument()
    expect(screen.getByTitle('Prévue à l\'origine le 02/01')).toBeInTheDocument()
  })
})

describe('RelancesSuiviPage — la langue enregistrée depuis le message', () => {
  afterEach(() => {
    delete crmApi.getRelanceEtapeMessageLangue
    delete crmApi.definirLangueRelanceEtape
  })

  it('change le badge de langue de la ligne sans relire la période', async () => {
    crmApi.getRelanceEtapeMessageLangue = vi.fn(() => Promise.resolve({
      data: exempleContrat('crm', 'relance_etape_message', 'exemple_darija'),
    }))
    crmApi.definirLangueRelanceEtape = vi.fn(() => Promise.resolve({ data: {} }))
    const touche = { ...MESSAGE_J, lead_langue: 'fr' }
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [touche] } })
    crmApi.getRelanceEtapeMessage.mockResolvedValue({ data: APERCU_SUIVI })
    crmApi.getRelanceEtapesDues.mockResolvedValue({
      data: { results: [{ ...touche, lead_langue: 'darija' }] },
    })
    mount()
    await waitFor(() => expect(screen.getByTestId('relance-etape-row')).toBeInTheDocument())
    await ouvrirLaFile()
    const avant = screen.getByTestId('badge-langue').textContent
    cliquer(touche, 'WhatsApp')
    await screen.findByRole('button', { name: 'Ouvrir WhatsApp' })
    fireEvent.click(await screen.findByRole('button', { name: 'Darija' }))
    fireEvent.click(await screen.findByTestId('enregistrer-langue-client'))

    await waitFor(() => expect(crmApi.getRelanceEtapesDues)
      .toHaveBeenCalledWith({ lead: touche.lead }, { suppressErrorToast: true }))
    await waitFor(() => expect(screen.getByTestId('badge-langue').textContent).not.toBe(avant))
    expect(crmApi.getRelanceEtapesSuivi).toHaveBeenCalledTimes(1)
  })
})

describe('RelancesSuiviPage — une réponse tardive après « Réessayer »', () => {
  it('la réponse de l’ancienne fenêtre, arrivée après « Demain », est ignorée', async () => {
    crmApi.getRelanceEtapesSuivi.mockRejectedValue(new Error('panne'))
    mount()
    await screen.findByText('Les étapes de la période n’ont pas pu être chargées.')
    let servirAncienne
    crmApi.getRelanceEtapesSuivi.mockReturnValueOnce(
      new Promise((resolve) => { servirAncienne = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results: [FUTURE] } })
    activerOnglet('Demain')
    await waitFor(() => expect(rangee(FUTURE)).toBeDefined())
    await act(async () => { servirAncienne({ data: { ...DONNEES, results: [] } }) })

    expect(rangee(FUTURE)).toBeDefined()
  })
})

describe('RelancesSuiviPage — L5S-228 (date du jour, une seule mention de retard)', () => {
  it('écrit le jour en minuscules, avec l’année au-delà de 30 jours, et « En retard » une seule fois', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T10:00:00Z'))
    const ligne = (id, due_date) => ({
      ...ETAPES[0], id, due_date, due_at: `${due_date}T09:00:00Z`, statut: 'a_faire', overdue: true,
    })
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({
      data: { ...DONNEES, results: [ligne(901, '2026-11-26'), ligne(902, '2026-12-24')] },
    })
    mount()
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(2))

    const jours = screen.getAllByRole('heading', { level: 3, name: /^jeudi /i })
    expect(jours.map((h) => h.textContent)).toEqual(['jeudi 26 novembre 2026', 'jeudi 24 décembre'])
    expect(jours[0]).not.toHaveClass('capitalize')
    for (const row of screen.getAllByTestId('relance-etape-row')) {
      expect(within(row).getAllByText(/En retard/).map((n) => n.textContent)).toEqual([expect.stringMatching(/^En retard, prévue jeudi (26 novembre|24)( décembre)?$/)])
      expect(row).not.toHaveTextContent('maintenant')
    }
  })
})

describe('RelancesSuiviPage — aucun appel réseau réel', () => {
  it('monter la page et lire ses lignes n’envoie aucune requête', async () => {
    const envoi = vi.spyOn(XMLHttpRequest.prototype, 'send')
    try {
      mount()
      activerOnglet('7 derniers jours')
      await waitFor(() => expect(lignesDeLaFile(screen.getAllByTestId('relance-etape-row'))).toHaveLength(2))
      // axios n'envoie qu'après ses intercepteurs : on laisse ce tour passer.
      await act(() => new Promise((resolve) => { setTimeout(resolve, 50) }))
      expect(envoi).not.toHaveBeenCalled()
    } finally { envoi.mockRestore() }
  })
})

// L'en-tête de la file et la pastille « Tout » comptent les mêmes lignes.
describe('RelancesSuiviPage — l’en-tête de la file dit les populations', () => {
  const ligne = (id, surcharge) => ({ ...ETAPES[1], id, statut: 'a_faire', ...surcharge })
  const entete = () => document.querySelector('.cs-suivi-tete h2')
  const tout = () => Number(within(screen.getByRole('group', { name: 'Filtrer par type' }))
    .getByRole('button', { name: /^Tout/ }).textContent.replace(/\D/g, ''))

  async function monterAvec(results, resume) {
    crmApi.getRelanceEtapesSuivi.mockResolvedValue({ data: { ...DONNEES, results, resume } })
    mount()
    activerOnglet('7 derniers jours')
    await waitFor(() => expect(entete()).toHaveTextContent(/^\d+ relances?$/))
    // L'onglet relit la file : le titre du précédent reste un instant à l'écran.
    await waitFor(() => expect(crmApi.getRelanceEtapesSuivi.mock.calls.length).toBeGreaterThan(1))
    await act(async () => {})
  }

  it('un seul nombre, celui de la pastille « Tout » ; « moteur » n’est écrit nulle part, le détail est sous « Afficher »', async () => {
    await monterAvec([
      ligne(1), ligne(2),
      ligne(3, { statut: 'fait' }),
      ligne(4, { statut: 'annulee', cle: 'planifier', note: 'visite planifiée' }),
      ligne(5, { statut: 'sautee' }),
      ligne(6, { statut: 'sautee' }),
      ligne(7, { statut: 'annulee', note: null }),
      ligne(8, { exemple: true }),
    ], { a_faire: 3, en_retard: 0, fait: 1, sautee: 2, annulee: 2 })
    expect(entete()).toHaveTextContent(/^7 relances$/)
    expect(tout()).toBe(7)
    fireEvent.click(screen.getByRole('button', { name: /^Afficher/ }))
    expect(screen.getByRole('group', { name: 'Filtrer par statut' })).toHaveTextContent('Annulées automatiquement : 2')
    expect(document.body).not.toHaveTextContent(/moteur/i)
  })

  it('tout est à faire : le même compte', async () => {
    await monterAvec([ligne(1), ligne(2)], { a_faire: 2, en_retard: 0, fait: 0, sautee: 0, annulee: 0 })
    expect(entete()).toHaveTextContent(/^2 relances$/)
    expect(tout()).toBe(2)
  })

  it('au téléphone : l’en-tête dit le compte et la date du jour servi', async () => {
    const dorigine = window.matchMedia
    window.matchMedia = (query) => ({
      matches: query === '(max-width: 767px)', media: query,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    })
    try {
      await monterAvec([ligne(1), ligne(2), ligne(3, { statut: 'fait' })],
        { a_faire: 2, en_retard: 0, fait: 1, sautee: 0, annulee: 0 })
      const titre = document.querySelector('.cs-suivi-titre')
      expect(titre).toHaveTextContent('3 relances')
      expect(titre).toHaveTextContent(jourTitre(casaISO(new Date())))
    } finally { window.matchMedia = dorigine }
  })

  it('au bureau : aucune date ajoutée à l’en-tête', async () => {
    await monterAvec([ligne(1)], { a_faire: 1, en_retard: 0, fait: 0, sautee: 0, annulee: 0 })
    expect(document.querySelector('.cs-suivi-titre')).not.toHaveTextContent(jourTitre(casaISO(new Date())))
  })

  it('lecture en échec : aucun nombre', async () => {
    crmApi.getRelanceEtapesSuivi.mockRejectedValue({ response: { status: 500 } })
    mount()
    await screen.findByRole('button', { name: /réessayer/i })
    expect(entete()).toHaveTextContent(/^Relances$/)
  })
})
