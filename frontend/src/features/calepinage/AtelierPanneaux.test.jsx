import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, onTestFinished } from 'vitest'
import { render, screen, cleanup, waitFor, within, act } from '@testing-library/react'
import { formatNumber } from '../../lib/format'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { feuilleAuDoigt } from './__tests__/feuilleAuDoigt'
import { Combobox } from '../../ui/Combobox'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* ============================================================================
   CAL37 — l'emplacement des panneaux de l'atelier en mode calepinage.

   Ce que ce fichier prouve :
   1. le panneau affiche la CIBLE servie par le serveur, et « non renseignée »
      quand elle vaut `null` — jamais une puissance inventée ;
   2. une conception en LECTURE SEULE ne propose aucune écriture ;
   3. ACAL42 — le bandeau de lecture seule affiche le motif du SERVEUR
      (`raison_lecture_seule`) ; « Déverrouiller » n'existe plus, le seul geste
      est « Réviser (v2) » de `BoutonDevis`.

   SOLMVP15 — les deux essais du bouton « Reprendre le contour de l'affaire »
   (CAL242, sens CAL240) sont partis avec lui : son endpoint n'existe plus,
   l'app d'appels d'offres sortant du produit.
   ========================================================================== */

/* CALX27 — le droit est PILOTÉ par le test : `AtelierPanneaux` lit désormais
   `calepinage_gerer` (le code EXACT de la garde serveur). Sans ce double, le
   hook irait chercher le store redux, qu'aucun de ces rendus ne monte. */
const mocks = vi.hoisted(() => ({ hasPermission: vi.fn(() => false) }))
vi.mock('../../hooks/useHasPermission', () => ({
  useHasPermission: (code) => mocks.hasPermission(code),
  useIsAdmin: () => false, useCanListAssignableUsers: () => true,
}))

/* ACAL1293 — la VRAIE coque (étape Toit guidée) lit d'autres routes (parcours, layout, résultat…) : toute méthode non
   doublée ci-dessous rend `{ data: {} }` (même règle que proxyPermissif) ; les doublures nommées restent des espions. */
const { permissif } = vi.hoisted(() => ({
  permissif: (doublures) => new Proxy(doublures, {
    get: (cible, prop) => {
      if (typeof prop === 'symbol' || prop === 'then' || prop in cible) return cible[prop]
      cible[prop] = vi.fn(() => Promise.resolve({ data: {} }))
      return cible[prop]
    },
  }),
}))
vi.mock('../../api/calepinageApi', () => ({
  default: {
    calepinages: permissif({
      get: vi.fn(),
      genererDevis: vi.fn(),
      syncDevis: vi.fn(),
      modulesDisponibles: vi.fn(() => Promise.resolve({ data: {} })), // ACAL867 — le rail monte l'étape Toit
      parcours: vi.fn(() => Promise.resolve({ data: { etapes: [], manque: [] } })),
    }),
    // CAL70 — PanneauAllees (monté ici, emplacement CAL37) lit les réglages
    // société et interroge le moteur ; sans double par défaut, la promesse
    // non résolue laisse `.get`/`.calculer` undefined et casse CE fichier.
    parametres: permissif({ get: vi.fn().mockResolvedValue({ data: { degagements: {} } }) }),
    moteur: { calculer: vi.fn() },
  },
}))
vi.mock('../../api/crmApi', () => ({
  default: { getRoofFootprint: vi.fn(), lancerRechercheEmprise: vi.fn(), getRechercheEmprise: vi.fn() },
}))
vi.mock('../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import calepinageApi from '../../api/calepinageApi'
import { publierMateriel } from '../../api/calepinageMateriel'
import crmApi from '../../api/crmApi'
import { fireEvent } from '@testing-library/react'
import AtelierPanneaux from './AtelierPanneaux'
import DocumentsExpert from './documents/PanneauDocuments'
import { conceptionAuto, contourLngLat } from './atelier/conceptionAuto'
import CoqueAtelier from './atelier/coque/CoqueAtelier'
import BuilderToit from './atelier/BuilderToit'
import BuilderCarte from './atelier/BuilderCarte'
import { chargerFeuilles, coqueSurRoute } from './__tests__/montageCoque'
import { creerAnnulerAtelier } from '@roofpro/annulerAtelier' // ACAL1442 (lot 52)
import { publierPoseModifiee } from './atelier/simulationFraiche'
import BoutonDevis, {
  MESSAGE_DEVIS_ERREUR_SERVEUR, MESSAGE_ENREGISTREMENT_ECHOUE, MESSAGE_RIEN_A_CHANGER, MOTIF_FICHE_NON_LUE,
} from './BoutonDevis'
import { perimerLecturePret, publierLecturePret, rangDeLecture } from './commun/lecturePretAEnvoyer'
import { avertissementsDuContexte, oublierIssuesDevis } from './atelier/contexteAtelier'
import { MESSAGE_GENERATION_NON_CONFIRMEE } from './delaiReseau'
import { INTERVALLE_RELECTURE_VERSION_MS } from './useVersion2AConfirmer'
import { brancherDemandePasseOutre, demanderPasseOutre } from '../../lib/passeOutre'
import userEvent from '@testing-library/user-event'
import { phraseSuccesDevis, redireSuccesDevis } from './commun/succesDevis'

/* D-ACAL-177 : les panneaux de l'atelier vivent dans UN module, chargé paresseusement (l'étape Documents en vient). Sa
   première transformation sous vitest dure plus que le délai d'un test : on la paie ici, une fois, pour tout le fichier. */
await import('./atelier/panneauxAtelier')

const CTX = exempleContrat('calepinage', 'calepinage_design_context')
const CTX_VIDE = exempleContrat('calepinage', 'calepinage_design_context',
  'exemple_vide')
const DETAIL = exempleContrat('calepinage', 'calepinage_detail')
// Sans devis lié, mais un pan posé : sans aucun panneau, « Générer le devis » est inactif.
const DETAIL_AVEC_UN_PAN = { ...exempleContrat('calepinage', 'calepinage_detail', 'exemple_vide'),
  surfaces_chiffrables: [{ ...DETAIL.surfaces_chiffrables[0], chiffree: null }] }

const rendre = (props = {}) => render(
  <MemoryRouter>
    <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={CTX} {...props} />
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.get.mockResolvedValue({ data: DETAIL })
  // Par défaut : SANS le droit de gérer — l'affordance d'écriture est l'exception.
  mocks.hasPermission.mockReturnValue(false)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('AtelierPanneaux (CAL37)', () => {
  it('affiche la cible SERVIE et le lien contextuel vers le comparatif', async () => {
    rendre()

    expect(screen.getByTestId('cal-cible-panneaux'))
      .toHaveTextContent(String(CTX.cible.panneaux))
    expect(screen.getByTestId('cal-lien-variantes'))
      .toHaveAttribute('href', `/calepinage/${CTX.calepinage.id}?onglet=variantes`)
  })

  // ACAL1746 — « Factures du lead » et « Brouillon » se chevauchaient dans la colonne de ~340 px (4 colonnes fixes dès sm).
  it('ACAL1746 — les quatre chiffres de la cible suivent la largeur de la colonne, jamais un point de rupture de la fenêtre', () => {
    rendre()
    const grille = screen.getByTestId('cal-cible-panneaux').closest('dl')
    expect(grille.className).toContain('grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]')
    expect(grille.className).not.toMatch(/(?:^|\s)(?:sm|md|lg|xl|2xl):grid-cols-/)
    expect(grille.children).toHaveLength(4)
    expect(grille).toHaveClass('break-words') // un libellé long se replie dans sa case, ne déborde pas
  })

  it('T4-X3-009 — la cible de la feuille Avancé nomme le panneau de la conception, jamais un « 8 » nu', async () => {
    const contexte = { ...CTX, cible: { ...CTX.cible, panneaux: 8, kwc: 4.4, panel_watt: 550 } }
    rendre({ contexte })
    expect(screen.getByTestId('cal-cible-panneaux')).toHaveTextContent(/^8 panneaux de 550 W$/)
  })

  it('cible nulle : « non renseignée », et l’écran le DIT', async () => {
    rendre({ contexte: CTX_VIDE, calepinageId: CTX_VIDE.calepinage.id })

    expect(screen.getByTestId('cal-cible-panneaux'))
      .toHaveTextContent('non renseignée')
    expect(screen.getByRole('status'))
      .toHaveTextContent('Aucune cible de puissance connue')
  })

  it('ACAL942 — empreinte changée : le détail est relu (fiche « Oui » sans F5)', async () => {
    const { rerender } = rendre()
    await waitFor(() => expect(calepinageApi.calepinages.get).toHaveBeenCalledTimes(1))

    const apres = {
      ...CTX, geometrie: { ...CTX.geometrie, empreinte_document: 'f'.repeat(64) },
    }
    rerender(
      <MemoryRouter>
        <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={apres} />
      </MemoryRouter>,
    )

    await waitFor(() => expect(calepinageApi.calepinages.get).toHaveBeenCalledTimes(2))
  })

  it('ACAL942 — la fiche relue après changement d\'empreinte affiche « Oui » (le résultat relu est montré)', async () => {
    calepinageApi.calepinages.get
      .mockResolvedValueOnce({ data: { ...DETAIL, layout_present: false } })
      .mockResolvedValue({ data: { ...DETAIL, layout_present: true } })
    const { rerender } = rendre()
    const champ = await screen.findByTestId('cal-fiche-layout_present')
    expect(champ).toHaveTextContent('Non')

    const apres = {
      ...CTX, geometrie: { ...CTX.geometrie, empreinte_document: 'e'.repeat(64) },
    }
    rerender(
      <MemoryRouter>
        <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={apres} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByTestId('cal-fiche-layout_present')).toHaveTextContent('Oui'))
  })

  it('R2-09 : la puissance cible porte une virgule, jamais un point brut', async () => {
    rendre({ contexte: { ...CTX, cible: { ...CTX.cible, kwc: 2.13 } } })
    const dd = screen.getByText(/kWc/, { selector: 'dd' })
    expect(dd).toHaveTextContent('2,13 kWc')
  })

  it('R2-13 : conception changée depuis le devis — badge dit tout de suite, « envoyé » ne sera pas modifié', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: { ...DETAIL, layout_stale: true } })
    const lie = { ...CTX.calepinage.devis_lie, statut: 'brouillon' }
    const { rerender } = rendre({ contexte: { ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie } } })
    expect(await screen.findByTestId('cal-devis-perime')).toHaveTextContent('Devis périmé — à resynchroniser')
    // LOT52-B1 — même pastille que « Calepinage périmé » : jetons --cal-surveiller-*, pas l'ambre de palette (1,33:1 en clair).
    expect(screen.getByTestId('cal-devis-perime')).toHaveClass(
      'text-[color:var(--cal-surveiller-texte)]', 'bg-[var(--cal-surveiller-fond)]')
    expect(screen.getByTestId('cal-devis-perime').className).not.toContain('amber')
    rerender(
      <MemoryRouter>
        <AtelierPanneaux calepinageId={CTX.calepinage.id}
          contexte={{ ...CTX, calepinage: { ...CTX.calepinage, devis_lie: { ...lie, statut: 'envoye' } } }} />
      </MemoryRouter>,
    )
    // Lot 69 (D-ACAL-73) — la phrase de l'envoyé dit ce que le geste FAIT : aperçu d'abord, puis une
    // nouvelle version (ACAL2146 : aucun numéro servi ici) ; le devis reçu par le client ne change pas.
    expect(screen.getByTestId('cal-devis-perime')).toHaveTextContent(
      'Devis envoyé : « Resynchroniser le devis » montre d’abord ce qui change, puis crée une nouvelle version ; '
      + 'le devis déjà reçu par le client ne change pas')
    expect(screen.getByTestId('cal-devis-perime')).not.toHaveTextContent('ne sera pas modifié')
    rerender(
      <MemoryRouter>
        <AtelierPanneaux calepinageId={CTX.calepinage.id}
          contexte={{ ...CTX, calepinage: { ...CTX.calepinage, devis_lie: { ...lie, statut: 'accepte' } } }} />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('cal-devis-perime'))
      .toHaveTextContent('Devis accepté : il ne sera pas modifié — créez une révision')
  })

  it('lecture seule : aucune écriture proposée', async () => {
    rendre({ lectureSeule: true })

    await waitFor(() => expect(screen.getByTestId('cal-atelier-panneaux')).toBeTruthy())
    expect(screen.queryByTestId('cal-bouton-devis')).toBeNull()
    // Le panneau LUI-MÊME reste : consulter une conception figée est le but.
    expect(screen.getByTestId('cal-lien-variantes')).toBeTruthy()
  })

  // ACAL2141 — pendant la lecture de la fiche (ou si elle échoue), « Générer le devis » ne disparaît pas sans rien dire :
  // il reste, désactivé, avec son motif — jamais un geste deviné.
  it('ACAL2141 — fiche pas encore lue : « Générer le devis » reste, désactivé, avec son motif', async () => {
    mocks.hasPermission.mockReturnValue(true)
    calepinageApi.calepinages.get.mockReturnValue(new Promise(() => {}))
    rendre()
    const bouton = await screen.findByRole('button', { name: 'Générer le devis' })
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAccessibleDescription(MOTIF_FICHE_NON_LUE)
  })
})

/* ============================================================================
   ACAL42 — LE BANDEAU FIGÉ : MOTIF SERVEUR, « RÉVISER (V2) », AUCUN DÉVERROUILLER.
   ========================================================================== */
