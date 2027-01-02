import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import {
  PARCOURS, typeEtape, reponsesDeLEtape, reponseComplete, estTache, estTacheSansAppel,
  familleCanal, gestes, organiserReponses, raisonsDuSegment, gesteVisible,
  proposerDarija, confirmationMessageExigee, CONTEXTES_MASQUANTS,
  groupeDeLaTable, FREINS_DECISION, AIDE_FREIN_DECISION, REFUS_FREIN_DECISION,
} from './parcours'
import { LEXIQUE, MOTS_INTERDITS, emploieMotInterdit } from './lexique'
import PHRASES from './suite_phrases.json'
import RelanceEtapeRow from './RelanceEtapeRow'

/* SUIVI-PARCOURS (30/09/2026) — L'ÉCRAN EST LA TABLE.
   La garde de parcours du serveur (`apps/crm/tests_parcours_suivi.py`) rejoue
   chaque réponse de `parcours_suivi.json` par l'API réelle ; ce test-ci
   prouve que l'écran propose EXACTEMENT ces réponses, avec ces libellés, sur
   la bonne touche — jamais une liste écrite à part. Si les deux gardes sont
   vertes, le guide PDF (généré depuis la même table) dit la vérité. */

vi.mock('../../../api/crmApi', () => ({
  default: {
    getAssignableUsers: vi.fn(() => Promise.resolve({ data: [] })),
    getMotifsPerte: vi.fn(() => Promise.resolve({ data: [] })),
    getPanneauAppel: vi.fn(() => Promise.reject(new Error('indisponible'))),
    getRelanceEtapeMessage: vi.fn(() => Promise.resolve({ data: { message: 'x', langue: 'fr' } })),
  },
}))
vi.mock('../../../lib/toast', () => ({ toastInfo: vi.fn(), toastSuccess: vi.fn() }))

afterEach(() => { cleanup(); vi.clearAllMocks() })

const TOUCHE = exempleContrat('crm', 'relance_etape_v2').results[0]
const [, DECIDER] = exempleContrat('crm', 'relance_etape_v2', 'exemple_generique').results
const DEBRIEF = exempleContrat('crm', 'relance_etape_v2', 'exemple_debrief_visite').results[0]

/** Une touche REPRÉSENTATIVE de chaque type de la table (clé, libellé,
 *  cadence et canal lus dans `reconnaissance`). */
function toucheDuType(type) {
  const r = type.reconnaissance || {}
  const base = { ...TOUCHE, statut: 'a_faire', overdue: false, suites: {} }
  if (r.cles?.length) {
    const cadence = type.famille === 'Visite technique' ? 'apres_devis' : 'generique'
    const canal = type.id === 'confirmation' || type.id === 'message_creneau' ? 'whatsapp' : 'appel'
    return { ...base, cle: r.cles[0], libelle: r.libelles?.[0] ?? type.nom, cadence, canal }
  }
  if (r.libelles?.length) {
    return { ...base, cle: '', libelle: r.libelles[0], cadence: 'generique', canal: 'appel' }
  }
  return {
    ...base, cle: '', libelle: type.nom, cadence: r.cadences[0],
    canal: r.canaux ? r.canaux[0] : 'appel',
  }
}

function noop() {}

