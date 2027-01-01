// F1 (revue adversariale 26/08/2026, BLOQUANT) — la première version du
// bouton « Recalculer le dimensionnement » reverrouillait TOUJOURS
// `nbPanneauxTouched.current = true` au lieu de restaurer sa valeur d'AVANT
// le clic. Conséquence prouvée par le reviewer : en CRÉATION, où ce
// garde-fou part FAUX (ouvert), un premier clic sur Recalculer le fermait en
// PERMANENCE pour le reste de la session — le redimensionnement facture→
// panneaux en direct (règle N3, `syncBillEstimator`) mourait silencieusement,
// et une « Auto-remplir » ultérieure retombait sur l'ancien compte de
// panneaux (via `resolveKwcAvec()`) pendant que l'écran continuait
// d'afficher un optimum différent.
//
// Ce fichier est un test COMPORTEMENTAL (rendu React réel, vitest — même
// patron que DevisGeneratorScenarioDefaut.test.jsx/
// DevisGeneratorMarquesPinning.test.jsx) : c'est le SEUL type de test qui
// aurait intercepté F1. Les tests source-pattern de
// DevisGeneratorRecalculerDimensionnement.test.mjs (node --test) vérifient
// la PRÉSENCE du bon code (capture + restauration), mais un test purement
// textuel ne peut pas prouver que le comportement RUNTIME est correct —
// celui-ci le prouve en observant l'écran après un vrai clic.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, fireEvent, waitFor, act } from '@testing-library/react'


vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
// QJR577 (D-QJR5-9) — `composerDevis` est désormais MOCKÉ (plus de repli
// local en résidentiel : un dry-run absent rendrait une erreur, sans
// composition). Le mock compose sur le catalogue du test, ce qui exerce le
// même chemin que F1/F2 concernent (la fenêtre de déverrouillage autour de
// cet appel).
// U3-MOTEUR (fondateur 29/08/2026, « ALL sizing goes through the new sizing
// tool ») — EN RÉSIDENTIEL, L'ÉCRAN NE DIMENSIONNE PLUS LUI-MÊME : le nombre
// de panneaux vient de la recommandation du moteur horaire SERVEUR (dry-run
// `postEtudeHorairePreview`), que ce soit à la frappe sur la facture ou au
// clic sur « Recalculer ». Ce mock est donc INDISPENSABLE ici : sans lui,
// l'écran resterait vide — comportement voulu (omission honnête), mais qui ne
// permettrait plus d'observer le garde-fou F1. La recommandation servie suit
// la facture demandée pour que deux factures très différentes donnent deux
// tailles différentes, exactement comme le vrai moteur.
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiMock({
    getDevisById: vi.fn(() => Promise.resolve({ data: {} })),
    getPrixApplicable: vi.fn(() => Promise.resolve({ data: { source: 'standard' } })),
    // QJR577 (D-QJR5-9) — le résidentiel n'a PLUS de repli local : la
    // composition vient du dry-run serveur, simulé ici sur le catalogue
    // ci-dessous (mêmes produits, prix HT = prix catalogue).
    composerDevis: vi.fn((body) => {
      const n = Math.max(1, Math.round((Number(body?.kwc) || 0) * 1000 / 710))
      const l = (produit, designation, quantite, ht) => ({
        produit, designation, quantite, prix_unitaire_ht: ht, variante: '',
      })
      return Promise.resolve({
        data: {
          panel_watt: 710,
          lignes: [
            l(1, 'Onduleur réseau Huawei 10kW Triphasé', 1, 16666.67),
            l(2, 'Panneau Canadien Solar 710W', n, 1166.67),
            l(3, 'Structures acier', n, 416.67),
            l(5, 'Accessoires', 1, 1666.67),
            l(6, 'Tableau De Protection AC/DC', 1, 1666.67),
            l(7, 'Installation', 1, 4000),
            l(8, 'Transport', 1, 833.33),
          ],
        },
      })
    }),
    // E7d (M3) — la recommandation vient de la conception du moteur unique
    // (`POST conception/apercu/`, `blocs.dimensionnement`), plus de l'aperçu horaire.
    getConceptionLead: vi.fn(() => Promise.reject(new Error('404'))),
    apercuConception: vi.fn((body) => {
      const n = Number(body?.entrees?.facture_hiver) >= 2500 ? 21 : 9
      return Promise.resolve({
        data: {
          etat: 'complet', marche: 'residentiel', option_retenue: 'sans', valeurs: { sans: {} }, suppositions: [],
          blocs: { dimensionnement: { recommandation: { panneaux: n, kwc: (n * 710) / 1000, panel_watt: 710 } } },
        },
      })
    }),
}))

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'
import DevisGenerator from './DevisGenerator'
import { PRODUITS_COMPOSITION as PRODUITS, bancCreation, renderGeneratorPage } from './devisGenerator.testHelpers.jsx'

