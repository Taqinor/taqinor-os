import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent, act, cleanup, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/* ============================================================================
   ACAL600 — « Comparer d'autres modules » : cocher 2 à 3 modules du stock, créer
   les variantes (ACAL594) et ouvrir le comparatif. Charges utiles = exemples
   committés (PACT13) : `calepinage_modules_disponibles.json` et
   `calepinage_variantes_par_module.json`.
   ========================================================================== */

const mocks = vi.hoisted(() => ({
  modulesDisponibles: vi.fn(), variantesParModule: vi.fn(),
  designContext: vi.fn(), cibleFactures: vi.fn(), entreeElectrique: vi.fn(), resultat: vi.fn(), explications: vi.fn(),
  couverture: vi.fn(), // ACAL1917 — `couverture/?kwc=`
}))
vi.mock('../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      modulesDisponibles: mocks.modulesDisponibles,
      variantesParModule: mocks.variantesParModule,
      designContext: mocks.designContext,
      cibleFactures: mocks.cibleFactures,
      entreeElectrique: mocks.entreeElectrique,
      resultat: mocks.resultat,
      explications: mocks.explications,
      couverture: mocks.couverture,
    },
  },
}))

import ComparerModules from './ComparerModules'
import EtapePanneaux from './atelier/coque/etapes/EtapePanneaux'
import { ContexteCoque } from './atelier/coque/contexteCoque'
import { oublierLecturesServies } from './atelier/coque/etapes/panneaux/lectures'
import { publierPoseModifiee } from './atelier/simulationFraiche'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { couleurAccesActive } from '@rooflib/shadingEngine'

const DISPONIBLES = exempleContrat('calepinage', 'calepinage_modules_disponibles')
const VIDE = exempleContrat('calepinage', 'calepinage_modules_disponibles', 'exemple_vide')
const CREEES = exempleContrat('calepinage', 'calepinage_variantes_par_module')
const REFUS = exempleContrat('calepinage', 'calepinage_variantes_par_module', 'exemple_refus')

const COMPLET = DISPONIBLES.modules[0].module
// Trois fiches complètes : le module des pans + deux autres (cotes du contrat).
const TROIS = {
  ...DISPONIBLES,
  modules: [
    DISPONIBLES.modules[0],
    { ...DISPONIBLES.modules[0], module: { ...COMPLET, id: 'produit-9001', libelle: 'Module B 430 Wc' } },
    { ...DISPONIBLES.modules[0], module: { ...COMPLET, id: 'produit-9002', libelle: 'Module C 600 Wc' } },
    DISPONIBLES.modules[1],
  ],
}

function Lieu() {
  const lieu = useLocation()
  return <p data-testid="lieu">{`${lieu.pathname}${lieu.search}`}</p>
}

const rendre = () => render(
  <MemoryRouter initialEntries={['/calepinage/5']}>
    <Routes>
      <Route path="*" element={<><ComparerModules calepinageId={5} /><Lieu /></>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.modulesDisponibles.mockResolvedValue({ data: TROIS })
  mocks.variantesParModule.mockResolvedValue({ status: 201, data: CREEES })
})