describe('ACAL42 — bandeau de lecture seule', () => {
  it('bandeau figé : motif serveur et Réviser (v2), aucun Déverrouiller', async () => {
    mocks.hasPermission.mockReturnValue(true)
    const contexte = {
      ...CTX, modifiable: false,
      raison_lecture_seule: 'Devis accepté : révisez-le',
      revision_possible: true,
    }
    rendre({ contexte, lectureSeule: true })

    expect(screen.getByTestId('cal-bandeau-lecture-seule-raison'))
      .toHaveTextContent('Devis accepté : révisez-le')
    expect(screen.queryByTestId('cal-deverrouiller')).toBeNull()
    expect(screen.queryByText(/Déverrouiller/)).toBeNull()
    expect(await screen.findByTestId('cal-devis-reviser-lecture-seule'))
      .toHaveTextContent('Réviser (nouvelle version)')
  })

  it('P89-3 — sans le droit de modifier : le bandeau le dit, sans « figée » ni « Réviser »', async () => {
    rendre({ contexte: { ...CTX, revision_possible: true, permissions: { peut_modifier: false, peut_relever: true } }, lectureSeule: true })
    const bandeau = screen.getByTestId('cal-bandeau-lecture-seule')
    expect(bandeau).toHaveTextContent('seul un compte qui gère les calepinages')
    expect(bandeau).not.toHaveTextContent(/figée|Réviser/)
    expect(screen.queryByTestId('cal-devis-reviser-lecture-seule')).toBeNull()
  })

  it('B2 — dossier archivé : « Restaurer le dossier », jamais « Réviser », puis le contexte est relu', async () => {
    mocks.hasPermission.mockReturnValue(true)
    calepinageApi.calepinages.restaurerCorbeille = vi.fn(() => Promise.resolve({ data: { archive: false } }))
    const onRafraichir = vi.fn()
    const onRecharger = vi.fn()
    const contexte = {
      ...CTX, archive: true, modifiable: false, revision_possible: false,
      raison_lecture_seule: 'Calepinage archivé : restaurez-le avant toute modification.',
    }
    rendre({ contexte, lectureSeule: true, onRafraichir, onRecharger })

    const bandeau = screen.getByTestId('cal-bandeau-lecture-seule')
    expect(bandeau).toHaveTextContent('Dossier archivé')
    expect(bandeau).not.toHaveTextContent(/Réviser|figée/)
    await userEvent.click(within(bandeau).getByRole('button', { name: 'Restaurer le dossier' }))
    await waitFor(() => expect(onRafraichir).toHaveBeenCalledTimes(1))
    expect(calepinageApi.calepinages.restaurerCorbeille).toHaveBeenCalledWith(CTX.calepinage.id)
    expect(onRecharger).not.toHaveBeenCalled()
  })

  it('conception ouverte : aucun bandeau', async () => {
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-atelier-panneaux')).toBeTruthy())
    expect(screen.queryByTestId('cal-bandeau-lecture-seule')).toBeNull()
  })
})

/* =====================================================================  })
})

   ACAL415 — les outils et onglets de l'atelier dans la palette ⌘K.
   ========================================================================== */
describe('B3 — la fiche de l’atelier suit contexte.archive', () => {
  const archivable = { ...DETAIL, permissions: { ...DETAIL.permissions, peut_modifier: true, peut_supprimer: true } }

  it('contexte archivé : la fiche dit l’archivage', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: archivable })
    rendre({ contexte: { ...CTX, archive: true, modifiable: false }, lectureSeule: true })
    expect(await screen.findByTestId('cal-fiche-bandeau-archive')).toBeTruthy()
  })

  it('archiver depuis la fiche relit le contexte, sans recharger la page', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: archivable })
    calepinageApi.calepinages.archiver.mockResolvedValue({ data: { archive: true } })
    const onRafraichir = vi.fn()
    const onRecharger = vi.fn()
    rendre({ onRafraichir, onRecharger })
    await userEvent.click(await screen.findByTestId('cal-fiche-archiver'))
    await userEvent.click(screen.getByTestId('cal-fiche-archiver'))
    await waitFor(() => expect(onRafraichir).toHaveBeenCalledTimes(1))
    expect(onRecharger).not.toHaveBeenCalled()
  })
})

describe('ACAL415 — commandes ⌘K de l’atelier', () => {
  const ecouter = () => {
    const recus = []
    const onEvt = (e) => recus.push(e.detail.actions)
    window.addEventListener('taqinor:lead-workspace-actions', onEvt)
    return { recus, fin: () => window.removeEventListener('taqinor:lead-workspace-actions', onEvt) }
  }

  it('l’atelier poste ses commandes puis les retire au démontage', async () => {
    const { recus, fin } = ecouter()
    const outilObstacle = vi.fn()
    const { unmount } = rendre({ builderApi: { raccourcis: { outilObstacle } } })

    const actions = recus.at(-1)
    expect(actions.some((a) => a.label === 'Ouvrir Horizon lointain')).toBe(true)
    const obstacle = actions.find((a) => a.label === 'Ajouter un obstacle')
    obstacle.run()
    expect(outilObstacle).toHaveBeenCalledTimes(1)

    unmount()
    expect(recus.at(-1)).toEqual([])
    fin()
  })

  it('lecture seule : aucun outil d’édition proposé, les onglets restent', async () => {
    const { recus, fin } = ecouter()
    rendre({ lectureSeule: true, builderApi: { raccourcis: { outilObstacle: vi.fn(), outilMesure: vi.fn() } } })

    const labels = recus.at(-1).map((a) => a.label)
    expect(labels).not.toContain('Ajouter un obstacle')
    expect(labels).toContain('Mesurer une distance')
    expect(labels).toContain('Ouvrir Horizon lointain')
    fin()
  })
})

/* ACAL421 — « Conception automatique » : {lat, lng} servis → [lng, lat] attendus par le builder. */
describe('ACAL421 — conception automatique', () => {
  it('le chemin OSM fermé (dernier nœud = premier) donne un contour sans sommet répété (rejeu runner 44905036243)', () => {
    const p = [{ lat: 33.5, lng: -7.6 }, { lat: 33.5, lng: -7.59 }, { lat: 33.51, lng: -7.59 }, { lat: 33.51, lng: -7.59 }, { lat: 33.5, lng: -7.6 }]
    expect(contourLngLat(p)).toEqual([[-7.6, 33.5], [-7.59, 33.5], [-7.59, 33.51]])
  })
  const POLYGONE = [{ lat: 33.5, lng: -7.6 }, { lat: 33.5, lng: -7.59 }, { lat: 33.51, lng: -7.59 }]
  const builder = (zones = []) => ({
    serializeLayout: vi.fn(() => ({ zones })),
    ajouterPanDepuisContour: vi.fn(() => ({ ok: true, id: 'area-2' })),
  })

  it('emprise convertie en [lng, lat], pan vide remplacé, refus nommé sans emprise', async () => {
    mocks.hasPermission.mockReturnValue(true)
    const builderApi = builder()
    // Décision fondateur 21/11 : tâche de fond — « en cours » affiché pendant la recherche.
    let finir
    crmApi.lancerRechercheEmprise.mockReturnValueOnce(new Promise((r) => { finir = r }))
    rendre({ builderApi })
    fireEvent.click(await screen.findByTestId('cal-conception-auto'))
    expect(await screen.findByTestId('cal-conception-auto-message')).toHaveTextContent('Recherche du bâtiment en cours…')
    expect(screen.getByTestId('cal-conception-auto')).toBeDisabled()
    const pret = exempleContrat('crm', 'lead_emprise_recherche')
    finir({ data: { ...pret, polygon: POLYGONE } })
    await waitFor(() => expect(builderApi.ajouterPanDepuisContour).toHaveBeenCalledTimes(1))
    expect(crmApi.lancerRechercheEmprise).toHaveBeenCalledWith(CTX.calepinage.lead)
    expect(builderApi.ajouterPanDepuisContour.mock.calls[0][0])
      .toEqual([[-7.6, 33.5], [-7.59, 33.5], [-7.59, 33.51]])

    crmApi.lancerRechercheEmprise.mockResolvedValueOnce(reponseContrat('crm', 'lead_emprise_recherche', 'exemple_refus'))
    fireEvent.click(await screen.findByTestId('cal-conception-auto'))
    expect(await screen.findByTestId('cal-conception-auto-message'))
      .toHaveTextContent("OpenStreetMap n'a pas répondu")
    expect(builderApi.ajouterPanDepuisContour).toHaveBeenCalledTimes(1)
  })

  it('suit le statut de la tâche de fond jusqu’au contour, borné à 90 s, sans vraie pause', async () => {
    const enCours = exempleContrat('crm', 'lead_emprise_recherche', 'exemple_vide')
    const pret = exempleContrat('crm', 'lead_emprise_recherche')
    const attendre = vi.fn(() => Promise.resolve())
    crmApi.lancerRechercheEmprise.mockResolvedValueOnce({ data: enCours })
    crmApi.getRechercheEmprise.mockResolvedValueOnce({ data: enCours }).mockResolvedValueOnce({ data: pret })
    const builderApi = builder()
    const r = await conceptionAuto(7, builderApi, { attendre })
    expect(r).toEqual({ ok: true, message: 'Contour posé : le toit est rempli.' })
    expect(crmApi.getRechercheEmprise).toHaveBeenCalledWith(enCours.job_id)
    expect(attendre).toHaveBeenCalledTimes(2)

    crmApi.lancerRechercheEmprise.mockResolvedValueOnce({ data: enCours })
    crmApi.getRechercheEmprise.mockResolvedValue({ data: enCours })
    const borne = await conceptionAuto(7, builder(), { attendre })
    expect(borne.ok).toBe(false)
    expect(borne.message).toMatch(/trop de temps/)
    expect(attendre).toHaveBeenCalledTimes(2 + 45)
  })

  it('bouton absent : pan déjà tracé, lecture seule', async () => {
    rendre({ builderApi: builder([{ vertices: POLYGONE.map((p) => [p.lng, p.lat]) }]) })
    await waitFor(() => expect(screen.getByTestId('cal-atelier-panneaux')).toBeTruthy())
    expect(screen.queryByTestId('cal-conception-auto')).toBeNull()
    cleanup()
    rendre({ builderApi: builder(), lectureSeule: true })
    await waitFor(() => expect(screen.getByTestId('cal-atelier-panneaux')).toBeTruthy())
    expect(screen.queryByTestId('cal-conception-auto')).toBeNull()
  })
})

describe('ACAL867 — l’étape Documents guidée porte « Générer le devis »', () => {
  const rendreA = (recherche) => render(
    <MemoryRouter initialEntries={[`/${recherche}`]}>
      <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={CTX} />
    </MemoryRouter>,
  )
  // Le panneau de l'étape est chargé en différé (`React.lazy` de `atelier/onglets.js` → `panneauxAtelier`) : au
  // premier rendu à froid, la transformation de sa chaîne d'imports dépassait le délai des `findBy` (15 s) sur un
  // poste chargé, d'où un rouge instable sur le premier test du bloc (ACAL867, parfois ACAL1726). On charge le
  // module AVANT les tests, hors du délai mesuré ; les attentes ne changent pas.
  beforeAll(async () => { await import('./atelier/panneauxAtelier') }, 120_000)
  const dansActions = () => screen.getByTestId('cal-atelier-actions').querySelector('[data-testid="cal-generer-devis"]')
  // Un calepinage SANS devis lié : le bouton est « Générer le devis » (avec un devis, c'est « Resynchroniser »).
  beforeEach(() => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_detail', 'exemple_vide') })
  })

  it('étape Documents guidée : un seul bouton, DANS l’écran de l’étape, plus dans cal-atelier-actions', async () => {
    rendreA('?onglet=documents')

    const ecran = await screen.findByTestId('cal-etape-documents-ecran', {}, { timeout: 15_000 })
    await waitFor(() => expect(ecran.querySelector('[data-testid="cal-generer-devis"]')).not.toBeNull())
    expect(screen.getAllByTestId('cal-generer-devis')).toHaveLength(1)
    expect(dansActions()).toBeNull()
    // Refonte 22/11 (maquette Documents) : deux colonnes ; le bouton est au pied de « Prêt à envoyer ? » (gauche).
    const enfants = [...ecran.children]
    expect(enfants).toHaveLength(2)
    expect(enfants[0].querySelector('[data-testid="cal-generer-devis"]')).not.toBeNull()
    // ACAL1985 — en Guidé à Documents, c'est le bouton doré v2 (52 px, rayon 14 par ses jetons), pas le filet de l'Expert.
    const bouton = screen.getByTestId('cal-generer-devis')
    expect(bouton.classList.contains('cal-bouton-or')).toBe(true)
    expect(bouton.classList.contains('cal-bouton-or-grand')).toBe(true)
  }, 30_000)

  it('ACAL1726 — l’étape Documents guidée monte le bouton or avec sa flèche « → » ; l’Expert, bouton à filet, n’en porte pas', async () => {
    rendreA('?onglet=documents')
    const bouton = await screen.findByTestId('cal-generer-devis', {}, { timeout: 15_000 })
    expect(bouton.querySelector('svg')).not.toBeNull()
    cleanup()
    rendreA('?onglet=documents&mode=expert')
    await waitFor(() => expect(dansActions()).not.toBeNull())
    expect(screen.getByTestId('cal-generer-devis').querySelector('svg')).toBeNull()
  }, 30_000)

  it('ACAL867 — dans la coque : le bouton est porté dans l’emplacement ouvert par l’écran de l’étape (portail), une seule fois', async () => {
    const emplacement = document.createElement('div')
    emplacement.setAttribute('data-testid', 'cal-etape-documents-devis')
    document.body.appendChild(emplacement)
    try {
      render(
        <MemoryRouter initialEntries={['/?onglet=documents']}>
          <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={CTX} dansCoque portailDevis={emplacement} />
        </MemoryRouter>,
      )
      await waitFor(() => expect(emplacement.querySelector('[data-testid="cal-generer-devis"]')).not.toBeNull(), { timeout: 15_000 })
      expect(screen.getAllByTestId('cal-generer-devis')).toHaveLength(1)
      expect(within(emplacement).getAllByTestId('cal-generer-devis')).toHaveLength(1)
      expect(dansActions()).toBeNull()
    } finally {
      cleanup()
      emplacement.remove()
    }
  }, 30_000)

  it('hors de l’étape Documents, ou en mode expert : le bouton reste dans cal-atelier-actions', async () => {
    rendreA('')
    await waitFor(() => expect(dansActions()).not.toBeNull())
    expect(screen.queryByTestId('cal-etape-documents-ecran')).toBeNull()
    cleanup()
    rendreA('?onglet=documents&mode=expert')
    await waitFor(() => expect(dansActions()).not.toBeNull())
    expect(screen.getAllByTestId('cal-generer-devis')).toHaveLength(1)
    expect(screen.queryByTestId('cal-etape-documents-ecran')).toBeNull()
    // ACAL1802 — en Expert l'or n'est pas l'action de l'étape : bouton à filet.
    expect(screen.getByTestId('cal-generer-devis').classList.contains('cal-bouton-or')).toBe(false)
  }, 30_000)

  /* Lot 69 (agricole-atelier) — un lead agricole : le serveur refuse « Générer le devis » (409). Le bouton principal de
     l'atelier renvoie au devis agricole servi (`cible.devis_agricole`), ou à sa création quand il n'existe pas. */
  it('lead agricole : « Ouvrir le devis agricole », jamais « Générer le devis » ; sans devis agricole, « Créer »', async () => {
    const agricole = (devis) => ({ ...CTX, chiffrage: { ...CTX.chiffrage, marche: 'agricole' },
      cible: { ...CTX.cible, devis_agricole: devis } })
    const rendreAgricole = (devis) => render(
      <MemoryRouter><AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={agricole(devis)} /></MemoryRouter>)
    rendreAgricole({ id: 7, reference: 'DEV-2026-0007' })
    const lien = within(screen.getByTestId('cal-atelier-actions')).getByRole('link', { name: 'Ouvrir le devis agricole DEV-2026-0007' })
    expect(lien.getAttribute('href')).toBe('/ventes/devis/7')
    expect(screen.queryByTestId('cal-generer-devis')).toBeNull()
    expect(screen.queryByText(/Générer le devis/)).toBeNull()
    cleanup()
    rendreAgricole(null)
    const creer = within(screen.getByTestId('cal-atelier-actions')).getByRole('link', { name: 'Créer le devis agricole' })
    expect(creer.getAttribute('href')).toBe(`/ventes/devis/nouveau?lead=${CTX.calepinage.lead}&calepinage=${CTX.calepinage.id}`)
    expect(screen.queryByTestId('cal-generer-devis')).toBeNull()
  })
})

