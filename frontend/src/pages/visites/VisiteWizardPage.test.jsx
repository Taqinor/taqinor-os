// VT10 — l'écran wizard affiche les manquants EXACTEMENT comme le serveur
// les liste (jamais une re-dérivation locale), la tuile « à refaire » montre
// le motif serveur, « Terminer » reste désactivé tant que la visite est
// incomplète, et le panneau devis n'affiche jamais `prix_achat`. Le fixture
// ci-dessous copie la forme du contrat committé
// `apps/crm/contract_samples/visite_terrain.json` (PACT10).
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { binaryOutbox } from '../../features/installations/offline/fieldOutbox'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

beforeAll(polyfillResizeObserver)

const VISITE_INCOMPLETE = {
  id: 7, lead: 118, statut: 'en_cours', date_prevue: '2026-09-15', date_realisee: null,
  notes: '', modifiable: true, raison_lecture_seule: '',
  photo_toit: { assemblage_etat: 'aucun', assemblage_erreur: '', url: null, texture_calage: null },
  checklist: [
    {
      categorie: 'toiture', libelle: 'Toiture',
      slots: [
        {
          code: 'toiture_vue_generale', libelle: 'Vue générale du toit',
          guide: 'Cadrer tout le pan de toit utile.', requis: true, min_photos: 2, etat: 'ok',
          photos: [{ id: 31, url: '/media/toit-1.jpg', filename: 'toit-1.jpg', gps_lat: 33.5, gps_lng: -7.5, commentaire: '', a_refaire: false, motif_refaire: '' }],
          photo_precedente: { url: '/media/toit-avant.jpg', visite_id: 4, date: '2026-03-02T10:15:00+00:00' },
        },
        {
          code: 'toiture_obstacles', libelle: 'Obstacles et ombrages',
          guide: 'Cheminées, antennes, arbres.', requis: true, min_photos: 1, etat: 'a_refaire',
          photos: [{ id: 32, url: '/media/obstacle-1.jpg', filename: 'obstacle-1.jpg', gps_lat: null, gps_lng: null, commentaire: '', a_refaire: true, motif_refaire: 'Photo floue — reprendre l’antenne côté est.' }],
        },
      ],
    },
    {
      categorie: 'tableau', libelle: 'Tableau électrique',
      slots: [{ code: 'tableau_ouvert', libelle: 'Tableau ouvert (disjoncteurs visibles)', guide: 'Capot ouvert.', requis: true, min_photos: 1, etat: 'manquant', photos: [] }],
    },
    {
      categorie: 'local_onduleur', libelle: 'Emplacement onduleur',
      slots: [{ code: 'onduleur_mur', libelle: 'Mur d’installation prévu', guide: '', requis: true, min_photos: 1, etat: 'manquant', photos: [] }],
    },
    {
      categorie: 'cheminement', libelle: 'Cheminement des câbles',
      slots: [{ code: 'cheminement_parcours', libelle: 'Parcours toit → onduleur', guide: '', requis: false, min_photos: 1, etat: 'manquant', photos: [] }],
    },
    {
      categorie: 'general', libelle: 'Général',
      slots: [{ code: 'general_facade', libelle: 'Façade du bâtiment', guide: '', requis: true, min_photos: 1, etat: 'manquant', photos: [] }],
    },
  ],
  mesures: {
    toiture: { longueur_m: 12.5, largeur_m: 8.0, pente_deg: 15.0, toit_plat: false, orientation: 'sud', type_couverture: 'tuile', etat_couverture: 'bon', obstacles_notes: '' },
    tableau: { calibre_disjoncteur_a: 63, type_alimentation: 'mono', emplacements_libres: 4 },
    local_onduleur: { largeur_mur_cm: null, hauteur_mur_cm: null, profondeur_degagement_cm: null, distance_tableau_m: null, local_abrite: null, local_ventile: null },
    cheminement: { longueur_estimee_m: null },
  },
  completude: {
    complet: false,
    manquants: [
      { type: 'photo', categorie: 'tableau', code: 'tableau_ouvert', libelle: 'Tableau ouvert (disjoncteurs visibles)' },
      { type: 'photo_a_refaire', categorie: 'toiture', code: 'toiture_obstacles', libelle: 'Obstacles et ombrages' },
      { type: 'mesure', categorie: 'local_onduleur', code: 'largeur_mur_cm', libelle: 'Largeur du mur libre (cm)' },
    ],
  },
  client_panel: {
    lead_nom: 'Client Démo', telephone: '+212600000000', whatsapp: '+212600000000',
    adresse: 'Quartier Démo, Bouskoura', ville: 'Bouskoura', gps_lat: 33.4589, gps_lng: -7.6528,
  },
  devis: [
    {
      id: 214, numero: 'DEV-202609-0012', statut: 'envoye', date: '2026-09-02', total_ttc: '84500.00',
      lignes: [{ designation: 'Panneau 550 Wc', quantite: '12.000', prix_unitaire_ttc: '1850.00', total_ttc: '22200.00' }],
    },
  ],
}

const {
  getVisite, terminerVisite, qualifierVisite, patchVisiteMesures, uploadVisitePhoto,
  demarrerRouteVisite, arriverVisite, signerVisite, getCompteRenduPdf, updateVisite, getMaJournee,
} = vi.hoisted(() => ({
  getMaJournee: vi.fn(),
  updateVisite: vi.fn(),
  signerVisite: vi.fn(),
  getCompteRenduPdf: vi.fn(),
  getVisite: vi.fn(),
  terminerVisite: vi.fn(),
  qualifierVisite: vi.fn(),
  patchVisiteMesures: vi.fn(),
  uploadVisitePhoto: vi.fn(),
  demarrerRouteVisite: vi.fn(),
  arriverVisite: vi.fn(),
}))

vi.mock('../../api/visitesApi', () => ({
  default: {
    getVisite: (...a) => getVisite(...a),
    terminerVisite: (...a) => terminerVisite(...a),
    qualifierVisite: (...a) => qualifierVisite(...a),
    uploadVisitePhoto: (...a) => uploadVisitePhoto(...a),
    demarrerRouteVisite: (...a) => demarrerRouteVisite(...a),
    arriverVisite: (...a) => arriverVisite(...a),
    deleteVisitePhoto: vi.fn(),
    patchVisiteMesures: (...a) => patchVisiteMesures(...a),
    // VTA11 — l'historique des visites du même lead (panneau en lecture seule
    // monté par le wizard). Liste vide ici : ces cas testent le wizard.
    getVisites: vi.fn(async () => ({ data: [] })),
    getMaJournee: (...a) => getMaJournee(...a),
    signerVisite: (...a) => signerVisite(...a),
    getCompteRenduPdf: (...a) => getCompteRenduPdf(...a),
    updateVisite: (...a) => updateVisite(...a),
  },
}))

// CADV124 — la seule écriture du devis depuis la visite : la case « Devis final ».
const { patchEtudeParams } = vi.hoisted(() => ({ patchEtudeParams: vi.fn() }))
vi.mock('../../api/ventesApi', () => ({
  default: { patchEtudeParams: (...a) => patchEtudeParams(...a) },
}))

// VISITE-QUALIF — `toast.message` (le rappel non bloquant de fin de visite)
// est espionné ; `success`/`error` sont neutralisés aussi (aucun <Toaster/>
// monté ici — pas besoin des vrais appels sonner pour ces cas).
const { toastMessage, toastSuccess, toastError } = vi.hoisted(() => ({
  toastMessage: vi.fn(), toastSuccess: vi.fn(), toastError: vi.fn(),
}))
vi.mock('../../ui/confirm', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    toast: { ...actual.toast, message: toastMessage, success: toastSuccess, error: toastError },
  }
})

// AVIS21 — la compression (canvas) n'existe pas sous jsdom : neutralisée, le
// test porte sur l'état de synchro, pas sur la recette de compression.
vi.mock('../../ui/file-utils', async (importOriginal) => ({
  ...(await importOriginal()),
  compressImage: vi.fn(async (f) => f),
}))

// AVIS56 — le dialogue des messages client est monté tel quel ailleurs ; ici on
// vérifie seulement QUI l'ouvre et avec quels props (visiteId, type).
vi.mock('../../features/crm/relances/MessageVisiteDialog', () => ({
  default: (p) => (p.open
    ? <div data-testid="dialogue-message" data-visite={p.visiteId} data-lead={p.leadId} data-type={p.type} />
    : null),
}))

// PEM — ce que la prise en main dit de la personne : « non accordé » sauf test qui dit le contraire.
const lirePriseEnMain = vi.fn()
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lirePriseEnMain: (...a) => lirePriseEnMain(...a),
}))

import VisiteWizardPage from './VisiteWizardPage'
import { MESURES_SCHEMA, MESURES_SCHEMA_CI } from './visiteHelpers'
import { documentContrat, exempleContrat } from '../../test/fixtures/contractSamples'
import { polyfillResizeObserver } from '../../test/selectNatif'

function withProviders() {
  return render(
    <ConfirmProvider>
      <MemoryRouter initialEntries={['/visites/7']}>
        <Routes>
          <Route path="/visites/:id" element={<VisiteWizardPage />} />
        </Routes>
      </MemoryRouter>
    </ConfirmProvider>,
  )
}

// AVIS22 — « Terminer » ne vit que sur la page « Vérifier avant de terminer » :
// barre « Vérifier et terminer » → page Vérifier → « Terminer la visite ».
async function terminerViaVerifier(user, nom = /^terminer la visite$/i) {
  await user.click(await screen.findByRole('button', { name: /vérifier et terminer/i }))
  await screen.findByTestId('visite-verifier')
  await user.click(screen.getByRole('button', { name: nom }))
}

beforeEach(() => {
  vi.clearAllMocks()
  // AVIS71 — un brouillon (retour terrain, qualification) laissé par un cas ne doit
  // pas revenir dans le suivant.
  localStorage.clear()
  getVisite.mockResolvedValue({ data: VISITE_INCOMPLETE })
})