describe('parcours.js — la table est saine', () => {
  it('chaque réponse a un modèle, un libellé, un effet et une suite ; aucun libellé en double par étape', () => {
    for (const type of PARCOURS.etapes) {
      const labels = new Set()
      for (const entree of type.reponses) {
        expect(PARCOURS.modeles, `${type.id}/${entree.modele}`).toHaveProperty(entree.modele)
        const r = { ...PARCOURS.modeles[entree.modele], ...entree }
        expect(r.label, `${type.id}/${entree.modele}`).toBeTruthy()
        expect(r.effet, `${type.id}/${entree.modele}`).toBeTruthy()
        expect(r.suite?.type, `${type.id}/${entree.modele}`).toBeTruthy()
        expect(PARCOURS.legende_suite, `${type.id}/${entree.modele} suite.type`).toHaveProperty(r.suite.type)
        expect(labels.has(r.label), `${type.id} doublon « ${r.label} »`).toBe(false)
        labels.add(r.label)
        // Une réponse envoie UNE chose au serveur (une issue OU une clé de
        // réponse) ; un geste de planification peut l'accompagner (« Visite
        // acceptée » : la modale d'abord, l'issue si la date n'est pas fixée)
        // ou la remplacer (« la date est calée », « reportée »).
        const envois = ['outcome', 'reponse'].filter((k) => r[k] !== undefined)
        expect(envois.length === 1 || (envois.length === 0 && Boolean(r.geste)),
          `${type.id}/${entree.modele} envoi`).toBe(true)
      }
      // Les réponses d'APPEL (id ou objet) : un modèle connu ; décrites → une suite légendée.
      for (const entree of type.reponses_appel || []) {
        const r = reponseComplete(typeof entree === 'string' ? { modele: entree } : entree)
        expect(PARCOURS.modeles, `${type.id}/appel/${r.id}`).toHaveProperty(r.id)
        if (typeof entree !== 'string') {
          expect(r.effet, `${type.id}/appel/${r.id}`).toBeTruthy()
          expect(PARCOURS.legende_suite, `${type.id}/appel/${r.id}`).toHaveProperty(r.suite.type)
        }
      }
    }
  })

  it('groupes et « Autre réponse » : déclarés UNE fois dans la table, jamais ailleurs', () => {
    expect(Object.keys(PARCOURS.groupes)).toEqual(['pas_joint', 'plus_tard'])
    expect(PARCOURS.groupes.pas_joint).toMatchObject({ label: 'Pas joint', titre: 'Précision (facultatif)' })
    expect(PARCOURS.groupes.plus_tard.label).toBe('Plus tard…')
    expect(PARCOURS.autre_reponse.label).toBe('Autre réponse')
    const parGroupe = {}
    const autres = []
    for (const [id, modele] of Object.entries(PARCOURS.modeles)) {
      if (modele.groupe) {
        expect(PARCOURS.groupes, `${id}.groupe`).toHaveProperty(modele.groupe)
        if (!parGroupe[modele.groupe]) parGroupe[modele.groupe] = []
        parGroupe[modele.groupe].push(id)
      }
      if (modele.rang) {
        expect(modele.rang, `${id}.rang`).toBe('autre')
        autres.push(id)
      }
      // Jamais à la fois dans un groupe ET derrière « Autre réponse ».
      expect(Boolean(modele.groupe && modele.rang), id).toBe(false)
    }
    expect(parGroupe.pas_joint).toEqual([
      'pas_de_reponse', 'sans_reponse', 'repondeur', 'occupe', 'numero_invalide', 'bloque'])
    expect(parGroupe.plus_tard).toEqual(['rappel', 'plus_tard', 'attente_accord'])
    expect(autres).toEqual([
      'ne_plus_contacter', 'question_prix', 'devis_modifie', 'decision_famille', 'decision_proprietaire'])
  })

  it('17/11/2026 — chaque contexte cité (`masquee_si`, `variantes_contexte`) existe dans CONTEXTES_MASQUANTS', () => {
    // Une faute de frappe était ignorée sans bruit : la réponse ne se masquait jamais.
    const cites = []
    const lire = (objet, ou) => {
      if (objet.masquee_si !== undefined) cites.push([ou, objet.masquee_si])
      for (const c of Object.keys(objet.variantes_contexte || {})) cites.push([`${ou} (variante)`, c])
    }
    for (const [id, modele] of Object.entries(PARCOURS.modeles)) lire(modele, `modèle ${id}`)
    for (const type of PARCOURS.etapes) {
      for (const entree of [...type.reponses, ...(type.reponses_appel || [])]) {
        if (typeof entree !== 'string') lire(entree, `${type.id}/${entree.modele}`)
      }
    }
    expect(cites.length).toBeGreaterThan(0) // anti-faux-vert : la table en cite
    for (const [ou, contexte] of cites) {
      expect(typeof CONTEXTES_MASQUANTS[contexte], `${ou} : contexte « ${contexte} » inconnu`).toBe('function')
    }
    // Et chaque contexte connu sert au moins une fois (aucun prédicat mort).
    const servis = new Set(cites.map(([, c]) => c))
    for (const contexte of Object.keys(CONTEXTES_MASQUANTS)) {
      expect(servis.has(contexte), `contexte « ${contexte} » jamais cité par la table`).toBe(true)
    }
  })

  it('un seul libellé « Pas de réponse » pour pas_de_reponse ET sans_reponse (même issue serveur)', () => {
    expect(PARCOURS.modeles.pas_de_reponse.label).toBe('Pas de réponse')
    expect(PARCOURS.modeles.sans_reponse.label).toBe('Pas de réponse')
    expect(PARCOURS.modeles.pas_de_reponse.outcome).toBe('non_joint')
    expect(PARCOURS.modeles.sans_reponse.outcome).toBe('non_joint')
  })

  it('chaque raison d’attente déclare les segments où elle vaut', () => {
    const segments = new Set(['residentiel', 'agricole', 'commercial', 'industriel'])
    const raisons = PARCOURS.modeles.attente_accord.raisons
    for (const r of raisons) {
      expect(r.segments?.length, r.valeur).toBeGreaterThan(0)
      for (const s of r.segments) expect(segments.has(s), `${r.valeur}/${s}`).toBe(true)
    }
    const de = (valeur) => raisons.find((r) => r.valeur === valeur).segments
    for (const v of ['direction', 'bailleur_murs', 'budget_exercice', 'consultation']) {
      expect(de(v), v).toEqual(['commercial', 'industriel'])
    }
    expect(de('administration')).toEqual(['agricole', 'commercial', 'industriel'])
    expect([...de('financement')].sort()).toEqual(['agricole', 'commercial', 'industriel', 'residentiel'])
  })

  it('chaque type est reconnu depuis une touche représentative, et un seul type par touche', () => {
    for (const type of PARCOURS.etapes) {
      expect(typeEtape(toucheDuType(type)).id, type.id).toBe(type.id)
    }
  })

  it('reconnaissance : la clé prime sur le libellé, le libellé sur la cadence, le repli est « generique »', () => {
    expect(typeEtape({ cle: 'devis', libelle: 'Faire le devis', cadence: 'generique', canal: 'appel' }).id).toBe('devis')
    expect(typeEtape({ cle: 'debrief', libelle: 'Rappeler après passage', cadence: 'apres_devis', canal: 'appel' }).id).toBe('debrief')
    expect(typeEtape({ cle: '', libelle: 'Planifier la visite technique convenue', cadence: 'apres_devis', canal: 'appel' }).id).toBe('planifier')
    expect(typeEtape({ cle: '', libelle: 'Appel de suivi', cadence: 'apres_devis', canal: 'appel' }).id).toBe('suivi_appel')
    expect(typeEtape({ cle: '', libelle: 'Le PDF s’ouvre bien ?', cadence: 'apres_devis', canal: 'whatsapp' }).id).toBe('suivi_message')
    expect(typeEtape({ cle: '', libelle: 'Réveil J60', cadence: 'reveil', canal: 'email' }).id).toBe('reveil_message')
    expect(typeEtape({ cle: '', libelle: 'Rappeler le client (il l’a demandé)', cadence: 'generique', canal: 'appel' }).id).toBe('generique')
    expect(typeEtape(DECIDER).id).toBe('decider_suite')
    expect(typeEtape(DEBRIEF).id).toBe('debrief')
    // Le canal historique « visite » (CAD58) est un appel.
    expect(familleCanal('visite')).toBe('appel')
  })

  it('les tâches : jamais un appel d’office sauf « planifier » (qui est un appel pour caler la date)', () => {
    const taches = PARCOURS.etapes.filter(estTache).map((t) => t.id)
    expect(taches).toEqual(['devis', 'decider_suite', 'question_prix', 'planifier', 'devis_modifie'])
    expect(PARCOURS.etapes.filter(estTacheSansAppel).map((t) => t.id))
      .toEqual(['devis', 'decider_suite', 'question_prix', 'devis_modifie'])
  })
})

