// AGEN11 (D-ACAL-97, contrôle C4-E7) — l'aperçu de l'écran devis (production,
// économies, payback) vient du MOTEUR UNIQUE : la conception rangée du lead
// (`GET conception/<lead>/`) puis l'aperçu sans écriture de ce qui est tapé
// (`POST conception/apercu/`, ADEV152), « Calcul en cours… » pendant l'appel ;
// le payback affiché est celui SERVI (devis de référence, comme le PDF), jamais
// un cashflow refait dans le navigateur. La saisie reste libre : le nombre
// tapé part tel quel, jamais arrondi.
//
// L'écran RÉEL est rendu en édition (`?edit=`) ; la valeur lue est l'ancre
// QA-FIGURES `data-figure` — aucune lecture de source. Les réponses mockées
// sont celles du contrat committé `conception_lead.json` (PACT10).
//
// Run : npx vitest run src/pages/ventes/DevisGeneratorPaybackMoteur.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { act, cleanup, fireEvent, render, waitFor, within, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { exempleContrat, documentContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiMock({
    getLead: vi.fn(() => Promise.reject(new Error('sans lead'))), getClients: vi.fn(), getLeads: vi.fn(),
}))
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiMock({
    getPrixApplicable: vi.fn(),
    // Le jumeau horaire ne répond jamais : seules les routes du moteur unique servent.
    postEtudeHorairePreview: vi.fn(() => new Promise(() => {})),
    getConceptionLead: vi.fn(),
    apercuConception: vi.fn(),
    composerDevis: vi.fn(),
}))
// AGEN13 — le calcul local (`calc/roi.js`) n'existe plus : sa disparition est
// épinglée par `features/ventes/solar.test.mjs` (cas AGEN13).

import crmApi from '../../api/crmApi'
import ventesApi from '../../api/ventesApi'
import stockApi from '../../api/stockApi'
import DevisGenerator from './DevisGenerator'
import {
  ONDULEUR, PANNEAU, declarerBeforeEachDevis, ligneProduit, lignesResidentielles, makeDevisStore, renderGeneratorPage,
} from './devisGenerator.testHelpers.jsx'
import { reunirOptions } from './generator/hooks/useConceptionEcran'
import { FENETRE_REFERENCE_MS } from '../../features/ventes/quote/ecranDefauts.js'

const RANGEE = exempleContrat('ventes', 'conception_lead')
const APERCU = documentContrat('ventes', 'conception_lead').apercu.reponse
//: Un retour en années au format de l'écran (dixième, virgule française).
const ans = (v) => v.toFixed(1).replace('.', ',')
// L'aperçu sur l'investissement des lignes de l'écran : son payback diffère de la version rangée.
const APERCU_SUR_LES_LIGNES = { ...APERCU, valeurs: { sans: { ...APERCU.valeurs.sans,
  payback: { valeur: 4.2, unite: 'ans', source: 'devis' } } } }
// Sans investissement dans le corps, le serveur ne sert aucun payback.
const APERCU_SANS_PRIX = { ...APERCU, valeurs: { sans: { ...APERCU.valeurs.sans,
  payback: { valeur: null, unite: 'ans', source: 'moteur' } } } }

function devisRouvert(lead) {
  return {
    data: {
      id: 336, reference: 'DEV-202609-0201', statut: 'brouillon', modifiable: true, raison_non_modifiable: '',
      revision_possible: false, is_active: true, lead, client: 9,
      mode_installation: 'residentiel', taux_tva: '20.00', remise_globale: '0',
      etude_params: { scenario: 'Sans batterie' },
      lignes: lignesResidentielles(PANNEAU, ONDULEUR),
    },
  }
}

// L93F-21 — le même devis, au nombre de panneaux de la conception rangée (sinon ses chiffres sont ceux d'une autre taille).
function devisAuCompteRange(compte = RANGEE.valeurs.sans.nb_panneaux.valeur) {
  const devis = devisRouvert(RANGEE.lead)
  const [panneau, ...autres] = devis.data.lignes
  devis.data.lignes = [{ ...panneau, quantite: String(compte) }, ...autres]
  return devis
}

// E7d — un onduleur hybride et une batterie du catalogue (option « avec » des lignes).
const HYBRIDE = { id: 103, nom: 'Onduleur hybride Deye 5kW Monophasé', prix_vente: 14000, tva: 20, is_archived: false }
const BATTERIE = { id: 104, nom: 'Batterie Dyness 5 kWh', prix_vente: 16000, tva: 20, is_archived: false }

declarerBeforeEachDevis({ stockApi, ventesApi, produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], devis: () => devisRouvert(RANGEE.lead), localStorage: true })