describe('VisiteWizardPage — VT10', () => {
  it('affiche les manquants EXACTEMENT comme le serveur les liste (mêmes libellés, jamais reformulés)', async () => {
    withProviders()
    const bloc = await screen.findByTestId('visite-manquants')
    expect(bloc).toHaveTextContent('Tableau ouvert (disjoncteurs visibles)')
    expect(bloc).toHaveTextContent('Obstacles et ombrages')
    expect(bloc).toHaveTextContent('Largeur du mur libre (cm)')
  })

  it('plusieurs photos d’un même emplacement portent un numéro, une seule n’en porte pas (T18)', async () => {
    const toiture = VISITE_INCOMPLETE.checklist[0]
    const slot = toiture.slots[0]
    getVisite.mockResolvedValue({
      data: {
        ...VISITE_INCOMPLETE,
        checklist: [
          {
            ...toiture,
            slots: [
              { ...slot, photos: [slot.photos[0], { ...slot.photos[0], id: 41, filename: 'toit-2.jpg' }] },
              ...toiture.slots.slice(1),
            ],
          },
          ...VISITE_INCOMPLETE.checklist.slice(1),
        ],
      },
    })
    withProviders()
    expect(await screen.findByTestId('photo-numero-31')).toHaveTextContent('1')
    expect(screen.getByTestId('photo-numero-41')).toHaveTextContent('2')
    expect(screen.queryByTestId('photo-numero-32')).toBeNull()
  })

  it('croix de vignette : rien n’est supprimé sans confirmation nommée (AERR106)', async () => {
    const visitesApi = (await import('../../api/visitesApi')).default
    visitesApi.deleteVisitePhoto.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: 'Annoter la photo toit-1.jpg' }))
    await user.click(await screen.findByRole('button', { name: 'Supprimer la photo toit-1.jpg' }))
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('toit-1.jpg')
    expect(boite).toHaveTextContent('Vue générale du toit')
    await user.click(within(boite).getByRole('button', { name: 'Garder' }))
    expect(visitesApi.deleteVisitePhoto).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Annoter la photo toit-1.jpg' }))
    await user.click(await screen.findByRole('button', { name: 'Supprimer la photo toit-1.jpg' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    await vi.waitFor(() => expect(visitesApi.deleteVisitePhoto).toHaveBeenCalledTimes(1))
    expect(visitesApi.deleteVisitePhoto).toHaveBeenCalledWith('7', 31)
  })

  it('relecture en échec : saisie et onglets gardés, avis + Réessayer (AERR107)', async () => {
    const visitesApi = (await import('../../api/visitesApi')).default
    visitesApi.deleteVisitePhoto.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    withProviders()
    const form = await screen.findByTestId('visite-mesures-toiture')
    const champ = form.querySelector('#visite-mesure-toiture-longueur_m')
    await user.clear(champ)
    await user.type(champ, '9.5')
    // AVIS327 — quitter le champ l'enregistre puis relit la visite : on attend cette relecture.
    const lectures = getVisite.mock.calls.length
    await user.tab()
    await vi.waitFor(() => expect(getVisite.mock.calls.length).toBeGreaterThan(lectures))
    getVisite.mockRejectedValueOnce(new Error('réseau'))
    // une photo supprimée (confirmée) déclenche `recharger`
    await user.click(screen.getByRole('button', { name: 'Annoter la photo toit-1.jpg' }))
    await user.click(await screen.findByRole('button', { name: 'Supprimer la photo toit-1.jpg' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    // AVIS342 — sans réseau, le texte dit la conséquence : la visite gardée sur l'appareil est affichée.
    expect(await screen.findByTestId('visite-pas-a-jour'))
      .toHaveTextContent('Sans réseau : visite affichée telle que gardée sur ce téléphone.')
    expect(screen.queryByText(/la relecture a échoué/)).not.toBeInTheDocument()
    expect(screen.getByTestId('visite-mesures-toiture').querySelector('#visite-mesure-toiture-longueur_m').value).toBe('9.5')
    expect(screen.getByRole('tab', { name: 'Toiture' })).toBeInTheDocument()
    expect(screen.queryByText('Visite introuvable ou inaccessible.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await vi.waitFor(() => expect(screen.queryByTestId('visite-pas-a-jour')).not.toBeInTheDocument())
  })

  it('relecture REFUSÉE par le serveur (500) : « la relecture a échoué » reste dit (AVIS342)', async () => {
    const visitesApi = (await import('../../api/visitesApi')).default
    visitesApi.deleteVisitePhoto.mockResolvedValue({ data: {} })
    const user = userEvent.setup()
    withProviders()
    await screen.findByTestId('visite-mesures-toiture')
    getVisite.mockRejectedValueOnce(Object.assign(new Error('500'), { response: { status: 500, data: {} } }))
    await user.click(screen.getByRole('button', { name: 'Annoter la photo toit-1.jpg' }))
    await user.click(await screen.findByRole('button', { name: 'Supprimer la photo toit-1.jpg' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    expect(await screen.findByTestId('visite-pas-a-jour'))
      .toHaveTextContent('Visite pas à jour — la relecture a échoué.')
  })

  it('premier chargement rejeté : « Visite introuvable ou inaccessible. » (AERR107)', async () => {
    getVisite.mockRejectedValueOnce(new Error('404'))
    withProviders()
    expect(await screen.findByText('Visite introuvable ou inaccessible.')).toBeInTheDocument()
  })

  it('la saisie non enregistrée survit au changement d’onglet', async () => {
    const user = userEvent.setup()
    withProviders()
    const form = await screen.findByTestId('visite-mesures-toiture')
    const champ = form.querySelector('#visite-mesure-toiture-longueur_m')
    await user.clear(champ)
    await user.type(champ, '9.5')
    await user.click(screen.getByRole('tab', { name: 'Tableau électrique' }))
    expect(form).not.toBeVisible()
    await user.click(screen.getByRole('tab', { name: 'Toiture' }))
    expect(screen.getByTestId('visite-mesures-toiture').querySelector('#visite-mesure-toiture-longueur_m').value).toBe('9.5')
    // AVIS327 — quitter le champ (changer d'onglet) l'a enregistré.
    expect(patchVisiteMesures.mock.calls.at(-1)[2]).toMatchObject({ longueur_m: 9.5 })
  })

  it('la tuile « à refaire » montre le motif serveur', async () => {
    withProviders()
    expect(await screen.findByText('Photo floue — reprendre l’antenne côté est.')).toBeInTheDocument()
  })

  it('« Terminer » reste désactivé tant que la visite est incomplète (completude.complet=false)', async () => {
    withProviders()
    // T12 — incomplète : « Vérifier et terminer » n'existe pas, seul « Voir ce qui manque » est offert.
    expect(await screen.findByRole('button', { name: 'Voir ce qui manque' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /vérifier et terminer/i })).toBeNull()
    expect(terminerVisite).not.toHaveBeenCalled()
  })

  it.each([
    ['En route', null], ['Arrivé', '2026-12-10T08:00:00Z'],
  ])('Z22 — visite pas encore commencée : « %s » porte le repère du geste', async (nom, depart) => {
    getVisite.mockResolvedValue({
      data: { ...VISITE_INCOMPLETE, statut: 'brouillon', en_route_le: depart, arrivee_le: null },
    })
    withProviders()
    const bouton = await screen.findByRole('button', { name: nom })
    await waitFor(() => expect(bouton).toHaveAttribute('data-aide', 'geste-terminer-visite'))
  })

  it.each([
    ['une vraie visite : aucun repère', false, null],
    ['la visite d’exemple : le repère', true, 'geste-terminer-visite'],
  ])('Prise en main, tant qu’elle s’exerce — %s', async (_cas, exemple, attendu) => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi'))
    getVisite.mockResolvedValue({
      data: { ...VISITE_INCOMPLETE, exemple, statut: 'brouillon', en_route_le: null, arrivee_le: null },
    })
    withProviders()
    const bouton = await screen.findByRole('button', { name: 'En route' })
    await waitFor(() => expect(lirePriseEnMain).toHaveBeenCalled())
    await new Promise((r) => { setTimeout(r, 0) })
    expect(bouton.getAttribute('data-aide')).toBe(attendu)
  })

  it('« Terminer » est activé quand completude.complet=true', async () => {
    getVisite.mockResolvedValue({
      data: { ...VISITE_INCOMPLETE, completude: { complet: true, manquants: [] } },
    })
    withProviders()
    const bouton = await screen.findByRole('button', { name: /vérifier et terminer/i })
    expect(bouton).not.toBeDisabled()
    // Rejeu CSV11 (390 px) : la barre passe AU-DESSUS de la barre d'onglets
    // de l'app (`--z-sticky`), sinon le pouce touche la navigation.
    expect(screen.getByTestId('visite-barre-terminer').className)
      .toContain('z-[var(--z-sticky-raised)]')
  })

  it('le panneau devis n’affiche jamais prix_achat (le serveur ne l’envoie pas, l’écran n’en ajoute pas)', async () => {
    withProviders()
    const panneau = await screen.findByTestId('visite-client-devis-panel')
    expect(panneau.textContent).not.toMatch(/prix.?achat/i)
    expect(panneau).toHaveTextContent('DEV-202609-0012')
  })

  it('le formulaire mesures : inputs numériques step="any" + form noValidate (aucun nombre tapé avalé/rejeté)', async () => {
    withProviders()
    await screen.findByTestId('visite-mesures-toiture')
    const input = screen.getByLabelText(/Longueur de la zone utile/i)
    expect(input).toHaveAttribute('step', 'any')
    expect(input.closest('form')).toHaveAttribute('novalidate')
  })

  it('affiche le panneau client (VT7) : adresse, devis ; le contact vit dans l’en-tête (AVIS324)', async () => {
    withProviders()
    const panneau = await screen.findByTestId('visite-client-devis-panel')
    expect(panneau).toHaveTextContent('Quartier Démo, Bouskoura')
    // AVIS56 — plus de lien wa.me nu : le bouton WhatsApp (messages rédigés) est celui de l'en-tête.
    expect(within(screen.getByTestId('visite-entete')).getByRole('button', { name: /whatsapp/i })).toBeInTheDocument()
    expect(within(panneau).queryByRole('button', { name: /whatsapp/i })).not.toBeInTheDocument()
    expect(within(panneau).queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument()
  })
})

// VISITE-QUALIF — bloc « Qualification client », placé juste avant l'action
// Terminer : défauts pré-sélectionnés, rappel non bloquant si jamais
// enregistrée, aucun rappel une fois enregistrée, résumé lecture seule.
describe('VisiteWizardPage — VISITE-QUALIF', () => {
  it('affiche le bloc Qualification client sans réponse présélectionnée (AVIS52)', async () => {
    withProviders()
    const bloc = await screen.findByTestId('visite-qualification')
    expect(bloc).toHaveTextContent('Qualification client')
    expect(screen.getByRole('button', { name: 'Tiède' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('« Terminer » sans qualification : la page Vérifier le DIT, seul le clic assumé termine', async () => {
    // Le retour vers l'historique du lead part au moment de terminer/ — une
    // qualification enregistrée après coup n'y serait plus. AVIS22 : la page
    // « Vérifier » affiche « Non enregistrée » et le bouton devient
    // « Terminer sans qualification » : seul CE clic assumé termine.
    getVisite.mockResolvedValue({
      data: { ...VISITE_INCOMPLETE, completude: { complet: true, manquants: [] } },
    })
    terminerVisite.mockResolvedValue({
      data: { ...VISITE_INCOMPLETE, statut: 'terminee', completude: { complet: true, manquants: [] } },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer/i }))
    expect(terminerVisite).not.toHaveBeenCalled()
    expect(screen.getByTestId('verifier-qualification')).toHaveTextContent('Non enregistrée')
    expect(screen.queryByRole('button', { name: /^terminer la visite$/i })).not.toBeInTheDocument()
    const assume = await screen.findByRole(
      'button', { name: /terminer sans qualification/i })
    await user.click(assume)
    expect(terminerVisite).toHaveBeenCalledWith('7', expect.objectContaining({ silencieuxExpiration: true }))
    // Laisse le POST terminer/ (mocké résolu) se résoudre avant la fin du test
    // — sinon la mise à jour d'état arrive après le démontage (act warning).
    // AVIS326 — l'écran de fin remplace le toast de fin.
    await screen.findByTestId('visite-fin')
  })

  it('« Terminer » avec une qualification déjà enregistrée ne déclenche AUCUN rappel', async () => {
    getVisite.mockResolvedValue({
      data: {
        ...VISITE_INCOMPLETE,
        completude: { complet: true, manquants: [] },
        qualification: {
          temperature: 'chaud', devis: 'convient', devis_details: '', decideur: 'seul',
          frein: 'aucun', declencheur: 'economies', rappel: 'demain_matin', conseil_closing: '',
        },
      },
    })
    terminerVisite.mockResolvedValue({ data: { ...VISITE_INCOMPLETE, statut: 'terminee' } })
    const user = userEvent.setup()
    withProviders()
    await terminerViaVerifier(user)
    expect(toastMessage).not.toHaveBeenCalled()
    expect(terminerVisite).toHaveBeenCalledWith('7', expect.objectContaining({ silencieuxExpiration: true }))
    // AVIS326 — l'écran de fin remplace le toast de fin.
    await screen.findByTestId('visite-fin')
  })

  it('visite non modifiable (validée) : résumé lecture seule, jamais les chips interactives', async () => {
    getVisite.mockResolvedValue({
      data: {
        ...VISITE_INCOMPLETE,
        modifiable: false,
        raison_lecture_seule: 'Visite déjà validée.',
        completude: { complet: true, manquants: [] },
        qualification: {
          temperature: 'froid', devis: 'nouveau', devis_details: 'Toit trop petit', decideur: 'seul',
          frein: 'timing', declencheur: 'ecologie', rappel: 'cette_semaine', conseil_closing: '',
        },
      },
    })
    withProviders()
    const bloc = await screen.findByTestId('visite-qualification')
    expect(bloc).toHaveTextContent('Froid')
    expect(screen.queryByRole('button', { name: /enregistrer la qualification/i })).not.toBeInTheDocument()
  })

  it('AVIS326 : visite terminée mais `modifiable: true` servi → lecture seule quand même', async () => {
    getVisite.mockResolvedValue({
      data: { ...VISITE_INCOMPLETE, statut: 'terminee', modifiable: true, completude: { complet: true, manquants: [] } },
    })
    withProviders()
    await screen.findByTestId('visite-qualification')
    expect(screen.queryByRole('button', { name: /enregistrer les mesures/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /enregistrer la qualification/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Supprimer la photo/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter une photo' })).not.toBeInTheDocument()
  })
})

/* AGR422 — gabarit « relevé du point d'eau » : le mock est l'`exemple_point_eau`
   du contrat partagé `visite_terrain.json` (check_api_shapes), jamais inventé. */
describe('VisiteWizardPage — AGR422 (gabarit point_eau)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const POINT_EAU = { ...contrat.exemple_point_eau, qualification: null }

  const catId = (categorie, cle) => `visite-mesure-${categorie}-${cle}`

  it('titre « Visite de relevé du point d’eau », jamais de champ de toit', async () => {
    getVisite.mockResolvedValue({ data: POINT_EAU })
    withProviders()
    expect(await screen.findByText('Visite de relevé du point d’eau')).toBeInTheDocument()
    expect(screen.queryByText('Longueur de la zone utile')).not.toBeInTheDocument()
    expect(screen.queryByText('Orientation')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /calage du toit/i })).not.toBeInTheDocument()
  })

  it('l’ordre des onglets suit le gabarit servi', async () => {
    getVisite.mockResolvedValue({ data: POINT_EAU })
    withProviders()
    await screen.findByText('Visite de relevé du point d’eau')
    const onglets = screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))
    expect(onglets).toEqual(POINT_EAU.checklist.map((c) => c.libelle))
  })

  it('le schéma de mesures reprend les codes ET les choix du contrat, tels quels', () => {
    const gabarit = contrat.gabarit_point_eau
    for (const [categorie, bloc] of Object.entries(gabarit)) {
      const schema = MESURES_SCHEMA[categorie]
      expect(schema, categorie).toBeTruthy()
      expect(schema.map((c) => c.key), categorie).toEqual(Object.keys(bloc.mesures))
      for (const champ of schema) {
        const def = bloc.mesures[champ.key]
        expect(champ.label, champ.key).toBe(def.libelle)
        if (def.type === 'choix') {
          expect(champ.options.map((o) => o.value), champ.key).toEqual(def.choix)
          for (const o of champ.options) expect(o.label.trim().length).toBeGreaterThan(0)
        }
      }
    }
    // Le gabarit toiture est inchangé.
    expect(MESURES_SCHEMA.toiture.map((c) => c.key)).toEqual([
      'longueur_m', 'largeur_m', 'toit_plat', 'pente_deg', 'orientation',
      'type_couverture', 'etat_couverture', 'obstacles_notes',
    ])
  })

  it('on saisit une mesure (12,5 jamais arrondi) et on coche « non mesurable »', async () => {
    getVisite.mockResolvedValue({ data: POINT_EAU })
    const user = userEvent.setup()
    withProviders()
    const niveau = await screen.findByLabelText(/Niveau statique \(pompe arrêtée\)/)
    expect(niveau.id).toBe(catId('point_eau', 'niveau_statique_m'))
    expect(niveau).toHaveAttribute('step', 'any')
    await user.clear(niveau)
    await user.type(niveau, '12.5')
    expect(niveau).toHaveValue(12.5)
    const caseDebit = await screen.findByRole('checkbox', { name: 'Débit non mesurable sur place' })
    expect(caseDebit).not.toBeChecked()
    await user.click(caseDebit)
    expect(caseDebit).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Niveau non mesurable sur place' })).toBeInTheDocument()
  })

  it('chaque catégorie du gabarit affiche ses mesures et le tri-état n’enregistre pas « Non » sans réponse', async () => {
    getVisite.mockResolvedValue({ data: POINT_EAU })
    const user = userEvent.setup()
    withProviders()
    await screen.findByText('Visite de relevé du point d’eau')
    for (const categorie of ['pompe_existante', 'electricite', 'site_pv', 'administratif']) {
      const libelle = POINT_EAU.checklist.find((c) => c.categorie === categorie).libelle
      await user.click(screen.getByRole('tab', { name: libelle }))
      const form = await screen.findByTestId(`visite-mesures-${categorie}`)
      for (const champ of MESURES_SCHEMA[categorie]) {
        expect(form.querySelector(`#${catId(categorie, champ.key)}`), `${categorie}.${champ.key}`).toBeTruthy()
      }
    }
    // « compteur_eau » (requis) vaut null dans l'exemple : le sélecteur reste
    // sur « pas encore relevé ».
    expect(screen.getByLabelText("Compteur d'eau sur le forage")).toHaveTextContent('pas encore relevé')
  })

  it('terminer sans aucun champ de toit : activé dès que le serveur dit complet', async () => {
    getVisite.mockResolvedValue({
      data: { ...POINT_EAU, completude: { complet: true, manquants: [] } },
    })
    withProviders()
    const bouton = await screen.findByRole('button', { name: /vérifier et terminer/i })
    expect(bouton).not.toBeDisabled()
    expect(screen.queryByText('Longueur de la zone utile')).not.toBeInTheDocument()
  })

  it('la complétude vient TOUJOURS du serveur : manquants affichés tels quels', async () => {
    getVisite.mockResolvedValue({ data: POINT_EAU })
    withProviders()
    const bloc = await screen.findByTestId('visite-manquants')
    for (const m of POINT_EAU.completude.manquants) expect(bloc).toHaveTextContent(m.libelle)
    expect(await screen.findByRole('button', { name: 'Voir ce qui manque' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /vérifier et terminer/i })).toBeNull()
  })

  it('une visite toiture garde son titre (nom du client) et ses champs', async () => {
    getVisite.mockResolvedValue({ data: { ...VISITE_INCOMPLETE, gabarit: 'toiture' } })
    withProviders()
    expect(await screen.findByRole('heading', { name: 'Client Démo' })).toBeInTheDocument()
    expect(screen.getByLabelText('Longueur de la zone utile (m)')).toBeInTheDocument()
  })

  it('AVIS53 (correction T3) — le formulaire affiche le libellé SERVI (checklist[].champs[].libelle)', async () => {
    getVisite.mockResolvedValue({
      data: {
        ...VISITE_INCOMPLETE,
        gabarit: 'toiture',
        checklist: VISITE_INCOMPLETE.checklist.map((c) => (c.categorie === 'toiture'
          ? { ...c, champs: [{ code: 'pente_deg', libelle: 'Pente du toit (°)' }] } : c)),
      },
    })
    withProviders()
    expect(await screen.findByLabelText('Pente du toit (°)')).toBeInTheDocument()
  })
})

/* CIQ609 — gabarit `ci` (site professionnel) : le mock est l'`exemple_ci` du
   contrat partagé `visite_terrain.json` (check_api_shapes), jamais inventé.
   L'exemple ne porte qu'une catégorie de checklist : les onglets sont dérivés
   des catégories du contrat `gabarit_ci`. */
describe('VisiteWizardPage — CIQ609 (gabarit ci)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const CATEGORIES_CI = Object.keys(contrat.gabarit_ci)
  const CI = {
    ...contrat.exemple_ci,
    qualification: null,
    checklist: CATEGORIES_CI.map((categorie) => ({ categorie, libelle: categorie, slots: [] })),
  }
  const catId = (categorie, cle) => `visite-mesure-${categorie}-${cle}`

  beforeEach(() => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    getVisite.mockResolvedValue({ data: CI })
  })

  it('titre « Visite technique — site professionnel », jamais de champ de toit résidentiel', async () => {
    withProviders()
    expect(await screen.findByText('Visite technique — site professionnel')).toBeInTheDocument()
    expect(screen.queryByText('Longueur de la zone utile')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /calage du toit/i })).not.toBeInTheDocument()
  })

  it('le schéma reprend les codes, libellés et choix du contrat gabarit_ci, tels quels', () => {
    for (const [categorie, bloc] of Object.entries(contrat.gabarit_ci)) {
      const schema = MESURES_SCHEMA_CI[categorie]
      expect(schema, categorie).toBeTruthy()
      expect(schema.map((c) => c.key), categorie).toEqual(Object.keys(bloc.mesures))
      for (const champ of schema) {
        const def = bloc.mesures[champ.key]
        expect(champ.label, champ.key).toBe(def.libelle)
        if (def.type === 'choix') {
          expect(champ.options.map((o) => o.value), champ.key).toEqual(def.choix)
        }
      }
    }
    // Les champs d'une zone sont ceux de l'exemple servi.
    const zone = contrat.exemple_ci.mesures.toiture_ci.zones_toiture[0]
    const forme = MESURES_SCHEMA_CI.toiture_ci[0].forme
    expect(['id', ...forme.map((c) => c.key)].sort()).toEqual(Object.keys(zone).sort())
    // Gabarits toiture et point_eau : schémas inchangés.
    expect(MESURES_SCHEMA.cheminement.map((c) => c.key)).toEqual(['longueur_estimee_m'])
  })

  it('l’ordre des onglets suit la checklist servie', async () => {
    withProviders()
    await screen.findByText('Visite technique — site professionnel')
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(CATEGORIES_CI)
  })

  it('ajoute une 2e zone de toiture et enregistre les deux, sans arrondir un nombre tapé', async () => {
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'toiture_ci' }))
    const form = await screen.findByTestId('visite-mesures-toiture_ci')
    expect(form.querySelectorAll('[data-testid^="visite-ligne-zones_toiture-"]')).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Ajouter une zone' }))
    expect(form.querySelectorAll('[data-testid^="visite-ligne-zones_toiture-"]')).toHaveLength(2)
    const nom = form.querySelector(`#${catId('toiture_ci', 'zones_toiture-z2-libelle')}`)
    await user.type(nom, 'Atelier sud')
    const pente = form.querySelector(`#${catId('toiture_ci', 'zones_toiture-z2-pente_deg')}`)
    expect(pente).toHaveAttribute('step', 'any')
    await user.type(pente, '12.5')
    expect(pente).toHaveValue(12.5)
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    const [visiteId, categorie, valeurs] = patchVisiteMesures.mock.calls.at(-1)
    expect([String(visiteId), categorie]).toEqual(['7', 'toiture_ci'])
    expect(valeurs.zones_toiture.map((z) => z.id)).toEqual(['z1', 'z2'])
    expect(valeurs.zones_toiture[1]).toMatchObject({ libelle: 'Atelier sud', pente_deg: 12.5 })
  })

  it('supprime une zone', async () => {
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'toiture_ci' }))
    const form = await screen.findByTestId('visite-mesures-toiture_ci')
    await user.click(screen.getByRole('button', { name: 'Supprimer zone 1' }))
    expect(form.querySelectorAll('[data-testid^="visite-ligne-zones_toiture-"]')).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls[0][2].zones_toiture).toEqual([])
  })

  it('« non relevé » + motif : l’état du serveur est repris, et un nouveau part avec son motif', async () => {
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'comptage' }))
    const form = await screen.findByTestId('visite-mesures-comptage')
    // Venu du serveur (`exemple_ci._non_releves`) : puissance souscrite.
    const deja = form.querySelector(`#${catId('comptage', 'puissance_souscrite_kva_constatee')}-nr`)
    expect(deja).toBeChecked()
    expect(form.querySelector(`#${catId('comptage', 'puissance_souscrite_kva_constatee')}`)).toBeDisabled()
    // Nouveau : type de compteur non relevé, site fermé.
    const caseType = form.querySelector(`#${catId('comptage', 'type_compteur')}-nr`)
    // AVIS344 — replié : un lien, ni case ni motif tant que rien n'est déclaré non relevé.
    expect(caseType.tagName).toBe('BUTTON')
    expect(caseType).toHaveTextContent('Je n’ai pas pu le relever')
    expect(form.querySelector(`#${catId('comptage', 'type_compteur')}-motif`)).toBeNull()
    await user.click(caseType)
    expect(form.querySelector(`#${catId('comptage', 'type_compteur')}-nr`)).toBeChecked()
    await user.click(form.querySelector(`#${catId('comptage', 'type_compteur')}-motif`))
    await user.click(await screen.findByRole('option', { name: 'Site fermé' }))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls.at(-1)[2]._non_releves).toEqual({
      puissance_souscrite_kva_constatee: 'a_faire_par_electricien',
      type_compteur: 'site_ferme',
    })
  })

  it('« Sur la fiche : … » + Confirmer enregistre la valeur déclarée, une seule touche', async () => {
    getVisite.mockResolvedValue({
      data: {
        ...CI,
        mesures: { ...CI.mesures, comptage: { ...CI.mesures.comptage, puissance_souscrite_kva_constatee: null } },
        _non_releves: {},
      },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'comptage' }))
    const form = await screen.findByTestId('visite-mesures-comptage')
    const { libelle, valeur } = contrat.exemple_ci.declare.comptage.puissance_souscrite_kva_constatee
    expect(form).toHaveTextContent(`Sur la fiche : ${libelle}`)
    expect(form).not.toHaveTextContent(/déclaré au téléphone/i)
    await user.click(within(form).getByRole('button', { name: 'Confirmer' }))
    const [visiteId, categorie, valeurs] = patchVisiteMesures.mock.calls[0]
    expect([String(visiteId), categorie]).toEqual(['7', 'comptage'])
    expect(valeurs.puissance_souscrite_kva_constatee).toBe(valeur)
  })

  it('aucun « Sur la fiche » quand la mesure est déjà saisie ou que le lead ne porte rien', async () => {
    getVisite.mockResolvedValue({ data: { ...CI, declare: {} } })
    withProviders()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: 'comptage' }))
    const form = await screen.findByTestId('visite-mesures-comptage')
    expect(form).not.toHaveTextContent('Sur la fiche')
    expect(within(form).queryByRole('button', { name: 'Confirmer' })).not.toBeInTheDocument()
  })

  it('l’erreur du serveur s’affiche sous le champ fautif (motif manquant)', async () => {
    patchVisiteMesures.mockRejectedValue({
      response: { data: { erreurs: { '_non_releves.type_compteur': 'Motif requis pour Type de compteur.' } } },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'comptage' }))
    const form = await screen.findByTestId('visite-mesures-comptage')
    await user.click(form.querySelector(`#${catId('comptage', 'type_compteur')}-nr`))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(await screen.findByText('Motif requis pour Type de compteur.')).toBeInTheDocument()
  })

  it('tous les booléens sont des tri-états : jamais un « Non » enregistré sans réponse', async () => {
    getVisite.mockResolvedValue({
      data: { ...CI, mesures: { ...CI.mesures, tableau_general: { ...CI.mesures.tableau_general, parafoudre_existant: null } } },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'tableau_general' }))
    const form = await screen.findByTestId('visite-mesures-tableau_general')
    expect(screen.getByLabelText('Parafoudre existant')).toHaveTextContent('pas encore relevé')
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls[0][2].parafoudre_existant).toBeNull()
    expect(form.querySelector('form')).toHaveAttribute('novalidate')
  })

  it('terminer : activé dès que le serveur dit complet', async () => {
    getVisite.mockResolvedValue({
      data: { ...CI, completude: { complet: true, manquants: [] }, qualification: contrat.exemple.qualification },
    })
    terminerVisite.mockResolvedValue({ data: { ...CI, statut: 'terminee' } })
    const user = userEvent.setup()
    withProviders()
    await terminerViaVerifier(user)
    expect(terminerVisite).toHaveBeenCalledWith('7', expect.objectContaining({ silencieuxExpiration: true }))
    // AVIS326 — l'écran de fin remplace le toast de fin.
    await screen.findByTestId('visite-fin')
  })

  it('la complétude vient TOUJOURS du serveur : manquants affichés tels quels', async () => {
    withProviders()
    const bloc = await screen.findByTestId('visite-manquants')
    for (const m of CI.completude.manquants) expect(bloc).toHaveTextContent(m.libelle)
    expect(await screen.findByRole('button', { name: 'Voir ce qui manque' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /vérifier et terminer/i })).toBeNull()
  })

  it('le décideur « propriétaire tiers » est proposé', async () => {
    withProviders()
    await screen.findByText('Visite technique — site professionnel')
    expect(screen.getByRole('button', { name: 'Le propriétaire (un tiers) décide' })).toBeInTheDocument()
  })
})

