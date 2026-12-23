// AGR128 — générateur agricole : besoin, point d'eau, HMT détaillée, cas de
// pompe ; plus de CV / distance / région / culture / énergie pré-remplis.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { render, screen, fireEvent, waitFor, renderHook, act, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

import authReducer from '../../../features/auth/store/authSlice'
import ventesReducer from '../../../features/ventes/store/ventesSlice'
import React from 'react'
import { useGabaritMarche } from './hooks/useGabaritMarche'
import PanneauAgricole from './PanneauAgricole'
import { formatNumber } from '../../../lib/format'
import CarteCreation from './CarteCreation'
import { ECO_POMPAGE_VIDE } from '../../../features/ventes/quote/etudeMarcheBloc'
import { documentContrat, exempleContrat } from '../../../test/fixtures/contractSamples'
import {
  POMPAGE_SAISIE_VIDE, etatPompageEcran, poserSaisie,
  construireCorpsPompage, manquantsPompage, devisSansVariateur,
} from '../../../features/ventes/etudePompagePreviewPur'

vi.mock('../../../api/crmApi', () => ({
  default: {
    getClients: vi.fn(() => Promise.resolve({ data: [] })),
    getLeads: vi.fn(() => Promise.resolve({ data: [] })),
    getLead: vi.fn(() => new Promise(() => {})),
  },
}))
vi.mock('../../../api/stockApi', () => ({
  default: { getProduits: vi.fn(() => Promise.resolve({ data: [] })) },
}))
vi.mock('../../../api/parametresApi', () => ({
  default: { getProfile: vi.fn(() => Promise.resolve({ data: {} })) },
}))
vi.mock('../../../api/ventesApi', () => ({
  default: {
    getDevisById: vi.fn(() => Promise.resolve({ data: {} })),
    getParametresGammes: vi.fn(() => Promise.resolve({ data: {} })),
    getOffresTaillesDevis: vi.fn(() => Promise.resolve({ data: { editable: false } })),
    lireOverrides: vi.fn(() => Promise.resolve({ data: {} })),
    getPrefillSite: vi.fn(() => new Promise(() => {})),
  },
}))
// AGQ25 (C-AGQ-024) — `createAutoQuote` espionné (le reste du module intact).
const { createAutoQuote } = vi.hoisted(() => ({ createAutoQuote: vi.fn() }))
vi.mock('../../../features/ventes/autoQuote', async (importOriginal) => ({
  ...(await importOriginal()),
  createAutoQuote: (...a) => createAutoQuote(...a),
}))
// L'aperçu serveur n'est jamais appelé tant que l'essentiel manque.
vi.mock('../../../api/axios', () => ({
  default: { post: vi.fn(() => Promise.resolve({ data: null })), get: vi.fn() },
}))

import api from '../../../api/axios'
import { installerCalesJsdom } from '../../../test/fixtures/calesJsdom'
import DevisGenerator from '../DevisGenerator'
import { useLeadClientEcran } from './hooks/useLeadClientEcran'
import AlertesDevisAuto from '../../crm/leads/AlertesDevisAuto'

beforeEach(() => {
  vi.clearAllMocks()
  installerCalesJsdom()
})
afterEach(() => cleanup())

const PROPS_VIDES = {
  marche: 'agricole',
  pompeCv: '', setPompeCv: vi.fn(),
  pompeType: '', setPompeType: vi.fn(), pompeAlim: '', dispatchSizing: vi.fn(),
  pompeHmt: '', setPompeHmt: vi.fn(), pompeDebit: '', setPompeDebit: vi.fn(),
  pompeProfondeur: '',
  setPompeProfondeur: vi.fn(), pompeDistance: '', setPompeDistance: vi.fn(),
  farmSurfaceHa: '', setFarmSurfaceHa: vi.fn(), farmCrop: '', setFarmCrop: vi.fn(),
  farmRegion: '', setFarmRegion: vi.fn(), farmIrrigation: '',
  setFarmIrrigation: vi.fn(),
  ecoPompage: ECO_POMPAGE_VIDE, majEco: vi.fn(), reperesEnergie: {},
  moisCalendrier: [], coherenceAvertit: false,
  farmHmtStatic: '', setFarmHmtStatic: vi.fn(), farmHmtDrawdown: '',
  setFarmHmtDrawdown: vi.fn(),
  pompageSaisie: POMPAGE_SAISIE_VIDE, majPompage: vi.fn(), apercuPompage: null,
}

