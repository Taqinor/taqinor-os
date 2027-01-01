/* Nouveau fichier car : écran neuf (EtapePanneaux.jsx, maquettes Panneaux et Tablette), aucun module de test voisin.
   Le script du toit ne tourne pas sous vitest : on pose dans le document les contrôles `rp9-*` qu'il écrit
   (mêmes ids, mêmes éléments) et l'on prouve ce que React rend — structure, ordre, libellés mot pour mot,
   hooks — et que chaque geste part au VRAI contrôle ; les replis honnêtes (sans facture, sans avis d'ombrage). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, renderHook, screen, cleanup, within, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../../../../hooks/useHasPermission', async (vrai) => ({ ...(await vrai()), useHasPermission: () => true, useIsAdmin: () => true, useIsAdminOrResponsable: () => true }))
vi.mock('../../../../../api/calepinageApi', () => ({
  default: { calepinages: {
    designContext: vi.fn(), cibleFactures: vi.fn(), modulesDisponibles: vi.fn(), entreeElectrique: vi.fn(), resultat: vi.fn(),
    explications: vi.fn(), couverture: vi.fn(), // ACAL1728 — le registre des « ? » ; ACAL1917 — la part à une taille
  } },
}))

import { MODULE_PAR_DEFAUT_ATELIER } from '@roofpro/moduleSelect'
import { choisirPaletteAcces } from '@rooflib/shadingEngine'
import calepinageApi from '../../../../../api/calepinageApi'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { exempleContrat, fichierContrat, reponseContrat } from '../../../../../test/fixtures/contractSamples'
import { ContexteCoque } from '../contexteCoque'
import { sousTitrePose } from '../projet'
import EtapePanneaux from './EtapePanneaux'
import { ConfirmProvider } from '../../../../../providers/ConfirmProvider'
import { lireConstructeur, oublierOmbresGardees, usePoseVivante } from './panneaux/constructeur'
import { jourMois, ligneModule } from './panneaux/formats'
import { lireServi, oublierLecturesServies } from './panneaux/lectures'
import { partSelonLaSimulation } from './panneaux/sources'
import { INTERVALLE_SIMULATION_MS, PHRASE_SIMULATION_NON_SUIVIE, ecouterResultat, publierPoseModifiee, useSimulationEtDuree } from '../../simulationFraiche' // Lot 23 / O-2, O-7
import { kwh } from '../../../production/ResultatHeros.helpers'

// ACAL1728 — le registre SERVI des « ? » (`data/explications.json`, lu comme `explications.garde.test.js`).
const REGISTRE = JSON.parse(readFileSync(
  join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees

const CATALOGUE = [
  { module: { id: 'produit-1', libelle: 'Jinko Tiger Neo 580 Wc', pmaxWc: 580, longueurMm: 2278, largeurMm: 1134 },
    selectionnable: true, motif: null },
  { module: { id: 'produit-2', libelle: 'Trina 600 Wc', pmaxWc: null, longueurMm: null, largeurMm: null },
    selectionnable: false, motif: 'la puissance crête (Wc) est absente de la fiche' },
]

/** Le DOM que le script écrit (ids `rp9-*`), tel que BuilderToit / InspecteurBuilder / zones.ts le rendent. */
function monterConstructeur(o = {}) {
  const c = {
    besoin: '12', besoinDesactive: false, note: '', panneaux: '12 × 580 W', kwc: '6,96 kWc',
    prod: '11 480 kWh/an', cover: '82 %', orient: 'auto', ombre: null, heure: '15', date: '2028-12-21',
    saison: 'winter', ...o,
  }
  const racine = document.createElement('div')
  racine.id = 'faux-constructeur'
  racine.innerHTML = `
    <input id="rp9-need-input" value="${c.besoin}" ${c.besoinDesactive ? 'disabled' : ''} ${c.lePlus ? 'data-le-plus="1"' : ''}>
    <p id="rp9-need-note" ${c.tiennent ? `data-tiennent="${c.tiennent}"` : ''}>${c.note}</p>
    <p id="rp9-reco-panels">${c.panneaux}</p><p id="rp9-reco-kwc">${c.kwc}</p>
    <p id="rp9-reco-prod">${c.prod}</p><p id="rp9-reco-cover">${c.cover}</p>
    ${c.tailles ? `<p id="rp9-reco-tailles">${c.tailles}</p>` : ''}
    ${c.nonRaccordes ? `<p id="rp9-reco-non-raccordes">${c.nonRaccordes}</p>` : ''}
    ${['auto', 'portrait', 'landscape'].map((v) => `<button data-orient="${v}" aria-pressed="${v === c.orient}">${v}</button>`).join('')}
    <select id="rp9-pan-module-select">
      <option value="">Module par défaut de l'atelier</option>
      <option value="produit-1">Jinko Tiger Neo 580 Wc</option>
      <option value="produit-2" disabled>Trina 600 Wc — la puissance crête (Wc) est absente de la fiche</option>
    </select>
    <span id="rp9-pan-module-mention">module de départ, à confirmer</span>
    <span id="rp9-pan-module-erreur" hidden></span>
    <input id="rp9-sun-hour" type="range" min="6" max="${c.heureMax ?? 18}" value="${c.heure}">
    <input id="rp9-sun-date" type="date" value="${c.date}">
    <button data-sun-season="winter" aria-pressed="${c.saison === 'winter'}">w</button>
    <button data-sun-season="summer" aria-pressed="${c.saison === 'summer'}">s</button>
    <button id="rp9-sun-play-day" aria-pressed="false">play</button>
    <button id="rp9-heatmap-toggle" aria-pressed="${c.carte ? 'true' : 'false'}">carte</button>
    <div id="rp9-solar-access"${c.ombre ? ` data-ombre-cle="z1|12|${c.ombre}"` : ''}>${c.ombre ? `<div>Proposition — retirer les <span class="fig">${c.ombre}</span> module(s) dont l’accès solaire est sous 80 % (seuil de votre société)</div><button id="rp9-solar-access-apply">Retirer ces modules</button>` : ''}</div>`
  document.body.appendChild(racine)
  const espion = (sel, evt = 'click') => {
    const fn = vi.fn()
    racine.querySelector(sel).addEventListener(evt, fn)
    return fn
  }
  return { racine, espion }
}

let noeudCarte
function rendre(props = {}, { confirmation = false } = {}) {
  noeudCarte = document.createElement('div')
  document.body.appendChild(noeudCarte)
  const arbre = (
    <MemoryRouter>
      <ContexteCoque.Provider value={{ noeuds: { surCarte: noeudCarte }, prendrePied: () => () => {} }}>
        <EtapePanneaux calepinageId={7} {...props} />
      </ContexteCoque.Provider>
    </MemoryRouter>
  )
  // ACAL2091 — le cadre de confirmation de l'application (monté à la racine) quand le test le lit.
  return render(confirmation ? <ConfirmProvider>{arbre}</ConfirmProvider> : arbre)
}
const ouvrirDisposition = () => { fireEvent.click(screen.getByText('Personnaliser la disposition')); return screen.getByTestId('cal-panneaux-disposition') } // lot 42

/** Les réponses servies : design-context (lead), taille des factures (H3 : `cible-factures/`, lue à part), catalogue,
    entrée électrique, résultat. */
function servir({
  cible = { panneaux: 12, kwc: 6.96, module_wc: 580 }, motif = '',
  materiel = { module: null, modules_par_pan: [] }, resultat = { simule: false },
} = {}) {
  calepinageApi.calepinages.designContext.mockResolvedValue({
    data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif } },
  })
  calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: cible } })
  calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: CATALOGUE } })
  calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { materiel } })
  // Lot 24 — `vi.clearAllMocks` ne vide PAS la file des `...Once` : un `mockRejectedValueOnce` non consommé fuirait dans le test suivant.
  calepinageApi.calepinages.resultat.mockReset()
  calepinageApi.calepinages.resultat.mockResolvedValue({ data: resultat })
  calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: REGISTRE } })
}

beforeEach(() => servir())
const avancer = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
// R26-1 — la conception du lead en file à l'ouverture (contrat `exemple_en_cours`) : l'étape rendue le dit. Minuteurs
// simulés, rendus réels par `afterEach`. Rend la note « Calcul en cours ».
async function rendreEnFile(props = {}, options = {}) {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  calepinageApi.calepinages.cibleFactures.mockResolvedValue(reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple_en_cours'))
  rendre(props, options)
  return screen.findByText(/Calcul en cours — cette page se met à jour toute seule/)
}
// La conception calculée (6 × 715 W) servie à la relecture de 3 s.
async function calculeeA3s() {
  calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
    cible_factures: { panneaux: 6, kwc: 4.29, module_wc: 715 }, refus: '', calcul_en_cours: false } })
  await avancer(3000); vi.useRealTimers()
}
/** La puce de la carte une fois le résultat servi lu. */
async function puceAvec(resultat) {
  servir({ resultat })
  monterConstructeur()
  rendre()
  await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
  return within(noeudCarte).getByTestId('cal-sur-carte-resume')
}
afterEach(() => {
  oublierOmbresGardees() // ACAL1296 — « Garder » vaut pour la session : chaque test en ouvre une
  cleanup()
  document.getElementById('faux-constructeur')?.remove()
  noeudCarte?.remove()
  vi.clearAllMocks()
  oublierLecturesServies()
  vi.useRealTimers()
})

describe('formats', () => {
  it('ligne du modèle : puissance et cotes servies, jamais une valeur supposée', () => {
    expect(ligneModule(CATALOGUE[0].module)).toBe('580 Wc · 2,28 × 1,13 m')
    expect(ligneModule(CATALOGUE[1].module)).toBe('')
  })
  it('jour et mois du champ date du constructeur', () => {
    expect(jourMois('2028-12-21')).toBe('21 décembre')
    expect(jourMois('')).toBe('')
  })
})

/* Item 14 (T4-U1-023) — l'étape Panneaux n'avait « aucune carte d'avis d'ombrage » sur un toit qui porte une cheminée
   et un voisin haut : la phrase servie (`parcours.manque`, code `ombres_non_mesurees`) y est dite. */
describe('étape Panneaux — ombres posées mais pas encore comptées (T4-U1-023)', () => {
  it('la carte dit la phrase servie, sans bouton « Retirer »', async () => {
    monterConstructeur()
    servir()
    const message = 'Ce toit porte 1 obstacle et 1 objet voisin qui font de l’ombre, mais cette ombre n’est pas encore comptée sur les panneaux posés : ouvrez le calcul des ombres du toit, puis enregistrez et relancez la simulation.'
    rendre({ parcours: { manque: [{ code: 'ombres_non_mesurees', etape: 'resultats', gravite: 'a_regler', nombre: 1, message,
      cible: { onglet: 'production', champ: '' } }] } })
    const carte = await screen.findByTestId('cal-panneaux-ombres-non-comptees')
    expect(carte).toHaveTextContent('Ombres à compter')
    expect(carte).toHaveTextContent(message)
    expect(within(carte).queryByRole('button', { name: /Retirer/ })).toBeNull()
  })
})