/* CIQ653 — catégorie « site commerce » : le mock est l'`exemple_ci_commerce` du
   contrat partagé `visite_terrain.json` (check_api_shapes), jamais inventé. */
describe('VisiteWizardPage — CIQ653 (site commerce)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const SITE_CONTRAT = contrat.gabarit_ci_site_commerce.site_commerce
  const COMMERCE = contrat.exemple_ci_commerce
  const tuile = (code, libelle) => ({
    ...COMMERCE.checklist[0].slots[0], code, libelle, requis: false, etat: 'manquant', photos: [],
  })
  const visite = (slots, mesures = COMMERCE.mesures) => ({
    ...COMMERCE,
    qualification: null,
    mesures,
    checklist: [
      { categorie: 'site_commerce', libelle: 'Site commerce', slots },
      ...Object.keys(contrat.gabarit_ci).map((categorie) => ({ categorie, libelle: categorie, slots: [] })),
    ],
  })
  const catId = (cle) => `visite-mesure-site_commerce-${cle}`

  beforeEach(() => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    getVisite.mockResolvedValue({ data: visite([tuile('secours_existant', 'Secours existant')]) })
  })

  it('le schéma reprend les codes, libellés et choix du contrat, tels quels', () => {
    const schema = MESURES_SCHEMA_CI.site_commerce
    expect(schema.map((c) => c.key)).toEqual(Object.keys(SITE_CONTRAT.mesures))
    for (const champ of schema) {
      const def = SITE_CONTRAT.mesures[champ.key]
      expect(champ.label, champ.key).toBe(def.libelle)
      if (def.type === 'choix') expect(champ.options.map((o) => o.value), champ.key).toEqual(def.choix)
    }
    const circuits = schema.find((c) => c.key === 'circuits_critiques')
    expect(circuits.forme.map((c) => c.key)).toEqual(Object.keys(SITE_CONTRAT.mesures.circuits_critiques.forme))
    expect(circuits.forme[0].options.map((o) => o.value)).toEqual(['froid', 'medical', 'informatique', 'cuisine', 'autre'])
  })

  it('l’exemple servi se rend avec tous ses champs (aucun champ du contrat oublié)', async () => {
    withProviders()
    await screen.findByText('Visite technique — site professionnel')
    const form = await screen.findByTestId('visite-mesures-site_commerce')
    for (const champ of MESURES_SCHEMA_CI.site_commerce) {
      if (champ.type === 'list') {
        expect(form.querySelector(`[data-testid="visite-liste-${champ.key}"]`), champ.key).toBeTruthy()
      } else {
        expect(form.querySelector(`#${catId(champ.key)}`), champ.key).toBeTruthy()
      }
    }
    expect(screen.getByLabelText("Horaires et jours d'ouverture")).toHaveValue('11 h–23 h, 7/7')
    expect(form.querySelector('form')).toHaveAttribute('novalidate')
  })

  it('saisie : horaires, circuit critique, besoin de continuité — le PATCH porte les clés du contrat', async () => {
    getVisite.mockResolvedValue({
      data: visite([tuile('secours_existant', 'Secours existant')], {
        ...COMMERCE.mesures,
        site_commerce: Object.fromEntries(Object.keys(SITE_CONTRAT.mesures).map((k) => [k, k === 'circuits_critiques' ? [] : null])),
      }),
    })
    const user = userEvent.setup()
    withProviders()
    const form = await screen.findByTestId('visite-mesures-site_commerce')
    await user.type(screen.getByLabelText("Horaires et jours d'ouverture"), '8 h–20 h, lun–sam')
    await user.click(screen.getByRole('button', { name: 'Ajouter un circuit critique' }))
    await user.click(form.querySelector('#visite-mesure-site_commerce-circuits_critiques-0-circuit'))
    await user.click(await screen.findByRole('option', { name: 'Matériel médical' }))
    // AVIS328 — un tri-état se répond par le bouton « Oui ».
    await user.click(within(screen.getByRole('group', { name: 'Besoin de continuité de service' })).getByRole('button', { name: 'Oui' }))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    const valeurs = patchVisiteMesures.mock.calls.at(-1)[2]
    expect(Object.keys(valeurs).sort()).toEqual([...Object.keys(SITE_CONTRAT.mesures), '_non_releves'].sort())
    expect(valeurs.horaires_constates).toBe('8 h–20 h, lun–sam')
    expect(valeurs.circuits_critiques).toEqual([{ circuit: 'medical', precision: null }])
    expect(valeurs.besoin_continuite_service).toBe(true)
    // Un booléen jamais répondu reste « pas encore relevé » (null), jamais « Non ».
    expect(valeurs.secours_ups).toBeNull()
    // ACVI57 — tous les onglets montés : les requêtes par rôle coûtent plus cher.
  }, 60000)

  it('l’erreur du serveur s’affiche sous le champ fautif', async () => {
    patchVisiteMesures.mockRejectedValue({
      response: { data: { erreurs: { categorie: '« Catégorie du site » : valeur inconnue « casino ».' } } },
    })
    const user = userEvent.setup()
    withProviders()
    await screen.findByTestId('visite-mesures-site_commerce')
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(await screen.findByText('« Catégorie du site » : valeur inconnue « casino ».')).toBeInTheDocument()
  })

  it('la pièce « accord du propriétaire » n’est affichée que si le serveur la sert', async () => {
    withProviders()
    await screen.findByTestId('visite-slot-secours_existant')
    expect(screen.queryByTestId('visite-slot-accord_proprietaire')).not.toBeInTheDocument()
  })

  it('serveur : lead locataire → la tuile « accord du propriétaire » est présente', async () => {
    getVisite.mockResolvedValue({
      data: visite([tuile('secours_existant', 'Secours existant'), tuile('accord_proprietaire', 'Accord du propriétaire')]),
    })
    withProviders()
    expect(await screen.findByTestId('visite-slot-accord_proprietaire')).toHaveTextContent('Accord du propriétaire')
  })

  it('terminer : activé dès que le serveur dit complet', async () => {
    getVisite.mockResolvedValue({
      data: { ...visite([tuile('secours_existant', 'Secours existant')]), completude: { complet: true, manquants: [] }, qualification: contrat.exemple.qualification },
    })
    terminerVisite.mockResolvedValue({ data: { ...COMMERCE, statut: 'terminee' } })
    const user = userEvent.setup()
    withProviders()
    await terminerViaVerifier(user)
    expect(terminerVisite).toHaveBeenCalledWith('7', expect.objectContaining({ silencieuxExpiration: true }))
    // AVIS326 — l'écran de fin remplace le toast de fin.
    await screen.findByTestId('visite-fin')
  })

  it('enregistrer → rouvrir → enregistrer sans toucher = même PATCH', async () => {
    const user = userEvent.setup()
    const premier = withProviders()
    await screen.findByTestId('visite-mesures-site_commerce')
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    const p1 = patchVisiteMesures.mock.calls[0][2]
    premier.unmount()
    // Le serveur rend la valeur normalisée : on rouvre dessus.
    getVisite.mockResolvedValue({
      data: visite([tuile('secours_existant', 'Secours existant')], { ...COMMERCE.mesures, site_commerce: JSON.parse(JSON.stringify(p1)) }),
    })
    withProviders()
    await screen.findByTestId('visite-mesures-site_commerce')
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls[1][2]).toEqual(p1)
  })
})