function renderEdition() {
  return render(
    <Provider store={makeDevisStore('normal', 'Commercial')}>
      <MemoryRouter initialEntries={['/ventes/devis/nouveau?edit=336']}>
        <Routes>
          <Route path="/ventes/devis/nouveau" element={<DevisGenerator />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

const figure = (container, nom) => container
  .querySelector(`[data-figure="${nom}"][data-figure-option="sans"], [data-figure="${nom}"]:not([data-figure-option])`)
  ?.getAttribute('data-figure-value') ?? null

describe('AGEN11 — l’aperçu de l’écran devis vient du moteur unique', () => {
  it('avec lead : la conception rangée, puis l’aperçu de la saisie ; payback de l’aperçu ; saisie non arrondie', async () => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({
      data: corps?.investissement ? APERCU_SUR_LES_LIGNES : APERCU }))
    const { container } = renderEdition()

    await waitFor(() => expect(ventesApi.getConceptionLead).toHaveBeenCalledWith(String(RANGEE.lead)), { timeout: 5000 })
    await waitFor(() => expect(container.querySelector('[data-testid="bandeau-modele-conception"]')).not.toBeNull(),
      { timeout: 5000 })
    const hiver = container.querySelector('#gen-hiver')
    await act(async () => { fireEvent.change(hiver, { target: { value: '1400.5' } }) })
    expect(hiver.value).toBe('1400.5')  // jamais arrondi ni refusé
    await waitFor(() => {
      const corps = ventesApi.apercuConception.mock.calls.at(-1)?.[0]
      expect(corps?.lead).toBe(RANGEE.lead)
      expect(corps?.entrees?.facture_hiver).toBe('1400.5')  // tel que tapé
    }, { timeout: 5000 })
    const production = APERCU.valeurs.sans.production_annuelle.valeur
    // La production affichée est celle de l'APERÇU (12 000), plus celle rangée (10 000).
    await waitFor(() => expect((figure(container, 'production_annuelle_kwh') || '').replace(/\D/g, ''))
      .toBe(String(production)), { timeout: 5000 })
    // E7d (M1) — le payback est celui de l'APERÇU, calculé sur le TTC des lignes de
    // l'écran (envoyé avec le corps), jamais celui du devis de référence de la version rangée.
    const corps = ventesApi.apercuConception.mock.calls.at(-1)[0]
    expect(String(Math.round(corps.investissement.sans))).toBe((figure(container, 'total_ttc') || '').replace(/\D/g, ''))
    // Revue de l'écran (25/11) — une règle d'arrondi : au dixième, virgule française.
    expect(figure(container, 'payback_ans')).toBe(`${ans(APERCU_SUR_LES_LIGNES.valeurs.sans.payback.valeur)} ans`)
    expect(figure(container, 'payback_ans')).not.toBe(`${ans(RANGEE.valeurs.sans.payback.valeur)} ans`)
  }, 20000)

  it('ACAL1219 — facture à 900 MAD tombée dans un saut du barème : le recalage est dit dans la carte ; hors saut, rien', async () => {
    // La forme servie par le moteur unique : `blocs.etude_horaire.detail_consommation` (contrat etude_horaire.json).
    const saut = { montant_declare_mad: 900, montant_retenu_mad: 831.61, montant_au_dessus_du_saut_mad: 954.59, kwh_mensuel: 510 }
    const recalee = { ...APERCU, blocs: { ...APERCU.blocs, etude_horaire: { ...APERCU.blocs.etude_horaire,
      detail_consommation: { ...APERCU.blocs.etude_horaire.detail_consommation, montants_dans_un_saut: [saut] } } } }
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({
      data: Number(corps?.entrees?.facture_hiver) === 900 ? recalee : APERCU }))
    const { container } = renderEdition()
    await waitFor(() => expect(container.querySelector('#gen-hiver')).not.toBeNull(), { timeout: 5000 })
    const taper = (value) => act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value } }) })
    const ligne = () => container.querySelector('#gen-sec-simulation [data-testid="etude-horaire-facture-recalee"]')
    await taper('900')
    await waitFor(() => expect(ligne()?.textContent)
      .toMatch(/^Facture d'hiver déclarée 900 MAD : .*le calcul retient 831,61 MAD \(510 kWh\/mois\)/), { timeout: 5000 })
    await taper('1400')
    await waitFor(() => expect(ligne()).toBeNull(), { timeout: 5000 })
  }, 20000)

  it('lignes sans prix : le payback dit « après enregistrement », aucun investissement envoyé', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.lignes = devis.data.lignes.map((l) => ({ ...l, prix_unitaire: '0.00' }))
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU_SANS_PRIX })
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(container.querySelector('[data-testid="bandeau-modele-conception"]')).not.toBeNull(),
      { timeout: 5000 })
    await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 5000 })
    expect(ventesApi.apercuConception.mock.calls.every(([c]) => !('investissement' in c))).toBe(true)
    await waitFor(() => expect(container.querySelector('[data-figure="payback_ans"]')?.textContent || container.textContent)
      .toContain('après enregistrement'), { timeout: 5000 })
  }, 20000)

  // ACAL1204 — aucune ligne panneau ⇒ aucun retour chiffré (« à chiffrer ») ; un panneau ⇒ le retour servi revient.
  it('ACAL1204 — onduleur seul (aucun panneau) : « à chiffrer : ajoutez les panneaux », jamais le retour servi', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.lignes = devis.data.lignes.filter((l) => l.produit !== PANNEAU.id)
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU_SUR_LES_LIGNES })
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 5000 })
    await waitFor(() => expect(container.querySelector('[data-testid="bandeau-modele-conception"]')).not.toBeNull(),
      { timeout: 5000 })
    expect(container.textContent).toContain('à chiffrer : ajoutez les panneaux')
    expect(container.textContent).not.toContain('4,2 ans')
    expect(figure(container, 'payback_ans')).toBeNull()  // aucune ancre chiffrée
  }, 20000)

  it('ACAL1204 — avec une ligne panneau > 0 : le retour servi revient', async () => {
    const devis = devisRouvert(RANGEE.lead)
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({
      data: corps?.investissement ? APERCU_SUR_LES_LIGNES : APERCU }))
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(figure(container, 'payback_ans')).toBe('4,2 ans'), { timeout: 5000 })
  }, 20000)

  // ACAL1204 — « Les deux » : l'option « avec » sans aucune ligne panneau ne chiffre aucun retour,
  // même quand le serveur en sert un ; l'option « sans » (4 panneaux) garde le sien.
  it('ACAL1204 — option « avec » sans panneau : « à chiffrer : ajoutez les panneaux », « sans » garde son retour', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.etude_params = { scenario: 'Les deux' }
    const [panneau, onduleur] = devis.data.lignes
    devis.data.lignes = [
      { ...panneau, quantite: '4', variante: 'sans' },
      { ...onduleur, variante: 'sans' },
      { ...ligneProduit({ id: 4, produit: HYBRIDE, quantite: '1', prix_unitaire: '14000.00', taux_tva: '20.00', ordre: 3 }), variante: 'avec' },
      { ...ligneProduit({ id: 5, produit: BATTERIE, quantite: '1', prix_unitaire: '16000.00', taux_tva: '20.00', ordre: 4 }), variante: 'avec' },
    ]
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockRejectedValue({ response: { status: 404 } })
    const une = (opt) => ({ ...APERCU, option_retenue: opt, valeurs: { [opt]: { ...APERCU.valeurs.sans,
      payback: { valeur: 4.2, unite: 'ans', source: 'devis' } } } })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({ data:
      corps?.imposes?.batterie_produit_id ? une('avec') : une('sans') }))
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    const roi = (opt) => container.querySelector(`[data-figure="payback_ans"][data-figure-option="${opt}"]`)
      ?.getAttribute('data-figure-value') ?? null
    await waitFor(() => expect(roi('sans')).toBe('4,2 ans'), { timeout: 10000 })
    expect(roi('avec')).toBeNull()
    expect(container.textContent).toContain('à chiffrer : ajoutez les panneaux')
  }, 30000)

  it('sans lead : rien avant la saisie, « Calcul en cours… » pendant l’appel, puis les chiffres servis', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert(null))
    let repondre
    ventesApi.apercuConception.mockImplementation(() => new Promise((r) => { repondre = r }))
    const { container } = renderEdition()
    await waitFor(() => expect(container.querySelector('#gen-hiver')).not.toBeNull(), { timeout: 5000 })
    expect(ventesApi.getConceptionLead).not.toHaveBeenCalled()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(container.querySelector('[data-testid="apercu-conception-attente"]')?.textContent)
      .toContain('Calcul en cours'), { timeout: 5000 })
    await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 5000 })
    const corps = ventesApi.apercuConception.mock.calls.at(-1)[0]
    expect(corps).toMatchObject({ lead: null, calepinage: null, entrees: { facture_hiver: '1400', type_installation: 'residentiel' } })
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU })  // puis l'aperçu à la composition des lignes
    await act(async () => { repondre({ data: APERCU }) })
    await waitFor(() => expect(container.querySelector('[data-testid="bandeau-modele-conception"]')).not.toBeNull(),
      { timeout: 5000 })
    expect((figure(container, 'economie_annuelle') || '').replace(/\D/g, ''))
      .toBe(String(APERCU.valeurs.sans.economies_annuelles.valeur))
    // E7d (M1) — sans lead ni devis de référence, le payback est celui de l'aperçu sur les
    // lignes chiffrées de l'écran (plus « N/A » pour un brouillon aux lignes chiffrées).
    expect(corps.investissement.sans).toBeGreaterThan(0)
    expect(figure(container, 'payback_ans')).toBe(`${ans(APERCU.valeurs.sans.payback.valeur)} ans`)
  }, 20000)

  // E7d (CI e2e figures-parite, 25/11) — un devis « Les deux » aux champs PV
  // divergents (8 panneaux sans, 10 avec), rouvert sans rien taper et SANS
  // version rangée : l'aperçu est demandé sur les valeurs du lead (aucun nombre
  // de panneaux imposé — l'imposition ne sert qu'UNE option) ; sa conception
  // porte les mêmes comptes que les lignes ⇒ la production de CHAQUE option.
  it('« Les deux » divergent sans version rangée : la production de chaque option', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.etude_params = { scenario: 'Les deux' }
    const [panneau, onduleur] = devis.data.lignes
    devis.data.lignes = [{ ...panneau, variante: 'sans' }, { ...panneau, id: 3, quantite: '10', variante: 'avec', ordre: 2 },
      onduleur]
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockRejectedValue({ response: { status: 404 } })
    const option = (nb, production) => ({ ...APERCU.valeurs.sans,
      nb_panneaux: { valeur: nb, unite: 'panneaux', source: 'moteur' },
      module_produit: { valeur: PANNEAU.id, unite: null, source: 'moteur' },
      onduleur_produit: { valeur: ONDULEUR.id, unite: null, source: 'moteur' },
      production_annuelle: { valeur: production, unite: 'kWh/an', source: 'moteur' } })
    const deuxOptions = { ...APERCU, option_retenue: 'avec', valeurs: { sans: option(8, 9000), avec: option(10, 11250) } }
    const uneOption = { ...APERCU, valeurs: { sans: option(8, 9000) } }
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({
      data: corps?.imposes?.nb_panneaux ? uneOption : deuxOptions }))
    const { container } = renderEdition()
    const prod = (opt) => container.querySelector(`[data-figure="production_annuelle_kwh"][data-figure-option="${opt}"]`)
      ?.getAttribute('data-figure-value')?.replace(/\D/g, '')
    await waitFor(() => expect([prod('sans'), prod('avec')]).toEqual(['9000', '11250']), { timeout: 8000 })
    expect(ventesApi.apercuConception.mock.calls.every(([c]) => !c?.imposes?.nb_panneaux)).toBe(true)
  }, 20000)

  // E7d (revue de l'écran, 25/11, BLOQUANT) — « Les deux » 4 / 8 panneaux, 12 factures
  // tapées : la conception sur les valeurs du lead re-dimensionne (3 panneaux) ; l'écran
  // impose alors SA composition — les produits de SES lignes (panneau, onduleur réseau
  // pour « sans » ; onduleur hybride + batterie pour « avec »), un aperçu par option — et
  // les cartes des DEUX options se remplissent ; jamais un panneau absent des lignes.
  it('« Les deux » 4 / 8, factures tapées : composition des lignes imposée par option', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.etude_params = { scenario: 'Les deux' }
    const [panneau, onduleur] = devis.data.lignes
    devis.data.lignes = [
      { ...panneau, quantite: '4', variante: 'sans' },
      { ...panneau, id: 3, quantite: '8', variante: 'avec', ordre: 1 },
      { ...onduleur, variante: 'sans' },
      ligneProduit({ id: 4, produit: HYBRIDE, quantite: '1', prix_unitaire: '14000.00', taux_tva: '20.00', ordre: 3 }),
      ligneProduit({ id: 5, produit: BATTERIE, quantite: '1', prix_unitaire: '16000.00', taux_tva: '20.00', ordre: 4 }),
    ].map((l, i) => (i >= 3 ? { ...l, variante: 'avec' } : l))
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockRejectedValue({ response: { status: 404 } })
    const une = (opt, production) => ({ ...APERCU, option_retenue: opt, valeurs: { [opt]: { ...APERCU.valeurs.sans,
      nb_panneaux: { valeur: 3, unite: 'panneaux', source: 'moteur' },
      production_annuelle: { valeur: production, unite: 'kWh/an', source: 'moteur' } } } })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({ data:
      !corps?.imposes?.nb_panneaux ? une('sans', 2600) : corps.imposes.batterie_produit_id ? une('avec', 7037)
        : une('sans', 3518) }))
    const { container } = renderEdition()
    for (const c of [...container.querySelectorAll('.gen-monthly-grid input')]) {
      await act(async () => { fireEvent.change(c, { target: { value: '800' } }) })
    }
    const prod = (opt) => container.querySelector(`[data-figure="production_annuelle_kwh"][data-figure-option="${opt}"]`)
      ?.getAttribute('data-figure-value')?.replace(/\D/g, '')
    const imposesFaits = () => ventesApi.apercuConception.mock.calls.map(([c]) => c.imposes).filter((i) => i.nb_panneaux)
    // Les deux DERNIERS aperçus imposés portent les 12 factures tapées (la frappe est finie).
    await waitFor(() => expect(imposesFaits().slice(-2).map((i) => i.consommation?.source))
      .toEqual(['factures', 'factures']), { timeout: 10000 })
    await waitFor(() => expect([prod('sans'), prod('avec')]).toEqual(['3518', '7037']), { timeout: 10000 })
    const imposes = imposesFaits()
    expect(imposes).toContainEqual(expect.objectContaining({ nb_panneaux: 4, panneau_produit_id: PANNEAU.id,
      onduleur_produit_id: ONDULEUR.id }))
    expect(imposes).toContainEqual(expect.objectContaining({ nb_panneaux: 8, panneau_produit_id: PANNEAU.id,
      onduleur_produit_id: HYBRIDE.id, batterie_produit_id: BATTERIE.id }))
  }, 30000)

  // Revue de l'écran (25/11) — trois paybacks « avec batterie » sur un même onglet : la
  // carte (ce devis, ses lignes), le tableau et la falaise (taille, batterie et prix du
  // MOTEUR). Chacun dit pour quoi il est calculé ; un seul arrondi (dixième, virgule).
  it('L93F-18 — l’option vend 5 panneaux, l’aperçu libre en chiffre 8 : « calcul en cours… », jamais l’économie de 8', async () => {
    const chiffree = (table, nb, eco) => ({ ...table, nb_panneaux: { ...table.nb_panneaux, valeur: nb },
      economies_annuelles: { ...table.economies_annuelles, valeur: eco } })
    const reponse = (valeurs) => ({ ...APERCU, livrabilite: null, valeurs })
    const libre = reponse({ sans: chiffree(APERCU.valeurs.sans, 8, 5814), avec: chiffree(APERCU.valeurs.sans, 8, 7935) })
    const lignes = (id, produit, quantite, variante) => ({ ...ligneProduit({
      id, produit, quantite, prix_unitaire: '1200.00', taux_tva: '20.00', ordre: id }), variante })
    const devis = devisRouvert(RANGEE.lead)
    devis.data.etude_params = { scenario: 'Les deux' }
    devis.data.lignes = [lignes(1, PANNEAU, '8', 'sans'), lignes(2, PANNEAU, '5', 'avec'), lignes(3, ONDULEUR, '1', 'sans'),
      lignes(4, HYBRIDE, '1', 'avec'), lignes(5, BATTERIE, '1', 'avec')]
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    let repondre = null
    const attente = new Promise((resolve) => { repondre = resolve })
    ventesApi.apercuConception.mockImplementation((corps) => {
      const nb = corps?.imposes?.nb_panneaux
      if (!nb) return Promise.resolve({ data: libre })
      return attente.then(() => ({ data: reponse(nb === 5 ? { avec: chiffree(APERCU.valeurs.sans, 5, 7736) }
        : { sans: chiffree(APERCU.valeurs.sans, 8, 5538) }) }))
    })
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '800' } }) })
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.some(([c]) => c?.imposes?.nb_panneaux === 5)).toBe(true),
      { timeout: 5000 })
    const simulation = () => container.querySelector('#gen-sec-simulation').textContent.replace(/\s/g, '')
    expect(simulation()).not.toContain('7935')
    expect(container.querySelector('[data-testid="etude-horaire-dimensionnement"]')).toBeNull()
    expect(simulation()).toMatch(/calculencours…/i)
    // L93K-4 — les deux colonnes d'un même devis : « sans » garde les journées types de son document.
    expect(ventesApi.apercuConception.mock.calls.map(([c]) => c).filter((c) => c.imposes.nb_panneaux)
      .every((c) => c.deux_options === true)).toBe(true)
    await act(async () => { repondre() })
    await waitFor(() => expect(simulation()).toContain('7736'), { timeout: 5000 })
    expect(simulation()).not.toContain('7935')
  }, 20000)

  it('L93K-4 — devis « sans batterie » seul : l’économie de son document (5 814), jamais celle de la conception à deux options (5 550)', async () => {
    const chiffree = (eco) => ({ ...APERCU.valeurs.sans, nb_panneaux: { ...APERCU.valeurs.sans.nb_panneaux, valeur: 8 },
      module_produit: { valeur: PANNEAU.id }, onduleur_produit: { valeur: ONDULEUR.id },  // les produits des lignes : rien d'autre n'impose
      economies_annuelles: { ...APERCU.valeurs.sans.economies_annuelles, valeur: eco } })
    ventesApi.getDevisById.mockResolvedValue(devisAuCompteRange(8))
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({ data: { ...APERCU, livrabilite: null,
      valeurs: corps?.imposes?.nb_panneaux ? { sans: chiffree(5814) } : { sans: chiffree(5550), avec: chiffree(7935) } } }))
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '800' } }) })
    const simulation = () => container.querySelector('#gen-sec-simulation').textContent.replace(/\s/g, '')
    await waitFor(() => expect(simulation()).toContain('5814'), { timeout: 5000 })
    expect(simulation()).not.toContain('5550')
    expect(ventesApi.apercuConception.mock.calls.some(([c]) => 'deux_options' in c)).toBe(false)
  }, 20000)

  it('L93F-21 — la version rangée (8 panneaux) se tait pendant l’appel ; le refus de l’option batterie est dit, pas le délai de l’autre', async () => {
    const chiffree = (nb, eco) => ({ ...APERCU.valeurs.sans, nb_panneaux: { ...APERCU.valeurs.sans.nb_panneaux, valeur: nb },
      economies_annuelles: { ...APERCU.valeurs.sans.economies_annuelles, valeur: eco } })
    const libre = { ...APERCU, livrabilite: null, valeurs: { sans: chiffree(8, 5814), avec: chiffree(8, 7935) } }
    const lignes = (id, produit, quantite, variante) => ({ ...ligneProduit({
      id, produit, quantite, prix_unitaire: '1200.00', taux_tva: '20.00', ordre: id }), variante })
    const devis = devisRouvert(RANGEE.lead)
    devis.data.etude_params = { scenario: 'Les deux' }
    devis.data.lignes = [lignes(1, PANNEAU, '8', 'sans'), lignes(2, PANNEAU, '5', 'avec'), lignes(3, ONDULEUR, '1', 'sans'),
      lignes(4, HYBRIDE, '1', 'avec'), lignes(5, BATTERIE, '1', 'avec')]
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: { ...RANGEE, livrabilite: null, valeurs: libre.valeurs } })
    const motif = 'Aucune batterie disponible (ou sans prix) dans le catalogue.'
    let repondre = null
    const premier = new Promise((resolve) => { repondre = resolve })
    ventesApi.apercuConception.mockImplementation((corps) => {
      const nb = corps?.imposes?.nb_panneaux
      if (!nb) return premier.then(() => ({ data: libre }))
      if (nb === 5) return Promise.resolve({ data: { etat: 'refus', refus: { message: motif } } })
      return new Promise((_, rejeter) => { setTimeout(() => rejeter(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })), 50) })
    })
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '800' } }) })
    await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 5000 })
    const simulation = () => container.querySelector('#gen-sec-simulation').textContent
    expect(simulation().replace(/\s/g, '')).not.toContain('7935')
    expect(simulation()).toMatch(/calcul en cours…/i)
    await act(async () => { repondre() })
    await waitFor(() => expect(simulation()).toContain(motif), { timeout: 5000 })
    await act(async () => { await new Promise((r) => { setTimeout(r, 120) }) })
    expect(simulation()).toContain(motif)
    expect(simulation()).not.toContain('met plus de temps que prévu')
  }, 20000)

  // L93K-1 (ACAL2148) — deux tailles : deux calculs. Celui de l'option batterie est coupé (60 s) ou échoue alors que
  // « sans batterie » a répondu : la tuile n'affichait AUCUN chiffre. Elle garde la colonne reçue et dit l'autre indisponible.
  describe('L93K-1 — la colonne « sans batterie » reçue reste affichée quand le calcul de l’option batterie tarde ou échoue', () => {
    const chiffree = (nb, eco) => ({ ...APERCU.valeurs.sans, nb_panneaux: { ...APERCU.valeurs.sans.nb_panneaux, valeur: nb },
      economies_annuelles: { ...APERCU.valeurs.sans.economies_annuelles, valeur: eco } })
    const reponse = (valeurs) => ({ data: { ...APERCU, livrabilite: null, valeurs } })
    const lignes = (id, produit, quantite, variante) => ({ ...ligneProduit({
      id, produit, quantite, prix_unitaire: '1200.00', taux_tva: '20.00', ordre: id }), variante })
    // Le devis de la fiche : 8 panneaux sans batterie, 5 avec ; `avec` : ce que rend CHAQUE calcul de l'option batterie.
    const ouvrir = async (avec) => {
      const devis = devisRouvert(RANGEE.lead)
      devis.data.etude_params = { scenario: 'Les deux' }
      devis.data.lignes = [lignes(1, PANNEAU, '8', 'sans'), lignes(2, PANNEAU, '5', 'avec'), lignes(3, ONDULEUR, '1', 'sans'),
        lignes(4, HYBRIDE, '1', 'avec'), lignes(5, BATTERIE, '1', 'avec')]
      ventesApi.getDevisById.mockResolvedValue(devis)
      ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
      ventesApi.apercuConception.mockImplementation((corps) => {
        const nb = corps?.imposes?.nb_panneaux
        if (!nb) return Promise.resolve(reponse({ sans: chiffree(8, 5814), avec: chiffree(8, 7935) }))
        return nb === 5 ? avec() : Promise.resolve(reponse({ sans: chiffree(8, 5538) }))
      })
      const { container } = renderEdition()
      await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '800' } }) })
      const carte = () => container.querySelector('#gen-sec-simulation')
      return {
        carte, simulation: () => carte().textContent.replace(/\s/g, ''),
        economie: (opt) => carte().querySelector(`[data-figure="economie_annuelle"][data-figure-option="${opt}"]`)
          ?.getAttribute('data-figure-value')?.replace(/\D/g, '') ?? null,
        avec: () => carte().querySelector('[data-testid="apercu-avec-indisponible"]'),
        demandes: (nb) => ventesApi.apercuConception.mock.calls.filter(([c]) => c?.imposes?.nb_panneaux === nb).length,
      }
    }
    const delai = () => Object.assign(new Error('timeout of 60000ms exceeded'), { code: 'ECONNABORTED' })

    it('pendant l’attente : « sans batterie » chiffrée, l’autre colonne dit « calcul en cours… » ; délai dépassé : elle dit pourquoi, « Réessayer » ne redemande QUE l’option batterie', async () => {
      let couper = null
      let essais = 0
      const ecran = await ouvrir(() => {
        essais += 1
        if (essais > 1) return Promise.resolve(reponse({ avec: chiffree(5, 7736) }))
        return new Promise((_, rejeter) => { couper = () => rejeter(delai()) })
      })
      await waitFor(() => expect(ecran.economie('sans')).toBe('5538'), { timeout: 5000 })
      expect(ecran.avec()).toHaveTextContent(/Option avec batterie : calcul en cours…/)
      expect(ecran.economie('avec')).toBeNull() // jamais l'économie de « sans » sous l'étiquette « avec »
      expect(ecran.simulation()).not.toContain('7935')
      await act(async () => { couper() })
      await waitFor(() => expect(ecran.avec()).toHaveTextContent(
        /Option avec batterie pas disponible pour l’instant : le serveur met plus de temps que prévu à répondre\./), { timeout: 5000 })
      // La colonne reçue reste : ni page vide, ni « Aperçu indisponible », ni bandeau « Pas à jour ».
      expect(ecran.economie('sans')).toBe('5538')
      expect(ecran.carte().querySelector('[data-testid="apercu-conception-attente"]')).toBeNull()
      expect(ecran.carte().querySelector('[data-testid="apercu-pas-a-jour"]')).toBeNull()
      expect(ecran.carte().querySelector('[data-testid="bandeau-modele-conception"]').textContent).not.toMatch(/calcul en cours/)
      expect(ecran.simulation()).toContain('Productionannuelle(sansbatterie)')
      const avant = { sans: ecran.demandes(8), avec: ecran.demandes(5) }
      await act(async () => { fireEvent.click(within(ecran.avec()).getByRole('button', { name: 'Réessayer', hidden: true })) })
      await waitFor(() => expect(ecran.economie('avec')).toBe('7736'), { timeout: 5000 })
      expect(ecran.economie('sans')).toBe('5538')
      expect(ecran.avec()).toBeNull()
      expect(ecran.demandes(5)).toBe(avant.avec + 1)
      expect(ecran.demandes(8)).toBe(avant.sans) // « sans », déjà reçue pour ces mêmes lignes, n'est pas recalculée
    }, 20000)

    it('à l’ouverture d’un devis, ses tailles (`offres-tailles`) sont demandées UNE fois, pas une avant le devis et une après', async () => {
      const devis = devisRouvert(RANGEE.lead)
      devis.data.updated_at = '2026-12-28T10:00:00Z'
      ventesApi.getDevisById.mockResolvedValue(devis)
      ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
      ventesApi.apercuConception.mockResolvedValue({ data: APERCU })
      const { container } = renderEdition()
      await waitFor(() => expect(container.querySelector('#gen-num')?.value).toBe(devis.data.reference), { timeout: 5000 })
      await waitFor(() => expect(ventesApi.getOffresTaillesDevis).toHaveBeenCalled(), { timeout: 5000 })
      await act(async () => { await new Promise((r) => { setTimeout(r, 200) }) })
      expect(ventesApi.getOffresTaillesDevis).toHaveBeenCalledTimes(1)
      expect(ventesApi.getOffresTaillesDevis).toHaveBeenCalledWith('336')
    }, 20000)

    it('502 sans phrase, ou refus chiffré du serveur (409) : la colonne reçue reste, la raison servie est dite', async () => {
      const ecran = await ouvrir(() => Promise.reject(Object.assign(new Error('Request failed'), { response: { status: 502, data: '' } })))
      await waitFor(() => expect(ecran.avec()).toHaveTextContent(/Option avec batterie pas disponible pour l’instant\./), { timeout: 5000 })
      expect(ecran.economie('sans')).toBe('5538')
      expect(ecran.economie('avec')).toBeNull()
      expect(within(ecran.avec()).getByRole('button', { name: 'Réessayer', hidden: true })).toBeInTheDocument()
      cleanup()
      const motif = 'La simulation de la pose est en cours : réessayez dans une minute.'
      const second = await ouvrir(() => Promise.reject(Object.assign(new Error('Request failed'),
        { response: { status: 409, data: { detail: motif } } })))
      await waitFor(() => expect(second.avec()).toHaveTextContent(
        `Option avec batterie pas disponible pour l’instant : ${motif.charAt(0).toLowerCase()}${motif.slice(1)}`), { timeout: 5000 })
      expect(second.economie('sans')).toBe('5538')
    }, 20000)
  })

  it('paybacks du tableau et de la falaise : étiquetés « du moteur », au dixième', async () => {
    const ligne = { panneaux: 8, kwc: 4.4, onduleur: 'Onduleur hybride', ratio_onduleur_kwc: 1.1,
      regle_80_pct_respectee: true, taux_autoconso_sans: 0.5, couverture_sans: 0.4, economie_sans_mad: 5000,
      economie_avec_mad: 8614, batterie_disponible: true, payback_sans_annees: 6.89, payback_avec_annees: 8.72,
      taille_du_devis: ['avec'] }
    const motif = '4.6 kWh refusé : capacité utile 4.60 kWh au-dessus du plafond de remplissage 0.00 kWh '
      + '(le surplus quotidien du mois 2, le plus faible de l\'année).'
    const petite = { ...ligne, panneaux: 4, kwc: 2.2, batterie_disponible: false, taille_du_devis: undefined,
      stockage_refuse: { motif_refus: motif, capacite_kwh: 4.6, remplissage: { pire_mois: { mois: 2, ratio: 0 } } } }
    const brute = 'meilleur payback (6.9 ans, 2 tailles à égalité à moins de 0.25 an près) — critère « meilleur_payback »'
    const dimensionnement = { tableau: [petite, ligne], critere: 'meilleur_payback', motivation: brute,
      recommandation: { panneaux: 8, kwc: 4.4, payback_sans_annees: 6.89, couverture_sans: 0.43 },
      falaise: { cible_kwh_mois: 300 }, meilleure_falaise: { panneaux: 8, kwc: 4.4, batterie_kwh: 4.6,
        payback_annees: 7.66 } }
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: { ...APERCU_SUR_LES_LIGNES,
      blocs: { ...APERCU.blocs, dimensionnement } } })
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(container.querySelector('[data-testid="etude-horaire-dimensionnement"]'))
      .not.toBeNull(), { timeout: 5000 })
    const tableau = container.querySelector('[data-testid="etude-horaire-dimensionnement"]').textContent
    expect(tableau).toContain('Payback sans (prix du moteur)')
    expect(tableau).toContain('6,9 ans')
    expect(tableau).not.toContain('6.89')
    // T4-X4-018 — la ligne à la taille de l'option que le devis vend est marquée.
    expect(container.querySelector('[data-testid="etude-horaire-taille-devis"]').textContent)
      .toContain('taille de ce devis (avec batterie)')
    expect(container.querySelector('[data-testid="etude-horaire-meilleure-falaise"]').textContent)
      .toContain('payback 7,7 ans (batterie et prix du moteur)')
    expect(figure(container, 'payback_ans')).toBe('4,2 ans')  // la carte : ce devis
    // Revue de l'écran (25/11) — la cellule « Éco. avec » : UNE phrase en mots simples ;
    // la phrase technique à la demande (infobulle), jamais dans la cellule.
    const raison = container.querySelector('[data-testid="etude-horaire-raison-batterie"]')
    expect(raison.textContent).toBe('Pas de batterie à cette taille : en février, le surplus solaire d’une '
      + 'journée ne remplirait la batterie de 4,6 kWh qu’à 0 %.')
    expect(raison.getAttribute('title')).toBe(motif)
    // La ligne sous le tableau : nombres français, critère en mots, aucune clé technique.
    const motivation = container.querySelector('[data-testid="etude-horaire-motivation"]')
    expect(motivation.textContent).toContain('critère : le retour sur investissement le plus court')
    expect(motivation.textContent).not.toMatch(/meilleur_payback|\d\.\d/)
    expect(motivation.getAttribute('title')).toBe(brute)
    // Les badges : chacun sur sa ligne sous le chiffre kWc, texte entier.
    const badges = [...container.querySelectorAll('[data-testid="etude-horaire-badges"] > span')]
      .map((b) => b.textContent.trim())
    expect(badges).toEqual(['★ Recommandé (sans)', 'taille de ce devis (avec batterie)'])
  }, 20000)

  // Rejeu 25 — brouillon resynchronisé sur la pose (calepinage à jour) : rouvert, l'aperçu NOMME le calepinage du devis
  // (le moteur lit la pose simulée, le chiffre de la fiche du lead et de la page du client) ; une ligne modifiée : plus
  // de pose, et la carte le dit « Estimation ».
  it('rejeu 25 — rouvert sur la pose : l’aperçu nomme le calepinage ; une ligne modifiée : « Estimation », sans la pose', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.calepinage = { id: 51, reference: 'CAL-2612-0051', a_jour: true }
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU_SUR_LES_LIGNES })
    const { container } = renderEdition()
    const bandeau = () => container.querySelector('[data-testid="bandeau-modele-conception"]')?.textContent ?? ''
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.at(-1)?.[0]?.calepinage).toBe(51), { timeout: 5000 })
    await waitFor(() => expect(bandeau()).toContain('chiffres de la pose simulée du calepinage'), { timeout: 5000 })
    await act(() => new Promise((r) => { setTimeout(r, FENETRE_REFERENCE_MS + 100) }))  // les relectures du chargement passées
    await act(async () => { fireEvent.change(container.querySelector('td[data-label="Qté"] input'), { target: { value: '7' } }) })
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.at(-1)?.[0]?.calepinage ?? null).toBeNull(), { timeout: 5000 })
    await waitFor(() => expect(bandeau()).toContain('Estimation'), { timeout: 5000 })
    expect(bandeau()).not.toContain('chiffres de la pose simulée du calepinage')
  }, 20000)

  // MAJEUR1 — le verdict SERVI par le moteur est AFFICHÉ par l'écran de devis (la phrase de la fiche du lead) : devis
  // neuf ouvert depuis un lead, sans calepinage nommé par l'écran ; le bandeau dit la pose tant que le serveur la lit.
  const REFUS_BATTERIE = { option: 'sans', avec: { livrable: false, stockage_refuse: null, verdicts_bloquants_avec: [
    { regle: 'stockage_non_rempli', detail: 'batterie chargée qu’à 28,6 % un jour moyen', conforme: false }] } }
  const PHRASE_NON_LIVRABLE = 'Option batterie non livrable pour cette taille : '
  const verdictAffiche = (container) => container
    .querySelector('[data-testid="etude-horaire-batterie-invendable"]')?.textContent ?? ''
  const uneOption = (opt, extra) => ({ ...APERCU, option_retenue: opt, valeurs: { [opt]: APERCU.valeurs.sans }, ...extra })

  it('MAJEUR1 — devis neuf depuis un lead : le verdict servi est affiché, le bandeau suit la pose lue', async () => {
    const lead = { id: RANGEE.lead, nom: 'Test', type_installation: 'residentiel', facture_hiver: '1500',
      ete_differente: false, ville: 'Casablanca', raccordement: 'monophase', batterie_souhaitee: 'oui' }
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    let surPose = true
    ventesApi.apercuConception.mockImplementation(() => Promise.resolve({ data: { ...APERCU, option_retenue: 'avec',
      valeurs: { sans: APERCU.valeurs.sans, avec: APERCU.valeurs.sans }, livrabilite: REFUS_BATTERIE, sur_la_pose: surPose } }))
    const { container } = renderGeneratorPage(DevisGenerator, { crmApi, stockApi, leads: [lead],
      produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], route: `/ventes/devis/nouveau?lead=${RANGEE.lead}` })
    const bandeau = () => container.querySelector('[data-testid="bandeau-modele-conception"]')?.textContent ?? ''
    await waitFor(() => expect(bandeau()).toContain('pose simulée du calepinage de ce lead'), { timeout: 8000 })
    expect(ventesApi.apercuConception.mock.calls.every(([c]) => c.lead === RANGEE.lead && c.calepinage === null)).toBe(true)
    await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 5000 })
    surPose = false  // le vendeur change son matériel : le serveur ne lit plus la pose
    const lignePanneau = [...container.querySelectorAll('tr')].find((tr) => tr.querySelector('td[data-label="Qté"] input')
      && [...tr.querySelectorAll('input')].some((i) => /panneau/i.test(i.value)))
    await act(async () => { fireEvent.change(lignePanneau.querySelector('td[data-label="Qté"] input'), { target: { value: '7' } }) })
    await waitFor(() => expect(bandeau()).toContain('chiffres calculés sur les valeurs de l’écran'), { timeout: 5000 })
    expect(bandeau()).not.toContain('pose simulée')
  }, 20000)

  // L93F-20 — le devis né du calepinage ne range aucune facture : celle de la fiche du lead a servi au calcul.
  it('L93F-20 — devis rouvert, facture sur la fiche du lead : le graphique, jamais « renseignez la facture »', async () => {
    const lead = { id: RANGEE.lead, nom: 'Test', type_installation: 'residentiel', facture_hiver: '800',
      ete_differente: false, ville: 'Casablanca', raccordement: 'monophase', batterie_souhaitee: 'non' }
    const cas = async (lu, reponse) => {
      crmApi.getLead.mockResolvedValue({ data: lu })
      ventesApi.apercuConception.mockResolvedValue({ data: reponse })
      ventesApi.getConceptionLead.mockResolvedValue({ data: { ...RANGEE, ...reponse } })
      const { container, unmount } = renderGeneratorPage(DevisGenerator, { crmApi, stockApi, leads: [lu],
        produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], route: '/ventes/devis/nouveau?edit=336' })
      await waitFor(() => expect(container.querySelector('.gen-chart-title')).toBeTruthy(), { timeout: 8000 })
      const lus = ['chart-no-bills', 'chart-indisponible'].filter((id) => container.querySelector(`[data-testid="${id}"]`))
      unmount()
      return lus
    }
    expect(await cas(lead, APERCU)).toEqual([])
    expect(await cas(lead, { ...APERCU, blocs: {} })).toEqual(['chart-indisponible'])
    expect(await cas({ ...lead, facture_hiver: null }, { ...APERCU, blocs: {} })).toEqual(['chart-no-bills'])
  }, 30000)

  // ACAL1216 — lead à la seule taille souhaitée (kWc) : le serveur sert production et économies `null`.
  it.each([
    ['sans facture', { taille_souhaitee_kwc: '5' }, 'à chiffrer : renseignez la facture hiver / été du lead', null],
    ['sans facture ni taille, 0 servi', {}, 'à chiffrer : renseignez la facture hiver / été du lead', 0],
    ['avec facture', { facture_hiver: '1500' }, 'non chiffré par le moteur pour cet aperçu', null],
  ])('ACAL1216 — production et économies non servies, %s : le motif, jamais « 0 »', async (_cas, champs, motif, servi) => {
    const lead = { id: RANGEE.lead, nom: 'Test', type_installation: 'residentiel', ete_differente: false,
      ville: 'Casablanca', raccordement: 'monophase', batterie_souhaitee: 'oui', ...champs }
    const vide = { ...APERCU.valeurs.sans,
      ...Object.fromEntries(['production_annuelle', 'production_mensuelle', 'economies_annuelles', 'payback']
        .map((cle) => [cle, { ...APERCU.valeurs.sans[cle], valeur: cle === 'payback' ? null : servi }])) }
    const nonChiffre = { ...APERCU, valeurs: { sans: vide, avec: vide }, blocs: {} }
    ventesApi.getConceptionLead.mockResolvedValue({ data: { ...RANGEE, ...nonChiffre } })
    ventesApi.apercuConception.mockResolvedValue({ data: nonChiffre })
    const { container } = renderGeneratorPage(DevisGenerator, { crmApi, stockApi, leads: [lead],
      produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], route: `/ventes/devis/nouveau?lead=${RANGEE.lead}` })
    const cartes = (nom) => [...container.querySelectorAll('.gen-metric')]
      .filter((c) => c.querySelector('.gen-metric-label').textContent.startsWith(nom))
    await waitFor(() => expect(cartes('Production annuelle')).toHaveLength(1), { timeout: 8000 })
    await waitFor(() => {
      const lues = [...cartes('Production annuelle'), ...cartes('Économies')]
      expect(lues.length).toBeGreaterThan(1)
      for (const carte of lues) {
        expect(carte.querySelector('[data-testid="gen-metric-motif"]')?.textContent).toBe(motif)
        expect(carte.querySelector('.gen-metric-value')).toBeNull()
      }
    }, { timeout: 5000 })
    expect(figure(container, 'production_annuelle_kwh')).toBeNull()
    expect(figure(container, 'economie_annuelle')).toBeNull()
    // Lot 90 (B10) — sans facture, la carte ROI dit le même manque (jamais « N/A »), et le motif mène au champ de la fiche.
    if (champs.facture_hiver) return
    for (const carte of [...cartes('Production annuelle'), ...cartes('Économies'), ...cartes('ROI')]) {
      expect(carte.textContent).toContain(motif)
      expect(carte.querySelector('a')).toHaveAttribute('href', `/crm/leads/${RANGEE.lead}?champ=facture_hiver`)
    }
    expect(cartes('ROI').length).toBeGreaterThan(0)
  }, 20000)

  it('MAJEUR1d — « Les deux », conseil automatique : jamais la batterie non livrable ; livrable, elle reste conseillée', async () => {
    const lead = { id: RANGEE.lead, nom: 'Test', type_installation: 'residentiel', facture_hiver: '1500',
      ete_differente: false, ville: 'Casablanca', raccordement: 'monophase' }
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    const badge = (c) => [c.querySelector('[data-testid="gen-rail-total"]'), c.querySelector('[data-testid="gen-rail-total-avec"]'),
      c.querySelector('[data-testid="gen-rail-total-sans"]')].map(Boolean)
    for (const [livrable, attendu] of [[true, [true, false, true]], [false, [true, true, false]]]) {
      ventesApi.apercuConception.mockImplementation(() => Promise.resolve({ data: { ...APERCU, option_retenue: 'avec',
        valeurs: { sans: APERCU.valeurs.sans, avec: APERCU.valeurs.sans },
        livrabilite: livrable ? { option: 'avec', avec: { livrable: true, verdicts_bloquants_avec: [], stockage_refuse: null } } : REFUS_BATTERIE } }))
      const { container, unmount } = renderGeneratorPage(DevisGenerator, { crmApi, stockApi, leads: [lead],
        produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], route: `/ventes/devis/nouveau?lead=${RANGEE.lead}` })
      await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 8000 })
      if (!livrable) await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 8000 })
      await waitFor(() => expect(badge(container)).toEqual(attendu), { timeout: 5000 })
      unmount()
    }
  }, 30000)

  // MAJEUR1e / MAJEUR1f — un devis « Les deux » à deux options rouvert, et ce que l'écran enregistre.
  const LIVRABLE = { option: 'avec', avec: { livrable: true, verdicts_bloquants_avec: [], stockage_refuse: null } }
  const badge = (c) => ['gen-rail-total', 'gen-rail-total-avec', 'gen-rail-total-sans']
    .map((id) => Boolean(c.querySelector(`[data-testid="${id}"]`)))
  const CONSEIL_AVEC = [true, false, true]
  const CONSEIL_SANS = [true, true, false]
  const deuxOptions = (etude, extra) => {
    const devis = devisRouvert(RANGEE.lead)
    const [panneau, onduleur] = devis.data.lignes
    const avec = (id, produit, prix) => ({ ...ligneProduit({ id, produit, quantite: '1', prix_unitaire: prix,
      taux_tva: '20.00', ordre: id - 1 }), variante: 'avec' })
    Object.assign(devis.data, { etude_params: { scenario: 'Les deux', ...etude }, ...extra,
      lignes: [{ ...panneau, quantite: '8' }, { ...onduleur, variante: 'sans' },
        avec(4, HYBRIDE, '14000.00'), avec(5, BATTERIE, '16000.00')] })
    return devis
  }
  const servir = (livrabilite) => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: { ...APERCU, option_retenue: 'avec',
      valeurs: { sans: APERCU.valeurs.sans, avec: APERCU.valeurs.sans }, livrabilite } })
  }
  const LEAD_NEUF = { id: RANGEE.lead, nom: 'Test', type_installation: 'residentiel', facture_hiver: '1500',
    ete_differente: false, ville: 'Casablanca', raccordement: 'monophase' }
  const renderNeuf = () => renderGeneratorPage(DevisGenerator, { crmApi, stockApi, leads: [LEAD_NEUF],
    produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], route: `/ventes/devis/nouveau?lead=${RANGEE.lead}` })
  const composer = async (container) => {
    ventesApi.composerDevis = vi.fn(() => Promise.resolve({ data: exempleContrat('ventes', 'devis_composition', 'exemple') }))
    ventesApi.createDevisAtomic.mockResolvedValue({ data: { id: 900, reference: 'DEV-202609-0900', statut: 'brouillon' } })
    const nombre = [...container.querySelectorAll('label')].find((l) => /Nombre de panneaux/.test(l.textContent))
    await act(async () => { fireEvent.change(document.getElementById(nombre.htmlFor), { target: { value: '8' } }) })
    await waitFor(async () => {
      await act(async () => { fireEvent.click(container.querySelector('[data-testid="btn-auto-remplir"]')) })
      expect(ventesApi.composerDevis).toHaveBeenCalled()
    }, { timeout: 5000 })
  }
  const choisir = async (container, valeur) => {
    const menu = [...container.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'Auto')
      && [...x.options].some((o) => o.value === 'Aucune recommandation'))
    await act(async () => { fireEvent.change(menu, { target: { value: valeur } }) })
  }
  // Les options recommandées parties avec les lignes (ou la création), puis par `etude-params` ; `absente` = clé omise.
  const enregistrer = async (container, ecriture) => {
    for (const nom of ['replaceLignesDevis', 'createDevisAtomic', 'patchEtudeParams']) ventesApi[nom].mockClear()
    const bouton = [...container.querySelectorAll('button')]
      .find((b) => /enregistrer|cr[ée]er le devis/i.test(b.textContent) && !/ordre/.test(b.textContent) && !b.disabled)
    await act(async () => { fireEvent.click(bouton) })
    await waitFor(() => expect(ventesApi[ecriture]).toHaveBeenCalled(), { timeout: 5000 })
    await waitFor(() => expect(ventesApi.patchEtudeParams).toHaveBeenCalled(), { timeout: 5000 })
    const lue = (etude) => ('recommended_option' in etude ? etude.recommended_option : 'absente')
    return [lue(ecriture === 'createDevisAtomic' ? ventesApi[ecriture].mock.calls[0][0].etude_params
      : ventesApi[ecriture].mock.calls[0][2].etude_params), lue(ventesApi.patchEtudeParams.mock.calls[0][1])]
  }

  it('MAJEUR1e — un brouillon enregistré sans choix n’envoie jamais le conseil affiché ; un choix explicite part tel quel', async () => {
    const cas = [
      [{}, null, LIVRABLE, CONSEIL_AVEC, null],
      [{}, null, REFUS_BATTERIE, CONSEIL_SANS, null],
      // rangée par le serveur (marqueur) : le menu reste sur « Auto »
      [{ recommended_option: 'Sans batterie', recommended_option_auto: true }, null, REFUS_BATTERIE, CONSEIL_SANS, null],
      [{ recommended_option: 'Sans batterie', recommended_option_auto: true }, null, LIVRABLE, CONSEIL_AVEC, null],
      // choix du vendeur, déjà rangé ou pris au menu
      [{ recommended_option: 'Avec batterie' }, null, REFUS_BATTERIE, CONSEIL_AVEC, 'Avec batterie'],
      [{}, 'Avec batterie', REFUS_BATTERIE, CONSEIL_AVEC, 'Avec batterie'],
      [{}, 'Sans batterie', LIVRABLE, CONSEIL_SANS, 'Sans batterie'],
      [{ recommended_option: 'Avec batterie' }, 'Auto', REFUS_BATTERIE, CONSEIL_SANS, null],
    ]
    for (const [etude, menu, verdict, affiche, envoye] of cas) {
      ventesApi.getDevisById.mockResolvedValue(deuxOptions(etude))
      servir(verdict)
      const { container, unmount } = renderEdition()
      await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled(), { timeout: 8000 })
      if (verdict === REFUS_BATTERIE) await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 8000 })
      if (menu) await choisir(container, menu)
      await waitFor(() => expect(badge(container), JSON.stringify([etude, menu])).toEqual(affiche), { timeout: 5000 })
      expect(await enregistrer(container, 'replaceLignesDevis'), JSON.stringify([etude, menu])).toEqual([envoye, envoye])
      unmount()
      ventesApi.apercuConception.mockClear()
    }
  }, 90000)

  it('MAJEUR1e — un devis neuf créé sans choix part sans recommandation ; avec un choix, il le porte', async () => {
    for (const [menu, envoye] of [[null, null], ['Avec batterie', 'Avec batterie']]) {
      servir(REFUS_BATTERIE)
      const { container, unmount } = renderNeuf()
      await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 8000 })
      await composer(container)
      if (menu) await choisir(container, menu)
      expect(await enregistrer(container, 'createDevisAtomic')).toEqual([envoye, envoye])
      unmount()
    }
  }, 40000)

  it('MAJEUR1e — un devis envoyé corrigé à l’écran ne perd ni ne change la recommandation qu’il porte', async () => {
    for (const [etude, envoye] of [[{}, 'absente'], [{ recommended_option: 'Avec batterie' }, 'Avec batterie'],
      [{ recommended_option: 'Sans batterie', recommended_option_auto: true }, 'absente']]) {
      ventesApi.getDevisById.mockResolvedValue(deuxOptions(etude, { statut: 'envoye' }))
      servir(REFUS_BATTERIE)
      const { container, unmount } = renderEdition()
      await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 8000 })
      expect(await enregistrer(container, 'replaceLignesDevis'), JSON.stringify(etude)).toEqual([envoye, envoye])
      unmount()
    }
  }, 40000)

  it('MAJEUR1f — le conseil automatique suit l’option SERVIE : batterie choisie dans la pose, gardée même non livrable', async () => {
    ventesApi.getDevisById.mockResolvedValue(deuxOptions({}))
    for (const [ecran, rendre] of [['édition', renderEdition], ['nouveau?lead=', renderNeuf]]) {
      // `null` : l'aperçu « avec » imposé seul, non livrable et que personne n'a choisi.
      for (const [option, conseil] of [['avec', CONSEIL_AVEC], ['sans', CONSEIL_SANS], [null, CONSEIL_SANS]]) {
        servir({ ...REFUS_BATTERIE, option })
        const { container, unmount } = rendre()
        await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 8000 })
        await waitFor(() => expect(badge(container), `${ecran} ${option}`).toEqual(conseil), { timeout: 5000 })
        unmount()
      }
    }
  }, 60000)

  it('MAJEUR1i — devis enregistré : le conseil est l’option de SON document ; retouché, celle de l’aperçu, jugé sur ce devis', async () => {
    for (const [document_, verdict, attendu, retouche] of [['Avec batterie', REFUS_BATTERIE, CONSEIL_AVEC, CONSEIL_SANS],
      ['Sans batterie', LIVRABLE, CONSEIL_SANS, CONSEIL_AVEC]]) {
      ventesApi.apercuConception.mockClear()
      ventesApi.getDevisById.mockResolvedValue(deuxOptions({}, { option_recommandee: document_ }))
      servir(verdict)
      const { container, unmount } = renderEdition()
      await waitFor(() => expect(ventesApi.apercuConception.mock.calls.some(([c]) => c.imposes?.nb_panneaux === 8)).toBe(true),
        { timeout: 8000 })
      expect(ventesApi.apercuConception.mock.calls.every(([c]) => c.devis === 336)).toBe(true)
      await waitFor(() => expect(badge(container), document_).toEqual(attendu), { timeout: 5000 })
      await waitFor(async () => {
        const quantite = container.querySelector('td[data-label="Qté"] input')
        await act(async () => { fireEvent.change(quantite, { target: { value: quantite.value === '7' ? '6' : '7' } }) })
        expect(badge(container), `${document_} retouché`).toEqual(retouche)
      }, { timeout: 8000, interval: 400 })
      unmount()
      window.localStorage.clear() // V-E-12 : sinon la quantité retouchée revient à l'ouverture suivante
    }
  }, 60000)

  it('MAJEUR1 — « Les deux » : l’écran affiche le verdict de l’aperçu « avec », jamais celui de l’aperçu « sans »', async () => {
    const devis = devisRouvert(RANGEE.lead)
    devis.data.etude_params = { scenario: 'Les deux' }
    const [panneau, onduleur] = devis.data.lignes
    devis.data.lignes = [{ ...panneau, quantite: '4', variante: 'sans' }, { ...panneau, id: 3, quantite: '8', variante: 'avec', ordre: 1 },
      { ...onduleur, variante: 'sans' },
      { ...ligneProduit({ id: 4, produit: HYBRIDE, quantite: '1', prix_unitaire: '14000.00', taux_tva: '20.00', ordre: 3 }), variante: 'avec' },
      { ...ligneProduit({ id: 5, produit: BATTERIE, quantite: '1', prix_unitaire: '16000.00', taux_tva: '20.00', ordre: 4 }), variante: 'avec' }]
    ventesApi.getDevisById.mockResolvedValue(devis)
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({ data: corps?.imposes?.batterie_produit_id
      ? uneOption('avec', { livrabilite: REFUS_BATTERIE })
      : uneOption('sans', { livrabilite: { option: 'avec', avec: { livrable: true, verdicts_bloquants_avec: [], stockage_refuse: null } } }) }))
    const { container } = renderEdition()
    await waitFor(() => expect(verdictAffiche(container)).toContain(PHRASE_NON_LIVRABLE), { timeout: 10000 })
  }, 20000)

  // E7d (revue lot 4, M2) — un aperçu en ÉCHEC après une saisie est DIT : la phrase du
  // serveur (400 nommant un champ) ou « Aperçu indisponible — Réessayer » (5xx, réseau) ;
  // les cartes ne retombent JAMAIS sur la version rangée comme si elle était à jour.
  it('aperçu en échec : la phrase du serveur, jamais les chiffres rangés ; Réessayer relance', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisAuCompteRange())
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    const detail = '« facture_hiver » : valeur illisible.'
    ventesApi.apercuConception.mockRejectedValue({ response: { status: 400, data: { detail, champ: 'facture_hiver' } } })
    const { container } = renderEdition()
    await waitFor(() => expect(container.querySelector('[data-testid="bandeau-modele-conception"]')).not.toBeNull(),
      { timeout: 5000 })
    expect(container.textContent).not.toContain('ceux de la fiche du lead et du document')
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(container.querySelector('[data-testid="apercu-conception-attente"]')?.textContent)
      .toContain(detail), { timeout: 5000 })
    expect(figure(container, 'production_annuelle_kwh')).toBeNull()  // jamais la version rangée
    ventesApi.apercuConception.mockRejectedValue(new Error('Network Error'))
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1500' } }) })
    await waitFor(() => expect(container.querySelector('[data-testid="apercu-conception-attente"]')?.textContent)
      .toContain('Aperçu indisponible — Réessayer'), { timeout: 5000 })
    const appels = ventesApi.apercuConception.mock.calls.length
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU })
    const bouton = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Réessayer')
    await act(async () => { fireEvent.click(bouton) })
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.length).toBeGreaterThan(appels), { timeout: 5000 })
    await waitFor(() => expect((figure(container, 'production_annuelle_kwh') || '').replace(/\D/g, ''))
      .toBe(String(APERCU.valeurs.sans.production_annuelle.valeur)), { timeout: 5000 })
  }, 30000)

  it('aperçu hors délai : les derniers chiffres restent, « pas à jour » avec l’heure et « Réessayer » ; réussite : mention retirée', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisAuCompteRange(APERCU.valeurs.sans.nb_panneaux.valeur))
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU })
    const { container } = renderEdition()
    const lire = () => (figure(container, 'production_annuelle_kwh') || '').replace(/\D/g, '')
    const attendu = String(APERCU.valeurs.sans.production_annuelle.valeur)
    const mention = () => container.querySelector('[data-testid="apercu-pas-a-jour"]')
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(lire()).toBe(attendu), { timeout: 5000 })
    ventesApi.apercuConception.mockRejectedValue({ code: 'ECONNABORTED' })
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1500' } }) })
    await waitFor(() => expect(mention()?.textContent).toContain('plus de temps que prévu'), { timeout: 5000 })
    expect(mention().textContent).toMatch(/dernier calcul réussi à \d{2}:\d{2}/)
    expect(lire()).toBe(attendu)
    ventesApi.apercuConception.mockResolvedValue({ data: APERCU })
    await act(async () => { fireEvent.click([...mention().querySelectorAll('button')].find((b) => b.textContent === 'Réessayer')) })
    await waitFor(() => expect(mention()).toBeNull(), { timeout: 5000 })
    expect(lire()).toBe(attendu)
  }, 30000)

  it('aperçu hors délai : « Recalculer » ne compose rien avec l’ancienne taille ; réponse fraîche : la nouvelle', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisAuCompteRange(APERCU.valeurs.sans.nb_panneaux.valeur))
    const avecTaille = (panneaux, kwc) => ({ ...APERCU, blocs: { ...APERCU.blocs,
      dimensionnement: { ...APERCU.blocs.dimensionnement, recommandation: { panneaux, kwc } } } })
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: avecTaille(5, 3.55) })
    ventesApi.composerDevis.mockClear()
    ventesApi.composerDevis.mockResolvedValue({ data: { lignes: [], panel_watt: 710 } })
    const { container } = renderEdition()
    const hiver = () => container.querySelector('#gen-hiver')
    const par = (id) => container.querySelector(`[data-testid="${id}"]`)
    const recalculer = () => act(async () => { fireEvent.click(par('btn-recalculer-dimensionnement')) })
    await act(async () => { fireEvent.change(hiver(), { target: { value: '1400' } }) })
    await waitFor(() => expect(par('dimensionnement-deux-valeurs')?.textContent).toContain('5 panneaux'), { timeout: 5000 })
    ventesApi.apercuConception.mockRejectedValue({ code: 'ECONNABORTED' })
    await act(async () => { fireEvent.change(hiver(), { target: { value: '3000' } }) })
    await waitFor(() => expect(par('apercu-pas-a-jour')).not.toBeNull(), { timeout: 5000 })
    expect(par('dimensionnement-deux-valeurs').textContent).toContain('Pas à jour')

    // Nouvel essai encore hors délai : lecture relancée, aucune ligne composée, et c'est dit.
    const appels = ventesApi.apercuConception.mock.calls.length
    await recalculer()
    expect(ventesApi.composerDevis).not.toHaveBeenCalled()
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.length).toBeGreaterThan(appels), { timeout: 5000 })
    await waitFor(() => expect(par('btn-recalculer-dimensionnement').parentElement.textContent)
      .toContain('plus de temps que prévu'), { timeout: 5000 })
    expect(ventesApi.composerDevis).not.toHaveBeenCalled()

    // Réponse fraîche : la composition part, avec la NOUVELLE taille seulement.
    ventesApi.apercuConception.mockResolvedValue({ data: avecTaille(12, 8.58) })
    await recalculer()
    await waitFor(() => expect(ventesApi.composerDevis).toHaveBeenCalled(), { timeout: 5000 })
    expect(ventesApi.composerDevis.mock.calls.map(([c]) => c.kwc)).toEqual([8.58])
    expect(par('dimensionnement-deux-valeurs').textContent).not.toContain('Pas à jour')
  }, 30000)

  // E7d (revue lot 4, M3) — un refus du moteur est TOUJOURS dit (sa phrase, son
  // champ) : jamais remplacé par les chiffres d'un autre calcul ; aucun appel à
  // l'aperçu horaire.
  it('conception refusée : la phrase et le champ du refus, aucun chiffre', async () => {
    const refus = exempleContrat('ventes', 'conception_lead', 'exemple_refus')
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: refus })
    const { container } = renderEdition()
    await act(async () => { fireEvent.change(container.querySelector('#gen-hiver'), { target: { value: '1400' } }) })
    await waitFor(() => expect(container.querySelector('[data-testid="apercu-conception-attente"]')?.textContent)
      .toContain(refus.refus.message), { timeout: 5000 })
    expect(container.querySelector('[data-testid="apercu-conception-attente"]').getAttribute('data-champ'))
      .toBe(refus.refus.champ)
    expect(figure(container, 'production_annuelle_kwh')).toBeNull()
    expect(ventesApi.postEtudeHorairePreview).not.toHaveBeenCalled()
    // Revue de l'écran (25/11) — le refus est dit UNE fois dans le bloc, et les cartes
    // disent ce qui manque au lieu de disparaître en silence.
    const bloc = container.querySelector('#gen-sec-simulation-contenu').textContent
    expect(bloc.split(refus.refus.message).length - 1).toBe(1)
    expect(container.querySelector('[data-testid="apercu-conception-attente"]').textContent)
      .toContain('Production, économies et retour sur investissement ne sont pas calculés')
  }, 20000)
})