describe('panneau agricole — formulaire neuf', () => {
  it('région, culture et énergie actuelle sont VIDES (aucun défaut)', () => {
    render(<PanneauAgricole {...PROPS_VIDES} />)
    expect(document.getElementById('gen-farm-region').textContent).toContain('Non renseignée')
    expect(document.getElementById('gen-farm-crop').textContent).toContain('Non renseignée')
    expect(document.getElementById('gen-farm-fuel').textContent).toContain('Non renseignée')
    expect(document.getElementById('gen-distance').value).toBe('')
    // Mode neuve par défaut ? Non : aucun cas de pompe n'est présumé.
    expect(screen.queryByTestId('bloc-plaque')).toBeNull()
  })

  // ACAL1264 — une HMT / un débit nul ou négatif est dit « impossible » sous le champ ; vide : rien.
  it('ACAL1264 HMT −5 ou débit 0 ⇒ message sous le champ, texte gardé, rien refusé', () => {
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES} pompeHmt="-5" pompeDebit="0" />)
    expect(screen.getByTestId('hmt-impossible'))
      .toHaveTextContent('HMT impossible : une hauteur positive est attendue')
    expect(screen.getByTestId('debit-impossible'))
      .toHaveTextContent('Débit impossible : un débit positif est attendu')
    expect(document.getElementById('gen-hmt').value).toBe('-5')
    rerender(<PanneauAgricole {...PROPS_VIDES} pompeHmt="" pompeDebit="30" />)
    expect(screen.queryByTestId('hmt-impossible')).toBeNull()
    expect(screen.queryByTestId('debit-impossible')).toBeNull()
  })

  it('une saisie part TELLE QUELLE (jamais arrondie ni rejetée)', () => {
    const majPompage = vi.fn()
    render(<PanneauAgricole {...PROPS_VIDES} majPompage={majPompage}
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'besoin.mode', 'volume_declare')} />)
    fireEvent.change(document.getElementById('gen-besoin-volume'),
      { target: { value: '135.757' } })
    expect(majPompage).toHaveBeenCalledWith('besoin.volume_m3_jour', '135.757')
    fireEvent.change(document.getElementById('gen-source-niveau-dynamique'),
      { target: { value: '40.05' } })
    expect(majPompage).toHaveBeenCalledWith('source.niveau_dynamique_m', '40.05')
    for (const input of document.querySelectorAll('input[type="number"], input[inputmode="decimal"]')) {
      expect(input.getAttribute('step')).toBe('any')
    }
  })

  // R1-09 / R1-10 (recette 22/11) — un Chrome en anglais faisait de « 50,5 » m
  // une HMT de 505 m et de « 8,5 » m³/h un débit de 85 : la virgule se lit.
  it('« 50,5 » dans la HMT ⇒ 50.5 ; « 8,5 » dans le débit ⇒ 8.5 ; aucun champ « number »', () => {
    const setPompeHmt = vi.fn()
    const setPompeDebit = vi.fn()
    render(<PanneauAgricole {...PROPS_VIDES} setPompeHmt={setPompeHmt} setPompeDebit={setPompeDebit} />)
    fireEvent.change(document.getElementById('gen-hmt'), { target: { value: '50,5' } })
    expect(setPompeHmt).toHaveBeenLastCalledWith('50.5')
    expect(document.getElementById('gen-hmt').value).toBe('50,5')
    fireEvent.change(document.getElementById('gen-debit'), { target: { value: '8,5' } })
    expect(setPompeDebit).toHaveBeenLastCalledWith('8.5')
    expect(document.querySelectorAll('input[type="number"]')).toHaveLength(0)
    expect(document.getElementById('gen-hmt')).toHaveAttribute('inputmode', 'decimal')
  })

  it('pompe existante : la plaque (dont le CV) est saisie', () => {
    render(<PanneauAgricole {...PROPS_VIDES}
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'mode_pompe', 'existante')} />)
    expect(screen.getByTestId('bloc-plaque')).toBeTruthy()
    expect(document.getElementById('gen-pompecv')).toBeTruthy()
  })

  // ACAL1260 — CV seul déclaré : le kW de plaque DÉRIVÉ par le serveur se lit
  // sous le champ, marqué « dérivé », sans jamais devenir une saisie.
  it('pompe existante, CV seul : le kW dérivé des CV se lit, marqué dérivé, champ laissé vide', () => {
    const donnees = { pompe: { mode: 'existante', kw: null, kw_derive: 5.5, source_kw: 'cv' } }
    render(<PanneauAgricole {...PROPS_VIDES} pompeCv="7.5"
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'mode_pompe', 'existante')}
      apercuPompage={{ donnees }} />)
    const note = screen.getByTestId('plaque-kw-derive')
    expect(note.textContent).toContain(formatNumber(5.5))
    expect(note.textContent).toMatch(/dérivé/)
    expect(note.textContent).toMatch(/relever sur la plaque/)
    expect(document.getElementById('gen-plaque-kw').value).toBe('')
    expect(document.getElementById('gen-plaque-kw').getAttribute('placeholder')).toContain(formatNumber(5.5))
  })

  it('pompe existante, kW de plaque saisi : aucune note de kW dérivé', () => {
    const donnees = { pompe: { mode: 'existante', kw: 4, kw_derive: null, source_kw: 'plaque' } }
    const saisie = poserSaisie(poserSaisie(POMPAGE_SAISIE_VIDE, 'mode_pompe', 'existante'), 'plaque.kw', '4')
    render(<PanneauAgricole {...PROPS_VIDES} pompageSaisie={saisie} apercuPompage={{ donnees }} />)
    expect(screen.queryByTestId('plaque-kw-derive')).toBeNull()
  })

  it('pompe neuve : le CV est retiré des entrées', () => {
    render(<PanneauAgricole {...PROPS_VIDES} pompeCv="5.5"
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'mode_pompe', 'neuve')} />)
    expect(document.getElementById('gen-pompecv')).toBeNull()
    expect(screen.getByTestId('pompe-actuelle-info').textContent).toContain('5.5 CV')
  })
})