/* CIQ661 — supplément MT : le mock est l'`exemple_ci_mt` du contrat partagé
   `visite_terrain.json` (check_api_shapes), jamais inventé. Les catégories du
   supplément sont SERVIES par le serveur quand le niveau constaté vaut `mt`. */
describe('VisiteWizardPage — CIQ661 (supplément MT)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const SUPPLEMENT = contrat.gabarit_ci_supplement_mt
  const CATEGORIES_MT = Object.keys(SUPPLEMENT)
  const MT = contrat.exemple_ci_mt
  const tuile = (code) => ({
    ...MT.checklist[0].slots[0], code, libelle: code, requis: true, etat: 'manquant', photos: [],
  })
  const bloc = (categorie) => ({
    categorie,
    libelle: categorie,
    slots: Object.keys(SUPPLEMENT[categorie]?.photos ?? {}).map(tuile),
  })
  const SOCLE = Object.keys(contrat.gabarit_ci).map((categorie) => ({ categorie, libelle: categorie, slots: [] }))
  const visiteMt = { ...MT, qualification: null, checklist: [...SOCLE, ...CATEGORIES_MT.map(bloc)] }
  const visiteBt = {
    ...visiteMt,
    mesures: { ...MT.mesures, comptage: { ...MT.mesures.comptage, niveau_tension_constate: 'bt' } },
    checklist: SOCLE,
  }
  const catId = (categorie, cle) => `visite-mesure-${categorie}-${cle}`

  beforeEach(() => {
    patchVisiteMesures.mockResolvedValue({ data: {} })
    getVisite.mockResolvedValue({ data: visiteMt })
  })

  it('le schéma reprend les codes, libellés, choix et formes du contrat, tels quels', () => {
    for (const [categorie, def] of Object.entries(SUPPLEMENT)) {
      const schema = MESURES_SCHEMA_CI[categorie]
      expect(schema, categorie).toBeTruthy()
      expect(schema.map((c) => c.key), categorie).toEqual(Object.keys(def.mesures))
      for (const champ of schema) {
        const mesure = def.mesures[champ.key]
        expect(champ.label, champ.key).toBe(mesure.libelle)
        if (mesure.type === 'choix') expect(champ.options.map((o) => o.value), champ.key).toEqual(mesure.choix)
        if (mesure.type === 'liste') {
          expect(champ.forme.map((c) => c.key), champ.key).toEqual(Object.keys(mesure.forme))
        }
      }
    }
  })

  it('MT servi : les catégories du supplément s’affichent, dans l’ordre servi', async () => {
    withProviders()
    await screen.findByText('Visite technique — site professionnel')
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual([
      ...Object.keys(contrat.gabarit_ci), ...CATEGORIES_MT,
    ])
  })

  it('passer le niveau à MT fait apparaître le supplément (rechargé depuis le serveur)', async () => {
    getVisite.mockResolvedValueOnce({ data: visiteBt }).mockResolvedValue({ data: visiteMt })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'comptage' }))
    expect(screen.queryByRole('tab', { name: 'poste_mt' })).not.toBeInTheDocument()
    await user.click(await screen.findByLabelText('Niveau de tension constaté'))
    await user.click(await screen.findByRole('option', { name: 'Moyenne tension (MT)' }))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls[0][2].niveau_tension_constate).toBe('mt')
    expect(await screen.findByRole('tab', { name: 'poste_mt' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'reseau_assurance' })).toBeInTheDocument()
  })

  it('les tuiles photo du poste (cellule, plaque) et des factures sont servies et prises en photo', async () => {
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'poste_mt' }))
    expect(await screen.findByTestId('visite-slot-cellule_mt')).toHaveTextContent('Ajouter une photo')
    expect(screen.getByTestId('visite-slot-transformateur_plaque')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'factures_mt' }))
    expect(await screen.findByTestId('visite-slot-factures_mt')).toHaveTextContent('Ajouter une photo')
  })

  it('la source du cos φ est obligatoire : l’erreur serveur s’affiche sous le champ', async () => {
    patchVisiteMesures.mockRejectedValue({
      response: { data: { erreurs: { source_cos_phi: '« Source du cos φ » est obligatoire dès que « cos φ constaté » est saisi.' } } },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'factures_mt' }))
    const form = await screen.findByTestId('visite-mesures-factures_mt')
    const cos = form.querySelector(`#${catId('factures_mt', 'cos_phi_constate')}`)
    expect(cos).toHaveAttribute('step', 'any')
    await user.type(cos, '0.82')
    expect(cos).toHaveValue(0.82)
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(await screen.findByText('« Source du cos φ » est obligatoire dès que « cos φ constaté » est saisi.')).toBeInTheDocument()
    expect(patchVisiteMesures.mock.calls[0][2].cos_phi_constate).toBe(0.82)
  })

  it('« non relevé » + motif sur une cellule : état du serveur repris, nouveau motif envoyé', async () => {
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'reactif_secours' }))
    const form = await screen.findByTestId('visite-mesures-reactif_secours')
    expect(form.querySelector(`#${catId('reactif_secours', 'condensateurs_kvar')}-nr`)).toBeChecked()
    expect(form.querySelector(`#${catId('reactif_secours', 'condensateurs_kvar')}`)).toBeDisabled()
    await user.click(form.querySelector(`#${catId('reactif_secours', 'condensateurs_etat')}-nr`))
    await user.click(form.querySelector(`#${catId('reactif_secours', 'condensateurs_etat')}-motif`))
    await user.click(await screen.findByRole('option', { name: 'Dangereux' }))
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls.at(-1)[2]._non_releves).toEqual({
      condensateurs_kvar: 'acces_refuse', condensateurs_etat: 'dangereux',
    })
  })

  it('un transformateur s’ajoute (nombre et kVA, jamais arrondis) ; la date ANRE est une date, les pièces des références', async () => {
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('tab', { name: 'poste_mt' }))
    const form = await screen.findByTestId('visite-mesures-poste_mt')
    await user.click(screen.getByRole('button', { name: 'Ajouter un transformateur' }))
    const kva = form.querySelector(`#${catId('poste_mt', 'transformateurs-1-kva')}`)
    expect(kva).toHaveAttribute('step', 'any')
    await user.type(kva, '630.5')
    expect(kva).toHaveValue(630.5)
    await user.click(screen.getByRole('button', { name: /enregistrer les mesures/i }))
    expect(patchVisiteMesures.mock.calls[0][2].transformateurs[1]).toMatchObject({ kva: 630.5, nb: null })
    await user.click(screen.getByRole('tab', { name: 'reseau_assurance' }))
    const reseau = await screen.findByTestId('visite-mesures-reseau_assurance')
    expect(reseau.querySelector(`#${catId('reseau_assurance', 'capacite_consultee_le')}`)).toHaveAttribute('type', 'date')
    expect(reseau.querySelector(`#${catId('reseau_assurance', 'profil_charge_mesure_fichier')}`)).toHaveAttribute('type', 'text')
    expect(reseau.querySelector('form')).toHaveAttribute('novalidate')
  })

  it('terminer : activé dès que le serveur dit complet', async () => {
    getVisite.mockResolvedValue({
      data: { ...visiteMt, completude: { complet: true, manquants: [] }, qualification: contrat.exemple.qualification },
    })
    terminerVisite.mockResolvedValue({ data: { ...visiteMt, statut: 'terminee' } })
    const user = userEvent.setup()
    withProviders()
    await terminerViaVerifier(user)
    expect(terminerVisite).toHaveBeenCalledWith('7', expect.objectContaining({ silencieuxExpiration: true }))
    // AVIS326 — l'écran de fin remplace le toast de fin.
    await screen.findByTestId('visite-fin')
  })
})

