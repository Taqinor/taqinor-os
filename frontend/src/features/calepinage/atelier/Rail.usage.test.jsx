import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* ============================================================================
   CALX397 — SAVOIR QUELS ONGLETS SONT RÉELLEMENT OUVERTS.
   ----------------------------------------------------------------------------
   Au montage d'un onglet, le rail emprunte le chemin EXISTANT
   `GET /uxviews/saved-views/?ecran=calepinage:<cle>` (seul chemin d'écriture
   de `uxviews.EcranRecent`, NTUX39) — aucun modèle, aucun endpoint neuf.

   Ce fichier prouve :
     * UN appel par ouverture d'onglet, avec la CLÉ du registre (jamais un
       libellé traduit, jamais une donnée du calepinage) ;
     * ZÉRO appel à la ré-ouverture du même onglet dans la même session ;
     * aucun appel sans onglet ouvert ;
     * l'onglet s'affiche à l'identique quand l'appel échoue, sans le toast
       d'erreur global (`suppressErrorToast`).

   L'instance axios est doublée : seuls les appels vers `saved-views` sont
   comptés (un panneau peut en émettre d'autres, ils ne concernent pas ce
   test). L'API du module est le même proxy permissif que `Rail.test.jsx`.
   ========================================================================== */

// `reel` : le balayage du dossier archivé (en bas) passe par le vrai client d'API et tous les droits.
const mocks = vi.hoisted(() => ({ get: vi.fn(), reel: false }))

vi.mock('../../../hooks/useHasPermission', async (importActual) => {
  const vrai = await importActual()
  return {
    ...vrai,
    useHasPermission: (...a) => (mocks.reel ? true : vrai.useHasPermission(...a)),
    useCanListAssignableUsers: (...a) => (mocks.reel ? true : vrai.useCanListAssignableUsers(...a)),
  }
})

vi.mock('../../../api/axios', async () => (await import('../../../test/fixtures/proxyPermissif'))
  .moduleApiPermissif({ get: (...a) => mocks.get(...a) }))

vi.mock('../../../api/calepinageApi', async (importActual) => {
  const vrai = (await importActual()).default
  const permissif = (await import('../../../test/fixtures/proxyPermissif')).moduleApiPermissif().default
  return { default: new Proxy({}, { get: (_cible, prop) => (mocks.reel ? vrai[prop] : permissif[prop]) }) }
})
vi.mock('../../../api/ventesApi', () => ({ default: { reviserDevis: vi.fn() } }))

import Rail from './Rail'
import { Suspense } from 'react'
import { raisonLectureSeule } from '../conflitEcriture'
import { ONGLETS, PARAM_ONGLET, ongletParCle } from './onglets'
import { ECRANS_ETAPE } from './parcoursGuide'
import { documentContrat } from '../../../test/fixtures/contractSamples'

const URL_VUES = '/uxviews/saved-views/'

const rendreRail = (recherche = '') => render(
  <MemoryRouter initialEntries={[`/calepinage/7${recherche}`]}>
    <Routes>
      <Route path="/calepinage/:id" element={<Rail />} />
    </Routes>
  </MemoryRouter>,
)

/** Les écrans signalés, dans l'ordre des appels vers `saved-views`. */
const ecransSignales = () => mocks.get.mock.calls
  .filter(([url]) => url === URL_VUES)
  .map(([, config]) => config?.params?.ecran)

/* Deux onglets du registre, lus par leur clé (jamais par leur rang) : si
   l'un disparaît, le test le DIT au lieu de viser un autre panneau. */
const onglet = (cle) => {
  const trouve = ongletParCle(cle)
  expect(trouve, `l’onglet « ${cle} » a disparu du registre`).toBeTruthy()
  return trouve
}

beforeEach(() => {
  mocks.get.mockReset()
  mocks.get.mockResolvedValue({ data: [] })
  window.sessionStorage.clear()
})
afterEach(() => { cleanup() })