describe('chaque saisie apparaît dans le corps de l’aperçu (AGR127)', () => {
  it('besoin, point d’eau, HMT détaillée, distance', () => {
    let s = POMPAGE_SAISIE_VIDE
    for (const [chemin, v] of [
      ['mode_pompe', 'neuve'], ['besoin.mode', 'volume_declare'],
      ['besoin.volume_m3_jour', '135.5'], ['besoin.mois_pointe', '7'],
      ['source.debit_exploitation_m3h', '36'],
      ['source.debit_exploitation_origine', 'foreur'],
      ['source.niveau_dynamique_m', '40'], ['source.diametre_tubage_mm', '150'],
      ['hmt.detail', true], ['hmt.denivele_m', '4'],
      ['hmt.conduite.materiau', 'pehd'], ['hmt.conduite.longueur_m', '350'],
    ]) s = poserSaisie(s, chemin, v)
    const corps = construireCorpsPompage(etatPompageEcran(s, {
      pompeDistance: '25.25', farmHmtStatic: '32', pompeProfondeur: '90',
      pompeDebit: '30', pompeAlim: 'tri', pompeType: 'immergee',
    }))
    expect(corps.besoin.volume_m3_jour).toBe(135.5)
    expect(corps.besoin.mois_pointe).toBe(7)
    expect(corps.besoin.debit_souhaite_m3h).toBe(30)
    expect(corps.source.debit_exploitation_m3h).toBe(36)
    expect(corps.source.debit_exploitation_origine).toBe('foreur')
    expect(corps.source.niveau_statique_m).toBe(32)
    expect(corps.source.profondeur_forage_m).toBe(90)
    expect(corps.hmt.denivele_m).toBe(4)
    expect(corps.hmt.conduite.materiau).toBe('pehd')
    expect(corps.hmt.conduite.longueur_m).toBe(350)
    expect(corps.distance_champ_m).toBe(25.25)
    expect(corps.alim).toBe('tri')
  })

  it('formulaire vide → manquants nommés, aucun corps', () => {
    const etat = etatPompageEcran(POMPAGE_SAISIE_VIDE, {})
    expect(construireCorpsPompage(etat)).toBeNull()
    expect(manquantsPompage(etat)).toEqual([
      'le cas de pompe (neuve ou existante)', 'le besoin en eau',
      "la hauteur (HMT ou niveau d'eau)"])
  })
})

describe('générateur — formulaire agricole vide', () => {
  it('Auto-remplir est désactivé et le message nomme ce qui manque', async () => {
    render(
      <Provider store={configureStore({
        reducer: { auth: authReducer, ventes: ventesReducer },
        preloadedState: { auth: {
          user: { id: 1 }, role: 'normal', role_nom: 'Directeur',
          permissions: [], isAuthenticated: true, loading: false } },
      })}>
        <MemoryRouter initialEntries={['/ventes/devis/nouveau']}>
          <DevisGenerator />
        </MemoryRouter>
      </Provider>,
    )
    const radio = await screen.findByRole('radio', { name: /Agricole/ })
    fireEvent.click(radio)
    await waitFor(() =>
      expect(screen.getByTestId('pompage-manquants').textContent)
        .toContain('le besoin en eau'))
    expect(screen.getByTestId('pompage-manquants').textContent)
      .toContain('le cas de pompe')
    expect(screen.getByTestId('btn-auto-remplir')).toBeDisabled()
    // Aucun appel d'aperçu tant que l'essentiel manque.
    expect(api.post).not.toHaveBeenCalledWith(
      '/ventes/etude-pompage/preview/', expect.anything(), expect.anything())
  })

  // ACAL1264 — écran entier : la ligne « Auto-remplir indisponible » dit « HMT impossible »
  // (et non « à renseigner ») pour une HMT de −5, garde « à renseigner » pour une HMT vide.
  it('ACAL1264 HMT −5 : le message est sous le champ ET la ligne Auto-remplir nomme « HMT impossible » ; vide : « à renseigner »', async () => {
    render(
      <Provider store={configureStore({
        reducer: { auth: authReducer, ventes: ventesReducer },
        preloadedState: { auth: {
          user: { id: 1 }, role: 'normal', role_nom: 'Directeur',
          permissions: [], isAuthenticated: true, loading: false } },
      })}>
        <MemoryRouter initialEntries={['/ventes/devis/nouveau']}>
          <DevisGenerator />
        </MemoryRouter>
      </Provider>,
    )
    fireEvent.click(await screen.findByRole('radio', { name: /Agricole/ }))
    await waitFor(() => expect(screen.getByTestId('pompage-manquants').textContent).toContain('la hauteur'))
    expect(screen.getByTestId('pompage-manquants').textContent).toMatch(/à renseigner : .*la hauteur/)
    expect(screen.queryByTestId('hmt-impossible')).toBeNull()
    fireEvent.change(document.getElementById('gen-hmt'), { target: { value: '-5' } })
    await waitFor(() => expect(screen.getByTestId('hmt-impossible'))
      .toHaveTextContent('HMT impossible : une hauteur positive est attendue'))
    expect(document.getElementById('gen-hmt').value).toBe('-5')
    const ligne = screen.getByTestId('pompage-manquants').textContent
    expect(ligne).toContain('HMT impossible : une hauteur positive est attendue')
    expect(ligne).not.toContain('la hauteur')
  })
})

// ── AGR129 — le résultat serveur en direct ─────────────────────────────────
const ICI = path.dirname(fileURLToPath(import.meta.url))
const CONTRAT = JSON.parse(readFileSync(path.resolve(ICI,
  '../../../../../backend/django_core/apps/ventes/contract_samples/etude_pompage_preview.json'),
'utf8'))
const REPONSE = {
  ...CONTRAT.exemple,
  alertes: CONTRAT.exemple_pompe_existante.alertes,
}