/* AVIS21 — chaque photo dit son état de synchro (texte + icône), lu dans la
   file : une photo prise hors réseau est « Enregistré sur l’appareil ». */
describe('VisiteWizardPage — AVIS21 (état de synchro par photo)', () => {
  const photo = () => new File([new Uint8Array([1, 2, 3])], 'toit.jpg', { type: 'image/jpeg' })
  // AVIS71 — l'écran vide la file à l'ouverture : une photo laissée en file
  // par le cas précédent serait rejouée ici (vrai comportement, autre cas).
  beforeEach(async () => { await binaryOutbox.clear() })

  it('photo hors réseau : « Photo 1 : Enregistré sur l’appareil », sans chargeur bloquant', async () => {
    uploadVisitePhoto.mockRejectedValue(Object.assign(new Error('Network Error'), { response: undefined }))
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-toiture_vue_generale')
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    await user.upload(within(tuile).getByTestId('camera-file-fallback'), photo())
    expect(await within(tuile).findByText('Photo 1 : Enregistré sur l’appareil')).toBeInTheDocument()
    expect(within(tuile).getByTestId('etat-synchro')).toHaveAttribute('data-etat', 'appareil')
  })

  it('photo refusée : « Échec » + « Réessayer » qui renvoie la même photo', async () => {
    uploadVisitePhoto.mockRejectedValue(Object.assign(new Error('Bad'), {
      response: { status: 400, data: { detail: 'Fichier illisible.' } },
    }))
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-toiture_vue_generale')
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    await user.upload(within(tuile).getByTestId('camera-file-fallback'), photo())
    expect(await within(tuile).findByText('Photo 1 : Échec')).toBeInTheDocument()
    uploadVisitePhoto.mockResolvedValue({ data: { id: 7 } })
    await user.click(within(tuile).getByRole('button', { name: 'Réessayer' }))
    expect(await within(tuile).findByText('Photo 1 : Envoyé')).toBeInTheDocument()
    expect(uploadVisitePhoto).toHaveBeenCalledTimes(2)
  })
})

/* AVIS22 — visite guidée à la ServiceTitan Field : barre basse pilotée par le
   statut, en-tête compact (créneau, statut, complétude %), boutons rapides,
   page « Vérifier avant de terminer » (GOV.UK) avec liens « Modifier ». Le
   mock est l'`exemple` du contrat partagé `visite_terrain.json` (AVIS2). */
describe('VisiteWizardPage — AVIS22 (visite guidée)', () => {
  const contrat = documentContrat('visites', 'visite_terrain')
  const EXEMPLE = contrat.exemple

  it('en-tête : créneau « date · début–fin (durée) », statut en texte, complétude % servie', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    expect(within(entete).getByTestId('visite-creneau')).toHaveTextContent('15/09/2026 · 09:30–10:30 (60 min)')
    expect(entete).toHaveTextContent('En cours')
    expect(within(entete).getByTestId('visite-pourcent')).toHaveTextContent('Visite complète à 67 %')
  })

  it('sans heure servie : « sans heure », rien d’inventé', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, heure_debut: null, duree_minutes: null } })
    withProviders()
    expect(await screen.findByTestId('visite-creneau')).toHaveTextContent('15/09/2026 · sans heure')
  })

  it('boutons rapides : Appeler (tel:), Itinéraire (geo:), WhatsApp (wa.me), ≥ 48 px', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    const appeler = within(entete).getByRole('link', { name: 'Appeler' })
    expect(appeler).toHaveAttribute('href', 'tel:+212600000000')
    expect(within(entete).getByRole('link', { name: 'Itinéraire' }))
      .toHaveAttribute('href', expect.stringContaining('geo:33.4589,-7.6528'))
    expect(within(entete).getByRole('button', { name: 'WhatsApp' })).toBeInTheDocument()
    expect(appeler.className).toContain('min-h-12')
  })

  it('barre pilotée par le statut : brouillon → « En route » (≥ 56 px) → « Arrivé » → « Vérifier et terminer »', async () => {
    const brouillon = { ...EXEMPLE, statut: 'brouillon', completude: { ...EXEMPLE.completude, complet: true, manquants: [] } }
    getVisite.mockResolvedValue({ data: brouillon })
    demarrerRouteVisite.mockResolvedValue({ data: { ...brouillon, en_route_le: '2026-09-15T08:10:00Z' } })
    arriverVisite.mockResolvedValue({
      data: { ...brouillon, statut: 'en_cours', en_route_le: '2026-09-15T08:10:00Z', arrivee_le: '2026-09-15T08:40:00Z' },
    })
    const user = userEvent.setup()
    withProviders()
    const enRoute = await screen.findByRole('button', { name: 'En route' })
    expect(enRoute.className).toContain('min-h-14')
    expect(screen.queryByRole('button', { name: /vérifier et terminer/i })).not.toBeInTheDocument()
    await user.click(enRoute)
    expect(demarrerRouteVisite).toHaveBeenCalledWith('7', undefined, expect.objectContaining({ silencieuxExpiration: true }))
    await user.click(await screen.findByRole('button', { name: 'Arrivé' }))
    expect(arriverVisite).toHaveBeenCalledWith('7', undefined, expect.objectContaining({ silencieuxExpiration: true }))
    expect(await screen.findByRole('button', { name: /vérifier et terminer/i })).toBeEnabled()
  })

  it('« Terminer la visite » n’existe PAS dans la barre : seulement sur la page Vérifier', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, completude: { ...EXEMPLE.completude, complet: true, manquants: [] } } })
    withProviders()
    await screen.findByRole('button', { name: /vérifier et terminer/i })
    expect(screen.queryByRole('button', { name: /^terminer la visite$/i })).not.toBeInTheDocument()
  })

  it('page Vérifier : chaque section, ses manquants SERVEUR, et « Modifier » ramène sur la section', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    const user = userEvent.setup()
    withProviders()
    // Incomplète : « Terminer » reste bloqué, mais « Voir ce qui manque » ouvre Vérifier.
    expect(await screen.findByRole('button', { name: 'Voir ce qui manque' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /vérifier et terminer/i })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Voir ce qui manque' }))
    const page = await screen.findByTestId('visite-verifier')
    expect(within(page).getByRole('heading', { name: 'Vérifier avant de terminer' })).toBeInTheDocument()
    expect(screen.getByTestId('verifier-tableau')).toHaveTextContent('1 manquant(s)')
    // T11 (K8) — les manquants ne sont listés QU'UNE fois, en tête, chacun avec son « Modifier ».
    expect(screen.getByTestId('verifier-manquants')).toHaveTextContent('Tableau ouvert (disjoncteurs visibles)')
    expect(screen.getByTestId('verifier-tableau')).not.toHaveTextContent('Tableau ouvert (disjoncteurs visibles)')
    expect(within(screen.getByTestId('verifier-manquants')).getByRole('button', { name: 'Modifier — Tableau ouvert (disjoncteurs visibles)' })).toBeInTheDocument()
    // T15 (K8) — les manquants sont rangés par section : le groupe porte le nom de la section et son nombre.
    const groupe = screen.getByTestId('verifier-groupe-tableau')
    expect(within(groupe).getByRole('heading', { level: 3 })).toHaveTextContent(/^Tableau électrique\s*1$/)
    expect(within(groupe).getByRole('button', { name: 'Modifier — Tableau ouvert (disjoncteurs visibles)' })).toBeInTheDocument()
    expect(screen.queryByTestId('verifier-groupe-cheminement')).toBeNull()
    // T15 — sur « Vérifier », les raccourcis client de l'en-tête s'effacent.
    expect(within(screen.getByTestId('visite-entete')).queryByText('Itinéraire')).toBeNull()
    expect(screen.getByTestId('verifier-cheminement')).toHaveTextContent('Complet')
    // Terminer présent mais désactivé tant que le serveur ne dit pas « complet ».
    expect(screen.getByRole('button', { name: /^terminer la visite$/i })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Modifier — Tableau électrique' }))
    expect(screen.queryByTestId('visite-verifier')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Tableau électrique' })).toHaveAttribute('aria-selected', 'true')
    // T11 (K8) — la progression se lit en texte : « Étape N sur M · section ».
    expect(screen.getByTestId('visite-etape')).toHaveTextContent(/^Étape \d+ sur \d+ · Tableau électrique$/)
  })
})

/* AVIS24 — photo avant / après : la photo du MÊME emplacement à la visite
   précédente du lead (`slot.photo_precedente`, servie par l'agrégat) en calque
   transparent au-dessus de la caméra en direct ; jamais une photo de la visite
   en cours, rien d'inventé sans visite précédente. */
