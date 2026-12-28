// Réouverture d'un devis (`?edit=`) — l'écran RÉEL est rendu et ce que
// l'enregistrement envoie est lu sur les API mockées : aucune lecture de
// source (QJR239 / `scripts/check_tests_source_regex.py`).
//
//   · ERR-QAH-VENTES-EDITION-PERD-LEAD — le lead du devis est relu par son id
//     (il manquait de la première page de `leads`), sa relecture est isolée
//     (une panne ne casse pas le chargement), et les 12 factures RÉELLES du
//     devis remplacent la grille d'exemple (500/450/400…).
//   · ERR-QAH-FIG-EDITION-PU-TTC-ARRONDI — le mappeur `?edit=` reconvertit
//     chaque prix HT persisté au CENTIME : ré-enregistrer rend le même HT.
//   · ERR-QAC-FACTURES-ECRAN-INVRAISEMBLABLES — une facture sous les lignes
//     fixes du compteur bloque l'enregistrement ; un écart avec la facture
//     d'hiver du lead se fait confirmer par un second clic.
//
// Run : npx vitest run src/pages/ventes/DevisGeneratorEditionLead.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { estimerMois, DEFAULT_MONTHLY_BILLS } from '../../features/ventes/solar'
import { exempleContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).crmApiAvecLead())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).stockApiMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).parametresApiMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).ventesApiEdition())

import crmApi from '../../api/crmApi'
import stockApi from '../../api/stockApi'
import ventesApi from '../../api/ventesApi'
import DevisGenerator from './DevisGenerator'
import { ONDULEUR, PANNEAU, declarerBeforeEachDevis, makeDevisStore, renderEditionPage, renderRouteSortie } from './devisGenerator.testHelpers.jsx'


// Lead ABSENT de la première page de `leads` (getLeads rend []).
const LEAD = {
  id: 77, nom: 'Khalid', prenom: 'Réouvert', societe: '',
  facture_hiver: '3000', ete_differente: false, facture_ete: null,
  ville: 'Mohammedia',
}

function devisRouvert({ lead = LEAD.id, etudeParams = {}, lignes } = {}) {
  return {
    data: {
      id: 336, reference: 'DEV-202609-0200', statut: 'brouillon', modifiable: true, raison_non_modifiable: '', revision_possible: false, is_active: true, lead, client: 9,
      mode_installation: 'residentiel', taux_tva: '20.00', remise_globale: '0',
      etude_params: { scenario: 'Sans batterie', ...etudeParams },
      lignes: lignes || [
        { id: 1, produit: PANNEAU.id, designation: PANNEAU.nom, quantite: '8',
          prix_unitaire: '1200.00', taux_tva: '10.00', ordre: 0,
          type_ligne: 'produit', optionnelle: false },
        { id: 2, produit: ONDULEUR.id, designation: ONDULEUR.nom, quantite: '1',
          prix_unitaire: '9000.00', taux_tva: '20.00', ordre: 1,
          type_ligne: 'produit', optionnelle: false },
      ],
    },
  }
}

const makeStore = () => makeDevisStore('normal', 'Commercial')

function renderEdition() {
  return renderEditionPage(DevisGenerator, makeStore(), '336', 'APRES-ENREGISTREMENT')
}

async function cliquerEnregistrer() {
  const bouton = await screen.findByRole('button', { name: /Enregistrer les modifications/ })
  await userEvent.click(bouton)
}

async function enregistrerEtLireEtude() {
  await cliquerEnregistrer()
  await waitFor(() => expect(ventesApi.patchEtudeParams).toHaveBeenCalled())
  return ventesApi.patchEtudeParams.mock.calls.at(-1)[1]
}

declarerBeforeEachDevis({ stockApi, crmApi, ventesApi, produits: [PANNEAU, ONDULEUR], lead: LEAD, ecritures: true, localStorage: true })

