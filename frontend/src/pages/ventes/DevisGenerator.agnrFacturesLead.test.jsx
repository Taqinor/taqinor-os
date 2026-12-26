// AGNR17 — les factures repartent d'un état VIDE à chaque changement de lead,
// et aucun pré-remplissage (lead, profil de site, frappe hiver/été)
// n'écrase une facture TAPÉE ou STOCKÉE sans geste. Écran RÉEL monté, serveur
// factice aux formes réelles ; assertions sur les champs affichés.
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.agnrFacturesLead.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { cycleEcran } from '../../test/cycleEcran'
import { act, fireEvent, waitFor } from '@testing-library/react'

import { DATE_FIGEE, LEAD, CLIENT, monter, attendreStable, autoRemplirAvecPanneaux, DEVIS_ENVOYE_LES_DEUX, DEVIS_REGISTRE, DEVIS_ETUDE_HORAIRE } from './DevisGeneratorGoldenHarnais'
import { DEFAULT_MONTHLY_BILLS } from '../../features/ventes/solar'
import { exempleContrat, documentContrat } from '../../test/fixtures/contractSamples'

vi.mock('../../api/crmApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/stockApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/parametresApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())
vi.mock('../../api/ventesApi', async () => (await import('../../test/mocksApiDevis.js')).apiAutoMock())

cycleEcran({ date: DATE_FIGEE })

const LEAD_A = { ...LEAD, id: 81, nom: 'Alami', prenom: 'A', facture_hiver: '2000' }
const LEAD_B = { ...LEAD, id: 82, nom: 'Bennis', prenom: 'B', facture_hiver: null, conso_mensuelle_kwh: null }

const hiver = () => document.getElementById('gen-hiver')?.value
const mois = () => [...document.querySelectorAll('.gen-monthly-grid input')].map((i) => Number(i.value))
const taper = async (el, v) => { await act(async () => { fireEvent.change(el, { target: { value: v } }) }) }
const choisirLead = async (id) => {
  const natif = document.getElementById('gen-lead')?.parentElement?.querySelector('select')
  await taper(natif, String(id))
}

describe('AGNR17 — factures et pré-remplissages', () => {
  it('lead A (facture 2 000) puis lead B (aucune) ⇒ factures repartent de vide', async () => {
    const vue = await monter('/ventes/devis/nouveau', { leads: [LEAD_A, LEAD_B] })
    await attendreStable(vue.container, act)
    await choisirLead(LEAD_A.id)
    await attendreStable(vue.container, act)
    expect(hiver()).toBe('2000')
    await choisirLead(LEAD_B.id)
    await attendreStable(vue.container, act)
    expect(hiver()).toBe('')
    expect(mois()).toEqual(DEFAULT_MONTHLY_BILLS)
    // Provenance « exemple » (AGNR13) : aucun mois saisi n'est annoncé.
    expect(document.querySelector('[data-testid="mois-non-saisis"]')).toBeNull()
  }, 60000)

  it('A puis B enregistré ⇒ aucune facture héritée envoyée, ni à la réouverture', async () => {
    const vue = await monter('/ventes/devis/nouveau', { leads: [LEAD_A, LEAD_B], avant: ({ ventesApi }) => {
      ventesApi.composerDevis.mockResolvedValue({ data: exempleContrat('ventes', 'devis_composition', 'exemple') })
    } })
    await attendreStable(vue.container, act)
    for (const l of [LEAD_A, LEAD_B]) { await choisirLead(l.id); await attendreStable(vue.container, act) }
    await autoRemplirAvecPanneaux('8')
    await waitFor(() => expect(vue.ventesApi.composerDevis).toHaveBeenCalled())
    await attendreStable(vue.container, act)
    const creer = [...document.querySelectorAll('button')].find((b) => /Créer le devis/.test(b.textContent || ''))
    await act(async () => { fireEvent.click(creer) })
    await waitFor(() => expect(vue.ventesApi.createDevisAtomic).toHaveBeenCalled(), { timeout: 5000 })
    await attendreStable(vue.container, act)
    const envoyees = [...vue.ventesApi.createDevisAtomic.mock.calls.map(([c]) => c.etude_params || {}),
      ...vue.ventesApi.patchEtudeParams.mock.calls.map(([, c]) => c || {})]
    for (const etude of envoyees) expect(etude).not.toHaveProperty('factures_mensuelles_reelles')
    vue.unmount() // réouverture : le devis relu porte l'étude envoyée
    const rouvert = { ...DEVIS_REGISTRE, etude_params: Object.assign({}, DEVIS_REGISTRE.etude_params, ...envoyees) }
    await attendreStable((await monter(`/ventes/devis/nouveau?edit=${rouvert.id}`, { devis: rouvert })).container, act)
    expect(mois()).toEqual(DEFAULT_MONTHLY_BILLS)
  }, 60000)

  // ACAL1324 — la facture d'hiver tapée sur un devis de lead n'est PAS perdue :
  // elle part en `factures_hiver_ete` (AGNR34) et la relecture du lead ne
  // l'écrase pas. Dire « non conservée » (D-AGNR-7) serait donc faux à l'écran.
  it('ACAL1324 — hiver tapé « 1 250,75 » sur un lead à 1 000 : envoyé, puis relu à la réouverture', async () => {
    const LEAD_C = { ...LEAD, id: 83, nom: 'Lead', prenom: 'C', facture_hiver: '1000' }
    const vue = await monter(`/ventes/devis/nouveau?lead=${LEAD_C.id}`, { leads: [LEAD_C], avant: ({ ventesApi }) => {
      ventesApi.composerDevis.mockResolvedValue({ data: exempleContrat('ventes', 'devis_composition', 'exemple') })
    } })
    await attendreStable(vue.container, act)
    expect(hiver()).toBe('1000')
    await taper(document.getElementById('gen-hiver'), '1 250,75')
    await attendreStable(vue.container, act)
    await autoRemplirAvecPanneaux('8')
    await waitFor(() => expect(vue.ventesApi.composerDevis).toHaveBeenCalled())
    await attendreStable(vue.container, act)
    const creer = () => [...document.querySelectorAll('button')].find((b) => /Créer le devis/.test(b.textContent || ''))
    const lus = []
    for (let i = 0; i < 3 && !vue.ventesApi.createDevisAtomic.mock.calls.length; i += 1) {
      await act(async () => { fireEvent.click(creer()) })
      await attendreStable(vue.container, act)
      lus.push(document.body.textContent)
    }
    // Rejeu 22 — l'écart dit 1 250,75 (jamais « 1251 ») et le bandeau ne dit plus « remplies depuis le lead (1000… ».
    expect(lus.join('|')).toMatch(/enregistrée \(1\s250,75 MAD\)/)
    expect(lus.join('|')).not.toMatch(/remplies depuis le lead \(1000/)
    expect(vue.ventesApi.createDevisAtomic).toHaveBeenCalled()
    const envoyees = [...vue.ventesApi.createDevisAtomic.mock.calls.map(([c]) => c.etude_params || {}),
      ...vue.ventesApi.patchEtudeParams.mock.calls.map(([, c]) => c || {})]
    expect(envoyees.map((e) => e.factures_hiver_ete?.hiver_mad)).toContain(1250.75)
    vue.unmount()
    const rouvert = { ...DEVIS_REGISTRE, lead: LEAD_C.id, client: null, etude_params: Object.assign({}, DEVIS_REGISTRE.etude_params, ...envoyees) }
    const v2 = await monter(`/ventes/devis/nouveau?edit=${rouvert.id}`, { devis: rouvert, leads: [LEAD_C] })
    await attendreStable(v2.container, act)
    expect(hiver()).toBe('1250.75')
    expect(v2.container.textContent).toMatch(/facture d'hiver du devis : 1\s250,75 MAD\/mois, différente de celle du lead \(1\s000 MAD\/mois\)/)
  }, 60000)

  it('hiver tapé 1 500 puis profil de site 900 ⇒ 1 500 gardé, avis non bloquant', async () => {
    let repondre
    const vue = await monter(`/ventes/devis/nouveau?client=${CLIENT.id}`, {
      avant: ({ ventesApi }) => {
        ventesApi.getPrefillSite.mockImplementation(() => new Promise((r) => { repondre = r }))
      },
    })
    await attendreStable(vue.container, act)
    await taper(document.getElementById('gen-hiver'), '1500')
    expect(typeof repondre).toBe('function')
    await act(async () => {
      repondre({ data: { profil: { type_installation: 'residentiel', facture_hiver: '900' } } })
    })
    await attendreStable(vue.container, act)
    expect(hiver()).toBe('1500')
    expect(document.querySelector('[data-testid="avis-factures"]')?.textContent)
      .toMatch(/Profil de site non appliqué aux factures déjà saisies/)
  }, 60000)

  it('édition : taper « Facture Hiver » ne remplace pas les 12 factures stockées', async () => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_ENVOYE_LES_DEUX.id}`, { devis: DEVIS_ENVOYE_LES_DEUX })
    await attendreStable(vue.container, act)
    const avant = mois()
    expect(avant).toEqual(DEVIS_ENVOYE_LES_DEUX.etude_params.factures_mensuelles_reelles)
    await taper(document.getElementById('gen-hiver'), '1000')
    await attendreStable(vue.container, act)
    expect(mois()).toEqual(avant)
    // Le geste explicite « Estimer 12 mois » les remplace.
    const estimer = [...document.querySelectorAll('button')].find((b) => /Estimer 12 mois/.test(b.textContent || ''))
    await act(async () => { fireEvent.click(estimer) })
    await waitFor(() => expect(mois()[0]).not.toBe(avant[0]))
  }, 60000)
})

// Aperçu hors délai + clic « Auto-remplir » retenu : avec une version RANGÉE, ses
// chiffres restent à l'écran (« pas à jour ») mais ne répondent pas au clic — sa
// clé n'est pas celle de la saisie, l'attente ne se refermait jamais.
describe('Auto-remplir retenu pendant un aperçu qui échoue', () => {
  const LEAD_D = { ...LEAD, id: 84, nom: 'Lead', prenom: 'D', facture_hiver: '2000' }
  const RANGEE = { ...exempleContrat('ventes', 'conception_lead'), lead: LEAD_D.id }
  // La réponse d'aperçu du contrat, avec le dimensionnement qu'elle sert sur un lead à factures.
  const BASE = documentContrat('ventes', 'conception_lead').apercu.reponse
  const APERCU = { ...BASE, blocs: { ...BASE.blocs, dimensionnement: RANGEE.blocs.dimensionnement } }
  const texte = () => document.body.textContent
  const relancer = () => [...document.querySelectorAll('button')]
    .find((b) => b.textContent === 'Réessayer' && b.className === 'underline')

  async function retenirLeClic(version) {
    const appels = []
    const vue = await monter(`/ventes/devis/nouveau?lead=${LEAD_D.id}`, { leads: [LEAD_D], avant: ({ ventesApi }) => {
      ventesApi.getConceptionLead.mockResolvedValue({ data: version })
      ventesApi.apercuConception.mockImplementation(() => new Promise((resolve, reject) => { appels.push({ resolve, reject }) }))
      ventesApi.composerDevis.mockResolvedValue({ data: exempleContrat('ventes', 'devis_composition', 'exemple') })
    } })
    await attendreStable(vue.container, act)
    await act(async () => { fireEvent.click(document.querySelector('[data-testid="btn-auto-remplir"]')) })
    expect(texte()).toContain('Dimensionnement en cours')
    const solder = async (geste) => {
      await act(async () => { geste(appels.at(-1)) })
      await attendreStable(vue.container, act)
    }
    return { vue, appels, solder }
  }

  it.each([
    ['lead à version rangée, délai', RANGEE, { code: 'ECONNABORTED' }],
    ['lead sans version rangée, délai', exempleContrat('ventes', 'conception_lead', 'exemple_aucune'), { code: 'ECONNABORTED' }],
    ['version rangée, 504', RANGEE, { response: { status: 504 } }],
    ['version rangée, réseau', RANGEE, new Error('Network Error')],
    ['version rangée, 400', RANGEE, { response: { status: 400, data: { detail: '« facture_hiver » : valeur illisible.' } } }],
  ])('%s ⇒ « rien n’a été rempli » ; « Réessayer » relance et remplit une seule fois', async (_nom, version, erreur) => {
    const { vue, appels, solder } = await retenirLeClic(version)
    await solder((a) => a.reject(erreur))
    expect(texte()).toContain('rien n’a été rempli')
    expect(texte()).not.toContain('Dimensionnement en cours')
    expect(vue.ventesApi.composerDevis).not.toHaveBeenCalled()
    // Le délai garde les chiffres rangés à l'écran, marqués ; un refus les retire.
    expect(!!document.querySelector('[data-testid="apercu-pas-a-jour"]')).toBe(version === RANGEE && erreur.code === 'ECONNABORTED')
    const bouton = relancer()
    expect(bouton).toBeDefined()
    const avant = appels.length
    await act(async () => { fireEvent.click(bouton) })
    await attendreStable(vue.container, act)
    expect(appels.length).toBeGreaterThan(avant)
    expect(texte()).toContain('Dimensionnement en cours')
    await solder((a) => a.resolve({ data: APERCU }))
    await waitFor(() => expect(vue.ventesApi.composerDevis).toHaveBeenCalledTimes(1))
    expect(vue.ventesApi.composerDevis.mock.calls[0][0].kwc).toBe(7.1) // les 10 panneaux recommandés × 710 W
    // La composition change les lignes : l'aperçu redemandé répond, rien n'est rejoué.
    await solder((a) => a.resolve({ data: APERCU }))
    expect(vue.ventesApi.composerDevis).toHaveBeenCalledTimes(1)
  }, 90000)

  it('sans « Réessayer », la réponse d’une saisie tapée après le délai ne rejoue pas le clic soldé', async () => {
    const { vue, appels, solder } = await retenirLeClic(RANGEE)
    await solder((a) => a.reject({ code: 'ECONNABORTED' }))
    const avant = appels.length
    await taper(document.getElementById('gen-hiver'), '2500')
    await attendreStable(vue.container, act)
    expect(appels.length).toBeGreaterThan(avant)
    await solder((a) => a.resolve({ data: APERCU }))
    expect(vue.ventesApi.composerDevis).not.toHaveBeenCalled()
    expect(texte()).toContain('rien n’a été rempli')
  }, 90000)
})

// Une étude « pas à jour » (délai) ou une taille restée d'avant un calcul échoué
// ne compose jamais de lignes : l'écran le dit et propose de réessayer.
describe('Taille ou étude périmée : rien n’est composé', () => {
  const LEAD_E = { ...LEAD, id: 85, nom: 'Lead', prenom: 'E', facture_hiver: '2000' }
  const LEAD_F = { ...LEAD, id: 86, nom: 'Lead', prenom: 'F', facture_hiver: '900' }
  const BASE = documentContrat('ventes', 'conception_lead').apercu.reponse
  const reponse = (sans, avec) => ({ data: { ...BASE, blocs: { ...BASE.blocs, dimensionnement: {
    recommandation: { panneaux: sans, kwc: sans * 0.71 },
    recommandation_avec: { panneaux: avec, kwc: avec * 0.71, batterie_kwh: 5 },
    tableau: [{ panneaux: avec, kwc: avec * 0.71 }],
  } } } })
  const DELAI = { code: 'ECONNABORTED' }
  const texte = () => document.body.textContent
  const boutons = () => [...document.querySelectorAll('button')]
  const lien = () => boutons().find((b) => b.textContent === 'Réessayer' && b.className === 'underline')
  const carte = () => boutons().find((b) => b.textContent === 'Réessayer' && b.className !== 'underline')
  const auto = () => document.querySelector('[data-testid="btn-auto-remplir"]')
  const recalculer = () => document.querySelector('[data-testid="btn-recalculer-dimensionnement"]')
  const panneaux = () => [...document.querySelectorAll('label')]
    .filter((l) => /Nombre de panneaux/.test(l.textContent))
    .map((l) => document.getElementById(l.htmlFor))[0]?.value
  const pasAJour = () => document.querySelector('[data-testid="apercu-pas-a-jour"]')

  async function ouvrir(lead = LEAD_E, autres = [LEAD_F]) {
    const appels = []
    const vue = await monter(`/ventes/devis/nouveau?lead=${lead.id}`, { leads: [lead, ...autres], avant: ({ ventesApi }) => {
      ventesApi.getConceptionLead.mockResolvedValue({ data: exempleContrat('ventes', 'conception_lead', 'exemple_aucune') })
      ventesApi.apercuConception.mockImplementation(() => new Promise((resolve, reject) => { appels.push({ resolve, reject }) }))
      ventesApi.composerDevis.mockResolvedValue({ data: exempleContrat('ventes', 'devis_composition', 'exemple') })
    } })
    const stable = () => attendreStable(vue.container, act)
    await stable()
    const clic = async (el) => { expect(el).toBeTruthy(); await act(async () => { fireEvent.click(el) }); await stable() }
    const solder = async (geste) => { await act(async () => { geste(appels.at(-1)) }); await stable() }
    const retaper = async (v) => { await taper(document.getElementById('gen-hiver'), v); await stable() }
    const compose = vue.ventesApi.composerDevis
    return { clic, solder, retaper, compose, appels, stable, vue }
  }
  const rend = (sans, avec) => (a) => a.resolve(reponse(sans, avec))
  const echoue = (erreur) => (a) => a.reject(erreur)

  it('A1 — « Recalculer » et « Appliquer cette taille » ne composent pas sur une étude pas à jour', async () => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    expect(panneaux()).toBe('6')
    await retaper('5000')
    await solder(echoue(DELAI))
    // Après fusion de main : « Recalculer » sur un DÉLAI dépassé relit d'abord (clic retenu) ; un nouveau délai est dit.
    await clic(recalculer())
    expect(compose).not.toHaveBeenCalled()
    await solder(echoue(DELAI))
    expect(compose).not.toHaveBeenCalled()
    expect(recalculer().parentElement.textContent).toContain('plus de temps que prévu')
    expect(pasAJour()).not.toBeNull()
    await clic(boutons().find((b) => /Appliquer cette taille/.test(b.textContent)))
    expect(compose).not.toHaveBeenCalled()
    expect(panneaux()).toBe('6')
    // « Réessayer » de la carte : pendant le calcul, toujours rien sur l'ancienne étude.
    await clic(carte())
    await clic(recalculer())
    expect(compose).not.toHaveBeenCalled()
    // La réponse fraîche applique le clic retenu, une seule fois, à la nouvelle taille.
    await solder(rend(10, 12))
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
  }, 90000)

  it.each([
    ['délai', DELAI],
    ['réseau', new Error('Network Error')],
    ['504', { response: { status: 504 } }],
    ['400', { response: { status: 400, data: { detail: 'valeur illisible' } } }],
  ])('A2 — ancienne taille puis %s : « Auto-remplir » ne la compose pas ; « Réessayer » remplit', async (_nom, erreur) => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    await retaper('5000')
    await clic(auto())
    await solder(echoue(erreur))
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('rien n’a été rempli')
    await clic(auto())
    expect(compose).not.toHaveBeenCalled()
    await clic(lien())
    await solder(rend(10, 12))
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(7.1)
  }, 90000)

  it('A2 — « Réessayer » de la carte puis « Auto-remplir » : le clic attend la nouvelle étude', async () => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    await retaper('5000')
    await solder(echoue(DELAI))
    await clic(carte())
    await clic(auto())
    expect(compose).not.toHaveBeenCalled()
    await solder(rend(10, 12))
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(7.1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
  }, 90000)

  it('A3 — lead sans taille : 2e clic après délai, puis « Réessayer » de la carte', async () => {
    const appels = []
    const vue = await monter(`/ventes/devis/nouveau?lead=${LEAD_E.id}`, { leads: [LEAD_E], avant: ({ ventesApi }) => {
      ventesApi.getConceptionLead.mockResolvedValue({ data: { ...exempleContrat('ventes', 'conception_lead'), lead: LEAD_E.id } })
      ventesApi.apercuConception.mockImplementation(() => new Promise((resolve, reject) => { appels.push({ resolve, reject }) }))
      ventesApi.composerDevis.mockResolvedValue({ data: exempleContrat('ventes', 'devis_composition', 'exemple') })
    } })
    const stable = () => attendreStable(vue.container, act)
    await stable()
    const clic = async (el) => { expect(el).toBeTruthy(); await act(async () => { fireEvent.click(el) }); await stable() }
    const solder = async (geste) => { await act(async () => { geste(appels.at(-1)) }); await stable() }
    await clic(auto())
    await solder(echoue(DELAI))
    await clic(auto())
    expect(texte()).not.toContain('Aucune taille')
    expect(texte()).toContain('rien n’a été rempli')
    await clic(carte())
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
    await clic(auto())
    expect(vue.ventesApi.composerDevis).toHaveBeenCalledTimes(1)
  }, 90000)

  it('A4 — changement de lead puis délai : la taille du lead précédent ne compose pas', async () => {
    const { clic, solder, compose } = await ouvrir()
    await solder(rend(6, 7))
    await taper(document.getElementById('gen-lead')?.parentElement?.querySelector('select'), String(LEAD_F.id))
    await clic(auto()) // pendant le calcul du lead F : le clic est retenu
    await solder(echoue(DELAI))
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('rien n’a été rempli')
  }, 90000)

  const reel = async (v) => { await taper(document.getElementById('gen-realbill'), v) }
  const appliquer = () => boutons().find((b) => /Appliquer cette taille/.test(b.textContent))
  const prixDeLigne = async () => {
    const champ = [...document.querySelectorAll('[data-line-key] input')].find((i) => Number(i.value) > 100)
    await taper(champ, String(Number(champ.value) + 6000))
  }

  it.each([
    ['« Facture réelle » tapée', () => reel('5000'), false],
    ['prix d’une ligne modifié', prixDeLigne, true],
  ])('C1 — calcul en panne puis %s : « Auto-remplir » compose la nouvelle étude, jamais l’ancienne taille', async (_nom, geste, avecLignes) => {
    const { clic, solder, retaper, compose, appels, stable } = await ouvrir()
    await solder(rend(6, 7))
    if (avecLignes) { await clic(auto()); await solder(rend(6, 7)); compose.mockClear() }
    await retaper('5000')
    await solder(echoue({ response: { status: 504 } }))
    await geste()
    await attendreStable(document.body, act)
    // Avec des lignes, l'aperçu est redemandé à leur composition : chaque appel reçoit sa réponse.
    for (let i = 0; i < 3; i += 1) { await act(async () => { appels.forEach(rend(10, 12)) }); await stable() }
    expect(panneaux()).toBe('10')
    await clic(auto())
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(7.1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
  }, 90000)

  it('C1 — après un délai, un autre champ modifié puis « Auto-remplir » PENDANT le calcul : le clic attend l’étude', async () => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    await retaper('5000')
    await solder(echoue(DELAI))
    await reel('5000')
    await attendreStable(document.body, act)
    await clic(auto())
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('Dimensionnement en cours')
    await solder(rend(10, 12))
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(7.1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
  }, 90000)

  it('C2 — la carte « Réessayer » réussit : le lien de la phrase d’échec remplit aussitôt', async () => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    await retaper('5000')
    await clic(auto())
    await solder(echoue(DELAI))
    await clic(carte())
    await solder(rend(10, 12))
    expect(compose).not.toHaveBeenCalled()
    await clic(lien())
    expect(texte()).not.toContain('Dimensionnement en cours')
    expect(texte()).not.toContain('rien n’a été rempli')
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(7.1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
  }, 90000)

  it('C3 — sans panne, « Recalculer » et « Appliquer » PENDANT le calcul ne composent rien', async () => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    await retaper('5000')
    await clic(recalculer())
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('Dimensionnement en cours de calcul')
    await clic(appliquer())
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('rien n’a été composé')
    await solder(rend(10, 12))
    expect(texte()).not.toContain('rien n’a été composé')
    await clic(recalculer())
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
  }, 90000)

  it('C3 — changement de lead, « Recalculer » PENDANT le calcul : la taille du lead précédent ne compose pas', async () => {
    const { clic, solder, compose } = await ouvrir()
    await solder(rend(6, 7))
    await taper(document.getElementById('gen-lead')?.parentElement?.querySelector('select'), String(LEAD_F.id))
    await attendreStable(document.body, act)
    await clic(recalculer())
    await clic(appliquer() || recalculer())
    expect(compose).not.toHaveBeenCalled()
    await solder(rend(3, 4))
    await clic(recalculer())
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(4)
  }, 90000)

  it('C4 — le moteur REFUSE la facture retapée : « Auto-remplir » ne compose pas l’ancienne taille', async () => {
    const { clic, solder, retaper, compose } = await ouvrir()
    await solder(rend(6, 7))
    await retaper('5000')
    await solder((a) => a.resolve({ data: { ...BASE, etat: 'refus', refus: { message: 'Dossier refuse', champ: 'ville' }, valeurs: null, blocs: null } }))
    await clic(auto())
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('rien n’a été rempli')
  }, 90000)

  // Taille et lignes d’un devis CRÉÉ : la composition factice rend autant de panneaux que demandé.
  const LEAD_N = { ...LEAD, id: 87, nom: 'Lead', prenom: 'N', facture_hiver: null, conso_mensuelle_kwh: null }
  const composeFidele = (compose) => compose.mockImplementation(async (corps) => {
    const ex = exempleContrat('ventes', 'devis_composition', 'exemple')
    return { data: { ...ex, lignes: ex.lignes.map((l) => (/panneau/i.test(l.designation)
      ? { ...l, quantite: Math.round(corps.kwc / 0.71) } : l)) } }
  })
  const champPanneaux = () => [...document.querySelectorAll('label')]
    .filter((l) => /Nombre de panneaux/.test(l.textContent))
    .map((l) => document.getElementById(l.htmlFor))[0]
  const choisir = async (id, stable) => { await choisirLead(id); await stable() }
  const creer = async (clic, vue) => {
    for (let i = 0; i < 3 && !vue.ventesApi.createDevisAtomic.mock.calls.length; i += 1) {
      await clic(boutons().find((b) => /Créer le devis/.test(b.textContent || '')))
    }
    return vue.ventesApi.createDevisAtomic.mock.calls[0]?.[0]
  }
  const panneauxEnvoyes = (devis) => devis.lignes.filter((l) => /panneau/i.test(l.designation))
    .map((l) => Number(l.quantite))

  it('H1 — « Facture réelle » seule : le champ prend la taille conseillée, le devis est créé à cette taille', async () => {
    const { clic, solder, compose, stable, vue } = await ouvrir()
    composeFidele(compose)
    await solder(rend(6, 7))
    await reel('5000')
    await stable()
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
    await clic(auto())
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(7.1)
    expect(compose.mock.calls[0][0].dimensionnement_avec.nb_panneaux).toBe(12)
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([10])
  }, 90000)

  it('H1 — « Facture réelle » effacée : la taille de la facture du lead revient', async () => {
    const { solder, stable } = await ouvrir()
    await solder(rend(6, 7))
    await reel('5000')
    await stable()
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
    await reel('')
    await stable()
    await solder(rend(6, 7))
    expect(panneaux()).toBe('6')
  }, 90000)

  it('H1 — 13 panneaux tapés puis « Facture réelle » : l’étude répond 10, le champ reste à 13', async () => {
    const { solder, stable } = await ouvrir()
    await solder(rend(6, 7))
    await taper(champPanneaux(), '13')
    await reel('5000')
    await stable()
    await solder(rend(10, 12))
    expect(panneaux()).toBe('13')
  }, 90000)

  it('H1 — 12 mois tapés à la main : le champ prend aussi la taille conseillée', async () => {
    const { solder, stable } = await ouvrir()
    await solder(rend(6, 7))
    for (const champ of document.querySelectorAll('.gen-monthly-grid input')) await taper(champ, '5000')
    await stable()
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
  }, 90000)

  it('H1 — 12 mois tapés puis « Estimer 12 mois » : le champ suit le conseil, le devis est créé à cette taille', async () => {
    const { clic, solder, compose, stable, vue } = await ouvrir()
    composeFidele(compose)
    await solder(rend(6, 7))
    for (const champ of document.querySelectorAll('.gen-monthly-grid input')) await taper(champ, '5000')
    await stable()
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
    await clic(boutons().find((b) => b.textContent.includes('Estimer 12 mois')))
    await solder(rend(6, 7))
    expect(panneaux()).toBe('6')
    await clic(auto())
    await solder(rend(6, 7))
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([6])
  }, 90000)

  it('lead sans facture : « Facture Hiver » tapée puis EFFACÉE revient à la taille du lead, sans les mois dérivés', async () => {
    const { clic, solder, retaper, compose, vue } = await ouvrir(LEAD_N, [])
    composeFidele(compose)
    await solder(rend(3, 3))
    await retaper('5000')
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
    await retaper('')
    expect(panneaux()).toBe('')
    expect(mois()).toEqual(DEFAULT_MONTHLY_BILLS)
    await solder(rend(3, 3))
    expect(panneaux()).toBe('3')
    await clic(auto())
    await solder(rend(3, 3))
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([3])
  }, 90000)

  it('H2 — lead A puis lead B sans facture : jamais la taille de A, B composé à la sienne', async () => {
    const { clic, solder, compose, stable, vue } = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(compose)
    await solder(rend(6, 7))
    await choisir(LEAD_N.id, stable)
    expect(panneaux()).toBe('')
    await clic(auto())
    expect(compose).not.toHaveBeenCalled()
    expect(texte()).toContain('Dimensionnement en cours')
    await solder(rend(3, 3))
    expect(panneaux()).toBe('3')
    expect(compose).toHaveBeenCalledTimes(1)
    expect(compose.mock.calls[0][0].kwc).toBe(2.13)
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([3])
  }, 90000)

  it('H2 — l’étude de B en panne : le champ reste vide et « Auto-remplir » refuse', async () => {
    const { clic, solder, compose, stable } = await ouvrir(LEAD_E, [LEAD_N])
    await solder(rend(6, 7))
    await choisir(LEAD_N.id, stable)
    await solder(echoue(DELAI))
    await clic(auto())
    expect(panneaux()).toBe('')
    expect(compose).not.toHaveBeenCalled()
  }, 90000)

  it('H2 — taille de A « appliquée » depuis l’étude : elle ne suit pas vers B', async () => {
    const { clic, solder, stable, appels } = await ouvrir(LEAD_E, [LEAD_N])
    await solder(rend(6, 7))
    await clic(appliquer())
    await solder(rend(6, 7))
    await choisir(LEAD_N.id, stable)
    for (let n = 0; n < 3; n += 1) { await act(async () => { appels.forEach(rend(3, 3)) }); await stable() }
    expect(panneaux()).toBe('3')
  }, 90000)

  it('H2 — taille TAPÉE par le vendeur : gardée au changement de lead', async () => {
    const { solder, stable } = await ouvrir(LEAD_E, [LEAD_N])
    await solder(rend(6, 7))
    await taper(champPanneaux(), '13')
    await choisir(LEAD_N.id, stable)
    await solder(rend(3, 3))
    expect(panneaux()).toBe('13')
  }, 90000)

  it('A composé puis lead B : « Créer » n’enregistre pas pour B les lignes de A', async () => {
    const { clic, solder, compose, stable, vue } = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(compose)
    await solder(rend(6, 7))
    await clic(auto())
    await solder(rend(6, 7))
    await choisir(LEAD_N.id, stable)
    await solder(rend(3, 3))
    expect(await creer(clic, vue)).toBeUndefined()
  }, 90000)

  it('lead B : la table repart sans le panneau composé pour A', async () => {
    const { clic, solder, compose, stable } = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(compose)
    const designations = () => [...document.querySelectorAll('[data-line-key] input')].map((i) => i.value)
    await solder(rend(6, 7))
    await clic(auto())
    await solder(rend(6, 7))
    expect(designations().join('|')).toMatch(/Panneau Canadien/)
    await choisir(LEAD_N.id, stable)
    expect(designations().join('|')).not.toMatch(/Panneau Canadien/)
  }, 90000)

  const echanger = async (clic, avant, option) => {
    const ligne = [...document.querySelectorAll('[data-line-key]')]
      .find((r) => [...r.querySelectorAll('input')].some((i) => avant.test(i.value)))
    await clic(ligne.querySelector('[role="combobox"]') || [...ligne.querySelectorAll('button')].find((b) => /Produit/.test(b.textContent)))
    await clic([...document.querySelectorAll('[role="option"]')].find((o) => option.test(o.textContent)))
  }

  it('A composé, panneau et onduleur ÉCHANGÉS, puis lead B : aucune quantité de A ne passe sur B', async () => {
    const { clic, solder, compose, stable, vue } = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(compose)
    await solder(rend(6, 7))
    await clic(auto())
    await solder(rend(6, 7))
    await echanger(clic, /^Panneau/, /Panneau Canadien Solar 715W/)
    await echanger(clic, /^Onduleur réseau/, /Onduleur réseau 5kW/)
    await choisir(LEAD_N.id, stable)
    await solder(rend(3, 3))
    expect(await creer(clic, vue)).toBeUndefined()
    await clic(auto())
    await solder(rend(3, 3))
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([3])
  }, 90000)

  it('A composé, ÉCHANGÉ, brouillon repris, puis lead B : aucune quantité de A ne passe sur B', async () => {
    const avant = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(avant.compose)
    await avant.solder(rend(6, 7))
    await avant.clic(auto())
    await avant.solder(rend(6, 7))
    await echanger(avant.clic, /^Panneau/, /Panneau Canadien Solar 715W/)
    await echanger(avant.clic, /^Onduleur réseau/, /Onduleur réseau 5kW/)
    const cle = `taqinor:draft:devis:lead:${LEAD_E.id}`
    await waitFor(() => expect(localStorage.getItem(cle)).toMatch(/Canadien Solar 715W/), { timeout: 5000 })
    const garde = localStorage.getItem(cle)
    avant.vue.unmount()
    // La clé lue au montage est « devis:new » : c’est là que le brouillon est proposé.
    localStorage.removeItem(cle)
    localStorage.setItem('taqinor:draft:devis:new', garde)
    const { clic, solder, compose, stable, vue } = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(compose)
    const panneauxAffiches = () => [...document.querySelectorAll('[data-line-key] input')].map((x) => x.value).join('|')
    await clic(boutons().find((b) => /Reprendre le brouillon/.test(b.textContent)))
    expect(panneauxAffiches()).toMatch(/Panneau Canadien/)
    await choisir(LEAD_N.id, stable)
    expect(panneauxAffiches()).not.toMatch(/Panneau Canadien/)
    await solder(rend(3, 3))
    await clic(auto())
    await solder(rend(3, 3))
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([3])
  }, 90000)

  it('A composé puis lignes AJOUTÉES à la main : elles suivent le vendeur sur B', async () => {
    const { clic, solder, compose, stable } = await ouvrir(LEAD_E, [LEAD_N])
    composeFidele(compose)
    await solder(rend(6, 7))
    await clic(auto())
    await solder(rend(6, 7))
    const rangs = () => [...document.querySelectorAll('[data-line-key]')]
    const ajouts = []
    for (const option of [/Smart Meter/, /Onduleur réseau 5kW/, /Batterie lithium/, /Panneau Canadien/]) {
      await clic(boutons().find((b) => /Ajouter ligne/.test(b.textContent)))
      const cle = rangs().at(-1).getAttribute('data-line-key')
      const ligne = () => document.querySelector(`[data-line-key="${cle}"]`)
      await clic(ligne().querySelector('[role="combobox"]') || [...ligne().querySelectorAll('button')].find((b) => /Produit/.test(b.textContent)))
      await clic([...document.querySelectorAll('[role="option"]')].find((o) => option.test(o.textContent)))
      ajouts.push(cle)
    }
    await choisir(LEAD_N.id, stable)
    const restantes = rangs().map((r) => r.getAttribute('data-line-key'))
    expect(ajouts.filter((c) => !restantes.includes(c))).toEqual([])
  }, 90000)

  it('lead sans facture : « Facture réelle » tapée puis EFFACÉE ne laisse pas la taille de l’étude périmée', async () => {
    const { clic, solder, compose, stable, vue } = await ouvrir(LEAD_N, [])
    composeFidele(compose)
    await solder(rend(3, 3))
    await reel('5000')
    await stable()
    await solder(rend(10, 12))
    expect(panneaux()).toBe('10')
    await reel('')
    await stable()
    expect(panneaux()).toBe('')
    await solder(rend(3, 3))
    expect(panneaux()).toBe('3')
    await clic(auto())
    await solder(rend(3, 3))
    expect(panneauxEnvoyes(await creer(clic, vue))).toEqual([3])
  }, 90000)

  it.each([
    ['un seul des 12 mois tapé', () => taper(document.querySelector('.gen-monthly-grid input'), '5000')],
    ['« Facture réelle » tapée puis effacée', async () => { await reel('5'); await reel('') }],
  ])('sans lead, %s : aucun appel moteur, « Auto-remplir » dit « Aucune taille »', async (_nom, geste) => {
    const vue = await monter('/ventes/devis/nouveau')
    await attendreStable(vue.container, act)
    await geste()
    await attendreStable(vue.container, act)
    await act(async () => { fireEvent.click(auto()) })
    await attendreStable(vue.container, act)
    expect(vue.ventesApi.apercuConception).not.toHaveBeenCalled()
    expect(texte()).not.toContain('Dimensionnement en cours')
    expect(texte()).toContain('Aucune taille')
  }, 90000)

  it.each([
    ['changer le distributeur', () => taper(document.getElementById('gen-distributeur').parentElement.querySelector('select'), 'lydec')],
    ['cliquer « Estimer 12 mois »', async () => {
      await act(async () => { fireEvent.click(boutons().find((b) => b.textContent.includes('Estimer 12 mois'))) })
    }],
    ['vider un mois', () => taper(document.querySelector('.gen-monthly-grid input'), '')],
  ])('édition d’un devis à 8 panneaux : %s laisse le champ à 8', async (_nom, geste) => {
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_ETUDE_HORAIRE.id}`, { devis: DEVIS_ETUDE_HORAIRE, avant: ({ ventesApi }) => {
      // Le moteur servirait 6 panneaux : l'édition en tient 8.
      ventesApi.apercuConception.mockResolvedValue(reponse(6, 7))
    } })
    await attendreStable(vue.container, act)
    expect(champPanneaux().value).toBe('8')
    await geste()
    await attendreStable(vue.container, act)
    expect(champPanneaux().value).toBe('8')
  }, 90000)

  it.each([
    ['« Facture réelle » tapée, réponse reçue, puis effacée', () => reel('5000'), () => reel('')],
    ['un mois tapé puis effacé', () => taper(document.querySelector('.gen-monthly-grid input'), '5000'),
      () => taper(document.querySelector('.gen-monthly-grid input'), '')],
  ])('édition : %s, « Auto-remplir » → les lignes restent à 8', async (_nom, tape, efface) => {
    let taille = [6, 7]
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_ETUDE_HORAIRE.id}`, { devis: DEVIS_ETUDE_HORAIRE, avant: ({ ventesApi }) => {
      ventesApi.apercuConception.mockImplementation(async () => reponse(...taille))
    } })
    composeFidele(vue.ventesApi.composerDevis)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const clic = async (el) => { await act(async () => { fireEvent.click(el) }); await attendreStable(vue.container, act) }
    await attendreStable(vue.container, act)
    taille = [10, 12]
    await tape()
    await attendreStable(vue.container, act)
    taille = [6, 7]
    await efface()
    await attendreStable(vue.container, act)
    await clic(auto())
    const dialogue = document.querySelector('[role="alertdialog"]')
    if (dialogue) await clic([...dialogue.querySelectorAll('button')].at(-1))
    expect(champPanneaux().value).toBe('8')
    await clic(boutons().find((b) => /Enregistrer les modifications/.test(b.textContent)))
    const lignes = vue.ventesApi.replaceLignesDevis.mock.calls[0]?.[1]
    expect(panneauxEnvoyes({ lignes })).toEqual([8])
  }, 90000)

  it('édition : facture réelle tapée, étude hors délai → « Auto-remplir » ne compose pas sur l’étude pas à jour', async () => {
    let panne = false
    const vue = await monter(`/ventes/devis/nouveau?edit=${DEVIS_ETUDE_HORAIRE.id}`, { devis: DEVIS_ETUDE_HORAIRE, avant: ({ ventesApi }) => {
      ventesApi.apercuConception.mockImplementation(async () => { if (panne) throw DELAI; return reponse(6, 7) })
    } })
    composeFidele(vue.ventesApi.composerDevis)
    await attendreStable(vue.container, act)
    panne = true
    await reel('5000')
    await attendreStable(vue.container, act)
    await act(async () => { fireEvent.click(auto()) })
    await attendreStable(vue.container, act)
    expect(vue.ventesApi.composerDevis).not.toHaveBeenCalled()
    expect(texte()).toContain('rien n’a été rempli')
    expect(champPanneaux().value).toBe('8')
  }, 90000)
})