describe('ComparerModules (ACAL600)', () => {
  it('ACAL2075 — la lecture modules-disponibles (entrée Expert) suit la règle de resultat/ : silencieuse à l\'expiration, délai long', async () => {
    rendre()
    await waitFor(() => expect(mocks.modulesDisponibles)
      .toHaveBeenCalledWith(5, expect.objectContaining({ silencieuxExpiration: true, timeout: 60000 })))
  })

  it('ACAL2075 — modules-disponibles expiré : une phrase dans le panneau dit quoi faire, « Réessayer » relit (plus d’échec muet)', async () => {
    mocks.modulesDisponibles.mockRejectedValueOnce({ code: 'ECONNABORTED', message: 'timeout of 60000ms exceeded' })
    rendre()
    const phrase = await screen.findByTestId('cal-comparer-modules-lent')
    expect(phrase).toHaveTextContent(/modules/)
    expect(phrase).toHaveTextContent(/« Réessayer »/)
    expect(phrase.textContent).not.toMatch(/ECONNABORTED|timeout|modules-disponibles/)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('cal-comparer-modules')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-comparer-modules-lent')).toBeNull()
    expect(mocks.modulesDisponibles).toHaveBeenCalledTimes(2)
  })

  it('2 modules cochés ⇒ un appel variantesParModule, puis navigation', async () => {
    rendre()
    fireEvent.click(await screen.findByTestId('cal-comparer-modules'))
    fireEvent.click(await screen.findByTestId('cal-comparer-module-produit-9001'))
    fireEvent.click(screen.getByTestId('cal-comparer-module-produit-9002'))
    fireEvent.click(screen.getByTestId('cal-comparer-modules-valider'))
    await waitFor(() => expect(mocks.variantesParModule)
      .toHaveBeenCalledWith(5, ['produit-9001', 'produit-9002']))
    expect(mocks.variantesParModule).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('lieu'))
      .toHaveTextContent('/calepinage/5?onglet=variantes'))
  })

  it('une fiche incomplète est listée, non cochable, avec son motif ; au plus trois', async () => {
    rendre()
    fireEvent.click(await screen.findByTestId('cal-comparer-modules'))
    const incomplet = DISPONIBLES.modules[1]
    expect(await screen.findByTestId(`cal-comparer-module-${incomplet.module.id}`)).toBeDisabled()
    expect(screen.getByText(incomplet.motif)).toBeInTheDocument()
    for (const id of [COMPLET.id, 'produit-9001', 'produit-9002']) {
      fireEvent.click(screen.getByTestId(`cal-comparer-module-${id}`))
    }
    expect(screen.getByTestId('cal-comparer-modules-valider')).toBeEnabled()
  })

  it('D-ACAL-71 : « En stock » et les cotes seulement quand le stock est servi ; rien d’inventé sinon', async () => {
    mocks.modulesDisponibles.mockResolvedValue({ data: {
      ...TROIS,
      modules: TROIS.modules.map((e, i) => ({ ...e, en_stock: i === 0 ? true : null })), // 1 servi en stock, les autres non servis
    } })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-comparer-modules'))
    await screen.findByTestId(`cal-comparer-module-${COMPLET.id}`)
    expect(screen.getAllByText(/^En stock · 580 Wc/)).toHaveLength(1)
    expect(screen.getAllByText(/^580 Wc/)).toHaveLength(2) // non servi : les cotes seules, jamais « 0 » ni « rupture »
    expect(screen.queryByText(/rupture/i)).toBeNull()
  })

  it('refus du serveur affiché sous le module', async () => {
    const libelle = 'Module B 430 Wc'
    mocks.variantesParModule.mockRejectedValue({
      response: { status: 409, data: { modules: `« ${libelle} » : ${REFUS.modules.split(' : ')[1]}` } },
    })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-comparer-modules'))
    fireEvent.click(await screen.findByTestId('cal-comparer-module-produit-9001'))
    fireEvent.click(screen.getByTestId('cal-comparer-module-produit-9002'))
    fireEvent.click(screen.getByTestId('cal-comparer-modules-valider'))
    const refus = await screen.findByTestId('cal-comparer-refus-produit-9001')
    expect(refus).toHaveTextContent(libelle)
    expect(screen.getByTestId('lieu')).toHaveTextContent('/calepinage/5')
    expect(screen.getByTestId('lieu')).not.toHaveTextContent('onglet=variantes')
  })

  it('sans module complet ⇒ motif servi, pas de bouton', async () => {
    mocks.modulesDisponibles.mockResolvedValue({ data: VIDE })
    rendre()
    const motif = await screen.findByTestId('cal-comparer-modules-absent')
    expect(motif).toHaveTextContent(VIDE.motif_liste_vide)
    expect(screen.queryByTestId('cal-comparer-modules')).toBeNull()
  })
})

/* ACAL1298 — l'étape guidée Panneaux ne montre AUCUNE clé technique : les fiches du catalogue servi portent `noct_c`,
   `uc_w_m2k`, `bifacialite_pct` (ce que « Fiches incomplètes » affichait) ; l'écran n'en laisse rien paraître. */