describe('ERR-QAH-VENTES-EDITION-PERD-LEAD — le lead et les factures du devis rouvert', () => {
  it('relit le lead par son id et renvoie les 12 factures RÉELLES du devis, jamais la grille d\'exemple', async () => {
    const factures = estimerMois(3000, 3000)
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: factures },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    // Le lead relu (absent de la page `leads`) est le lead SÉLECTIONNÉ.
    expect((await screen.findAllByText(/Khalid Réouvert/)).length).toBeGreaterThan(0)
    const cles = await enregistrerEtLireEtude()
    expect(cles.factures_mensuelles_reelles).toEqual(factures)
    expect(cles.factures_mensuelles_reelles).not.toEqual(DEFAULT_MONTHLY_BILLS)
  })

  it('une panne de la relecture du lead ne casse pas le chargement du devis', async () => {
    crmApi.getLead.mockRejectedValue(new Error('réseau'))
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(3000, 3000) },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    const cles = await enregistrerEtLireEtude()
    expect(cles.factures_mensuelles_reelles).toEqual(estimerMois(3000, 3000))
  })

  it('T4-X6-015 — un devis qui suit la « taille souhaitée » de la fiche le DIT à la réouverture (8 × 715 W pour 5,5 kWc)', async () => {
    crmApi.getLead.mockResolvedValue({
      data: { ...LEAD, type_installation: 'residentiel', taille_souhaitee_kwc: '5.5' },
    })
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(3000, 3000) },
    }))
    renderEdition()
    expect((await screen.findByTestId('gen-taille-lead')).textContent).toMatch(/5,5 kWc/)
  })

  it('T4-X6-015 — une taille souhaitée que le devis ne suit pas n’est pas dite', async () => {
    crmApi.getLead.mockResolvedValue({
      data: { ...LEAD, type_installation: 'residentiel', taille_souhaitee_kwc: '12' },
    })
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(3000, 3000) },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    await screen.findAllByText(/Khalid Réouvert/)
    expect(screen.queryByTestId('gen-taille-lead')).toBeNull()
  })
})

describe('ERR-QAH-FIG-EDITION-PU-TTC-ARRONDI — prix persistés gardés au centime', () => {
  it('ré-enregistrer un devis rouvert renvoie EXACTEMENT les prix HT d\'origine', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(3000, 3000) },
      lignes: [
        // TTC non entiers : 343,739 et 1 249,50 — l'arrondi au dirham les
        // déplaçait (343 / 1 250) puis re-dérivait un autre HT.
        { id: 1, produit: PANNEAU.id, designation: PANNEAU.nom, quantite: '14',
          prix_unitaire: '312.49', taux_tva: '10.00', ordre: 0,
          type_ligne: 'produit', optionnelle: false },
        { id: 2, produit: ONDULEUR.id, designation: ONDULEUR.nom, quantite: '1',
          prix_unitaire: '1041.25', taux_tva: '20.00', ordre: 1,
          type_ligne: 'produit', optionnelle: false },
      ],
    }))
    renderEdition()
    await cliquerEnregistrer()
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
    const lignes = ventesApi.replaceLignesDevis.mock.calls.at(-1)[1]
    const prix = Object.fromEntries(
      lignes.map(l => [String(l.designation), Number(l.prix_unitaire)]))
    expect(prix[PANNEAU.nom]).toBe(312.49)
    expect(prix[ONDULEUR.nom]).toBe(1041.25)
  })
})

