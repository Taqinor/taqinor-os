/* VTA12 — « Ma journée », l'accueil de l'app Visites.

   Les charges de test COPIENT le contrat committé
   `backend/django_core/apps/visites/contract_samples/ma_journee.json` à la clé
   près (PACT10 : deux moitiés qui inventent chacune leur forme, c'est l'écran
   mort du 03/08/2026). Si le contrat bouge, ce fichier doit bouger avec lui.

   Ce qui est vérifié ici :
     1. le rendu de la journée (cartes, ville/adresse, badge de complétude
        SERVEUR, bandeau de retard depuis `en_retard_count`) ;
     2. la PROGRESSION : « En route » puis « Arrivé » appellent les BONNES
        actions et l'écran affiche les horodatages RENVOYÉS PAR LE SERVEUR ;
     3. la portée : l'écran ne demande aucun filtre « toutes » — la portée est
        imposée serveur (VTA6), il ne voit donc que SES visites ;
     4. l'état vide honnête.
*/
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const getMaJournee = vi.fn()
const demarrerRouteVisite = vi.fn()
const arriverVisite = vi.fn()
const getVisites = vi.fn()
const getVisitesResume = vi.fn()
const getVisite = vi.fn()
const constaterVisite = vi.fn()
const naviguer = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => naviguer,
}))

// PEM — ce que la prise en main dit de la personne : « non accordé » sauf test qui dit le contraire.
const lirePriseEnMain = vi.fn()
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lirePriseEnMain: (...a) => lirePriseEnMain(...a),
}))

vi.mock('../../api/visitesApi', () => ({
  default: {
    getMaJournee: (...a) => getMaJournee(...a),
    getVisites: (...a) => getVisites(...a),
    getVisitesResume: (...a) => getVisitesResume(...a),
    getVisite: (...a) => getVisite(...a),
    demarrerRouteVisite: (...a) => demarrerRouteVisite(...a),
    arriverVisite: (...a) => arriverVisite(...a),
    constaterVisite: (...a) => constaterVisite(...a),
  },
}))

// AVIS56 — le dialogue est monté tel quel ailleurs : ici, qui l'ouvre et avec quoi.
vi.mock('../../features/crm/relances/MessageVisiteDialog', () => ({
  default: (p) => (p.open
    ? <div data-testid="dialogue-message" data-visite={p.visiteId} data-lead={p.leadId} data-type={p.type} />
    : null),
}))

import MaJourneePage from './MaJourneePage'

// ── LE contrat `ma_journee.json`, LU et non recopié (PACT10) ───────────────
// Une charge recopiée est une DEUXIÈME source de vérité : c'est exactement ce
// qui a laissé passer l'écran AO mort du 03/08/2026 (test vert, écran vide).
// Ici la fixture vient du fichier que le backend affirme ; si le serveur change
// de forme, ce test casse tout seul.
const JOURNEE = exempleContrat('visites', 'ma_journee')

const rendre = () => render(<MemoryRouter><MaJourneePage /></MemoryRouter>)