// Catalogue solaire complet (même fixture que DevisGeneratorMarquesPinning.
// test.jsx) : assez de rôles réels (panneau, onduleur, structures, socles,
// accessoires, tableau, installation, transport) pour que le balayage
// palier/payback (`computeAutoSizing`) chiffre de
// VRAIS paliers, pas des lignes placeholder à 0 MAD.

const { renderGenerator } = bancCreation({ DevisGenerator, crmApi, stockApi, produits: PRODUITS })


const nbPanneauxField = () => screen.getByLabelText(/Nombre de panneaux/)
const hiverField = () => screen.getByLabelText(/Facture Hiver/)
const recalcButton = () => screen.getByRole('button', { name: /Recalculer le dimensionnement/i })

// U3-MOTEUR — le recalcul RÉSIDENTIEL lit la recommandation du moteur SERVEUR.
// Si un dry-run est encore EN VOL au moment du clic (le débounce de 500 ms
// vient d'être relancé par un changement de composition), le bouton refuse
// honnêtement (« Dimensionnement en cours de calcul — réessayez dans un
// instant. ») au lieu d'inventer une taille. On reclique donc, comme un
// commercial, jusqu'à ce que l'effet attendu se produise.
// T4-X6-015 (blocage CI) — JAMAIS le clic DANS un `waitFor` : chaque clic
// provoque un rendu complet du générateur (~2 s sous charge) et son
// MutationObserver relance aussitôt le rappel, donc le clic suivant, sans jamais
// rendre la main à la file de tâches — le débounce de 500 ms qui amène la
// recommandation ne part alors jamais et le test ne rend plus de verdict (le
// délai de 20 s ne peut pas le couper). Ici un clic, puis une VRAIE pause qui
// laisse tourner minuteurs et promesses, puis la vérification.
async function cliquerJusqua(verifier, { timeout = 15000, pause = 300 } = {}) {
  const fin = Date.now() + timeout
  for (;;) {
    fireEvent.click(recalcButton())
    await act(async () => { await new Promise(r => setTimeout(r, pause)) })
    try {
      verifier()
      return
    } catch (e) {
      if (Date.now() > fin) throw e
    }
  }
}

// L'onduleur réseau du stock n'apparaît dans les lignes que si la composition
// est réellement partie.
const cliquerRecalculJusquaComposition = () =>
  cliquerJusqua(() => { screen.getByDisplayValue(/Onduleur réseau Huawei/) })

// V-E-12 — la saisie d'un test ne doit pas revenir dans le suivant.
beforeEach(() => { window.localStorage.clear() })