describe('étape Panneaux — panneau de droite', () => {
  it('rend les blocs de la maquette dans l’ordre, libellés mot pour mot', async () => {
    monterConstructeur()
    document.getElementById('rp9-pan-module-select').value = 'produit-1' // le modèle posé sur le pan
    rendre()
    const titres = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titres).toEqual(['Combien de panneaux ?', 'Sens de pose'])
    expect(screen.getByText('Panneau')).toBeInTheDocument()
    const ordre = ['Panneau', 'Combien de panneaux ?', 'Sens de pose']
      .map((t) => screen.getByText(t).compareDocumentPosition(screen.getByText('Sens de pose')))
    expect(ordre[0] & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(await screen.findByText('Recommandé')).toBeInTheDocument() // la facture servie est lue
    for (const libelle of ['Couvrir la facture', 'Le plus de panneaux', 'Portrait', 'Paysage', 'Au mieux']) {
      expect(screen.getByText(libelle)).toBeInTheDocument()
    }
    // pas de second bouton d'étape (le pied « Raccorder les panneaux → » est celui de la coque) ni d'« En stock »
    expect(screen.queryByText(/Raccorder/)).toBeNull()
    expect(document.body).not.toHaveTextContent('En stock')
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-module')).toHaveTextContent('580 Wc · 2,28 × 1,13 m'))
  })

  it('ACAL2159 — aucun pan sélectionné : le sélecteur reste visible, désactivé, et dit de sélectionner un pan', async () => {
    monterConstructeur()
    // `zones.ts::syncModulePicker` cache le sélecteur du script tant qu'aucun pan n'est actif.
    document.getElementById('faux-constructeur').insertAdjacentHTML('beforeend', '<div id="rp9-pan-module" hidden></div>')
    rendre()
    const carte = screen.getByTestId('cal-panneaux-module')
    expect(within(carte).getByRole('button', { name: /Modèle des panneaux posés non choisi/ })).toBeDisabled()
    expect(within(carte).getByText('Sélectionnez un pan sur la carte pour choisir son module.')).toBeInTheDocument()
    expect(carte.querySelector('[data-zone="aucun-module"]')).toBeNull()
    // Un pan sélectionné : à la relecture suivante du constructeur, le sélecteur s'ouvre, la phrase s'éteint.
    document.getElementById('rp9-pan-module').hidden = false
    await waitFor(() => expect(within(carte).getByRole('button', { name: /Modèle des panneaux posés non choisi/ })).toBeEnabled())
    expect(within(carte).queryByText('Sélectionnez un pan sur la carte pour choisir son module.')).toBeNull()
  })

  it('carte du modèle : le choix part au vrai sélecteur (comme le sélecteur du pan)', async () => {
    const { espion } = monterConstructeur()
    const surChange = espion('#rp9-pan-module-select', 'change')
    rendre()
    const carte = screen.getByTestId('cal-panneaux-module')
    expect(within(carte).getByText('module de départ, à confirmer')).toBeInTheDocument()
    fireEvent.click(within(carte).getByRole('button', { name: /Modèle des panneaux posés non choisi/ }))
    const options = within(carte).getAllByRole('option')
    expect(options).toHaveLength(3)
    // la fiche incomplète reste visible, grisée, avec son motif servi
    await waitFor(() => expect(options[2]).toHaveTextContent('la puissance crête (Wc) est absente de la fiche'))
    expect(within(options[2]).getByRole('button')).toBeDisabled()
    fireEvent.click(within(options[1]).getByRole('button'))
    expect(document.getElementById('rp9-pan-module-select').value).toBe('produit-1')
    expect(surChange).toHaveBeenCalledTimes(1)
  })

  it('D-ACAL-71 / ACAL1298 — le menu ET la carte du modèle choisi disent « En stock » quand c’est servi, rien sinon', async () => {
    monterConstructeur().racine.querySelector('#rp9-pan-module-select').value = 'produit-1'
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({
      data: { modules: [{ ...CATALOGUE[0], en_stock: true }, { ...CATALOGUE[1], en_stock: null }] },
    })
    rendre()
    const carte = screen.getByTestId('cal-panneaux-module')
    fireEvent.click(await waitFor(() => (expect(carte.querySelector('#cal-pan-module [data-en-stock]')).toHaveTextContent('En stock · 580 Wc · 2,28 × 1,13 m'), carte.querySelector('#cal-pan-module'))))
    await waitFor(() => expect(within(carte).getAllByRole('option')[1]).toHaveTextContent('En stock · 580 Wc · 2,28 × 1,13 m'))
    expect(within(carte).getAllByRole('option')[2]).not.toHaveTextContent(/stock/i)
  })

  it('D-ACAL-169 — le panneau par défaut de la société porte la pastille « Par défaut », les autres modèles aucune', async () => {
    monterConstructeur()
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({
      data: { modules: [{ ...CATALOGUE[0], par_defaut: true }, CATALOGUE[1]] },
    })
    rendre()
    const carte = screen.getByTestId('cal-panneaux-module')
    fireEvent.click(within(carte).getByRole('button', { name: /Modèle des panneaux posés non choisi/ }))
    await waitFor(() => expect(within(within(carte).getAllByRole('option')[1]).getByTestId('cal-pan-par-defaut')).toHaveTextContent('Par défaut'))
    expect(within(carte).getAllByTestId('cal-pan-par-defaut')).toHaveLength(1)
    expect(within(carte).getAllByRole('option')[2]).not.toHaveTextContent('Par défaut')
  })

  it('D-ACAL-169 (rejeu 2) — un pan neuf ne part pas du panneau par défaut : la carte dit pourquoi, la phrase SERVIE telle quelle', async () => {
    monterConstructeur()
    const servi = exempleContrat('calepinage', 'calepinage_modules_disponibles', 'exemple_conception_hors_panneau_par_defaut')
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: servi })
    rendre()
    const zone = () => document.querySelector('[data-zone="depart-hors-defaut"]')
    await waitFor(() => expect(zone()?.textContent).toBe(servi.module_de_depart.explication))
    // ACAL1835 — dite SOUS les cartes de taille, jamais entre le choix du panneau et elles.
    expect(screen.getByTestId('cal-panneaux-option-max').compareDocumentPosition(zone()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); cleanup(); vi.stubGlobal('matchMedia', (q) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} })); try { rendre(); expect(zone()).toBeNull(); fireEvent.click(screen.getByText('Plus : sens de pose, disposition, chiffres')); await waitFor(() => expect([zone()?.textContent, !!zone()?.closest('[data-testid="cal-panneaux-disposition"]')]).toEqual([servi.module_de_depart.explication, true])) } finally { vi.unstubAllGlobals() } // L93K (ACAL1835) : tablette, dans « Plus »
  })

  it('D-ACAL-169 (rejeu 2) — le départ est le panneau par défaut (explication nulle) : aucune ligne', async () => {
    monterConstructeur()
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue(
      reponseContrat('calepinage', 'calepinage_modules_disponibles', 'exemple_avec_panneau_par_defaut'))
    rendre()
    expect(screen.getByTestId('cal-panneaux-module')).toBeInTheDocument()
    await waitFor(() => expect(calepinageApi.calepinages.modulesDisponibles).toHaveBeenCalled())
    expect(document.querySelector('[data-zone="depart-hors-defaut"]')).toBeNull()
  })

  it('lane E9 (T4-X2-001) — module de 710 W pour une conception de 8 × 550 W : la carte dit la puissance et le compte servi, la pose reçoit 6', async () => {
    monterConstructeur({ besoin: '12' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const catalogue = [{ ...CATALOGUE[0], module: { ...CATALOGUE[0].module, libelle: 'Module 710 Wc', pmaxWc: 710 } }]
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      modules: catalogue, panneaux_selon_watt: { 710: 6, 715: 6 }, kwc_selon_watt: { 710: 4.26, 715: 4.29 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 8, kwc: 4.4, module_wc: 550 }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    // T4-X8-011 — UN compte et UN kWc qui vont ensemble (6 × 710 W = 4,26 kWc, les deux SERVIS), puis la conception
    // dite dans une seconde phrase complète — jamais « 4,40 kWc — 6 panneaux de 710 W ».
    await waitFor(() => expect(facture.querySelector('.cal-pan-option-ligne')).toHaveTextContent('6 panneaux de 710 W · 4,26 kWc'))
    expect(facture.querySelector('[data-zone="conception-du-lead"]'))
      .toHaveTextContent('D’après les factures du lead : 8 panneaux de 550 W, 4,4 kWc.')
    expect(facture).not.toHaveTextContent('4,40 kWc —')
    fireEvent.click(facture)
    expect(document.getElementById('rp9-need-input').value).toBe('6')
  })

  /* D-ACAL-110 (rejeu R5B, 26/11) — conception 7 × 710 W = 4,97 kWc, module 715 W choisi : la carte disait « 7 panneaux de
     715 W · 5 kWc » et « La conception du lead compte 7 panneaux de 710 W, 4,97 kWc. » sans dire que le panneau (ou le
     nombre) n'est pas celui de la conception. Une phrase simple, aux valeurs SERVIES (`panneaux_selon_watt`). */
  it.each([
    [715, { 715: 7 }, { 715: 5.0 }, 'Ce panneau de 715 W n’est pas celui de la conception du lead ; le nombre de panneaux reste 7.'],
    [550, { 550: 9 }, { 550: 4.95 }, 'Ce panneau de 550 W n’est pas celui de la conception du lead : il en faut 9 au lieu de 7.'],
  ])('D-ACAL-110 — module de %s W : la phrase dit que le panneau diffère et ce que devient le nombre', async (wc, table, tableKwc, attendu) => {
    monterConstructeur({ besoin: '7' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const catalogue = [{ ...CATALOGUE[0], module: { ...CATALOGUE[0].module, libelle: `Module ${wc} Wc`, pmaxWc: wc } }]
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      modules: catalogue, panneaux_selon_watt: table, kwc_selon_watt: tableKwc } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 7, kwc: 4.97, module_wc: 710 }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture.querySelector('[data-zone="conception-du-lead"]')).toHaveTextContent(attendu))
    expect(facture.querySelector('[data-zone="conception-du-lead"]'))
      .toHaveTextContent('D’après les factures du lead : 7 panneaux de 710 W, 4,97 kWc.')
  })

  /* Lot 22 reprise (ACAL1900, critique R75) — pose de 16 × 710 W enregistrée : la conception relancée compte 16, mais la
     cible servie (`cible_factures`) reste la taille des FACTURES (8 × 710 W, 5,68 kWc). Module de 500 W choisi : la phrase
     disait « La conception du lead compte 8 panneaux de 710 W, 5,68 kWc », fausse (la conception en compte 16). Elle dit
     ce que le nombre EST : la taille d’après les factures du lead. */
  it('ACAL1900 — après une pose enregistrée, la phrase dit la taille des factures, jamais « la conception du lead compte »', async () => {
    monterConstructeur({ besoin: '16' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const catalogue = [{ ...CATALOGUE[0], module: { ...CATALOGUE[0].module, libelle: 'Module 500 Wc', pmaxWc: 500 } }]
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      modules: catalogue, panneaux_selon_watt: { 500: 11 }, kwc_selon_watt: { 500: 5.5 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 8, kwc: 5.68, module_wc: 710 }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    const phrase = () => facture.querySelector('[data-zone="conception-du-lead"]')
    await waitFor(() => expect(phrase()).toHaveTextContent(
      'Ce panneau de 500 W n’est pas celui de la conception du lead : il en faut 11 au lieu de 8. D’après les factures du lead : 8 panneaux de 710 W, 5,68 kWc.'))
    expect(document.body).not.toHaveTextContent('La conception du lead compte')
  })

  /* Lot 22 (R51 D1) — « Ce panneau de 715 W n'est pas celui de la conception … 3 panneaux de 717 W » : le serveur servait
     un watt recalculé depuis le kWc ARRONDI. Le watt servi est le watt réel du module de la conception ; sans lui
     (`module_wc` nul), l'écran ne compare à aucun chiffre et ne dit rien d'un écart. */
  it.each([
    ['même module que la conception (715 W)', 715],
    ['watt de la conception non servi (nul)', null],
  ])('lot 22 — %s : aucune phrase « n’est pas celui de la conception »', async (_nom, moduleWc) => {
    monterConstructeur({ besoin: '3' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const catalogue = [{ ...CATALOGUE[0], module: { ...CATALOGUE[0].module, libelle: 'Module 715 Wc', pmaxWc: 715 } }]
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      modules: catalogue, panneaux_selon_watt: { 715: 3 }, kwc_selon_watt: { 715: 2.15 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 3, kwc: 2.15, module_wc: moduleWc }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toBeInTheDocument())
    await waitFor(() => expect(calepinageApi.calepinages.cibleFactures).toHaveBeenCalled())
    expect(document.body).not.toHaveTextContent('n’est pas celui de la conception')
    expect(document.body).not.toHaveTextContent('717')
  })

  it('lane E9 (T4-X2-001) — module absent de la table servie : la puissance seule, aucun compte, rien à poser', async () => {
    monterConstructeur({ besoin: '12' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const catalogue = [{ ...CATALOGUE[0], module: { ...CATALOGUE[0].module, pmaxWc: 710 } }]
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: catalogue, panneaux_selon_watt: {} } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 8, kwc: 4.4, module_wc: 550 }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture.querySelector('[data-zone="conception-du-lead"]'))
      .toHaveTextContent('D’après les factures du lead : 8 panneaux de 550 W, 4,4 kWc.'))
    expect(facture.querySelector('.cal-pan-option-ligne')).toBeNull() // aucun compte servi pour 710 W : aucun compte dit
    expect(facture).toBeDisabled()
  })

  it('T4-X8-011 — module choisi dont la fiche n’est pas (encore) lue : la puissance POSÉE par le constructeur compte, jamais « 7 panneaux » de 550 W sous un module de 710 W', async () => {
    monterConstructeur({ besoin: '5', panneaux: '5 × 710 W', kwc: '3,55 kWc' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    // le catalogue servi ne porte pas (encore) la fiche du module choisi
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      modules: [], panneaux_selon_watt: { 710: 5 }, kwc_selon_watt: { 710: 3.55 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 7, kwc: 3.85, module_wc: 550 }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture.querySelector('.cal-pan-option-ligne')).toHaveTextContent('5 panneaux de 710 W · 3,55 kWc'))
    expect(facture.querySelector('[data-zone="conception-du-lead"]'))
      .toHaveTextContent('D’après les factures du lead : 7 panneaux de 550 W, 3,85 kWc.')
    expect(facture).not.toHaveTextContent('7 panneaux · 3,85 kWc')
    expect(facture).toHaveAttribute('aria-pressed', 'true') // le besoin posé (5) EST la cible du module : carte choisie
  })

  it('T4-X8-011 — même module que la conception : une ligne, son compte et son kWc, aucune seconde phrase', async () => {
    monterConstructeur()
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 6,96 kWc · Factures du lead'))
    // ACAL1829 — la source sort de la ligne dessinée (carte à 78 px) et reste lue ; la part s'abrège à l'œil seulement.
    expect([facture.querySelector('[data-zone="conception-du-lead"]'), within(facture).getByText('Factures du lead').className]).toEqual([null, 'sr-only'])
  })

  it('lane E9 — la conception recalculée depuis l’ouverture : la carte « Couvrir la facture » dit pourquoi, jamais en silence', async () => {
    monterConstructeur()
    const raison = 'Recalculé le 25/11 à 10 h 05 : matériel désigné à l’atelier : Module 580 Wc / Onduleur 6 kW'
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: {
      calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif: '' }, cible: { version: 1 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 12, kwc: 6.96, module_wc: 580, version: 2, raison }, refus: '', calcul_en_cours: false } })
    rendre()
    expect(await screen.findByText(`Conception recalculée : ${raison}`)).toHaveAttribute('data-zone', 'conception-recalculee')
    // Même version que celle ouverte : rien n'est dit.
    cleanup()
    oublierLecturesServies()
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 12, kwc: 6.96, module_wc: 580, version: 1, raison }, refus: '', calcul_en_cours: false } })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('12 panneaux'))
    expect(document.querySelector('[data-zone="conception-recalculee"]')).toBeNull()
  })

  it('« Couvrir la facture » = la taille servie des factures (cible_factures), jamais la pose posée (55 panneaux, 809 %)', async () => {
    // Calepinage 5 tel que relevé : cible enregistrée 60, 55 tiennent au module par défaut, 809 %.
    const { espion } = monterConstructeur({
      besoin: '60', panneaux: '55 × 720 W', kwc: '39,60 kWc', prod: '53 856 kWh/an', cover: '809 %',
      note: '60 au devis — seuls 55 tiennent en plein sud (toit ou obstacles).',
    })
    const surInput = espion('#rp9-need-input', 'input')
    calepinageApi.calepinages.couverture.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_cible_factures', 'exemple_couverture') })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('Couvrir la factureRecommandé12 panneaux · 6,96 kWc'))
    expect(facture).not.toHaveTextContent('809')
    expect(facture).not.toHaveTextContent('%') // le pourcentage n'est dit qu'à côté de la taille posée
    expect(facture).toHaveAttribute('aria-pressed', 'false')
    // la pose actuelle = tout ce qui tient (55) : « Le plus de panneaux », sa part SERVIE à son kWc (ACAL1917), jamais lue sur la pose
    const max = screen.getByTestId('cal-panneaux-option-max')
    expect(max).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(max).toHaveTextContent(/^Le plus de panneaux≈ 68 % de la consommation55 panneaux · 39,60 kWc$/))
    expect(max).not.toHaveTextContent('809')
    expect(document.body).not.toHaveTextContent('de la facture')
    fireEvent.click(facture)
    expect(document.getElementById('rp9-need-input').value).toBe('12')
    expect(surInput).toHaveBeenCalledTimes(1)
    // le script a posé 12 panneaux : la carte devient la choisie ; sa part n'est jamais lue sur le script (ACAL1917)
    document.getElementById('rp9-need-note').textContent = 'Il reste de la place sur le toit, laissée libre.'
    document.getElementById('rp9-reco-panels').textContent = '12 × 720 W'
    document.getElementById('rp9-reco-kwc').textContent = '8,64 kWc'
    document.getElementById('rp9-reco-prod').textContent = '9 589 kWh/an'
    document.getElementById('rp9-reco-cover').textContent = '144 %'
    await waitFor(() => expect(facture).toHaveAttribute('aria-pressed', 'true'), { timeout: 3000 })
    expect(facture).toHaveTextContent('12 panneaux · 6,96 kWc · Factures du lead')
    expect(facture).not.toHaveTextContent('144')
    expect(max).toHaveAttribute('aria-pressed', 'false')
    // l'autre carte garde les chiffres lus quand elle était posée
    expect(max).toHaveTextContent('55 panneaux · 39,60 kWc')
    fireEvent.click(max)
    expect(document.getElementById('rp9-need-input').value).toBe('400')
  })

  // ACAL1514 — la note n'a aucun nombre quand la cible tient : la capacité du toit vient du script (data-tiennent).
  it('« Le plus de panneaux » est chiffrée à l’ouverture même si la note ne dit aucun nombre', async () => {
    monterConstructeur({
      besoin: '12', panneaux: '12 × 720 W', kwc: '8,64 kWc', cover: '82 %', tiennent: '27',
      note: 'Il reste de la place sur le toit, laissée libre.',
    })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('27 panneaux · 19,44 kWc'))
  })

  // R82 O7 — la carte « Le plus de panneaux » n'est JAMAIS vide : son chiffre quand il est connu, sinon pourquoi il ne l'est pas.
  it('R82 O7 — « Le plus de panneaux » sans chiffre connu dit pourquoi, en clair, jamais le titre seul', async () => {
    monterConstructeur({ besoin: '12', note: 'Il reste de la place sur le toit, laissée libre.' }) // aucun `tiennent`
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('Le plus de panneaux'))
    await waitFor(() => expect(max).toHaveTextContent('Ce chiffre se connaît dès que cette carte est choisie.'))
    expect(max.querySelector('.cal-pan-option-ligne')).not.toBeNull()
  })

  it('R82 O7 — rien ne tient : la carte « Le plus de panneaux » le dit, sans « 0 panneaux »', async () => {
    monterConstructeur({ besoin: '6', panneaux: '0 × 710 W', kwc: '0,00 kWc', cover: '0 %', tiennent: '0', note: '' })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('Aucun panneau ne tient sur ce toit avec les réglages actuels.'))
    expect(max).not.toHaveTextContent('0 panneau')
  })

  // ACAL1749 (D5) — un contour où AUCUN panneau ne tient (document copié dont le tracé n'est pas sur la carte) : la carte
  // ne dit pas « 0 panneaux · 0,00 kWc » à côté des modules posés comptés en tête, elle dit ce qui ne va pas et où le corriger.
  it('rien ne tient sur le contour : la carte le dit en clair, jamais « 0 panneaux · 0,00 kWc »', async () => {
    monterConstructeur({
      besoin: '6', panneaux: '0 × 710 W', kwc: '0,00 kWc', cover: '0 %', tiennent: '0',
      note: '6 au devis — aucun panneau ne tient (toit ou obstacles).',
    })
    servir({ cible: { panneaux: 6, kwc: 4.26, module_wc: 710 } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    // Lot 22 reprise (critique de 21c61e569) — l'outil de pose n'a établi aucune cause : la carte n'accuse pas le contour,
    // elle dit les réglages qui peuvent en être la cause, sans en désigner un qu'elle ne connaît pas.
    await waitFor(() => expect(facture).toHaveTextContent(
      'Aucun panneau ne tient sur ce toit avec les réglages actuels (retraits, obstacles, taille du module) · 6 cible (Factures du lead)'))
    expect(facture).not.toHaveTextContent('contour')
    expect(facture).not.toHaveTextContent('0 panneaux')
    expect(facture).not.toHaveTextContent('0,00 kWc')
  })

  /* Lot 22 reprise (critique de 21c61e569) — toit plat de 3 × 1,5 m, retrait de rive de 0,80 m : le contour est juste, c'est
     le retrait qui vide le pan. La carte disait « vérifiez ce contour à l’étape Toit » ; elle reprend la cause que l'outil
     de pose a MESURÉE (motifPanVide.ts::causeDuPanVide, écrite dans la note du besoin), jamais le contour. */
  it('rien ne tient à cause du retrait de rive : la carte dit la cause mesurée par l’outil, jamais le contour', async () => {
    monterConstructeur({
      besoin: '6', panneaux: '0 × 710 W', kwc: '0,00 kWc', cover: '0 %', tiennent: '0',
      note: '6 nécessaires — 0 tiennent en plein sud — Aucun module : le retrait de rive (0,8 m de chaque côté) ne laisse que 0 m sur 1,5 m de large. On pose 0.',
    })
    servir({ cible: { panneaux: 6, kwc: 4.26, module_wc: 710 } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent(
      'Aucun panneau ne tient sur ce toit : le retrait de rive (0,8 m de chaque côté) ne laisse que 0 m sur 1,5 m de large · 6 cible (Factures du lead)'))
    expect(facture).not.toHaveTextContent('contour')
  })

  // ACAL1504 — un lead SANS facture (aucune cible) : la carte « Le plus de panneaux » dit, elle aussi, la cause mesurée
  // (le retrait de rive), au lieu de la seule phrase « avec les réglages actuels ».
  it('ACAL1504 — sans cible de facture, « Le plus de panneaux » dit le retrait de rive qui vide le toit', async () => {
    monterConstructeur({
      besoin: '400', panneaux: '0 × 710 W', kwc: '0,00 kWc', cover: '0 %', tiennent: '0',
      note: '400 nécessaires — 0 tiennent en plein sud — Aucun module : le retrait de rive (0,8 m de chaque côté) ne laisse que 0 m sur 1,5 m de large. On pose 0.',
    })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent(
      'Aucun panneau ne tient sur ce toit : le retrait de rive (0,8 m de chaque côté) ne laisse que 0 m sur 1,5 m de large'))
    expect(max).not.toHaveTextContent('avec les réglages actuels')
  })

  // ACAL1504 (reprise) — le cas d'origine : un lead SANS facture, aucune carte choisie (besoin à 0, champ grisé), 0 module tient.
  // L'outil de pose n'écrit alors aucune cause (« Indiquez votre facture… ») : la carte n'affirme pas un diagnostic générique,
  // elle dit où la cause s'affichera.
  it('ACAL1504 — sans facture, carte non choisie, 0 module tient : la carte dit que la cause s’affiche au choix, sans diagnostic inventé', async () => {
    monterConstructeur({
      besoin: '0', besoinDesactive: true, panneaux: '0 × 710 W', kwc: '0,00 kWc', cover: '0 %', tiennent: '0',
      note: 'Indiquez votre facture pour dimensionner le nombre de panneaux.',
    })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent(
      'Aucun panneau ne tient sur ce toit. La cause s’affiche dès que vous choisissez cette carte.'))
    expect(max).not.toHaveTextContent('avec les réglages actuels')
  })

  it('ACAL1504 — avec une cible de facture, « Le plus de panneaux » dit la même cause', async () => {
    monterConstructeur({
      besoin: '6', panneaux: '0 × 710 W', kwc: '0,00 kWc', cover: '0 %', tiennent: '0',
      note: '6 nécessaires — 0 tiennent en plein sud — Aucun module : le retrait de rive (0,8 m de chaque côté) ne laisse que 0 m sur 1,5 m de large. On pose 0.',
    })
    servir({ cible: { panneaux: 6, kwc: 4.26, module_wc: 710 } })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('Aucun panneau ne tient sur ce toit : le retrait de rive'))
  })

  it('lot 69 — besoin à la cible (12) mais 2 panneaux posés : « Couvrir la facture » n’est pas choisie, son clic repose 12', async () => {
    const { espion } = monterConstructeur({ besoin: '12', panneaux: '2 × 580 W', kwc: '1,16 kWc', cover: '14 %' })
    const surInput = espion('#rp9-need-input', 'input')
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 6,96 kWc'))
    expect(facture).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/Pose actuelle : 2 panneaux/)).toBeInTheDocument()
    fireEvent.click(facture)
    expect(surInput).toHaveBeenCalledTimes(1)
    expect(document.getElementById('rp9-need-input').value).toBe('12')
  })

  it('tiennent < cible : la carte dit ce qui tient, jamais la taille irréalisable', async () => {
    const { espion } = monterConstructeur({
      besoin: '6', panneaux: '1 × 710 W', kwc: '0,71 kWc', cover: '14 %',
      note: '6 au devis — seuls 1 tiennent en plein sud (toit ou obstacles).',
    })
    servir({ cible: { panneaux: 6, kwc: 4.26, module_wc: 710 } })
    const surInput = espion('#rp9-need-input', 'input')
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('Couvrir la factureRecommandé1 panneau · 0,71 kWc · 6 cible (Factures du lead) · 5 de moins que la cible'))
    expect(facture).not.toHaveTextContent('4,26')
    expect(facture).not.toHaveTextContent('6 panneaux')
    fireEvent.click(facture)
    expect(surInput).not.toHaveBeenCalled() // le besoin 6 est déjà la cible posée : rien à renvoyer, la pose reste 1
  })

  // ACAL1331 (D-ACAL-76) — calepinage vierge : le constructeur a posé la taille de la cible et l'a dite dans sa note ;
  // le Guidé la DIT sous « Combien de panneaux ? ». Le commercial ajuste (« + ») : la note change, la phrase part.
  it('ACAL1331 — la taille posée d’elle-même est dite ; ajustée, la phrase part', async () => {
    const phrase = 'Posé d’après les factures du lead : 12 panneaux · 6,96 kWc — ajustez si besoin.'
    monterConstructeur({ besoin: '12', note: phrase })
    rendre()
    const dite = () => document.querySelector('[data-zone="taille-auto"]')
    await waitFor(() => expect(dite()).toHaveTextContent(phrase))
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveAttribute('aria-pressed', 'true'))
    document.getElementById('rp9-need-input').value = '13'
    document.getElementById('rp9-need-note').textContent = '13 posés / 13 cible — il reste de la place sur le toit, laissée libre.'
    await waitFor(() => expect(dite()).toBeNull(), { timeout: 3000 })
  })

  // ACAL1917 — deux cartes chiffrées à l'ouverture ET au rechargement, la carte regardée étant ou non la pose courante : une pose
  // de 27 panneaux enregistrée sur une conception de 12 (simulation à jour, « autre taille ») ne fait pas perdre sa part à la
  // carte qui compte ces 27 panneaux ; la part vient de SA taille servie.
  it('deux cartes chiffrées à l’ouverture et au rechargement, la pose courante étant la carte facture ou non', async () => {
    const monter = () => {
      monterConstructeur({ besoin: '27', lePlus: true, panneaux: '27 × 580 W', kwc: '15,66 kWc', cover: '40 %', tiennent: 40 })
      servir({
        cible: { panneaux: 27, kwc: 15.66, module_wc: 580, couverture_pct: { valeur: 63, unite: '%', etat: 'servi' } },
        resultat: { simule: true, simulation_perimee: false, pose: { total_modules: 27, kwc: 15.66, puissance_module_wc: 580 },
          conception: { puissance_kwc: 6.96 }, autoconsommation: { taux_couverture: 0.4 } },
      })
      calepinageApi.calepinages.couverture.mockResolvedValue({ data: { couverture_pct: { valeur: 80, unite: '%', etat: 'servi' }, motif: null } })
      rendre()
      return ['facture', 'max'].map((o) => screen.getByTestId(`cal-panneaux-option-${o}`))
    }
    for (const etape of ['ouverture', 'rechargement']) {
      if (etape === 'rechargement') { cleanup(); document.getElementById('faux-constructeur')?.remove(); oublierLecturesServies() }
      const [facture, max] = monter()
      await waitFor(() => expect(facture).toHaveTextContent('27 panneaux · 15,66 kWc'))
      await waitFor(() => expect(facture).toHaveTextContent('≈ 63 % de la consommation'))
      await waitFor(() => expect(max).toHaveTextContent(/^Le plus de panneaux≈ 80 % de la consommation40 panneaux · 23,20 kWc$/))
    }
  })

  it('la carte non choisie garde ses chiffres : « Le plus de panneaux » dès l’ouverture, la part de la facture après le clic, le sens dit', async () => {
    monterConstructeur({
      besoin: '12', panneaux: '12 × 710 W', kwc: '8,52 kWc', cover: '63 %', orient: 'portrait',
      note: '12 posés — seuls 20 tiennent en plein sud.',
    })
    servir({ cible: { panneaux: 12, kwc: 6.96, module_wc: 580, couverture_pct: { valeur: 63, unite: '%', etat: 'servi' } } }) // ACAL1917 — servie
    calepinageApi.calepinages.couverture.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_cible_factures', 'exemple_couverture') })
    rendre()
    const [facture, max] = ['facture', 'max'].map((o) => screen.getByTestId(`cal-panneaux-option-${o}`))
    await waitFor(() => expect(facture).toHaveTextContent('≈ 63 % de la consommation'))
    await waitFor(() => expect(max).toHaveTextContent(/^Le plus de panneaux≈ 68 % de la consommation20 panneaux · 14,20 kWc$/)) // ACAL1917 : les trois chiffres dès l'ouverture, carte non choisie
    fireEvent.click(max)
    expect(document.getElementById('rp9-need-input').value).toBe('400')
    document.getElementById('rp9-reco-panels').textContent = '20 × 710 W'
    document.getElementById('rp9-reco-kwc').textContent = '14,20 kWc'
    document.getElementById('rp9-reco-cover').textContent = '105 %'
    document.getElementById('rp9-need-note').textContent = '12 posés — seuls 20 tiennent en plein sud.'
    document.querySelector('[data-orient="portrait"]').setAttribute('aria-pressed', 'false')
    document.querySelector('[data-orient="landscape"]').setAttribute('aria-pressed', 'true')
    await waitFor(() => expect(document.querySelector('[data-zone="sens-bascule"]')).toHaveTextContent('passé de Portrait à Paysage'), { timeout: 3000 })
    expect(max).toHaveAttribute('aria-pressed', 'true')
    expect(facture).toHaveTextContent('≈ 63 % de la consommation') // gardée, pas perdue au clic
    expect(facture).not.toHaveTextContent('105')
  })

  /* Lot 24 / T2 — « Le plus de panneaux » posé garde ses chiffres en mémoire ; après un changement de module, ces chiffres
     (l'ancienne puissance unitaire) ne valent plus : la carte relit ce que le constructeur dit tenir avec le NOUVEAU module. */
  it('« Le plus de panneaux » ne garde pas l’ancienne taille après un changement de module', async () => {
    monterConstructeur({ besoin: '20', panneaux: '20 × 710 W', kwc: '14,20 kWc', cover: '105 %', tiennent: '20',
      note: '20 posés — seuls 20 tiennent en plein sud.' })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('20 panneaux · 14,20 kWc'))
    // le module change (580 W) : le script repose 20 panneaux sur une pose qui n'est plus le plafond (25 tiennent)
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    document.getElementById('rp9-need-input').value = '20'
    document.getElementById('rp9-need-note').setAttribute('data-tiennent', '25')
    document.getElementById('rp9-reco-panels').textContent = '20 × 580 W'
    document.getElementById('rp9-reco-kwc').textContent = '11,60 kWc'
    await waitFor(() => expect(max).toHaveTextContent('25 panneaux · 14,50 kWc'), { timeout: 3000 })
    expect(max).not.toHaveTextContent('14,20')
  })

  /* Lot 24 / J2 — la mémoire ne dit que le plafond DU MOMENT où il était posé : même module, mais toit agrandi (ou retraits,
     orientation, obstacles changés) ⇒ ce qui tient a changé ; la carte dit ce que le constructeur dit tenir MAINTENANT. */
  it('« Le plus de panneaux » ne garde pas l’ancien plafond quand le toit change (même module)', async () => {
    monterConstructeur({ besoin: '20', panneaux: '20 × 710 W', kwc: '14,20 kWc', cover: '105 %', tiennent: '20',
      note: '20 posés — seuls 20 tiennent en plein sud.' })
    rendre()
    const max = screen.getByTestId('cal-panneaux-option-max')
    await waitFor(() => expect(max).toHaveTextContent('20 panneaux · 14,20 kWc'))
    // même module (710 W) ; le toit est agrandi : 30 tiennent, la pose reste à 12 (ce n'est plus le plafond)
    document.getElementById('rp9-need-input').value = '12'
    document.getElementById('rp9-need-note').setAttribute('data-tiennent', '30')
    document.getElementById('rp9-reco-panels').textContent = '12 × 710 W'
    document.getElementById('rp9-reco-kwc').textContent = '8,52 kWc'
    await waitFor(() => expect(max).toHaveTextContent('30 panneaux · 21,30 kWc'), { timeout: 3000 })
    expect(max).not.toHaveTextContent('20 panneaux')
  })

  it('lead C&I : la carte dit la raison servie (cible-factures/ refus), sans renvoyer renseigner une facture saisie', async () => {
    servir()
    calepinageApi.calepinages.cibleFactures.mockResolvedValue(reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple_refus'))
    rendre()
    await screen.findByText(exempleContrat('calepinage', 'calepinage_cible_factures', 'exemple_refus').refus)
    expect(screen.getByTestId('cal-panneaux-option-facture')).toBeDisabled()
    expect(screen.queryByText('Renseigner la facture du lead')).toBeNull()
    expect(document.body).not.toHaveTextContent('Aucune taille ne se tire des factures')
  })

  it('lot 69 (parcours-suite) / lot 73 (P87-1) — prix manquants : le compte, la liste repliée, le lien, dans la carte ET la bande', async () => {
    servir(); monterConstructeur({ cover: '' })
    const { refus } = exempleContrat('calepinage', 'calepinage_cible_factures', 'exemple_refus_prix')
    calepinageApi.calepinages.cibleFactures.mockResolvedValue(reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple_refus_prix'))
    calepinageApi.calepinages.couverture.mockResolvedValue({ data: { couverture_pct: { valeur: null, unite: '%', etat: 'omis' }, motif: refus } })
    rendre()
    const bloc = await screen.findByTestId('cal-panneaux-prix-manquant')
    expect(bloc.querySelector('p').textContent).toBe('Chiffrage indisponible : 2 prix de prestations à renseigner')
    expect([...bloc.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Structure', 'Câblage'])
    expect(within(bloc).getByRole('link')).toHaveAttribute('href', '/parametres?onglet=devis#prestations-ci')
    const bande = await within(noeudCarte).findByTestId('cal-puce-prix-manquant')
    expect(bande).toHaveTextContent('2 prix de prestations à renseigner')
    expect(noeudCarte).not.toHaveTextContent(refus)
    expect(screen.queryByText('Renseigner la facture du lead')).toBeNull()
  })

  // Relecture E5 B1, lot 61 (R26-1) — le lead n'a encore aucune conception : son premier calcul est en file (`calcul_en_cours`,
  // 38 à 98 s mesurés quand une simulation occupe la file). L'étape le dit (jamais « 0 panneau ») et relit d'elle-même TANT QUE
  // le serveur le dit, à 3, 5 puis 10 s d'écart ; à 5 min seulement la phrase dit le geste, et la page relit encore
  // (mutant « 5 relectures puis abandon à 15 s » : rouge).
  it('B1 / R26-1 — conception en file : relue à 3, 5 puis 10 s ; à 5 min le geste est dit, les relectures continuent', async () => {
    const lues = () => calepinageApi.calepinages.cibleFactures.mock.calls.length
    const note = await rendreEnFile()
    expect(note).not.toHaveTextContent(/secondes|minutes/) // aucun délai chiffré : la conception peut prendre des minutes
    const carte = screen.getByTestId('cal-panneaux-option-facture'); expect(carte).toHaveTextContent('calcul en cours'); expect(carte).not.toHaveTextContent('0 panneau')
    expect(document.body).not.toHaveTextContent('Aucune taille ne se tire des factures')
    const suite = []
    for (const ms of [2500, 1000, 4000, 1000, 9000, 1000, 9000, 1000]) { await avancer(ms); suite.push(lues()) }
    expect(suite).toEqual([1, 2, 2, 3, 3, 4, 4, 5]) // relues à 3, 8, 18 et 28 s : 3, 5, 10, 10 s d'écart
    await avancer(268000) // 4 min 56 s
    expect(screen.queryByText(/n’est toujours pas calculée/)).toBeNull()
    await avancer(6000)
    expect(screen.getByText(/n’est toujours pas calculée/)).toHaveTextContent('La conception du lead n’est toujours pas calculée.')
    const appels = lues()
    await avancer(20500)
    expect(lues()).toBe(appels + 2) // la phrase n'arrête rien : la page relit encore toutes les 10 s
    expect(screen.getByRole('link', { name: 'Ouvrir la fiche du lead' })).toHaveAttribute('href', '/crm/leads/42')
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 9, kwc: 5.22, module_wc: 580 }, refus: '', calcul_en_cours: false } })
    fireEvent.click(screen.getByTestId('cal-panneaux-actualiser-conception'))
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('9 panneaux'))
    expect(screen.queryByText(/cette page se met à jour toute seule/)).toBeNull()
  })

  // Lot 61 (R26-1, cause 2) — `panneaux_selon_watt` est vide tant que la conception n'existe pas (`modules_stock.py::
  // _tailles_selon_watt`) : la conception parue (sa `version` dans `cible-factures/`), la liste est relue ; module et besoin
  // gardés, la carte active dit le compte ; pendant la relecture « calcul en cours » (mutant « lue une fois » : rouge).
  it('R26-1 — conception parue vers 60 s : table des modules relue, carte active avec son compte, rien de perdu', async () => {
    const { modulesDisponibles, cibleFactures } = calepinageApi.calepinages
    monterConstructeur({ besoin: '7' })
    const choix = document.getElementById('rp9-pan-module-select')
    choix.add(new Option('Module monocristallin 710 Wc (exemple)', 'produit-4141')); choix.value = 'produit-4141'
    const liste = exempleContrat('calepinage', 'calepinage_modules_disponibles', 'exemple_conception_hors_panneau_par_defaut')
    modulesDisponibles.mockResolvedValue({ data: liste })
    await rendreEnFile()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await avancer(55000)
    expect(facture).toHaveTextContent('calcul en cours')
    let servir710
    modulesDisponibles.mockReturnValue(new Promise((ok) => { servir710 = ok }))
    cibleFactures.mockResolvedValue(reponseContrat('calepinage', 'calepinage_cible_factures', 'exemple')) // version 2
    await avancer(5000) // relue à 58 s : la conception paraît, la liste repart
    expect(modulesDisponibles).toHaveBeenCalledTimes(2)
    expect(facture).toHaveTextContent('calcul en cours'); expect(facture).toBeDisabled() // jamais une carte muette
    await act(async () => servir710({ data: { ...liste, panneaux_selon_watt: { 710: 10, 715: 10 },
      kwc_selon_watt: { 710: 7.1, 715: 7.15 } } }))
    await waitFor(() => expect(facture).toHaveTextContent('10 panneaux de 710 W'))
    expect(facture).toBeEnabled(); expect(facture).not.toHaveTextContent('calcul en cours')
    expect([choix.value, document.getElementById('rp9-need-input').value]).toEqual(['produit-4141', '7'])
  })

  /* ACAL2091 (D-ACAL-277) — pendant le calcul de la taille conseillée, « Le plus de panneaux » demande avant de remplir le
     toit : « Attendre la taille conseillée » ne touche pas à la pose, « Remplir tout le toit maintenant » la remplit ; la
     taille calculée, le cadre ne s'ouvre plus (mutant « sans cadre » : rouge). */
  it('ACAL2091 — calcul de taille en cours : le cadre « Remplir tout le toit ? » et ses deux choix', async () => {
    monterConstructeur({ besoin: '12', lePlus: false })
    await rendreEnFile({}, { confirmation: true })
    const max = screen.getByTestId('cal-panneaux-option-max')
    fireEvent.click(max)
    const cadre = await screen.findByRole('alertdialog')
    expect(cadre).toHaveTextContent('Remplir tout le toit ?')
    expect(cadre).toHaveTextContent('La taille conseillée pour ce lead est encore en calcul.')
    fireEvent.click(within(cadre).getByRole('button', { name: 'Attendre la taille conseillée' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(document.getElementById('rp9-need-input').value).toBe('12')
    fireEvent.click(max)
    const encore = await screen.findByRole('alertdialog')
    fireEvent.click(within(encore).getByRole('button', { name: 'Remplir tout le toit maintenant' }))
    await waitFor(() => expect(document.getElementById('rp9-need-input').value).toBe('400'))
  })

  it('ACAL2091 — relecture de la taille en vol (calcul en cours) : le clic ouvre encore le cadre', async () => {
    monterConstructeur({ besoin: '12', lePlus: false })
    await rendreEnFile({}, { confirmation: true })
    calepinageApi.calepinages.cibleFactures.mockReturnValue(new Promise(() => {})) // la relecture ne répond jamais
    await avancer(3000)
    expect(calepinageApi.calepinages.cibleFactures).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByTestId('cal-panneaux-option-max'))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Remplir tout le toit ?')
    expect(document.getElementById('rp9-need-input').value).toBe('12')
  })

  it('ACAL2091 — taille calculée : « Le plus de panneaux » remplit le toit sans cadre', async () => {
    monterConstructeur({ besoin: '12', lePlus: false })
    servir()
    rendre({}, { confirmation: true })
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('12 panneaux'))
    fireEvent.click(screen.getByTestId('cal-panneaux-option-max'))
    await waitFor(() => expect(document.getElementById('rp9-need-input').value).toBe('400'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  /* ACAL1331 (preuves T3) — lead sans position : la cible des factures arrive APRÈS le premier rendu (calcul fini). La pose de
     départ « le plus de panneaux » suit alors la facture ; un choix fait À LA MAIN n'est jamais remplacé. */
  it('ACAL1331 — document vierge, cible tardive ⇒ taille automatique appliquée', async () => {
    monterConstructeur({ besoin: '400', lePlus: true, panneaux: '30 × 715 W', kwc: '21,45 kWc' })
    await rendreEnFile({ builderApi: { serializeLayout: vi.fn(), tailleAutoPermise: () => true } })
    expect(document.getElementById('rp9-need-input').value).toBe('400'); expect(screen.queryByTestId('cal-panneaux-actualiser-conception')).toBeNull()
    await calculeeA3s()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('6 panneaux'))
    await waitFor(() => expect(document.getElementById('rp9-need-input').value).toBe('6'))
  })

  /* Lot 18 (pose écrasée) — une pose ENREGISTRÉE qui remplit le toit est « le plus de panneaux » : la cible tardive ne la
     re-pose jamais (le constructeur dit, par `tailleAutoPermise`, que le document n'est pas vierge), et aucun `input` n'est
     émis sur le nombre de panneaux — c'est lui qui ferait écrire un brouillon. */
  it('lot 18 — pose enregistrée = maximum, cible tardive ⇒ nombre de panneaux inchangé et aucun brouillon demandé', async () => {
    const { espion } = monterConstructeur({ besoin: '400', lePlus: true, panneaux: '30 × 715 W', kwc: '21,45 kWc' })
    const surInput = espion('#rp9-need-input', 'input')
    await rendreEnFile({ builderApi: { serializeLayout: vi.fn(), tailleAutoPermise: () => false } })
    await calculeeA3s()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('6 panneaux'))
    expect(document.getElementById('rp9-need-input').value).toBe('400')
    expect(surInput).not.toHaveBeenCalled()
  })

  it('ACAL1331 — un choix fait à la main avant l’arrivée de la cible n’est jamais remplacé', async () => {
    monterConstructeur({ besoin: '400', lePlus: true, panneaux: '30 × 715 W', kwc: '21,45 kWc' })
    await rendreEnFile()
    fireEvent.click(screen.getByTestId('cal-panneaux-option-max'))
    await calculeeA3s()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('6 panneaux'))
    expect(document.getElementById('rp9-need-input').value).toBe('400')
  })

  it('Critique ACAL1517 — facture ABSENTE : le refus servi est dit ET le lien « Renseigner la facture du lead » reste là', async () => {
    servir()
    calepinageApi.calepinages.designContext.mockResolvedValue({
      data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: null, source: 'lead', motif: '' } },
    })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: null, refus: 'Aucune facture ni consommation sur ce lead : rien ne dimensionne le devis.' } })
    rendre()
    await screen.findByText(/rien ne dimensionne le devis/)
    const lien = await screen.findByRole('link', { name: 'Renseigner la facture du lead' })
    expect(lien).toHaveAttribute('href', '/crm/leads/42')
  })

  // R6-N4 — lead R5A-4 (facture 900 MAD + taille souhaitée 6 kWc) : le serveur nomme la cause dans `refus`, dite telle quelle ;
  // sans cause servie, un lead qui porte une facture ne lit jamais « Aucune taille ne se tire des factures » ni le lien
  // « Renseigner la facture du lead ».
  it('R6-N4 — facture saisie : la cause servie est dite, et sans cause jamais « aucune taille » ni « renseigner la facture »', async () => {
    servir({ cible: null })
    const CAUSE = 'La taille de ce lead vient de la taille souhaitée sur sa fiche (6 kWc ; conception : 9 panneaux · 6,39 kWc), pas de ses factures.'
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: null, refus: CAUSE } })
    rendre()
    await screen.findByText(CAUSE)
    expect(document.body).not.toHaveTextContent('Aucune taille ne se tire des factures')
    expect(screen.queryByRole('link', { name: 'Renseigner la facture du lead' })).toBeNull()
    cleanup()
    oublierLecturesServies()
    servir({ cible: null })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: null, refus: '' } })
    rendre()
    await screen.findByText(/La facture de ce lead est renseignée, mais le moteur n’en a tiré aucune taille/)
    expect(document.body).not.toHaveTextContent('Aucune taille ne se tire des factures')
    expect(screen.queryByRole('link', { name: 'Renseigner la facture du lead' })).toBeNull()
  })

  // R6-N4 — taille souhaitée SANS facture : il ne manque rien, la phrase n'est pas suivie du lien de saisie d'une facture.
  it('R6-N4 — taille souhaitée sur la fiche, sans facture : la cause est dite, aucun lien « Renseigner la facture du lead »', async () => {
    servir({ cible: null })
    const CAUSE = 'La taille de ce lead vient de la taille souhaitée sur sa fiche (6 kWc ; conception : 9 panneaux · 6,39 kWc), pas de ses factures.'
    calepinageApi.calepinages.designContext.mockResolvedValue({ data: {
      calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: null, motif: '' },
      cible: { source: 'lead', panneaux: 9, kwc: 6.39 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: null, refus: CAUSE } })
    rendre()
    await screen.findByText(CAUSE)
    expect(screen.queryByRole('link', { name: 'Renseigner la facture du lead' })).toBeNull()
  })

  // T4-X9-013 — calepinage SANS lead : « Ville inconnue du moteur : renseigner la ville ou le point GPS du lead. » sous
  // « Couvrir la facture », alors qu'aucun lead n'existe (refus du moteur sur la conception du calepinage porteur).
  it('T4-X9-013 — sans lead : aucune phrase qui demande de remplir le lead (refus et motif du moteur tus)', async () => {
    servir()
    const VILLE = 'Ville inconnue du moteur : renseigner la ville ou le point GPS du lead.'
    calepinageApi.calepinages.designContext.mockResolvedValue({
      data: { calepinage: { lead: null }, consommation_lead: { facture_mensuelle_mad: null, motif: VILLE } },
    })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: null, refus: VILLE } })
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.cibleFactures).toHaveBeenCalled())
    await screen.findByTestId('cal-panneaux-option-facture')
    expect(screen.queryByText(/Ville inconnue du moteur/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Renseigner la facture du lead' })).toBeNull()
    // Reste de G2 (orchestrateur) : la phrase de repli ne nomme pas « ce lead » quand il n'y en a pas.
    expect(document.body).not.toHaveTextContent('factures de ce lead')
    expect(document.body).toHaveTextContent('Ce calepinage n’a pas de lead : aucune taille n’est tirée d’une facture.')
  })

  it('T4-X8-012 — « le plus de panneaux » posé : le champ du constructeur dit le besoin de la facture (7 = la cible), la carte choisie reste « Le plus de panneaux »', async () => {
    monterConstructeur({ besoin: '7', lePlus: true, panneaux: '9 × 580 W', kwc: '5,22 kWc',
      note: 'Vous avez choisi le plus de panneaux possible : 9 posés. Le besoin de la facture : 7.' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    servir({ cible: { panneaux: 7, kwc: 4.06, module_wc: 580 } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('7 panneaux · 4,06 kWc'))
    expect(facture).toHaveAttribute('aria-pressed', 'false')
    const max = screen.getByTestId('cal-panneaux-option-max')
    expect(max).toHaveAttribute('aria-pressed', 'true')
    expect(max).toHaveTextContent('9 panneaux · 5,22 kWc')
    expect(document.body).not.toHaveTextContent('400')
  })

  it('ni l’une ni l’autre : aucune carte choisie et « Pose actuelle : N panneaux · kWc »', async () => {
    monterConstructeur({ besoin: '30', panneaux: '30 × 580 W', kwc: '17,40 kWc', prod: '28 700 kWh/an', cover: '431 %',
      note: '30 posés — il reste de la place sur le toit, laissée libre.' })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('Recommandé'))
    expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('cal-panneaux-option-max')).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('.cal-pan-titre-ligne > .cal-pan-titre + [data-zone="pose-actuelle"]:has(> .sr-only)')).toHaveTextContent('Pose actuelle : 30 panneaux · 17,40 kWc') // ACAL1298 : le kWc est lu, pas redit à l'œil
  })

  /* ACAL1613 / ACAL1917 — la part de chaque carte (servie à SA taille, `cible_factures.couverture_pct` et `couverture/?kwc=`,
     plus le prorata de `chiffrage`) : `EtapeSchema.test.jsx`, bloc « la part de la consommation servie des deux cartes ». */

  it('sans taille tirée des factures : « Couvrir la facture » grisée avec le motif servi et le lien vers le lead', async () => {
    servir({ cible: null, motif: 'Aucune facture sur le lead.' })
    monterConstructeur({
      besoin: '—', besoinDesactive: true, panneaux: '22 × 580 W', kwc: '12,76 kWc', cover: '—',
      note: 'Indiquez votre facture pour dimensionner le nombre de panneaux.',
    })
    rendre()
    const carte = screen.getByTestId('cal-panneaux-option-facture')
    expect(carte).toBeDisabled()
    expect(carte).not.toHaveTextContent('Recommandé')
    expect(carte).not.toHaveTextContent(/\d/)
    await waitFor(() => expect(carte.parentElement).toHaveTextContent('Aucune facture sur le lead.'))
    // tout ce qui tient est déjà posé : « Le plus de panneaux » est l'option en vigueur
    expect(screen.getByTestId('cal-panneaux-option-max')).toHaveAttribute('aria-pressed', 'true')
    const lien = await screen.findByRole('link', { name: 'Renseigner la facture du lead' })
    expect(lien).toHaveAttribute('href', '/crm/leads/42')
  })

  it('H2 — facture en cours de lecture : jamais « Aucune taille… » ; en échec : le motif de l’échec — réessayer', async () => {
    let finir
    calepinageApi.calepinages.cibleFactures.mockImplementation(() => new Promise((ok, ko) => { finir = { ok, ko } }))
    monterConstructeur()
    rendre()
    const section = screen.getByTestId('cal-panneaux-option-facture').parentElement
    await waitFor(() => expect(calepinageApi.calepinages.cibleFactures).toHaveBeenCalledTimes(1))
    expect(section.querySelector('[data-zone="facture-lecture"]')).toHaveTextContent('Lecture de la facture du lead…')
    expect(section).not.toHaveTextContent(/Aucune taille|Renseigner la facture/)
    await act(async () => { finir.ko(Object.assign(new Error('Network Error'), { response: { status: 502 } })) })
    const reessayer = await within(section).findByRole('button', { name: 'réessayer' })
    // le motif servi par la lecture dit CE qui n'a pas pu être lu et pourquoi, à la place du « Lecture impossible » générique
    expect(section.querySelector('[data-zone="facture-echec"]')).toHaveTextContent("La taille d'après la facture n'a pas pu être lue : erreur du serveur — réessayer")
    expect(section).not.toHaveTextContent(/Aucune taille|Renseigner la facture/)
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 4, kwc: 2.84, module_wc: 710 } } })
    fireEvent.click(reessayer)
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('Couvrir la factureRecommandé4 panneaux · 2,84 kWc'))
    expect(section).not.toHaveTextContent(/Aucune taille|Lecture impossible/)
  })

  it('H2 — Toit et Panneaux lisent la MÊME ressource : une lecture en vol ou fraîche est partagée, un échec jamais gardé', async () => {
    const a = lireServi('contexte', 7)
    const b = lireServi('contexte', 7)
    expect(a).toBe(b)
    await a
    expect(lireServi('contexte', 7)).toBe(a) // fraîche : la même réponse (Toit → Panneaux ne relit pas)
    expect(calepinageApi.calepinages.designContext).toHaveBeenCalledTimes(1)
    oublierLecturesServies()
    calepinageApi.calepinages.designContext.mockRejectedValueOnce(new Error('timeout'))
    await expect(lireServi('contexte', 7)).rejects.toThrow('timeout')
    await lireServi('contexte', 7) // l'échec n'est pas gardé : relu
    expect(calepinageApi.calepinages.designContext).toHaveBeenCalledTimes(3)
  })

  it('H2/H3 — le design-context de l’atelier (`contexte`) prime : aucune seconde lecture ; la taille, lue à part', async () => {
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 4, kwc: 2.84, module_wc: 710 } } })
    monterConstructeur()
    rendre({ contexte: { calepinage: { lead: 40 } } })
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture'))
      .toHaveTextContent('Couvrir la factureRecommandé4 panneaux · 2,84 kWc'))
    expect(calepinageApi.calepinages.designContext).not.toHaveBeenCalled()
    expect(calepinageApi.calepinages.cibleFactures).toHaveBeenCalledTimes(1)
  })

  it('module : rien de posé, étude électrique qui en désigne un → état honnête, jamais le défaut du script', async () => {
    servir({ materiel: { module: null, modules_par_pan: [{ pan: 'A', designation: 'Canadien Solar 710 Wc', produit_id: 1 }] } })
    const { racine } = monterConstructeur({ panneaux: '0 × 720 W', kwc: '0 kWc' })
    racine.querySelector('#rp9-pan-module-mention').textContent =
      `${MODULE_PAR_DEFAUT_ATELIER.libelle} — aucun module du catalogue n’est posé sur ce site.`
    rendre()
    const carte = screen.getByTestId('cal-panneaux-module')
    // H2 — la liste dit LA MÊME phrase avant et après la lecture de l'étude électrique (tablette = bureau) : aucun
    // panneau choisi + le module par défaut avec lequel l'atelier calcule ; l'étude électrique est dite à part.
    const nom = carte.querySelector('.cal-pan-module-nom')
    const ligne = carte.querySelector('.cal-pan-module-ligne')
    expect(nom).toHaveTextContent('Aucun panneau choisi sur ce toit')
    expect(ligne).toHaveTextContent(`Module par défaut · ${ligneModule(MODULE_PAR_DEFAUT_ATELIER)}`)
    await waitFor(() => expect(carte.querySelector('[data-zone="module-etude"]'))
      .toHaveTextContent('L’étude électrique utilise : Canadien Solar 710 Wc.'))
    expect(nom).toHaveTextContent('Aucun panneau choisi sur ce toit')
    expect(ligne).toHaveTextContent(`Module par défaut · ${ligneModule(MODULE_PAR_DEFAUT_ATELIER)}`)
    expect(nom).not.toHaveTextContent('Module par défaut') // le défaut n'est jamais présenté comme le panneau du projet
    expect(carte.querySelector('[data-zone="aucun-module"]')).toHaveTextContent('Choisissez le panneau de ce toit dans la liste.')
  })

  it('module : plusieurs modèles dans l’étude électrique → « N modèles » ; le module écrit sur le pan prime', async () => {
    servir({ materiel: { module: null, modules_par_pan: [
      { pan: 'A', designation: 'Canadien Solar 710 Wc', produit_id: 1 }, { pan: 'B', designation: 'Jinko 580 Wc', produit_id: null },
    ] } })
    monterConstructeur()
    rendre()
    const carte = screen.getByTestId('cal-panneaux-module')
    await waitFor(() => expect(carte.querySelector('.cal-pan-module-nom')).toHaveTextContent('2 modèles'))
    expect(carte.querySelector('.cal-pan-module-ligne')).toHaveTextContent('Canadien Solar 710 Wc · Jinko 580 Wc')
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    await waitFor(() => expect(carte.querySelector('.cal-pan-module-nom')).toHaveTextContent('Jinko Tiger Neo 580 Wc'), { timeout: 3000 })
    expect(carte.querySelector('[data-zone="aucun-module"]')).toBeNull()
  })

  it('ouvrir l’étape est en LECTURE SEULE : aucun input/change/click envoyé au constructeur, même après les sondages', async () => {
    const { racine } = monterConstructeur({ besoin: '60', panneaux: '55 × 720 W', note: '60 au devis — seuls 55 tiennent.' })
    const recus = []; document.getElementById('rp9-heatmap-toggle').onclick = (e) => e.target.setAttribute('aria-pressed', 'true') // comme le vrai constructeur
    for (const type of ['input', 'change', 'click']) racine.addEventListener(type, (e) => recus.push(`${type}:${e.target.id || e.target.outerHTML.slice(0, 40)}`), true)
    servir({ resultat: { simule: true, simulation_perimee: false, production: { total: { p50_kwh: 1, complete: true } }, pose: {} },
      materiel: { module: null, modules_par_pan: [{ pan: 'A', designation: 'Canadien Solar 710 Wc', produit_id: 1 }] } })
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.entreeElectrique).toHaveBeenCalled())
    await new Promise((r) => { setTimeout(r, 1300) }) // > 3 sondages de 400 ms
    // ACAL1981 — un seul geste, d'AFFICHAGE : la carte d'accès allumée à l'entrée (jamais sérialisée, rien de modifié).
    expect(recus).toEqual(['click:rp9-heatmap-toggle'])
    expect(document.getElementById('rp9-need-input').value).toBe('60')
    expect(document.getElementById('rp9-pan-module-select').value).toBe('')
  })

  it('sens de pose : trois segments branchés sur data-orient ; le re-clic sur le sens posé ne part pas', () => {
    const { espion } = monterConstructeur({ orient: 'portrait' })
    const paysage = espion('[data-orient="landscape"]')
    const portrait = espion('[data-orient="portrait"]')
    const auto = espion('[data-orient="auto"]')
    rendre()
    const groupe = within(screen.getByTestId('cal-panneaux-sens-pose'))
    expect(groupe.getAllByRole('button').map((b) => b.textContent)).toEqual(['Portrait', 'Paysage', 'Au mieux'])
    expect(groupe.getByRole('button', { name: 'Portrait' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(groupe.getByRole('button', { name: 'Portrait' }))
    expect(portrait).not.toHaveBeenCalled()
    fireEvent.click(groupe.getByRole('button', { name: 'Paysage' }))
    expect(paysage).toHaveBeenCalledTimes(1)
    fireEvent.click(groupe.getByRole('button', { name: 'Au mieux' }))
    expect(auto).toHaveBeenCalledTimes(1)
  })

  // Lot 20 — « Au mieux » reste le choix affiché (enfoncé) ; le sens que le moteur a retenu est dit à côté, jamais à sa place.
  it('sens de pose : « Au mieux » enfoncé dit le sens retenu par le moteur, sans le substituer au choix', () => {
    const { espion } = monterConstructeur({ orient: 'auto' })
    document.querySelector('[data-orient="auto"]').dataset.retenu = 'landscape'
    espion('[data-orient="auto"]')
    rendre()
    const groupe = within(screen.getByTestId('cal-panneaux-sens-pose'))
    expect(groupe.getByRole('button', { name: 'Au mieux' })).toHaveAttribute('aria-pressed', 'true')
    expect(groupe.getByRole('button', { name: 'Paysage' })).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('.cal-pan-titre-ligne > .cal-pan-titre + [data-zone="sens-retenu"]')).toHaveTextContent('Au mieux · paysage retenu')
  })

  it('sens de pose : un sens épinglé n’affiche pas de « retenu »', () => {
    monterConstructeur({ orient: 'portrait' })
    document.querySelector('[data-orient="auto"]').dataset.retenu = 'landscape'
    rendre()
    expect(document.querySelector('[data-zone="sens-retenu"]')).toBeNull()
  })

  it('sens de pose : « Au mieux » sans sens retenu publié ne dit rien de plus', () => {
    monterConstructeur({ orient: 'auto' })
    rendre()
    expect(document.querySelector('[data-zone="sens-retenu"]')).toBeNull()
  })

  it('alerte d’ombrage : absente sans avis du constructeur', () => {
    monterConstructeur()
    rendre()
    expect(screen.queryByTestId('cal-panneaux-ombre')).toBeNull()
  })

  it('alerte d’ombrage : « Retirer ces 2 panneaux » part au vrai bouton, « Garder » la range', async () => {
    const { espion } = monterConstructeur({ ombre: 2 })
    const retirer = espion('#rp9-solar-access-apply')
    rendre()
    const alerte = screen.getByTestId('cal-panneaux-ombre')
    expect(alerte).toHaveTextContent('2 panneaux à l’ombre')
    expect(alerte).toHaveTextContent('Ils reçoivent moins de soleil que le seuil de votre société.')
    fireEvent.click(within(alerte).getByRole('button', { name: 'Retirer ces 2 panneaux' }))
    expect(retirer).toHaveBeenCalledTimes(1)
    fireEvent.click(within(alerte).getByRole('button', { name: 'Garder' }))
    await waitFor(() => expect(screen.queryByTestId('cal-panneaux-ombre')).toBeNull())
    expect(retirer).toHaveBeenCalledTimes(1)
  })

  // ACAL1296 (a) — « Garder » vaut pour la session : quitter l'étape et y revenir, ou changer le seuil, ne la fait pas revenir ;
  // seul un AUTRE ensemble de modules visés la ramène.
  it('ACAL1296 alerte d’ombrage : « Garder » tient au retour sur l’étape et au changement de seuil ; un autre ensemble de modules la ramène', async () => {
    const { htmlProposition } = await import('@roofpro/shadingUi')
    const proposition = (count, seuil, vises) => htmlProposition({ count, threshold: seuil, kwcLost: 0.58 * count, remaining: 6 - count, averageBefore: 0.9, averageAfter: 0.97 }, seuil, true, vises, 'dossier')
    monterConstructeur()
    const zone = document.getElementById('rp9-solar-access')
    // Lot 69 (garder-cle) — la clé publiée par le script (pan | modules posés | centres visés) : c'est elle que « Garder » compare.
    act(() => { zone.innerHTML = proposition(2, 0.9, 'nº5, nº6'); Object.assign(zone.dataset, { ombreModules: 'nº5, nº6', ombreCle: 'z1|6|40,0;50,0', ombreSeuil: '90' }) })
    const premier = rendre({ calepinageId: 'acal1296' })
    fireEvent.click(within(await screen.findByTestId('cal-panneaux-ombre')).getByRole('button', { name: 'Garder' }))
    await waitFor(() => expect(screen.queryByTestId('cal-panneaux-ombre')).toBeNull())
    premier.unmount(); rendre({ calepinageId: 'acal1296' }) // quitter l'étape puis y revenir
    act(() => { zone.innerHTML = proposition(2, 0.92, 'nº5, nº6'); zone.dataset.ombreSeuil = '92' }) // seuil changé, mêmes modules
    await waitFor(() => expect(lireConstructeur().ombre?.seuil).toBe(92))
    expect(screen.queryByTestId('cal-panneaux-ombre')).toBeNull()
    act(() => { zone.innerHTML = proposition(3, 0.95, 'nº4, nº5, nº6'); Object.assign(zone.dataset, { ombreModules: 'nº4, nº5, nº6', ombreCle: 'z1|6|30,0;40,0;50,0', ombreSeuil: '95' }) })
    const alerte = await screen.findByTestId('cal-panneaux-ombre', {}, { timeout: 2000 })
    expect(alerte).toHaveTextContent('3 panneaux passent sous 95 % d’accès solaire, le seuil de ce dossier.')
  })

  // ACAL1296 (d) — seuil au-dessus de tous les modules : aucune proposition (le pan serait vidé), mais une alerte qui le dit.
  it('ACAL1296 alerte d’ombrage : tous les panneaux sous le seuil ⇒ dit, sans bouton Retirer', async () => {
    const { htmlProposition } = await import('@roofpro/shadingUi')
    monterConstructeur()
    const zone = document.getElementById('rp9-solar-access')
    act(() => { zone.innerHTML = htmlProposition(null, 0.98, true, '', 'dossier', 6); Object.assign(zone.dataset, { ombreTous: '6', ombreSeuil: '98' }) })
    rendre()
    const alerte = await screen.findByTestId('cal-panneaux-ombre', {}, { timeout: 2000 })
    expect(alerte).toHaveTextContent('Les 6 panneaux de ce pan sont à l’ombre')
    expect(alerte).toHaveTextContent('Tous reçoivent moins de 98 % d’accès solaire, le seuil de ce dossier. Aucun retrait n’est proposé : il viderait le pan.')
    expect(within(alerte).queryByRole('button', { name: /Retirer/ })).toBeNull()
  })

  // ACAL1532 — R96 « rien n'est joué à l'ouverture » : écran monté AVANT la fin du boot, le script publie ensuite SA proposition.
  it('ACAL1532 alerte d’ombrage présente à l’ouverture, nomme l’obstacle publié (« de la cheminée ») ; rouvrir ⇒ identique, rien n’est écrit', async () => {
    const { htmlProposition } = await import('@roofpro/shadingUi') // le HTML réel du script (seuil 95 % du dossier)
    monterConstructeur(); const zone = document.getElementById('rp9-solar-access'); const premier = rendre() // boot non fini :
    expect(screen.queryByTestId('cal-panneaux-ombre')).toBeNull(); const proposition = htmlProposition({ count: 4, threshold: 0.95, kwcLost: 2.32, remaining: 8, averageBefore: 0.9, averageAfter: 0.97 }, 0.95, true, 'nº5 à nº8', 'dossier')
    act(() => { zone.innerHTML = proposition; zone.dataset.ombreDe = 'de la cheminée'; zone.dataset.ombreSeuil = '95' }) // rejeu 18 — le seuil publié
    const alerte = await screen.findByTestId('cal-panneaux-ombre', {}, { timeout: 2000 }) // relue par le constructeur, sans geste
    expect(alerte.querySelector('h2')).toHaveTextContent('4 panneaux à l’ombre de la cheminée')
    expect(alerte).toHaveTextContent('4 panneaux passent sous 95 % d’accès solaire, le seuil de ce dossier.'); expect(within(alerte).getByRole('button', { name: 'Retirer ces 4 panneaux' })).toBeTruthy()
    const [lu, publie] = [alerte.textContent, [zone.innerHTML, { ...zone.dataset }]]; premier.unmount(); rendre() // rouvrir
    expect([screen.getByTestId('cal-panneaux-ombre').textContent, zone.innerHTML, { ...zone.dataset }]).toEqual([lu, ...publie])
  })

  it.each([['estimation de l’atelier', { ombrePerte: '7' }, 'L’ombre de la cheminée retire ≈ 7 % de la production · estimation'], // ACAL2034 — simulation à jour : le taux de Résultats
    ['simulation à jour', { ombrePerte: '4.7', ombreSource: 'simulation' }, 'L’ombre de la cheminée retire 4,7 % de la production']])('ACAL1532 alerte d’ombrage sans seuil réglé (%s) : la perte annuelle, sans bouton Retirer', (_cas, data, phrase) => {
    monterConstructeur(); Object.assign(document.getElementById('rp9-solar-access').dataset, { ombreDe: 'de la cheminée', ...data })
    rendre(); const alerte = screen.getByTestId('cal-panneaux-ombre'); expect(alerte).toHaveTextContent(phrase); expect(within(alerte).queryByRole('button')).toBeNull()
    expect([alerte.textContent.includes('estimation'), alerte.textContent.includes('≈')]).toEqual([!data.ombreSource, !data.ombreSource]) })

  // ACAL2051 — la perte du RETRAIT publiée par le script ; saison + heure seulement si les deux existent ; jamais « coûte peu ».
  it.each([
    ['les trois champs', { ombreRetrait: '12', ombreSaison: 'hiver', ombreHeure: '9' }, 'Les retirer fait perdre environ 12 % de la production, surtout en hiver vers 9 h.'],
    ['la perte seule', { ombreRetrait: '12' }, 'Les retirer fait perdre environ 12 % de la production.'],
    ['la saison sans l’heure', { ombreRetrait: '12', ombreSaison: 'hiver' }, 'Les retirer fait perdre environ 12 % de la production.'],
  ])('ACAL2051 alerte d’ombrage : %s', (_cas, data, phrase) => {
    monterConstructeur({ ombre: 2 })
    Object.assign(document.getElementById('rp9-solar-access').dataset, data)
    rendre()
    const alerte = screen.getByTestId('cal-panneaux-ombre')
    expect(alerte).toHaveTextContent(phrase)
    expect(alerte).toHaveTextContent('Ils reçoivent moins de soleil que le seuil de votre société.')
    expect(alerte.textContent).not.toMatch(/coûte peu/i)
  })

  it('ACAL2051 alerte d’ombrage : aucun champ ⇒ le texte actuel reste, sans phrase de perte ni « coûte peu »', () => {
    monterConstructeur({ ombre: 2 })
    rendre()
    const alerte = screen.getByTestId('cal-panneaux-ombre')
    expect(alerte).toHaveTextContent('Ils reçoivent moins de soleil que le seuil de votre société.')
    expect(alerte.textContent).not.toMatch(/fait perdre|coûte peu/i)
  })

  // ACAL1728 (reprise d'ACAL869) — l'étape guidée n'offrait ni l'alignement des rangées ni Annuler / Rétablir dans son panneau.
  it('ACAL1728 — « Personnaliser la disposition » : alignement des rangées, Annuler et Rétablir renvoyés aux vrais contrôles', () => {
    const { racine, espion } = monterConstructeur()
    racine.insertAdjacentHTML('beforeend', `
      <button id="rp9-layout-undo">u</button><button id="rp9-layout-redo" disabled>r</button>
      <select id="rp9-alignement-select"><option value="gauche">Gauche (pavage d’origine)</option>
        <option value="centre">Centre</option><option value="droite">Droite</option>
        <option value="justifie">Justifié (jeux égaux)</option></select>`)
    const annuler = espion('#rp9-layout-undo')
    const aligne = espion('#rp9-alignement-select', 'change')
    rendre(); const bloc = ouvrirDisposition()
    const rangees = within(bloc).getByRole('group', { name: 'Alignement des rangées' })
    expect(within(rangees).getAllByRole('button').map((b) => b.textContent)).toEqual(['Gauche', 'Centre', 'Droite', 'Justifié'])
    fireEvent.click(within(rangees).getByRole('button', { name: 'Centre' }))
    expect(document.getElementById('rp9-alignement-select').value).toBe('centre')
    expect(aligne).toHaveBeenCalledTimes(1)
    fireEvent.click(within(bloc).getByRole('button', { name: 'Annuler' }))
    expect(annuler).toHaveBeenCalledTimes(1)
    expect(within(bloc).getByRole('button', { name: 'Rétablir' })).toBeDisabled() // le vrai contrôle est désactivé
  })
})