describe('ACAL1298 — l’étape Panneaux guidée n’affiche aucune clé technique', () => {
  afterEach(() => {
    cleanup()
    document.getElementById('faux-constructeur')?.remove()
    oublierLecturesServies()
  })

  it('ACAL1298 — ni noct_c, ni uc_w_m2k, ni bifacialite_pct, ni aucun nom en snake_case dans le texte de l’écran', async () => {
    const fiche = { id: 'produit-1', libelle: 'Module A 580 Wc', pmaxWc: 580, longueurMm: 2278, largeurMm: 1134,
      noct_c: 45, uc_w_m2k: 29, bifacialite_pct: 70 }
    mocks.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif: '' } } })
    mocks.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 12, kwc: 6.96, module_wc: 580 } } })
    mocks.modulesDisponibles.mockResolvedValue({ data: { modules: [{ module: fiche, selectionnable: true, motif: null }] } })
    mocks.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, modules_par_pan: [] } } })
    mocks.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple_vide')) // contrat servi : `simule: false`
    mocks.explications.mockResolvedValue({ data: { entrees: [] } })
    const racine = document.createElement('div')
    racine.id = 'faux-constructeur'
    racine.innerHTML = `
      <input id="rp9-need-input" value="12"><p id="rp9-need-note"></p>
      <p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p>
      <p id="rp9-reco-prod">11 480 kWh/an</p><p id="rp9-reco-cover">82 %</p>
      ${['auto', 'portrait', 'landscape'].map((v) => `<button data-orient="${v}" aria-pressed="${v === 'auto'}">${v}</button>`).join('')}
      <select id="rp9-pan-module-select"><option value="">Module par défaut</option><option value="produit-1">Module A 580 Wc</option></select>
      <span id="rp9-pan-module-mention">module de départ, à confirmer</span><span id="rp9-pan-module-erreur" hidden></span>`
    document.body.appendChild(racine)
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const noeudCarte = document.createElement('div')
    document.body.appendChild(noeudCarte)
    render(
      <MemoryRouter>
        <ContexteCoque.Provider value={{ noeuds: { surCarte: noeudCarte }, prendrePied: () => () => {} }}>
          <EtapePanneaux calepinageId={7} />
        </ContexteCoque.Provider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-module')).toHaveTextContent('580 Wc · 2,28 × 1,13 m'))
    expect(await screen.findByText('Recommandé')).toBeInTheDocument()
    expect(screen.getByText('Sens de pose')).toBeInTheDocument()
    const texte = document.body.textContent
    expect(texte).not.toMatch(/noct_c|uc_w_m2k|bifacialite_pct/)
    expect(texte).not.toMatch(/[a-z]+_[a-z0-9_]+/)
    noeudCarte.remove()
  })
})

/* Étape Panneaux remontée sur une pose enregistrée (« Le plus de panneaux ») : le DOM du constructeur (ids `rp9-*`) et les
   réponses servies (design-context, cible des factures). EtapePanneaux.test.jsx dépasse 2 000 lignes : les cas vont ici. */