/* Lot 90 (B30) — après « Version 3 créée », l'en-tête disait la V3 et la ligne « Devis lié : » encore la V2. */
it('B30 — un nouveau devis lié au contexte : la ligne « Devis lié : » relit et dit la même référence', async () => {
  mocks.hasPermission.mockReturnValue(true)
  const lie = CTX.calepinage.devis_lie
  const v3 = { ...lie, id: lie.id + 1, reference: 'DEV-ESSAI-V3', statut: 'brouillon' }
  const lu = (devis) => ({ data: { id: CTX.calepinage.id, layout_hash: 'x', devis } })
  calepinageApi.calepinages.get.mockResolvedValue(lu({ ...lie, statut: 'brouillon' }))
  const vue = (devis) => (
    <MemoryRouter><AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={{ ...CTX, calepinage: { ...CTX.calepinage, devis_lie: devis } }} /></MemoryRouter>)
  const { rerender } = render(vue(lie))
  expect(await screen.findByTestId('cal-devis-lie-lien')).toHaveTextContent(lie.reference)
  calepinageApi.calepinages.get.mockResolvedValue(lu(v3))
  rerender(vue(v3))
  await waitFor(() => expect(screen.getByTestId('cal-devis-lie-lien')).toHaveTextContent('DEV-ESSAI-V3'))
})

/* ACAL351 S-H (lot 54, rejeu 23) — devis lié FIGÉ (`devis_lie.statut`, lu par `projet.phraseDevisFige`, la source du haut) :
   l'étape Documents ne l'offre plus en bouton principal, elle DIT « Devis … : lecture seule » (texte). Le chemin « Passer
   outre » du Directeur reste le bouton à filet de l'Avancé. Un brouillon ou un envoyé garde son bouton doré.
   Lot 55 (point 2) — en Avancé, ce filet n'est offert qu'au compte que le serveur dit franchir le gel
   (`devis_lie.conception_franchissable`) et se nomme « Passer outre : resynchroniser le devis … » ; aux autres, la phrase. */
describe('ACAL351 S-H — étape Documents : un devis lié figé n’est jamais l’action principale', () => {
  const rendreLie = (statut, recherche, { franchissable = true, enregistrerAvant } = {}) => {
    const lie = { ...CTX.calepinage.devis_lie, statut, conception_franchissable: franchissable }
    calepinageApi.calepinages.get.mockResolvedValue({ data: { ...DETAIL, devis: { ...DETAIL.devis, statut } } })
    return render(
      <MemoryRouter initialEntries={[`/${recherche}`]}>
        <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={{ ...CTX, calepinage: { ...CTX.calepinage, devis_lie: lie } }}
          enregistrerAvant={enregistrerAvant} />
      </MemoryRouter>,
    )
  }
  const resyncDansActions = () => screen.getByTestId('cal-atelier-actions').querySelector('[data-testid="cal-resynchroniser-devis"]')
  const FIGES = [['accepte', 'Devis accepté', 'accepté'], ['refuse', 'Devis refusé', 'refusé'], ['expire', 'Devis expiré', 'expiré']]

  it.each(FIGES)(
    'devis %s : la phrase à Documents ; en Avancé, le Directeur lit « Passer outre : … » et le dialogue commun passe avant toute écriture',
    async (statut, libelle, etat) => {
      rendreLie(statut, '?onglet=documents')
      // L'écran de l'étape se remonte au premier rendu : la phrase est relue dans l'écran COURANT.
      await waitFor(() => expect(within(screen.getByTestId('cal-etape-documents-ecran'))
        .getByText(`${libelle} : lecture seule`)).toBeVisible(), { timeout: 15_000 })
      expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
      cleanup()
      const questions = []
      onTestFinished(brancherDemandePasseOutre(async (message) => { questions.push(message); return false }))
      // Le 1er pas du geste est l'écriture de la conception, que le serveur refuse (409 marqué `passe_outre`,
      // `calepinage/services/verrou.py`) tant que le dialogue commun (`api/axios.js`) n'a pas dit oui : rejouée ici ainsi.
      const enregistrerAvant = vi.fn(async () => ((await demanderPasseOutre(`${libelle} : son calepinage est figé.`))
        ? { enregistre: true, passeOutre: true } : { enregistre: false, passeOutreDecline: true }))
      rendreLie(statut, '?onglet=documents&mode=expert', { enregistrerAvant })
      await waitFor(() => expect(resyncDansActions()).not.toBeNull())
      expect(resyncDansActions().textContent).toBe(`Passer outre : resynchroniser le devis ${etat}`)
      expect(resyncDansActions().classList.contains('cal-bouton-or')).toBe(false)
      fireEvent.click(resyncDansActions())
      await waitFor(() => expect(questions).toEqual([`${libelle} : son calepinage est figé.`]))
      expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled()
      expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
    }, 30_000)

  it.each(FIGES)('devis %s, compte qui ne passe pas outre : en Avancé, aucun bouton de resynchronisation, la phrase seule',
    async (statut, libelle) => {
      rendreLie(statut, '?onglet=documents&mode=expert', { franchissable: false })
      await waitFor(() => expect(within(screen.getByTestId('cal-atelier-actions'))
        .getByText(`${libelle} : lecture seule`)).toBeVisible(), { timeout: 15_000 })
      expect(screen.queryByTestId('cal-resynchroniser-devis')).toBeNull()
    }, 30_000)

  it.each(['brouillon', 'envoye'])('devis %s : l’étape Documents garde « Resynchroniser le devis » en bouton doré', async (statut) => {
    rendreLie(statut, '?onglet=documents')
    await waitFor(() => expect(within(screen.getByTestId('cal-etape-documents-ecran'))
      .getByTestId('cal-resynchroniser-devis').classList.contains('cal-bouton-or')).toBe(true), { timeout: 15_000 })
    expect(screen.queryByText(/: lecture seule$/)).toBeNull()
  }, 30_000)
})

/* T4-X7-010 — feuille « Avancé » au doigt (tablette) : les liens (« Montrer au client », « Relevé de visite »…) mesuraient
   20 px de haut. Toute cible de la feuille fait au moins 44 px de haut sur un écran tactile. */
describe('T4-X7-010 — feuille « Avancé » : cibles de 44 px au doigt', () => {
  it('un lien de la feuille fait 44 px de haut sous (pointer: coarse)', () => {
    const style = feuilleAuDoigt('src/styles/calepinage/56-coque-responsive.css')
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="cal-coque"><div class="cal-coque-avance"><div class="flex"><a href="#x">Montrer au client</a></div></div></div>'
    document.body.appendChild(hote)
    try {
      expect(getComputedStyle(hote.querySelector('a')).minHeight).toBe('44px')
    } finally { style.remove(); hote.remove() }
  })
})

/* ACAL1442 (lot 52) — à 820 × 1180 en Expert, étape Toit, les ↶ ↷ que `creerAnnulerAtelier` pose devant « Effacer » mesuraient
   42 × 44 : ils copient la classe `rp9-chip` de l'ancre (rembourrage 14 px de chaque côté autour d'un seul glyphe) et seul le
   plancher tactile de l'ERP leur donnait 44 de haut. Le test joue le VRAI module et la VRAIE feuille de l'étape : il prouve le nom
   accessible et la règle 44 × 44 bordure comprise ; il ne mesure aucune boîte (jsdom ne pose rien) ni ne prouve que la rangée ne
   bouge pas. Mutant : retirer la règle (ou le crochet `data-geste-atelier`) ⇒ rouge. */
describe('ACAL1442 — ↶ ↷ de l’atelier : 44 × 44 et un nom qui dit le geste', () => {
  it('les deux boutons posés devant « Effacer » portent leur geste et une cible de 44 × 44 px', () => {
    const style = chargerFeuilles('51-etape-toit.css')
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="cal-coque" data-expert="1" data-etape="toit"><div><button type="button" id="rp9-clear" class="rp9-chip">Effacer</button></div></div>'
    document.body.appendChild(hote)
    try {
      creerAnnulerAtelier({ ancre: hote.querySelector('#rp9-clear'), editeur: { undo: () => false, redo: () => false },
        modeDisposition: () => true, apres: () => {}, setStatus: () => {} })
      expect(['Annuler la dernière action', 'Rétablir l’action annulée'].map((nom) => {
        const cs = getComputedStyle(within(hote).getByRole('button', { name: nom }))
        return [nom, cs.minWidth, cs.minHeight, cs.boxSizing]
      })).toEqual([['Annuler la dernière action', '44px', '44px', 'border-box'], ['Rétablir l’action annulée', '44px', '44px', 'border-box']])
    } finally { style.remove(); hote.remove() }
  })

  /* Lot 65 — la carte de l'obstacle sélectionné, à 1440 × 900 : « Type d'obstacle » à côté de son sélecteur le réduisait à
     196 px, « Climatiseur / groupe d… » ; « Provenance » de même (« Depuis un plan (bloque le compte) »). Intitulé au-dessus,
     sélecteur sur toute la largeur. Ne mesure aucune boîte (jsdom) : la largeur rendue est relevée en direct. Mutant : remettre
     la rangée (row) ⇒ rouge. */
  it('« Type d’obstacle » et « Provenance » : intitulé au-dessus, sélecteur sur toute la largeur de la carte', () => {
    const style = chargerFeuilles('51-etape-toit.css')
    const hote = document.createElement('div')
    hote.innerHTML = '<div class="cal-coque"><div id="rp9-obs-edit">'
      + '<label class="rp9-obs-type-row">Type d’obstacle <select id="rp9-obs-type"></select></label>'
      + '<label class="rp9-obs-provenance-row">Provenance <select id="rp9-obs-provenance"></select></label></div></div>'
    document.body.appendChild(hote)
    try {
      expect(['.rp9-obs-type-row', '.rp9-obs-provenance-row'].map((l) => {
        const ligne = getComputedStyle(hote.querySelector(l))
        return [l, ligne.flexDirection, ligne.alignItems, getComputedStyle(hote.querySelector(`${l} select`)).width]
      })).toEqual([['.rp9-obs-type-row', 'column', 'stretch', '100%'], ['.rp9-obs-provenance-row', 'column', 'stretch', '100%']])
    } finally { style.remove(); hote.remove() }
  })

  /* Lot 52, point 5 — même mesure (820 × 1180, Expert, Toit) : « Masquer ce message » 28 × 44 (largeur 28 px de
     50-coque-atelier.css) et « Effacer la sélection » du VRAI Combobox 20 × 44 (`size-5`). Prouve la règle au doigt
     (44 de large bordure comprise) et la réserve sous le texte du champ ; ne mesure aucune boîte. La poignée « Replier »
     garde 28 × 64 (ACAL2093, Tablette.dc.html). Mutant : retirer la règle ⇒ rouge. */
  it('au doigt, « Masquer ce message » et « Effacer la sélection » font 44 px de large', () => {
    const style = feuilleAuDoigt('src/styles/calepinage/56-coque-responsive.css')
    const hote = document.createElement('div')
    document.body.appendChild(hote)
    hote.innerHTML = '<div class="cal-coque" data-expert="1" data-etape="toit"><div class="cal-coque-statut">'
      + '<button type="button" class="cal-coque-statut-fermer" aria-label="Masquer ce message">×</button></div><div id="c"></div></div>'
    const { unmount } = render(<Combobox options={[{ value: '1', label: 'Lead 1' }]} value="1" />, { container: hote.querySelector('#c') })
    try {
      expect(['Masquer ce message', 'Effacer la sélection'].map((nom) => {
        const cs = getComputedStyle(within(hote).getByRole('button', { name: nom }))
        return [nom, cs.minWidth, cs.boxSizing]
      })).toEqual([['Masquer ce message', '44px', 'border-box'], ['Effacer la sélection', '44px', 'border-box']])
      expect(getComputedStyle(within(hote).getByRole('combobox').firstElementChild).paddingRight).toBe('42px')
    } finally { unmount(); style.remove(); hote.remove() }
  })
})

