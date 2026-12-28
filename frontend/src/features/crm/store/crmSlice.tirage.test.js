// Nouveau fichier car : les cas écrits à la main vérifient chacun UN ordre des réponses ; ici des séquences
// tirées au hasard parcourent les autres, sur le vrai magasin et un faux serveur qui tient l'état des leads.
import { describe, it, expect, vi } from 'vitest'
import { setImmediate as auTourSuivant } from 'node:timers'
import { env } from 'node:process'
import { configureStore } from '@reduxjs/toolkit'
import reducer, {
  fetchLeads, updateLead, createLead, archiveLead, restoreLead, deleteLead,
  leadStagePatched, leadPatchedFromServer, leadsRetires, ecrireLeads, relireLeads, relireListe,
  creerLeadPuisRelire,
} from './crmSlice'
import crmApi from '../../../api/crmApi'
import { PIPELINE_STAGES } from '../stages'

vi.mock('../../../api/crmApi', () => ({
  default: Object.fromEntries(['getLeads', 'getLead', 'updateLead', 'createLead', 'archiverLead', 'restaurerLead',
    'deleteLead', 'bulkLeads', 'mergeLeads'].map((nom) => [nom, vi.fn()])),
}))

const SEQUENCES = Number(env.TIRAGE_SEQUENCES ?? 1000)
const DEPART = Number(env.TIRAGE_DEPART ?? 1)
const VUES = [undefined, { archived: 'only' }, { archived: 'all' }]
const PAR_PAGE = 3

// Tirage reproductible : la même graine rejoue la même séquence.
function hasard(graine) {
  let a = graine
  const tirer = () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { chance: (p) => tirer() < p, parmi: (liste) => liste[Math.floor(tirer() * liste.length)] }
}

/* Chaque requête vit en deux temps, tirés séparément : le serveur la TRAITE
   (lit ou écrit son état), puis sa réponse est LIVRÉE. Toutes les courses
   entre écritures et lectures sont donc possibles. */
function fauxServeur(des, pannes) {
  const leads = new Map()
  let suivant = 1
  const enRoute = []
  const erreur = (status, data) => Object.assign(new Error(`code ${status}`), { response: { status, data } })
  const copie = (id) => {
    if (!leads.has(id)) throw erreur(404, { detail: 'Introuvable.' })
    return structuredClone(leads.get(id))
  }
  const changer = (id, plus) => { leads.set(id, { ...copie(id), ...plus }); return copie(id) }
  const creer = (plus) => {
    const id = suivant++
    leads.set(id, {
      id, nom: `Essai ${id}`, stage: PIPELINE_STAGES[0], is_archived: false, devis: [id * 1000],
      date_creation: new Date(Date.UTC(2026, 0, id)).toISOString(), ...plus,
    })
    return copie(id)
  }
  const dansVue = (vue) => [...leads.values()].sort((a, b) => b.id - a.id)
    .filter((l) => vue === 'all' || l.is_archived === (vue === 'only')).map((l) => structuredClone(l))
  const requete = (traiter, signal) => new Promise((resolve, reject) => {
    const r = { traiter, resolve, reject }
    enRoute.push(r)
    signal?.addEventListener('abort', () => {
      if (enRoute.includes(r)) enRoute.splice(enRoute.indexOf(r), 1)
      reject(Object.assign(new Error('annulée'), { name: 'CanceledError', code: 'ERR_CANCELED' }))
    })
  })
  const lecture = (lire, signal) => requete(() => {
    if (pannes && des.chance(0.05)) throw erreur(des.parmi([403, 500]))
    return lire()
  }, signal)
  // Écriture acceptée, refusée (rien ne change) ou appliquée sans que la réponse arrive.
  const ecriture = (ecrire) => requete(() => {
    if (des.chance(0.2)) throw erreur(des.parmi([400, 403, 409, 500]), { detail: 'Refus.' })
    const data = ecrire()
    if (des.chance(0.1)) throw new Error('délai dépassé')
    return data
  })
  const fusionner = (garde, absorbes) => {
    const devis = [garde, ...absorbes].flatMap((id) => copie(id).devis)
    absorbes.forEach((id) => changer(id, { is_archived: true, devis: [] }))
    return changer(garde, { devis })
  }
  const enMasse = ({ ids, action, stage }) => {
    const skipped = ids.filter((id) => !leads.has(id) || des.chance(0.2))
    ids.filter((id) => !skipped.includes(id)).forEach((id) => {
      if (action === 'delete') leads.delete(id)
      else changer(id, action === 'set_stage' ? { stage } : { is_archived: action === 'archive' })
    })
    return { skipped: skipped.map((id) => ({ id })) }
  }
  crmApi.getLead.mockImplementation((id) => lecture(() => copie(id)))
  crmApi.getLeads.mockImplementation(({ archived, page }, { signal }) => lecture(() => {
    const tous = dansVue(archived)
    if (page > 1 && (page - 1) * PAR_PAGE >= tous.length) throw erreur(404)
    return { count: tous.length, results: tous.slice((page - 1) * PAR_PAGE, page * PAR_PAGE) }
  }, signal))
  crmApi.updateLead.mockImplementation((id, data) => ecriture(() => changer(id, data)))
  crmApi.createLead.mockImplementation((data) => ecriture(() => creer(data)))
  crmApi.archiverLead.mockImplementation((id) => ecriture(() => changer(id, { is_archived: true })))
  crmApi.restaurerLead.mockImplementation((id) => ecriture(() => changer(id, { is_archived: false })))
  crmApi.deleteLead.mockImplementation((id) => ecriture(() => { copie(id); leads.delete(id); return {} }))
  crmApi.bulkLeads.mockImplementation((charge) => ecriture(() => enMasse(charge)))
  crmApi.mergeLeads.mockImplementation((garde, absorbes) => ecriture(() => fusionner(garde, absorbes)))
  const avancer = () => {
    const r = des.parmi(enRoute)
    if (r.traiter) {
      try { r.data = r.traiter() } catch (e) { r.echec = e }
      r.traiter = null
      return
    }
    enRoute.splice(enRoute.indexOf(r), 1)
    if (r.echec) r.reject(r.echec)
    else r.resolve({ data: r.data })
  }
  return { creer, dansVue, enRoute, avancer }
}