describe('CALX397 — la mesure d’usage des onglets', () => {
  it('sans onglet ouvert, aucun appel', async () => {
    rendreRail()
    await Promise.resolve()
    expect(ecransSignales()).toEqual([])
  })

  it('un onglet ouvert au chargement est signalé UNE fois, par sa clé', async () => {
    const versions = onglet('versions')
    rendreRail(`?${PARAM_ONGLET}=${versions.cle}`)
    await waitFor(() => expect(ecransSignales()).toEqual([`calepinage:${versions.cle}`]))
    const [, config] = mocks.get.mock.calls.find(([url]) => url === URL_VUES)
    expect(config.suppressErrorToast).toBe(true)
    // Seule la CLÉ part : ni le libellé traduit, ni l'identifiant du calepinage.
    expect(Object.keys(config.params)).toEqual(['ecran'])
    expect(config.params.ecran).not.toContain(versions.libelle)
    expect(config.params.ecran).not.toContain('7')
  })

  it('UN appel par ouverture, ZÉRO à la ré-ouverture dans la même session', async () => {
    const utilisateur = userEvent.setup()
    // ACAL393 — le rail guidé ne montre que les essentiels de l'étape ; depuis ACAL1193 « Dossiers »
    // est un onglet expert : on coche « Mode expert » (mémorisé : effacé en fin de cas).
    const versions = onglet('documents')
    const activite = onglet('dossiers')
    window.localStorage.clear()
    rendreRail(`?${PARAM_ONGLET}=${versions.cle}`)
    await waitFor(() => expect(ecransSignales()).toEqual([`calepinage:${versions.cle}`]))
    await utilisateur.click(screen.getByTestId('cal-mode-expert'))

    await utilisateur.click(screen.getByTestId(`cal-onglet-${activite.cle}`))
    await waitFor(() => expect(ecransSignales()).toEqual([
      `calepinage:${versions.cle}`, `calepinage:${activite.cle}`,
    ]))

    await utilisateur.click(screen.getByTestId(`cal-onglet-${versions.cle}`))
    await waitFor(() => expect(screen.getByTestId(`cal-onglet-${versions.cle}`))
      .toHaveAttribute('aria-selected', 'true'))
    expect(ecransSignales()).toHaveLength(2)
    window.localStorage.clear()
  })

  it('la même session survit au démontage du rail', async () => {
    const versions = onglet('versions')
    rendreRail(`?${PARAM_ONGLET}=${versions.cle}`)
    await waitFor(() => expect(ecransSignales()).toHaveLength(1))
    cleanup()
    rendreRail(`?${PARAM_ONGLET}=${versions.cle}`)
    await screen.findByTestId('cal-onglet-panneau')
    expect(ecransSignales()).toHaveLength(1)
  })

  it('un échec de l’appel ne change rien à l’affichage de l’onglet', async () => {
    mocks.get.mockImplementation((url) => (url === URL_VUES
      ? Promise.reject(new Error('réseau coupé'))
      : Promise.resolve({ data: [] })))
    const versions = onglet('versions')
    rendreRail(`?${PARAM_ONGLET}=${versions.cle}`)
    await waitFor(() => expect(ecransSignales()).toHaveLength(1))
    const panneau = await screen.findByTestId('cal-onglet-panneau')
    expect(panneau).toBeInTheDocument()
    expect(screen.queryByTestId('cal-onglet-erreur')).toBeNull()
    expect(screen.getByTestId(`cal-onglet-${versions.cle}`))
      .toHaveAttribute('aria-selected', 'true')
  })

  it('chaque clé du registre tient dans un écran `uxviews` (80 caractères)', () => {
    for (const entree of ONGLETS) {
      expect(`calepinage:${entree.cle}`.length, entree.cle).toBeLessThanOrEqual(80)
    }
  })
})

/* Dossier ARCHIVÉ (`contexte.archive`) : le tiroir « Avancé » ne garde AUCUN bouton d'écriture actif, sur aucun onglet.
   Le balayage lit le registre des onglets ; seuls les gestes de LECTURE listés ci-dessous restent actifs. */

const lireContrat = (nom, variante = 'exemple') => {
  try {
    const contrat = documentContrat('calepinage', nom)
    return contrat[variante] ?? contrat.exemple ?? {}
  } catch { return {} }
}
const NOMS = {
  '': 'calepinage_detail', 'design-context': 'calepinage_design_context', layout: 'roof_layout_v2.schema',
  resultat: 'calepinage_resultat', 'pose-reelle': 'calepinage_asbuilt_ecarts', 'schema-unifilaire': 'calepinage_sld',
  parcours: 'calepinage_parcours_guide', 'dossiers-reglementaires': 'dossiers_reglementaires',
  comparer: 'variantes_comparer', 'bom-fixation': 'calepinage_fixation_bom', 'export-projet.json': 'export_projet',
}
const lire = (url) => {
  if (/parametres\/$/.test(url)) return lireContrat('parametres_calepinage')
  if (/systemes-fixation/.test(url)) return lireContrat('calepinage_systemes_fixation')
  const chemin = /calepinages\/\d+\/(.*?)\/?$/.exec(url)?.[1]
  if (chemin === undefined) return {}
  if (chemin === 'versions') return lireContrat('calepinage_versions_liste', 'exemple_liste')
  if (/^versions\/\d+\/diff$/.test(chemin)) return lireContrat('calepinage_versions_diff')
  if (chemin === 'variantes') return lireContrat('calepinage_variantes_liste', 'exemple_liste')
  return lireContrat(NOMS[chemin] ?? `calepinage_${chemin.replace(/[-/.]/g, '_')}`)
}