/* ACAL1293 — l'étape Toit guidée de la VRAIE coque, à l'image de la maquette v2 (Main.dc.html) : « Étape 1 sur 5 »,
   « Le toit », les quatre blocs dans l'ordre (Forme, Dimensions, Pente et orientation, Obstacles), le bouton de pied
   « Poser les panneaux ». L'adresse du client (#rp9-search / #rp9-address, posée par le constructeur dans la scène) est
   MONTÉE, id inchangé, mais cachée une fois un toit fermé (50-coque-atelier.css) ; Expert la rouvre, et un calepinage
   sans toit la garde (ACAL1410). Mutant : réafficher #rp9-address en Guidé ⇒ ce cas rougit. */
describe('ACAL1293 — étape Toit guidée de la coque', () => {
  let style
  beforeEach(() => {
    style = chargerFeuilles('49-jetons-v2.css', '50-coque-atelier.css', '51-etape-toit.css', '56-coque-responsive.css')
  })
  afterEach(() => { style.remove(); cleanup(); window.localStorage.clear() })

  // Ce que le constructeur pose : dans la scène, la recherche d'adresse, la carte et, APRÈS la carte, les aides au tracé
  // (« Angles droits » et son pas, mapDraw.ts) ; dans le groupe Toit du panneau, la rangée « Effacer · + Ajouter une zone
  // (toit fermé) · tuiles de forme (formesToit.ts, 7 dont « 1 pan ») · Parcelle · Surface » et le bloc #rp9-config.
  const FORMES = [['flat', 'Plat'], ['shed', '1 pan'], ['gable', '2 pans'], ['hip', '4 pans'], ['l_gable', 'En L'], ['t_gable', 'En T'], ['libre', 'Tracé libre']]
  const rendreCoque = ({ toitFerme = true, onglet = '', scene = null, atelier = false, ecranProps = undefined, expert = false } = {}) => render(
    <MemoryRouter initialEntries={[`/calepinage/1${onglet ? `?onglet=${onglet}` : ''}${expert ? `${onglet ? '&' : '?'}mode=expert` : ''}`]}>
      <Routes><Route path="/calepinage/:id" element={(
        <CoqueAtelier calepinageId={1} titre="Pose" retour={{ to: '/calepinage', libelle: 'Calepinages' }} ecranProps={ecranProps}
          // Le câblage d'AtelierCoque : l'inspecteur (ses onglets, dont Pente) vit dans la feuille « Avancé ».
          renderAtelierPanneaux={atelier ? (coque) => (
            <AtelierPanneaux calepinageId={CTX.calepinage.id} contexte={CTX} dansCoque expert={coque.expert}
              onBasculerExpert={coque.onBasculerExpert} parcours={coque.parcours} portailDevis={coque.portailDevis} />
          ) : undefined} carte={scene ?? (
          <>
            <form id="rp9-search"><input id="rp9-address" placeholder="Adresse du client" /><button type="submit">Localiser</button></form>
            <div className="rp9-map-wrap">
              <div className="absolute"><button id="rp9-finish" disabled>Terminer le tracé</button></div>
            </div>
            <div id="rp9-trace-chips">
              <span className="rp9-snap-angle-row"><button type="button" id="rp9-snap-angle" aria-pressed="true">Angles droits</button>
                <select id="rp9-snap-angle-pas" aria-label="Pas d’angle"><option>90°</option></select></span>
            </div>
          </>
        )} groupes={{ toit: (
          <>
            <div>
              <button type="button" id="rp9-clear">Effacer</button>
              <button type="button" id="rp9-add-area" disabled={!toitFerme}>+ Ajouter une zone</button>
              <div id="rp9-formes-toit" role="group" aria-label="Forme du toit">
                {FORMES.map(([forme, nom]) => (
                  <button key={forme} type="button" className="rp9-chip rp9-tuile-forme" data-forme={forme} aria-pressed="false">{nom}</button>))}
              </div>
              <button type="button" id="rp9-parcelle">Parcelle</button>
              <p>Surface : <span id="rp9-area-value">—</span></p>
            </div>
            <BuilderToit chipClass="rp9-chip" />
          </>
        ) }} />
      )} /></Routes>
    </MemoryRouter>,
  )
  // Visible au sens de `mesurerPremierEcran` (e2e) sans géométrie (jsdom n'en a pas) : ni `hidden`, ni `display: none`,
  // ni `visibility: hidden` sur l'élément ou un ancêtre.
  const estVisible = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n)
      if (n.hidden || cs.display === 'none' || cs.visibility === 'hidden') return false
    }
    return true
  }
  const SEL = 'button, a[href], input, select, textarea, [role=tab]'
  const nomDe = (el) => (el.getAttribute('aria-label') || el.textContent || el.labels?.[0]?.textContent || el.title
    || el.getAttribute('placeholder') || el.value || '')
    .replace(/\s+/g, ' ').trim()
  /** Les boîtes du corps du panneau dans l'ordre où l'écran les pose : les `display: contents` sont aplatis, puis tri
      stable par `order` (ce que fait la colonne flex). */
  const ordreVisuel = (corps) => {
    const boites = []
    const parcourir = (n) => {
      for (const enfant of n.children) {
        if (!estVisible(enfant)) continue
        if (getComputedStyle(enfant).display === 'contents') parcourir(enfant)
        else boites.push(enfant)
      }
    }
    parcourir(corps)
    return boites.map((b, i) => [Number(getComputedStyle(b).order) || 0, i, b]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , b]) => b)
  }

  it('étape Toit guidée : 4 blocs dans l’ordre, adresse absente, bouton de pied', async () => {
    rendreCoque()
    expect(await screen.findByText('Étape 1 sur 5', {}, { timeout: 15_000 })).toBeInTheDocument()
    expect(screen.getByText('Le toit')).toBeInTheDocument()
    await waitFor(() => expect([...document.querySelectorAll('.cal-etape-toit h2')].map((n) => n.textContent))
      .toEqual(['Forme', 'Dimensions', 'Pente et orientation', 'Obstacles']), { timeout: 15_000 })
    expect(screen.getByTestId('cal-action-etape-suivante')).toHaveTextContent('Poser les panneaux')
    const adresse = document.getElementById('rp9-address')
    expect(adresse, 'l’adresse reste montée (id inchangé)').toBeInTheDocument()
    expect(adresse, 'Guidé, toit fermé : pas d’adresse à l’écran').not.toBeVisible()
    expect(screen.queryByRole('button', { name: 'Localiser' })).toBeNull()
    // Expert rouvre l'adresse (et le formulaire de pente du constructeur).
    fireEvent.click(within(screen.getByTestId('cal-barre-projet')).getByRole('button', { name: 'Expert' }))
    await waitFor(() => expect(document.getElementById('rp9-address')).toBeVisible())
  }, 30_000)

  // Les contrôles du panneau de Main.dc.html (maquette v2), dans l'ordre : six tuiles, Longueur (12,4) et Largeur (8,6),
  // Confirmer, Je ne la connais pas, + Ajouter, Poser les panneaux → (12). Le réel les nomme ainsi, un pour un.
  const PANNEAU_MAQUETTE = ['Plat', '2 pans', '4 pans', 'En L', 'En T', 'Tracé libre', 'Longueur', 'Largeur', 'Confirmer',
    'Je ne la connais pas', '+ Ajouter', 'Poser les panneaux']

  it('ACAL1293 — panneau : Forme, ses six tuiles, Dimensions, Pente, Obstacles, pied ; contrôles visibles = ceux de la maquette ; angles droits masqués', async () => {
    rendreCoque()
    const pied = await screen.findByTestId('cal-action-etape-suivante', {}, { timeout: 15_000 })
    // Ce que le script écrit une fois un toit fermé : #rp9-config ouvert, la pente lue et sa mention « à confirmer ».
    document.getElementById('rp9-config').hidden = false
    document.getElementById('rp9-pitch-value').textContent = '30°'
    const note = document.createElement('p') // posée par le script (hypotheses.ts), pas par BuilderToit
    note.id = 'rp9-pitch-note'
    note.textContent = 'Pente supposée : à confirmer'
    document.getElementById('rp9-config').append(note)
    const panneau = screen.getByTestId('cal-panneau-etape')
    await waitFor(() => expect(within(panneau).getByRole('button', { name: 'Confirmer' })).toBeInTheDocument(), { timeout: 15_000 })
    // Tête (« Étape 1 sur 5 », « Le toit »), corps, pied : dans cet ordre.
    expect([...panneau.querySelectorAll('.cal-panneau-etape-rang, .cal-panneau-etape-titre, .cal-panneau-etape-corps, .cal-panneau-etape-pied')]
      .map((n) => n.className)).toEqual(['cal-panneau-etape-rang', 'cal-panneau-etape-titre', 'cal-panneau-etape-corps', 'cal-panneau-etape-pied'])
    expect(panneau.querySelector('.cal-panneau-etape-rang')).toHaveTextContent('Étape 1 sur 5')
    expect(panneau.querySelector('.cal-panneau-etape-titre')).toHaveTextContent('Le toit')
    expect(pied.closest('.cal-panneau-etape-pied')).not.toBeNull()
    expect(pied).toHaveTextContent('Poser les panneaux')
    // Corps : les tuiles du script se posent sous « Forme », avant « Dimensions » (colonne flex, `order`).
    const etiquette = (b) => (b.id === 'rp9-formes-toit' ? 'tuiles' : b.querySelector('h2')?.textContent ?? b.outerHTML.slice(0, 60))
    const boites = ordreVisuel(panneau.querySelector('.cal-panneau-etape-corps')).filter((b) => b.textContent.trim())
    expect(boites.map(etiquette)).toEqual(['Forme', 'tuiles', 'Dimensions', 'Pente et orientation', 'Obstacles'])
    // Contrôles visibles du panneau, dans l'ordre de l'écran (tête, corps, pied) : exactement ceux de la maquette, aucun
    // de plus (≤ 12). « 1 pan », Effacer, + Ajouter une zone, Parcelle et le formulaire du constructeur n'y sont pas.
    const dans = (b) => (b.matches(SEL) ? [b] : [...b.querySelectorAll(SEL)])
    const visibles = [
      ...dans(panneau.querySelector('.cal-panneau-etape-tete')),
      ...ordreVisuel(panneau.querySelector('.cal-panneau-etape-corps')).flatMap(dans),
      ...dans(panneau.querySelector('.cal-panneau-etape-pied')),
    ].filter(estVisible).map(nomDe)
    expect(visibles).toEqual(PANNEAU_MAQUETTE)
    expect([...panneau.querySelectorAll(SEL)].filter(estVisible)).toHaveLength(PANNEAU_MAQUETTE.length)
    // Ni champ d'adresse ni rangée d'angles droits en Guidé : montés (ids inchangés), jamais à l'écran.
    // L53 — l'étape relit le toit par minuterie (`useEtatToit`, 500 ms) : « toit fermé » (plus de `data-sans-toit`, ACAL1410,
    // qui montre l'adresse) peut n'être lu qu'au tic suivant le rendu (rouge 1 fois sur 20 en CI).
    await waitFor(() => expect(document.querySelector('.cal-coque')).not.toHaveAttribute('data-sans-toit'), { timeout: 5_000 })
    for (const id of ['rp9-address', 'rp9-snap-angle', 'rp9-snap-angle-pas']) {
      expect(document.getElementById(id), id).toBeInTheDocument()
      expect(estVisible(document.getElementById(id)), id).toBe(false)
    }
    // Expert les rend, avec le formulaire de pente du constructeur.
    fireEvent.click(within(screen.getByTestId('cal-barre-projet')).getByRole('button', { name: 'Expert' }))
    await waitFor(() => expect(estVisible(document.getElementById('rp9-address'))).toBe(true))
    for (const id of ['rp9-snap-angle', 'rp9-snap-angle-pas']) expect(estVisible(document.getElementById(id)), id).toBe(true)
    expect(estVisible(document.querySelector('[data-rooftype="pitched"]'))).toBe(true)
  }, 30_000)

  /* ACAL1293 (lot 43) — le COMPTE des contrôles visibles de la page entière en Guidé (barre, rail, carte, barre d'outils,
     soleil, panneau), au sens de `mesurerPremierEcran` (e2e) : `SEL`, visible, hors bandeau d'alerte, une boîte non nulle
     (la case miroir `cal-mode-expert` mesure 0 × 0). Plafonds FIGÉS depuis les maquettes v2 (jamais relus à l'écran) :
     Main.dc.html 35, Panneaux.dc.html 26 (relevés le 18/12 avec le même sélecteur). Les contrôles sont nommés par le
     produit ; trois noms de la maquette diffèrent : « Retour aux calepinages » (Calepinages), « Tracer un pan » (Ajouter un
     pan) et le bouton du module (sa ligne de produit). jsdom n'a ni MapLibre ni mise en page : les deux boutons de zoom
     sont posés dans #rp9-map comme le script les crée (BuilderCarte les renomme), le reste est le VRAI rendu. */
  const PLAFOND_MAQUETTE = { toit: 35, panneaux: 26 }
  const BARRE_RAIL_CARTE = ['Calepinages', 'Guidé', 'Expert', 'Générer le devis', 'Toit', 'Panneaux', 'Électrique', 'Résultats',
    'Documents', 'Avancé', 'Zoomer', 'Dézoomer', 'Plein écran', 'Remettre le nord en haut']
  const MAQUETTE_TOIT = [...BARRE_RAIL_CARTE, 'Sélectionner', 'Tracer un pan', 'Ajouter un obstacle', 'Mesurer', 'Annuler',
    'Rétablir', 'Plan', '3D', "Soleil : 21 juin, 14 h 30. Changer l'heure", ...PANNEAU_MAQUETTE]
  const MAQUETTE_PANNEAUX = [...BARRE_RAIL_CARTE, 'Lire la journée', 'Hiver', 'Été', 'Module', 'Couvrir la facture',
    'Le plus de panneaux', 'Portrait', 'Paysage', 'Au mieux', 'Retirer ces 2 panneaux', 'Garder', 'Raccorder les panneaux']
  // Visibles sans pendant v2, chacun par une décision tracée (rien d'autre ne passe).
  const SANS_PENDANT = {
    toit: { 'Montrer au client': 'ACAL1809' },
    panneaux: {
      'Montrer au client': 'ACAL1809',
      'Heure du soleil': 'ACAL1818', // la maquette dessine la piste du curseur (div décorative) ; le produit la rend touchable
      'Ensoleillement de chaque panneau': 'ACAL1981', // titre de la légende, bouton pour rallumer sans « Avancé »
      'Personnaliser la disposition': 'T4-X7-012', // <summary> (hors SEL) : « Retirer un panneau » y vit
    },
  }
  const CLE_PAR_TESTID = { 'cal-panneaux-module': 'Module', 'cal-panneaux-option-facture': 'Couvrir la facture',
    'cal-panneaux-option-max': 'Le plus de panneaux' }
  const cleDe = (el) => CLE_PAR_TESTID[el.closest('[data-testid]')?.dataset.testid] ?? nomDe(el)
  const aUneBoite = (el) => !(getComputedStyle(el).width === '0px' && getComputedStyle(el).height === '0px')
  const affiches = (sel) => [...document.querySelectorAll(sel)].filter((el) => estVisible(el) && aUneBoite(el)
    && !el.closest('.cal-coque-alertes'))

  const monterPage = async (onglet) => {
    const ref = { current: null }
    rendreCoque({ onglet, atelier: true, scene: <BuilderCarte basculerPleinEcran3d={() => {}} chipClass="rp9-chip" inputClass="" mapWrapRef={ref} pleinEcran3d={false} /> })
    // Les deux boutons de zoom que MapLibre crée dans #rp9-map (noms anglais, renommés par BuilderCarte).
    document.getElementById('rp9-map').insertAdjacentHTML('beforeend', '<div class="maplibregl-ctrl-group">'
      + '<button type="button" class="maplibregl-ctrl-zoom-in" aria-label="Zoom in"></button>'
      + '<button type="button" class="maplibregl-ctrl-zoom-out" aria-label="Zoom out"></button></div>')
    if (onglet === 'fiches') {
      // L'avis d'ombrage du constructeur (shadingUi.ts) : sa proposition de retrait, l'état de la maquette Panneaux.
      document.body.insertAdjacentHTML('beforeend', '<div id="faux-ombrage" hidden><p id="rp9-solar-access">Vous pouvez retirer '
        + 'les 2 modules à l’ombre.</p><button type="button" id="rp9-solar-access-apply">Appliquer</button></div>')
      await screen.findByRole('button', { name: 'Garder' }, { timeout: 15_000 })
    } else {
      await screen.findByTestId('cal-barre-outils-carte', {}, { timeout: 15_000 })
      // L'état de la maquette Main : un toit EN PENTE fermé, pente lue par le script et « à confirmer ».
      for (const b of document.querySelectorAll('[data-rooftype]')) b.setAttribute('aria-pressed', String(b.dataset.rooftype === 'pitched'))
      document.getElementById('rp9-config').hidden = false
      document.getElementById('rp9-pitch-value').textContent = '30°'
      document.getElementById('rp9-config').insertAdjacentHTML('beforeend', '<p id="rp9-pitch-note">Pente supposée : à confirmer</p>')
      await screen.findByRole('button', { name: 'Je ne la connais pas' }, { timeout: 15_000 })
      await waitFor(() => expect(document.querySelector('.cal-toit-pente-modifier')).not.toBeNull())
    }
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zoomer' })).toBeInTheDocument())
  }
  // Chaque contrôle visible (SEL, plus les <summary> que SEL ne compte pas) a son pendant v2 ou une décision tracée.
  const sansPendant = (maquette, exceptions) => affiches(`${SEL}, summary`).map(cleDe)
    .filter((n) => !maquette.includes(n) && !(n in exceptions))

  it('ACAL1293 — étape Toit guidée : au plus 35 contrôles (Main.dc.html), aucun sans pendant v2 ; « Modifier la pente » repliée, sa saisie dans « Avancé » (Expert) › Pente', async () => {
    await monterPage('')
    expect(MAQUETTE_TOIT).toHaveLength(PLAFOND_MAQUETTE.toit)
    expect(sansPendant(MAQUETTE_TOIT, SANS_PENDANT.toit)).toEqual([])
    expect(affiches(SEL).length).toBeLessThanOrEqual(PLAFOND_MAQUETTE.toit)
    // ACAL1293 (lot 45, rejeu : 37 et 38) — le toit mesuré a DEUX pans sans cotes du toit entier connues : le toit entier se
    // LIT (pas deux champs vides de plus), chaque contrôle a un nom lu comme la mesure de l'écran (attribut, texte, valeur :
    // jamais le <label>), et le plafond tient. Le constructeur pose la géométrie du pan (masquée en Guidé) et deux zones.
    document.body.insertAdjacentHTML('beforeend', '<div style="display:none"><div id="rp9-pan-geometry">'
      + '<input id="rp9-pan-largeur" value="4"><input id="rp9-pan-longueur" value="12"></div>'
      + '<ul id="rp9-areas-list"><li data-area-row="area-1"></li><li data-area-row="area-2"></li></ul></div>')
    await waitFor(() => expect(screen.getByTestId('cal-pan-dimensions')).toBeInTheDocument(), { timeout: 15_000 })
    const nomEcran = (el) => (el.getAttribute('aria-label') || el.textContent || el.title || el.getAttribute('placeholder')
      || el.value || '').replace(/\s+/g, ' ').trim()
    expect(affiches(SEL).filter((el) => !nomEcran(el)).map((el) => el.outerHTML.slice(0, 80))).toEqual([])
    expect(affiches(SEL).length).toBeLessThanOrEqual(PLAFOND_MAQUETTE.toit)
    // Repliée, pas supprimée : montée (Guidé la cache), et la MÊME saisie (SaisiePente) s'ouvre par « Avancé » en Expert,
    // onglet Pente. En Guidé, la feuille « Avancé » ne monte aucun panneau d'onglet (Rail.jsx, `dansCoque && !expert`).
    const modifier = document.querySelector('.cal-toit-pente-modifier')
    expect(modifier).toBeInTheDocument()
    expect(estVisible(modifier)).toBe(false)
    fireEvent.click(within(screen.getByTestId('cal-barre-projet')).getByRole('button', { name: 'Expert' }))
    const feuille = document.querySelector('.cal-coque-avance')
    await waitFor(() => expect(estVisible(feuille)).toBe(true))
    const onglet = await within(feuille).findByRole('tab', { name: 'Pente' }, { timeout: 15_000 })
    fireEvent.mouseDown(onglet, { button: 0 }) // Radix ouvre l'onglet à l'appui (Rail.jsx, Tabs)
    const formulaire = await within(feuille).findByTestId('cal-pente', {}, { timeout: 15_000 })
    expect(estVisible(formulaire)).toBe(true)
  }, 60_000)

  it('ACAL1293 — étape Panneaux guidée : au plus 26 contrôles de la maquette (Panneaux.dc.html), les autres nommés par leur décision', async () => {
    const feuille52 = chargerFeuilles('52-etape-panneaux.css') // la boussole et la carte soleil de l'étape Panneaux
    onTestFinished(() => feuille52.remove())
    await monterPage('fiches')
    expect(MAQUETTE_PANNEAUX).toHaveLength(PLAFOND_MAQUETTE.panneaux)
    expect(sansPendant(MAQUETTE_PANNEAUX, SANS_PENDANT.panneaux)).toEqual([])
    const comptes = affiches(SEL).map(cleDe)
    // Hors décisions tracées, au plus la maquette. Le compte BRUT (avec « Heure du soleil » et la légende) la dépasse :
    // le figer ici cacherait l'écart — il est rapporté au fondateur (ACAL1293, lot 43) et se mesure à l'écran (1440 × 900).
    expect(comptes.filter((n) => !(n in SANS_PENDANT.panneaux)).length).toBeLessThanOrEqual(PLAFOND_MAQUETTE.panneaux)
  }, 60_000)

  it('ACAL1410 — sans toit, l’adresse reste à l’écran en Guidé (pour localiser le toit)', async () => {
    rendreCoque({ toitFerme: false })
    await screen.findByText('Étape 1 sur 5', {}, { timeout: 15_000 })
    await waitFor(() => expect(document.querySelector('.cal-coque').dataset.sansToit).toBe('1'), { timeout: 15_000 })
    expect(document.getElementById('rp9-address')).toBeVisible()
  }, 30_000)

  /* Lot 67 (point 1) — dans la VRAIE coque, `BoutonDevis` est monté par l'atelier et PORTÉ (portail) dans l'emplacement que
     l'écran Documents ouvre à son pied : le contexte de la carte ne lui parvient pas. « Le devis portera » restait dans la
     colonne du bouton (demi-largeur), l'emplacement pleine largeur vide. Mutant : retirer le repérage DOM ⇒ rouge. */
  it('Lot 67 — étape Documents de la coque : « Le devis portera » est rendu dans l’emplacement pleine largeur de la carte', async () => {
    calepinageApi.calepinages.get.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_detail', 'exemple_vide') })
    const { pretAEnvoyer, apercuDevis } = calepinageApi.calepinages
    pretAEnvoyer.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_pret_a_envoyer') })
    apercuDevis.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_apercu_devis') })
    onTestFinished(() => [pretAEnvoyer, apercuDevis].forEach((f) => f.mockResolvedValue({ data: {} })))
    rendreCoque({ onglet: 'documents', atelier: true })
    const zone = (await screen.findByText('Le devis portera :', {}, { timeout: 15_000 })).closest('[data-zone="apercu-materiel-devis"]')
    const carte = screen.getByTestId('cal-pret-a-envoyer')
    await waitFor(() => expect(zone.closest('.cdoc-apercu-devis')?.parentElement).toBe(carte))
    expect(zone.closest('.cdoc-pied')).toBeNull()
    expect(within(carte.querySelector(':scope > .cdoc-pied')).getByTestId('cal-generer-devis')).toBeTruthy()
  }, 30_000)

  // Lot 64 point 3 — après « Créer le toit », le bandeau « Aucune géométrie de toiture connue… » (servi au chargement)
  // restait : l'étape Toit DIT si un toit existe dans l'outil (l'état qu'elle lit déjà), le bandeau retire alors la phrase
  // que le serveur désigne (`avertissement_sans_geometrie`) — sans second calcul ni lecture de texte.
  // Rejeu b — en Expert (`?mode=expert`), aucune étape Toit n'est montée : le signal vient de la coque, et « Créer le toit »
  // (l'outil active alors « + Ajouter une zone », l'état que lit `lireOutils`) le fait passer à vrai sans enregistrer.
  it.each([[true, false], [false, false], [false, true]])('Lot 64 — toit dans l’outil : %s, expert : %s ; le bandeau « Aucune géométrie… » ne reste pas quand un toit existe', async (toitFerme, expert) => {
    const signal = vi.fn()
    rendreCoque({ toitFerme, expert, ecranProps: { onToitDansOutil: signal } })
    await waitFor(() => expect(signal).toHaveBeenLastCalledWith(toitFerme), { timeout: 15_000 })
    if (expert) {
      document.getElementById('rp9-add-area').disabled = false // ce que fait l'outil à « Créer le toit » (10 × 6)
      await waitFor(() => expect(signal).toHaveBeenLastCalledWith(true), { timeout: 15_000 })
      return
    }
    const [geometrie, cible] = CTX_VIDE.avertissements
    expect(CTX_VIDE.avertissement_sans_geometrie).toBe(geometrie)
    expect(avertissementsDuContexte(CTX_VIDE, { toitDansOutil: signal.mock.lastCall[0] })).toEqual(toitFerme ? [cible] : [geometrie, cible])
    expect(avertissementsDuContexte(CTX, { toitDansOutil: false })).toEqual(CTX.avertissements)
  }, 30_000)
})

