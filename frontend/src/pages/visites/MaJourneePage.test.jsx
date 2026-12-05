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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

const getMaJournee = vi.fn()
const demarrerRouteVisite = vi.fn()
const arriverVisite = vi.fn()
const getVisites = vi.fn()
const getVisitesResume = vi.fn()
const getVisite = vi.fn()
const naviguer = vi.fn()

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => naviguer,
}))

vi.mock('../../api/visitesApi', () => ({
  default: {
    getMaJournee: (...a) => getMaJournee(...a),
    getVisites: (...a) => getVisites(...a),
    getVisitesResume: (...a) => getVisitesResume(...a),
    getVisite: (...a) => getVisite(...a),
    demarrerRouteVisite: (...a) => demarrerRouteVisite(...a),
    arriverVisite: (...a) => arriverVisite(...a),
  },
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
    expect(screen.getByText('3 manquant(s)')).toBeInTheDocument()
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
    const geo = screen.getByRole('link', { name: /Itinéraire/i })
    expect(geo).toHaveAttribute('href', expect.stringContaining('geo:33.4589,-7.6528'))
    expect(screen.getByRole('link', { name: /Google Maps/i }))
      .toHaveAttribute('href', expect.stringContaining('33.4589,-7.6528'))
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

    await user.click(screen.getByRole('button', { name: 'En route' }))
    await waitFor(() => expect(demarrerRouteVisite).toHaveBeenCalledWith(7))
    // L'heure vient de la RÉPONSE serveur, jamais d'une horloge locale.
    expect(await screen.findByText(/En route à/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Arrivé' }))
    await waitFor(() => expect(arriverVisite).toHaveBeenCalledWith(7))
    expect(await screen.findByText(/Arrivé à/)).toBeInTheDocument()
    // Une fois arrivé, plus de bouton de progression : la carte épinglée
    // propose la reprise (AVIS50 — bouton principal piloté par le statut).
    expect(screen.queryByRole('button', { name: 'En route' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Arrivé' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reprendre la visite en cours/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'En cours' })).toBeInTheDocument()
  })

  it('état vide HONNÊTE quand rien n’est planifié', async () => {
    // Autre ÉTAT du serveur, jamais une autre FORME : on part du contrat.
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE, en_retard_count: 0, visites: [] } })
    rendre()
    expect(await screen.findByText(/Aucune visite aujourd/)).toBeInTheDocument()
    expect(screen.queryByText(/en retard/)).not.toBeInTheDocument()
  })

  it('erreur de chargement : message explicite, jamais une journée vide silencieuse', async () => {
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
        { ...V, date_prevue: '2026-09-14' },
        { ...V, id: 8, lead_nom: 'Autre client', date_prevue: '2026-09-16' },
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
    getVisites.mockResolvedValue({ data: [{ ...V, date_prevue: '2026-09-14' }] })
    getVisitesResume.mockRejectedValue(Object.assign(new Error('404'), { response: { status: 404 } }))
    rendre()
    await screen.findByText('Client Démo')
    await user.click(screen.getByRole('button', { name: 'Semaine' }))
    expect(await screen.findByTestId('semaine-2026-09-14')).toHaveTextContent('sans heure')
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

  it('sans numéro servi : aucun lien d’appel inventé', async () => {
    getVisite.mockResolvedValue({ data: { id: 7, client_panel: { ...PANEL, telephone: '', whatsapp: '' } } })
    rendre()
    await screen.findByRole('heading', { name: 'Prochaine visite' })
    await waitFor(() => expect(getVisite).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: /Appeler/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument()
  })

  it('l’heure du créneau vient de la forme courte, lue sans bloquer la journée', async () => {
    getVisitesResume.mockResolvedValue({
      data: { count: 1, results: [{ id: 7, date_prevue: V.date_prevue, heure_debut: '09:30', duree_minutes: 60 }] },
    })
    rendre()
    expect(await screen.findByText('09:30–10:30')).toBeInTheDocument()
    expect(getVisitesResume).toHaveBeenCalledWith(expect.objectContaining({ mine: 1 }))
  })

  it('forme courte indisponible : la journée s’affiche « sans heure »', async () => {
    getVisitesResume.mockRejectedValue(new Error('404'))
    rendre()
    expect(await screen.findByText('Client Démo')).toBeInTheDocument()
    expect(screen.getByTestId('journee-visite-7')).toHaveTextContent('sans heure')
  })

  it('statut et complétude en TEXTE avec une icône, jamais la couleur seule', async () => {
    rendre()
    const carte = await screen.findByTestId('journee-visite-7')
    expect(carte).toHaveTextContent('En cours')
    expect(carte).toHaveTextContent('3 manquant(s)')
    // Une icône (svg masqué aux lecteurs d'écran) accompagne le statut.
    const statut = Array.from(carte.querySelectorAll('span')).find((el) => el.textContent === 'En cours')
    expect(statut.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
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