const RAISON = 'Dossier archivé — restaurez-le pour modifier.'
const CTX = documentContrat('calepinage', 'calepinage_design_context').exemple
const ARCHIVE = { ...CTX, archive: true, modifiable: false, permissions: { peut_modifier: true, peut_relever: true } }

// LECTURES : expliquer, télécharger, prévisualiser, déplier, naviguer, changer de vue ou de sélection.
const LECTURES = /^(\?|Pourquoi ce chiffre|Télécharger|Aperçu|Voir|Régler dans|Exporter|Comparer avec|Où va|Réessayer|Irradiation|Couleur de la lumière|Teinter par|Affecter les chaînes$|Comparer des capacités)/
// ACAL1834 — les cartes de l'étape Documents : « À régler… » mène au réglage, le titre choisit la pièce à l'aperçu.
const LECTURES_REPERES = /^(cal234-module-|acal617-lien|cal-docs-lever$)/
const choisitUneCarte = (b) => b.matches('[data-testid="cal-docs-carte"] [aria-pressed]')

// Les sélecteurs de COMPARAISON (quelle variante, quelle version) ne changent que la vue.
const CHOIX_DE_VUE = /^(Variante de (gauche|droite)|Version|État)/

const boutonsActifs = (racine) => [...racine.querySelectorAll('button, input[type="file"]')]
  .filter((b) => !b.matches(':disabled') && b.getAttribute('aria-disabled') !== 'true' && b.getAttribute('role') !== 'tab')

const nom = (b) => ((b.textContent || b.getAttribute('aria-label') || '').trim() || b.getAttribute('data-testid') || b.id || b.type)

async function monter(cle, contexte) {
  render(
    <MemoryRouter initialEntries={[`/calepinage/7?mode=expert&onglet=${cle}`]}>
      <Routes>
        <Route path="/calepinage/:id" element={(
          <Rail calepinageId={7} contexte={contexte} lectureSeule={contexte.archive === true}
            expert onBasculerExpert={() => {}} dansCoque />
        )} />
      </Routes>
    </MemoryRouter>,
  )
  const panneau = await screen.findByTestId('cal-onglet-panneau')
  await waitFor(() => {
    expect(panneau.textContent).not.toMatch(/Chargement/)
    expect(panneau.querySelector('[aria-label="Chargement…"]')).toBeNull()
  }, { timeout: 30000 })
  for (let tour = 0; tour < 5; tour += 1) await act(async () => {})
  return panneau
}

describe('Rail — dossier archivé : aucun bouton d’écriture actif dans « Avancé »', () => {
  beforeEach(() => {
    mocks.reel = true
    // Toutes les lectures rendent l'échantillon de contrat du serveur : les écrans affichent leurs gestes.
    mocks.get.mockImplementation(async (url) => ({ data: lire(String(url)), headers: {} }))
  })
  afterEach(() => { mocks.reel = false })

  beforeAll(async () => { await import('./panneauxAtelier'); await import('./panneauxChantier') }, 600000)

  it.each(ONGLETS.map((o) => o.cle))('onglet %s', async (cle) => {
    const panneau = await monter(cle, ARCHIVE)
    expect(screen.queryByTestId('cal-onglet-erreur')).toBeNull()
    expect(screen.getByText(RAISON)).toBeInTheDocument()
    // « Contrôle rapide d’une chaîne » est une calculette : rien n’est dessiné ni enregistré.
    const ecritures = boutonsActifs(panneau).filter((b) => !b.closest('[data-testid="acal628-panneau"]'))
      .filter((b) => !(b.getAttribute('role') === 'combobox' && CHOIX_DE_VUE.test(b.getAttribute('aria-label') ?? '')))
      .filter((b) => !LECTURES.test(nom(b)) && !LECTURES_REPERES.test(b.getAttribute('data-testid') ?? '') && !choisitUneCarte(b))
      .map(nom)
    expect(ecritures).toEqual([])
  }, 60000)

  it('« Contrôle rapide d’une chaîne » reste utilisable, comme en guidé, et dit que rien n’est enregistré', async () => {
    const panneau = await monter('controle-chaine', ARCHIVE)
    expect(screen.getByText(RAISON)).toBeInTheDocument()
    expect(panneau.textContent).toContain('Rien n’est dessiné ni enregistré.')
    expect([...panneau.querySelectorAll('[data-testid="acal628-panneau"] :is(button, input, select)')].filter(ferme)).toEqual([])
    expect(boutonsActifs(panneau).map(nom)).toContain('Contrôler la chaîne')
  }, 60000)

  it('dossier ouvert non archivé : les mêmes écritures restent actives, sans la raison', async () => {
    const panneau = await monter('releve', { ...CTX, archive: false })
    expect(screen.queryByText(RAISON)).toBeNull()
    await waitFor(() => expect(boutonsActifs(panneau).map(nom)).toContain('+ Ajouter une chaîne'))
  }, 60000)
})