/* ACAL1807 — au téléphone, le tiroir s'ouvre RÉDUIT et montre la poignée, « Étape n sur 5 · titre » et le bouton or : la
   règle de la feuille 56 qui masque corps et contrôle du tiroir réduit ne désigne AUCUN de ces éléments rendus. */
describe('ACAL1807 — le tiroir réduit du téléphone garde la poignée, la position, le titre et le bouton or', () => {
  let style
  let avant
  beforeEach(() => {
    avant = window.matchMedia
    window.matchMedia = (q) => ({ matches: q === '(max-width: 639px)', media: q, addEventListener() {}, removeEventListener() {} })
    style = document.createElement('style')
    style.textContent = readFileSync(resolve(process.cwd(), 'src/styles/calepinage/56-coque-responsive.css'), 'utf8')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove(); window.matchMedia = avant; cleanup(); window.localStorage.clear() })

  it('ACAL1807 — data-deplie=0 : poignée, « Étape 2 sur 5 », titre, bouton de pied présents, hors de la règle qui masque', async () => {
    render(coqueSurRoute(CoqueAtelier, 'fiches'))
    const panneau = await screen.findByTestId('cal-panneau-etape', {}, { timeout: 15_000 })
    expect(panneau).toHaveAttribute('data-deplie', '0')
    const poignee = within(panneau).getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' })
    const rang = within(panneau).getByText('Étape 2 sur 5')
    const titre = within(panneau).getByTestId('cal-panneau-etape-titre')
    const bouton = await within(panneau).findByTestId('cal-action-etape-suivante', {}, { timeout: 15_000 })
    expect(titre).toHaveTextContent('Les panneaux')
    expect(bouton).toHaveTextContent('Raccorder les panneaux')
    expect(bouton.closest('.cal-panneau-etape-pied')).not.toBeNull()
    const mq = [...style.sheet.cssRules].find((r) => r.type === 4 && r.conditionText === '(max-width: 639px)')
    const cache = [...mq.cssRules].find((r) => r.selectorText?.includes("[data-deplie='0'] :is(") && r.selectorText.includes('cal-panneau-etape-corps'))
    expect(cache.style.display).toBe('none')
    // Le même sélecteur, posé sur le DOM rendu : il attrape le corps, jamais la poignée, la position, le titre ni le bouton
    // (ni aucun de leurs ancêtres).
    expect(panneau.querySelector('.cal-panneau-etape-corps').matches(cache.selectorText)).toBe(true)
    for (const el of [poignee, rang, titre, bouton]) expect(el.closest(cache.selectorText), el.outerHTML.slice(0, 60)).toBeNull()
  }, 60_000)
})