// Revue finale du lot (résidentiel « Les deux ») — deux aperçus imposés, UN tableau
// des tailles : les lignes des DEUX aperçus, une taille présente dans les deux
// marquée pour les deux options, triées par taille (`reunirOptions`).
describe('reunirOptions — le tableau des tailles réunit les deux aperçus imposés', () => {
  const apercu = (option, tableau) => ({ ...APERCU, option_retenue: option,
    valeurs: { [option]: APERCU.valeurs.sans },
    blocs: { ...APERCU.blocs, dimensionnement: { ...APERCU.blocs?.dimensionnement, tableau } } })
  it('la ligne de la taille « avec » n’est jamais perdue ; une taille commune porte les deux options', () => {
    const sans = apercu('sans', [{ panneaux: 4, kwc: 2.2, taille_du_devis: ['sans'] }, { panneaux: 6, kwc: 3.3 }])
    const avec = apercu('avec', [{ panneaux: 6, kwc: 3.3 }, { panneaux: 8, kwc: 4.4, taille_du_devis: ['avec'] },
      { panneaux: 4, kwc: 2.2 }])
    const tableau = reunirOptions(sans, avec).blocs.dimensionnement.tableau
    expect(tableau.map((l) => l.panneaux)).toEqual([4, 6, 8])
    expect(tableau.map((l) => l.taille_du_devis)).toEqual([['sans'], undefined, ['avec']])
    const commun = reunirOptions(apercu('sans', [{ panneaux: 6, kwc: 3.3, taille_du_devis: ['sans'] }]),
      apercu('avec', [{ panneaux: 6, kwc: 3.3, taille_du_devis: ['avec'] }])).blocs.dimensionnement.tableau
    expect(commun).toEqual([{ panneaux: 6, kwc: 3.3, taille_du_devis: ['sans', 'avec'] }])
  })
  it('MAJEUR1c — à une taille commune, les économies avec batterie sont celles de l’aperçu « avec »', () => {
    const sans = apercu('sans', [{ panneaux: 8, kwc: 5.72, taille_du_devis: ['sans'], economie_sans_mad: 9000,
      batterie_disponible: true, economie_avec_mad: 12275, batterie_kwh: 5 }])
    const avec = apercu('avec', [{ panneaux: 8, kwc: 5.72, taille_du_devis: ['avec'], economie_sans_mad: 8000,
      batterie_disponible: true, economie_avec_mad: 12599, batterie_kwh: 10 }])
    expect(reunirOptions(sans, avec).blocs.dimensionnement.tableau).toEqual([{ panneaux: 8, kwc: 5.72,
      taille_du_devis: ['sans', 'avec'], economie_sans_mad: 9000,
      batterie_disponible: true, economie_avec_mad: 12599, batterie_kwh: 10 }])
  })
})