describe('ERR-QAC-FACTURES-ECRAN-INVRAISEMBLABLES — contrôle des factures à l\'enregistrement', () => {
  it('une facture sous les lignes fixes du compteur BLOQUE l\'enregistrement (DEV-202609-0108)', async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(1, 1600) },
    }))
    renderEdition()
    await cliquerEnregistrer()
    const erreur = await screen.findByTestId('erreur-enregistrement')
    expect(erreur).toHaveTextContent(/inférieure\(s\) aux lignes fixes/)
    expect(erreur).toHaveTextContent(/mois 1, 2, 3, 4, 11, 12/)
    expect(ventesApi.patchDevis).not.toHaveBeenCalled()
    expect(ventesApi.patchEtudeParams).not.toHaveBeenCalled()
  })

  it("un écart avec la facture d'hiver du lead se CONFIRME : premier clic bloqué, second enregistre", async () => {
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(1600, 1600) },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    await screen.findAllByText(/Khalid Réouvert/)
    await cliquerEnregistrer()
    const erreur = await screen.findByTestId('erreur-enregistrement')
    expect(erreur).toHaveTextContent(/s'écarte de celle du lead \(3\s000 MAD\)/)
    expect(ventesApi.patchEtudeParams).not.toHaveBeenCalled()
    const cles = await enregistrerEtLireEtude()
    expect(cles.factures_mensuelles_reelles).toEqual(estimerMois(1600, 1600))
  })
})

