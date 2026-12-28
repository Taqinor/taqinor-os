// AGNR17 — les factures repartent d'un état VIDE à chaque changement de lead,
// et aucun pré-remplissage (lead, profil de site, frappe hiver/été)
// n'écrase une facture TAPÉE ou STOCKÉE sans geste. Écran RÉEL monté, serveur
// factice aux formes réelles ; assertions sur les champs affichés.
//
// Run : npx vitest run src/pages/ventes/DevisGenerator.agnrFacturesLead.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { cycleEcran } from '../../test/cycleEcran'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'

import { DATE_FIGEE, LEAD, CLIENT, monter, attendreStable, autoRemplirAvecPanneaux, DEVIS_ENVOYE_LES_DEUX, DEVIS_REGISTRE } from './DevisGeneratorGoldenHarnais'
import { DEFAULT_MONTHLY_BILLS } from '../../features/ventes/solar'
import { exempleContrat } from '../../test/fixtures/contractSamples'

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
  await act(async () => { fireEvent.click(document.getElementById('gen-lead')) })
  const nom = id === LEAD_A.id ? 'Alami A' : 'Bennis B'
  const option = await screen.findByRole('option', { name: new RegExp(nom) })
  await act(async () => { fireEvent.click(option) })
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