/* Lot 69 — le MÊME balayage sur les écrans du mode GUIDÉ, pour les trois causes de lecture seule. */
const RAISON_FIGE = 'Devis DEV-2026-0001 accepté : la conception est figée.'
const CAUSES = [
  ['archivé', ARCHIVE],
  ['figé par un devis accepté', { ...CTX, archive: false, modifiable: false, raison_lecture_seule: RAISON_FIGE }],
  ['sans droit de modifier', { ...CTX, archive: false, modifiable: true, raison_lecture_seule: '',
    permissions: { ...CTX.permissions, peut_modifier: false } }],
]

// Les gestes de lecture propres aux écrans guidés : vues du schéma, mois, replis, ouverture d'une pièce.
// « Versions de la pose » et « Régler : … » ne font que mener à un autre écran (paramètre d'URL).
const LECTURES_GUIDE = /^(Schéma détaillé|Raccordement|Zoomer|Dézoomer|Ajuster|DXF|Réglages avancés|Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre|Préparer les documents|Plan de pose pour l’équipe|Schéma électrique|Note de calcul|Rapport d’étude|Plan au format DXF|Versions de la pose|Régler : |À régler avant l’envoi : )/
const CHAMPS = 'button, input, select, textarea, [role="switch"], [role="checkbox"]'
const ferme = (c) => c.matches(':disabled') || c.getAttribute('aria-disabled') === 'true' || Boolean(c.readOnly)

async function monterEtape(cle, contexte, lectureSeule = true) {
  const { composant: Ecran, ouverture } = ECRANS_ETAPE[cle]
  const vue = render(
    <MemoryRouter initialEntries={['/calepinage/7']}>
      <Suspense fallback={<p>Chargement…</p>}>
        <Ecran calepinageId={7} contexte={contexte} lectureSeule={lectureSeule} outilsFermes={lectureSeule}
          builderApi={null} documentVivant={null} onRecharger={() => {}}
          parcours={lireContrat('calepinage_parcours_guide')} ouvert={ouverture} />
      </Suspense>
    </MemoryRouter>,
  )
  const attendre = async () => {
    await waitFor(() => expect(vue.container.textContent).not.toMatch(/Chargement/), { timeout: 30000 })
    for (let tour = 0; tour < 8; tour += 1) await act(async () => {})
  }
  await attendre()
  // Chaque repli est ouvert (« Réglages avancés » puis ses sections) : ses gestes sont balayés aussi.
  const ouverts = new Set()
  for (;;) {
    const repli = [...vue.container.querySelectorAll('[aria-expanded="false"]:not([role="combobox"])')]
      .find((b) => !ouverts.has(nom(b)) && nom(b) !== '?')
    if (!repli) break
    ouverts.add(nom(repli))
    await userEvent.click(repli)
    await attendre()
  }
  return vue.container
}

describe('Écrans guidés en lecture seule : aucun geste d’écriture actif, et la raison dite', () => {
  beforeEach(() => {
    mocks.reel = true
    mocks.get.mockImplementation(async (url) => ({ data: lire(String(url)), headers: {} }))
  })
  afterEach(() => { mocks.reel = false })
  beforeAll(async () => { await import('./panneauxAtelier') }, 600000)

  describe.each(CAUSES)('%s', (_cause, contexte) => {
    it.each(Object.keys(ECRANS_ETAPE))('étape %s', async (cle) => {
      // Ce qui est déjà fermé dossier OUVERT (donnée manquante, rien de saisi) n'a pas à dire la lecture seule.
      const ouvert = await monterEtape(cle, { ...CTX, archive: false }, false)
      const deja = new Set([...ouvert.querySelectorAll(CHAMPS)].filter(ferme).map(nom))
      cleanup()
      const racine = await monterEtape(cle, contexte)
      const champs = [...racine.querySelectorAll(CHAMPS)].filter((c) => c.getAttribute('role') !== 'tab')
      expect(champs.length).toBeGreaterThan(0)
      // « Contrôle rapide d’une chaîne » est une calculette : rien n’est dessiné ni enregistré.
      expect(champs.filter((c) => !ferme(c) && !c.closest('[data-testid="acal628-panneau"]') && !(c.hasAttribute('aria-expanded') && c.getAttribute('role') !== 'combobox')).map(nom)
        .filter((n) => !LECTURES.test(n) && !LECTURES_GUIDE.test(n))).toEqual([])
      const raison = raisonLectureSeule(contexte)
      if (!racine.textContent.includes(raison)) {
        expect(champs.filter((c) => ferme(c) && !deja.has(nom(c)) && !c.closest(`[title="${raison}"]`)).map(nom))
          .toEqual([])
      }
    }, 90000)
  })
})