describe('F1 — le garde-fou nbPanneauxTouched est restauré à sa valeur EXACTE d\'avant le clic (jamais figé à true)', () => {
  it('création (garde-fou OUVERT avant le clic) : le redimensionnement en direct facture→panneaux SURVIT à un clic sur Recalculer', async () => {
    renderGenerator()
    // Le catalogue est chargé (table par défaut du simulateur) avant toute
    // interaction — même preuve de montage que les tests voisins.
    await screen.findByDisplayValue('Installation')

    // Garde-fou encore OUVERT (rien n'a jamais touché nbPanneaux à la main) :
    // taper une facture le redimensionne déjà tout seul (comportement N3
    // existant, pas ce qui est sous test ici).
    fireEvent.change(hiverField(), { target: { value: '1200' } })
    await waitFor(() => expect(parseFloat(nbPanneauxField().value) || 0).toBeGreaterThan(0),
      { timeout: 5000 })
    const avantClic = nbPanneauxField().value

    // Preuve que la composition déclenchée par le clic est allée à son terme
    // (repli composeLocalement synchrone — voir le mock ventesApi ci-dessus) :
    // l'onduleur réseau du stock apparaît dans les lignes.
    await cliquerRecalculJusquaComposition()
    const apresClic = nbPanneauxField().value
    expect(parseFloat(apresClic) || 0).toBeGreaterThan(0)
    // Même facture qu'avant le clic (rien n'a changé entre-temps) : le
    // recalcul rejoue le MÊME balayage payback, donc retombe sur le MÊME
    // compte — confirme que le clic ne fabrique pas un chiffre différent
    // sans raison.
    expect(apresClic).toBe(avantClic)

    // LE CŒUR DE F1 — une facture TRÈS différente, tapée APRÈS le clic, doit
    // ENCORE redimensionner tout de suite : si le garde-fou avait été
    // reverrouillé à `true` en dur (l'ancienne régression), cette frappe
    // resterait silencieuse et `apresRecalculConstitue` == `apresClic`.
    fireEvent.change(hiverField(), { target: { value: '3000' } })
    // U3-MOTEUR — le redimensionnement passe désormais par un aller-retour
    // SERVEUR débondi (~500 ms, `useEtudeHorairePreview`) : le budget par
    // défaut de `waitFor` (1 s) est trop juste sous charge CI.
    await waitFor(() => {
      const v = nbPanneauxField().value
      expect(v).not.toBe(apresClic)
      expect(parseFloat(v) || 0).toBeGreaterThan(0)
    }, { timeout: 5000 })
  })

  it('un nombre de panneaux tapé À LA MAIN avant le clic (garde-fou FERMÉ) reste verrouillé APRÈS le clic — la frappe suivante sur la facture reste silencieuse', async () => {
    renderGenerator()
    await screen.findByDisplayValue('Installation')

    fireEvent.change(hiverField(), { target: { value: '1200' } })
    await waitFor(() => expect(parseFloat(nbPanneauxField().value) || 0).toBeGreaterThan(0),
      { timeout: 5000 })

    // Ferme le garde-fou EXPLICITEMENT, comme un commercial qui ajuste le
    // compte à la main (onNbPanneauxChange).
    fireEvent.change(nbPanneauxField(), { target: { value: '99' } })
    await waitFor(() => expect(nbPanneauxField().value).toBe('99'))

    // Le clic recalcule quand même une fois (consentement explicite du clic
    // — remplace même une valeur manuelle), MAIS doit reverrouiller le
    // garde-fou à ce qu'il était AVANT ce clic (fermé), pas à `true` en dur
    // ni à `false` en dur.
    await cliquerRecalculJusquaComposition()
    await waitFor(() => expect(nbPanneauxField().value).not.toBe('99'),
      { timeout: 5000 })
    const apresClic = nbPanneauxField().value

    // Une facture différente ne doit RIEN changer : le garde-fou était fermé
    // avant le clic, il doit le rester après (restauration EXACTE, pas un
    // `false` en dur qui rouvrirait le redimensionnement en direct par erreur).
    fireEvent.change(hiverField(), { target: { value: '3000' } })
    // U3-MOTEUR — l'assertion NÉGATIVE ne vaut que si le redimensionnement a
    // réellement eu SA CHANCE : on attend que le dry-run serveur de la
    // NOUVELLE facture soit parti (le débounce de 500 ms écoulé et l'appel
    // émis). Sans cette preuve, le test passerait à vide.
    await waitFor(() => {
      const appels = ventesApi.apercuConception.mock.calls
      expect(appels.some(([corps]) => Number(corps?.entrees?.facture_hiver) === 3000)).toBe(true)
    }, { timeout: 5000 })
    expect(nbPanneauxField().value).toBe(apresClic)
  })
})

// QJR570 (D-QJR5-4) — recomposer FUSIONNE : un prix tapé survit à
// « Recalculer » sans aucune question ; une quantité FIGÉE déclenche UNE
// confirmation, et « Annuler » ne touche à rien.
const ligneDe = (designation) => screen.getByDisplayValue(designation).closest('tr')
const prixDe = (designation) => ligneDe(designation).querySelector('td[data-label="Prix unit. TTC"] input')
const qteDe = (designation) => ligneDe(designation).querySelector('td[data-label="Qté"] input')
const instantaneLignes = () => [...document.querySelectorAll('tr[data-line-key]')].map(tr => [
  tr.querySelector('td[data-label="Qté"] input')?.value,
  tr.querySelector('td[data-label="Prix unit. TTC"] input')?.value,
])