describe('RelanceEtapeRow — l’écran propose exactement les réponses de la table', () => {
  for (const type of PARCOURS.etapes) {
    it(`${type.id} : la question et les réponses sont celles de la table`, () => {
      const etape = toucheDuType(type)
      render(
        <RelanceEtapeRow etape={etape} onFait={noop} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
      )
      fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
      const reponses = reponsesDeLEtape(type, etape)
      const items = organiserReponses(reponses)
      const attendues = items.map((it) => (it.genre === 'reponse' ? it.reponse.label : it.label))
      const groupe = screen.getByRole('group', { name: type.question })
      const affichees = [...groupe.querySelectorAll('button')].map((b) => b.textContent)
      expect(affichees).toEqual(attendues)
      // Chaque réponse de la table reste ATTEIGNABLE : à plat, ou dans la seconde
      // rangée de son groupe (« Pas joint », « Plus tard… », « Autre réponse »).
      let atteignables = items.filter((it) => it.genre === 'reponse').length
      for (const it of items.filter((i) => i.genre !== 'reponse')) {
        fireEvent.click(screen.getByRole('button', { name: it.label }))
        const sous = screen.getByTestId(`sous-reponses-${it.cle}`)
        expect([...sous.querySelectorAll('button')].map((b) => b.textContent))
          .toEqual(it.membres.map((m) => m.reponse.label))
        atteignables += it.membres.length
      }
      expect(atteignables).toBe(reponses.length)
      // Une tâche ne se « saute » pas ; une touche ordinaire, si.
      const sauter = screen.queryByRole('button', { name: /Sauter/ })
      if (estTache(type)) expect(sauter).toBeNull()
    })
  }

  it('sur le type générique, les précisions d’appel (Répondeur, Occupé…) s’ajoutent seulement à un appel', () => {
    const generique = PARCOURS.etapes.find((t) => t.id === 'generique')
    const appel = { ...toucheDuType(generique), canal: 'appel' }
    const message = { ...toucheDuType(generique), canal: 'whatsapp' }
    expect(reponsesDeLEtape(generique, appel).map((r) => r.label)).toContain('Répondeur')
    expect(reponsesDeLEtape(generique, message).map((r) => r.label)).not.toContain('Répondeur')
  })
})

/* SIMPLIFICATION DES RÉPONSES (17/11/2026) — comment l'écran PROPOSE les
   réponses : groupes, « Autre réponse », filtres de contexte. Présentation
   seulement : chaque réponse garde sa clé serveur. */