describe('VisiteWizardPage — AVIS24 (calque photo précédente)', () => {
  const avecCamera = () => Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(() => Promise.reject(Object.assign(new Error('refus'), { name: 'NotAllowedError' }))),
    },
  })
  beforeEach(() => {
    getVisite.mockResolvedValue({ data: VISITE_INCOMPLETE })
    avecCamera()
  })
  afterEach(() => { delete navigator.mediaDevices })

  it('emplacement photographié à la visite précédente : cette photo en calque transparent, non cliquable', async () => {
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-toiture_vue_generale')
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    const calque = within(tuile).getByTestId('calque-photo-precedente')
    // La photo de la visite PRÉCÉDENTE, pas la dernière de la visite en cours.
    expect(calque).toHaveAttribute('src', '/media/toit-avant.jpg')
    expect(calque.className).toContain('opacity-40')
    expect(calque.className).toContain('pointer-events-none')
  })

  it('« Masquer la photo précédente » retire le calque, « Afficher » le remet', async () => {
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-toiture_vue_generale')
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    const bouton = within(tuile).getByRole('button', { name: 'Masquer la photo précédente' })
    expect(bouton).toHaveAttribute('aria-pressed', 'true')
    expect(bouton.className).toContain('min-h-12')
    await user.click(bouton)
    expect(within(tuile).queryByTestId('calque-photo-precedente')).not.toBeInTheDocument()
    await user.click(within(tuile).getByRole('button', { name: 'Afficher la photo précédente' }))
    expect(within(tuile).getByTestId('calque-photo-precedente')).toBeInTheDocument()
  })

  it('emplacement sans photo : aucun calque, aucun bouton (rien d’inventé)', async () => {
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-tableau_ouvert')
    // L'emplacement vit dans l'onglet « Tableau électrique » : les onglets
    // inactifs restent montés mais `hidden` (ACVI57) — on l'ouvre d'abord.
    await user.click(screen.getByRole('tab', { name: 'Tableau électrique' }))
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    expect(within(tuile).queryByTestId('calque-photo-precedente')).not.toBeInTheDocument()
    expect(within(tuile).queryByRole('button', { name: /photo précédente/ })).not.toBeInTheDocument()
  })

  it('emplacement photographié à cette visite mais pas à la précédente : aucun calque', async () => {
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-toiture_obstacles')
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    expect(within(tuile).queryByTestId('calque-photo-precedente')).not.toBeInTheDocument()
    expect(within(tuile).queryByRole('button', { name: /photo précédente/ })).not.toBeInTheDocument()
  })

  it('sans caméra en direct (repli fichier) : pas de calque', async () => {
    delete navigator.mediaDevices
    const user = userEvent.setup()
    withProviders()
    const tuile = await screen.findByTestId('visite-slot-toiture_vue_generale')
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    expect(within(tuile).getByTestId('camera-file-fallback')).toBeInTheDocument()
    expect(within(tuile).queryByTestId('calque-photo-precedente')).not.toBeInTheDocument()
  })
})

describe('VisiteWizardPage — AVIS31 (signature du client + compte rendu PDF)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple
  const SANS_SIGNATURE = { ...EXEMPLE, signature: null }
  const PNG = 'data:image/png;base64,iVBORw0KGgo='

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(PNG)
  })
  afterEach(() => vi.restoreAllMocks())

  // L'exemple du contrat sert une visite INCOMPLÈTE (`completude.complet:
  // false`) : la barre AVIS22 offre alors « Voir ce qui manque », qui ouvre la
  // MÊME page Vérifier (où vit le bloc signature) que « Vérifier et terminer ».
  async function ouvrirVerifier(user) {
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer|voir ce qui manque/i }))
    return screen.findByTestId('visite-signature')
  }

  it('bouton désactivé tant que la zone est vide ; tracé + nom ⇒ envoi du PNG, agrégat renvoyé affiché', async () => {
    getVisite.mockResolvedValue({ data: SANS_SIGNATURE })
    signerVisite.mockResolvedValue({
      data: { ...SANS_SIGNATURE, signature: { nom: 'Karim Bennani', signee_le: '2026-09-15T11:42:07+00:00', url: '/x/' } },
    })
    const user = userEvent.setup()
    withProviders()
    const bloc = await ouvrirVerifier(user)
    expect(bloc).toHaveTextContent('Signature du client (facultatif)')
    const enregistrer = within(bloc).getByRole('button', { name: 'Enregistrer la signature' })
    expect(enregistrer).toBeDisabled()
    expect(enregistrer.className).toContain('min-h-12')
    fireEvent.pointerDown(within(bloc).getByTestId('visite-signature-zone'), { clientX: 10, clientY: 10 })
    fireEvent.pointerMove(within(bloc).getByTestId('visite-signature-zone'), { clientX: 40, clientY: 20 })
    fireEvent.pointerUp(within(bloc).getByTestId('visite-signature-zone'))
    const champNom = within(bloc).getByLabelText('Nom du signataire')
    await user.clear(champNom)
    expect(enregistrer).toBeDisabled()
    await user.type(champNom, 'Karim Bennani')
    expect(enregistrer).toBeEnabled()
    await user.click(enregistrer)
    expect(signerVisite).toHaveBeenCalledWith(7, { nom: 'Karim Bennani', data_url: PNG })
    expect(await screen.findByTestId('visite-signature-enregistree')).toHaveTextContent('Signée par Karim Bennani le 15/09/2026')
  })

  it('« Effacer » vide la zone ; un refus serveur s’affiche sous le bloc', async () => {
    getVisite.mockResolvedValue({ data: SANS_SIGNATURE })
    signerVisite.mockRejectedValue({ response: { status: 400, data: { erreurs: { fichier: 'La signature doit être une image PNG.' } } } })
    const user = userEvent.setup()
    withProviders()
    const bloc = await ouvrirVerifier(user)
    const zone = within(bloc).getByTestId('visite-signature-zone')
    fireEvent.pointerDown(zone, { clientX: 5, clientY: 5 })
    const effacer = within(bloc).getByRole('button', { name: 'Effacer' })
    await user.click(effacer)
    expect(within(bloc).getByRole('button', { name: 'Enregistrer la signature' })).toBeDisabled()
    fireEvent.pointerDown(zone, { clientX: 5, clientY: 5 })
    await user.click(within(bloc).getByRole('button', { name: 'Enregistrer la signature' }))
    expect(await within(bloc).findByRole('alert')).toHaveTextContent('La signature doit être une image PNG.')
  })

  it('signature servie : lue (nom + date), une nouvelle la remplacera', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    const user = userEvent.setup()
    withProviders()
    const bloc = await ouvrirVerifier(user)
    expect(within(bloc).getByTestId('visite-signature-enregistree')).toHaveTextContent(`Signée par ${EXEMPLE.signature.nom}`)
    expect(bloc).toHaveTextContent('Une nouvelle signature remplacera la précédente.')
  })

  it('« Compte rendu PDF » (≥ 48 px) demande le PDF de la visite terminée', async () => {
    // AVIS324 — le bouton n'apparaît qu'une fois la visite terminée.
    getVisite.mockResolvedValue({ data: { ...SANS_SIGNATURE, statut: 'terminee', modifiable: false } })
    getCompteRenduPdf.mockResolvedValue({ data: new Blob(['%PDF'], { type: 'application/pdf' }) })
    vi.spyOn(window, 'open').mockReturnValue(null)
    URL.createObjectURL = vi.fn(() => 'blob:cr')
    URL.revokeObjectURL = vi.fn()
    const user = userEvent.setup()
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    const bouton = within(entete).getByRole('button', { name: 'Compte rendu PDF' })
    expect(bouton.className).toContain('min-h-12')
    await user.click(bouton)
    expect(getCompteRenduPdf).toHaveBeenCalledWith('7')
  })
})

/* Tour 1 du L5 visites — lane terrain. Chaque bloc nomme sa tâche. */
describe('VisiteWizardPage — AVIS55 (barre d’actions au-dessus de la barre d’onglets)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple

  it('la barre basse porte le décalage de la barre d’onglets (jamais bottom-0 nu sur mobile) et la page sa réserve', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, statut: 'brouillon' } })
    const { container } = withProviders()
    const barre = await screen.findByTestId('visite-barre-terminer')
    expect(barre.className).toContain('max-[768px]:bottom-[calc(var(--tabbar-h,53px)+env(safe-area-inset-bottom,0px))]')
    expect(container.querySelector('.page').className)
      .toContain('max-[768px]:pb-[calc(var(--tabbar-h,53px)+8rem)]')
  })
})
describe('VisiteWizardPage — AVIS56 (messages client en un toucher)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple

  it('« WhatsApp » ouvre le dialogue de la visite : confirmation avant le départ', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, statut: 'brouillon', en_route_le: null, arrivee_le: null } })
    const user = userEvent.setup()
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    expect(screen.queryByTestId('dialogue-message')).not.toBeInTheDocument()
    await user.click(within(entete).getByRole('button', { name: 'WhatsApp' }))
    const d = await screen.findByTestId('dialogue-message')
    expect(d).toHaveAttribute('data-visite', String(EXEMPLE.id))
    expect(d).toHaveAttribute('data-lead', String(EXEMPLE.lead))
    expect(d).toHaveAttribute('data-type', 'confirmation')
  })

  it('visite terminée : le type est compte_rendu', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, statut: 'terminee', modifiable: false } })
    const user = userEvent.setup()
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    await user.click(within(entete).getByRole('button', { name: 'WhatsApp' }))
    expect(await screen.findByTestId('dialogue-message')).toHaveAttribute('data-type', 'compte_rendu')
  })

  it('« En route » abouti ⇒ « Prévenir le client » ouvre le dialogue en_route', async () => {
    const brouillon = { ...EXEMPLE, statut: 'brouillon', en_route_le: null, arrivee_le: null }
    getVisite.mockResolvedValue({ data: brouillon })
    demarrerRouteVisite.mockResolvedValue({ data: { ...brouillon, en_route_le: '2026-09-15T08:10:00Z' } })
    const user = userEvent.setup()
    withProviders()
    expect(screen.queryByRole('button', { name: 'Prévenir le client' })).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'En route' }))
    await user.click(await screen.findByRole('button', { name: 'Prévenir le client' }))
    expect(await screen.findByTestId('dialogue-message')).toHaveAttribute('data-type', 'en_route')
  })

  it('sans téléphone, ni WhatsApp ni « Prévenir le client » (rien d’inventé)', async () => {
    getVisite.mockResolvedValue({
      data: { ...EXEMPLE, statut: 'brouillon', en_route_le: '2026-09-15T08:10:00Z',
        client_panel: { ...EXEMPLE.client_panel, telephone: '', whatsapp: '' } },
    })
    withProviders()
    await screen.findByTestId('visite-entete')
    expect(screen.queryByRole('button', { name: 'WhatsApp' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prévenir le client' })).not.toBeInTheDocument()
  })
})

describe('VisiteWizardPage — AVIS57 (emplacement photo, un seul avancement, cibles)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple
  const photo = () => new File([new Uint8Array([1, 2, 3])], 'toit.jpg', { type: 'image/jpeg' })

  it('photo envoyée : l’agrégat rendu par le POST met l’emplacement à jour sans second GET', async () => {
    const apres = JSON.parse(JSON.stringify(VISITE_INCOMPLETE))
    apres.checklist[1].slots[0].etat = 'ok'
    apres.checklist[1].slots[0].photos = [{ id: 90, url: '/media/t.jpg', filename: 't.jpg', gps_lat: null, gps_lng: null, commentaire: '', a_refaire: false, motif_refaire: '' }]
    uploadVisitePhoto.mockResolvedValue({ data: apres })
    const user = userEvent.setup()
    withProviders()
    await screen.findByTestId('visite-slot-toiture_vue_generale')
    await user.click(screen.getByRole('tab', { name: 'Tableau électrique' }))
    const tuile = screen.getByTestId('visite-slot-tableau_ouvert')
    expect(within(tuile).getByText('Manquant')).toBeInTheDocument()
    await user.click(within(tuile).getByRole('button', { name: 'Ajouter une photo' }))
    await user.upload(within(tuile).getByTestId('camera-file-fallback'), photo())
    expect(await within(tuile).findByText('OK')).toBeInTheDocument()
    expect(getVisite).toHaveBeenCalledTimes(1)
  })

  it('T14 — emplacement vide : une case en pointillés « Ajouter une photo » dans la grille (aussi à 1 photo sur 2) ; emplacement rempli : bouton sous la grille, aucune case vide', async () => {
    const user = userEvent.setup()
    withProviders()
    // 1 photo sur 2 demandées : la photo ET une case vide, pas de second bouton sous la grille.
    const entame = await screen.findByTestId('visite-slot-toiture_vue_generale')
    expect(within(entame).getByTestId('slot-case-vide-toiture_vue_generale')).toBeInTheDocument()
    expect(within(entame).getAllByRole('button', { name: 'Ajouter une photo' })).toHaveLength(1)
    const plein = screen.getByTestId('visite-slot-toiture_obstacles')
    expect(within(plein).queryByTestId('slot-case-vide-toiture_obstacles')).not.toBeInTheDocument()
    expect(within(plein).getByRole('button', { name: 'Ajouter une photo' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Tableau/ }))
    const vide = await screen.findByTestId('visite-slot-tableau_ouvert')
    const caseVide = within(vide).getByTestId('slot-case-vide-tableau_ouvert')
    expect(caseVide).toHaveAccessibleName('Ajouter une photo')
    expect(caseVide.className).toContain('border-dashed')
    expect(within(vide).getAllByRole('button', { name: 'Ajouter une photo' })).toHaveLength(1)
  })

  it('« 2 photos demandées — 1/2 » dès que min_photos > 1, rien pour min_photos = 1', async () => {
    withProviders()
    expect(await screen.findByTestId('slot-demande-toiture_vue_generale')).toHaveTextContent('2 photos demandées — 1/2')
    expect(screen.queryByTestId('slot-demande-toiture_obstacles')).not.toBeInTheDocument()
  })

  it('T5/V1 — une photo du CLIENT ne compte ni sur l’emplacement ni sur l’onglet de section', async () => {
    const servie = JSON.parse(JSON.stringify(VISITE_INCOMPLETE))
    const slot = servie.checklist[0].slots[0]
    slot.photos = [{ ...slot.photos[0], id: 41, provenance: 'client' }]
    getVisite.mockResolvedValue({ data: servie })
    withProviders()
    expect(await screen.findByTestId('slot-demande-toiture_vue_generale')).toHaveTextContent('2 photos demandées — 0/2')
    // Le serveur ne liste pas l'emplacement manquant : l'onglet ne le compte pas pour autant fait.
    expect(screen.getByRole('tab', { name: 'Toiture' })).toHaveTextContent('Toiture 7/9')
  })

  it('un seul indicateur d’avancement en %, le compte de photos nommé « photos »', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    withProviders()
    await screen.findByTestId('visite-entete')
    expect(screen.queryAllByText(/\d\s*%/)).toHaveLength(1)
    expect(screen.getByLabelText(/Avancement : \d+\/\d+ photos?/)).toBeInTheDocument()
  })

  it('liens de contact de l’en-tête ≥ 48 px (le panneau client ne les répète plus : AVIS324)', async () => {
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    within(entete).getAllByRole('link').forEach((a) => expect(a.className).toContain('min-h-12'))
  })
})

