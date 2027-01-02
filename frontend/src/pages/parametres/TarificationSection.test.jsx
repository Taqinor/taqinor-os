import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'

/* CALX72 — l'écran Réglages → Tarification saisit TOUS les réglages du lot 5
   (CALX274 → CALX284). Ce module verrouille :
     * chaque champ SERVI par le sérialiseur (`CHAMPS_LOT5` de
       `apps/parametres/serializers_tariff.py`, lu ici — jamais une liste
       recopiée) a sa porte de saisie `#tarif-<champ>` à l'écran ;
     * société vierge : chaque bloc rend ses champs VIDES (aucune valeur
       préremplie par l'écran) ;
     * un tarif horaire saisi sans `tou_source` est refusé AVANT envoi, le
       refus sous le champ ;
     * le refus 400 du serveur (`{champ: [message]}`) atterrit sous le bon
       champ, et le bandeau le nomme. */

const { getTariffSettings, updateTariffSettings } = vi.hoisted(() => ({
  getTariffSettings: vi.fn(),
  updateTariffSettings: vi.fn(),
}))

vi.mock('../../api/parametresApi', () => ({
  default: { getTariffSettings, updateTariffSettings },
}))

vi.mock('../../ui/confirm', () => ({
  useConfirmDialog: () => ({ confirm: () => Promise.resolve(true) }),
  toast: { error: vi.fn(), success: vi.fn() },
}))

import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import TarificationSection from './TarificationSection'
import { LIMITES_TARIF } from './limites'
import { documentContrat } from '../../test/fixtures/contractSamples'

function racineDepot() {
  let dossier = resolve(process.cwd())
  for (let i = 0; i < 6; i += 1) {
    if (existsSync(join(dossier, 'backend', 'django_core'))) return dossier
    dossier = dirname(dossier)
  }
  throw new Error(`Racine du dépôt introuvable depuis ${process.cwd()}`)
}

// Les champs du lot 5 que le serveur SERT — lus dans le sérialiseur.
function champsServis() {
  const source = readFileSync(join(racineDepot(), 'backend', 'django_core',
    'apps', 'parametres', 'serializers_tariff.py'), 'utf8')
  const bloc = source.match(/CHAMPS_LOT5 = \[([\s\S]*?)\]/)
  if (!bloc) throw new Error('CHAMPS_LOT5 introuvable dans serializers_tariff.py')
  return [...bloc[1].matchAll(/'([a-z0-9_]+)'/g)].map(m => m[1])
}

const CHAMPS_LOT5 = champsServis()

// ALEC28 — l'écran lit le droit `journal_activite_voir` (historique masqué sans).
function rendreEcran(auth = { role: 'admin', role_nom: null, permissions: [] }) {
  const store = configureStore({
    reducer: { auth: (s = auth) => s },
  })
  return render(<Provider store={store}><TarificationSection /></Provider>)
}

// Société VIERGE : les défauts du modèle (vides ; les deux déclarations
// d'aujourd'hui — structure « tranches » et prix TTC — sont servies telles
// quelles, jamais inventées par l'écran).
const DEFAUTS_MODELE = {
  tou_heures: null, tou_tarifs: null, tou_source: '', tou_date_source: null,
  mecanisme_compensation: '', report_periode: null, plafond_annuel_kwh: null,
  ratio_compensation: null, structure_tarif: 'tranches', pays_tarif: '',
  prix_unique_kwh: null, poste_haut: null, poste_bas: null,
  prix_incluent_taxes: true, taxes: null, charge_minimale_mad_jour: null,
  indexation_tarif_pct_an: null, indexation_source: '',
  taux_imposition_pct: null, amortissement_mode: 'aucun',
  amortissement_duree_ans: null, amortissement_coefficient: null,
  fiscalite_source: '',
}

const VIERGE = {
  residential_tiers: null, tolerance_kwh: 10, selective_threshold_kwh: 150,
  force_motrice_prix_kwh_ttc: '0.9500', surplus_injecte_compense: false,
  surplus_prix_kwh_ttc: '0.0000', autoconsommation_pct_defaut: '70.00',
  pertes_systeme_pct: '20.00', pvgis_actif: true,
  productible_manuel_kwh_kwc: '1500.0', inclinaison_defaut_deg: 30,
  azimut_defaut_deg: 0, version: 1, date_modification: null,
  ...Object.fromEntries(CHAMPS_LOT5.map(c => [c, DEFAUTS_MODELE[c]])),
}

const champ = (nom) => document.getElementById(`tarif-${nom}`)