const respirer = () => new Promise((resolve) => { auTourSuivant(resolve) })

/* Les gestes, avec les appels au magasin que font les écrans. */
function gestes(store, des) {
  const { dispatch } = store
  const affiches = () => store.getState().crm.leads
  const relire = (id) => dispatch(relireLeads([id]))
  let listeEnCours = null
  const tableau = {
    changerDeVue: () => {
      if (des.chance(0.7)) listeEnCours?.abort()
      listeEnCours = dispatch(fetchLeads(des.parmi(VUES)))
    },
    etapeAuKanban: async ({ id, stage }) => {
      const vers = des.parmi(PIPELINE_STAGES)
      dispatch(leadStagePatched({ id, stage: vers }))
      try { await dispatch(updateLead({ id, data: { stage: vers } })).unwrap() } catch {
        dispatch(leadStagePatched({ id, stage }))
        relire(id)
      }
    },
    etapeAuTableau: ({ id }) => dispatch(updateLead({ id, data: { stage: des.parmi(PIPELINE_STAGES) } })),
    ficheEnregistree: async ({ id }) => {
      try {
        const { data } = await crmApi.updateLead(id, { stage: des.parmi(PIPELINE_STAGES) })
        dispatch(leadPatchedFromServer(data))
      } catch { /* refusée : relue aussi */ }
      relire(id)
    },
    archiver: ({ id }) => dispatch(archiveLead(id)),
    restaurer: ({ id }) => dispatch(restoreLead(id)),
    supprimer: ({ id }) => dispatch(deleteLead(id)),
    creer: () => dispatch(createLead({ nom: 'Nouveau' })).then(() => dispatch(relireListe())),
    saisieExpress: () => dispatch(creerLeadPuisRelire({ nom: 'Express' })).catch(() => {}),
    fusionner: async ({ id }) => {
      const autre = affiches().find((l) => l.id !== id)
      if (!autre) return
      try { await crmApi.mergeLeads(id, [autre.id]) } catch { /* refusée : relue aussi */ }
      dispatch(relireListe())
    },
    enMasse: async () => {
      const ids = affiches().filter(() => des.chance(0.5)).map((l) => l.id)
      if (!ids.length) return
      const action = des.parmi(['set_stage', 'archive', 'unarchive', 'delete'])
      await dispatch(ecrireLeads(ids, () => crmApi.bulkLeads({ ids, action, stage: des.parmi(PIPELINE_STAGES) }), {
        deplace: action !== 'set_stage',
        aRelire: ({ data }) => {
          if (action !== 'delete') return ids
          const sautes = data.skipped.map((s) => s.id)
          dispatch(leadsRetires(ids.filter((id) => !sautes.includes(id))))
          return sautes
        },
      })).catch(() => {})
    },
  }
  return () => {
    const nom = des.parmi(Object.keys(tableau))
    const lead = des.parmi(affiches())
    if (!lead && !['changerDeVue', 'creer', 'saisieExpress'].includes(nom)) return null
    tableau[nom](lead)
    return `${nom}${lead ? ` ${lead.id}` : ''}`
  }
}