// Revue d'écran de l'éditeur (02/01/2027) — « Auto-remplir » sur un devis neuf né d'un lead à factures.
describe('Auto-remplir depuis un lead : panne du moteur, second clic, première frappe', () => {
  const LEAD = { id: RANGEE.lead, nom: 'Revue', prenom: 'Lead', ville: 'Casablanca', type_installation: 'residentiel', facture_hiver: '1200.00' }
  const taille = (panneaux, panel_watt = 710) => ({ panneaux, panel_watt, kwc: panneaux * panel_watt / 1000 })
  const conseil = (sans, avec) => ({ ...APERCU, blocs: { ...APERCU.blocs, dimensionnement: {
    ...APERCU.blocs.dimensionnement, recommandation: taille(sans), recommandation_avec: taille(avec) } } })
  const ligne = (produit, quantite, variante) => ({ produit: produit.id, designation: produit.nom, quantite,
    prix_unitaire: produit.prix_vente, taux_tva: produit.tva, variante })
  const composer = ({ dimensionnement_avec: avec }) => Promise.resolve({ data: { panel_watt: 710, avertissements: [], lignes: [
    ligne(PANNEAU, 6, 'sans'), ligne(ONDULEUR, 1, 'sans'),
    ligne(PANNEAU, avec?.nb_panneaux ?? 6, 'avec'), ligne(HYBRIDE, 1, 'avec'), ligne(BATTERIE, 1, 'avec')] } })
  const ouvrir = () => {
    ventesApi.composerDevis.mockReset()
    ventesApi.composerDevis.mockImplementation(composer)
    return renderGeneratorPage(DevisGenerator, { crmApi, stockApi, leads: [LEAD], store: makeDevisStore('normal', 'Commercial'),
      produits: [PANNEAU, ONDULEUR, HYBRIDE, BATTERIE], route: `/ventes/devis/nouveau?lead=${LEAD.id}` })
  }
  const par = (container, id) => container.querySelector(`[data-testid="${id}"]`)
  const pret = (container) => waitFor(() => expect(container.querySelector('#gen-hiver')?.value).toBe('1200.00'), { timeout: 5000 })
  const cliquer = (container) => act(async () => { fireEvent.click(par(container, 'btn-auto-remplir')) })
  const pause = (ms) => act(async () => { await new Promise((r) => { setTimeout(r, ms) }) })

  it('D2 — l’aperçu des lignes conseille un panneau de moins : le second clic compose la MÊME taille, même total', async () => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => Promise.resolve({ data: corps?.imposes?.nb_panneaux ? conseil(6, 7) : conseil(6, 8) }))
    const { container } = ouvrir()
    await pret(container)
    await waitFor(() => expect(par(container, 'dimensionnement-deux-valeurs')?.textContent).toContain('8 panneaux'), { timeout: 5000 })
    await cliquer(container)
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.some(([c]) => c?.imposes?.nb_panneaux)).toBe(true), { timeout: 5000 })
    await pause(900)
    const total = par(container, 'gen-barre-total').textContent
    expect(par(container, 'dimensionnement-deux-valeurs').textContent).toContain('8 panneaux')
    await cliquer(container)
    await pause(900)
    expect(ventesApi.composerDevis.mock.calls.map(([c]) => c.dimensionnement_avec?.nb_panneaux)).toEqual([8, 8])
    expect(par(container, 'gen-barre-total').textContent).toBe(total)
  }, 30000)

  it('D2 et L93K-1 — « sans batterie » reçue seule pendant que l’autre option se calcule : le conseil servi reste celui de l’aperçu libre', async () => {
    const { useConceptionEcran } = await import('./generator/hooks/useConceptionEcran')
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation((corps) => (corps?.imposes?.nb_panneaux === 8 ? new Promise(() => {})
      : Promise.resolve({ data: corps?.imposes?.nb_panneaux ? conseil(5, 7) : conseil(6, 8) })))
    const entree = { leadId: RANGEE.lead, corps: { lead: RANGEE.lead, entrees: {}, imposes: {} },
      composition: { deux: true, sans: { nb_panneaux: 60 }, avec: { nb_panneaux: 8 } } }
    const { result } = renderHook(() => useConceptionEcran(entree))
    await waitFor(() => expect(result.current.avecAbsente?.enCours).toBe(true), { timeout: 5000 })
    const { recommandation, recommandation_avec: avec } = result.current.conception.blocs.dimensionnement
    expect([recommandation.panneaux, avec.panneaux]).toEqual([6, 8])
  }, 30000)

  it('D1 — appel abandonné (délai) alors qu’une version rangée existe : l’échec est dit, le clic suivant relance, la réponse compose', async () => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockImplementation(() => new Promise((_, non) => { setTimeout(() => non({ code: 'ECONNABORTED' }), 300) }))
    const { container } = ouvrir()
    await pret(container)
    await cliquer(container)
    await waitFor(() => expect(par(container, 'autofill-erreur')?.textContent).toMatch(/rien n’a été rempli.*Réessayer/), { timeout: 5000 })
    expect(ventesApi.composerDevis).not.toHaveBeenCalled()
    const appels = ventesApi.apercuConception.mock.calls.length
    ventesApi.apercuConception.mockResolvedValue({ data: conseil(6, 8) })
    await cliquer(container)
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.length).toBeGreaterThan(appels), { timeout: 5000 })
    await waitFor(() => expect(ventesApi.composerDevis).toHaveBeenCalledTimes(1), { timeout: 5000 })
    expect(par(container, 'autofill-erreur')?.textContent ?? '').not.toMatch(/rien n’a été rempli/)
  }, 30000)

  // Le navigateur rend un état posé en capture AVANT que le champ reçoive sa frappe (jsdom non) : `flushSync`, entre les
  // deux, rejoue cet ordre. Avant : « 2600 » tapé sur 1700 donnait 1700600.
  it('première frappe dans un champ pré-rempli : rien n’est réécrit sous le curseur', async () => {
    const { flushSync } = await import('react-dom')
    ventesApi.getConceptionLead.mockResolvedValue({ data: RANGEE })
    ventesApi.apercuConception.mockResolvedValue({ data: conseil(6, 8) })
    const { container } = ouvrir()
    await pret(container)
    const hiver = container.querySelector('#gen-hiver')
    const entreDeux = () => flushSync(() => {})
    document.body.addEventListener('input', entreDeux, { capture: true })
    await act(async () => { hiver.focus() })
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(hiver, '2')
    hiver.dispatchEvent(new Event('input', { bubbles: true }))
    document.body.removeEventListener('input', entreDeux, { capture: true })
    await pause(50)
    expect(hiver.value).toBe('2')
  }, 20000)
})