describe('QJR570 — Recalculer fusionne au lieu de remplacer', () => {
  it('sans quantité figée : aucune confirmation, le prix tapé à la main est gardé', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderGenerator()
    await screen.findByDisplayValue('Installation')
    fireEvent.change(hiverField(), { target: { value: '1200' } })
    await waitFor(() => expect(parseFloat(nbPanneauxField().value) || 0).toBeGreaterThan(0),
      { timeout: 5000 })
    fireEvent.change(prixDe('Installation'), { target: { value: '5555' } })
    await waitFor(() => expect(prixDe('Installation').value).toBe('5555'))

    await cliquerRecalculJusquaComposition()
    expect(prixDe('Installation').value).toBe('5555')
    expect(confirmSpy).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('quantité figée + Annuler : une confirmation, et les lignes restent identiques', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderGenerator()
    await screen.findByDisplayValue('Installation')
    fireEvent.change(hiverField(), { target: { value: '1200' } })
    await waitFor(() => expect(parseFloat(nbPanneauxField().value) || 0).toBeGreaterThan(0),
      { timeout: 5000 })
    fireEvent.change(qteDe('Socles'), { target: { value: '24' } })
    await waitFor(() => expect(qteDe('Socles').value).toBe('24'))
    const avant = instantaneLignes()

    await cliquerJusqua(() => expect(confirmSpy).toHaveBeenCalled(), { timeout: 10000 })
    expect(String(confirmSpy.mock.calls[0][0])).toMatch(/Socles : 24/)
    // Annuler : rien n'est dispatché, aucune composition ne part.
    expect(instantaneLignes()).toEqual(avant)
    expect(screen.queryByDisplayValue(/Onduleur réseau Huawei/)).toBeNull()
    confirmSpy.mockRestore()
  })
})

// T4-X6-015 — la taille demandée sur la fiche du lead n'est jamais quittée
// sans question : la confirmation nomme les DEUX tailles ; Annuler garde tout.
describe('T4-X6-015 — Recalculer demande avant de quitter la taille demandée sur la fiche', () => {
  it('lead à 6 kWc (9 panneaux) : la question nomme 6 kWc et la recommandation, Annuler garde les 9 panneaux', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderGeneratorPage(DevisGenerator, {
      crmApi, stockApi, produits: PRODUITS,
      leads: [{ id: 42, nom: 'Bennani', prenom: 'Yassine', type_installation: 'residentiel',
        taille_souhaitee_kwc: 6, facture_hiver: 3000, ville: 'Fès' }],
      route: '/ventes/devis/nouveau?lead=42',
    })
    await screen.findByTestId('gen-taille-lead')
    await waitFor(() => expect(nbPanneauxField().value).toBe('9'))
    await cliquerJusqua(() => expect(confirmSpy).toHaveBeenCalled(), { timeout: 10000 })
    const question = String(confirmSpy.mock.calls[0][0])
    expect(question).toMatch(/Taille demandée sur la fiche du lead : 6 kWc/)
    expect(question).toMatch(/21 panneaux · 14,91 kWc/)
    expect(nbPanneauxField().value).toBe('9')
    expect(screen.getByTestId('gen-taille-lead')).toBeTruthy()
    confirmSpy.mockRestore()
  })
})

// T4-X6-016 — un panneau écarté par le serveur (compatibilité électrique) n'est
// jamais dit absent du stock ; les puissances sont en kWc français.
describe('T4-X6-016 — composition à un autre wattage : la phrase est juste et en français', () => {
  it('4 × 710 W demandés, 550 W composés : « un panneau 550 W a été composé au lieu de 710 W », 2,2 kWc (et non 2,84 kWc)', async () => {
    ventesApi.composerDevis.mockResolvedValueOnce({ data: {
      panel_watt: 550, kwc_reel: 2.2,
      lignes: [{ produit: 2, designation: 'Panneau Canadien Solar 710W', quantite: 4, prix_unitaire_ht: 1166.67, variante: '' }],
    } })
    renderGenerator()
    await screen.findByDisplayValue('Installation')
    fireEvent.change(nbPanneauxField(), { target: { value: '4' } })
    await waitFor(() => expect(nbPanneauxField().value).toBe('4'))
    fireEvent.click(screen.getByRole('button', { name: /Auto-remplir depuis le stock/i }))
    const phrase = await screen.findByText(/a été composé au lieu de/)
    expect(phrase.textContent).toBe('Attention : un panneau 550 W a été composé au lieu de 710 W. La puissance '
      + 'réelle du système est 2,2 kWc (et non 2,84 kWc). Ajustez le nombre de panneaux ou le wattage pour la cible voulue.')
    expect(screen.queryByText(/le stock ne propose pas/)).toBeNull()
  })
})