/* R42-10 / R42-13 (rejeu 6) — « Générer le devis » refusé par le serveur (500) : jamais le HTML ni le corps brut, jamais
   « non enregistrée » quand l'enregistrement a RÉUSSI ; une phrase et « Réessayer » (la même demande). Le 409 et la coupure
   réseau gardent leur phrase. (Hébergé ici : BoutonDevis.test.jsx est au plafond de 2 000 lignes.) */
describe('R42-10 / R42-13 — erreur serveur à la génération du devis', () => {
  const DETAIL_VIDE = DETAIL_AVEC_UN_PAN
  const generer = async (refus) => {
    calepinageApi.calepinages.genererDevis.mockRejectedValue(refus)
    const enregistrerAvant = vi.fn(async () => true)
    render(<MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={DETAIL_VIDE} enregistrerAvant={enregistrerAvant} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(enregistrerAvant).toHaveBeenCalled())
    return screen.findByTestId('cal-devis-refus', {}, { timeout: 5000 })
  }
  beforeEach(() => { oublierIssuesDevis(); mocks.hasPermission.mockReturnValue(true) })

  it.each([
    ['page HTML', '<!doctype html><html><body><h1>Server Error (500)</h1></body></html>'],
    ['corps JSON', { detail: 'Internal Server Error', trace: 'KeyError' }],
  ])('500 (%s) : la phrase du devis, « Réessayer » renvoie la même demande', async (_cas, data) => {
    const boite = await generer({ response: { status: 500, data } })
    expect(within(boite).getByRole('alert')).toHaveTextContent(MESSAGE_DEVIS_ERREUR_SERVEUR)
    expect(boite.textContent).not.toMatch(/<|Server Error|Internal|KeyError/)
    expect(screen.queryByText(MESSAGE_ENREGISTREMENT_ECHOUE)).toBeNull()
    fireEvent.click(within(boite).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(2))
    const [premier, second] = calepinageApi.calepinages.genererDevis.mock.calls
    expect(second[1]).toEqual(premier[1])
  })

  it('coupure réseau : la phrase « non confirmée » reste, sans la phrase d’erreur serveur', async () => {
    const boite = await generer({ message: 'Network Error' })
    expect(within(boite).getByRole('alert')).toHaveTextContent(MESSAGE_GENERATION_NON_CONFIRMEE)
    expect(boite.textContent).not.toContain(MESSAGE_DEVIS_ERREUR_SERVEUR)
    expect(within(boite).queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('409 : la phrase du serveur, inchangée', async () => {
    const PHRASE = 'Ce devis est envoyé : il ne change plus.'
    calepinageApi.calepinages.genererDevis.mockRejectedValue({ response: { status: 409, data: { detail: PHRASE } } })
    render(<MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={DETAIL_VIDE} enregistrerAvant={async () => true} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    expect(await screen.findByText(PHRASE, {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText(MESSAGE_DEVIS_ERREUR_SERVEUR)).toBeNull()
  })
})

/* Lot 69 — « Générer le devis » sur une scène identique à l'enregistrée : ni POST /layout/ ni DELETE /brouillon/
   (l'`enregistrerAvant` de l'atelier) avant generer-devis ; retouchée, elle est enregistrée puis le devis part.
   (Hébergé ici : BoutonDevis.test.jsx est au plafond de 2 000 lignes.) */
describe('Lot 69 — enregistrer avant le devis seulement si la scène est modifiée', () => {
  const DETAIL_VIDE = DETAIL_AVEC_UN_PAN
  const generer = async (modifiee) => {
    const ordre = []
    const enregistrerAvant = vi.fn(async () => { ordre.push('enregistrer'); return true })
    calepinageApi.calepinages.genererDevis.mockImplementation(async () => {
      ordre.push('generer-devis')
      return { data: { devis: 42, reference: 'DEV-2609-0042', deduplique: false } }
    })
    render(<MemoryRouter><BoutonDevis calepinageId={DETAIL_VIDE.id} detail={DETAIL_VIDE}
      enregistrerAvant={enregistrerAvant} aDesRetouches={() => modifiee} /></MemoryRouter>)
    fireEvent.click(await screen.findByTestId('cal-generer-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(1))
    return ordre
  }
  beforeEach(() => { oublierIssuesDevis(); mocks.hasPermission.mockReturnValue(true) })

  it('scène non modifiée : generer-devis part sans enregistrer d’abord', async () => {
    expect(await generer(false)).toEqual(['generer-devis'])
  })

  it('scène modifiée : enregistrée d’abord, puis generer-devis', async () => {
    expect(await generer(true)).toEqual(['enregistrer', 'generer-devis'])
  })
})

/* Lot 50 (rejeu 18) — « Resynchroniser le devis » sur un devis à jour : rien ne s'ouvrait en 90 s (l'aperçu du serveur rejoue
   toute la resynchronisation). La liste lue ne demande aucune resynchronisation : « Rien à changer » TOUT DE SUITE, sans
   requête ; elle la demande (ACAL1709) : l'aperçu du serveur, comme avant. (Hébergé ici : BoutonDevis.test.jsx au plafond.) */
describe('Lot 50 — « Resynchroniser le devis » sur un devis à jour', () => {
  it('liste lue sans point de resynchronisation : la réponse tout de suite ; « Un seul chiffre » à régler : l’aperçu', async () => {
    mocks.hasPermission.mockReturnValue(true)
    oublierIssuesDevis()
    const brouillon = { ...DETAIL, id: 5050, devis: { ...DETAIL.devis, statut: 'brouillon', signe: false } }
    render(<MemoryRouter><BoutonDevis calepinageId={brouillon.id} detail={brouillon} devisAJourId={brouillon.devis.id} /></MemoryRouter>)
    act(() => { publierLecturePret(brouillon.id, null, [{ code: 'un_seul_chiffre', etat: 'ok', valeur_texte: 'À jour' }]) })
    fireEvent.click(within(screen.getByTestId('cal-devis-a-jour')).getByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByText(MESSAGE_RIEN_A_CHANGER)).toBeInTheDocument()
    expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled()

    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({
      data: exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_inchange') })
    act(() => { publierLecturePret(brouillon.id, null, [{ code: 'un_seul_chiffre', etat: 'a_regler', valeur_texte: '' }]) })
    fireEvent.click(within(screen.getByTestId('cal-devis-a-jour')).getByTestId('cal-resynchroniser-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1))
  })
})

/* L93J-3 — le verdict lu à l'ouverture (`a_jour: false`) restait au bouton quand la liste, relue après le calcul, ne demandait plus
   rien : le grand bouton invitait à resynchroniser et répondait « Rien à changer ». */
describe('L93J-3 — rien à resynchroniser : le bouton n’y invite plus', () => {
  it('la liste relue suffit, devis envoyé compris (L93F-13) ; un point à régler ou une liste périmée gardent le bouton', () => {
    mocks.hasPermission.mockReturnValue(true)
    oublierIssuesDevis()
    const lie = (statut) => ({ ...DETAIL, id: 1256, devis: { ...DETAIL.devis, statut, signe: false } })
    const lire = (etat) => act(() => { publierLecturePret(1256, null, [{ code: 'conception_perimee', etat, valeur_texte: '' }]) })
    const ecran = (statut) => <MemoryRouter><BoutonDevis calepinageId={1256} detail={lie(statut)} devisAJourId={null} /></MemoryRouter>
    const { rerender } = render(ecran('brouillon'))
    const invite = () => screen.queryByTestId('cal-devis-a-jour') === null && screen.queryByTestId('cal-resynchroniser-devis') !== null
    expect(invite()).toBe(true) // liste jamais lue
    lire('a_regler')
    expect(invite()).toBe(true)
    lire('ok')
    expect(screen.getByTestId('cal-devis-a-jour')).toHaveTextContent('Devis à jour')
    rerender(ecran('envoye'))
    expect(screen.getByTestId('cal-devis-a-jour')).toHaveTextContent('Devis à jour')
    // L93K-3 — le numéro est dit une fois, sans la ligne « Devis lié » en double.
    expect(screen.getByTestId('cal-bouton-devis').textContent.split(DETAIL.devis.reference)).toHaveLength(2)
    lire('a_regler')
    expect(invite()).toBe(true)
    expect(screen.getByTestId('cal-devis-lie-lien')).toHaveTextContent(DETAIL.devis.reference)
    lire('ok')
    act(() => { perimerLecturePret(1256, rangDeLecture()) })
    expect(invite()).toBe(true)
  })

  it('L93K-2 — « Rien à changer » s’efface dès que la pose change : retouchée à l’écran, ou enregistrée étape Documents démontée', async () => {
    mocks.hasPermission.mockReturnValue(true)
    oublierIssuesDevis()
    const inchange = { data: exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_inchange') }
    const ecran = (scene) => (
      <MemoryRouter><BoutonDevis calepinageId={1355} detail={{ ...DETAIL, id: 1355, layout_hash: scene,
        devis: { ...DETAIL.devis, statut: 'envoye', signe: false } }} /></MemoryRouter>)
    const demander = async () => {
      calepinageApi.calepinages.apercuResync.mockResolvedValueOnce(inchange)
      fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
      expect(await screen.findByText(MESSAGE_RIEN_A_CHANGER)).toBeInTheDocument()
    }
    const premier = render(ecran('scene-1'))
    await demander()
    act(() => { publierPoseModifiee(1355, true) })
    expect(screen.queryByText(MESSAGE_RIEN_A_CHANGER)).toBeNull()
    // Le geste enregistre la retouche : le verdict porte sur la scène que la fiche servira ensuite.
    await demander()
    act(() => { publierPoseModifiee(1355, false) })
    premier.rerender(ecran('scene-2'))
    expect(screen.getByText(MESSAGE_RIEN_A_CHANGER)).toBeInTheDocument()
    premier.unmount() // l'étape Panneaux : 8 → 5 panneaux, enregistré
    render(ecran('scene-3'))
    await waitFor(() => expect(screen.queryByText(MESSAGE_RIEN_A_CHANGER)).toBeNull())
  })
})

/* L93K (ACAL1834) — Documents en Expert. (Hébergé ici : PanneauDocuments.test.jsx au plafond.) */
describe('L93K — étape Documents en Expert : une phrase CO₂, un rendu 3D téléchargeable, l’aperçu dans la vue', () => {
  it('la phrase CO₂ n’est que sur la carte du rapport ; « Rendu 3D » appelle la route de l’image', async () => {
    const motif = 'CO₂ évité non écrit : facteur d’émission sans source.'
    const { documents, sorties, telechargerSortie } = calepinageApi.calepinages
    documents.mockResolvedValue({ data: { ...exempleContrat('calepinage', 'calepinage_documents'), co2_omis: { motif } } })
    sorties.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_sorties') })
    telechargerSortie.mockResolvedValue({ data: new Blob(['x']), headers: {} })
    render(<MemoryRouter><DocumentsExpert calepinageId={1} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-docs-avis-rapport_etude')).toHaveTextContent(motif)
    expect(screen.queryByTestId('cal-doc-co2-omis')).toBeNull()
    fireEvent.click(await screen.findByTestId('cal-doc-bouton-image_3d'))
    await waitFor(() => expect(telechargerSortie.mock.calls.map(([url]) => url))
      .toContain('/api/django/calepinage/calepinages/41/roof-image/fichier/'))
    // L'aperçu, empilé au-dessus des cartes, vient dans la vue avec la carte choisie.
    const amenes = []
    const avant = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function amener() { amenes.push(this.dataset.document) }
    onTestFinished(() => { Element.prototype.scrollIntoView = avant })
    fireEvent.click(within(screen.getByTestId('cal-docs-liste')).getByRole('button', { name: 'Rapport d’étude' }))
    await waitFor(() => expect(amenes).toContain('rapport_etude'))
  })
})

/* ACAL2146 — « Resynchroniser le devis » : l'aperçu revient en 200, la carte « Créer la version 2 » ne s'ouvrait pas.
   L'enregistrement préalable relit le contexte et le portail de l'étape Documents se remonte pendant la requête : la
   réponse tombait sur l'écran démonté et l'écran remonté restait au repos. Même entrelacement que ACAL1946.
   (Hébergé ici : BoutonDevis.test.jsx au plafond.) */
describe('ACAL2146 — l’aperçu de resynchronisation survit au remontage de l’écran', () => {
  it('écran remonté pendant la requête : la carte de l’aperçu s’ouvre à la réponse', async () => {
    mocks.hasPermission.mockReturnValue(true)
    oublierIssuesDevis()
    const envoye = { ...DETAIL, id: 2146, devis: { ...DETAIL.devis, statut: 'envoye', signe: false } }
    const attente = {}
    calepinageApi.calepinages.apercuResync.mockImplementationOnce(() => new Promise((ok) => { attente.ok = ok }))
    const ecran = <MemoryRouter><BoutonDevis calepinageId={envoye.id} detail={envoye} /></MemoryRouter>
    const premier = render(ecran)
    fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    await waitFor(() => expect(calepinageApi.calepinages.apercuResync).toHaveBeenCalledTimes(1))
    premier.unmount() // le portail de l'étape Documents se remonte pendant la requête
    render(ecran)
    await act(async () => { attente.ok({ data: exempleContrat('calepinage', 'calepinage_apercu_resync') }) })
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
  })

  it('scène ENREGISTRÉE autrement pendant que l’écran était démonté : la carte retenue ne se réaffiche pas périmée', async () => {
    mocks.hasPermission.mockReturnValue(true)
    oublierIssuesDevis()
    const envoye = { ...DETAIL, id: 2147, layout_hash: 'scene-1', devis: { ...DETAIL.devis, statut: 'envoye', signe: false } }
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_apercu_resync') })
    const premier = render(<MemoryRouter><BoutonDevis calepinageId={envoye.id} detail={envoye} /></MemoryRouter>)
    fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
    premier.unmount() // on quitte l'étape Documents ; la scène est retouchée puis enregistrée ailleurs
    const retouche = { ...envoye, layout_hash: 'scene-2' }
    render(<MemoryRouter><BoutonDevis calepinageId={retouche.id} detail={retouche} /></MemoryRouter>)
    expect(await screen.findByTestId('cal-devis-resync-ferme')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-devis-resync-apercu')).not.toBeInTheDocument()
  })

  it('atelier quitté pendant la relecture d’une création sans réponse : le serveur n’est plus relu ; portail remonté : si', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    onTestFinished(() => vi.useRealTimers())
    mocks.hasPermission.mockReturnValue(true)
    oublierIssuesDevis()
    const envoye = { ...DETAIL, id: 2148, devis: { ...DETAIL.devis, statut: 'envoye', signe: false } }
    const { apercuResync, syncDevis } = calepinageApi.calepinages
    const apercu = { data: exempleContrat('calepinage', 'calepinage_apercu_resync') }
    apercuResync.mockResolvedValueOnce(apercu).mockResolvedValueOnce(apercu).mockResolvedValueOnce(apercu)
    syncDevis.mockRejectedValueOnce(Object.assign(new Error('timeout of 120000ms exceeded'), { code: 'ECONNABORTED' }))
    const ecran = <MemoryRouter><BoutonDevis calepinageId={envoye.id} detail={envoye} /></MemoryRouter>
    const premier = render(ecran)
    fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    fireEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(apercuResync).toHaveBeenCalledTimes(2)) // l'aperçu, puis la relecture immédiate
    // Le portail de Documents se remonte : l'atelier est toujours ouvert, la création est encore suivie.
    premier.unmount()
    render(ecran)
    await vi.advanceTimersByTimeAsync(INTERVALLE_RELECTURE_VERSION_MS)
    expect(apercuResync).toHaveBeenCalledTimes(3)
    // L'atelier se ferme (`useAtelierBoot` oublie les issues du calepinage) : plus aucun appel.
    cleanup()
    oublierIssuesDevis(envoye.id)
    await vi.advanceTimersByTimeAsync(3 * INTERVALLE_RELECTURE_VERSION_MS)
    expect(apercuResync).toHaveBeenCalledTimes(3)
  })
})

/* ACAL2178 (D-ACAL-321) — un devis en brouillon qui ne porte pas les éléments du calepinage : les deux côtés sont montrés,
   le vendeur choisit ; ni l'un ni l'autre ne gagne en silence. */
describe('ACAL2178 — écarts entre le devis en brouillon et le calepinage', () => {
  const ECARTS = exempleContrat('calepinage', 'calepinage_ecarts_devis')
  const SANS_ECART = exempleContrat('calepinage', 'calepinage_ecarts_devis', 'exemple_sans_ecart')
  const brouillon = (id) => ({ ...DETAIL, id, devis: { ...DETAIL.devis, statut: 'brouillon', signe: false } })
  const monter = (detail, props = {}) => render(<MemoryRouter><BoutonDevis calepinageId={detail.id} detail={detail} {...props} /></MemoryRouter>)
  beforeEach(() => { oublierIssuesDevis(); mocks.hasPermission.mockReturnValue(true) })

  const BOUTON = 'Garder ce choix et mettre à jour'
  const APERCU_2178 = exempleContrat('calepinage', 'calepinage_apercu_resync')
  const REFUS = exempleContrat('calepinage', 'calepinage_apercu_resync', 'reponse_409_choix_article')
  // La lecture des écarts, avec les articles du refus servi (mêmes produits : la puissance du 409 s’y rattache).
  const ECARTS_REFUS = { ...ECARTS, ecarts: [{ ...ECARTS.ecarts[0], ...REFUS.ecarts[0] }] }
  // 0 : devis (le calepinage quand le devis ne peut pas être repris), 1 : calepinage
  const cocher = (carte, rang) => within(carte).getAllByRole('group').forEach((g) => {
    const cotes = within(g).getAllByRole('radio')
    fireEvent.click(cotes[rang].disabled ? cotes[1] : cotes[rang])
  })

  // L96F-6 — un seul état : pendant que Documents demande quel matériel garder, le haut de l'atelier ne dit pas « Devis à jour ».
  it('L96F-6 — la carte lue fait connaître au haut de l’atelier le devis en attente d’un choix : plus de « Devis à jour », puis de nouveau une fois le choix fait', async () => {
    const { devisAJourDuContexte } = await import('./atelier/coque/projet')
    const { useDevisEnEcart } = await import('./commun/ecartsDevis')
    const lus = []
    const Haut = () => { lus.push(useDevisEnEcart(2178)); return null }
    const servi = { calepinage: { devis_lie: { id: ECARTS.devis.id, reference: 'DEV-1', statut: 'brouillon', a_jour: true } } }
    expect(devisAJourDuContexte(servi, false, null)).toEqual({ id: ECARTS.devis.id, reference: 'DEV-1' })
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS })
    render(<Haut />)
    monter(brouillon(2178))
    await screen.findByTestId('cal-ecarts-devis')
    await waitFor(() => expect(lus.at(-1)).toBe(ECARTS.devis.id))
    expect(devisAJourDuContexte(servi, false, lus.at(-1))).toBeNull()
    expect(devisAJourDuContexte(servi, true, lus.at(-1))).toBeNull() // même quand la liste ne demande rien
    expect(devisAJourDuContexte(servi, false, ECARTS.devis.id + 1)).not.toBeNull() // l'écart d'un AUTRE devis ne compte pas
    // Le choix fait, la relecture ne rend plus d'écart : l'état « à jour » peut revenir.
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: SANS_ECART })
    act(() => { publierMateriel(2178) })
    await waitFor(() => expect(lus.at(-1)).toBeNull())
  })

  it('un choix par article : bouton inactif tant qu’un article n’a pas son côté ; les côtés mêlés partent avec le jeton lu', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS })
    calepinageApi.calepinages.arbitrerDevis.mockResolvedValue({ data: SANS_ECART })
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: APERCU_2178 })
    const onRelire = vi.fn()
    const onRecharger = vi.fn()
    const onRafraichir = vi.fn(() => Promise.resolve())
    monter(brouillon(2178), { onRelire, onRecharger, onRafraichir })
    const carte = await screen.findByTestId('cal-ecarts-devis')
    expect(carte).toHaveTextContent(ECARTS.phrase)
    const onduleur = within(carte).getByTestId('cal-ecart-onduleur')
    expect(onduleur).toHaveTextContent('1 × Onduleur réseau 8 kW')
    expect(onduleur).toHaveTextContent('1 × Onduleur réseau 5 kW')
    expect(within(carte).getByTestId('cal-ecart-batterie')).toHaveTextContent('Aucun')
    expect(within(within(carte).getByTestId('cal-ecart-panneau')).getAllByRole('radio')[0]).toBeDisabled() // le dessin fait foi
    const bouton = within(carte).getByRole('button', { name: BOUTON })
    expect(bouton).toBeDisabled()
    const [nomOnduleur, ...autres] = ECARTS.ecarts.map((e) => e.libelle)
    expect(bouton).toHaveAccessibleDescription(new RegExp(`: ${[nomOnduleur, ...autres].join(', ')}\\.$`)) // B45
    fireEvent.click(within(onduleur).getAllByRole('radio')[0])
    expect(bouton).toBeDisabled()
    expect(bouton).toHaveAccessibleDescription(new RegExp(`: ${autres.join(', ')}\\.$`))
    cocher(carte, 1)
    expect(bouton).not.toHaveAccessibleDescription()
    fireEvent.click(within(onduleur).getAllByRole('radio')[0]) // l’onduleur du devis, le reste du calepinage
    fireEvent.click(bouton)
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument() // la mise à jour est relancée
    expect(calepinageApi.calepinages.arbitrerDevis.mock.calls[0].slice(0, 2)).toEqual([2178,
      { garde: { onduleur: 'devis', panneau: 'calepinage', batterie: 'calepinage' }, jeton: ECARTS.jeton }])
    expect(onRelire).toHaveBeenCalled()
    expect(onRafraichir).toHaveBeenCalledTimes(1) // le dossier de l'atelier est relu, avant la mise à jour relancée
    expect(onRafraichir.mock.invocationCallOrder[0]).toBeLessThan(calepinageApi.calepinages.apercuResync.mock.invocationCallOrder.at(-1))
    expect(onRecharger).not.toHaveBeenCalled() // la page rechargée perdrait la mise à jour relancée
    expect(calepinageApi.calepinages.syncDevis).not.toHaveBeenCalled()
  })

  it('chaque côté dit la marque, la puissance ou la capacité nominale servies ; une valeur absente n’est pas dite', async () => {
    const [onduleur, panneau, batterie] = ECARTS.ecarts
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: { ...ECARTS, ecarts: [onduleur, panneau,
      { ...batterie, calepinage: { ...batterie.calepinage, marque: 'Marque B', capacite_kwh: 5.12, quantite: 2 } }] } })
    monter(brouillon(2184))
    const carte = await screen.findByTestId('cal-ecarts-devis')
    const [duDevis, duCalepinage] = within(within(carte).getByTestId('cal-ecart-onduleur')).getAllByRole('radio').map((r) => r.closest('label'))
    expect(duDevis).toHaveTextContent('Marque : Marque A')
    expect(duDevis).toHaveTextContent('Puissance : 8 kW')
    expect(duCalepinage).toHaveTextContent('Puissance : 5 kW')
    expect(duCalepinage).not.toHaveTextContent('Marque') // la fiche n’en porte pas
    expect(within(carte).getByTestId('cal-ecart-panneau')).toHaveTextContent('Puissance : 710 Wc par unité')
    expect(within(carte).getByTestId('cal-ecart-batterie')).toHaveTextContent('Capacité nominale : 5,12 kWh par unité')
  })

  it('409 `choix_article` de la mise à jour : jamais une erreur, « Quel matériel garder ? » avec la puissance servie', async () => {
    // À l'ouverture tout concorde ; l'écart naît entre l'aperçu et la confirmation (le serveur le refuse).
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS_REFUS }).mockResolvedValueOnce({ data: SANS_ECART })
    calepinageApi.calepinages.arbitrerDevis.mockResolvedValue({ data: ECARTS_REFUS })
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU_2178 })
    calepinageApi.calepinages.syncDevis.mockRejectedValueOnce({ response: { status: 409, data: REFUS }, config: {} })
    monter(brouillon(2182))
    await waitFor(() => expect(calepinageApi.calepinages.ecartsDevis).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    fireEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(calepinageApi.calepinages.ecartsDevis.mock.calls.length).toBeGreaterThan(1))
    const carte = await screen.findByTestId('cal-ecarts-devis')
    await waitFor(() => expect(carte).toHaveTextContent('Puissance : 5 kW'))
    expect(carte).toHaveTextContent('Puissance : 8 kW')
    expect(screen.queryByRole('alert')).toBeNull()
    cocher(carte, 1)
    fireEvent.click(within(carte).getByRole('button', { name: BOUTON }))
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
    expect(calepinageApi.calepinages.arbitrerDevis.mock.calls[0][1].garde).toEqual({ onduleur: 'calepinage' })
    expect(calepinageApi.calepinages.syncDevis).toHaveBeenCalledTimes(1)
  })

  it('aperçu qui annonce `choix_article` : le choix s’ouvre à la place de la carte d’aperçu', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS_REFUS }).mockResolvedValueOnce({ data: SANS_ECART })
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({
      data: exempleContrat('calepinage', 'calepinage_apercu_resync', 'exemple_choix_article') })
    monter(brouillon(2183))
    await waitFor(() => expect(calepinageApi.calepinages.ecartsDevis).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    await waitFor(() => expect(screen.getByTestId('cal-ecarts-devis')).toHaveTextContent('Puissance : 5 kW'))
    expect(screen.queryByTestId('cal-devis-resync-apercu')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('un onduleur ou une batterie enregistrés font relire la carte, sans que le dessin change', async () => {
    const [, , batterie] = ECARTS.ecarts
    const vendueSeule = { ...ECARTS, ecarts: [{ ...batterie, devis: batterie.calepinage, calepinage: null }] }
    calepinageApi.calepinages.ecartsDevis.mockReset()
    calepinageApi.calepinages.ecartsDevis.mockResolvedValueOnce({ data: SANS_ECART }).mockResolvedValue({ data: vendueSeule })
    monter(brouillon(2181))
    await waitFor(() => expect(calepinageApi.calepinages.ecartsDevis).toHaveBeenCalledTimes(1))
    act(() => publierMateriel(9999)) // un autre calepinage : rien
    expect(calepinageApi.calepinages.ecartsDevis).toHaveBeenCalledTimes(1)
    act(() => publierMateriel(2181))
    expect(await screen.findByTestId('cal-ecart-batterie')).toHaveTextContent(/Calepinage — mettre à jour le devis ?Aucune/)
  })

  it('lot 90 (B61) — « Aucune » que le serveur refuserait (hybride désigné) est grisée, avec la raison servie', async () => {
    const [, , batterie] = ECARTS.ecarts
    const geste = 'L’onduleur désigné au calepinage (« Onduleur hybride 8 kW ») est hybride : le devis le vend avec une batterie.'
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: { ...ECARTS, ecarts: [{
      ...batterie, devis: batterie.calepinage, calepinage: null, reprise_possible: true, geste, calepinage_refuse: geste }] } })
    monter(brouillon(2186))
    const [duDevis, aucune] = within(await screen.findByTestId('cal-ecart-batterie')).getAllByRole('radio')
    expect(duDevis).toBeEnabled()
    expect(aucune).toBeDisabled()
    expect(aucune).toHaveAccessibleDescription(geste)
  })

  it('lot 90 (B61) — devis écrit, réponse en attente : le bouton dit « Devis mis à jour », plus « Resynchronisation »', async () => {
    const contexte = (aJour) => ({ data: { calepinage: { id: 2187, devis_lie: { id: DETAIL.devis.id, statut: 'brouillon', a_jour: aJour } } } })
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: SANS_ECART })
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: { ...APERCU_2178, statut: 'brouillon', version_creee: null } })
    calepinageApi.calepinages.designContext.mockResolvedValueOnce(contexte(false)).mockResolvedValue(contexte(true))
    let repondre
    calepinageApi.calepinages.syncDevis.mockImplementationOnce(() => new Promise((ok) => { repondre = ok }))
    monter(brouillon(2187))
    fireEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    const confirmer = await screen.findByTestId('cal-devis-resync-confirmer')
    vi.useFakeTimers()
    try {
      await act(async () => { fireEvent.click(confirmer) })
      const bouton = () => screen.getByTestId('cal-resynchroniser-devis')
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000) }) // pas encore écrit
      expect(bouton()).toHaveTextContent('Resynchronisation du devis…')
      await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
      expect(bouton()).toHaveTextContent('Devis mis à jour, études en cours…')
      expect(bouton()).toBeDisabled()
      await act(async () => { repondre({ data: { inchange: false, avertissements: [], lignes_ajoutees: [] } }) })
      expect(screen.queryByText('Devis mis à jour, études en cours…')).toBeNull()
    } finally { vi.useRealTimers() }
  })

  it('mise à jour réussie, plus aucun écart au serveur : la question part sans attendre « J’ai lu »', async () => {
    let ecrit = false // la carte se remonte et se relit PENDANT l'écriture : elle lit alors l'état d'avant
    calepinageApi.calepinages.ecartsDevis.mockReset()
    calepinageApi.calepinages.ecartsDevis.mockImplementation(() => Promise.resolve({ data: ecrit ? SANS_ECART : ECARTS }))
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU_2178 })
    let repondre
    calepinageApi.calepinages.syncDevis.mockImplementationOnce(() => new Promise((ok) => { repondre = ok }))
    calepinageApi.calepinages.arbitrerDevis.mockResolvedValue({ data: ECARTS })
    monter(brouillon(2185))
    const carte = await screen.findByTestId('cal-ecarts-devis')
    cocher(carte, 1)
    fireEvent.click(within(carte).getByRole('button', { name: BOUTON }))
    fireEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(repondre).toBeTypeOf('function'))
    expect(await screen.findByTestId('cal-ecarts-devis')).toBeInTheDocument()
    await act(async () => {
      ecrit = true
      repondre({ data: { detail: 'Devis mis à jour.', avertissements: ['Un point à lire.'] } })
    })
    expect(await screen.findByRole('button', { name: /J.ai lu/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('cal-ecarts-devis')).toBeNull())
  })

  it('lot 90 — « Resynchroniser » avant le choix : la question reste et le dit, aucun aperçu demandé', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS_REFUS })
    calepinageApi.calepinages.apercuResync.mockClear()
    // Le clic part à l'instant où la carte apparaît : le bouton doit déjà savoir qu'un choix est attendu (rouge de CI, lot 90).
    const observateur = new MutationObserver(() => {
      if (!screen.queryByTestId('cal-ecart-onduleur')) return
      observateur.disconnect()
      fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    })
    observateur.observe(document.body, { childList: true, subtree: true })
    monter(brouillon(2186))
    await screen.findByTestId('cal-ecart-onduleur')
    expect(await screen.findByText(/Choisissez d’abord quel matériel garder/)).toBeInTheDocument()
    expect(screen.getByTestId('cal-ecart-onduleur')).toBeInTheDocument()
    expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled()
  })

  it('lot 90 (B72) — la question est annoncée près du bouton et amenée à l’écran ; étape remontée pendant l’écriture : tout reste fermé', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS })
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU_2178 })
    calepinageApi.calepinages.arbitrerDevis.mockResolvedValue({ data: ECARTS })
    let repondre
    calepinageApi.calepinages.syncDevis.mockImplementationOnce(() => new Promise((ok) => { repondre = ok }))
    const { unmount } = monter(brouillon(2191), { compact: true })
    const carte = await screen.findByTestId('cal-ecarts-devis')
    carte.scrollIntoView = vi.fn()
    fireEvent.click(await screen.findByTestId('cal-devis-question-attend'))
    expect(carte.scrollIntoView).toHaveBeenCalled()
    cocher(carte, 1)
    fireEvent.click(within(carte).getByRole('button', { name: BOUTON }))
    fireEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))
    await waitFor(() => expect(repondre).toBeTypeOf('function'))
    unmount()
    monter(brouillon(2191), { compact: true })
    const reste = await screen.findByTestId('cal-ecarts-devis')
    cocher(reste, 1)
    expect(within(reste).getByRole('button', { name: BOUTON })).toBeDisabled()
    expect(screen.getByTestId('cal-resynchroniser-devis')).toBeDisabled()
    expect(screen.queryByTestId('cal-devis-question-attend')).toBeNull()
    await act(async () => { repondre({ data: { inchange: true, avertissements: [] } }) })
    await waitFor(() => expect(screen.getByTestId('cal-resynchroniser-devis')).toBeEnabled())
  })

  it('lot 90 — les seuls panneaux du dessin diffèrent : la mise à jour du devis reste à un clic', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: { ...ECARTS, ecarts: [ECARTS.ecarts[1]] } })
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: APERCU_2178 })
    monter(brouillon(2187))
    await screen.findByTestId('cal-ecart-panneau')
    fireEvent.click(screen.getByTestId('cal-resynchroniser-devis'))
    expect(await screen.findByTestId('cal-devis-resync-apercu')).toBeInTheDocument()
  })

  it('lot 90 (D-ACAL-322) — pompage : la pompe et le variateur se choisissent, jamais un onduleur ; choix noté', async () => {
    const POMPAGE = exempleContrat('calepinage', 'calepinage_ecarts_devis', 'exemple_pompage')
    const choisis = { ...POMPAGE, jeton: 'apres', ecarts: POMPAGE.ecarts.map((e) => ({ ...e, choisi: 'devis' })) }
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: choisis }).mockResolvedValueOnce({ data: POMPAGE })
    calepinageApi.calepinages.arbitrerDevis.mockResolvedValue({ data: choisis })
    calepinageApi.calepinages.apercuResync.mockClear()
    const onRelire = vi.fn()
    monter(brouillon(2188), { onRelire })
    const carte = await screen.findByTestId('cal-ecarts-devis')
    expect(within(carte).getByTestId('cal-ecart-pompe')).toHaveTextContent('1 × Pompe immergée 5,5 kW')
    expect(within(carte).getByTestId('cal-ecart-pompe')).toHaveTextContent('Pompe immergée 7,5 kW')
    expect(within(carte).getByTestId('cal-ecart-variateur')).toHaveTextContent('Variateur 5,5 kW')
    expect(within(carte).queryByTestId('cal-ecart-onduleur')).toBeNull()
    expect(carte).not.toHaveTextContent('mettre à jour le devis')
    cocher(carte, 0)
    fireEvent.click(within(carte).getByRole('button', { name: 'Garder ce choix' }))
    await waitFor(() => expect(onRelire).toHaveBeenCalled()) // le calcul de pompage relit la pompe gardée
    expect(calepinageApi.calepinages.arbitrerDevis.mock.calls.at(-1)[1].garde).toEqual({ pompe: 'devis', variateur: 'devis' })
    await waitFor(() => expect(within(carte).queryByRole('button', { name: 'Garder ce choix' })).toBeNull())
    expect(within(carte).getAllByRole('radio', { checked: true })).toHaveLength(2) // le choix noté reste lisible
    expect(calepinageApi.calepinages.apercuResync).not.toHaveBeenCalled() // la mise à jour ne touche pas ces lignes
  })

  it('un refus du serveur est dit sur la carte, qui relit les différences', async () => {
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: ECARTS })
    calepinageApi.calepinages.arbitrerDevis.mockRejectedValue({ response: { status: 409, data: { jeton: 'Le devis a changé.' } } })
    monter(brouillon(2180))
    const carte = await screen.findByTestId('cal-ecarts-devis')
    cocher(carte, 0)
    fireEvent.click(within(carte).getByRole('button', { name: BOUTON }))
    expect(await screen.findByText('Le devis a changé.')).toBeInTheDocument()
    await waitFor(() => expect(calepinageApi.calepinages.ecartsDevis).toHaveBeenCalledTimes(2))
    expect(within(carte).getAllByRole('radio', { checked: true })).toHaveLength(ECARTS.ecarts.length) // le choix reste affiché
  })
})