async function rendreVierge(servi = {}) {
  getTariffSettings.mockResolvedValue({ data: { ...VIERGE, ...servi } })
  rendreEcran()
  await waitFor(() => expect(champ('tou_source')).not.toBeNull())
}

// TP-38 — le bouton n'existe qu'après un changement : un champ sans effet sur
// les valeurs vérifiées suffit à le faire paraître.
const toucher = () => fireEvent.change(champ('pays_tarif'), { target: { value: 'Maroc' } })

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CALX72 — chaque réglage servi a sa porte de saisie', () => {
  it('lit la liste servie par le sérialiseur (lot 5 complet)', () => {
    expect(CHAMPS_LOT5).toEqual(expect.arrayContaining([
      'tou_heures', 'tou_tarifs', 'tou_source', 'tou_date_source',
      'mecanisme_compensation', 'structure_tarif', 'taxes',
      'prix_incluent_taxes', 'indexation_tarif_pct_an',
      'taux_imposition_pct', 'amortissement_mode', 'fiscalite_source',
    ]))
    for (const c of CHAMPS_LOT5) expect(c in DEFAUTS_MODELE).toBe(true)
  })

  it('rend un champ #tarif-<champ> pour CHAQUE champ servi', async () => {
    await rendreVierge()
    for (const c of CHAMPS_LOT5) expect(champ(c), c).not.toBeNull()
  })
})

describe('CALX72 — société vierge : chaque bloc rend ses champs vides', () => {
  it('aucune valeur préremplie par l’écran', async () => {
    await rendreVierge()
    for (const titre of [
      'Tranches horaires et leurs tarifs', 'Mécanisme de compensation du surplus',
      'Structure du tarif', 'Taxes et charge minimale',
      'Indexation annuelle du tarif', 'Fiscalité et amortissement',
    ]) expect(screen.getAllByText(titre).length).toBeGreaterThan(0)

    for (const c of [
      'tou_source', 'tou_date_source', 'mecanisme_compensation',
      'report_periode', 'plafond_annuel_kwh', 'ratio_compensation',
      'pays_tarif', 'prix_unique_kwh', 'poste_haut', 'poste_bas',
      'charge_minimale_mad_jour', 'indexation_tarif_pct_an',
      'indexation_source', 'taux_imposition_pct', 'amortissement_duree_ans',
      'amortissement_coefficient', 'fiscalite_source',
    ]) expect(champ(c).value, c).toBe('')

    // Les 24 heures du découpage : vides ; aucun tarif ni aucune taxe.
    const heures = champ('tou_heures').querySelectorAll('input')
    expect(heures).toHaveLength(24)
    for (const cellule of heures) expect(cellule.value).toBe('')
    expect(champ('tou_tarifs').querySelectorAll('input')).toHaveLength(0)
    expect(champ('taxes').querySelectorAll('input')).toHaveLength(0)

    // Les choix servis sont ceux du serveur, rien de plus.
    expect(champ('structure_tarif').value).toBe('tranches')
    expect(champ('amortissement_mode').value).toBe('aucun')
    expect(champ('prix_incluent_taxes')).toHaveAttribute('aria-checked', 'true')
  })
})

describe('La limite de chaque réglage chiffré', () => {
  it('se lit sous le champ avant tout refus, et le refus se lit au même endroit', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockRejectedValue({ response: { status: 400, data:
      Object.fromEntries(Object.entries(LIMITES_TARIF).map(([c, l]) => [c, [`Valeur refusée. ${l}`]])) } })
    getTariffSettings.mockResolvedValue({ data: { ...VIERGE, surplus_injecte_compense: true } })
    rendreEcran()
    await waitFor(() => expect(champ('tou_source')).not.toBeNull())
    for (const [cle, limite] of Object.entries(LIMITES_TARIF)) {
      expect(champ(cle), cle).toHaveAccessibleDescription(expect.stringContaining(limite))
    }
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await screen.findByTestId('erreur-tolerance_kwh')
    for (const cle of Object.keys(LIMITES_TARIF)) {
      expect(champ(cle), cle).toHaveAccessibleDescription(expect.stringContaining('Valeur refusée.'))
    }
  })

  it('le compte des refus ne prend que les champs, pas l’enveloppe commune', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockRejectedValue({ response: { status: 400, data: {
      tolerance_kwh: ['Valeur refusée.'], error: { code: 'validation_error' } } } })
    await rendreVierge()
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByTestId('tarif-erreurs')).toHaveTextContent('Non enregistré — 1 champ à corriger')
    expect(screen.getByTestId('tarif-erreurs')).not.toHaveTextContent('error')
  })
})