describe('ERR-QAC-KWH-SAISI-INCOHERENT-FACTURES — kWh déclaré contredit par les factures', () => {
  it('46 kWh/mois face à 15 000 MAD/mois BLOQUE l\'enregistrement (DEV-202609-0082)', async () => {
    crmApi.getLead.mockResolvedValue({
      data: { ...LEAD, facture_hiver: '15000', conso_mensuelle_kwh: '46' },
    })
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(15000, 15000) },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    await screen.findAllByText(/Khalid Réouvert/)
    await cliquerEnregistrer()
    const erreur = await screen.findByTestId('erreur-enregistrement')
    expect(erreur).toHaveTextContent(
      'kWh déclarés incohérents avec les factures — corriger la fiche du lead')
    expect(ventesApi.replaceLignesDevis).not.toHaveBeenCalled()
    expect(ventesApi.patchEtudeParams).not.toHaveBeenCalled()
  })

  it('un kWh concordant (650 kWh/mois ≈ 1 200 MAD) enregistre normalement', async () => {
    crmApi.getLead.mockResolvedValue({
      data: { ...LEAD, facture_hiver: '1200', conso_mensuelle_kwh: '650' },
    })
    ventesApi.getDevisById.mockResolvedValue(devisRouvert({
      etudeParams: { factures_mensuelles_reelles: estimerMois(1200, 1200) },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(77))
    await screen.findAllByText(/Khalid Réouvert/)
    await enregistrerEtLireEtude()
    expect(ventesApi.replaceLignesDevis).toHaveBeenCalled()
  })
})

// ── AGR420 — pré-remplissage du pompage depuis `entrees_pompage` du lead ──
// Le lead de l'exemple du contrat partagé `crm/lead_pompage.json` (jamais une
// charge utile inventée) ; la liste `leads` ne porte pas le bloc, l'écran
// relit le détail (`getLead`).
const LEAD_POMPAGE = exempleContrat('crm', 'lead_pompage')

function renderLead(id) {
  return renderRouteSortie(DevisGenerator, makeStore(), `/ventes/devis/nouveau?lead=${id}`, 'APRES-ENREGISTREMENT')
}

const dansListe = (lead) => ({
  id: lead.id, nom: 'Hassan', prenom: 'Agri', societe: '',
  type_installation: lead.type_installation,
})

describe('AGR420 — le pompage se pré-remplit des seules entrées du lead', () => {
  it('reprend HMT, niveau, distance, énergie et prix déclarés, avec leur provenance', async () => {
    crmApi.getLeads.mockResolvedValue({ data: [dansListe(LEAD_POMPAGE)] })
    crmApi.getLead.mockResolvedValue({ data: LEAD_POMPAGE })
    renderLead(LEAD_POMPAGE.id)
    await waitFor(() => expect(document.getElementById('gen-hmt')?.value).toBe('60'), { timeout: 5000 })
    expect(document.getElementById('gen-distance').value).toBe('25')
    expect(document.getElementById('gen-farm-static').value).toBe('32')
    expect(document.getElementById('gen-farm-fuel').value).toBe('butane')
    expect(document.getElementById('gen-eco-quantite').value).toBe('4')
    expect(document.getElementById('gen-eco-prix').value).toBe('50')
    const liste = screen.getByTestId('provenance-lead-pompage')
    expect(liste).toHaveTextContent('HMT (m) : 60')
    expect(liste).toHaveTextContent('formulaire du site')
    // Les heures de pompage SOLAIRE ne viennent jamais du lead — AGNR26 : le
    // champ mort « Heures de pompage » n'existe plus du tout.
    expect(document.getElementById('gen-heures')).toBeNull()
  })

  // ACAL1260 — le générateur ouvert depuis la fiche (7,5 CV, 380 V, 8 h/jour,
  // pompe existante) : l'alimentation de la plaque et les heures de pompage
  // ACTUELLES sont remplies ; le champ kW reste vide (le kW tiré des CV n'est
  // montré que dessous, décision D-ACAL-293 ouverte) ; aucune heure solaire.
  it('ACAL1260 — lead 7,5 CV, 380 V, 8 h : alimentation « tri » et heures actuelles 8 remplies, kW vide, heures solaires absentes', async () => {
    const entrees = [
      { colonne: 'mode_pompe', valeur: 'existante', provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompe_actuelle_cv', valeur: 7.5, provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompe_actuelle_tension_v', valeur: 380, provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompe_actuelle_debit_m3h', valeur: 12, provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompage_heures_jour', valeur: 8, provenance: 'client', date: '2026-11-20' },
    ]
    const lead = { ...LEAD_POMPAGE, entrees_pompage: { ...LEAD_POMPAGE.entrees_pompage, entrees } }
    crmApi.getLeads.mockResolvedValue({ data: [dansListe(lead)] })
    crmApi.getLead.mockResolvedValue({ data: lead })
    renderLead(lead.id)
    await waitFor(() => expect(document.getElementById('gen-plaque-phases')?.value).toBe('tri'), { timeout: 5000 })
    expect(document.getElementById('gen-besoin-heures-actuelles').value).toBe('8')
    expect(document.getElementById('gen-pompecv').value).toBe('7.5')
    expect(document.getElementById('gen-plaque-kw').value).toBe('')
    expect(document.getElementById('gen-heures')).toBeNull()
  })

  it('un lead sans entrée laisse tout VIDE : ni butane, ni 20 m, ni région', async () => {
    const vide = {
      ...LEAD_POMPAGE, entrees_pompage: { entrees: [], manquants: [] },
    }
    crmApi.getLeads.mockResolvedValue({ data: [dansListe(vide)] })
    crmApi.getLead.mockResolvedValue({ data: vide })
    renderLead(vide.id)
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(vide.id))
    await waitFor(() => expect(document.getElementById('gen-hmt')).not.toBeNull())
    expect(document.getElementById('gen-hmt').value).toBe('')
    expect(document.getElementById('gen-distance').value).toBe('')
    expect(document.getElementById('gen-farm-fuel').value).toBe('')
    expect(screen.queryByTestId('provenance-lead-pompage')).toBeNull()
  })

  it('un champ déjà saisi par le vendeur n\'est pas écrasé par le lead', async () => {
    let livrer
    crmApi.getLeads.mockResolvedValue({ data: [dansListe(LEAD_POMPAGE)] })
    // Le lead d'arrivée est appliqué ; la relecture de ses entrées de pompage tarde.
    crmApi.getLead.mockResolvedValueOnce({ data: dansListe(LEAD_POMPAGE) })
      .mockReturnValue(new Promise((resolu) => { livrer = resolu }))
    renderLead(LEAD_POMPAGE.id)
    const hmt = await waitFor(() => {
      const el = document.getElementById('gen-hmt')
      expect(el).not.toBeNull()
      return el
    })
    await userEvent.type(hmt, '75')
    livrer({ data: LEAD_POMPAGE })
    await waitFor(() => expect(document.getElementById('gen-distance').value).toBe('25'))
    expect(document.getElementById('gen-hmt').value).toBe('75')
  })

  // ACAL1263 — la table de départ d'un lead de pompage : jamais d'onduleur ni de
  // batterie, même quand le stock en tarife.
  it('ACAL1263 — ouvert sur un lead de pompage, le générateur n’a aucune ligne onduleur, batterie ni Smart Meter', async () => {
    crmApi.getLeads.mockResolvedValue({ data: [dansListe(LEAD_POMPAGE)] })
    crmApi.getLead.mockResolvedValue({ data: LEAD_POMPAGE })
    renderLead(LEAD_POMPAGE.id)
    await waitFor(() => expect(document.getElementById('gen-hmt')?.value).toBe('60'), { timeout: 5000 })
    await waitFor(() => expect(screen.queryAllByDisplayValue(/Pompe/i).length).toBeGreaterThan(0))
    expect(screen.queryAllByDisplayValue(/Onduleur|Batterie|Smart Meter/i).filter(e => e.tagName !== 'SELECT').map(e => e.value)).toEqual([])
    // (le sélecteur de scénario, lui, propose « Avec batterie » : ce n’est pas une ligne)
    expect(screen.queryAllByText(/Onduleur réseau|Smart Meter/i)).toHaveLength(0)
  })
})