describe('MaJourneePage — VTA9/VTA12', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getMaJournee.mockResolvedValue(reponseContrat('visites', 'ma_journee'))
  })

  it('rend la journée : client, ville/adresse, complétude serveur, retard', async () => {
    rendre()
    expect(await screen.findByText('Client Démo')).toBeInTheDocument()
    expect(screen.getByText(/Quartier Démo, Bouskoura/)).toBeInTheDocument()
    // `manquants_count` vient du serveur — l'écran l'affiche, il ne le calcule pas.
    // AVIS323 — l'avancement se lit « 17/20 points » (points_faits/points_total servis).
    expect(screen.getByText('17/20 points')).toBeInTheDocument()
    expect(screen.getByText(/1 visite en retard/)).toBeInTheDocument()
  })

  it('ne demande QUE ma journée : aucun filtre d’équipe passé au serveur', async () => {
    rendre()
    await screen.findByText('Client Démo')
    expect(getMaJournee).toHaveBeenCalledTimes(1)
    // Aucun `?tous=1` : la portée est imposée SERVEUR (VTA6), pas négociée ici.
    const args = getMaJournee.mock.calls[0]
    expect(args[0] ?? undefined).toBeUndefined()
  })

  it('propose un lien de navigation quand le lead a des coordonnées', async () => {
    rendre()
    await screen.findByText('Client Démo')
    // AVIS323 — UNE seule commande d'itinéraire par carte (plus « Y aller » + « Google Maps »).
    const geo = screen.getByRole('link', { name: /Itinéraire/i })
    expect(geo).toHaveAttribute('href', expect.stringContaining('geo:33.4589,-7.6528'))
    expect(screen.queryByRole('link', { name: /Google Maps/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Y aller/i })).not.toBeInTheDocument()
  })

  it('progression : « En route » puis « Arrivé », horodatages SERVEUR affichés', async () => {
    const user = userEvent.setup()
    demarrerRouteVisite.mockResolvedValue({
      data: { ...JOURNEE.visites[0], en_route_le: '2026-09-14T08:12:00Z' },
    })
    arriverVisite.mockResolvedValue({
      data: {
        ...JOURNEE.visites[0],
        en_route_le: '2026-09-14T08:12:00Z',
        arrivee_le: '2026-09-14T08:41:00Z',
      },
    })
    rendre()
    await screen.findByText('Client Démo')

    // Z22 — le bouton principal de la visite épinglée est l'endroit du geste « Enregistrer une visite ».
    await waitFor(() => expect(screen.getByRole('button', { name: 'En route' }))
      .toHaveAttribute('data-aide', 'geste-terminer-visite'))
    await user.click(screen.getByRole('button', { name: 'En route' }))
    await waitFor(() => expect(demarrerRouteVisite).toHaveBeenCalledWith(7, undefined, expect.objectContaining({ silencieuxExpiration: true })))
    // L'heure vient de la RÉPONSE serveur, jamais d'une horloge locale.
    expect(await screen.findByText(/En route à/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Arrivé' }))
    await waitFor(() => expect(arriverVisite).toHaveBeenCalledWith(7, undefined, expect.objectContaining({ silencieuxExpiration: true })))
    expect(await screen.findByText(/Arrivé à/)).toBeInTheDocument()
    // Une fois arrivé, plus de bouton de progression : la carte épinglée
    // propose la reprise (AVIS50 — bouton principal piloté par le statut).
    expect(screen.queryByRole('button', { name: 'En route' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Arrivé' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reprendre la visite en cours/ }))
      .toHaveAttribute('data-aide', 'geste-terminer-visite')
    expect(screen.getByRole('heading', { name: 'En cours' })).toBeInTheDocument()
  })

  it('état vide HONNÊTE quand rien n’est planifié', async () => {
    // Autre ÉTAT du serveur, jamais une autre FORME : on part du contrat.
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, en_retard_count: 0, visites: [] } })
    rendre()
    expect(await screen.findByText(/Aucune visite aujourd/)).toBeInTheDocument()
    expect(document.querySelector('[data-aide="geste-terminer-visite"]')).toHaveTextContent(/Aucune visite/)
    expect(screen.queryByText(/en retard/)).not.toBeInTheDocument()
  })

  it('erreur de chargement : message explicite, jamais une journée vide silencieuse', async () => {
    localStorage.clear()
    getMaJournee.mockRejectedValue(new Error('boom'))
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent(/journée impossible/i)
  })
})

/* AVIS20/AVIS21 — un jalon pointé hors réseau part en file, l'écran avance
   (sans inventer d'heure) et dit l'état de synchro en texte. */
describe('MaJourneePage — AVIS20/AVIS21 (jalon hors réseau)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getMaJournee.mockResolvedValue(reponseContrat('visites', 'ma_journee'))
  })

  it('« En route » hors réseau : « Départ : Enregistré sur l’appareil », puis « Arrivé » proposé', async () => {
    const user = userEvent.setup()
    demarrerRouteVisite.mockRejectedValue(Object.assign(new Error('Network Error'), { response: undefined }))
    rendre()
    await screen.findByText('Client Démo')
    await user.click(screen.getByRole('button', { name: 'En route' }))
    expect(await screen.findByText('Départ : Enregistré sur l’appareil')).toBeInTheDocument()
    // Aucune heure inventée : seul le serveur horodate.
    expect(screen.queryByText(/En route à/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Arrivé' })).toBeInTheDocument()
  })
})