describe('étape Panneaux — sur la carte', () => {
  it('T4-X7-002 — la part servie (énergie autoconsommée ÷ consommation de la conception) porte le nom de la tuile des Résultats', async () => {
    // Le constructeur de l'ERP montre `chiffrage.couverture_pct` : la MÊME grandeur que « De la consommation » des Résultats.
    // « Production ÷ consommation » la nommait mal (≈ 76 % pour une pose dont production ÷ consommation fait 94 %).
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(puce).toHaveTextContent('De la consommation')
    await waitFor(() => expect(puce).toHaveTextContent('≈ 82 %'))
    expect(puce).not.toHaveTextContent('Production ÷ consommation')
  })

  it('T4-X7-002 / Rejeu 24 — écart réel (`autre_installation`) : un tiret, « pas pour cette pose », jamais le chiffre', async () => {
    servir({ resultat: { simule: false, autoconsommation: { taux_source: 'autre_installation', taux_couverture: 0.474 } } })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce.querySelector('details summary')).toHaveTextContent(/^pas pour cette pose$/))
    expect(puce).toHaveTextContent('De la consommation—')
    expect(puce).not.toHaveTextContent('82 %')
  })

  // R77 (à vérifier, carte de recommandation) — « ≈ 82 % de la consommation » (design-context) ne se lit jamais à côté de
  // « non calculée » (`autoconsommation.taux_couverture` servi à null avec son motif) : une seule lecture, celle de la simulation.
  it('R77 — la simulation sert la part « non calculée » (taux null + motif) : la carte ne dit pas « ≈ 82 % »', async () => {
    servir({ resultat: { simule: true, autoconsommation: { taux_couverture: null, motif_absence: 'Aucune consommation connue.' } } })
    monterConstructeur()
    rendre()
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume') // Rejeu 24 — le motif servi, replié derrière la raison courte
    await waitFor(() => expect(puce.querySelector('details:not([open])')).toHaveTextContent(/^non calculéeAucune consommation connue\.$/))
    expect(puce).not.toHaveTextContent('≈ 82 %')
  })

  // Revue du 25/11 — `'pose'` = aucun taux de conception au moment de la simulation (conception pas encore complète,
  // pas de lead…) ; `'conception'` = ses taux ; aucune clé = résultat rangé d'avant : la part servie reste dite.
  for (const [cas, autoconsommation] of [
    ['aucun taux de conception (`pose`)', { taux_source: 'pose', taux_couverture: 0.474 }],
    ['taux de la conception (`conception`)', { taux_source: 'conception', taux_couverture: 0.82 }],
    ['résultat rangé sans la clé', { taux_couverture: 0.82 }],
  ]) {
    it(`T4-X7-002 — ${cas} : la part servie de la conception reste dite`, async () => {
      servir({ resultat: { simule: false, autoconsommation } })
      monterConstructeur()
      rendre()
      await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
      await new Promise((r) => setTimeout(r, 50))
      const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
      expect(puce).toHaveTextContent('De la consommation')
      expect(puce).toHaveTextContent('≈ 82 %')
    })
  }

  // ACAL1728 (reprise d'ACAL876) — chaque chiffre de la barre a son « ? » (phrase du registre servi), ouvert à Entrée comme à Espace.
  it('ACAL1728 — un « ? » par chiffre de la barre, ouvert à Entrée et à Espace avec la phrase servie', async () => {
    const user = userEvent.setup()
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    const aides = () => within(puce).queryAllByRole('button', { name: 'Pourquoi ce chiffre ?' })
    await waitFor(() => expect(aides().map((b) => b.dataset.grandeur))
      .toEqual(['toit.reco_panneaux', 'toit.reco_puissance', 'toit.reco_production', 'toit.reco_couverture']))
    const phrase = (cle) => REGISTRE.find((e) => e.cle === cle).phrase
    for (const [i, touche] of [0, 1, 2, 3].flatMap((k) => [[k, '{Enter}'], [k, ' ']])) { // bouton focusable : Entrée, Espace ; Échap ferme
      const texte = phrase(aides()[i].dataset.grandeur)
      aides()[i].focus()
      await user.keyboard(touche)
      expect(await screen.findByText(texte)).toBeInTheDocument()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByText(texte)).not.toBeInTheDocument())
    }
  })

  /* ACAL1749 — base e2e : « 148 panneaux » et « Puissance 0,00 kWc » pour le même calepinage (document sans `modules[]` :
     le constructeur n'écrit ni la puissance du module ni le « × W »). Jamais 0,00 : « module à choisir ». */
  it('ACAL1749 — panneaux posés sans module : la puissance dit « module à choisir », jamais 0,00 kWc', async () => {
    monterConstructeur({ besoin: '148', panneaux: '148 panneaux', kwc: '0,00 kWc', prod: '—', cover: '—',
      note: '148 posés — il reste de la place sur le toit, laissée libre.' })
    const { container } = rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(puce).toHaveTextContent('Panneaux148')
    expect(puce).toHaveTextContent('Puissancemodule à choisir')
    for (const ecran of [container, noeudCarte]) expect(ecran).not.toHaveTextContent('0,00') // le DOM du script, lui, le garde
    await waitFor(() => expect(document.querySelector('[data-zone="pose-actuelle"]'))
      .toHaveTextContent('Pose actuelle : 148 panneaux · module à choisir'))
  })

  /* ACAL1749 (a) — forme RÉELLE : le constructeur ne compte que les pans (« 0 panneaux · 0,00 kWc »), les panneaux sont
     au sol (96) et sous ombrière (48) : la puissance de la barre et la phrase des deux tailles ne disent jamais 0,00. */
  it('ACAL1749 — panneaux au sol et sous ombrière, aucun sur le pan : jamais 0,00 kWc, le total du site est dit', () => {
    monterConstructeur({ besoin: '', panneaux: '0 panneaux', kwc: '0,00 kWc', prod: '—', cover: '—',
      tailles: 'Production et économie calculées pour la conception du lead : 21,60 kWc — votre pose en compte 0,00 kWc.' })
    const builderApi = { serializeLayout: () => ({
      zones: [],
      poseSurfaces: [{ kind: 'sol', id: 'sol-1', engine: { modules: 96 }, moduleWc: 710 },
        { kind: 'ombriere', id: 'omb-1', engine: { modules: 48 }, moduleWc: 710 }],
    }) }
    const { container } = rendre({ builderApi })
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(puce).toHaveTextContent('Total du site144 panneaux · 102,24 kWc')
    for (const ecran of [container, noeudCarte]) expect(ecran).not.toHaveTextContent('0,00')
  })

  it('ACAL1749 — la carte « Couvrir la facture » d’une cible sans panneau ne dit jamais « 0 panneaux · 0,00 kWc »', async () => {
    servir({ cible: { panneaux: 0, kwc: 0, module_wc: 710 } })
    monterConstructeur({ besoin: '', panneaux: '0 panneaux', kwc: '0,00 kWc', prod: '—', cover: '—' })
    rendre({ builderApi: { serializeLayout: () => ({ zones: [{ geometry: { count: 0 } }], poseSurfaces: [{ kind: 'sol', id: 'sol-1', engine: { modules: 96 }, moduleWc: 710 }] }) } })
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toBeInTheDocument())
    expect(facture).not.toHaveTextContent('0 panneaux')
    expect(facture).not.toHaveTextContent('0,00')
  })

  it('lot 69 (tablette) — « Calcul en cours » : la part du constructeur ne se lit pas à côté (un seul chiffre pour « De la consommation »)', async () => {
    // Le relevé : « Production : Calcul en cours » à côté de « ≈ 100 % · estimation » alors que les Résultats disent 53 %.
    monterConstructeur({ cover: '100 %' })
    let repondre
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise((r) => { repondre = r }))
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(puce).toHaveTextContent('Calcul en cours')
    expect(puce).toHaveTextContent('De la consommation—calcul en cours')
    expect(puce).not.toHaveTextContent('100 %')
    repondre({ data: { simule: false } })
    await waitFor(() => expect(puce).toHaveTextContent('≈ 100 % · estimation'))
    expect(puce).not.toHaveTextContent('calcul en cours')
  })

  it('puce : tant que resultat/ n’a pas répondu, aucun chiffre de production qui va changer (un seul chiffre)', async () => {
    monterConstructeur()
    let repondre
    calepinageApi.calepinages.resultat.mockReturnValue(new Promise((r) => { repondre = r }))
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(puce).toHaveTextContent('Calcul en cours')
    expect(puce).not.toHaveTextContent('11 480')
    repondre({ data: { simule: false } })
    await waitFor(() => expect(puce).toHaveTextContent('11 480'))
    expect(puce).not.toHaveTextContent('Calcul en cours')
  })

  it('lot 69 (tablette) — la lecture de resultat/ échoue : « Calcul en cours » retombe, la puce dit l’échec et « Réessayer » relit', async () => {
    monterConstructeur()
    const frais = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    calepinageApi.calepinages.resultat.mockReset()
    calepinageApi.calepinages.resultat.mockRejectedValueOnce(new Error('réseau'))
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: frais })
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('La production simulée n’a pas pu être lue'))
    expect(puce).not.toHaveTextContent('Calcul en cours')
    fireEvent.click(within(puce).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
    expect(puce).not.toHaveTextContent('n’a pas pu être lue')
    expect(puce).not.toHaveTextContent('Calcul en cours')
  })

  // ACAL2088 — les bornes viennent de la plage publiée par le script (celle qui teinte les panneaux), jamais recalculées ici.
  it.each([
    ['0.97', '1', 'accès solaire 97 %plein soleil 100 %', true],
    ['0.93', '0.93', 'tous les panneaux : accès solaire 93 %', false],
    ['0.9', '1', 'OmbragéAccès solaire des panneaux : de 90 % à 100 %Plein soleil', true, true], // lot 91 (P1) — Tablette.dc.html
  ])('ACAL2088 — légende chiffrée, plage %s → %s', (accesMin, accesMax, texte, rampeEntiere, tablette = false) => {
    choisirPaletteAcces('atelier'); if (tablette) vi.stubGlobal('matchMedia', (q) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
    monterConstructeur({ carte: true })
    Object.assign(document.getElementById('rp9-heatmap-toggle').dataset, { accesMin, accesMax })
    // La pose enregistrée sert d'autres valeurs : la plage publiée (celle qui teinte) l'emporte.
    rendre({ builderApi: { serializeLayout: () => ({ zones: [{ geometry: { panels: [{}, {}], solarAccess: { values: [0.2, 0.4] } } }] }) } })
    const bloc = within(noeudCarte).getByTestId('cal-carte-soleil')
    expect(bloc).toHaveTextContent(texte)
    expect(bloc.querySelector('.cal-pan-degrade').style.background.includes('rgb(0, 34, 78) 0%')).toBe(rampeEntiere); vi.unstubAllGlobals()
  })

  it('ACAL1501 — puce : la production servie avant simulation se dit « estimation, hors ombres proches », celle d’une simulation complète « simulation »', async () => {
    monterConstructeur({ prod: '6 689 kWh/an · estimation', cover: '—' })
    rendre()
    let puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('6 689'))
    expect(puce).toHaveTextContent('Production · estimation')
    expect(puce).toHaveTextContent('6 689 kWh / an · hors ombres proches')
    expect(puce.textContent.split('estimation')).toHaveLength(2) // la mention du constructeur n'est pas dite deux fois
    cleanup()
    document.getElementById('faux-constructeur').remove()
    monterConstructeur({ prod: '6 412 kWh/an · simulation', cover: '—' })
    rendre()
    puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('6 412'))
    expect(puce).toHaveTextContent('Production · simulation')
    expect(puce).not.toHaveTextContent('hors ombres proches')
    expect(puce).not.toHaveTextContent('estimation')
  })

  it('puce : les quatre chiffres lus ; un chiffre absent est omis', async () => {
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('11 480'))
    for (const t of ['Panneaux', '12', 'Puissance', '6,96 kWc', 'Production · estimation', '11 480 kWh / an · hors ombres proches', 'De la consommation', '≈ 82 %']) {
      expect(puce).toHaveTextContent(t)
    }
    cleanup()
    document.getElementById('faux-constructeur').remove()
    monterConstructeur({ prod: '—', cover: '—' })
    rendre()
    const reduite = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    await new Promise((r) => { setTimeout(r, 50) })
    expect(reduite).not.toHaveTextContent('Production')
    expect(reduite).toHaveTextContent('De la consommation—non calculée') // Rejeu 24 — la part : un tiret, jamais retirée
  })

  it('puce : production PUBLIÉE fraîche et complète → le libellé de l’étape Résultats, jamais « estimation »', async () => {
    servir({ resultat: { simule: true, simulation_perimee: false, autoconsommation: { taux_couverture: 0.524, energie: { production_kwh: 52695, consommation_kwh: 40000 } }, // Rejeu 24 — la part de Résultats
      production: { total: { p50_kwh: 52695, kwc: 25.56, complete: true } }, pose: { total_modules: 36, kwc: 25.56 } } })
    monterConstructeur({ besoin: '400', lePlus: true, tiennent: 36, panneaux: '36 × 710 W', kwc: '25,56 kWc', prod: '39 255 kWh/an', cover: '590 %' })
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
    for (const [ou, t] of [[puce, '52 695 kWh'], [puce, '36'], [puce, '25,56 kWc'], [screen.getByTestId('cal-panneaux-option-max'), /^Le plus de panneauxdépasse la consommation36 panneaux · 25,56 kWc · ≈ 52 % de la consommation$/]]) expect(ou).toHaveTextContent(t) // ACAL1835 : la phrase de la maquette ; ACAL1917 : ET le pourcentage
    expect(puce).not.toHaveTextContent('39 255') // l'estimation du navigateur n'est plus dite à côté
    expect(puce).toHaveTextContent('De la consommation52 %') // ACAL2028 : LE chiffre de la tuile des Résultats, jamais 590 %
    expect(puce).not.toHaveTextContent('estimation')
  })

  /* Lot 23 / O-2 (rejeu R85) — cheminée relevée, ombre ≈ 22 %, « Modifications non enregistrées » : la bande gardait
     « Production la première année » de la pose ENREGISTRÉE (même nombre de panneaux). La pose à l'écran n'a jamais été
     simulée : le chiffre simulé est omis, l'écran dit la production du constructeur sous son propre nom. */
  it('O-2 — scène modifiée non enregistrée : aucune production « simulée » de la pose enregistrée', async () => {
    const servi = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    servir({ resultat: servi })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
    act(() => publierPoseModifiee(7, true))
    expect(puce).not.toHaveTextContent('Production la première année')
    // Espaces normalisés (la valeur rendue est insécable) : sinon l'assertion « absent » passerait à vide.
    expect(sansEspaces(puce.textContent)).not.toContain(sansEspaces(kwh(servi.production.total.p50_kwh)))
    expect(puce).toHaveTextContent('Production · estimation')
    act(() => publierPoseModifiee(7, false)) // enregistrée : la simulation servie redevient celle de l'écran
    expect(puce).toHaveTextContent('Production la première année')
  })

  /* Lot 23 / O-7 (rejeu R85) — après « Enregistrer », la simulation partie seule est en file : le serveur la dit
     (`simulation_automatique.en_cours`). La bande dit « Simulation en cours », jamais « à refaire … Relancez-la » ; elle
     relit le résultat d'elle-même et le chiffre revient à la fin, sans nouvel enregistrement. */
  const sansEspaces = (texte) => String(texte).replace(/\s/g, '')
  const PERIME_EN_COURS = () => {
    const perime = exempleContrat('calepinage', 'calepinage_resultat', 'exemple_perime')
    return { ...perime, simulation_automatique: { ...perime.simulation_automatique, en_cours: true, job_id: 7 } }
  }

  it('O-7 — simulation en file après l’enregistrement : « Simulation en cours », jamais « à refaire … Relancez-la »', async () => {
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    expect(puce).not.toHaveTextContent('Simulation à refaire')
    expect(puce).not.toHaveTextContent('Relancez')
  })

  it('O-7 — la simulation finie est relue d’elle-même : son chiffre s’affiche sans nouvel enregistrement', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const frais = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
      servir({ resultat: PERIME_EN_COURS() })
      monterConstructeur()
      rendre()
      const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
      await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
      calepinageApi.calepinages.resultat.mockResolvedValue({ data: frais })
      for (let i = 0; i < 3; i += 1) {
        await act(async () => { await vi.advanceTimersByTimeAsync(INTERVALLE_SIMULATION_MS) })
      }
      await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
      expect(sansEspaces(puce.textContent)).toContain(sansEspaces(kwh(frais.production.total.p50_kwh)))
      expect(puce).not.toHaveTextContent('Simulation en cours')
    } finally {
      vi.useRealTimers()
    }
  })

  /* Lot 24 / O-7 (reprise 2) — la relecture n'a pas de plafond de 60 s (une simulation dure ~2 min), survit à un échec
     réseau sans vider la bande, et ne laisse aucun minuteur après le démontage. */
  const avecMinuteursSimules = async (corps) => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try { await corps() } finally { vi.useRealTimers() }
  }
  const tours = async (n) => {
    for (let i = 0; i < n; i += 1) await act(async () => { await vi.advanceTimersByTimeAsync(INTERVALLE_SIMULATION_MS) })
  }

  it('O-7 — toujours « en cours » après 60 s : la relecture continue, la bande dit toujours « Simulation en cours »', () => avecMinuteursSimules(async () => {
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    await tours(13) // 65 s : au-delà des anciens 12 × 5 s
    const appels = calepinageApi.calepinages.resultat.mock.calls.length
    await tours(3)
    expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThanOrEqual(appels + 3)
    expect(puce).toHaveTextContent('Simulation en cours')
  }))

  it('O-7 — un échec réseau puis un succès : la bande garde son état, puis l’état final est lu', () => avecMinuteursSimules(async () => {
    const frais = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    calepinageApi.calepinages.resultat.mockRejectedValueOnce(new Error('réseau'))
    calepinageApi.calepinages.resultat.mockRejectedValueOnce(new Error('réseau'))
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: frais })
    await tours(1)
    expect(puce).toHaveTextContent('Simulation en cours') // l'échec ne vide rien
    await tours(8) // deux échecs espacent la relecture (5 s, puis 10 s, puis 20 s) : le succès arrive à 35 s
    await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
    expect(sansEspaces(puce.textContent)).toContain(sansEspaces(kwh(frais.production.total.p50_kwh)))
  }))

  it('O-7 — la relecture de la bande est PUBLIÉE : le Total du constructeur et le résumé « Avancé » reprennent le même résultat', () => avecMinuteursSimules(async () => {
    const frais = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    const recus = []
    const arreter = ecouterResultat(7, (r) => recus.push(r)) // le même abonnement que `useSimulationEtDuree` (Total, Avancé)
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: frais })
    await tours(2)
    await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
    expect(recus.length).toBeGreaterThanOrEqual(1)
    expect(recus[recus.length - 1]).toEqual(frais)
    arreter()
  }))

  it('Lot 25 — la relecture arrêtée (calepinage supprimé, 404) : la bande le dit en clair, plus « Simulation en cours »', () => avecMinuteursSimules(async () => {
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    calepinageApi.calepinages.resultat.mockRejectedValue(Object.assign(new Error('HTTP 404'), { response: { status: 404 } }))
    await tours(2)
    await waitFor(() => expect(within(puce).getByTestId('cal-puce-simulation-en-cours')).toHaveTextContent(PHRASE_SIMULATION_NON_SUIVIE))
    expect(puce).not.toHaveTextContent('Simulation en cours')
  }))

  it('O-7 — démontage : plus aucun appel, plus aucun minuteur', () => avecMinuteursSimules(async () => {
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    const { unmount } = rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    const avant = calepinageApi.calepinages.resultat.mock.calls.length
    await tours(2)
    expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeGreaterThan(avant) // la relecture tournait bien
    unmount()
    const appels = calepinageApi.calepinages.resultat.mock.calls.length
    await tours(6)
    expect(calepinageApi.calepinages.resultat.mock.calls.length).toBe(appels)
  }))

  /* Lot 25 / R1 — la MÊME pose porte deux numéros de version selon l'écran, avec les valeurs que donnent les VRAIS appelants :
     le Total du constructeur (`ToitureDesign.jsx`, `useSimulationEtDuree(id, enregistreLe)`) tient l'heure du NAVIGATEUR de la
     réponse d'enregistrement ; la bande (`CoqueAtelier.jsx` : `derniereVersionLe || enregistreLe`) l'heure du SERVEUR
     (`derniere_le`). Les deux écrans partagent UNE version : une seule requête en vol à la fois, une lecture par tour (pas
     deux), et le même chiffre au même moment. */
  it('R1 — le Total (heure du navigateur) et la bande (heure du serveur) partagent la relecture : une requête en vol, aucun décalage', () => avecMinuteursSimules(async () => {
    const frais = exempleContrat('calepinage', 'calepinage_resultat', 'exemple')
    const HEURE_NAVIGATEUR = '2026-12-15T10:00:00.412Z' // `new Date().toISOString()` à la réponse d'enregistrement
    const HEURE_SERVEUR = '2026-12-15T10:00:00.101000+00:00' // `versions.derniere_le`, servie
    servir({ resultat: PERIME_EN_COURS() })
    monterConstructeur()
    rendre({ enregistreLe: HEURE_SERVEUR })
    const total = renderHook(() => useSimulationEtDuree(7, HEURE_NAVIGATEUR))
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('Simulation en cours'))
    // Le serveur répond en 3 s ; la simulation finit au bout de 60 s.
    let fini = false
    let enVol = 0
    let maxEnVol = 0
    calepinageApi.calepinages.resultat.mockReset()
    calepinageApi.calepinages.resultat.mockImplementation(() => new Promise((resolve) => {
      enVol += 1
      maxEnVol = Math.max(maxEnVol, enVol)
      const reponse = { data: fini ? frais : PERIME_EN_COURS() }
      window.setTimeout(() => { enVol -= 1; resolve(reponse) }, 3000)
    }))
    await tours(13) // 65 s : tant que la simulation tourne
    // UNE boucle de relecture (3 s de réponse + 5 s d'attente = 8 s par tour, soit 8 lectures en 65 s) : jamais le double
    // (une boucle par écran, 16 lectures) ni deux requêtes en vol.
    expect(calepinageApi.calepinages.resultat.mock.calls.length).toBeLessThanOrEqual(10)
    expect(maxEnVol).toBe(1)
    fini = true
    const accord = () => expect((total.result.current.p50 != null) === /Production la première année/.test(puce.textContent)).toBe(true)
    for (let i = 0; i < 6; i += 1) { await tours(1); accord() } // jamais l'un « à jour » pendant que l'autre dit « en cours »
    await waitFor(() => expect(puce).toHaveTextContent('Production la première année'))
    expect(total.result.current.p50).toBe(frais.production.total.p50_kwh)
  }))

  it('puce : résultat publié INCOMPLET → l’estimation reste, et la simulation est CITÉE à côté (ACAL1914), jamais à sa place', async () => {
    const puce = await puceAvec({ simule: true, simulation_perimee: false,
      production: { total: { p50_kwh: 52695, complete: false } }, pose: { total_modules: 36 } })
    expect(puce).toHaveTextContent('Production · estimation')
    expect(puce).not.toHaveTextContent('Production la première année')
    await waitFor(() => expect(within(puce).getByTestId('cal-puce-simulation-incomplete')).toHaveTextContent('La simulation dit 52 695 kWh'))
    expect(puce).toHaveTextContent('borne haute')
    // ACAL1914 (revue) — incomplet pour une AUTRE raison (pertes manquantes) : aucun panneau non raccordé servi, aucune phrase dessus.
    expect(within(puce).getByTestId('cal-puce-simulation-incomplete')).not.toHaveTextContent('raccordé')
  })

  it('puce : résultat incomplet AVEC panneaux non raccordés servis → la phrase dit combien, et que l’estimation ne compte que les raccordés', async () => {
    const puce = await puceAvec({ simule: true, simulation_perimee: false,
      production: { total: { p50_kwh: 52695, complete: false }, hors_chaine: { modules: 2 } }, pose: { total_modules: 36 } })
    const phrase = await waitFor(() => within(puce).getByTestId('cal-puce-simulation-incomplete'))
    for (const t of ['La simulation dit 52 695 kWh', '2 panneaux posés non raccordés', 'ne compte que les panneaux raccordés']) expect(phrase).toHaveTextContent(t)
  })

  // Lot 59 (rejeu 25) — 0 kWh simulé (chaînes sous la plage de l'onduleur) : la puce garde la conception et dit LA réserve de Résultats.
  it('rejeu 25 — puce : pose simulée à 0 kWh → la réserve de Résultats (cause servie, geste), les chiffres de la conception gardés', async () => {
    const raison = 'par forte chaleur, la tension des panneaux (105,4 V) tombe sous la plage de travail de cet onduleur (150,0 V)'
    const puce = await puceAvec({ simule: true, simulation_perimee: false, production: { total: { p50_kwh: 0, complete: true } },
      electrique: { verdicts: [{ code: 'vmp_hot_over_mppt_min', conforme: false, raison }] }, pose: { total_modules: 36 } })
    const reserve = await waitFor(() => { const z = puce.querySelector('[data-zone="production-nulle"]'); expect(z).not.toBeNull(); return z })
    for (const t of ['La simulation ne trouve aucune production pour cette pose.', 'Cause : Par forte chaleur, la tension des panneaux (105,4 V)', 'à l’étape Électrique']) expect(reserve).toHaveTextContent(t)
    expect(puce).toHaveTextContent('Production · estimation')
  })

  it('puce : résultat périmé ou complet → aucune phrase « la simulation dit » (ACAL1914)', async () => {
    const puce = await puceAvec({ simule: true, simulation_perimee: true,
      production: { total: { p50_kwh: 52695, complete: false } }, pose: { total_modules: 36 } })
    expect(within(puce).queryByTestId('cal-puce-simulation-incomplete')).toBeNull()
    expect(puce.querySelector('[data-zone="production-nulle"]')).toBeNull()
  })

  it('puce : résultat périmé → l’estimation du constructeur, nommée « estimation »', async () => {
    const puce = await puceAvec({ simule: true, simulation_perimee: true,
      production: { total: { p50_kwh: 52695, complete: true } }, pose: { total_modules: 36 } })
    expect(puce).toHaveTextContent('Production · estimation')
    expect(puce).toHaveTextContent('11 480 kWh / an')
    expect(puce).not.toHaveTextContent('52 695')
  })

  // T4-X2-002 (rejeu X9) — même pose, simulation faite : après « Enregistrer », la bande passait de « Production la première
  // année 6 926 kWh » à une autre phrase sans rien dire. La simulation périmée est DITE, avec le geste pour la refaire.
  it('T4-X2-002 — simulation périmée : la bande dit « Simulation à refaire » et où la relancer, une fois', async () => {
    servir({ resultat: { simule: true, simulation_perimee: true,
      production: { total: { p50_kwh: 6926, complete: true } }, pose: { total_modules: 6 } } })
    monterConstructeur({ prod: '—', cover: '—' })
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent(
      'Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul. Relancez-la à l’étape Les résultats.'))
    expect(puce.textContent.split('Simulation à refaire').length).toBe(2)
  })

  // Reprise lot 22 — périmé parce que le fichier météo déposé est court (ni le toit ni un réglage n'a changé) : la bande dit la
  // VRAIE cause servie (`periode_meteo.message`), jamais « le toit ou un réglage de votre société a changé ».
  it('reprise lot 22 — périmé pour un fichier météo court : la bande dit la cause servie, pas « le toit ou un réglage »', async () => {
    const message = 'simulation périmée : ce résultat comptait comme une année les 7 mois (janvier à juillet) du fichier '
      + 'météo déposé ; il manque août à décembre. Relancez la simulation.'
    servir({ resultat: { simule: false, simulation_perimee: true, production: null, pose: null,
      periode_meteo: { mois: [1, 2, 3, 4, 5, 6, 7], manquants: [8, 9, 10, 11, 12], perimee: true, message } } })
    monterConstructeur({ prod: '—', cover: '—' })
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent(message))
    expect(puce).not.toHaveTextContent('le toit ou un réglage')
  })

  // R74-O5 — tel que servi : un résultat périmé est `simule: false` (contrat `exemple_perime`), production nulle.
  it('R74-O5 — résultat périmé servi `simule: false` : la bande dit « Simulation à refaire »', async () => {
    servir({ resultat: { simule: false, simulation_perimee: true, production: null, pose: null } })
    monterConstructeur({ prod: '—', cover: '—' })
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent(
      'Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul. Relancez-la à l’étape Les résultats.'))
    expect(puce.textContent.split('Simulation à refaire').length).toBe(2)
    expect(puce).not.toHaveTextContent('6 926')
  })

  it('ACAL2022 — pendant le dessin : « au prochain enregistrement » à la place de la production, jamais une estimation', async () => {
    monterConstructeur({ prod: '<span aria-hidden="true">—</span><span>production au prochain enregistrement</span>', cover: '—' }) // le DOM peint par `peindreTotalProduction`
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(puce).toHaveTextContent('au prochain enregistrement'))
    expect(puce).not.toHaveTextContent(/estimation|kWh/)
    expect(puce).toHaveTextContent('6,96 kWc') // seuls les panneaux et le kWc posés
    expect(within(puce).getByText('au prochain enregistrement')).toHaveClass('cal-valeur-texte') // en lettres : passe à la ligne
    document.getElementById('rp9-reco-prod').textContent = 'estimation pour une pose plein sud (inclinaison 20°)' // lot 90 (B29) — une phrase qui contient un chiffre n'en est pas un
    await waitFor(() => expect(within(puce).getByText('estimation pour une pose plein sud (inclinaison 20°)')).toHaveClass('cal-valeur-texte'), { timeout: 3000 })
  })

  // T4-X9-006 — la phrase débordait de la bande (une case de chiffre, sans retour à la ligne) et disait « 4,4 kWc » quand
  // la carte voisine disait « 4,40 kWc » : elle est lue sous les cartes du constructeur et dite UNE fois, en texte courant.
  it('M5 / T4-X9-006 — pose d’une autre taille : la bande dit la phrase en texte courant (deux décimales), aucune case « Production »', () => {
    monterConstructeur({ prod: '—', cover: '—', tailles: 'Production et économie calculées pour la conception du lead : 21,60 kWc — votre pose en compte 6,96 kWc.' })
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    const phrase = puce.querySelector('.cal-pan-puce-phrase')
    expect(phrase).toHaveTextContent('Production et économie calculées pour la conception du lead : 21,60 kWc — votre pose en compte 6,96 kWc.')
    expect(puce.textContent.split('calculées pour la conception').length).toBe(2) // une seule fois
    expect(puce).not.toHaveTextContent('prochain enregistrement')
    expect(puce).not.toHaveTextContent('Production · estimation') // aucune production en kWh n'est servie
  })

  // Lot 11 — la carte de pose du constructeur dit « N panneaux posés ne sont raccordés à aucune chaîne » : le panneau pas-à-pas la relit.
  it('Lot 11 — panneaux non raccordés : la bande dit la phrase du constructeur, et rien quand tous sont raccordés', () => {
    const PH = '2 panneaux posés ne sont raccordés à aucune chaîne : la production ne compte que les 10 panneaux raccordés.'
    monterConstructeur({ nonRaccordes: PH })
    rendre()
    expect(within(noeudCarte).getByTestId('cal-sur-carte-resume')).toHaveTextContent(PH)
  })

  it('Lot 11 — tous les panneaux raccordés : aucune phrase de non raccordés', () => {
    monterConstructeur({})
    rendre()
    expect(within(noeudCarte).getByTestId('cal-sur-carte-resume')).not.toHaveTextContent('raccordés à aucune chaîne')
  })

  // Rejeu L11 C10 (cal 78) — une simulation publiée de 6 panneaux, puis « Le plus de panneaux » : 30 posés, non enregistrés.
  // La bande gardait la pose PUBLIÉE (6 panneaux) et taisait la phrase du constructeur : la publication ne vaut que pour SA pose.
  it('rejeu L11 C10 — pose modifiée depuis la simulation publiée : la bande suit la pose posée et dit les non raccordés', async () => {
    const PH = '24 panneaux posés ne sont raccordés à aucune chaîne : la production ne compte que les 6 panneaux raccordés.'
    servir({ resultat: { simule: true, simulation_perimee: false,
      production: { total: { p50_kwh: 1000, kwc: 4.29, complete: true } }, pose: { total_modules: 6, kwc: 4.29 } } })
    monterConstructeur({ panneaux: '30 × 715 W', kwc: '21,45 kWc', nonRaccordes: PH })
    rendre({ builderApi: { serializeLayout: () => ({ zones: [{ geometry: { count: 30, kwc: 21.45 } }] }) } })
    await waitFor(() => expect(calepinageApi.calepinages.resultat).toHaveBeenCalled())
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    await waitFor(() => expect(within(puce).getByTestId('cal-puce-non-raccordes')).toHaveTextContent(PH))
    expect(puce).not.toHaveTextContent('Production la première année')
    expect(puce).toHaveTextContent('21,45 kWc')
  })

  it('ACAL2022 (T4-X2-009) — champ au sol : la bande dit qu’elle compte CE pan et donne le total du site', () => {
    monterConstructeur({ panneaux: '5 × 710 W', kwc: '3,55 kWc' })
    // le document : le toit (5 × 710 W) + un champ au sol de 18 modules — comme la barre projet « 23 panneaux · 16,33 kWc »
    const builderApi = { serializeLayout: () => ({
      zones: [{ geometry: { count: 5, kwc: 3.55 } }],
      poseSurfaces: [{ kind: 'sol', id: 'sol-1', engine: { modules: 18 }, moduleWc: 710 }],
    }) }
    rendre({ builderApi })
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(puce).toHaveTextContent('Panneaux · ce pan')
    expect(puce).toHaveTextContent('Puissance · ce pan')
    expect(puce).toHaveTextContent('Total du site')
    expect(puce).toHaveTextContent('23 panneaux · 16,33 kWc')
    cleanup()
    document.getElementById('faux-constructeur').remove()
    monterConstructeur({ panneaux: '5 × 710 W', kwc: '3,55 kWc' }) // un seul pan : ni « ce pan » ni total (rien de plus que la barre)
    rendre({ builderApi: { serializeLayout: () => ({ zones: [{ geometry: { count: 5, kwc: 3.55 } }] }) } })
    const seul = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    expect(seul).not.toHaveTextContent('ce pan')
    expect(seul).not.toHaveTextContent('Total du site')
  })

  it('ACAL2022 (T4-X2-001) — la carte « Couvrir la facture » nomme la conception ; la pose posée (autre module) se dit à part', async () => {
    // conception : 8 panneaux de 550 W = 4,40 kWc ; le pan porte un module de 710 W : 8 posés = 5,68 kWc, jamais « 8 panneaux 4,40 kWc » pour la pose.
    servir({ cible: { panneaux: 8, kwc: 4.4, module_wc: 550 } })
    monterConstructeur({ besoin: '8', panneaux: '8 × 710 W', kwc: '5,68 kWc', cover: '—', note: '' })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('8 panneaux · 4,40 kWc · Factures du lead'))
    expect(facture).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('[data-zone="pose-posee"]')).toHaveTextContent('Posé : 8 panneaux · 5,68 kWc')
    expect(facture).not.toHaveTextContent('5,68')
    // même module : aucune seconde phrase
    cleanup()
    document.getElementById('faux-constructeur').remove()
    monterConstructeur({ besoin: '8', panneaux: '8 × 550 W', kwc: '4,40 kWc', cover: '—', note: '' })
    rendre()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('8 panneaux · 4,40 kWc · Factures du lead'))
    expect(document.querySelector('[data-zone="pose-posee"]')).toBeNull()
  })

  // ACAL1981 — la légende ne décrit que des panneaux TEINTÉS ; l'étape allume la carte d'accès à l'entrée (maquette).
  // Suites des écrans v2 (24/11) — éteinte d'un clic sur son titre, la carte d'accès ne se rallumait plus qu'en « Avancé » :
  // la légende disparaissait avec son bouton. Le BOUTON reste où la maquette pose la légende ; dégradé et bornes, eux, ne
  // décrivent que des panneaux teintés.
  it('aucun panneau teinté ⇒ ni dégradé ni bornes, mais le bouton « Ensoleillement de chaque panneau » reste ; l’entrée allume, la sortie rend', () => {
    const { espion } = monterConstructeur()
    const carte = espion('#rp9-heatmap-toggle')
    const { unmount } = rendre()
    expect(carte).toHaveBeenCalledTimes(1) // allumée à l'entrée (le faux script ne bascule pas : rien n'est teinté)
    const bloc = within(noeudCarte).getByTestId('cal-carte-soleil')
    expect(bloc.querySelector('.cal-pan-degrade')).toBeNull()
    expect(bloc).not.toHaveTextContent('Plein soleil')
    const titre = within(bloc).getByRole('button', { name: 'Ensoleillement de chaque panneau' })
    expect(titre).toHaveAttribute('aria-pressed', 'false')
    expect(titre).toHaveAttribute('title', 'Colorer les panneaux')
    fireEvent.click(titre) // se rallume d'ici, sans passer par « Avancé »
    expect(carte).toHaveBeenCalledTimes(2)
    document.getElementById('rp9-heatmap-toggle').setAttribute('aria-pressed', 'false')
    expect(within(noeudCarte).getByRole('button', { name: 'Lire la journée' })).toBeInTheDocument() // le lecteur reste
    document.getElementById('rp9-heatmap-toggle').setAttribute('aria-pressed', 'true')
    unmount()
    expect(carte).toHaveBeenCalledTimes(3) // éteinte en sortie : l'Électrique teint par chaîne (ACAL1621)
  })

  it('légende d’ensoleillement : titre, dégradé, bornes ; le titre est le vrai bouton « carte d’accès solaire »', () => {
    choisirPaletteAcces('atelier') // posée par le démarrage de l'atelier (useAtelierBoot), plus par l'étape
    const { espion } = monterConstructeur({ carte: true })
    const carte = espion('#rp9-heatmap-toggle')
    rendre()
    const bloc = within(noeudCarte).getByTestId('cal-carte-soleil')
    const titre = within(bloc).getByRole('button', { name: 'Ensoleillement de chaque panneau' })
    for (const mot of ['Ombragé', 'Plein soleil']) expect(bloc).toHaveTextContent(mot)
    // la rampe de la maquette (palette « atelier » posée par l'écran), lue de la MÊME fonction que la carte
    const fond = bloc.querySelector('.cal-pan-degrade').style.background
    expect(fond).toContain('rgb(0, 34, 78) 0%')
    expect(fond).toContain('rgb(254, 232, 56) 100%')
    expect(bloc).not.toHaveTextContent('Touchez le titre')
    fireEvent.click(titre)
    expect(carte).toHaveBeenCalledTimes(1)
  })

  it('lecteur du soleil : ▶, curseur d’heure, date et saisons renvoyés aux vrais contrôles', () => {
    const { espion } = monterConstructeur({ heureMax: '19' })
    const lecture = espion('#rp9-sun-play-day')
    const heure = espion('#rp9-sun-hour', 'input')
    const ete = espion('[data-sun-season="summer"]')
    rendre()
    const bloc = within(noeudCarte).getByTestId('cal-carte-soleil')
    expect(bloc).toHaveTextContent('21 décembre · 15 h')
    expect(bloc).toHaveTextContent('6 h')
    expect(bloc).toHaveTextContent('19 h') // bornes lues sur le vrai curseur
    expect(within(bloc).getByRole('slider').style.getPropertyValue('--cal-pan-rempli')).toBe('69%')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Lire la journée' }))
    expect(lecture).toHaveBeenCalledTimes(1)
    fireEvent.change(within(bloc).getByRole('slider'), { target: { value: '9' } })
    expect(document.getElementById('rp9-sun-hour').value).toBe('9')
    expect(heure).toHaveBeenCalledTimes(1)
    expect(within(bloc).getByRole('button', { name: 'Hiver' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Été' }))
    expect(ete).toHaveBeenCalledTimes(1)
  })
})

/* ACAL1519 — « K-COLONNE-ETROITE » : les grilles du panneau de droite (bloc « Total — toutes les zones »,
   bandeau de « Déplacer les panneaux ») suivent la largeur de la COLONNE (colonnes automatiques), jamais un
   point de rupture de la fenêtre. Prouvé sur le DOM RENDU. */
describe('panneau de droite — grilles suivant la colonne, pas la fenêtre (ACAL1519)', () => {
  const POINT_DE_RUPTURE = /(?:^|\s)(?:sm|md|lg|xl|2xl):grid-cols-/
  const AUTO = 'grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]'

  it('le bloc « Total » et la pose rendent des grilles à colonnes automatiques sans classe de fenêtre', async () => {
    const { default: InspecteurBuilder } = await import('../../InspecteurBuilder.jsx')
    const { default: BuilderPose } = await import('../../BuilderPose.jsx')
    const { container } = render(<MemoryRouter><InspecteurBuilder estCalepinage /><BuilderPose /></MemoryRouter>)
    for (const id of ['rp9-areas-window', 'rp9-layout-panel']) {
      const grilles = [...container.querySelector(`#${id}`).querySelectorAll('dl')]
        .filter((el) => el.className.includes('grid-cols-['))
      expect(grilles.length, `${id} : grille à colonnes automatiques`).toBeGreaterThanOrEqual(1)
      for (const g of grilles) expect(g.className).toContain(AUTO)
    }
    // Le bloc « Affiner ma consommation » (#rp9-cons-window) vient du balisage partagé @roofpro : hors périmètre.
    for (const el of container.querySelectorAll('[class*="grid-cols-"]')) {
      if (el.closest('#rp9-cons-window')) continue
      expect(el.className, 'grille liée à la largeur de la fenêtre').not.toMatch(POINT_DE_RUPTURE)
    }
  })
})

/* T4-X8-008 — Expert au téléphone tactile : « Placement libre » demande une carte visible (« Cliquez sur le toit… (Échap) ») ;
   elle n'a que 63 px sous le tiroir. Le geste n'est pas offert, et UNE phrase dit où il se fait. Rien ne change ailleurs. */
describe('T4-X8-008 — le placement libre n’est pas offert au téléphone tactile', () => {
  afterEach(() => { delete window.matchMedia })
  const doubler = (tactile, telephone) => {
    window.matchMedia = (q) => ({
      matches: (q === '(hover: none) and (pointer: coarse)' && tactile) || (q === '(max-width: 639px)' && telephone),
      media: q, addEventListener() {}, removeEventListener() {},
    })
  }
  for (const [nom, tactile, telephone, offert] of [
    ['téléphone tactile', true, true, false], ['tablette tactile', true, false, true], ['petite fenêtre à la souris', false, true, true],
  ]) {
    it(`${nom} : placement libre ${offert ? 'offert' : 'non offert, la phrase le dit'}`, async () => {
      doubler(tactile, telephone)
      const { default: BuilderPose } = await import('../../BuilderPose.jsx')
      const { container } = render(<MemoryRouter><BuilderPose expert /></MemoryRouter>)
      expect(container.querySelector('#rp9-layout-mode-free').hidden).toBe(!offert)
      expect(container.querySelector('#rp9-free-add').hidden).toBe(!offert)
      const phrase = screen.queryByTestId('cal-placement-libre-ailleurs')
      if (offert) expect(phrase).toBeNull()
      else expect(phrase).toHaveTextContent(/^Le placement libre se fait sur une tablette ou au bureau\.$/)
    })
  }
})

describe('retraits du panneau de droite — règle CSS suivant la colonne (ACAL1519)', () => {
  it('.rp9-host .rp9-setbacks : colonnes automatiques, aucune règle de fenêtre ne la redéfinit', async () => {
    // (`?raw` rend '' sous vitest : la feuille est lue du disque puis chargée dans le DOM de test.)
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/roofbuilder.css`, 'utf8')
    const style = document.createElement('style')
    style.textContent = css
    document.head.appendChild(style)
    try {
      const regles = [...style.sheet.cssRules]
      const bloc = regles.find((r) => r.selectorText === '.rp9-host .rp9-setbacks')
      expect(bloc, 'règle .rp9-host .rp9-setbacks').toBeTruthy()
      expect(bloc.cssText).toMatch(/auto-fit/)
      const enFenetre = regles.filter((r) => r.type === 4 /* CSSMediaRule */)
        .flatMap((m) => [...m.cssRules]).filter((r) => (r.selectorText || '').includes('.rp9-setbacks'))
      expect(enFenetre).toHaveLength(0)
    } finally {
      style.remove()
    }
  })
})

/* ACAL1524 / ACAL1443 — la feuille de l'atelier est chargée dans le DOM de test et lue par getComputedStyle. */
describe('feuille de l’atelier — boutons refusés et champs de la photo (ACAL1524, ACAL1443)', () => {
  let style
  beforeEach(async () => {
    const { readFileSync } = await import('node:fs')
    style = document.createElement('style')
    style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/roofbuilder.css`, 'utf8')
    document.head.appendChild(style)
  })
  afterEach(() => { style.remove(); document.body.innerHTML = '' })

  it('ACAL1524 : un bouton rp9-btn désactivé se distingue d’un bouton actif, « Déplacer » compris', () => {
    document.body.innerHTML = `<div class="rp9-host">
      <button id="actif" class="rp9-btn">a</button><button id="off" class="rp9-btn" disabled>b</button>
      <button id="rp9-layout-toggle" disabled>c</button><button id="toggle-actif" class="x">d</button>
      <p id="motif" class="rp9-motif-refus">m</p></div>`
    const cs = (id) => getComputedStyle(document.getElementById(id))
    for (const id of ['off', 'rp9-layout-toggle']) {
      expect(cs(id).borderStyle, id).toBe('dashed')
      expect(cs(id).cursor, id).toBe('not-allowed')
      expect(cs(id).background, id).toContain('--muted')
      expect(cs(id).color, id).toContain('--muted-foreground')
      expect(cs(id).opacity, `${id} : l'opacité seule rendait le refus invisible`).toBe('1')
    }
    expect(cs('actif').borderStyle).not.toBe('dashed')
    expect(cs('actif').cursor).not.toBe('not-allowed')
    expect(cs('motif').color).toContain('--muted-foreground')
  })

  it('ACAL1443 : .rp9-image-capture-input est un vrai champ (bordure, fond, 44 px)', () => {
    document.body.innerHTML = '<div class="rp9-host"><input id="champ" class="rp9-image-capture-input"></div>'
    const c = getComputedStyle(document.getElementById('champ'))
    // jsdom ne déplie pas `border: 1px solid var(--…)` : on lit la règle qui s'applique à l'élément.
    const regle = [...style.sheet.cssRules].find((r) => r.selectorText && document.getElementById('champ').matches(r.selectorText))
    expect(regle, 'règle appliquée au champ').toBeTruthy()
    expect(regle.style.getPropertyValue('border')).toMatch(/^1px solid/)
    expect(c.background).toContain('--muted')
    expect(parseFloat(c.minHeight)).toBeGreaterThanOrEqual(2.75)
  })

  it('ACAL2030 — Expert : chaque champ du constructeur a un libellé et le cadre du champ du Guidé', () => {
    document.body.innerHTML = `<div class="rp9-host cal-coque" data-expert="1">
      <div id="rp9-studio"><form id="rp9-search"><label for="rp9-address" class="sr-only">Adresse</label>
        <div><input id="rp9-address" type="text">
          <label class="rp9-image-capture">Date de la photo (AAAA-MM-JJ) <input id="rp9-image-date" type="text" class="rp9-image-capture-input"></label></div></form>
      <aside id="rp9-studio-inspecteur"><details id="rp9-chassis" open><summary>Avancé — châssis N × M</summary>
        <label class="flex min-h-11" for="rp9-chassis-rangs">Rangs par châssis<input type="text" id="rp9-chassis-rangs" class="rp9-input w-24"></label>
        <input data-cons-charge-champ="km_par_jour" aria-label="Kilomètres par jour"></details></aside></div></div>`
    // La DERNIÈRE règle de la feuille qui vise l'élément et déclare la propriété (jsdom ne déplie pas les raccourcis).
    const vise = (el, sel) => { try { return el.matches(sel) } catch { return false } } // pseudo-éléments inconnus de jsdom
    const valeur = (el, prop) => [...style.sheet.cssRules]
      .filter((r) => r.selectorText && vise(el, r.selectorText) && r.style.getPropertyValue(prop))
      .map((r) => r.style.getPropertyValue(prop)).pop()
    for (const champ of document.querySelectorAll('input')) {
      const nom = (champ.labels?.[0]?.textContent || champ.getAttribute('aria-label') || '').trim()
      expect(nom, `${champ.id || champ.outerHTML} : libellé`).not.toBe('')
      expect(valeur(champ, 'border'), `${nom} : cadre`).toBe('1px solid var(--cal-filet-fort)')
      expect(valeur(champ, 'background'), `${nom} : fond`).toBe('var(--cal-surface)')
      expect(valeur(champ, 'border-radius'), `${nom} : rayon`).toBe('var(--cal-rayon-champ)')
      expect(valeur(champ, 'min-height'), `${nom} : hauteur`).toBe('44px')
    }
    // L'adresse : son libellé « Adresse » est VISIBLE en Expert (plus seulement pour les lecteurs d'écran).
    expect(valeur(document.querySelector('label[for="rp9-address"]'), 'position')).toBe('static')
    // Guidé : rien ne change (le cadre est celui de l'Expert et de la feuille « Avancé » seulement).
    document.querySelector('.cal-coque').dataset.expert = '0'
    expect(valeur(document.getElementById('rp9-chassis-rangs'), 'background')).not.toBe('var(--cal-surface)')
  })

  // Lot 20 — le panneau des zones (obstaclesUi.ts : « Zone préférée », « Gabarit réglementaire », liste « Interdite — … »)
  // débordait de la colonne de droite : boutons à une ligne, libellé + liste sans `min-width: 0`, listes plus larges que le
  // panneau. Chaque pièce doit pouvoir rétrécir à la colonne et replier son texte.
  it('Lot 20 — le panneau des zones tient dans la colonne : texte replié, min-width 0, liste à la largeur du panneau', () => {
    document.body.innerHTML = `<div class="rp9-host"><div id="rp9-zone-panel" class="rp9-zone-panel mt-2">
      <div class="flex flex-wrap gap-2"><button id="ajout" type="button" data-zone-add="PREFEREE" class="rp9-btn">Zone préférée</button></div>
      <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <label id="gabarit-libelle" class="inline-flex items-center gap-1" for="rp9-zone-gabarit">Gabarit réglementaire
          <select id="rp9-zone-gabarit" class="rp9-input"></select></label>
        <button id="poser" type="button" class="rp9-btn">Poser une zone depuis ce gabarit</button></div>
      <ul id="rp9-zone-list" class="mt-2 flex flex-col gap-1 text-xs"><li id="ligne" class="flex flex-wrap items-center gap-2 border p-2">
        <select id="nature" class="rp9-input"><option>Interdite — retirée du posable — le compte baisse</option></select></li></ul></div></div>`
    const vise = (el, sel) => { try { return el.matches(sel) } catch { return false } }
    const valeur = (id, prop) => [...style.sheet.cssRules]
      .filter((r) => r.selectorText && vise(document.getElementById(id), r.selectorText) && r.style.getPropertyValue(prop))
      .map((r) => r.style.getPropertyValue(prop)).pop()?.replace(/^0px$/, '0')
    expect(valeur('rp9-zone-panel', 'min-width')).toBe('0')
    expect(valeur('rp9-zone-panel', 'max-width')).toBe('100%')
    for (const id of ['ajout', 'poser']) {
      expect(valeur(id, 'white-space'), `${id} : texte replié`).toBe('normal')
      expect(valeur(id, 'max-width'), id).toBe('100%')
    }
    for (const id of ['gabarit-libelle', 'rp9-zone-list', 'ligne']) expect(valeur(id, 'min-width'), id).toBe('0')
    expect(valeur('rp9-zone-list', 'width')).toBe('100%')
    for (const id of ['rp9-zone-gabarit', 'nature']) {
      expect(valeur(id, 'min-width'), id).toBe('0')
      expect(valeur(id, 'max-width'), id).toBe('100%')
    }
  })
})