function monterPoseEnregistree({ chiffrage, carte = false, builderApi, pose = {}, partFacture, partMax, resultat, materiel = { module: null, modules_par_pan: [] } } = {}) {
  // ACAL1917 — la pose du constructeur au montage : par défaut « Le plus de panneaux » enregistrée (20 × 710 W).
  const { besoin = '400', lePlus = true, panneaux = 20, kwc = '14,20 kWc', cover = '105 %', prod = '23 100 kWh/an', tiennent = ' data-tiennent="20"' } = pose
  mocks.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif: '' } } })
  // ACAL1917 — la part de chaque carte, SERVIE à sa taille : `cible_factures.couverture_pct` et `couverture/?kwc=`.
  mocks.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 12, kwc: 8.52, module_wc: 710,
    ...(partFacture ? { couverture_pct: partFacture } : {}) } } })
  mocks.couverture.mockResolvedValue({ data: partMax ?? { couverture_pct: null, motif: '' } })
  mocks.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
  mocks.entreeElectrique.mockResolvedValue({ data: { materiel } })
  mocks.resultat.mockResolvedValue(resultat ? { data: resultat }
    : reponseContrat('calepinage', 'calepinage_resultat', 'exemple_vide')) // contrat servi : `simule: false`
  mocks.explications.mockResolvedValue({ data: { entrees: [] } })
  const racine = document.createElement('div')
  racine.id = 'faux-constructeur'
  racine.innerHTML = `
    <input id="rp9-need-input" value="${besoin}"${lePlus ? ' data-le-plus="1"' : ''}><p id="rp9-need-note"${tiennent}>${panneaux} posés — tout ce qui tient.</p>
    <p id="rp9-reco-panels">${panneaux === '—' ? '—' : `${panneaux} × 710 W`}</p><p id="rp9-reco-kwc">${kwc}</p>
    <p id="rp9-reco-prod">${prod}</p><p id="rp9-reco-cover">${cover}</p>
    ${['auto', 'portrait', 'landscape'].map((v) => `<button data-orient="${v}" aria-pressed="${v === 'auto'}">${v}</button>`).join('')}
    <select id="rp9-pan-module-select"><option value="">Module par défaut</option></select>
    <span id="rp9-pan-module-mention"></span><span id="rp9-pan-module-erreur" hidden></span>
    <button id="rp9-heatmap-toggle" aria-pressed="${carte}">carte</button>`
  document.body.appendChild(racine)
  const noeudCarte = document.createElement('div')
  noeudCarte.id = 'faux-noeud-carte'
  document.body.appendChild(noeudCarte)
  const contexte = { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif: '' }, chiffrage }
  render(
    <MemoryRouter>
      <ContexteCoque.Provider value={{ noeuds: { surCarte: noeudCarte }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} contexte={chiffrage ? contexte : undefined} builderApi={builderApi} />
      </ContexteCoque.Provider>
    </MemoryRouter>,
  )
}

const nettoyerPose = () => {
  cleanup()
  document.getElementById('faux-constructeur')?.remove()
  document.getElementById('faux-noeud-carte')?.remove()
  oublierLecturesServies()
}

/* ACAL1514 / ACAL1917 — pose « Le plus de panneaux » enregistrée (20 × 710 W), cible des factures 12 panneaux (8,52 kWc) :
   au remontage comme à l'ouverture, chaque carte dit panneaux, kWc et SA part, SERVIE à SA taille (« Couvrir la facture » :
   `cible_factures.couverture_pct` ; « Le plus de panneaux » : `couverture/?kwc=14.2`). Ni la part que le constructeur lit
   pour la pose posée (`rp9-reco-cover`), ni celle de la conception (`chiffrage.couverture_pct` du design-context). */