describe('CALX72 — refus avant envoi et refus du serveur sous le bon champ', () => {
  it('un tarif horaire saisi sans tou_source est refusé AVANT envoi', async () => {
    const user = userEvent.setup()
    await rendreVierge()
    await user.type(screen.getByLabelText('Tranche Toute l’année 00 h'), 'pleine')
    const tarif = await screen.findByLabelText('Tarif de la tranche pleine')
    await user.type(tarif, '2')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))

    expect(updateTariffSettings).not.toHaveBeenCalled()
    const refus = screen.getByTestId('erreur-tou_source')
    expect(refus).toHaveTextContent(/^La source des tarifs horaires est obligatoire/)
    expect(champ('tou_source')).toHaveAttribute('aria-invalid', 'true')
    expect(champ('tou_source')).toHaveAttribute(
      'aria-describedby', 'tarif-tou_source-erreur tarif-tou_source-aide')
    expect(screen.getByTestId('tarif-erreurs'))
      .toHaveTextContent('Source des tarifs horaires')
  })

  it('le refus 400 du serveur atterrit sous le champ qu’il nomme', async () => {
    const user = userEvent.setup()
    const message = 'amortissement_coefficient : obligatoire pour '
      + 'l’amortissement dégressif — aucun coefficient n’est supposé.'
    updateTariffSettings.mockRejectedValue({
      response: { status: 400, data: { amortissement_coefficient: [message] } },
    })
    await rendreVierge()
    await user.selectOptions(champ('amortissement_mode'), 'degressif')
    await user.type(champ('amortissement_duree_ans'), '5')
    await user.type(champ('fiscalite_source'), 'CGI')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))

    await waitFor(() => expect(updateTariffSettings).toHaveBeenCalledTimes(1))
    const envoye = updateTariffSettings.mock.calls[0][0]
    expect(envoye.amortissement_mode).toBe('degressif')
    expect(envoye.amortissement_duree_ans).toBe('5')
    // Non changé : il n'est pas envoyé.
    expect(envoye).not.toHaveProperty('amortissement_coefficient')

    const refus = await screen.findByTestId('erreur-amortissement_coefficient')
    // Le nom technique du champ n'est pas montré.
    expect(refus).toHaveTextContent(/^Obligatoire pour l’amortissement dégressif/)
    expect(champ('amortissement_coefficient'))
      .toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByTestId('tarif-erreurs'))
      .toHaveTextContent('Coefficient dégressif')

    // Corriger le champ efface son refus.
    await user.type(champ('amortissement_coefficient'), '2')
    expect(screen.queryByTestId('erreur-amortissement_coefficient')).toBeNull()
  })
})

describe('Nombre hors plage — la limite est dite, rien n’est envoyé', () => {
  it.each([
    ['force_motrice_prix_kwh_ttc', 'De 0 à 20 MAD par kWh.'],
    ['redevance_compteur_mad_mois', 'Maximum : 99'],
  ])('%s = 123456789', async (nom, limite) => {
    const user = userEvent.setup()
    await rendreVierge()
    await user.clear(champ(nom))
    await user.type(champ(nom), '123456789')
    await user.click(screen.getByRole('button', { name: /Enregistrer/ }))

    expect(updateTariffSettings).not.toHaveBeenCalled()
    expect(screen.getByTestId(`erreur-${nom}`)).toHaveTextContent(limite)
    expect(champ(nom)).toHaveValue(123456789)
  })
})