describe('VisiteWizardPage — AVIS58 (page Vérifier : signature visible, retour terrain honnête)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => vi.restoreAllMocks())

  it('signature enregistrée : une vignette <img> de signature-image est montrée', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer|voir ce qui manque/i }))
    const bloc = await screen.findByTestId('visite-signature')
    const img = within(bloc).getByTestId('visite-signature-vignette')
    expect(img.tagName).toBe('IMG')
    expect(img.getAttribute('src')).toContain('signature-image')
  })

  it('retour terrain en échec : « Échec » + « Réessayer » sur la page Vérifier, texte SERVI (pas le tapé)', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, retour_terrain: 'Ancien texte' } })
    updateVisite.mockRejectedValue({ response: { status: 500, data: {} } })
    const user = userEvent.setup()
    withProviders()
    const champ = await screen.findByLabelText('Retour terrain')
    await user.clear(champ)
    await user.type(champ, 'Nouveau texte tapé')
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer|voir ce qui manque/i }))
    const ligne = await screen.findByTestId('verifier-retour')
    expect(ligne).toHaveTextContent('Ancien texte')
    expect(ligne).not.toHaveTextContent('Nouveau texte tapé')
    expect(within(ligne).getByText(/Échec/)).toBeInTheDocument()
    expect(within(ligne).getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})

describe('VisiteWizardPage — P-1 (retour terrain ignoré par le serveur)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple
  const LU = 'Portail bleu, forfait [montant réservé au bureau]'
  const IGNORE = [{ champ: 'retour_terrain', motif: 'montant_reserve_au_bureau' }]
  beforeEach(() => {
    localStorage.clear()
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, retour_terrain: LU } })
  })
  const saisir = async (texte) => {
    withProviders()
    const champ = await screen.findByLabelText('Retour terrain')
    fireEvent.change(champ, { target: { value: texte } })
    fireEvent.blur(champ)
    return champ
  }

  it('saisie ignorée : « Échec », jamais « Envoyé », et le texte tapé revient à la réouverture', async () => {
    updateVisite.mockResolvedValue({ data: { ...EXEMPLE, retour_terrain: LU, champs_ignores: IGNORE } })
    const champ = await saisir('Toit propre')
    expect(await screen.findByText(/Retour terrain : Échec/)).toBeInTheDocument()
    expect(screen.queryByText(/Retour terrain : Envoyé/)).not.toBeInTheDocument()
    expect(champ).toHaveValue('Toit propre')
    cleanup()
    withProviders()
    expect(await screen.findByLabelText('Retour terrain')).toHaveValue('Toit propre')
  })

  it('texte du bureau effacé : il revient dans le champ, sans « Envoyé »', async () => {
    updateVisite.mockResolvedValue({ data: { ...EXEMPLE, retour_terrain: LU, champs_ignores: IGNORE } })
    const champ = await saisir('')
    await waitFor(() => expect(champ).toHaveValue(LU))
    expect(screen.queryByText(/Retour terrain : Envoyé/)).not.toBeInTheDocument()
  })

  it('retour ajouté : « Envoyé », et le champ montre le texte enregistré', async () => {
    updateVisite.mockResolvedValue({ data: { ...EXEMPLE, retour_terrain: `${LU}\nToit propre` } })
    const champ = await saisir('Toit propre')
    expect(await screen.findByText(/Retour terrain : Envoyé/)).toBeInTheDocument()
    expect(champ).toHaveValue(`${LU}\nToit propre`)
  })
})

/* AVIS324 — en-tête de la visite : où j'en suis, un seul jeu de contact, liens. */
describe('VisiteWizardPage — AVIS324 (en-tête de la visite)', () => {
  const EXEMPLE = documentContrat('visites', 'visite_terrain').exemple
  const BROUILLON = { ...EXEMPLE, statut: 'brouillon', en_route_le: null, arrivee_le: null }

  it('brouillon non commencé : « Prévue · 09:30–10:30 », une seule fois', async () => {
    getVisite.mockResolvedValue({ data: BROUILLON })
    withProviders()
    const entete = await screen.findByTestId('visite-entete')
    expect(within(entete).getAllByText(/Prévue · 09:30–10:30/)).toHaveLength(1)
    expect(screen.queryByText(/Brouillon/)).not.toBeInTheDocument()
  })

  it('en route : « En route depuis HH:MM » (agrégat `en_route_le`), une seule fois', async () => {
    getVisite.mockResolvedValue({ data: { ...BROUILLON, en_route_le: '2026-09-15T12:26:00Z' } })
    withProviders()
    await screen.findByTestId('visite-entete')
    expect(screen.getAllByText(/En route depuis \d{2}:\d{2}/)).toHaveLength(1)
  })

  it('un SEUL jeu Appeler / Itinéraire / WhatsApp : le bloc contact ne répète ni nom ni liens', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    withProviders()
    await screen.findByTestId('visite-entete')
    expect(document.querySelectorAll('a[href^="tel:"]')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'WhatsApp' })).toHaveLength(1)
    expect(screen.getAllByRole('link', { name: 'Itinéraire' })).toHaveLength(1)
    expect(screen.getByTestId('visite-client-devis-panel')).not.toHaveTextContent('Client Démo')
  })

  it('liens Lead / Fiche client / Devis servis par `liens` ; absents = non affichés', async () => {
    getVisite.mockResolvedValue({ data: EXEMPLE })
    withProviders()
    const liens = await screen.findByTestId('visite-liens')
    expect(within(liens).getByRole('link', { name: 'Lead' })).toHaveAttribute('href', '/crm/leads/118')
    expect(within(liens).getByRole('link', { name: 'Fiche client' })).toHaveAttribute('href', '/crm?id=42')
    expect(within(liens).getByRole('link', { name: 'Devis' })).toBeInTheDocument()
  })

  it('sans `liens` : aucun bloc de liens', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, liens: undefined } })
    withProviders()
    await screen.findByTestId('visite-entete')
    expect(screen.queryByTestId('visite-liens')).not.toBeInTheDocument()
  })

  it('même gabarit : client en titre, type en sous-titre (point d’eau)', async () => {
    getVisite.mockResolvedValue({ data: { ...EXEMPLE, gabarit: 'point_eau' } })
    withProviders()
    expect(await screen.findByRole('heading', { name: 'Client Démo' })).toBeInTheDocument()
    expect(screen.getByText('Visite de relevé du point d’eau')).toBeInTheDocument()
  })

  it('« Compte rendu PDF » absent sur un brouillon ; calage « Facultatif — … »', async () => {
    getVisite.mockResolvedValue({ data: BROUILLON })
    withProviders()
    await screen.findByTestId('visite-entete')
    expect(screen.queryByRole('button', { name: 'Compte rendu PDF' })).not.toBeInTheDocument()
    expect(screen.getByText('Facultatif — aide le bureau d’études à placer les panneaux')).toBeInTheDocument()
  })
})

/* AVIS325 — sections : avancement par section, « Section suivante », manquants
   touchables, « Facultatif », suppression de photo discrète. */