/* ACAL1340 — la palette d'ensoleillement n'est PAS posée par l'étape Panneaux : le démarrage de l'atelier
   (`useAtelierBoot`, couvert par ToitureDesign.calepinage.test.jsx « F6 ») la pose pour toute étape et pour le
   mode Expert. Charger le module de l'étape ne doit rien changer à la palette active (le site public garde
   la sienne). */
describe('palette d’ensoleillement — posée au démarrage, sans passer par l’étape', () => {
  it('charger l’étape Panneaux ne touche pas la palette active (rouge → vert du site conservé)', async () => {
    vi.resetModules()
    const moteur = await import('@rooflib/shadingEngine')
    moteur.choisirPaletteAcces('site')
    await import('./EtapePanneaux')
    expect(moteur.couleurAccesActive(0)).toEqual(moteur.solarAccessColorRGB(0))
  })
})

/* ACAL1818 / ACAL1906 — le curseur « Heure du soleil » se touche sur 44 px, QUEL QUE SOIT le pointeur (le relevé a mesuré 17 px sur
   un téléphone émulé qui n'était pas `pointer: coarse`) ; la piste dessinée garde ses 6 px et la carte sa hauteur. Le curseur
   est RENDU par l'étape ; les feuilles 49 + 50 + 52 sont chargées dans le DOM de test et lues par getComputedStyle. */