describe('ERR-PARAM-REDEVANCE-COMPTEUR — redevance compteur saisissable', () => {
  it('champ vide servi, envoyé en nombre texte, null si vidé', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockResolvedValue({ data: { ...VIERGE } })
    await rendreVierge()
    expect(screen.getByText('Redevance compteur (MAD/mois)')).toBeInTheDocument()
    expect(champ('redevance_compteur_mad_mois').value).toBe('')
    await user.type(champ('redevance_compteur_mad_mois'), '39.94')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateTariffSettings).toHaveBeenCalledTimes(1))
    expect(updateTariffSettings.mock.calls[0][0].redevance_compteur_mad_mois)
      .toBe('39.94')
    await user.clear(champ('redevance_compteur_mad_mois'))
    await user.click(screen.getByRole('button', { name: /Enregistr/ }))
    await waitFor(() => expect(updateTariffSettings).toHaveBeenCalledTimes(2))
    expect(updateTariffSettings.mock.calls[1][0].redevance_compteur_mad_mois)
      .toBeNull()
  })

  it('un montant négatif est refusé avant envoi, sous le champ', async () => {
    const user = userEvent.setup()
    await rendreVierge()
    await user.type(champ('redevance_compteur_mad_mois'), '-3')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(updateTariffSettings).not.toHaveBeenCalled()
    expect(screen.getByTestId('erreur-redevance_compteur_mad_mois'))
      .toHaveTextContent('supérieur ou égal à 0')
  })

  it('le refus 400 du serveur atterrit sous le champ', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockRejectedValue({ response: { status: 400, data: {
      redevance_compteur_mad_mois: ['Valeur supérieure ou égale à 0 attendue.'],
    } } })
    await rendreVierge()
    await user.type(champ('redevance_compteur_mad_mois'), '5')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByTestId('erreur-redevance_compteur_mad_mois'))
      .toHaveTextContent('supérieure ou égale à 0')
  })
})

/* AGR210 — section « Pompage agricole » : barème des charges solaires de la
   société + règle FDA datée (calcul INTERNE). La réponse vient du contrat
   partagé `ventes/contract_samples/economie_pompage.json` (`reglages_lus`),
   jamais d'un mock inventé. */
const REGLAGES_POMPAGE = documentContrat('ventes', 'economie_pompage').reglages_lus
const CHARGES_CONTRAT = REGLAGES_POMPAGE['TariffSettings.charges_pompage_solaire'].exemple
const REGLE_CONTRAT = REGLAGES_POMPAGE['TariffSettings.regle_fda_pompage'].exemple

async function rendrePompage(charges = [], regle = {}) {
  getTariffSettings.mockResolvedValue({ data: {
    ...VIERGE, charges_pompage_solaire: charges, regle_fda_pompage: regle,
  } })
  rendreEcran()
  await waitFor(() => expect(screen.getByTestId('tarif-pompage')).toBeInTheDocument())
}

describe('AGR210 — Pompage agricole (charges + règle FDA, usage interne)', () => {
  it('société vierge : rien de prérempli, mention « usage interne »', async () => {
    await rendrePompage()
    expect(screen.getByText(/aucun montant d’aide n’est imprimé pour un client/))
      .toBeInTheDocument()
    expect(champ('regle_fda_pompage').value).toBe('')
    expect(document.getElementById('tarif-fda-taux_pct').value).toBe('')
    expect(champ('charges_pompage_solaire').querySelectorAll('input')).toHaveLength(0)
  })

  it('pré-remplir sans clic sur Enregistrer ⇒ aucun appel réseau', async () => {
    const user = userEvent.setup()
    await rendrePompage()
    await user.click(screen.getByRole('button', { name: /Pré-remplir depuis le Guide FDA 2024/ }))
    expect(document.getElementById('tarif-fda-taux_pct').value).toBe('30')
    expect(document.getElementById('tarif-fda-plafond_mad_par_projet').value).toBe('30000')
    expect(document.getElementById('tarif-fda-base').value).toBe('a_confirmer')
    expect(champ('regle_fda_pompage').value).toMatch(/Guide FDA édition 2024, p\.20-23/)
    expect(updateTariffSettings).not.toHaveBeenCalled()
  })

  it('source vide ⇒ message sous le champ, rien envoyé', async () => {
    const user = userEvent.setup()
    await rendrePompage()
    await user.type(document.getElementById('tarif-fda-taux_pct'), '30')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(updateTariffSettings).not.toHaveBeenCalled()
    expect(screen.getByTestId('erreur-regle_fda_pompage')).toHaveTextContent('source')
    expect(champ('regle_fda_pompage')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByTestId('tarif-erreurs')).toHaveTextContent('Règle FDA pompage')
  })

  it('le refus 400 du serveur s’affiche sous le champ qu’il nomme', async () => {
    const user = userEvent.setup()
    const message = 'charges_pompage_solaire : ligne 1, la source est obligatoire.'
    updateTariffSettings.mockRejectedValue({
      response: { status: 400, data: { charges_pompage_solaire: [message] } },
    })
    await rendrePompage(CHARGES_CONTRAT, REGLE_CONTRAT)
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByTestId('erreur-charges_pompage_solaire'))
      .toHaveTextContent(/^Ligne 1, la source est obligatoire\.$/)
  })

  it('enregistrer → rouvrir → enregistrer sans toucher aux charges = objet serveur identique', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockResolvedValue({ data: {
      ...VIERGE, charges_pompage_solaire: CHARGES_CONTRAT,
      regle_fda_pompage: REGLE_CONTRAT, version: 2,
    } })
    await rendrePompage(CHARGES_CONTRAT, REGLE_CONTRAT)
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateTariffSettings).toHaveBeenCalledTimes(1))
    const premier = updateTariffSettings.mock.calls[0][0]
    // Seul le champ changé part : barème et règle restent ceux du serveur.
    expect(premier).toEqual({ pays_tarif: 'MAROC' })
  })
})