describe('organiserReponses — pastilles, groupes et « Autre réponse »', () => {
  const type = (id) => PARCOURS.etapes.find((t) => t.id === id)
  const sur = (id, etape = {}) => organiserReponses(reponsesDeLEtape(type(id), { ...TOUCHE, ...etape }))
  const etiquettes = (items) => items.map((it) => (it.genre === 'reponse' ? it.reponse.label : it.label))

  it('premier contact (appel) : 6 pastilles dont « Pas joint » (5), « Plus tard… » (3) et « Autre réponse » (2)', () => {
    const items = sur('contact_appel', { canal: 'appel' })
    expect(etiquettes(items)).toEqual([
      'Client joint', 'Visite acceptée', 'Pas joint', 'Plus tard…', 'Client refuse', 'Autre réponse'])
    expect(items.find((i) => i.cle === 'pas_joint').membres.map((m) => m.reponse.label)).toEqual([
      'Pas de réponse', 'Répondeur', 'Occupé', 'Numéro invalide', 'A bloqué / signalé'])
    expect(items.find((i) => i.cle === 'plus_tard').membres.map((m) => m.reponse.label)).toEqual([
      'À rappeler le…', 'Plus tard — pas maintenant', "En attente d'un accord (banque)"])
    // Table 2.0 (L5S-077) : la question de prix vaut dès le premier contact.
    expect(items.find((i) => i.genre === 'autre').membres.map((m) => m.reponse.label))
      .toEqual(['Question de prix — veut négocier', 'Ne plus me contacter'])
  })

  it('après devis (appel) : 6 pastilles ; Numéro invalide dans « Pas joint », A bloqué absent', () => {
    const items = sur('suivi_appel', { canal: 'appel' })
    expect(etiquettes(items)).toEqual([
      'Client joint', 'Visite acceptée', 'Pas joint', 'Plus tard…', 'Refuse la proposition', 'Autre réponse'])
    expect(items.find((i) => i.cle === 'pas_joint').membres.map((m) => m.reponse.label))
      .toEqual(['Pas de réponse', 'Répondeur', 'Occupé', 'Numéro invalide'])
    expect(items.find((i) => i.genre === 'autre').membres).toHaveLength(5)
    const ids = reponsesDeLEtape(type('suivi_appel'), TOUCHE).map((r) => r.id)
    expect(ids).toContain('numero_invalide')
    expect(ids).not.toContain('bloque')
  })

  it('17/11/2026 — « Numéro invalide » : dans « Pas joint » sur chaque appel, sous « Autre réponse » sur chaque message', () => {
    for (const id of ['contact_appel', 'suivi_appel', 'reveil_appel', 'appel_apres_reponse',
      'dernier_appel', 'rappel_convenu', 'debrief']) {
      const items = sur(id, { canal: 'appel', visite_prevue_le: null })
      const pasJoint = items.find((i) => i.cle === 'pas_joint')
      expect(pasJoint?.membres.map((m) => m.reponse.id), id).toContain('numero_invalide')
      expect(etiquettes(items), id).not.toContain('Numéro invalide')
    }
    for (const id of ['contact_message', 'suivi_message', 'reveil_message', 'generique']) {
      const items = sur(id, { canal: 'whatsapp', visite_prevue_le: null })
      const autre = items.find((i) => i.genre === 'autre')
      const membre = autre.membres.find((m) => m.reponse.id === 'numero_invalide')
      expect(membre?.reponse.label, id).toBe('Numéro invalide')
      expect(membre.reponse.junk, id).toBe('Numéro invalide')
      expect(membre.reponse.effet, id).not.toMatch(/WhatsApp/)
      // D-SUIVI-31 — « Pas sur WhatsApp » est une réponse à part : même issue, même suite, sa note, jamais de perte.
      const sansWa = autre.membres.find((m) => m.reponse.id === 'pas_sur_whatsapp')?.reponse
      expect(sansWa, id).toMatchObject({ label: 'Pas sur WhatsApp', note: 'Pas sur WhatsApp', outcome: 'non_joint', suite: membre.reponse.suite })
      expect(sansWa.junk, id).toBeUndefined()
      expect(items.find((i) => i.cle === 'pas_joint'), id).toBeUndefined()
    }
    // Étape générique sur un APPEL : une seule « Numéro invalide », celle de « Pas joint ».
    const appel = reponsesDeLEtape(type('generique'), { ...TOUCHE, canal: 'appel' })
    expect(appel.filter((r) => r.id === 'numero_invalide').map((r) => r.label)).toEqual(['Numéro invalide'])
    expect(appel.map((r) => r.id)).not.toContain('pas_sur_whatsapp')
  })

  it('D-SUIVI-28 un signal à appeler offre « Client joint » à la place de « Fait » ; les autres étapes gardent « Fait »', () => {
    const offertes = (suites, champs = {}) => reponsesDeLEtape(type('generique'), { ...TOUCHE, canal: 'appel', ...champs, suites }).map((r) => r.id)
    const signal = offertes({ joint: ['etape_infos_devis_sauf_suivi'], non_joint: ['suivi_reprend_ou_devis'] })
    expect(signal[0]).toBe('joint')
    expect(signal).not.toContain('fait')
    // Le reste ne bouge pas : seule la première réponse change.
    const ordinaire = offertes({ sans_issue: ['suivi_reprend_ou_devis'] })
    expect(ordinaire[0]).toBe('fait')
    expect(signal.slice(1)).toEqual(ordinaire.slice(1))
    expect(offertes(undefined)[0]).toBe('fait')
  })

  it('un groupe d’un seul membre n’est pas groupé : pastille ordinaire, libellé propre', () => {
    const items = sur('devis', { canal: 'appel' })
    // 17/11/2026 — plus de « Ne plus me contacter » sur une tâche : plus d'« Autre réponse ».
    expect(etiquettes(items)).toEqual([
      'Devis envoyé — passer à la suite', 'Visite d’abord', 'Pas encore — à rappeler le…',
      'Client refuse'])
    expect(items.some((i) => i.genre === 'groupe')).toBe(false)
    // « Autre réponse » même avec UNE seule réponse derrière (planifier la
    // visite : le premier contact en a deux depuis la table 2.0).
    expect(sur('planifier', { canal: 'appel' }).find((i) => i.genre === 'autre').membres
      .map((m) => m.reponse.label)).toEqual(['Ne plus me contacter'])
    expect(etiquettes(sur('planifier', { canal: 'appel' }))).toContain('Pas de réponse')
  })

  it('17/11/2026 — étape générique sur un appel : « Pas joint » commence par « Pas de réponse »', () => {
    const items = sur('generique', { canal: 'appel' })
    expect(items.find((i) => i.cle === 'pas_joint').membres.map((m) => m.reponse.label)).toEqual([
      'Pas de réponse', 'Répondeur', 'Occupé', 'Numéro invalide', 'A bloqué / signalé'])
    // Sur un message, pas de groupe « Pas joint ».
    expect(sur('generique', { canal: 'whatsapp' }).some((i) => i.cle === 'pas_joint')).toBe(false)
  })

  it('le premier membre d’un groupe est celui de la table (présélection de l’écran)', () => {
    const items = sur('contact_appel', { canal: 'appel' })
    for (const g of items.filter((i) => i.genre === 'groupe')) {
      expect(g.membres[0].reponse.id).toBe(g.cle === 'pas_joint' ? 'pas_de_reponse' : 'rappel')
    }
  })

  it('« Visite acceptée » / « Visite d’abord » disparaissent quand une visite est déjà prévue', () => {
    for (const id of ['contact_appel', 'devis', 'suivi_appel']) {
      const sans = reponsesDeLEtape(type(id), { ...TOUCHE, canal: 'appel', visite_prevue_le: null })
      const avec = reponsesDeLEtape(type(id), { ...TOUCHE, canal: 'appel', visite_prevue_le: '2099-01-05' })
      expect(sans.some((r) => r.id === 'visite'), id).toBe(true)
      expect(avec.some((r) => r.id === 'visite'), id).toBe(false)
      expect(avec).toHaveLength(sans.length - 1)
    }
  })

  it('17/11/2026 — débrief sans devis envoyé : réponses de devis retirées, « Client refuse »', () => {
    const debrief = type('debrief')
    expect(debrief.question).toBe('La visite est passée — avez-vous eu le client ?')
    const DE_DEVIS = ['question_prix', 'devis_modifie', 'decision_famille', 'decision_proprietaire']
    const lire = (lead_devis_envoye) => reponsesDeLEtape(debrief, {
      ...DEBRIEF, canal: 'appel', visite_prevue_le: null, lead_devis_envoye })
    const sans = lire(false)
    for (const id of DE_DEVIS) expect(sans.some((r) => r.id === id), id).toBe(false)
    expect(sans.find((r) => r.id === 'refus').label).toBe('Client refuse')
    expect(sans.find((r) => r.id === 'refus').outcome).toBe('refuse')
    // Un devis envoyé — ou l'information absente (ancien serveur) : tout reste.
    for (const valeur of [true, undefined]) {
      const avec = lire(valeur)
      for (const id of DE_DEVIS) expect(avec.some((r) => r.id === id), `${id}/${valeur}`).toBe(true)
      expect(avec.find((r) => r.id === 'refus').label).toBe('Refuse la proposition')
    }
    expect(sans).toHaveLength(lire(true).length - DE_DEVIS.length)
    // Le contrat de la touche porte la clé servie.
    expect(DEBRIEF).toHaveProperty('lead_devis_envoye')
  })

  it('17/11/2026 — confirmation de la veille : « Pas de réponse » dit que la visite reste prévue', () => {
    const confirmation = PARCOURS.etapes.find((t) => t.id === 'confirmation')
    const r = reponsesDeLEtape(confirmation, { ...TOUCHE, canal: 'whatsapp' })
      .find((x) => x.id === 'sans_reponse')
    expect(r.label).toBe('Pas de réponse — la visite reste prévue')
    expect(r.outcome).toBe('non_joint')
    expect(r.suite).toEqual({ type: 'inchange' })
  })

  it('raisons d’attente : résidentiel (ou sans segment) = financement seul ; pros = les six', () => {
    const raisons = (lead_segment) => reponsesDeLEtape(type('contact_appel'), { ...TOUCHE, canal: 'appel', lead_segment })
      .find((r) => r.id === 'attente_accord').raisons.map((r) => r.valeur)
    expect(raisons('')).toEqual(['financement'])
    expect(raisons(undefined)).toEqual(['financement'])
    expect(raisons('residentiel')).toEqual(['financement'])
    expect(raisons('agricole')).toEqual(['financement', 'administration'])
    for (const s of ['commercial', 'industriel']) {
      expect(raisons(s)).toEqual([
        'direction', 'financement', 'bailleur_murs', 'budget_exercice', 'consultation', 'administration'])
    }
    expect(raisonsDuSegment([{ valeur: 'x' }], 'agricole')).toEqual([{ valeur: 'x' }])
  })

  it('« Pièce reçue » : masqué sur le suivi après devis, la visite, les réveils, le générique et les tâches qui ne l’attendent pas', () => {
    // 17/11/2026 — aussi confirmation, débrief, planifier, réveils, générique, et
    // « Relancer le client pour ses pièces » (sa réponse « Oui — pièce reçue » le fait déjà).
    for (const id of ['suivi_appel', 'suivi_message', 'question_prix', 'devis_modifie', 'decider_suite',
      'confirmation', 'debrief', 'planifier', 'reveil_appel', 'reveil_message', 'generique', 'pieces_recues']) {
      expect(gesteVisible('piece_recue', type(id)), id).toBe(false)
    }
    for (const id of ['contact_appel', 'contact_message', 'devis', 'appel_apres_reponse', 'message_creneau',
      'dernier_appel', 'rappel_convenu']) {
      expect(gesteVisible('piece_recue', type(id)), id).toBe(true)
    }
    expect(gesteVisible('sauter', type('suivi_appel'))).toBe(true)
  })

  it('darija : seulement une réponse « client joint », jamais sur une tâche', () => {
    const rep = (id) => reponseComplete({ modele: id })
    for (const id of ['joint', 'a_repondu', 'joint_telephone', 'visite']) {
      expect(proposerDarija(type('contact_appel'), rep(id)), id).toBe(true)
    }
    for (const id of ['pas_de_reponse', 'refus', 'rappel', 'ne_plus_contacter']) {
      expect(proposerDarija(type('contact_appel'), rep(id)), id).toBe(false)
    }
    expect(proposerDarija(type('devis'), rep('visite'))).toBe(false)
    expect(proposerDarija(type('contact_appel'), null)).toBe(false)
  })

  it('17/11/2026 — « Ne plus me contacter » : absent des tâches sans client, case de confirmation partout ailleurs', () => {
    const sansClient = ['devis', 'devis_modifie', 'decider_suite', 'question_prix']
    for (const t of PARCOURS.etapes) {
      const ids = t.reponses.map((r) => r.modele)
      expect(ids.includes('ne_plus_contacter'), t.id).toBe(!sansClient.includes(t.id))
    }
    expect(reponseComplete({ modele: 'ne_plus_contacter' }).confirmation)
      .toBe('Le client me l’a demandé lui-même')
  })

  it('« message non ouvert » n’est pas exigé pour un refus, « Ne plus me contacter », le téléphone, la pièce', () => {
    const rep = (id) => reponseComplete({ modele: id })
    for (const id of ['refus', 'ne_plus_contacter', 'joint_telephone', 'piece']) {
      expect(confirmationMessageExigee(rep(id)), id).toBe(false)
    }
    for (const id of ['a_repondu', 'pas_de_reponse', 'rappel', 'plus_tard']) {
      expect(confirmationMessageExigee(rep(id)), id).toBe(true)
    }
    expect(confirmationMessageExigee(null)).toBe(true)
  })
})