/* AVIS23 (K6) — démarrer la visite du jour en ≤ 2 gestes, reprendre en 1 ;
   tri par heure ; vue « Semaine » (7 jours, créneaux) chargée au choix. */
describe('MaJourneePage — AVIS23 (gestes, tri, semaine)', () => {
  const V = JOURNEE.visites[0]
  beforeEach(() => {
    vi.clearAllMocks()
    getMaJournee.mockResolvedValue(reponseContrat('visites', 'ma_journee'))
  })

  it('tri par heure : 08:00 avant 14:00, sans heure en dernier', async () => {
    getMaJournee.mockResolvedValue({
      data: {
        ...JOURNEE,
        visites: [
          { ...V, id: 1, lead_nom: 'Sans heure', heure_debut: null },
          { ...V, id: 2, lead_nom: 'Après-midi', heure_debut: '14:00' },
          { ...V, id: 3, lead_nom: 'Matin', heure_debut: '08:00' },
        ],
      },
    })
    rendre()
    await screen.findByText('Matin')
    const ids = screen.getAllByTestId(/^journee-visite-/).map((c) => c.getAttribute('data-testid'))
    expect(ids).toEqual(['journee-visite-3', 'journee-visite-2', 'journee-visite-1'])
  })

  it('démarrer en ≤ 2 gestes : « En route » (≥ 56 px) est sur la carte dès l’ouverture', async () => {
    rendre()
    await screen.findByText('Client Démo')
    expect(screen.getByRole('button', { name: 'En route' }).className).toContain('min-h-14')
  })

  it('reprendre en 1 geste : « Reprendre la visite en cours » ouvre la visite arrivée', async () => {
    const user = userEvent.setup()
    getMaJournee.mockResolvedValue({
      data: {
        ...JOURNEE,
        visites: [{ ...V, en_route_le: '2026-09-14T08:12:00Z', arrivee_le: '2026-09-14T08:41:00Z' }],
      },
    })
    rendre()
    await screen.findByText('Client Démo')
    await user.click(screen.getByRole('button', { name: /Reprendre la visite en cours/ }))
    expect(naviguer).toHaveBeenCalledWith('/visites/7')
  })

  it('aucune reprise proposée tant que personne n’est arrivé', async () => {
    rendre()
    await screen.findByText('Client Démo')
    expect(screen.queryByRole('button', { name: /Reprendre la visite/ })).not.toBeInTheDocument()
  })

  it('« Semaine » : chargée au choix seulement, 7 jours, créneaux servis, jour vide dit', async () => {
    const user = userEvent.setup()
    getVisites.mockResolvedValue({
      data: [
        // Fusion AVIS47 : l'agrégat sert désormais l'heure (jamais écrasée) ; ici une ligne
        // sans heure, que la forme courte complète.
        { ...V, date_prevue: '2026-09-14', heure_debut: null, duree_minutes: null },
        { ...V, id: 8, lead_nom: 'Autre client', date_prevue: '2026-09-16', heure_debut: null, duree_minutes: null },
      ],
    })
    // Forme courte AVIS3 (contrat visite_resume.json) : seule la 7 a un créneau.
    getVisitesResume.mockResolvedValue({
      data: { count: 2, results: [
        { id: 7, date_prevue: '2026-09-14', heure_debut: '09:30', duree_minutes: 60 },
        { id: 8, date_prevue: '2026-09-16', heure_debut: null, duree_minutes: null },
      ] },
    })
    rendre()
    await screen.findByText('Client Démo')
    // La liste complète ne se charge qu'au choix de « Semaine ».
    expect(getVisites).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Semaine' }))
    const semaine = await screen.findByTestId('journee-semaine')
    expect(screen.getByRole('button', { name: 'Semaine' })).toHaveAttribute('aria-pressed', 'true')
    expect(semaine.querySelectorAll('section')).toHaveLength(7)
    expect(await screen.findByText('09:30–10:30')).toBeInTheDocument()
    // La visite 8 n'a pas de créneau servi : « sans heure », rien d'inventé.
    expect(screen.getByTestId('semaine-2026-09-16')).toHaveTextContent('sans heure')
    expect(screen.getByTestId('semaine-2026-09-15')).toHaveTextContent('Aucune visite')
    expect(getVisites).toHaveBeenCalledWith(expect.objectContaining({ mine: 1 }))
    // Lu par l'enveloppe de pagination (ADOC38) : `page`/`page_size` s'ajoutent.
    expect(getVisitesResume).toHaveBeenCalledWith(expect.objectContaining({ mine: 1 }))
    await user.click(screen.getByRole('button', { name: /Autre client/ }))
    expect(naviguer).toHaveBeenCalledWith('/visites/8')
  })

  it('« Semaine » sans la forme courte (serveur plus ancien) : visites listées sans heure', async () => {
    const user = userEvent.setup()
    // L'agrégat actuel sert déjà l'heure : « serveur plus ancien » = ligne sans heure.
    getVisites.mockResolvedValue({ data: [{ ...V, date_prevue: '2026-09-14', heure_debut: null, duree_minutes: null }] })
    getVisitesResume.mockRejectedValue(Object.assign(new Error('404'), { response: { status: 404 } }))
    rendre()
    await screen.findByText('Client Démo')
    await user.click(screen.getByRole('button', { name: 'Semaine' }))
    expect(await screen.findByTestId('semaine-2026-09-14')).toHaveTextContent('sans heure')
  })
})