describe('résultat serveur (AGR129)', () => {
  it('réponse d’exemple avec 3 alertes → 3 alertes visibles', () => {
    expect(REPONSE.alertes).toHaveLength(3)
    render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: REPONSE, chargement: false, erreur: null }} />)
    const alertes = screen.getByTestId('resultat-alertes').querySelectorAll('li')
    expect(alertes).toHaveLength(3)
    expect(screen.getByTestId('resultat-pompe').textContent)
      .toContain(REPONSE.pompe.nom)
    expect(screen.getByTestId('resultat-non-inclus').textContent)
      .toContain('génie civil')
  })

  it('cocher une option → le corps suivant porte l’option', () => {
    const majPompage = vi.fn()
    render(<PanneauAgricole {...PROPS_VIDES} majPompage={majPompage}
      apercuPompage={{ donnees: REPONSE }} />)
    fireEvent.click(screen.getByTestId('option-sonde_niveau'))
    expect(majPompage).toHaveBeenCalledWith('options_cochees', ['sonde_niveau'])
    const saisie = poserSaisie(
      poserSaisie(poserSaisie(POMPAGE_SAISIE_VIDE, 'mode_pompe', 'neuve'),
        'besoin.mode', 'volume_declare'), 'besoin.volume_m3_jour', '135')
    const corps = construireCorpsPompage(etatPompageEcran(
      poserSaisie(saisie, 'options_cochees', ['sonde_niveau']), { pompeHmt: '60' }))
    expect(corps.options_cochees).toEqual(['sonde_niveau'])
  })

  it('les 3 tailles en cartes, Recommandée par défaut ; choisir → taille', () => {
    const majPompage = vi.fn()
    render(<PanneauAgricole {...PROPS_VIDES} majPompage={majPompage}
      apercuPompage={{ donnees: REPONSE }} />)
    expect(screen.getByTestId('taille-recommandee').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByTestId('taille-superieure'))
    expect(majPompage).toHaveBeenCalledWith('taille', 'superieure')
  })

  it('T4-V2-003 — une taille dont la pompe ne délivre pas le débit le dit sur sa carte', () => {
    const motif = 'ne délivre pas le débit demandé à cette hauteur : 16,1 m³/h à 80 m'
      + ' pour 20 m³/h demandés — champ limité à 1,5 fois sa puissance, couverture affichée'
    const reco = REPONSE.tailles.find((t) => t.cle === 'recommandee')
    const tailles = [{ ...reco, cle: 'inferieure', retenue: false, motif }, ...REPONSE.tailles]
    render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: { ...REPONSE, tailles, tailles_omises: [] } }} />)
    expect(screen.getByTestId('taille-inferieure').textContent).toContain(motif)
    expect(screen.getByTestId('taille-recommandee').textContent).not.toContain('ne délivre pas')
  })

  // ACAL1258 — le serveur NOMME les articles sans prix (`articles_sans_prix`) ;
  // un article « non choisi » (motif de sa ligne du kit) n'est pas « sans prix ».
  it('ACAL1258 — taille au prix incomplet : les articles sans prix sont NOMMÉS, jamais un prix', () => {
    const reco = REPONSE.tailles.find((t) => t.cle === 'recommandee')
    const taille = { ...reco, prix_connu: false, total_ttc: null,
      articles_sans_prix: ['Structure au sol pompage', 'Câble DC'] }
    render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: { ...REPONSE, tailles: [taille] } }} />)
    const carte = screen.getByTestId('taille-recommandee')
    const nommes = screen.getByTestId('taille-sans-prix-recommandee')
    expect(nommes.textContent).toContain('Structure au sol pompage')
    expect(nommes.textContent).toContain('Câble DC')
    expect(nommes.textContent.trim()).toMatch(/^prix à renseigner : Structure au sol pompage, Câble DC$/i)
    expect(carte.textContent).not.toMatch(/MAD|DH/)
  })

  it('ACAL1258 — un article « non choisi » (motif de sa ligne) est dit à choisir, pas sans prix', () => {
    const reco = REPONSE.tailles.find((t) => t.cle === 'recommandee')
    const motif = 'coffret DC non choisi : nombre de chaînes en parallèle du champ inconnu'
    const taille = { ...reco, prix_connu: false, total_ttc: null,
      articles_sans_prix: ['Coffret de protection DC', 'Câble DC'] }
    const kit = { ...REPONSE.kit, inclus: [...REPONSE.kit.inclus,
      { cle: 'protection_dc', designation: 'Coffret de protection DC — prix à renseigner', prix_connu: false, motif },
      { cle: 'cable_dc', designation: 'Câble DC — prix à renseigner', prix_connu: false }] }
    render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: { ...REPONSE, kit, tailles: [taille] } }} />)
    expect(screen.getByTestId('taille-sans-prix-recommandee').textContent).toContain('Câble DC')
    expect(screen.getByTestId('taille-sans-prix-recommandee').textContent).not.toContain('Coffret')
    expect(screen.getByTestId('taille-non-choisis-recommandee').textContent).toContain(motif)
  })

  it('ACAL1258 — clé absente : jamais d’article inventé, la mention générique reste', () => {
    const reco = REPONSE.tailles.find((t) => t.cle === 'recommandee')
    const { articles_sans_prix: _omis, ...sansCle } = reco
    render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: { ...REPONSE, tailles: [{ ...sansCle, prix_connu: false }] } }} />)
    expect(screen.getByTestId('taille-recommandee').textContent).toContain('prix à renseigner')
    expect(screen.queryByTestId('taille-sans-prix-recommandee')).toBeNull()
  })

  it('ACAL1261 — une seule table de libellés des valeurs du lead (plus de copie dans le panneau)', () => {
    const source = readFileSync(path.resolve(ICI, 'PanneauAgricole.jsx'), 'utf8')
    expect(source).toContain('LIBELLES_VALEURS_LEAD')
    for (const copie of ['Souss-Massa (Agadir)', 'Goutte-à-goutte', 'Dattier (palmier)', 'Réseau électrique']) {
      expect(source).not.toContain(copie)
    }
  })

  it('pastilles de couverture : vert 95-120, orange > 120, rouge < 95', () => {
    const donnees = { ...REPONSE, couverture_pct_mois: [99, 169, 80, ...REPONSE.couverture_pct_mois.slice(3)] }
    render(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees }} />)
    const pastille = (m) => screen.getByTestId(`mois-${m}`).querySelector('[data-pastille]')
      .getAttribute('data-pastille')
    expect(pastille(1)).toBe('vert')
    expect(pastille(2)).toBe('orange')
    expect(pastille(3)).toBe('rouge')
  })

  it('test_pompe_existante_sans_kw_refuse_auto_remplir_et_dit_pourquoi', () => {
    const donnees = {
      ...CONTRAT.exemple_pompe_existante,
      kit: {
        ...CONTRAT.exemple_pompe_existante.kit,
        inclus: CONTRAT.exemple_pompe_existante.kit.inclus.filter((l) => l.cle !== 'variateur'),
      },
      variateur: { produit: null, nom: null, motif: 'kW de plaque à relever : variateur non choisi' },
      roles_minimum_manquants: [
        { cle: 'variateur', libelle: 'Variateur', motif: 'aucun article au catalogue' },
      ],
    }
    render(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees }} />)
    expect(screen.getByTestId('refus-auto-remplir').textContent)
      .toMatch(/Auto-remplir indisponible.*Variateur : kW de plaque à relever/)
  })

  it('P99-16 — variateur supprimé du devis : la phrase, jamais « vérifiées »', () => {
    const produits = [{ id: 1, nom: 'Pompe OSP', role_pompage: 'pompe' }, { id: 2, nom: 'VEICHI SI23', role_pompage: 'variateur_pompage' }]
    const ligne = (produit) => ({ produit, typeLigne: 'produit' })
    expect(devisSansVariateur([], produits)).toBe(false)
    expect(devisSansVariateur([ligne('1'), ligne('2')], produits)).toBe(false)
    expect(devisSansVariateur([ligne('1')], produits)).toBe(true)
    const donnees = { ...REPONSE, champ: { ...REPONSE.champ, chaines: { ...REPONSE.champ?.chaines, verifiable: true } } }
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees }} />)
    expect(screen.getByTestId('resultat-chaines')).toHaveTextContent('vérifiées')
    rerender(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees }} sansVariateur />)
    expect(screen.queryByTestId('resultat-chaines')).toBeNull()
    expect(screen.getByText('Ce devis n’a plus de variateur : les chaînes ne peuvent pas être vérifiées.')).toBeInTheDocument()
  })

  it('kit complet : aucun refus affiché', () => {
    render(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees: REPONSE }} />)
    expect(screen.queryByTestId('refus-auto-remplir')).toBeNull()
  })

  it('test_besoin_depuis_le_debit_souhaite_est_dit_a_l_ecran', () => {
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES} pompeDebit="10" />)
    expect(screen.getByTestId('besoin-debit-souhaite').textContent)
      .toMatch(/débit souhaité \(10 m³\/h\)/)
    // Un mode de besoin choisi, ou aucun débit : la phrase disparaît.
    rerender(<PanneauAgricole {...PROPS_VIDES} pompeDebit="" />)
    expect(screen.queryByTestId('besoin-debit-souhaite')).toBeNull()
    rerender(<PanneauAgricole {...PROPS_VIDES} pompeDebit="10"
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'besoin.mode', 'volume_declare')} />)
    expect(screen.queryByTestId('besoin-debit-souhaite')).toBeNull()
  })

  // ACAL1259 — même mention qu'au PDF (pastille `agricole/pages.py`).
  it('production au débit déclaré ⇒ « estimation · débit déclaré par vous » ; courbe ⇒ rien', () => {
    const existante = CONTRAT.exemple_pompe_existante
    expect(existante.production.mode).toBe('debit_declare')
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: existante }} />)
    const entete = () => screen.getByTestId('resultat-mois').querySelector('thead th:nth-child(2)')
    expect(entete().textContent).toBe('Production (m³/j)estimation · débit déclaré par vous')
    rerender(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees: REPONSE }} />)
    expect(REPONSE.production.mode).toBe('courbe')
    expect(entete().textContent).toBe('Production (m³/j)')
  })

  // ACAL1262 — le besoin calculé depuis le débit souhaité a SON onglet
  // sélectionné (mode serveur `debit_souhaite`, `domain/pompage.py::_besoin`).
  it('besoin du débit souhaité ⇒ onglet « Débit souhaité » sélectionné', () => {
    const majPompage = vi.fn()
    const coche = () => [...screen.getByTestId('bloc-besoin').querySelectorAll('[role="radio"]')]
      .filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent)
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES} pompeDebit="10" majPompage={majPompage} />)
    expect(coche()).toEqual(['Débit souhaité'])
    expect(screen.getByTestId('besoin-debit-souhaite')).toBeTruthy()
    rerender(<PanneauAgricole {...PROPS_VIDES} pompeDebit="" />)
    expect(coche()).toEqual([])
    rerender(<PanneauAgricole {...PROPS_VIDES} pompeDebit="10"
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'besoin.mode', 'volume_declare')} />)
    expect(coche()).toEqual(['Volume déclaré'])
    rerender(<PanneauAgricole {...PROPS_VIDES} pompeDebit="10" majPompage={majPompage}
      pompageSaisie={poserSaisie(POMPAGE_SAISIE_VIDE, 'besoin.mode', 'debit_souhaite')} />)
    expect(coche()).toEqual(['Débit souhaité'])
    expect(screen.getByTestId('besoin-debit-souhaite')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Cultures' }))
    expect(majPompage).toHaveBeenCalledWith('besoin.mode', 'agronomique')
  })

  it('aucune valeur affichée sans réponse serveur', () => {
    render(<PanneauAgricole {...PROPS_VIDES} apercuPompage={null} />)
    expect(screen.queryByTestId('resultat-pompage')).toBeNull()
  })

  // ACAL1202 (D-ACAL-46) — le plan des panneaux de la production d'eau, LU
  // dans la réponse (jamais un angle écrit par l'écran).
  it('plan des panneaux : pose, référence avec motif lue dans plan_reference, rien sans la clé', () => {
    const ligne = () => screen.queryByTestId('resultat-plan-irradiation')
    const pose = CONTRAT.exemple_pose_calepinage
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES}
      apercuPompage={{ donnees: { ...REPONSE, production: pose.production } }} />)
    expect(ligne().textContent).toBe(
      "Production d'eau calculée sur la pose du calepinage : PAN-E 15° est, PAN-O 15° ouest")
    const reference = {
      ...CONTRAT.exemple.production.plan_irradiation,
      plan_reference: { inclinaison_deg: 25, aspect_deg: -90 },
      motif: 'la conception a changé depuis la simulation',
    }
    rerender(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees: {
      ...REPONSE, production: { ...REPONSE.production, plan_irradiation: reference } } }} />)
    expect(ligne().textContent).toBe("Production d'eau calculée sur l'ensoleillement de référence "
      + 'du site (25°, est) : la conception a changé depuis la simulation')
    expect(ligne().className).toContain('text-sm')
    // ACAL1202 clause 3 — le repli dit qu'aucun ensoleillement du site n'a servi.
    rerender(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees: {
      ...REPONSE, production: { ...REPONSE.production,
        plan_irradiation: { source: 'repli', pans: [], plan_reference: null, motif: null } } } }} />)
    expect(ligne().textContent).toBe(
      "Production d'eau calculée sans ensoleillement du site : débit × heures du réglage société")
    rerender(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees: {
      ...REPONSE, production: { ...REPONSE.production, plan_irradiation: undefined } } }} />)
    expect(ligne()).toBeNull()
    rerender(<PanneauAgricole {...PROPS_VIDES} apercuPompage={{ donnees: { ...REPONSE, production: null } }} />)
    expect(ligne()).toBeNull()
  })
})