/* AGR533 — variantes de SEGMENT de la table : seuls libellé / précision /
   effet changent ; la clé serveur (`reponse`) et la suite restent. */
describe('AGR533 — libellés agricoles de la table du parcours', () => {
  const touche = exempleContrat('crm', 'relance_etape_v2').results[0]
  const suiviAppel = PARCOURS.etapes.find((e) => e.id === 'suivi_appel')

  it('agricole : « associés / coopérative », même `reponse` que decision_famille', () => {
    const r = reponsesDeLEtape(suiviAppel, { ...touche, canal: 'appel', lead_segment: 'agricole' })
      .find((x) => x.id === 'decision_famille')
    expect(r.label).toBe('Décision à plusieurs — associés / coopérative')
    expect(r.reponse).toBe('decision_famille')
  })

  it('résidentiel (ou segment absent) : le libellé actuel', () => {
    for (const lead_segment of ['residentiel', '', undefined]) {
      const r = reponsesDeLEtape(suiviAppel, { ...touche, canal: 'appel', lead_segment })
        .find((x) => x.id === 'decision_famille')
      expect(r.label).toBe('Décision à plusieurs — en famille')
      expect(r.reponse).toBe('decision_famille')
    }
  })

  it('une variante ne change ni la clé serveur ni la suite', () => {
    const entree = { modele: 'decision_famille', suite: { type: 'barreau_suivant' } }
    const r = reponseComplete(entree, 'agricole')
    expect(r.reponse).toBe('decision_famille')
    expect(r.suite).toEqual({ type: 'barreau_suivant' })
  })

  it('le geste « Pièce reçue » : plaque, forage, ABH pour un agricole', () => {
    expect(gestes('agricole').find((g) => g.id === 'piece_recue').label)
      .toBe('Pièce reçue : plaque, forage, ABH')
    expect(gestes().find((g) => g.id === 'piece_recue').label).toBe('Pièce reçue')
  })
})