describe('curseur « Heure du soleil » — zone tactile (ACAL1818, ACAL1906)', () => {
  it('le curseur rendu a une zone de 44 px sans media query ; sa piste se dessine dans les 6 px du contenu ; la marge rend la hauteur', async () => {
    const { readFileSync } = await import('node:fs')
    const style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '52-etape-panneaux.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    document.body.classList.add('cal-coque')
    try {
      monterConstructeur()
      rendre()
      const curseur = await screen.findByRole('slider', { name: 'Heure du soleil' })
      const c = getComputedStyle(curseur)
      const [haut, haut1, bas] = [c.height, c.paddingTop, c.paddingBottom].map(parseFloat)
      expect(haut, 'zone tactile').toBeGreaterThanOrEqual(44)
      expect(haut - haut1 - bas, 'la piste reste fine : 6 px de contenu').toBe(6)
      expect(c.backgroundClip).toBe('content-box')
      // La carte ne grandit pas : zone − marges négatives = la piste de 6 px d'avant.
      expect(haut + parseFloat(c.marginTop) + parseFloat(c.marginBottom)).toBe(6)
    } finally {
      style.remove()
      document.body.classList.remove('cal-coque')
    }
  })
})

/* ACAL1829 — l'étape Panneaux à sa maquette v2 : cartes de taille (Archivo, chiffres gras, choisie = filet bleu nuit sur
   papier), sens de pose à pictogrammes, légende 268 × 56, vignette du panneau, alerte « À surveiller », chiffres à unité
   réduite. Le panneau est RENDU ; les feuilles 49 + 50 + 52 sont chargées dans le DOM de test et lues par getComputedStyle. */