describe('MaJourneePage — AVIS56 (prévenir le client au geste En route)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getMaJournee.mockResolvedValue(reponseContrat('visites', 'ma_journee'))
    demarrerRouteVisite.mockResolvedValue({
      data: { ...JOURNEE.visites[0], en_route_le: '2026-09-14T08:12:00Z' },
    })
  })

  it('aucun bouton avant « En route » ; après, « Prévenir le client » ouvre le dialogue en_route', async () => {
    getVisite.mockResolvedValue({ data: { id: 7, lead: 118, client_panel: { telephone: '+212600000000', whatsapp: '' } } })
    const user = userEvent.setup()
    rendre()
    await screen.findByText('Client Démo')
    expect(screen.queryByRole('button', { name: 'Prévenir le client' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'En route' }))
    await user.click(await screen.findByRole('button', { name: 'Prévenir le client' }))
    const d = await screen.findByTestId('dialogue-message')
    expect(d).toHaveAttribute('data-visite', '7')
    expect(d).toHaveAttribute('data-lead', '118')
    expect(d).toHaveAttribute('data-type', 'en_route')
  })

  it('sans numéro : pas de dialogue (rien d’inventé)', async () => {
    getVisite.mockResolvedValue({ data: { id: 7, lead: 118, client_panel: { telephone: '', whatsapp: '' } } })
    const user = userEvent.setup()
    rendre()
    await screen.findByText('Client Démo')
    await user.click(screen.getByRole('button', { name: 'En route' }))
    await user.click(await screen.findByRole('button', { name: 'Prévenir le client' }))
    await waitFor(() => expect(getVisite).toHaveBeenCalledWith(7))
    expect(screen.queryByTestId('dialogue-message')).not.toBeInTheDocument()
  })
})

describe('MaJourneePage — AVIS59 (titre de la journée en français)', () => {
  it('« Visites du samedi 5 décembre », jamais la date ISO', async () => {
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, date: '2026-12-05' } })
    rendre()
    await screen.findByText('Client Démo')
    expect(screen.getByText('Visites du samedi 5 décembre')).toBeInTheDocument()
    expect(screen.queryByText(/2026-12-05/)).not.toBeInTheDocument()
  })
})