/* Lot 64 point 1 — la liste #rp9-suggestions s'ouvre JUSTE sous « Adresse », par-dessus la suite. Le script (mapDraw.ts)
   ajoute au parent du champ, APRÈS la liste, la mention du pays, la source de l'image et les champs « Date de la photo » /
   « Source de cette date » : ancrée au bas de ce parent (`top-full`), la liste tombait sous ces champs. Ancrage lu dans la
   structure rendue : la liste suit le champ, aucun décalage vertical ne la rattache au bord du conteneur qui grandit. */
describe('Lot 64 — liste des suggestions d’adresse ancrée sous le champ « Adresse »', () => {
  it('la liste suit le champ et ne s’ancre pas au bas du conteneur agrandi par les champs de date', () => {
    render(<BuilderCarte basculerPleinEcran3d={() => {}} chipClass="rp9-chip" inputClass="" mapWrapRef={{ current: null }} pleinEcran3d={false} />)
    const champ = document.getElementById('rp9-address')
    const liste = document.getElementById('rp9-suggestions')
    // Ce que pose ensureImageCaptureFields (mapDraw.ts) dans le même parent.
    champ.parentElement.insertAdjacentHTML('beforeend', '<label class="rp9-image-capture">Date de la photo (AAAA-MM-JJ)'
      + '<input id="rp9-image-date"></label><label class="rp9-image-capture">Source de cette date<input id="rp9-image-date-source"></label>')
    expect(liste.previousElementSibling).toBe(champ)
    expect(liste.classList.contains('absolute')).toBe(true)
    expect([...liste.classList].filter((c) => /^-?(top|bottom|inset)(-|$)/.test(c))).toEqual([])
  })
})