describe('ACAL1514 — « Couvrir la facture » après rechargement', () => {
  afterEach(nettoyerPose)
  const servie = (valeur) => ({ valeur, unite: '%', etat: 'servi', motif: '' })
  const chiffrage = (kwc, pct) => ({
    ...exempleContrat('calepinage', 'calepinage_design_context', 'exemple').chiffrage,
    kwc: { valeur: kwc, unite: 'kWc', source: 'conception', etat: 'servi' },
    couverture_pct: { valeur: pct, unite: '%', source: 'conception', etat: 'servi' },
  })
  const parts = { partFacture: servie(63), partMax: { kwc: 14.2, couverture_pct: servie(91), motif: '' } }

  it('ACAL1917 — rechargement sur « Le plus » : les deux cartes disent panneaux, kWc et part de la consommation', async () => {
    monterPoseEnregistree({ chiffrage: chiffrage(14.2, 77), pose: { cover: '105 %' }, ...parts })
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 8,52 kWc · Factures du lead · ≈ 63 % de la consommation'))
    expect(max).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(max).toHaveTextContent(/^Le plus de panneaux≈ 91 % de la consommation20 panneaux · 14,20 kWc$/))
    expect(mocks.couverture).toHaveBeenCalledWith(7, 14.2)
    expect(max).not.toHaveTextContent('105')
  })

  it('ACAL1917 — ouverture sur « Couvrir la facture » : « Le plus de panneaux », non choisie, dit aussi ses trois chiffres', async () => {
    monterPoseEnregistree({ chiffrage: chiffrage(8.52, 77),
      pose: { besoin: '12', lePlus: false, panneaux: 12, kwc: '8,52 kWc', cover: '63 %' }, ...parts })
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 8,52 kWc · Factures du lead · ≈ 63 % de la consommation'))
    expect(facture).toHaveAttribute('aria-pressed', 'true')
    expect(max).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(max).toHaveTextContent(/^Le plus de panneaux≈ 91 % de la consommation20 panneaux · 14,20 kWc$/))
    expect(mocks.couverture).toHaveBeenCalledWith(7, 14.2)
  })

  it('L93J (ACAL1917) — choisir l’autre carte ne fait pas disparaître la part du « Plus de panneaux » pendant sa relecture', async () => {
    const simulee = { ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'), simule: true, simulation_perimee: false }
    simulee.pose = { ...simulee.pose, total_modules: 20, kwc: 14.2 }
    monterPoseEnregistree({ chiffrage: chiffrage(14.2, 77), resultat: simulee, ...parts })
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent(/≈ \d+ % de la consommation/))
    const dite = max.textContent.match(/≈ \d+ % de la consommation/)[0]
    oublierLecturesServies()
    mocks.couverture.mockReturnValue(new Promise(() => {})) // la relecture n'a pas encore répondu
    act(() => {
      const besoin = document.getElementById('rp9-need-input')
      delete besoin.dataset.lePlus
      besoin.value = '12'
      document.getElementById('rp9-reco-panels').textContent = '12 × 710 W'
      document.getElementById('rp9-reco-kwc').textContent = '8,52 kWc'
      publierPoseModifiee(7, true) // la scène diffère du document : la part ne vient plus de la simulation de la pose
    })
    await waitFor(() => expect(max).toHaveAttribute('aria-pressed', 'false'))
    expect(max).toHaveTextContent(dite)
    expect(max).not.toHaveTextContent('lecture en cours')
    act(() => publierPoseModifiee(7, false))
  })

  it('L93K-1917 — pose pas encore enregistrée : la bande dit la part de SA carte et reste sur une rangée', async () => {
    const simulee = { ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple'), simule: true, simulation_perimee: false }
    simulee.pose = { ...simulee.pose, total_modules: 12, kwc: 8.52 }
    simulee.autoconsommation = { ...simulee.autoconsommation, taux_source: 'autre_installation', taux_couverture: 0.474 }
    publierPoseModifiee(7, true)
    monterPoseEnregistree({ chiffrage: chiffrage(8.52, 77), resultat: simulee, pose: { cover: '—', prod: '<span>enregistrez pour recalculer</span>' }, ...parts })
    document.getElementById('faux-constructeur').insertAdjacentHTML('beforeend', '<p id="rp9-reco-non-raccordes">8 panneaux posés ne sont raccordés à aucune chaîne.</p>')
    const bande = within(document.getElementById('faux-noeud-carte')).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-max')).toHaveTextContent('≈ 91 % de la consommation'))
    await waitFor(() => expect(bande).toHaveTextContent(/De la consommation≈ 91 %/))
    expect(bande).not.toHaveTextContent('pas pour cette pose')
    expect(bande).toHaveTextContent('enregistrez pour recalculer')
    expect(bande.querySelector('.cal-pan-puce-phrase')).toBeNull()
    act(() => publierPoseModifiee(7, false))
  })

  it('L93J-3 — carte déjà choisie, toit pas encore chargé : elle ne dit pas « dès que cette carte est choisie »', async () => {
    monterPoseEnregistree({ chiffrage: chiffrage(14.2, 77), pose: { panneaux: '—', kwc: '—', tiennent: '' }, materiel: { module: { designation: 'Module 710 W', produit_id: 3 }, modules_par_pan: [] }, ...parts })
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('Le toit enregistré se charge encore : ce chiffre suit.'))
  })

  it('ACAL1514 — part servie à la taille de la carte : jamais la part de la conception ni « à recalculer »', async () => {
    monterPoseEnregistree({ chiffrage: chiffrage(8.52, 77), ...parts })
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(facture).toHaveTextContent('≈ 63 % de la consommation'))
    await waitFor(() => expect(max).toHaveTextContent('≈ 91 % de la consommation'))
    for (const carte of [facture, max]) {
      expect(carte).not.toHaveTextContent('77 %') // `chiffrage.couverture_pct` (la conception) n'est la part d'aucune carte
      expect(carte).not.toHaveTextContent('à recalculer')
    }
  })
})

/* X1 (cloud4) — « au prochain enregistrement » restait après enregistrement ET réouverture : la simulation attendait une
   donnée (mode météo). La bande dit la condition SERVIE, la même que les cartes et l'étape Résultats. */