// ACAL1256 — le bandeau « prix à renseigner » de la carte Création : une pompe
// SANS COURBE chiffrée retenue (pré-dimensionnement) n'est pas « non chiffrée »,
// seules les pompes à courbe qui conviendraient n'ont pas de prix.
describe('bandeau pompes sans prix (ACAL1256)', () => {
  const carte = (donnees) => render(
    <MemoryRouter>
      <CarteCreation errors={{}} warnings={{}} modeInstallation="agricole"
        apercuPompage={{ donnees }} kpiTotal={0} cancel={vi.fn()} handleReset={vi.fn()}
        setNote={vi.fn()} note="" />
    </MemoryRouter>)
  const SANS_COURBE = {
    ...CONTRAT.exemple,
    pompe: { ...CONTRAT.exemple.pompe, nom: 'Pompe immergée 4" 7.5 kW', courbe: null,
      placeholder: false, prix_connu: true },
    prix_a_renseigner: ['Pompe immergée OSP 30/8 — 10 CV', 'Pompe immergée OSP 30/11 — 12.5 CV'],
  }

  it('pompe sans courbe chiffrée retenue + pompes à courbe sans prix ⇒ « d’autres pompes »', () => {
    carte(SANS_COURBE)
    const texte = screen.getByTestId('pompage-prix-a-renseigner').textContent
    expect(texte).toBe("D'autres pompes à courbe conviendraient mais n'ont pas de prix : "
      + 'Pompe immergée OSP 30/8 — 10 CV, Pompe immergée OSP 30/11 — 12.5 CV.')
    expect(texte).not.toMatch(/ne peut donc pas être chiffrée|Aucune pompe/)
  })

  it('pompe servie placeholder ⇒ le texte d’aujourd’hui reste', () => {
    carte(CONTRAT.exemple_aucune_pompe_chiffrable)
    expect(screen.getByTestId('pompage-prix-a-renseigner').textContent)
      .toMatch(/Son prix de vente n'est pas saisi, elle ne peut donc pas être chiffrée/)
  })

  it('pompe chiffrée sans pompe à courbe manquante ⇒ aucun bandeau', () => {
    carte(CONTRAT.exemple)
    expect(screen.queryByTestId('pompage-prix-a-renseigner')).toBeNull()
  })
})

// ── AGR212 — économie déclarée ─────────────────────────────────────────────
describe('économie déclarée (AGR212)', () => {
  const REPERES = { gasoil_litre: { valeur: 11.4, source: 'Relevé station (test)', releve_le: '2026-09-01' } }

  it('repère affiché à côté du champ, champ prix VIDE', () => {
    render(<PanneauAgricole {...PROPS_VIDES} reperesEnergie={REPERES}
      ecoPompage={{ ...ECO_POMPAGE_VIDE, energie: 'diesel', unite: 'litre' }} />)
    expect(screen.getByTestId('repere-energie').textContent).toContain('Relevé station (test)')
    expect(document.getElementById('gen-eco-prix').value).toBe('')
  })

  it('2 000 / mois : jamais « 24 000 » affiché (plus de × 12)', () => {
    render(<PanneauAgricole {...PROPS_VIDES}
      ecoPompage={{ ...ECO_POMPAGE_VIDE, energie: 'diesel', quantite: '2000', periode: 'mois',
        mois: [5, 6, 7, 8] }} />)
    const texte = screen.getByTestId('bloc-economie-declaree').textContent
    expect(texte.includes('24 000') || texte.includes('24000') || texte.includes('24\u202f000')).toBe(false)
  })

  it('mois pré-cochés par le calendrier ; « je confirme » seulement si la garde avertit', () => {
    const majEco = vi.fn()
    const { rerender } = render(<PanneauAgricole {...PROPS_VIDES} majEco={majEco}
      moisCalendrier={[4, 5, 6]} />)
    expect(screen.getByTestId('mois-irr-5')).toBeChecked()
    expect(screen.getByTestId('mois-irr-1')).not.toBeChecked()
    expect(screen.queryByTestId('coherence-confirmee')).toBeNull()
    fireEvent.click(screen.getByTestId('mois-irr-5'))
    expect(majEco).toHaveBeenCalledWith('mois', [4, 6])
    rerender(<PanneauAgricole {...PROPS_VIDES} coherenceAvertit />)
    expect(screen.getByTestId('coherence-confirmee')).toBeTruthy()
  })

  // T4-X4-017 — juin et juillet portaient le même libellé « Jui » (3 premières lettres).
  it('les douze cases « Mois d\'irrigation » portent douze libellés distincts', () => {
    render(<PanneauAgricole {...PROPS_VIDES} />)
    const libelles = [...screen.getByTestId('mois-irrigation').querySelectorAll('label')]
      .slice(0, 12).map((l) => l.textContent.trim())
    expect(libelles).toHaveLength(12)
    expect(new Set(libelles).size).toBe(12)
    expect(libelles[5]).toBe('Juin')
    expect(libelles[6]).toBe('Juil')
  })

  it('tous les champs nombre gardent step="any"', () => {
    render(<PanneauAgricole {...PROPS_VIDES}
      ecoPompage={{ ...ECO_POMPAGE_VIDE, energie: 'electrique' }} />)
    for (const input of document.querySelectorAll('input[type="number"], input[inputmode="decimal"]')) {
      expect(input.getAttribute('step')).toBe('any')
    }
  })
})

// AGQ16 (C-AGQ-015) — la carte économie chiffre le devis EN COURS : les
// lignes de l'écran (TTC) partent dans le corps de l'aperçu, remise globale
// comprise ; une ligne optionnelle, une section ou une ligne sans produit
// n'y entrent pas (le corps ne transmet ni `optionnelle` ni `type_ligne`).
// Test-du-test : remettre `lignesDevis` à `[]` au montage (DevisGenerator)
// rend un corps `lignes: []` — c'est ce que ce helper remplace.
describe('économie', () => {
  it('test_corps_porte_les_lignes_du_devis', async () => {
    const { lignesEconomieDepuisEcran, construireCorpsEconomiePompage } =
      await import('../../../features/ventes/economiePompagePreviewPur')
    const ligne = (produit, ttc, extra = {}) => ({
      produit: String(produit), designation: `Article ${produit}`, quantite: '2',
      prix_unit_ttc: String(ttc), taux_tva: '20', optionnelle: false,
      typeLigne: 'produit', ...extra,
    })
    const lignesEcran = [
      ligne(201, 1200), ligne(202, 600), ligne(203, 120), ligne(204, 240),
      ligne(205, 360),
      ligne(206, 480, { optionnelle: true }),
      { produit: '', designation: 'Section pompage', typeLigne: 'section' },
    ]
    const lignes = lignesEconomieDepuisEcran(lignesEcran, '5')
    expect(lignes).toHaveLength(5)
    expect(lignes.map((l) => l.produit)).toEqual([201, 202, 203, 204, 205])
    expect(lignes[0].quantite).toBe(2)
    expect(lignes[0].prix_unitaire).toBeCloseTo(1000, 6)
    expect(lignes.every((l) => l.remise === 5 && l.taux_tva === 20)).toBe(true)
    const corps = construireCorpsEconomiePompage({
      saisies: { energie_actuelle: { valeur: 'butane' } }, sortieEtude: { hmt: {} }, lignes,
    })
    expect(corps.lignes).toHaveLength(5)
    expect(lignesEconomieDepuisEcran([], '0')).toEqual([])
  })
})

// AGR218 (contrat AGR200) — l'attestation d'usage agricole : jamais cochée
// d'office ; chaque geste remonte tel quel ; la valeur stockée se relit.
describe('attestation d’usage agricole (AGR218)', () => {
  const CASE = /atteste l’usage exclusivement agricole/

  it('formulaire neuf : case décochée, date et signataire vides', () => {
    render(<PanneauAgricole {...PROPS_VIDES} />)
    expect(screen.getByLabelText(CASE).checked).toBe(false)
    expect(screen.getByLabelText('Date de l’attestation').value).toBe('')
    expect(screen.getByLabelText('Signataire').value).toBe('')
  })

  it('cocher, dater, signer → majAttestation reçoit chaque valeur telle quelle', () => {
    const majAttestation = vi.fn()
    render(<PanneauAgricole {...PROPS_VIDES} majAttestation={majAttestation} />)
    fireEvent.click(screen.getByLabelText(CASE))
    fireEvent.change(screen.getByLabelText('Date de l’attestation'), { target: { value: '2026-10-02' } })
    fireEvent.change(screen.getByLabelText('Signataire'), { target: { value: 'M. Exploitant' } })
    expect(majAttestation.mock.calls).toEqual([
      ['attestee', true], ['le', '2026-10-02'], ['signataire', 'M. Exploitant'],
    ])
  })

  it('une attestation relue (?edit=) s’affiche cochée, datée, signée', () => {
    const a = documentContrat('ventes', 'devis_replace_lines_entete')
      .corps_agricole.etude_params.attestation_usage_agricole
    render(<PanneauAgricole {...PROPS_VIDES} attestation={a} />)
    expect(screen.getByLabelText(CASE).checked).toBe(true)
    expect(screen.getByLabelText('Date de l’attestation').value).toBe(a.le)
    expect(screen.getByLabelText('Signataire').value).toBe(a.signataire)
  })
})

/* AGQ25 (C-AGQ-024) — le devis automatique lancé depuis le GÉNÉRATEUR
   transmet `onAlertes` : le journal `alertes` du serveur (articles « prix à
   renseigner » omis, PVGIS, alertes internes) est conservé par le hook et
   rendu par LE composant de la fiche lead (`AlertesDevisAuto`).
   Logé ici (module existant du générateur agricole, garde AMET84) : le hook
   n'avait aucun module de test.
   Test-du-test : retirer `onAlertes: setAlertesAuto` de `runAutoQuote` fait
   repasser « journal_affiche_apres_creation » au rouge. */

const ctx = () => ({
  leads: [], structuresCatalogue: [], setSaving: vi.fn(), setErrors: vi.fn(),
  dispatchSizing: vi.fn(), finish: vi.fn(), leadId: '', setLeadId: vi.fn(),
  clientId: '', setClientId: vi.fn(), setFHiver: vi.fn(), setFEte: vi.fn(),
  setMonthly: vi.fn(), setConsoMensuelle: vi.fn(), setHorsReseau: vi.fn(),
  horsReseauTouched: false, setPompeCv: vi.fn(), setPompeHmt: vi.fn(),
  setPompeDebit: vi.fn(), appliquerEntreesPompage: vi.fn(),
  facturesProtegeesRef: { current: false }, reinitialiserFactures: vi.fn(),
  setAvisFactures: vi.fn(), consoMensuelle: '', pompeCv: '', pompeHmt: '',
  pompeDebit: '', baremeSociete: null,
})

describe('alertes du devis automatique (AGQ25)', () => {
  it('test_journal_affiche_apres_creation', async () => {
    const alertes = exempleContrat('ventes', 'etude_ci_preview').alertes
    createAutoQuote.mockImplementation(async ({ onAlertes }) => {
      onAlertes?.(alertes)
      return 615
    })
    const contexte = ctx()
    // Le crochet lit l'adresse (`useSearchParams`) : il lui faut un routeur.
    const { result } = renderHook(() => useLeadClientEcran(contexte), { wrapper: MemoryRouter })
    await act(async () => {
      await result.current.runAutoQuote({ id: 91, type_installation: 'agricole' }, '0')
    })
    expect(typeof createAutoQuote.mock.calls[0][0].onAlertes).toBe('function')
    // ALEA51 — `finish` reçoit aussi le retour (réf., TTC, alertes) en second argument.
    expect(contexte.finish.mock.calls[0][0]).toBe(615)
    expect(result.current.alertesAuto).toEqual(alertes)

    render(<AlertesDevisAuto alertes={result.current.alertesAuto} />)
    const bloc = screen.getByTestId('ldp-alertes-auto')
    for (const a of alertes) expect(bloc).toHaveTextContent(a.message)
    expect(screen.queryAllByTestId('ldp-alerte-interne'))
      .toHaveLength(alertes.filter((a) => a.interne === true).length)
  })

  it('aucune alerte : rien n’est rendu', () => {
    const { container } = render(<AlertesDevisAuto alertes={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('AlertesDevisAuto — pointeur vers le champ du lead (17/11/2026)', () => {
  const alertes = [
    { ...exempleContrat('ventes', 'etude_ci_preview').alertes[0], champ_lead: 'equipements_hors_horaires' },
  ]
  it('sans gestionnaire : texte simple avec le libellé', () => {
    render(<AlertesDevisAuto alertes={alertes} />)
    expect(screen.getByTestId('alerte-champ-lead'))
      .toHaveTextContent('À compléter sur la fiche : Équipements hors horaires')
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('avec gestionnaire : un bouton qui saute au champ', () => {
    const aller = vi.fn()
    render(<AlertesDevisAuto alertes={alertes} onAllerAuChamp={aller} />)
    fireEvent.click(screen.getByRole('button', { name: /Équipements hors horaires/ }))
    expect(aller).toHaveBeenCalledWith('equipements_hors_horaires')
  })
})

// ACAL1263 — la table de départ du générateur agricole passe par le hook de l'ÉCRAN
// (`useGabaritMarche`, appelé par DevisGenerator) : pompage sans onduleur ni batterie.
describe('ACAL1263 — la table de départ suit le marché (useGabaritMarche)', () => {
  const produits = [
    { id: 1, nom: 'Smart Meter Huawei DTSU666-H', prix_vente: '1200', tva: '20.00' },
    { id: 2, nom: 'Installation et mise en service', prix_vente: '2500', tva: '20.00' },
  ]
  const lignesPosees = async (mode) => {
    const { result } = renderHook(() => {
      const [lines, setLines] = React.useState([])
      useGabaritMarche({
        produits, tvaStandard: 20, modeInstallation: mode, lines, setLines, editId: null,
        linesInitializedRef: React.useRef(false), confirm: vi.fn(),
      })
      return lines
    })
    await waitFor(() => expect(result.current.length).toBeGreaterThan(0))
    return result.current.map((l) => l.designation)
  }
  it('agricole, stock chargé ⇒ la pompe, jamais onduleur / batterie / smart meter', async () => {
    const designations = await lignesPosees('agricole')
    expect(designations.some((d) => /pompe/i.test(d))).toBe(true)
    expect(designations.filter((d) => /onduleur|batterie|smart meter/i.test(d))).toEqual([])
  })
  it('résidentiel, même stock ⇒ la ligne onduleur est là', async () => {
    const designations = await lignesPosees('residentiel')
    expect(designations.some((d) => /onduleur/i.test(d))).toBe(true)
  })
})