/* AVIS323 — « Ma journée » se lit d'un coup d'œil. */
describe('MaJourneePage — AVIS323 (lecture d’un coup d’œil)', () => {
  const V = JOURNEE.visites[0]
  const TROIS = [
    { ...V, id: 1, lead_nom: 'Benali', heure_debut: '09:00', statut: 'brouillon', gabarit: 'toiture', points_faits: 0, points_total: 20, manquants_count: 20 },
    { ...V, id: 2, lead_nom: 'Tazi', heure_debut: '11:00', statut: 'brouillon', gabarit: 'toiture', en_route_le: '2026-09-14T12:26:00Z' },
    { ...V, id: 3, lead_nom: 'Ferme Ouled', heure_debut: '14:30', statut: 'brouillon', gabarit: 'point_eau' },
    { ...V, id: 4, lead_nom: 'Fini', heure_debut: '08:00', statut: 'terminee', gabarit: 'toiture' },
  ]
  beforeEach(() => {
    vi.clearAllMocks()
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, visites: TROIS } })
  })
  const carte = (id) => screen.getByTestId(`journee-visite-${id}`)

  it('« Prévue » / « En route depuis HH:MM », jamais « Brouillon »', async () => {
    rendre()
    await screen.findByText('Benali')
    expect(carte(1)).toHaveTextContent('Prévue')
    expect(carte(2).textContent).toMatch(/En route depuis \d{2}:\d{2}/)
    expect(screen.queryByText(/Brouillon/)).not.toBeInTheDocument()
  })

  it('Semaine (correction T3) — « En route » dit comme la vue Jour ; aucun « · » orphelin sans ville', async () => {
    const user = userEvent.setup()
    const date = TROIS[1].date_prevue ?? JOURNEE.date
    // La liste complète ne sert ni `en_route_le` ni `ville` ; la journée les porte.
    const ligne = (id, nom) => ({ id, lead_nom: nom, statut: 'brouillon', date_prevue: date, heure_debut: '11:00', duree_minutes: 60 })
    getVisites.mockResolvedValue({ data: [ligne(2, 'Tazi'), ligne(9, 'Sans ville')] })
    getVisitesResume.mockResolvedValue({ data: { count: 0, results: [] } })
    rendre()
    await screen.findByText('Benali')
    await user.click(screen.getByRole('button', { name: 'Semaine' }))
    const tazi = (await screen.findByRole('button', { name: /Tazi/ })).textContent
    expect(tazi).toMatch(/En route depuis \d{2}:\d{2}/)
    expect(tazi).not.toMatch(/Prévue/)
    const sansVille = screen.getByRole('button', { name: /Sans ville/ }).textContent
    expect(sansVille).toMatch(/Prévue/)
    expect(sansVille).not.toContain('·')
    expect(sansVille).not.toMatch(/Brouillon/)
  })

  it('Semaine (T4) — une visite arrivée porte les mêmes heures pointées que sa carte du jour', async () => {
    const user = userEvent.setup()
    const arrivee = { ...V, id: 3, lead_nom: 'Ferme Ouled', statut: 'en_cours', heure_debut: '14:30',
      en_route_le: '2026-09-14T13:31:00Z', arrivee_le: '2026-09-14T13:58:00Z' }
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, visites: [arrivee] } })
    getVisites.mockResolvedValue({ data: [{ id: 3, lead_nom: 'Ferme Ouled', statut: 'en_cours',
      date_prevue: arrivee.date_prevue ?? JOURNEE.date, heure_debut: '14:30', duree_minutes: 60 }] })
    getVisitesResume.mockResolvedValue({ data: { count: 0, results: [] } })
    rendre()
    const duJour = (await screen.findByTestId('jalons-3')).textContent
    expect(duJour).toMatch(/En route à \d{2}:\d{2} · Arrivé à \d{2}:\d{2}/)
    await user.click(screen.getByRole('button', { name: 'Semaine' }))
    const ligne = await screen.findByRole('button', { name: /Ferme Ouled/ })
    expect(ligne.querySelector('[data-testid="jalons-3"]').textContent).toBe(duJour)
  })

  it('une seule commande d’itinéraire par carte, aucune sur la visite terminée', async () => {
    rendre()
    await screen.findByText('Benali')
    for (const id of [1, 2, 3]) {
      expect(carte(id).querySelectorAll('a[href^="geo:"]')).toHaveLength(1)
      expect(carte(id).textContent).not.toMatch(/Google Maps|Y aller/)
    }
    expect(carte(4).querySelectorAll('a')).toHaveLength(0)
  })

  it('la prochaine visite porte seule l’action principale (≥ 56 px)', async () => {
    rendre()
    await screen.findByText('Benali')
    const grand = (id) => [...carte(id).querySelectorAll('button')].filter((b) => b.className.includes('min-h-14'))
    expect(grand(1).length).toBeGreaterThan(0)
    expect(grand(2)).toHaveLength(0)
    expect(grand(3)).toHaveLength(0)
  })

  it('type de visite et « 0/20 points » ; la terminée passe en dernier', async () => {
    rendre()
    await screen.findByText('Benali')
    expect(carte(1)).toHaveTextContent('Résidentiel · toiture')
    expect(carte(3)).toHaveTextContent('Agricole · pompage')
    expect(carte(1)).toHaveTextContent('0/20 points')
    expect(carte(1)).not.toHaveTextContent('manquant')
    const ids = screen.getAllByTestId(/^journee-visite-/).map((c) => c.getAttribute('data-testid'))
    expect(ids).toEqual(['journee-visite-1', 'journee-visite-2', 'journee-visite-3', 'journee-visite-4'])
    // T11 (K8) — la terminée vit sous « Faites », sans être estompée (contraste terrain).
    expect(screen.getByRole('region', { name: 'Faites · 1' })).toContainElement(carte(4))
    expect(carte(4).className).not.toContain('opacity-')
  })
})