describe('X1 — production de la bande quand la simulation attend', () => {
  afterEach(nettoyerPose)
  const prod = '<span aria-hidden="true">—</span><span>production au prochain enregistrement</span>' // `peindreTotalProduction`
  const motif = 'Choisissez le mode météo : année type ou plusieurs années'
  const servi = (simulation_automatique) => ({ ...exempleContrat('calepinage', 'calepinage_resultat', 'exemple_vide'), simulation_automatique })
  const bande = () => within(document.getElementById('faux-noeud-carte')).getByTestId('cal-sur-carte-resume')

  it.each([
    ['une donnée manque', { en_cours: false, manquants: [{ champ: 'meteo.mode', motif, cible: null }] }, 'simulation en attente',
      `Production non calculée : la simulation attend ceci — ${motif}`],
    ['la simulation tourne', { en_cours: true, manquants: [] }, 'simulation en cours',
      'Production en attente de la simulation en cours : elle s’affiche à sa fin.'],
  ])('%s : la condition vraie, jamais « au prochain enregistrement »', async (_cas, auto, court, phrase) => {
    monterPoseEnregistree({ pose: { prod }, resultat: servi(auto) })
    await waitFor(() => expect(bande()).toHaveTextContent(court))
    expect(bande()).toHaveTextContent(phrase)
    expect(bande()).not.toHaveTextContent('au prochain enregistrement')
  })
})

/* ACAL1829 — les bornes de la légende d'ensoleillement : l'accès solaire par module DÉJÀ calculé et enregistré
   (`zones[].geometry.solarAccess.values`, 0–1, aligné sur `geometry.panels`), lu sur le document du constructeur.
   Reprise B1 : la borne dit l'ACCÈS SOLAIRE (0,6 = 60 % de soleil, pas « 60 % ombragé »).
   ACAL2088 (rejeux d'ACAL1408 / ACAL1515 : « la teinte d'un panneau n'était pas celle de la légende », « selon la rampe
   de la légende ») : la carte étale la teinte du moins au plus ensoleillé, donc le panneau le plus bas porte la couleur
   de 0 et le plus haut celle de 1 ; le dégradé est la rampe entière, ses bouts chiffrés (`couleurAccesActive`, une seule
   source). Sans valeurs (ou non alignées sur la pose) : les mots seuls. */
describe('ACAL1829 — bornes chiffrées de la légende d’ensoleillement', () => {
  afterEach(nettoyerPose)
  const document_ = (zones) => ({ serializeLayout: () => ({ zones }) })
  const bornes = () => document.querySelector('.cal-pan-legende-bornes')
  const rgb = (a) => {
    const c = couleurAccesActive(a)
    return `rgb(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)})`
  }

  it('ACAL1829 — accès par module servi : « accès solaire 60 % » / « plein soleil 100 % », rampe entière sous ses bornes', async () => {
    monterPoseEnregistree({ carte: true, builderApi: document_([
      { geometry: { panels: [{}, {}, {}], solarAccess: { values: [0.85, 0.6, 1] } } },
      { geometry: { panels: [{}], solarAccess: { values: [0.2, 0.3] } } }, // non alignée sur la pose : ignorée
    ]) })
    await waitFor(() => expect(bornes()).toHaveTextContent('accès solaire 60 %'))
    expect(bornes()).toHaveTextContent('plein soleil 100 %')
    expect(bornes()).not.toHaveTextContent('ombragé')
    expect(bornes()).not.toHaveTextContent('20 %')
    const fond = document.querySelector('.cal-pan-degrade').style.background
    expect(fond).toMatch(new RegExp(`^linear-gradient\\(90deg, ${rgb(0).replace(/[()]/g, '\\$&')} 0%`))
    expect(fond).toMatch(new RegExp(`${rgb(1).replace(/[()]/g, '\\$&')} 100%\\)$`))
  })

  it('ACAL1829 — accès le plus fort servi sous 100 % : la borne droite le dit, sous la couleur du plus ensoleillé', async () => {
    monterPoseEnregistree({ carte: true, builderApi: document_([
      { geometry: { panels: [{}, {}], solarAccess: { values: [0.4, 0.9] } } },
    ]) })
    await waitFor(() => expect(bornes()).toHaveTextContent('accès solaire 40 %accès solaire 90 %'))
    expect(document.querySelector('.cal-pan-degrade').style.background).toMatch(new RegExp(`${rgb(1).replace(/[()]/g, '\\$&')} 100%\\)$`))
  })

  it('légende chiffrée par l’accès le plus bas servi (étendue étroite : rampe entière)', async () => {
    monterPoseEnregistree({ carte: true, builderApi: document_([
      { geometry: { panels: [{}, {}, {}], solarAccess: { values: [0.95, 0.97, 0.98] } } },
    ]) })
    await waitFor(() => expect(bornes()).toHaveTextContent('accès solaire 95 %accès solaire 98 %'))
    expect(document.querySelector('.cal-pan-degrade').style.background).toContain(`${rgb(1)} 100%`)
  })

  it('ACAL1829 — sans accès par module : les mots seuls, aucun chiffre', async () => {
    monterPoseEnregistree({ carte: true, builderApi: document_([{ geometry: { panels: [{}, {}] } }]) })
    await waitFor(() => expect(bornes()).toHaveTextContent('OmbragéPlein soleil'))
    expect(bornes().textContent).not.toMatch(/\d/)
  })
})