/* CIQ509 — libellés PROS de la table (commercial / industriel) ; résidentiel
   inchangé, octet pour octet. `message` d'une variante : l'accusé PROPOSÉ. */
describe('CIQ509 — libellés pros de la table du parcours', () => {
  const touche = exempleContrat('crm', 'relance_etape_v2').results[0]
  const suiviAppel = PARCOURS.etapes.find((e) => e.id === 'suivi_appel')
  const trouver = (etape, id) => reponsesDeLEtape(suiviAppel, etape).find((x) => x.id === id)

  it('commercial et industriel : « Décision à plusieurs — direction / associés », même clé serveur', () => {
    for (const lead_segment of ['commercial', 'industriel']) {
      const r = trouver({ ...touche, canal: 'appel', lead_segment }, 'decision_famille')
      expect(r.label).toBe('Décision à plusieurs — direction / associés')
      expect(r.reponse).toBe('decision_famille')
      const p = trouver({ ...touche, canal: 'appel', lead_segment }, 'decision_proprietaire')
      expect(p.label).toBe('Décision à plusieurs — bailleur / propriétaire des murs')
      expect(p.reponse).toBe('decision_proprietaire')
    }
  })

  it('résidentiel : le libellé actuel', () => {
    for (const lead_segment of ['residentiel', '', undefined]) {
      const etape = { ...touche, canal: 'appel', lead_segment }
      expect(trouver(etape, 'decision_famille').label).toBe('Décision à plusieurs — en famille')
      expect(trouver(etape, 'decision_proprietaire').label).toBe('Décision à plusieurs — le propriétaire')
      // 17/11/2026 — la banque seule pour un particulier (ou un lead sans segment).
      expect(trouver(etape, 'attente_accord').label).toBe("En attente d'un accord (banque)")
      expect(trouver(etape, 'attente_accord').message).toBeUndefined()
    }
    // L'agricole garde « (DPA / banque) » : la DPA et le dossier FDA comptent pour lui.
    const agricole = trouver({ ...touche, canal: 'appel', lead_segment: 'agricole' }, 'attente_accord')
    expect(agricole.label).toBe("En attente d'un accord (DPA / banque)")
    expect(agricole.reponse).toBe('attente_accord')
  })

  it('« En attente d’un accord » pro : libellé neutre, accusé proposé, raisons de la table', () => {
    for (const lead_segment of ['commercial', 'industriel']) {
      const r = trouver({ ...touche, canal: 'appel', lead_segment }, 'attente_accord')
      expect(r.label).toBe("En attente d'un accord")
      expect(r.message).toBe('attente_accord_accuse')
      expect(r.reponse).toBe('attente_accord')
      expect(r.raison).toBe(true)
      expect(r.raisons.map((x) => x.valeur)).toEqual([
        'direction', 'financement', 'bailleur_murs', 'budget_exercice', 'consultation',
        'administration',
      ])
    }
  })

  it('le geste « Pièce reçue » : factures, schéma, pièces de la société pour un pro', () => {
    const effet = gestes('industriel').find((g) => g.id === 'piece_recue').effet
    expect(effet).toContain('ses factures ou relevés, un schéma électrique ou les pièces de la société')
    expect(gestes().find((g) => g.id === 'piece_recue').label).toBe('Pièce reçue')
  })

  it('une variante pro ne change ni la clé serveur ni la suite', () => {
    const entree = { modele: 'attente_accord', suite: { type: 'meme_etape', jour: 'date_choisie' } }
    const r = reponseComplete(entree, 'industriel')
    expect(r.reponse).toBe('attente_accord')
    expect(r.suite).toEqual({ type: 'meme_etape', jour: 'date_choisie' })
  })
})