// ── T4-V2-002 — « Modifier » un devis AUTOMATIQUE agricole ──
// Le devis automatique n'enregistre que la taille et l'alimentation ; le
// reste, le moteur l'a lu sur le lead : l'édition complète le reprend.
describe('T4-V2-002 — l’édition complète d’un devis agricole rouvre l’étude du lead', () => {
  function devisAutoAgricole(etude = {}) {
    const rouvert = devisRouvert({ lead: LEAD_POMPAGE.id })
    return { data: { ...rouvert.data, mode_installation: 'agricole',
      etude_params: { taille: 'recommandee', alim: 'tri', ...etude } } }
  }

  it('HMT, niveau et distance du lead remplissent les champs vides', async () => {
    crmApi.getLead.mockResolvedValue({ data: LEAD_POMPAGE })
    ventesApi.getDevisById.mockResolvedValue(devisAutoAgricole())
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(LEAD_POMPAGE.id))
    await waitFor(() => expect(document.getElementById('gen-hmt')?.value).toBe('60'), { timeout: 5000 })
    expect(document.getElementById('gen-distance').value).toBe('25')
    expect(document.getElementById('gen-farm-static').value).toBe('32')
  })

  it('une valeur ENREGISTRÉE sur le devis prime sur celle du lead', async () => {
    crmApi.getLead.mockResolvedValue({ data: LEAD_POMPAGE })
    ventesApi.getDevisById.mockResolvedValue(devisAutoAgricole({
      hmt_entrees: { saisie_m: 75 },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(LEAD_POMPAGE.id))
    await waitFor(() => expect(document.getElementById('gen-distance')?.value).toBe('25'), { timeout: 5000 })
    expect(document.getElementById('gen-hmt').value).toBe('75')
  })

  // ACAL1260 — persistance : les phases de plaque et les heures de pompage
  // ACTUELLES enregistrées sur le devis se rouvrent telles quelles, même quand
  // le lead en porte d'autres (380 V ⇒ « tri », 8 h).
  it('ACAL1260 — phases de plaque et heures actuelles ENREGISTRÉES se rouvrent et priment sur le lead', async () => {
    const entreesLead = [
      ...LEAD_POMPAGE.entrees_pompage.entrees,
      { colonne: 'mode_pompe', valeur: 'existante', provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompe_actuelle_tension_v', valeur: 380, provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompe_actuelle_debit_m3h', valeur: 12, provenance: 'client', date: '2026-11-20' },
      { colonne: 'pompage_heures_jour', valeur: 8, provenance: 'client', date: '2026-11-20' },
    ]
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD_POMPAGE,
      entrees_pompage: { ...LEAD_POMPAGE.entrees_pompage, entrees: entreesLead } } })
    ventesApi.getDevisById.mockResolvedValue(devisAutoAgricole({
      mode_pompe: 'existante',
      plaque: { phases: 'mono', tension_v: 230 },
      besoin: { mode: 'pompe_actuelle', debit_actuel_m3h: 10, heures_actuelles_jour: 6 },
    }))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(LEAD_POMPAGE.id))
    // Le lead est appliqué (HMT vide sur le devis ⇒ celle du lead)…
    await waitFor(() => expect(document.getElementById('gen-hmt')?.value).toBe('60'), { timeout: 5000 })
    // … mais les valeurs enregistrées priment.
    await waitFor(() => expect(document.getElementById('gen-plaque-phases')?.value).toBe('mono'))
    expect(document.getElementById('gen-besoin-heures-actuelles').value).toBe('6')
    expect(document.getElementById('gen-besoin-debit-actuel').value).toBe('10')
  })

  // ACAL1263 — persistance : un devis agricole ENREGISTRÉ avec ses lignes de
  // pompage se rouvre sans qu'aucun modèle résidentiel ne s'y ajoute.
  it('ACAL1263 — rouvrir un devis agricole enregistré : ses lignes de pompage, aucune ligne onduleur, batterie ni Smart Meter', async () => {
    crmApi.getLead.mockResolvedValue({ data: LEAD_POMPAGE })
    const auto = devisAutoAgricole()
    ventesApi.getDevisById.mockResolvedValue({ data: { ...auto.data, lignes: [
      { id: 1, produit: null, designation: 'Pompe immergée 5,5 kW', quantite: '1',
        prix_unitaire: '14000.00', taux_tva: '20.00', ordre: 0, type_ligne: 'produit', optionnelle: false },
      { id: 2, produit: null, designation: 'Variateur de pompage', quantite: '1',
        prix_unitaire: '6000.00', taux_tva: '20.00', ordre: 1, type_ligne: 'produit', optionnelle: false },
      { id: 3, produit: PANNEAU.id, designation: PANNEAU.nom, quantite: '12',
        prix_unitaire: '1200.00', taux_tva: '10.00', ordre: 2, type_ligne: 'produit', optionnelle: false },
    ] } })
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(LEAD_POMPAGE.id))
    await waitFor(() => expect(screen.queryAllByDisplayValue('Pompe immergée 5,5 kW')).toHaveLength(1), { timeout: 5000 })
    await waitFor(() => expect(document.getElementById('gen-hmt')?.value).toBe('60'), { timeout: 5000 })
    // (le sélecteur de scénario affiche « Sans batterie » : ce n’est pas une ligne)
    expect(screen.queryAllByDisplayValue(/Onduleur|Batterie|Smart Meter/i)
      .filter(e => e.tagName !== 'SELECT').map(e => e.value)).toEqual([])
    expect(screen.queryAllByText(/Onduleur réseau|Onduleur hybride|Smart Meter/i)
      .filter(e => e.tagName !== 'OPTION')).toHaveLength(0)
    expect(screen.queryAllByDisplayValue('Variateur de pompage')).toHaveLength(1)
  })

  // ACAL1263 — persistance, cas sans Auto-remplir : le devis agricole a été
  // enregistré SANS aucune ligne ; le rouvrir ne recompose pas le modèle
  // résidentiel (onduleur réseau, onduleur hybride, batterie, Smart Meter).
  it('ACAL1263 — rouvrir un devis agricole enregistré sans Auto-remplir : le modèle résidentiel n’est pas recomposé', async () => {
    crmApi.getLead.mockResolvedValue({ data: LEAD_POMPAGE })
    const auto = devisAutoAgricole()
    ventesApi.getDevisById.mockResolvedValue({ data: { ...auto.data, lignes: [] } })
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(LEAD_POMPAGE.id))
    await waitFor(() => expect(document.getElementById('gen-hmt')?.value).toBe('60'), { timeout: 5000 })
    await new Promise((fin) => setTimeout(fin, 300)) // l’effet des lignes par défaut a eu le temps de passer
    expect(screen.queryAllByDisplayValue(/Onduleur|Batterie|Smart Meter/i)
      .filter(e => e.tagName !== 'SELECT').map(e => e.value)).toEqual([])
    expect(screen.queryAllByText(/Onduleur réseau|Onduleur hybride|Smart Meter/i)
      .filter(e => e.tagName !== 'OPTION')).toHaveLength(0)
  })
})