/* AVIS50 (K6/K7) — Jobber « aujourd'hui » : la prochaine visite épinglée,
   bouton principal selon le statut, Appeler / WhatsApp / Itinéraire en un
   toucher ; l'heure du créneau lue sur la forme courte ; statut = icône + texte. */
describe('MaJourneePage — AVIS50 (épinglée, un toucher, statut lisible)', () => {
  const V = JOURNEE.visites[0]
  const PANEL = exempleContrat('visites', 'visite_terrain').client_panel
  beforeEach(() => {
    vi.clearAllMocks()
    getMaJournee.mockResolvedValue(reponseContrat('visites', 'ma_journee'))
    getVisite.mockResolvedValue({ data: { id: 7, client_panel: PANEL } })
  })

  it('épingle la prochaine visite avec Appeler et WhatsApp (contact de son agrégat)', async () => {
    rendre()
    expect(await screen.findByRole('heading', { name: 'Prochaine visite' })).toBeInTheDocument()
    expect(getVisite).toHaveBeenCalledWith(7)
    const appeler = await screen.findByRole('link', { name: /Appeler/ })
    expect(appeler).toHaveAttribute('href', `tel:${PANEL.telephone}`)
    expect(appeler.className).toContain('min-h-12')
    expect(screen.getByRole('link', { name: /WhatsApp/ }))
      .toHaveAttribute('href', expect.stringContaining('https://wa.me/'))
  })

  it('finale L5 (D2) — une visite en retard n’est pas la « Prochaine visite » : son retard et sa date sont dits', async () => {
    getMaJournee.mockResolvedValue({ data: {
      ...JOURNEE, date: '2026-12-05', en_retard_count: 1,
      visites: [{ ...V, statut: 'brouillon', date_prevue: '2026-11-29', arrivee_le: null, en_route_le: null }],
    } })
    rendre()
    expect(await screen.findByRole('heading', { name: 'Visite en retard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Prochaine visite' })).not.toBeInTheDocument()
    expect(screen.getByText(/En retard de 6 jours \(29\/11\)/)).toBeInTheDocument()
  })

  it('R2-09 — « Visite faite » : la carte quitte « Prévue » / « En route » sans recharger, « Devis final » reste proposé', async () => {
    const p = (n) => String(n).padStart(2, '0')
    const d = new Date()
    const aujourdhui = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    const visite = { ...V, statut: 'brouillon', date_prevue: aujourdhui, arrivee_le: null, en_route_le: null }
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, date: aujourdhui, en_retard_count: 0, visites: [visite] } })
    const propose = exempleContrat('visites', 'visite_terrain', 'exemple_devis_final_propose')
    constaterVisite.mockResolvedValue({ data: { id: visite.id, statut: 'terminee', devis_final_propose: propose } })
    window.confirm = vi.fn(() => true)
    const user = userEvent.setup()
    rendre()
    expect(await screen.findByRole('button', { name: 'En route' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Visite faite/ }))
    expect(await screen.findByText('Visite notée faite.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'En route' })).not.toBeInTheDocument()
    expect(screen.getByTestId('devis-final-propose')).toHaveTextContent(propose.reference)
    expect(getMaJournee).toHaveBeenCalledTimes(1)
  })

  it('T2-01 — la visite suivante monte en « Prochaine visite » avec SON bouton, sans l’état de la précédente', async () => {
    const p = (n) => String(n).padStart(2, '0')
    const d = new Date()
    const aujourdhui = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    const base = { ...V, statut: 'brouillon', date_prevue: aujourdhui, arrivee_le: null, en_route_le: null }
    const y1 = { ...base, id: 41, lead_nom: 'Client Un', heure_debut: '08:00' }
    const y2 = { ...base, id: 42, lead_nom: 'Client Deux', heure_debut: '08:30' }
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, date: aujourdhui, en_retard_count: 0, visites: [y1, y2] } })
    const propose = exempleContrat('visites', 'visite_terrain', 'exemple_devis_final_propose')
    constaterVisite.mockResolvedValue({ data: { id: 41, statut: 'terminee', devis_final_propose: propose } })
    window.confirm = vi.fn(() => true)
    const user = userEvent.setup()
    rendre()
    await user.click(await screen.findByRole('button', { name: 'Visite faite — Client Un' }))
    const carte2 = await screen.findByTestId('journee-visite-42')
    await waitFor(() => expect(within(carte2).getByRole('button', { name: 'Visite faite — Client Deux' })).toBeInTheDocument())
    expect(within(carte2).queryByText(/Visite notée faite/)).not.toBeInTheDocument()
    expect(within(carte2).queryByTestId('devis-final-propose')).not.toBeInTheDocument()
    const faites = screen.getByRole('region', { name: 'Faites · 1' })
    expect(within(faites).getByTestId('journee-visite-41')).toHaveTextContent('Visite notée faite.')
    expect(within(faites).getByTestId('devis-final-propose')).toHaveTextContent(propose.reference)
  })

  it('finale L5 (C2) — sans réseau, la journée gardée sur l’appareil s’ouvre et le dit', async () => {
    localStorage.clear()
    const { unmount } = rendre()
    await screen.findByRole('heading', { name: 'Prochaine visite' })
    unmount()
    getMaJournee.mockRejectedValue(new Error('Network Error'))
    rendre()
    expect(await screen.findByText(/Sans réseau : journée affichée telle que gardée/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Prochaine visite' })).toBeInTheDocument()
  })

  it('sans numéro servi : aucun lien d’appel inventé', async () => {
    getVisite.mockResolvedValue({ data: { id: 7, client_panel: { ...PANEL, telephone: '', whatsapp: '' } } })
    rendre()
    await screen.findByRole('heading', { name: 'Prochaine visite' })
    await waitFor(() => expect(getVisite).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: /Appeler/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument()
  })

  it('l’heure du créneau vient de la forme courte, lue sans bloquer la journée', async () => {
    // Fusion AVIS47 : `ma_journee` sert l'heure ; le repli sur la forme courte vaut pour une ligne sans heure.
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, visites: [{ ...V, heure_debut: null, duree_minutes: null }] } })
    getVisitesResume.mockResolvedValue({
      data: { count: 1, results: [{ id: 7, date_prevue: V.date_prevue, heure_debut: '09:30', duree_minutes: 60 }] },
    })
    rendre()
    expect(await screen.findByText('09:30–10:30')).toBeInTheDocument()
    expect(getVisitesResume).toHaveBeenCalledWith(expect.objectContaining({ mine: 1 }))
  })

  it('forme courte indisponible : la journée s’affiche « sans heure »', async () => {
    getVisitesResume.mockRejectedValue(new Error('404'))
    // Fusion AVIS47 : une ligne sans heure servie (l'agrégat actuel sert l'heure).
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, visites: [{ ...V, heure_debut: null, duree_minutes: null }] } })
    rendre()
    expect(await screen.findByText('Client Démo')).toBeInTheDocument()
    expect(screen.getByTestId('journee-visite-7')).toHaveTextContent('sans heure')
  })

  it('statut et complétude en TEXTE avec une icône, jamais la couleur seule', async () => {
    rendre()
    const carte = await screen.findByTestId('journee-visite-7')
    expect(carte).toHaveTextContent('En cours')
    // Fusion AVIS323 : l'avancement servi se lit « N/M points » (contrat : 17/20), plus « 3 manquant(s) ».
    expect(carte).toHaveTextContent('17/20 points')
    // Une icône (svg masqué aux lecteurs d'écran) accompagne le statut.
    const statut = Array.from(carte.querySelectorAll('span')).find((el) => el.textContent === 'En cours')
    expect(statut.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  })

  it('une visite prévue plus tôt que la visite en cours n’est pas rangée sous « Ensuite » (T18)', async () => {
    getMaJournee.mockResolvedValue({
      data: {
        ...JOURNEE,
        visites: [
          { ...V, id: 8, lead_nom: 'Matin', heure_debut: '09:00' },
          {
            ...V, id: 9, lead_nom: 'En cours', heure_debut: '11:00',
            en_route_le: '2026-12-07T10:40:00Z', arrivee_le: '2026-12-07T10:55:00Z',
          },
        ],
      },
    })
    getVisite.mockResolvedValue({ data: { id: 9, client_panel: PANEL } })
    rendre()
    expect(await screen.findByRole('heading', { name: 'Reste à faire aujourd’hui' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ensuite' })).toBeNull()
    // « En route » reste à un toucher sur la visite du matin.
    expect(screen.getByRole('button', { name: 'En route' })).toBeInTheDocument()
  })

  it('les visites suivantes viennent sous « Ensuite », dans l’ordre des heures', async () => {
    getMaJournee.mockResolvedValue({
      data: {
        ...JOURNEE,
        visites: [
          { ...V, id: 2, lead_nom: 'Après-midi', heure_debut: '14:00' },
          { ...V, id: 3, lead_nom: 'Matin', heure_debut: '08:00' },
        ],
      },
    })
    getVisite.mockResolvedValue({ data: { id: 3, client_panel: PANEL } })
    rendre()
    expect(await screen.findByRole('heading', { name: 'Ensuite' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'En route' })).toHaveLength(2)
    expect(getVisite).toHaveBeenCalledWith(3)
  })
})

describe('Prise en main — tant qu’elle s’exerce, aucune vraie visite ne porte de repère', () => {
  it('les gestes de la semaine faits : « … doit maintenant confirmer » se lit sur « Ma journée » (A6-04)', async () => {
    const moi = exempleContrat('onboarding', 'prise_en_main_moi')
    const paliers = moi.paliers.map((p) => (p.cle === 'ensuite' ? p
      : { ...p, gestes: p.gestes.map((g) => ({ ...g, etat: 'fait' })) }))
    lirePriseEnMain.mockResolvedValue({ ...moi, paliers })
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, visites: [] } })
    rendre()
    expect(await screen.findByText(
      `Vos gestes sont faits. ${moi.referent.nom.split(' ')[0]} doit maintenant confirmer vous avoir vu faire.`,
    )).toBeInTheDocument()
  })

  it('« En route » d’une vraie visite n’est pas désigné', async () => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi'))
    getMaJournee.mockResolvedValue({ data: JOURNEE })
    rendre()
    await screen.findByText('Client Démo')
    await waitFor(() => expect(lirePriseEnMain).toHaveBeenCalled())
    await new Promise((r) => { setTimeout(r, 0) })
    expect(screen.getByRole('button', { name: 'En route' })).not.toHaveAttribute('data-aide')
  })
})