/* Lot 64 — ordre et mentions de l’étape Panneaux (maquette v2), sur les seuls contrôles `rp9-*` que ces deux règles lisent. */
let racineV2
let carteV2
function rendreMaquette({ mention = '', alerte = '' } = {}) {
  racineV2.innerHTML = `
    <input id="rp9-need-input" value="12"><p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p>
    <button data-orient="auto" aria-pressed="true">auto</button>
    <select id="rp9-pan-module-select"><option value="produit-1" selected>Jinko Tiger Neo 580 Wc</option></select>
    <span id="rp9-pan-module-mention">${mention}</span><span id="rp9-pan-module-erreur" hidden></span>
    <div id="rp9-solar-access">${alerte}</div>`
  return render(
    <MemoryRouter>
      <ContexteCoque.Provider value={{ noeuds: { surCarte: carteV2 }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} />
      </ContexteCoque.Provider>
    </MemoryRouter>)
}

describe('étape Panneaux — maquette v2 (lot 64)', () => {
  beforeEach(() => {
    for (const lire of Object.values(mocks)) lire.mockResolvedValue({ data: {} })
    racineV2 = document.body.appendChild(document.createElement('div'))
    carteV2 = document.body.appendChild(document.createElement('div'))
  })
  afterEach(() => { cleanup(); racineV2.remove(); carteV2.remove(); oublierLecturesServies() })

  // ACAL1829 — « Module posé : X. » ne redit pas le nom de la carte juste au-dessus ; les autres mentions restent dites.
  it.each([
    ['un seul modèle, celui de la carte', 'Module posé : Jinko Tiger Neo 580 Wc.', false],
    ['plusieurs modèles', 'Plusieurs modèles posés : Jinko Tiger Neo 580 Wc ; Trina 600 Wc.', true],
    ['autre modèle que la carte', 'Module posé : Trina 600 Wc.', true],
  ])('mention du module : %s', (_cas, texte, dite) => {
    rendreMaquette({ mention: texte })
    const bloc = screen.getByTestId('cal-panneaux-module')
    expect(bloc.querySelector('.cal-pan-module-nom')).toHaveTextContent('Jinko Tiger Neo 580 Wc')
    expect(bloc.textContent.includes(texte)).toBe(dite)
  })

  // ACAL1296 / ACAL1829 — plus bas, l'alerte tombe sous le pli du panneau à 1440 × 900.
  it('alerte d’ombrage : juste après « Sens de pose », avant « Personnaliser la disposition »', () => {
    rendreMaquette({ alerte: '<div>Proposition — retirer les <span class="fig">2</span> module(s) dont l’accès solaire est sous 80 % (seuil de votre société)</div><button id="rp9-solar-access-apply">Retirer ces modules</button>' })
    const alerte = screen.getByTestId('cal-panneaux-ombre')
    expect(screen.getByTestId('cal-panneaux-sens-pose').closest('section').nextElementSibling).toBe(alerte)
    expect(alerte.compareDocumentPosition(screen.getByText('Personnaliser la disposition')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