// ── AGR421 (D-AGR-9) — bandeau « devis agricole sur un lead non agricole » ──
const LEAD_INCOHERENT = exempleContrat('crm', 'lead_pompage', 'exemple_incoherent')

function devisAgricoleSurLead(lead) {
  const rouvert = devisRouvert({ lead: lead.id })
  return { data: { ...rouvert.data, mode_installation: 'agricole' } }
}

describe('AGR421 — le type du lead ne change qu\'à la main', () => {
  beforeEach(() => {
    crmApi.updateLead = vi.fn(() => Promise.resolve({ data: {} }))
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD, ...LEAD_INCOHERENT } })
    ventesApi.getDevisById.mockResolvedValue(devisAgricoleSurLead(LEAD_INCOHERENT))
  })

  it('bandeau visible pour un lead typé résidentiel, sans aucun PATCH à l\'enregistrement', async () => {
    renderEdition()
    const bandeau = await screen.findByTestId('bandeau-segment-lead')
    expect(bandeau).toHaveTextContent('Ce lead est typé « residentiel »')
    await cliquerEnregistrer()
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('clic + confirmation : PATCH {type_installation:\'agricole\'} seul, puis plus de bandeau', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderEdition()
    await userEvent.click(await screen.findByRole('button', { name: 'Passer en agricole' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledTimes(1))
    expect(crmApi.updateLead).toHaveBeenCalledWith(LEAD_INCOHERENT.id, { type_installation: 'agricole' })
    await waitFor(() => expect(screen.queryByTestId('bandeau-segment-lead')).toBeNull())
    confirmSpy.mockRestore()
  })

  it('confirmation refusée : aucun PATCH', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderEdition()
    await userEvent.click(await screen.findByRole('button', { name: 'Passer en agricole' }))
    expect(confirmSpy).toHaveBeenCalled()
    expect(crmApi.updateLead).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('lead agricole : aucun bandeau', async () => {
    const agricole = { ...LEAD_POMPAGE, id: LEAD.id }
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD, ...agricole } })
    ventesApi.getDevisById.mockResolvedValue(devisAgricoleSurLead(agricole))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
    await screen.findAllByText(/Khalid Réouvert/)
    expect(screen.queryByTestId('bandeau-segment-lead')).toBeNull()
  })
})