describe('ACAL1829 — l’étape Panneaux à sa maquette v2', () => {
  let style
  beforeEach(async () => {
    const { readFileSync } = await import('node:fs')
    style = document.createElement('style')
    style.textContent = ['49-jetons-v2.css', '50-coque-atelier.css', '52-etape-panneaux.css']
      .map((f) => readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${f}`, 'utf8')).join('\n')
    document.head.appendChild(style)
    document.body.classList.add('cal-coque') // les feuilles de la coque visent `.cal-coque …`
  })
  afterEach(() => { style.remove(); document.body.classList.remove('cal-coque') })
  const cs = (el) => getComputedStyle(el)

  it('cartes de taille : titre Archivo, chiffres en gras, choisie sur papier ; l’autre carte blanche', async () => {
    monterConstructeur()
    servir({ cible: { panneaux: 12, kwc: 6.96, module_wc: 580, couverture_pct: { valeur: 82, unite: '%', etat: 'servi' } } }) // ACAL1917
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    await waitFor(() => expect(facture).toHaveTextContent('12 panneaux · 6,96 kWc'))
    expect([...facture.querySelectorAll('b')].map((b) => b.textContent)).toEqual(['12', '6,96', '82 %'])
    // Lot 69 (ACAL1829) — la police titre de l'atelier (Archivo d'abord) ; la pile globale n'est plus qu'un repli.
    expect(cs(facture.querySelector('.cal-pan-option-nom')).fontFamily).toBe('var(--cal-police-titre, var(--font-display))')
    expect(cs(facture).borderRadius).toBe('14px')
    expect(facture).toHaveAttribute('aria-pressed', 'true')
    expect(cs(facture).background).toContain('--cal-choisi-fond')
    const max = screen.getByTestId('cal-panneaux-option-max')
    expect(cs(max).borderRadius).toBe('14px')
    expect(cs(max).background).toContain('--cal-surface')
    expect(cs(document.querySelector('.cal-pan-badge')).borderRadius).toBe('11px')
  })

  it('T4-X8-011 — la phrase de la conception se replie : ni troncature ni ligne unique sur une phrase qui porte un nombre', async () => {
    monterConstructeur({ besoin: '12' })
    document.getElementById('rp9-pan-module-select').value = 'produit-1'
    const catalogue = [{ ...CATALOGUE[0], module: { ...CATALOGUE[0].module, pmaxWc: 710 } }]
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: {
      modules: catalogue, panneaux_selon_watt: { 710: 6 }, kwc_selon_watt: { 710: 4.26 } } })
    calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: {
      cible_factures: { panneaux: 8, kwc: 4.4, module_wc: 550 }, refus: '', calcul_en_cours: false } })
    rendre()
    const facture = screen.getByTestId('cal-panneaux-option-facture')
    const phrase = await waitFor(() => {
      const el = facture.querySelector('[data-zone="conception-du-lead"]')
      expect(el).not.toBeNull()
      return el
    })
    for (const el of [phrase, ...facture.querySelectorAll('.cal-pan-option-ligne > span')]) {
      expect(el.className).not.toMatch(/truncate|ellipsis/)
    }
    expect(cs(phrase).whiteSpace).not.toBe('nowrap')
    expect(cs(phrase).textOverflow).not.toBe('ellipsis')
    expect(cs(phrase).overflow).not.toBe('hidden')
    expect(phrase.closest('.cal-pan-option-ligne')).toBeNull() // jamais dans la ligne des chiffres (ses morceaux ne se coupent pas)
  })

  it('sens de pose : pictogrammes portrait et paysage, « Au mieux » sans ; segments de 44 px sur piste v2', () => {
    monterConstructeur()
    rendre()
    const groupe = screen.getByRole('group', { name: 'Sens de pose' })
    const [portrait, paysage, auto] = within(groupe).getAllByRole('button')
    expect(portrait.querySelector('svg')).not.toBeNull()
    expect(paysage.querySelector('svg')).not.toBeNull()
    expect(auto.querySelector('svg')).toBeNull()
    expect(cs(portrait).height).toBe('44px')
    expect(cs(groupe).borderRadius).toBe('var(--cal-rayon-tuile)')
  })

  it('légende : 268 × 56, rayon 18, mots seuls (aucun accès par module n’est servi, aucun chiffre inventé)', () => {
    monterConstructeur({ carte: true })
    rendre()
    const legende = document.querySelector('.cal-pan-legende')
    expect(cs(legende).width).toBe('268px')
    expect(cs(legende).minHeight).toBe('56px')
    expect(cs(legende).borderRadius).toBe('var(--cal-rayon-outils)')
    expect(legende).toHaveTextContent('Ensoleillement de chaque panneauOmbragéPlein soleil')
    expect(legende.textContent).not.toMatch(/\d/)
  })

  it('modèle : vignette du panneau à gauche du nom, carte de 64 px', async () => {
    monterConstructeur()
    rendre()
    const bouton = screen.getByRole('button', { name: /Panneau Modèle/ })
    const vignette = bouton.querySelector('.cal-pan-vignette')
    expect(vignette).not.toBeNull()
    expect(vignette.compareDocumentPosition(bouton.querySelector('.cal-pan-module-texte')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cs(bouton).height).toBe('64px')
    expect(cs(bouton).borderRadius).toBe('12px')
  })

  it('alerte d’ombrage : carte « à surveiller » aux jetons, deux pastilles de panneaux, boutons de 44 px', () => {
    monterConstructeur({ ombre: 2 })
    rendre()
    const alerte = screen.getByTestId('cal-panneaux-ombre')
    expect(cs(alerte).background).toContain('--cal-surveiller-fond')
    expect(alerte.querySelectorAll('.cal-pan-alerte-pastille > span')).toHaveLength(2)
    expect(cs(within(alerte).getByRole('button', { name: 'Garder' })).height).toBe('44px')
  })

  it('puce : l’unité des chiffres est réduite et grise, le texte reste celui du constructeur', () => {
    monterConstructeur()
    rendre()
    const puce = within(noeudCarte).getByTestId('cal-sur-carte-resume')
    const puissance = [...puce.querySelectorAll('.cal-indicateur')].find((n) => n.textContent.startsWith('Puissance'))
    expect(puissance.querySelector('.cal-unite')).toHaveTextContent('kWc')
    expect(puissance.querySelector('.cal-indicateur-valeur')).toHaveTextContent('6,96 kWc')
    expect(cs(puissance.querySelector('.cal-unite')).fontSize).toBe('0.8125rem')
    expect(cs(puce).minHeight).toBe('62px') // R92-02 : plancher de la maquette, une valeur en mots fait grandir
  })
})

/* T3-VAGUEC / T3-VAGUEC2 (S3) — l'en-tête de pose (« 16 panneaux · 11,36 kWc · 1 onduleur 5 kW ») lisait le résultat SERVI :
   après un changement de module ou des retraits, il restait sur l'ancienne pose jusqu'à l'enregistrement. Tant que la scène
   n'est pas enregistrée, il dit la pose que la carte AFFICHE (lue sur le constructeur, comme « Pose actuelle »). */
describe('en-tête de pose — suit la pose affichée tant que la scène n’est pas enregistrée', () => {
  const servi = { pose: { total_modules: 16, kwc: 11.36 }, electrique: { onduleurs: [{ nombre: 1, taille_kw: 5 }] } }

  it('sousTitrePose : la pose vivante prime sur la servie ; un retrait total dit « Aucun panneau posé »', () => {
    expect(sousTitrePose(servi)).toBe('16 panneaux · 11,36 kWc · 1 onduleur 5 kW')
    expect(sousTitrePose(servi, { panneaux: 5, kwc: '3,60 kWc' })).toBe('5 panneaux · 3,60 kWc · 1 onduleur 5 kW — enregistré : 16 panneaux · 11,36 kWc')
    expect(sousTitrePose(servi, { panneaux: 1, kwc: null })).toBe('1 panneau · 1 onduleur 5 kW — enregistré : 16 panneaux · 11,36 kWc') // rien d’inventé : pas de kWc lu
    expect(sousTitrePose(servi, { panneaux: 0, kwc: '0,00 kWc' })).toBe('aucun panneau — enregistré : 16 panneaux · 11,36 kWc')
    expect(sousTitrePose(servi, null)).toBe('16 panneaux · 11,36 kWc · 1 onduleur 5 kW')
  })

  it('R70 — l’en-tête d’un lead de pompage ne dit jamais « onduleur » (un devis de pompage n’en a pas)', () => {
    expect(sousTitrePose(servi, null, { pompage: true })).toBe('16 panneaux · 11,36 kWc')
    expect(sousTitrePose(servi, { panneaux: 5, kwc: '3,60 kWc' }, { pompage: true })).toBe('5 panneaux · 3,60 kWc — enregistré : 16 panneaux · 11,36 kWc')
    expect(sousTitrePose(servi, null, { pompage: true })).not.toMatch(/onduleur/)
    // hors pompage, rien ne change : l'onduleur servi reste dit
    expect(sousTitrePose(servi, null, { pompage: false })).toBe('16 panneaux · 11,36 kWc · 1 onduleur 5 kW')
  })

  /* T4-U4-016 / T4-U4-024 — UN compte : pans + champ au sol + ombrière, lu sur le DOCUMENT du constructeur (la carte
     « Recommandation » ne compte que le pan), suivi quand le document change — pas seulement après un rechargement. */
  it('T4-U4-016 / T4-U4-024 — avec le constructeur : pan 12 + sol 28 + ombrière 16 = « 56 panneaux · 39,76 kWc », suivi', async () => {
    monterConstructeur({ panneaux: '12 × 710 W', kwc: '8,52 kWc' })
    const pan = { id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]], geometry: { count: 12, kwc: 8.52 } }
    const sol = { kind: 'sol', id: 'sol-1', moduleWc: 710, engine: { modules: 28 } }
    const omb = { kind: 'ombriere', id: 'omb-1', moduleWc: 710, engine: { modules: 16 } }
    let doc = { zones: [pan], poseSurfaces: [sol] }
    const builderApi = { serializeLayout: () => doc }
    const { result } = renderHook(() => usePoseVivante(true, builderApi))
    expect(result.current).toEqual({ panneaux: 40, kwc: '28,40 kWc' })
    doc = { zones: [pan], poseSurfaces: [sol, omb] } // « Enregistrer l'ombrière » : la carte du pan ne bouge pas
    await waitFor(() => expect(result.current).toEqual({ panneaux: 56, kwc: '39,76 kWc' }), { timeout: 3000 })
    expect(sousTitrePose({ pose: { total_modules: 54, kwc: 38.34 } }, result.current)).toBe('56 panneaux · 39,76 kWc — enregistré : 54 panneaux · 38,34 kWc')
  })

  it('usePoseVivante : lit la carte du constructeur, la suit quand le module change, se tait hors scène modifiée', async () => {
    monterConstructeur({ panneaux: '16 × 710 W', kwc: '11,36 kWc' })
    const { result, rerender } = renderHook(({ actif }) => usePoseVivante(actif), { initialProps: { actif: true } })
    expect(result.current).toEqual({ panneaux: 16, kwc: '11,36 kWc' })
    act(() => {
      document.getElementById('rp9-reco-panels').textContent = '5 × 720 W'
      document.getElementById('rp9-reco-kwc').textContent = '3,60 kWc'
    })
    await waitFor(() => expect(result.current).toEqual({ panneaux: 5, kwc: '3,60 kWc' }))
    act(() => { document.getElementById('rp9-reco-panels').textContent = '—' }) // la carte n'affirme plus rien
    await waitFor(() => expect(result.current).toBeNull())
    rerender({ actif: false })
    expect(result.current).toBeNull()
  })
})

/* T4-X7-012 (décision du 25/11 : « Add a button ») — en Guidé, retirer un panneau demandait de passer en Expert
   (« Un de moins »). Le bouton renvoie au script le besoin = pose affichée − 1 (le script choisit le panneau) ; grisé
   avec sa raison quand rien ne peut partir. */
describe('étape Panneaux — « Retirer un panneau » (T4-X7-012)', () => {
  it('renvoie au script la pose − 1', () => {
    const { espion } = monterConstructeur({ besoin: '12', panneaux: '12 × 580 W', kwc: '6,96 kWc' })
    const surInput = espion('#rp9-need-input', 'input'), surChange = espion('#rp9-need-input', 'change')
    rendre()
    const bouton = within(ouvrirDisposition()).getByTestId('cal-panneaux-retirer-un')
    expect(bouton).toHaveTextContent('Retirer un panneau')
    expect(bouton).toBeEnabled()
    fireEvent.click(bouton)
    expect(surInput).toHaveBeenCalledTimes(1); expect(surChange).toHaveBeenCalledTimes(1) // saisie validée : ce geste a son propre pas d'Annuler
    expect(document.getElementById('rp9-need-input').value).toBe('11')
  })

  it('lot 42 (ACAL1293) — disposition fermée : 6 contrôles comme la maquette ; Tab + Entrée sur son titre montre « Retirer un panneau »', async () => {
    monterConstructeur({ besoin: '12', panneaux: '12 × 580 W', kwc: '6,96 kWc' })
    const { container } = rendre()
    await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent('12 panneaux'))
    const controles = () => [...container.querySelectorAll('button, a[href], input, select, textarea, [role=tab]')]
    // le module, puis ses cinq choix ; ni Actualiser (calcul fini), ni les contrôles de la disposition, ni « Retirer un panneau »
    expect(controles().map((b) => b.dataset.testid ?? b.textContent).slice(1)).toEqual(['cal-panneaux-option-facture', 'cal-panneaux-option-max', 'Portrait', 'Paysage', 'Au mieux'])
    const titre = screen.getByText('Personnaliser la disposition'); titre.focus() // atteint au Tab ; Entrée sur un <summary> = ce clic
    expect(document.activeElement).toBe(titre); fireEvent.click(titre)
    expect(within(screen.getByTestId('cal-panneaux-disposition')).getByRole('button', { name: 'Retirer un panneau' })).toBeEnabled()
    expect(controles()).toHaveLength(10) // + Annuler, Rétablir, Ajouter et Retirer un panneau (pas de select d'alignement monté ici)
  })

  it('« le plus de panneaux » : part de la pose (9), jamais du besoin de la facture affiché (12)', () => {
    monterConstructeur({ besoin: '12', lePlus: true, panneaux: '9 × 710 W', kwc: '6,39 kWc',
      note: 'Le plus de panneaux possible : 9 posés.' })
    rendre()
    fireEvent.click(within(ouvrirDisposition()).getByTestId('cal-panneaux-retirer-un'))
    expect(document.getElementById('rp9-need-input').value).toBe('8')
  })

  it('grisé avec sa raison : lecture seule, aucun panneau, un seul panneau, aucune taille choisie', () => {
    const cas = [
      [{}, { lectureSeule: true }, 'Lecture seule : la conception ne peut pas être modifiée.'],
      [{ panneaux: '—', kwc: '—' }, {}, 'Aucun panneau posé à retirer.'],
      [{ besoin: '1', panneaux: '1 × 580 W', kwc: '0,58 kWc' }, {}, 'Il reste un seul panneau sur ce pan : il ne se retire pas ici.'],
      [{ besoin: '—', besoinDesactive: true }, {}, 'Choisissez d’abord une taille ci-dessus.'],
    ]
    for (const [constructeur, props, raison] of cas) {
      const { espion } = monterConstructeur(constructeur)
      const surInput = espion('#rp9-need-input', 'input')
      rendre(props)
      const bouton = within(ouvrirDisposition()).getByTestId('cal-panneaux-retirer-un')
      expect(bouton).toBeDisabled()
      expect(bouton).toHaveAttribute('title', raison)
      expect(document.querySelector('[data-zone="retrait-impossible"]')).toHaveTextContent(raison)
      fireEvent.click(bouton)
      expect(surInput).not.toHaveBeenCalled()
      cleanup()
      document.getElementById('faux-constructeur')?.remove()
      noeudCarte?.remove()
    }
  })
})

describe('cartes « Combien de panneaux ? » — hauteur plancher de la maquette (ACAL1829)', () => {
  it('.cal-pan-option-pose : 78 px au moins, bordure comprise (la carte « max » mesurait 76)', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/52-etape-panneaux.css`, 'utf8')
    const bloc = /\.cal-coque \.cal-pan-option-pose \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(bloc).toMatch(/min-height:\s*78px/)
    expect(bloc).toMatch(/box-sizing:\s*border-box/)
  })
})

describe('ACAL1917 — rechargement juste après l’enregistrement, simulation pas finie', () => {
  it('une carte sans part lue dit que la simulation n’est pas terminée, sans pourcentage ; une part dite ou un état servi passent avant', () => {
    const pasFinie = { simule: false, simulation_perimee: true }
    const dite = partSelonLaSimulation(null, pasFinie)
    expect(dite.texte).toBeNull()
    expect(dite.pct).toBeUndefined()
    expect(dite.court).toBe('simulation non terminée')
    expect(dite.motif).toMatch(/pas encore calculée/)
    expect(partSelonLaSimulation({ pct: 63, texte: '63 %' }, pasFinie).pct).toBe(63)
    expect(partSelonLaSimulation(null, { ...pasFinie, simulation_automatique: { en_cours: true } }).court).toBe('simulation en cours')
    expect(partSelonLaSimulation(null, { simule: true, simulation_perimee: false })).toBeNull()
    expect(partSelonLaSimulation(null, null)).toBeNull()
  })
})