/* P98-02 / P98-06 — l'attente qui continue sur un calepinage occupé, et le succès de la resynchronisation dit.
   (Hébergé ici : BoutonDevis.test.jsx est au plafond de 2 000 lignes.) */
describe('BoutonDevis — attente et succès', () => {
  const APERCU = exempleContrat('calepinage', 'calepinage_apercu_resync')
  const DETAIL_VIDE = DETAIL_AVEC_UN_PAN
  const monter = (props = {}) => render(<MemoryRouter><BoutonDevis calepinageId={DETAIL.id} detail={DETAIL} {...props} /></MemoryRouter>)
  beforeEach(() => {
    oublierIssuesDevis(); sessionStorage.clear(); mocks.hasPermission.mockReturnValue(true)
    calepinageApi.calepinages.ecartsDevis.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_ecarts_devis', 'exemple_sans_ecart') })
  })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it('P98-02 — calepinage encore occupé pendant l’attente de simulation : l’attente continue, aucun refus', async () => {
    const refus = (code) => ({ response: { status: 409, data: { detail: 'Simulation.', code } }, config: {} })
    calepinageApi.calepinages.genererDevis
      .mockRejectedValueOnce(refus('simulation_en_cours'))
      .mockRejectedValueOnce(refus('calepinage_occupe'))
      .mockResolvedValueOnce({ data: exempleContrat('calepinage', 'calepinage_publication') })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    monter({ calepinageId: DETAIL_VIDE.id, detail: DETAIL_VIDE })
    await userEvent.click(await screen.findByTestId('cal-generer-devis'))
    await vi.advanceTimersByTimeAsync(16000)
    await vi.advanceTimersByTimeAsync(16000)
    await waitFor(() => expect(calepinageApi.calepinages.genererDevis).toHaveBeenCalledTimes(3))
    expect(screen.queryByTestId('cal-devis-refus')).toBeNull()
  })

  it('P98-06 — resynchronisation réussie : les panneaux et le total servis sont dits, et redits après rechargement', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU })
    calepinageApi.calepinages.syncDevis.mockResolvedValue({ data: { inchange: false, avertissements: [] } })
    const cle = `taqinor.calepinage.succes-devis.${DETAIL.id}`
    const vue = monter({ onRecharger: vi.fn() })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await userEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))

    const phrase = phraseSuccesDevis(APERCU, null)
    expect(phrase).toContain(`${APERCU.panneaux} panneaux`)
    expect(phrase).toContain('TTC')
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem(cle))?.phrase).toBe(phrase))
    vue.unmount()
    redireSuccesDevis(DETAIL.id) // l'atelier rechargé
    expect(sessionStorage.getItem(cle)).toBeNull()
  })

  it('lot 90 (B46) — la mise à jour n’a touché aucune ligne : elle n’est jamais annoncée « mis à jour »', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValue({ data: APERCU })
    calepinageApi.calepinages.syncDevis.mockResolvedValue({
      data: { inchange: false, avertissements: [], lignes_modifiees: 0, lignes_ajoutees: 0 } })
    monter({ onRecharger: vi.fn() })
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    await userEvent.click(await screen.findByTestId('cal-devis-resync-confirmer'))
    const cle = `taqinor.calepinage.succes-devis.${DETAIL.id}`
    await waitFor(() => expect(sessionStorage.getItem(cle)).toContain('aucune ligne n’a changé'))
    expect(sessionStorage.getItem(cle)).not.toContain('mis à jour')
  })

  it('P98-04 — l’aperçu dit l’étude avant → après ; une valeur inconnue s’écrit « à confirmer par la simulation »', async () => {
    calepinageApi.calepinages.apercuResync.mockResolvedValueOnce({ data: APERCU })
    monter()
    await userEvent.click(await screen.findByTestId('cal-resynchroniser-devis'))
    const lignes = within(await screen.findByRole('list', { name: 'Étude avant et après' })).getAllByRole('listitem')
    const n = (v) => formatNumber(v, { maxDecimals: 1 })
    const { avant, apres } = APERCU.etude
    const attendu = 'à confirmer par la simulation'
    expect(lignes.map((l) => l.textContent)).toEqual([
      `Production : ${n(avant.sans.production_kwh)} kWh/an → ${n(apres.sans.production_kwh)} kWh/an`,
      `Économies : ${n(avant.sans.economies_annuelles)} MAD/an → ${attendu}`,
      `Retour sur investissement : ${n(avant.sans.payback_annees)} ans → ${attendu}`,
    ])
  })
})