// CIQ227 — études commerciales et industrielles.
const SCENARIOS_CI = [
  { cle: 'indexation_tarif', variation_pct: 3, source: 'Historique ONEE publié' },
  { cle: 'degradation', variation_pct: 0.5, source: 'Garantie fabricant' },
]

async function rendreCi(scenarios = [], autorisee = false, avis = '') {
  getTariffSettings.mockResolvedValue({ data: {
    ...VIERGE, sensibilites_ci: scenarios,
    mention_credit_bail_autorisee: autorisee, mention_credit_bail_source: avis,
  } })
  rendreEcran()
  await waitFor(() => expect(screen.getByTestId('tarif-ci')).toBeInTheDocument())
}

describe('CIQ227 — Études commerciales et industrielles', () => {
  it('vide par défaut : la phrase « aucun scénario » et l’interrupteur éteint', async () => {
    await rendreCi()
    expect(screen.getByTestId('tarif-ci-vide')).toHaveTextContent(
      'le document n’affiche aucune sensibilité')
    expect(screen.getByRole('switch', { name: /crédit-bail/ })).not.toBeChecked()
    expect(champ('mention_credit_bail_source').value).toBe('')
  })

  it('scénario sans source ⇒ erreur sous le champ, rien envoyé', async () => {
    const user = userEvent.setup()
    await rendreCi()
    await user.click(screen.getByRole('button', { name: /Ajouter un scénario/ }))
    const variation = screen.getByLabelText('Variation du scénario 1 (%)')
    expect(variation).toHaveAttribute('step', 'any')
    await user.type(variation, '2.5')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(updateTariffSettings).not.toHaveBeenCalled()
    expect(screen.getByTestId('erreur-sensibilites_ci')).toHaveTextContent('source')
  })

  it('au plus 4 scénarios', async () => {
    const user = userEvent.setup()
    await rendreCi()
    for (let i = 0; i < 5; i += 1) {
      const bouton = screen.getByRole('button', { name: /Ajouter un scénario/ })
      if (!bouton.disabled) await user.click(bouton)
    }
    expect(screen.getAllByLabelText(/^Source du scénario/)).toHaveLength(4)
    expect(screen.getByRole('button', { name: /Ajouter un scénario/ })).toBeDisabled()
  })

  it('interrupteur sans avis juridique ⇒ refus affiché sous le champ', async () => {
    const user = userEvent.setup()
    await rendreCi()
    await user.click(screen.getByRole('switch', { name: /crédit-bail/ }))
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(updateTariffSettings).not.toHaveBeenCalled()
    expect(screen.getByTestId('erreur-mention_credit_bail_source'))
      .toHaveTextContent('avis juridique')
  })

  it('le refus 400 du serveur s’affiche sous le champ qu’il nomme', async () => {
    const user = userEvent.setup()
    const message = 'sensibilites_ci[0].source : la source du scénario est obligatoire.'
    updateTariffSettings.mockRejectedValue({
      response: { status: 400, data: { sensibilites_ci: [message] } },
    })
    await rendreCi(SCENARIOS_CI)
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByTestId('erreur-sensibilites_ci'))
      .toHaveTextContent(/^Ligne 1 : la source du scénario est obligatoire\.$/)
  })

  it('enregistrer → rouvrir → enregistrer sans toucher aux scénarios = valeurs identiques', async () => {
    const user = userEvent.setup()
    const reponse = { ...VIERGE, sensibilites_ci: SCENARIOS_CI,
      mention_credit_bail_autorisee: true,
      mention_credit_bail_source: 'Avis cabinet X, 12/10/2026', version: 2 }
    updateTariffSettings.mockResolvedValue({ data: reponse })
    await rendreCi(SCENARIOS_CI, true, 'Avis cabinet X, 12/10/2026')
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateTariffSettings).toHaveBeenCalledTimes(1))
    const premier = updateTariffSettings.mock.calls[0][0]
    // Seul le champ changé part : scénarios et mention restent ceux du serveur.
    expect(premier).toEqual({ pays_tarif: 'MAROC' })
  })
})