// QJR577 (D-QJR5-9) — serveur injoignable : AUCUNE composition de secours,
// lignes inchangées, erreur dite et « Réessayer » qui rejoue le dry-run.
describe('QJR577 — dry-run résidentiel en échec : erreur + Réessayer, lignes inchangées', () => {
  it('composerDevis rejette → lignes identiques, bandeau d\'erreur, Réessayer rappelle le serveur', async () => {
    ventesApi.composerDevis.mockRejectedValueOnce(new Error('Network Error'))
    renderGenerator()
    await screen.findByDisplayValue('Installation')
    fireEvent.change(nbPanneauxField(), { target: { value: '10' } })
    await waitFor(() => expect(nbPanneauxField().value).toBe('10'))
    const avant = instantaneLignes()

    fireEvent.click(screen.getByRole('button', { name: /Auto-remplir depuis le stock/i }))
    const bandeau = await screen.findByTestId('composition-erreur')
    expect(bandeau.textContent).toMatch(/n'a pas pu composer ce devis/)
    expect(instantaneLignes()).toEqual(avant)
    expect(screen.queryByDisplayValue(/Onduleur réseau Huawei/)).toBeNull()
    expect(ventesApi.composerDevis).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('composition-reessayer'))
    await waitFor(() => expect(ventesApi.composerDevis).toHaveBeenCalledTimes(2))
    expect(await screen.findByDisplayValue(/Onduleur réseau Huawei/)).toBeTruthy()
    await waitFor(() => expect(screen.queryByTestId('composition-erreur')).toBeNull())
  })
})

// T4-X6-016 (revue du rejeu) — LE MÊME prédicat pour le clic et pour le message : le hook RÉEL (`useCompositionEcran`), son
// `setErrors` observé. Avant : le message « n'a pas pu chiffrer » tombait dès qu'UNE recommandation (même avec batterie seule)
// arrivait, et un clic arrivé avant les données disparaissait sans rien dire.
describe('T4-X6-016 — « Recalculer » : le message suit ce que le clic retiendrait maintenant', () => {
  it('clic pendant le calcul → « en cours » ; avec batterie seule → « n’a pas pu chiffrer » reste ; taille servie → « prêt — réessayez » ; second clic → appliqué', async () => {
    const { renderHook } = await import('@testing-library/react')
    const { useCompositionEcran } = await import('./generator/hooks/useCompositionEcran')
    const { SCENARIO_LES_DEUX } = await import('../../features/ventes/quote/scenarios.js')
    let erreurs = {}
    const setErrors = (f) => { erreurs = typeof f === 'function' ? f(erreurs) : f }
    const dispatchSizing = vi.fn()
    const ctx = (etudeHoraireDonnees, etudeHoraireChargement = false) => ({
      produits: [], setErrors, dispatchSizing, panelW: '710', scenario: SCENARIO_LES_DEUX, modeInstallation: 'residentiel',
      recalcDimTick: 0, etudeHoraireDonnees, etudeHoraireChargement, marcheCi: false, apercuCi: {},
      avecQuantitesFigees: (f) => f(), sizing: { nbPanneaux: '6', touche: {} }, lines: [],
    })
    const { result, rerender } = renderHook((props) => useCompositionEcran(props), { initialProps: ctx(null, true) })
    act(() => result.current.recalculerDimensionnement())
    expect(erreurs.recalcDim).toBe('Dimensionnement en cours de calcul — réessayez dans un instant.')
    expect(dispatchSizing).not.toHaveBeenCalled()
    await act(async () => { rerender(ctx({ dimensionnement: { recommandation: { panneaux: 0 }, recommandation_avec: { panneaux: 8 } } })) })
    expect(erreurs.recalcDim).toMatch(/n'a pas pu chiffrer de recommandation/)
    await act(async () => { rerender(ctx({ dimensionnement: { recommandation: { panneaux: 6, kwc: 4.26 } } })) })
    expect(erreurs.recalcDim).toBe('Dimensionnement prêt — réessayez pour l’appliquer.')
    act(() => result.current.recalculerDimensionnement())
    expect(erreurs.recalcDim).toBeNull()
    expect(dispatchSizing).toHaveBeenCalledWith({ type: 'RECALCUL_DEMANDE', retenu: { nbPanneaux: 6, kwcOptimal: 4.26 } })
  })
})