// ── CIQ423 (D-CIQ-11) — devis C&I : bandeau de type et rappel « ICE manquant » ──
// Fixtures des contrats partagés `crm/lead_pro.json` et `crm/client_entreprise.json`.
const LEAD_PRO_INCOHERENT = exempleContrat('crm', 'lead_pro', 'exemple_incoherent')
const LEAD_PRO_COHERENT = exempleContrat('crm', 'lead_pro')
const CLIENT_SANS_ICE = exempleContrat('crm', 'client_entreprise', 'exemple_nom_propre')

function devisCommercialSurLead(lead) {
  const rouvert = devisRouvert({ lead: lead.id })
  // CIQ125 — consommation déclarée (entrée v2) : sinon l'enregistrement C&I est refusé.
  return {
    data: {
      ...rouvert.data, mode_installation: 'commercial',
      etude_params: { ...rouvert.data.etude_params, consommation: { kwh_annuel: 60000 } },
    },
  }
}

describe('Devis résidentiel pour une entreprise — rappel ICE', () => {
  beforeEach(() => {
    declarerBeforeEachDevis(makeStore)
  })

  it('entreprise sans ICE : rappel « obligatoire à la facture » (sans acceptation en ligne)', async () => {
    crmApi.getLead.mockResolvedValue({ data: {
      ...LEAD, societe: 'Atlas SARL', identite_entreprise: CLIENT_SANS_ICE.identite_entreprise,
    } })
    ventesApi.getDevisById.mockResolvedValue(devisRouvert())
    renderEdition()
    const rappel = await screen.findByTestId('rappel-ice-manquant')
    expect(rappel).toHaveTextContent('il sera obligatoire à la facture.')
    expect(rappel).not.toHaveTextContent('acceptation en ligne')
  })

  it('particulier : aucun rappel ICE', async () => {
    crmApi.getLead.mockResolvedValue({ data: {
      ...LEAD, identite_entreprise: { type_client: 'particulier', complete: true, manquants: [] },
    } })
    ventesApi.getDevisById.mockResolvedValue(devisRouvert())
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
    await screen.findAllByText(/Khalid Réouvert/)
    expect(screen.queryByTestId('rappel-ice-manquant')).toBeNull()
  })
})