async function jouer(graine, pannes) {
  const des = hasard(graine)
  const serveur = fauxServeur(des, pannes)
  for (let i = 0; i < 8; i += 1) serveur.creer({ is_archived: des.chance(0.3), stage: des.parmi(PIPELINE_STAGES) })
  const store = configureStore({ reducer: { crm: reducer }, middleware: (m) => m({ serializableCheck: false, immutableCheck: false }) })
  const geste = gestes(store, des)
  const journal = []
  store.dispatch(fetchLeads(des.parmi(VUES)))
  let restants = 8
  while (restants > 0 || serveur.enRoute.length) {
    if (restants > 0 && (des.chance(0.25) || !serveur.enRoute.length)) {
      restants -= 1
      journal.push(geste())
    } else serveur.avancer()
    await respirer()
  }
  const etat = store.getState().crm
  return { etat, attendus: serveur.dansVue(JSON.parse(etat.fetchLeadsParams).archived), journal: journal.filter(Boolean) }
}

describe('lignes de la liste des leads : séquences tirées au hasard', () => {
  it(`${SEQUENCES} séquences : à la fin, chaque ligne et la liste sont celles du serveur`, async () => {
    const fausses = []
    let gestesJoues = 0
    for (let graine = DEPART; graine < DEPART + SEQUENCES; graine += 1) {
      const { etat, attendus, journal } = await jouer(graine, false)
      gestesJoues += journal.length
      const vus = etat.leads
      const juste = !etat.leadsError && !etat.leadsLoading && !etat.fetchLeadsInFlight
        && Object.keys(etat.leadsNonRelus).length === 0 && JSON.stringify(trier(vus)) === JSON.stringify(trier(attendus))
      if (!juste) fausses.push({ graine, journal, vus: resume(vus), attendus: resume(attendus), erreur: etat.leadsError })
    }
    expect({ total: fausses.length, exemples: fausses.slice(0, 3) }).toEqual({ total: 0, exemples: [] })
    expect(gestesJoues).toBeGreaterThan(SEQUENCES * 4)
  }, 240000)

  it(`${SEQUENCES} séquences avec des lectures en panne : une ligne fausse n'est jamais montrée sans « pas à jour »`, async () => {
    const fausses = []
    let signalees = 0
    for (let graine = DEPART; graine < DEPART + SEQUENCES; graine += 1) {
      const { etat, attendus, journal } = await jouer(graine, true)
      if (etat.leadsError || Object.keys(etat.leadsNonRelus).length) signalees += 1
      else if (JSON.stringify(trier(etat.leads)) !== JSON.stringify(trier(attendus))) {
        fausses.push({ graine, journal, vus: resume(etat.leads), attendus: resume(attendus) })
      }
    }
    expect({ total: fausses.length, exemples: fausses.slice(0, 3) }).toEqual({ total: 0, exemples: [] })
    expect(signalees).toBeGreaterThan(0)
  }, 240000)
})

function trier(liste) {
  return [...liste].sort((a, b) => a.id - b.id).map((l) => Object.entries(l).sort(([a], [b]) => a.localeCompare(b)))
}
function resume(liste) {
  return liste.map((l) => `${l.id}:${l.stage}${l.is_archived ? ':archivé' : ''}:${l.devis?.length}`).join(' ')
}