describe('AERR56 — lecture rejetée : jamais enregistrable', () => {
  it('Enregistrer indisponible, aucun PATCH, Réessayer relance la lecture', async () => {
    const user = userEvent.setup()
    getTariffSettings.mockReset()
    updateTariffSettings.mockReset()
    getTariffSettings.mockRejectedValueOnce(new Error('boom'))
    rendreEcran()
    expect(await screen.findByText(/Réglages non chargés/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(updateTariffSettings).not.toHaveBeenCalled()
    getTariffSettings.mockResolvedValue({ data: VIERGE })
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(champ('pays_tarif')).not.toBeNull())
    toucher()
    expect(screen.getByRole('button', { name: /Enregistrer/ })).toBeEnabled()
    expect(getTariffSettings).toHaveBeenCalledTimes(2)
  })
})

describe('TP-39 tarification : réseau coupé', () => {
  it('une phrase reste à côté du bouton', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockRejectedValue(new Error('Network Error'))
    await rendreVierge()
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    expect(await screen.findByText(/Non enregistré, votre saisie est gardée\./))
      .toHaveAttribute('role', 'alert')
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement (la phrase est en
// tête de page : `ParametresEntreprise.ongletsVisibles.test.jsx`).
describe('TP-42 TarificationSection en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    rendreEcran({ role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] })
    await waitFor(() => expect(champ('tou_source')).not.toBeNull())
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
  })
})

describe('Grille horaire au téléphone', () => {
  it('trois heures par ligne pour que le nom de la tranche reste lisible', async () => {
    await rendreVierge()
    const heure = document.querySelector('input[aria-label$=" 00 h"]')
    expect(heure.closest('.grid')).toHaveClass('grid-cols-3')
    expect(heure).toHaveClass('px-1.5')
  })
})

describe('TP-40 — portée de la tarification', () => {
  const phrase = /règle de l’aide FDA changent aussi sur les devis agricoles déjà envoyés/

  it('paraît à côté du bouton, et pas en lecture seule', async () => {
    await rendreVierge()
    expect(screen.getByText(phrase)).toBeInTheDocument()
    expect(screen.getByText(/^Barème ONEE résidentiel et redevance compteur/))
      .toBeInTheDocument()
    cleanup()
    rendreEcran({ role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] })
    await waitFor(() => expect(champ('tou_source')).not.toBeNull())
    expect(screen.queryByText(phrase)).toBeNull()
  })
})

describe('blocs repliés : la ligne fermée dit vrai, saisie et refus se voient', () => {
  const pli = (nom) => champ(nom).closest('details')
  const ligne = (nom) => pli(nom).querySelector('[data-testid="pli-valeurs"]').textContent

  it('société vierge : fermés, valeurs en cours ou « Rien de réglé »', async () => {
    await rendreVierge()
    expect(pli('tou_source').open).toBe(false)
    expect(ligne('force_motrice_prix_kwh_ttc')).toBe('0,95 MAD/kWh TTC')
    expect(ligne('tou_source')).toBe('Rien de réglé')
    expect(champ('tolerance_kwh').closest('details')).toBeNull()
  })

  it('saisie non envoyée : « À enregistrer » ; refus : le bloc s’ouvre', async () => {
    const user = userEvent.setup()
    updateTariffSettings.mockRejectedValue({
      response: { status: 400, data: { pays_tarif: ['Refusé.'] } },
    })
    await rendreVierge()
    toucher()
    expect(pli('pays_tarif').querySelector('summary').textContent).toContain('À enregistrer')
    expect(pli('tou_source').querySelector('summary').textContent).not.toContain('À enregistrer')
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await screen.findByTestId('tarif-erreurs')
    expect(pli('pays_tarif').open).toBe(true)
    expect(pli('tou_source').open).toBe(false)
  })

  it('une ancienne valeur hors limites, laissée telle quelle, ne bloque pas un autre réglage', async () => {
    const user = userEvent.setup()
    await rendreVierge({ surplus_prix_kwh_ttc: '45.0000' })
    updateTariffSettings.mockResolvedValue({ data: {} })
    toucher()
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/ }))
    await waitFor(() => expect(updateTariffSettings).toHaveBeenCalledTimes(1))
    expect(Object.keys(updateTariffSettings.mock.calls[0][0])).toEqual(['pays_tarif'])
  })
})