describe('CIQ423 — bandeau de type du lead et rappel ICE en mode commercial', () => {
  beforeEach(() => {
    crmApi.updateLead = vi.fn(() => Promise.resolve({ data: {} }))
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD, ...LEAD_PRO_INCOHERENT } })
    ventesApi.getDevisById.mockResolvedValue(devisCommercialSurLead(LEAD_PRO_INCOHERENT))
  })

  it('lead typé résidentiel : bandeau visible, enregistrer sans clic n\'émet aucun PATCH du lead', async () => {
    renderEdition()
    expect(await screen.findByTestId('bandeau-segment-lead'))
      .toHaveTextContent('Ce lead est typé « residentiel »')
    await cliquerEnregistrer()
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
    expect(crmApi.updateLead).not.toHaveBeenCalled()
  })

  it('clic + confirmation : PATCH {type_installation} seul', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderEdition()
    await userEvent.click(await screen.findByRole('button', { name: 'Passer en commercial' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledTimes(1))
    expect(crmApi.updateLead).toHaveBeenCalledWith(
      LEAD_PRO_INCOHERENT.id, { type_installation: 'commercial' })
    confirmSpy.mockRestore()
  })

  it('lead commercial cohérent : aucun bandeau', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEAD, ...LEAD_PRO_COHERENT } })
    ventesApi.getDevisById.mockResolvedValue(devisCommercialSurLead(LEAD_PRO_COHERENT))
    renderEdition()
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
    await screen.findAllByText(/Khalid Réouvert/)
    expect(screen.queryByTestId('bandeau-segment-lead')).toBeNull()
  })

  it('ICE manquant : rappel visible, l\'enregistrement reste possible', async () => {
    crmApi.getLead.mockResolvedValue({ data: {
      ...LEAD, ...LEAD_PRO_COHERENT, identite_entreprise: CLIENT_SANS_ICE.identite_entreprise,
    } })
    ventesApi.getDevisById.mockResolvedValue(devisCommercialSurLead(LEAD_PRO_COHERENT))
    renderEdition()
    expect(await screen.findByTestId('rappel-ice-manquant'))
      .toHaveTextContent('ICE à demander au client')
    await cliquerEnregistrer()
    await waitFor(() => expect(ventesApi.replaceLignesDevis).toHaveBeenCalled())
  })
})