/* 16/11/2026 — l'étape « Relancer le client pour ses pièces » (clé moteur
   `pieces_recues`, lead pro joint sans facture) a SON type : la question dit ce
   qu'on attend, et « Oui — pièce reçue » ouvre le panneau « Pièce reçue » au
   lieu de répondre « Fait ». */
describe('« Relancer le client pour ses pièces » — type propre de la table', () => {
  const type = PARCOURS.etapes.find((t) => t.id === 'pieces_recues')
  const touche = {
    ...TOUCHE, statut: 'a_faire', overdue: false, suites: {}, cle: 'pieces_recues',
    libelle: 'Pièces reçues ?', cadence: 'generique', canal: 'whatsapp', message_ouvert_le: null,
  }

  it('reconnu par sa clé — même sous l’ancien libellé encore ouvert en base', () => {
    expect(type.famille).toBe('Après l’appel (avant devis)')
    expect(type.nom).toBe('Relancer le client pour ses pièces')
    expect(typeEtape(touche).id).toBe('pieces_recues')
    expect(typeEtape({ ...touche, libelle: 'Relancer le client pour ses pièces (factures, schéma)' }).id)
      .toBe('pieces_recues')
    expect(estTache(type)).toBe(false)
    // Le type générique ne le cite plus parmi ses exemples.
    const generique = PARCOURS.etapes.find((t) => t.id === 'generique')
    expect(generique.exemples.join(' ')).not.toMatch(/Pièces reçues/)
  })

  it('la question et les huit réponses, dans l’ordre', () => {
    expect(type.question).toBe('Le client a-t-il envoyé ses pièces ?')
    expect(reponsesDeLEtape(type, touche).map((r) => r.label)).toEqual([
      'Oui — pièce reçue', 'Relance envoyée — pas encore de pièce', 'À rappeler le…',
      'Le client a répondu', 'Visite acceptée', 'Question de prix — veut négocier',
      'Client refuse', 'Ne plus me contacter',
    ])
  })

  it('« Oui — pièce reçue » ouvre le panneau « Pièce reçue » et n’envoie rien', () => {
    const onFait = vi.fn()
    render(
      <RelanceEtapeRow etape={touche} onFait={onFait} onSauter={noop} onReporter={noop} onOuvrirMessage={noop} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Fait$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Oui — pièce reçue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
    expect(screen.getByTestId('panneau-piece-recue')).toBeInTheDocument()
    expect(onFait).not.toHaveBeenCalled()
  })
})

describe('lexique du suivi — aucun mot interne à l’écran', () => {
  const SEGMENTS = ['', 'residentiel', 'commercial', 'industriel', 'agricole']

  /** Ce que l'écran LIT d'une réponse ou d'un geste (`effet` est le texte du
      guide, pas de l'écran). */
  const lus = (objet) => [
    objet.label, objet.precision, objet.message,
    ...(objet.raisons || []).map((r) => r.libelle),
  ]

  /** Les libellés que `parcours.js` sert, tous types, segments et canaux. */
  function libellesDuParcours() {
    const textes = [...Object.values(FREINS_DECISION), AIDE_FREIN_DECISION, REFUS_FREIN_DECISION]
    for (const segment of SEGMENTS) {
      gestes(segment).forEach((g) => textes.push(...lus(g)))
      for (const type of PARCOURS.etapes) {
        textes.push(type.famille, type.nom, type.question, type.aide)
        for (const canal of ['appel', 'whatsapp']) {
          const touche = { ...TOUCHE, canal, lead_segment: segment, appel_decision: true }
          for (const contexte of [{}, { lead_devis_envoye: false, visite_prevue_le: '2026-10-02' }]) {
            const reponses = reponsesDeLEtape(type, { ...touche, ...contexte })
            reponses.forEach((r) => textes.push(...lus(r)))
            organiserReponses(reponses).forEach((i) => textes.push(i.label, i.titre))
            reponses.filter((r) => r.groupe)
              .forEach((r) => textes.push(groupeDeLaTable(r.groupe)?.label))
          }
        }
      }
    }
    return [...new Set(textes.filter(Boolean))]
  }

  const fautifs = (textes) => textes.filter(emploieMotInterdit).sort()

  it('la table du lexique dit « fiche », et la détection prend le mot entier', () => {
    expect(LEXIQUE.fiche).toBe('fiche')
    expect(Object.values(LEXIQUE)).not.toContain('dossier')
    expect(fautifs(Object.values(LEXIQUE))).toEqual([])
    expect(MOTS_INTERDITS).toEqual(['touche', 'cadence'])
    expect(emploieMotInterdit('La Touche suivante')).toBe(true)
    expect(emploieMotInterdit('Les cadences.')).toBe(true)
    expect(emploieMotInterdit('Le client est touché, il retouche')).toBe(false)
  })

  it('les libellés de parcours.js n’emploient aucun mot interne (L5S-232 : plus aucun texte toléré)', () => {
    expect(libellesDuParcours().length).toBeGreaterThan(20)
    expect(fautifs(libellesDuParcours())).toEqual([])
  })

  it('les phrases de suite_phrases.json n’emploient aucun mot interne', () => {
    const codes = Object.keys(PHRASES.effets)
    expect(codes.length).toBeGreaterThan(8)
    expect(codes.filter((code) => emploieMotInterdit(PHRASES.effets[code]))).toEqual([])
    // 183 — le mot du lexique est « fiche », pas « dossier ».
    expect(PHRASES.effets.rien_apres_signature).toMatch(/^La fiche est signée/)
  })
})