describe('VisiteWizardPage — AVIS325 (sections de la visite)', () => {
  it('chaque onglet dit son avancement en texte (« Toiture 8/9 », « Cheminement des câbles ✓ »)', async () => {
    withProviders()
    const toiture = await screen.findByRole('tab', { name: 'Toiture' })
    expect(toiture).toHaveTextContent('Toiture 8/9')
    expect(screen.getByRole('tab', { name: 'Tableau électrique' })).toHaveTextContent(/Tableau électrique \d+\/\d+/)
    expect(screen.getByRole('tab', { name: 'Cheminement des câbles' })).toHaveTextContent('Cheminement des câbles ✓')
  })

  it('« Section suivante : <nom> » ouvre la suivante dans l’ordre servi', async () => {
    const user = userEvent.setup()
    withProviders()
    await screen.findByRole('tab', { name: 'Toiture' })
    await user.click(screen.getByRole('button', { name: /Section suivante : Tableau électrique/ }))
    expect(screen.getByRole('tab', { name: 'Tableau électrique' })).toHaveAttribute('aria-selected', 'true')
  })

  it('un manquant est un bouton qui ouvre sa section', async () => {
    const user = userEvent.setup()
    withProviders()
    const bloc = await screen.findByTestId('visite-manquants')
    await user.click(within(bloc).getByRole('button', { name: 'Largeur du mur libre (cm)' }))
    expect(screen.getByRole('tab', { name: 'Emplacement onduleur' })).toHaveAttribute('aria-selected', 'true')
  })

  it('emplacement non requis : « Facultatif », jamais « Manquant »', async () => {
    const user = userEvent.setup()
    withProviders()
    await screen.findByRole('tab', { name: 'Toiture' })
    await user.click(screen.getByRole('tab', { name: 'Cheminement des câbles' }))
    const tuile = screen.getByTestId('visite-slot-cheminement_parcours')
    expect(within(tuile).getByText('Facultatif')).toBeInTheDocument()
    expect(within(tuile).queryByText('Manquant')).not.toBeInTheDocument()
  })

  it('suppression de photo : hors de la liste, dans la photo ouverte, libellée « Supprimer » ≥ 48 px, absente en lecture seule, confirmation avec vignette', async () => {
    const user = userEvent.setup()
    const { unmount } = withProviders()
    const annoter = await screen.findByRole('button', { name: 'Annoter la photo toit-1.jpg' })
    expect(annoter.className).toContain('min-h-16')
    // T14 (K8) — plus aucun « Supprimer » sous les vignettes : il vit dans la photo ouverte.
    expect(screen.queryByRole('button', { name: /Supprimer la photo/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('visite-slot-toiture_vue_generale')).toHaveTextContent('Touchez une photo pour l’annoter ou la supprimer.')
    await user.click(annoter)
    const croix = await screen.findByRole('button', { name: 'Supprimer la photo toit-1.jpg' })
    expect(croix.className).toContain('min-h-12')
    expect(croix).toHaveTextContent('Supprimer')
    expect(croix.className).not.toContain('bg-destructive')
    await user.click(croix)
    const boite = await screen.findByRole('alertdialog')
    expect(within(boite).getByRole('img', { name: /Vue générale du toit/ })).toBeInTheDocument()
    await user.click(within(boite).getByRole('button', { name: 'Garder' }))
    unmount()
    getVisite.mockResolvedValue({ data: { ...VISITE_INCOMPLETE, modifiable: false, raison_lecture_seule: 'Visite validée.' } })
    withProviders()
    await screen.findByTestId('visite-slot-toiture_vue_generale')
    expect(screen.queryByRole('button', { name: /Supprimer la photo/ })).not.toBeInTheDocument()
  })
})

/* AVIS326 — fin de visite : « Vérifier » relit chaque valeur, écran de fin. */
describe('VisiteWizardPage — AVIS326 (fin de visite)', () => {
  const COMPLETE = { ...VISITE_INCOMPLETE, completude: { complet: true, manquants: [] } }
  const JOURNEE = { data: { date: '2026-09-15', en_retard_count: 0, visites: [
    { id: 7, lead_nom: 'Client Démo', date_prevue: '2026-09-15', heure_debut: '09:00', statut: 'en_cours' },
    { id: 9, lead_nom: 'Fatima Tazi', date_prevue: '2026-09-15', heure_debut: '11:00', statut: 'brouillon' },
  ] } }

  it('page Vérifier : chaque valeur saisie, une par ligne, « — » si vide', async () => {
    getVisite.mockResolvedValue({ data: COMPLETE })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer/i }))
    const toiture = await screen.findByTestId('verifier-toiture')
    expect(toiture).toHaveTextContent('Longueur de la zone utile : 12.5 m')
    expect(toiture).toHaveTextContent('Pente : 15°')
    expect(toiture).toHaveTextContent('Orientation : Sud')
    expect(toiture).toHaveTextContent('Type de couverture : Tuile')
    expect(screen.getByTestId('verifier-local_onduleur')).toHaveTextContent(/Largeur du mur[^:]* : —/)
  })

  it('AVIS53 (T4) : Vérifier nomme une mesure par son libellé SERVI, comme le formulaire', async () => {
    const servie = JSON.parse(JSON.stringify(COMPLETE))
    servie.checklist[0].champs = [{ code: 'pente_deg', libelle: 'Pente du toit (°)' }]
    getVisite.mockResolvedValue({ data: servie })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer/i }))
    const toiture = await screen.findByTestId('verifier-toiture')
    expect(toiture).toHaveTextContent('Pente du toit (°) : 15')
    // T5/V4 — l'unité du libellé servi n'est pas répétée collée à la valeur.
    expect(toiture.textContent).not.toContain('(°) : 15°')
    expect(toiture).not.toHaveTextContent('Pente : 15°')
  })

  it('T9 : une parenthèse du libellé servi qui n’est pas l’unité ne fait pas tomber l’unité de la valeur', async () => {
    getVisite.mockResolvedValue({
      data: {
        ...COMPLETE,
        gabarit: 'point_eau',
        checklist: [{
          categorie: 'point_eau', libelle: 'Point d’eau', slots: [],
          champs: [{ code: 'niveau_statique_m', libelle: 'Niveau statique (pompe arrêtée)' }],
        }],
        mesures: { point_eau: { niveau_statique_m: 12, debit_mesure_m3h: 8 } },
      },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer/i }))
    const bloc = await screen.findByTestId('verifier-point_eau')
    expect(bloc).toHaveTextContent('Niveau statique (pompe arrêtée) : 12 m')
    expect(bloc).toHaveTextContent('8 m³/h')
  })

  it('AVIS328 (T2) : Vérifier ne relit pas un champ masqué et liste la question Oui/Non', async () => {
    getVisite.mockResolvedValue({
      data: {
        ...COMPLETE,
        gabarit: 'point_eau',
        checklist: [{ categorie: 'pompe_existante', libelle: 'Pompe existante', slots: [] }],
        mesures: { pompe_existante: { pompe_presente: false, pompe_actuelle_cv: 5 } },
      },
    })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: /vérifier et terminer/i }))
    const bloc = await screen.findByTestId('verifier-pompe_existante')
    expect(bloc).toHaveTextContent('Une pompe est-elle déjà installée ? : Non')
    expect(bloc).not.toHaveTextContent('Puissance de la pompe actuelle')
  })

  it('« Terminer » réussi : agrégat relu, écran de fin, visite suivante, lecture seule', async () => {
    getVisite.mockResolvedValueOnce({ data: COMPLETE })
      .mockResolvedValue({ data: { ...COMPLETE, statut: 'terminee', modifiable: false } })
    // Le POST terminer rend un agrégat qui ne dit pas encore `modifiable: false` (cas du constat).
    terminerVisite.mockResolvedValue({ data: { ...COMPLETE, statut: 'terminee' } })
    getMaJournee.mockResolvedValue(JOURNEE)
    const user = userEvent.setup()
    withProviders()
    await terminerViaVerifier(user, /terminer sans qualification/i)
    const fin = await screen.findByTestId('visite-fin')
    expect(fin).toHaveTextContent('Visite envoyée au bureau d’études')
    expect(getVisite).toHaveBeenCalledTimes(2)
    expect(fin).toHaveTextContent('Fatima Tazi · 11:00')
    expect(screen.queryByRole('button', { name: /enregistrer les mesures/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Supprimer la photo/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter une photo' })).not.toBeInTheDocument()
    expect(screen.getByText(/le bureau d’études doit vous renvoyer la visite/)).toBeInTheDocument()
    await user.click(within(fin).getByRole('button', { name: /Visite suivante/ }))
    await vi.waitFor(() => expect(getVisite).toHaveBeenLastCalledWith('9'))
  })

  it('AVIS326 (T2) : caméra ouverte puis « Terminer » → écran de fin sans panneau caméra ni champ fichier', async () => {
    getVisite.mockResolvedValueOnce({ data: COMPLETE })
      .mockResolvedValue({ data: { ...COMPLETE, statut: 'terminee', modifiable: false } })
    terminerVisite.mockResolvedValue({ data: { ...COMPLETE, statut: 'terminee' } })
    getMaJournee.mockResolvedValue(JOURNEE)
    const user = userEvent.setup()
    withProviders()
    const ajouter = (await screen.findAllByRole('button', { name: 'Ajouter une photo' }))[0]
    await user.click(ajouter)
    expect(document.querySelector('input[type="file"]')).not.toBeNull()
    await terminerViaVerifier(user, /terminer sans qualification/i)
    await screen.findByTestId('visite-fin')
    expect(document.querySelector('input[type="file"]')).toBeNull()
    expect(screen.queryByText(/Choisir une photo/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter une photo' })).not.toBeInTheDocument()
  })

  it('sans visite suivante : « Retour à ma journée »', async () => {
    getVisite.mockResolvedValueOnce({ data: COMPLETE })
      .mockResolvedValue({ data: { ...COMPLETE, statut: 'terminee', modifiable: false } })
    terminerVisite.mockResolvedValue({ data: { ...COMPLETE, statut: 'terminee' } })
    getMaJournee.mockResolvedValue({ data: { ...JOURNEE.data, visites: [JOURNEE.data.visites[0]] } })
    const user = userEvent.setup()
    withProviders()
    await terminerViaVerifier(user, /terminer sans qualification/i)
    const fin = await screen.findByTestId('visite-fin')
    expect(within(fin).getByRole('button', { name: 'Retour à ma journée' })).toBeInTheDocument()
    expect(within(fin).queryByRole('button', { name: /Visite suivante/ })).not.toBeInTheDocument()
  })
})

/* AVIS71 — le texte tapé survit à la fermeture de l'appli (brouillon local). */
describe('VisiteWizardPage — AVIS71 (brouillon du retour terrain)', () => {
  beforeEach(async () => {
    localStorage.clear()
    await binaryOutbox.clear()
  })

  it('tapé, appli fermée avant l’envoi, rouverte : le texte revient « Enregistré sur l’appareil »', async () => {
    const premier = withProviders()
    const champ = await screen.findByLabelText('Retour terrain')
    fireEvent.change(champ, { target: { value: 'Compteur à déplacer' } })
    premier.unmount() // fermeture sans blur : rien n'est parti
    withProviders()
    const rouvert = await screen.findByLabelText('Retour terrain')
    expect(rouvert).toHaveValue('Compteur à déplacer')
    expect(await screen.findByText('Retour terrain : Enregistré sur l’appareil')).toBeInTheDocument()
    // AVIS342 — sur la page Vérifier, cet état est dit une seule fois (résumé), plus deux (résumé + champ).
    fireEvent.click(screen.getByRole('button', { name: 'Voir ce qui manque' }))
    await screen.findByTestId('visite-verifier')
    expect(screen.getAllByText('Retour terrain : Enregistré sur l’appareil')).toHaveLength(1)
  })
})

/* CADV124 — « Devis final » proposé à la clôture : la proposition vient du
   contrat partagé (`exemple_devis_final_propose`), le clic écrit le même champ
   que le panneau devis du lead, rien n'est posé sans clic. */
describe('VisiteWizardPage — CADV124 (Devis final proposé)', () => {
  const PROPOSE = exempleContrat('visites', 'visite_terrain', 'exemple_devis_final_propose')
  const terminee = (propose) => ({
    data: {
      ...exempleContrat('visites', 'visite_terrain'), id: 7, statut: 'terminee', modifiable: false,
      devis_final_propose: propose,
    },
  })

  it('l’encadré propose le devis du contrat, et rien n’est posé sans clic', async () => {
    getVisite.mockResolvedValue(terminee(PROPOSE))
    withProviders()
    const bloc = await screen.findByTestId('devis-final-propose')
    expect(bloc).toHaveTextContent(`Marquer le devis ${PROPOSE.reference} comme « Devis final » ?`)
    expect(patchEtudeParams).not.toHaveBeenCalled()
  })

  it('le clic écrit devis_final sans autre champ', async () => {
    getVisite.mockResolvedValue(terminee(PROPOSE))
    patchEtudeParams.mockResolvedValue({ data: { etude_params: { devis_final: true } } })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: 'Marquer « Devis final »' }))
    expect(patchEtudeParams).toHaveBeenCalledTimes(1)
    expect(patchEtudeParams).toHaveBeenCalledWith(PROPOSE.devis_id, { devis_final: true })
    expect(await screen.findByText(`Devis final enregistré pour le devis ${PROPOSE.reference}.`)).toBeInTheDocument()
  })

  it('rien si déjà final ou nul', async () => {
    getVisite.mockResolvedValue(terminee({ ...PROPOSE, deja_final: true }))
    const { unmount } = withProviders()
    await screen.findByTestId('visite-qualification')
    expect(screen.queryByTestId('devis-final-propose')).not.toBeInTheDocument()
    unmount()
    getVisite.mockResolvedValue(terminee(null))
    withProviders()
    await screen.findByTestId('visite-qualification')
    expect(screen.queryByTestId('devis-final-propose')).not.toBeInTheDocument()
  })

  it('le 403 s’affiche en clair sous le bouton', async () => {
    getVisite.mockResolvedValue(terminee(PROPOSE))
    patchEtudeParams.mockRejectedValue({ response: { status: 403, data: { detail: 'Forbidden' } } })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: 'Marquer « Devis final »' }))
    const alerte = await screen.findByTestId('devis-final-erreur')
    expect(alerte).toHaveTextContent('Votre rôle ne permet pas de modifier les devis')
    expect(alerte).not.toHaveTextContent('403')
    expect(toastError).not.toHaveBeenCalled()
  })

  it('R2-02 — le 404 hors portée ne s’affiche jamais en anglais', async () => {
    getVisite.mockResolvedValue(terminee(PROPOSE))
    patchEtudeParams.mockRejectedValue({ response: { status: 404, data: { detail: 'No Devis matches the given query.' } } })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: 'Marquer « Devis final »' }))
    const alerte = await screen.findByTestId('devis-final-erreur')
    expect(alerte).toHaveTextContent('Ce devis n’est pas dans vos dossiers')
    expect(alerte).not.toHaveTextContent('No Devis')
  })

  it('R2-02 — `peut_cocher: false` servi : pas de bouton, la phrase qui dit qui coche', async () => {
    getVisite.mockResolvedValue(terminee({ ...PROPOSE, peut_cocher: false }))
    withProviders()
    expect(await screen.findByTestId('devis-final-reste-a-cocher'))
      .toHaveTextContent('Le devis final reste à cocher par le responsable du dossier.')
    expect(screen.queryByRole('button', { name: 'Marquer « Devis final »' })).not.toBeInTheDocument()
  })
})

/* A3-08 — la visite de la fiche d'exemple : tout l'écran, et rien ne part. */
describe('VisiteWizardPage — visite d’exemple', () => {
  const ESSAI = { ...VISITE_INCOMPLETE, exemple: true, arrivee_le: '2026-09-15T08:40:00Z' }

  it('se termine à blanc même incomplète, et ne dit jamais « envoyée »', async () => {
    getVisite.mockResolvedValue({ data: ESSAI })
    terminerVisite.mockResolvedValue({ data: { ...ESSAI, statut: 'terminee' } })
    const user = userEvent.setup()
    withProviders()
    expect(await screen.findByTestId('visite-exemple')).toHaveTextContent('rien ne part')
    // Ni message au client, ni photo : le serveur les refuse sur un exemple.
    expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annoter la photo toit-1.jpg' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Voir ce qui manque' }))
    expect(screen.queryByTestId('verifier-motif-bouton')).toBeNull()
    getVisite.mockResolvedValue({ data: { ...ESSAI, statut: 'terminee' } })
    await user.click(screen.getByRole('button', { name: 'Terminer l’exemple — rien ne part' }))
    const fin = await screen.findByTestId('visite-fin')
    expect(terminerVisite).toHaveBeenCalledTimes(1)
    expect(fin).toHaveTextContent('Visite d’exemple terminée')
    expect(fin).not.toHaveTextContent('bureau d’études')
    expect(getMaJournee).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Compte rendu PDF' })).toBeNull()
  })

  it('hors réseau : l’essai n’est pas mis en file, l’échec est dit', async () => {
    getVisite.mockResolvedValue({ data: ESSAI })
    terminerVisite.mockRejectedValue(new Error('réseau'))
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: 'Voir ce qui manque' }))
    await user.click(screen.getByRole('button', { name: 'Terminer l’exemple — rien ne part' }))
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith('Impossible de terminer la visite.'))
    expect(screen.queryByTestId('visite-terminee-en-file')).toBeNull()
  })

  it('une vraie visite incomplète garde « Terminer » bloqué', async () => {
    getVisite.mockResolvedValue({ data: { ...ESSAI, exemple: false } })
    const user = userEvent.setup()
    withProviders()
    await user.click(await screen.findByRole('button', { name: 'Voir ce qui manque' }))
    expect(screen.queryByTestId('visite-exemple')).toBeNull()
    expect(screen.getByRole('button', { name: 'Terminer sans qualification' })).toBeDisabled()
  })
})
