// CALX68 — BROUILLON LOCAL DE L'ATELIER, ET SA REPRISE. Exécuté en CI :
//   node --test src/features/calepinage/brouillon.test.mjs
//
// Logique PURE (aucun DOM, aucun builder) : `storage` et `obtenirLayout` sont
// injectés, exactement comme `ToitureDesign.jsx` les branche (voir l'en-tête
// de `brouillon.js`). Ce fichier prouve les quatre critères du plan (CALX68) :
//   1. deux gestes ⇒ UN brouillon (même clé, écrasée en place) ;
//   2. un brouillon plus récent que le serveur ⇒ « pertinent » (le bandeau
//      peut s'ouvrir) — et l'inverse (serveur plus récent) ⇒ IGNORÉ ;
//   3. lire/ignorer un brouillon ne touche jamais le serveur ni n'efface rien
//      (« Ignorer » ⇒ document serveur intact) ;
//   4. un `storage` indisponible (absent ou qui lève) ⇒ aucune exception,
//      aucun brouillon jamais rendu « pertinent » (donc aucun bandeau).
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  construireCle, hacherLayout, lireBrouillon, ecrireBrouillon, effacerBrouillon,
  brouillonPertinent, creerGestionnaireBrouillon,
  memoriserReprise, consommerReprise, estPanneReseau,
} from './brouillon.js'
import { lireGardes, mettreDeCote, mettreEnAttente, ouvrirGarde, proteger, suivre } from './brouillonGarde.js'
import { brouillonLocalLePlusRecent, brouillonPerimeAProposer, effacerBrouillonsPerimes, rebaserBrouillonPerime } from './brouillonPerime.js'
import { resumerBrouillon } from './brouillonResume.js'
import { nomDeCetAppareil } from './commun/appareil.js'
import { baseServeur, brouillonEcritParCePoste, brouillonLocalAProposer, creerStockageMiroir, empreinteSansVue, lireBrouillonServeur, libelleBrouillonPropose, nomCompletUtilisateur, sansVue, suivreGestes } from './brouillonServeur.js'
import { documentContrat } from '../../test/fixtures/contractSamples.js'

/** Stockage en mémoire — MÊME contrat que `localStorage` (getItem/setItem/removeItem). */
function stockageFactice(donnees = new Map()) {
  return {
    getItem: (cle) => (donnees.has(cle) ? donnees.get(cle) : null),
    setItem: (cle, valeur) => { donnees.set(cle, String(valeur)) },
    removeItem: (cle) => { donnees.delete(cle) },
    // ACAL84 — contrat Web Storage complet (`length`/`key`) pour la purge.
    get length() { return donnees.size },
    key: (i) => [...donnees.keys()][i] ?? null,
    _donnees: donnees,
  }
}

/** Un `storage` qui lève à CHAQUE appel — navigation privée à quota nul. */
function stockageQuiLeve() {
  return {
    getItem: () => { throw new Error('QuotaExceededError') },
    setItem: () => { throw new Error('QuotaExceededError') },
    removeItem: () => { throw new Error('QuotaExceededError') },
  }
}

/** Minuteur factice : ne tourne QUE quand le test appelle `tic()` lui-même —
 *  jamais un vrai timer, pour rester déterministe sous `node --test`. */
function minuteurFactice() {
  const taches = new Map()
  let id = 0
  return {
    minuteur: {
      definir: (fn) => { id += 1; taches.set(id, fn); return id },
      annuler: (idACouper) => { taches.delete(idACouper) },
    },
    tic: (idATic) => taches.get(idATic)?.(),
    actives: () => taches.size,
  }
}

test('construireCle — les trois segments, dans cet ordre, avec repli nommé', () => {
  assert.equal(
    construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'abc123' }),
    'calepinage_brouillon:41:7:abc123',
  )
  assert.equal(
    construireCle({ calepinageId: null, utilisateurId: null, hashBase: null }),
    'calepinage_brouillon:sans-id:anonyme:sans-hash',
  )
})

test('hacherLayout — déterministe, et distingue deux documents différents', () => {
  const a = { zones: [{ id: 'z1' }] }
  const b = { zones: [{ id: 'z2' }] }
  assert.equal(hacherLayout(a), hacherLayout(structuredClone(a)))
  assert.notEqual(hacherLayout(a), hacherLayout(b))
})

test('ecrireBrouillon + lireBrouillon — aller-retour fidèle', () => {
  const storage = stockageFactice()
  const cle = construireCle({ calepinageId: 1, utilisateurId: 2, hashBase: 'h' })
  const ok = ecrireBrouillon(storage, cle, { zones: [] }, '2026-09-21T10:00:00.000Z')
  assert.equal(ok, true)
  const relu = lireBrouillon(storage, cle)
  assert.deepEqual(relu, { layout: { zones: [] }, horodatage: '2026-09-21T10:00:00.000Z' })
})

test('lireBrouillon — absent, corrompu ou de mauvaise forme ⇒ null, jamais une exception', () => {
  const storage = stockageFactice()
  const cle = construireCle({ calepinageId: 1, utilisateurId: 2, hashBase: 'h' })
  assert.equal(lireBrouillon(storage, cle), null) // absent
  storage.setItem(cle, '{ceci-nest-pas-du-json')
  assert.equal(lireBrouillon(storage, cle), null) // corrompu
  storage.setItem(cle, JSON.stringify({ autreChose: true }))
  assert.equal(lireBrouillon(storage, cle), null) // mauvaise forme
})

test('effacerBrouillon — retire l’entrée', () => {
  const storage = stockageFactice()
  const cle = construireCle({ calepinageId: 1, utilisateurId: 2, hashBase: 'h' })
  ecrireBrouillon(storage, cle, { zones: [] })
  assert.equal(effacerBrouillon(storage, cle), true)
  assert.equal(lireBrouillon(storage, cle), null)
})

/* ── Critère 1 — deux gestes ⇒ UN brouillon ─────────────────────────────── */
test('creerGestionnaireBrouillon — deux gestes (repli, sans réglage) écrivent UN SEUL brouillon', () => {
  const storage = stockageFactice()
  let layoutCourant = { zones: [{ id: 'z1' }] }
  const gestionnaire = creerGestionnaireBrouillon({
    storage,
    calepinageId: 41,
    utilisateurId: 7,
    hashBase: 'srv-hash',
    intervalleSecondes: null, // aucun réglage ⇒ repli « à chaque geste »
    obtenirLayout: () => layoutCourant,
  })

  // ACAL84 — la PREMIÈRE vue amorce la référence (scène d'ouverture) : aucune écriture.
  assert.equal(gestionnaire.notifierGeste(), false)
  assert.equal(storage._donnees.size, 0)

  // Geste 1 : un premier tracé.
  layoutCourant = { zones: [{ id: 'z1', vertices: [[0, 0], [1, 0], [1, 1]] }] }
  assert.equal(gestionnaire.notifierGeste(), true)
  assert.equal(storage._donnees.size, 1)

  // Geste 2 : le document a RÉELLEMENT changé (déplacement d'un panneau).
  layoutCourant = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  assert.equal(gestionnaire.notifierGeste(), true)

  // TOUJOURS une seule entrée : même clé, écrasée en place — jamais deux
  // brouillons pour la même session d'édition.
  assert.equal(storage._donnees.size, 1)
  const brouillon = lireBrouillon(storage, gestionnaire.cle)
  assert.deepEqual(brouillon.layout, layoutCourant)
})

test('notifierGeste — n’écrit PAS deux fois pour le même document (rien n’a changé)', () => {
  const storage = stockageFactice()
  let layout = { zones: [{ id: 'z1' }] }
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: null,
    obtenirLayout: () => layout,
  })
  assert.equal(gestionnaire.notifierGeste(), false) // ACAL84 — amorce
  layout = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  assert.equal(gestionnaire.notifierGeste(), true)
  // Même document, un second appel (ex. deux sondages successifs sans geste
  // réel entre les deux) : AUCUNE écriture inutile.
  assert.equal(gestionnaire.notifierGeste(), false)
})

test('ACAL1329 — pan ajouté en cours de tracé : aucune écriture avant le dernier point, une seule ensuite', () => {
  const storage = stockageFactice()
  let layout = { zones: [{ id: 'area-1' }] }
  let enTrace = false
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 5, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: null,
    obtenirLayout: () => layout,
    enPause: () => enTrace,
  })
  assert.equal(gestionnaire.notifierGeste(), false) // amorce : le toit enregistré
  // « Ajouter un pan » puis deux points : le document (vrai) porte la zone ouverte, rien n'est écrit.
  enTrace = true
  layout = { zones: [{ id: 'area-1' }, { id: 'area-2', vertices: [] }] }
  assert.equal(gestionnaire.notifierGeste(), false)
  layout = { zones: [{ id: 'area-1' }, { id: 'area-2', vertices: [[0, 0], [1, 0]] }] }
  assert.equal(gestionnaire.enregistrerMaintenant(), false)
  assert.equal(storage._donnees.size, 0)
  // Dernier point : le pan fermé s'écrit, une fois.
  enTrace = false
  layout = { zones: [{ id: 'area-1' }, { id: 'area-2', vertices: [[0, 0], [1, 0], [1, 1]] }] }
  assert.equal(gestionnaire.notifierGeste(), true)
  assert.equal(gestionnaire.notifierGeste(), false)
  assert.equal(storage._donnees.size, 1)
})

test('notifierGeste — rien à sauvegarder (aucun pan tracé) ⇒ no-op, aucune entrée', () => {
  const storage = stockageFactice()
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: null,
    obtenirLayout: () => null,
  })
  assert.equal(gestionnaire.notifierGeste(), false)
  assert.equal(storage._donnees.size, 0)
})

test('demarrer — intervalle RÉGLÉ : minuterie active, un tic n’écrit qu’un document CHANGÉ, notifierGeste inerte', () => {
  const storage = stockageFactice()
  const { minuteur, tic, actives } = minuteurFactice()
  let layout = { zones: [{ id: 'z1' }] }
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: 300, // réglage utilisateur — la minuterie SEULE écrit
    obtenirLayout: () => layout,
    minuteur,
  })
  gestionnaire.demarrer()
  assert.equal(actives(), 1)
  // Le repli est ÉTEINT quand une minuterie est active.
  assert.equal(gestionnaire.notifierGeste(), false)
  assert.equal(storage._donnees.size, 0)
  // ACAL84 — un tic SANS geste n'écrit rien (même règle que le repli)…
  tic(1)
  assert.equal(storage._donnees.size, 0)
  // …un tic après un vrai changement, si.
  layout = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  tic(1)
  assert.equal(storage._donnees.size, 1)
  gestionnaire.arreter()
  assert.equal(actives(), 0)
})

test('demarrer — sans réglage : sondage de repli, notifierGeste reste directement appelable', () => {
  const storage = stockageFactice()
  const { minuteur, tic, actives } = minuteurFactice()
  let layout = null
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: undefined,
    obtenirLayout: () => layout,
    minuteur,
  })
  gestionnaire.demarrer()
  assert.equal(actives(), 1)
  tic(1) // rien tracé encore
  assert.equal(storage._donnees.size, 0)
  layout = { zones: [{ id: 'z1' }] }
  tic(1) // ACAL84 — la scène vient d'être hydratée : première vue = amorce
  assert.equal(storage._donnees.size, 0)
  layout = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  tic(1) // le sondage détecte le changement…
  assert.equal(storage._donnees.size, 0, 'T4-U4-025 — anti-rebond : rien au tic qui voit le changement')
  tic(1) // …et l'écrit au tic suivant, le document n'ayant plus bougé
  assert.equal(storage._donnees.size, 1)
  gestionnaire.arreter()
})

/* ── T4-U4-025 — le brouillon serveur : aucun PUT sans changement, anti-rebond, jamais pendant un enregistrement ── */
const PERIODE_SONDAGE_MS = 4000
function atelierFactice({ obtenirLayout, enregistrementEnCours, referenceInitiale, aucunGeste } = {}) {
  const puts = []
  const deletes = []
  const { minuteur, tic } = minuteurFactice()
  const miroir = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 41,
    envoyer: (id, corps) => { puts.push(corps.layout); return Promise.resolve() },
    effacer: () => { deletes.push(1); return Promise.resolve() },
  })
  const g = creerGestionnaireBrouillon({
    storage: miroir, calepinageId: 41, utilisateurId: 7, hashBase: 'h1',
    intervalleSecondes: null, // le produit : aucun réglage ⇒ sondage de repli
    obtenirLayout, hacher: empreinteSansVue, enregistrementEnCours, referenceInitiale, aucunGeste, minuteur,
  })
  const attendre = async (ms) => { for (let t = 0; t < ms; t += PERIODE_SONDAGE_MS) tic(1); await new Promise((r) => setImmediate(r)) }
  return { g, puts, deletes, attendre }
}

test('T4-U4-025 — atelier ouvert 60 s sans geste ⇒ 0 PUT brouillon', async () => {
  const doc = { zones: [{ id: 'z1' }], consumption: { source: { origine: 'atelier', saisi_le: '2026-11-24T17:55:28Z' } } }
  const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => structuredClone(doc) })
  g.demarrer()
  await attendre(60_000)
  assert.equal(puts.length, 0)
})

test('ACAL1661 — ce que l’outil réécrit sans geste n’est pas un brouillon ; après un geste, la retouche l’est', async () => {
  let doc = { zones: [{ id: 'z1' }] }
  let geste = false
  const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => structuredClone(doc), aucunGeste: () => !geste })
  g.demarrer()
  doc = { zones: [{ id: 'z1', neededPanels: 9 }] }
  await attendre(20_000)
  assert.equal(g.enregistrerMaintenant(), false)
  assert.equal(puts.length, 0)
  geste = true
  await attendre(20_000) // le geste seul ne fait rien partir : la réécriture d'avant est déjà la référence
  assert.equal(puts.length, 0)
  doc = { zones: [{ id: 'z1', neededPanels: 12 }] }
  await attendre(20_000)
  assert.equal(puts.length, 1)
})

test('T4-U4-025 — un document qui change à CHAQUE lecture (horodatage recalculé) n’envoie pas un PUT par tic', async () => {
  let n = 0
  const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => ({ zones: [{ id: 'z1' }], saisi_le: `t${n++}` }) })
  g.demarrer()
  await attendre(60_000)
  assert.equal(puts.length, 0, `${puts.length} PUT en 60 s sans geste`)
})

test('T4-U4-025 — une modification ⇒ exactement 1 PUT, après l’anti-rebond', async () => {
  let doc = { zones: [{ id: 'z1' }] }
  const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => doc })
  g.demarrer()
  doc = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  await attendre(PERIODE_SONDAGE_MS)
  assert.equal(puts.length, 0, 'pas encore : le changement vient d’être vu')
  await attendre(60_000)
  assert.equal(puts.length, 1)
  assert.deepEqual(puts[0], doc)
})

test('T4-U4-025 — modifié PENDANT un enregistrement ⇒ rien en vol, envoyé une fois l’enregistrement fini', async () => {
  const enregistre = { zones: [{ id: 'z1' }] }
  let doc = enregistre
  let enVol = false
  const { g, puts, deletes, attendre } = atelierFactice({ obtenirLayout: () => doc, enregistrementEnCours: () => enVol })
  g.demarrer()
  enVol = true // « Enregistrer le calepinage » : le document `enregistre` part au serveur…
  doc = { zones: [{ id: 'z1' }, { id: 'z2' }] } // …et l'utilisateur continue de dessiner
  await attendre(20_000)
  assert.equal(puts.length, 0, 'aucun brouillon pendant l’enregistrement')
  g.effacerEtAmorcer(enregistre) // réponse 2xx : la référence est le document ENREGISTRÉ
  enVol = false
  await attendre(20_000)
  assert.equal(deletes.length, 1)
  assert.equal(puts.length, 1, 'la modification faite pendant l’enregistrement part après lui')
  assert.deepEqual(puts[0], doc)
})

test('T4-U4-025 — la minuterie neuve (clé neuve après enregistrement) part de la référence ENREGISTRÉE', async () => {
  const enregistre = { zones: [{ id: 'z1' }] }
  const doc = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => doc, referenceInitiale: () => empreinteSansVue(enregistre) })
  g.demarrer()
  await attendre(20_000)
  assert.equal(puts.length, 1)
})

/* ── Critère 2 — reprise : plus récent que le serveur ⇒ pertinent ──────── */
test('brouillonPertinent — un brouillon SANS horodatage serveur connu est proposé', () => {
  const storage = stockageFactice()
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash' })
  ecrireBrouillon(storage, cle, { zones: [{ id: 'z1' }] }, '2026-09-21T09:30:00.000Z')

  const propose = brouillonPertinent({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash',
  })
  assert.ok(propose)
  assert.equal(propose.horodatage, '2026-09-21T09:30:00.000Z')
})

test('brouillonPertinent — plus RÉCENT que le serveur ⇒ proposé ; plus ANCIEN ⇒ ignoré', () => {
  const storage = stockageFactice()
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash' })
  ecrireBrouillon(storage, cle, { zones: [] }, '2026-09-21T09:30:00.000Z')

  assert.ok(brouillonPertinent({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash',
    misAJourServeur: '2026-09-21T09:00:00.000Z', // serveur plus ANCIEN
  }))
  assert.equal(brouillonPertinent({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash',
    misAJourServeur: '2026-09-21T10:00:00.000Z', // serveur plus RÉCENT
  }), null)
})

test('brouillonPertinent — aucun brouillon sous cette clé ⇒ null (pas de bandeau)', () => {
  const storage = stockageFactice()
  assert.equal(brouillonPertinent({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash',
  }), null)
})

test('brouillonPertinent — une clé (hashBase) DIFFÉRENTE ne trouve rien : un enregistrement réussi orpheline l’ancien brouillon', () => {
  const storage = stockageFactice()
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'ancien-hash' })
  ecrireBrouillon(storage, cle, { zones: [] }, '2026-09-21T09:30:00.000Z')

  // Le document a été enregistré depuis : le serveur porte un NOUVEAU
  // `layout_hash`, donc la clé change — l'ancien brouillon devient introuvable.
  assert.equal(brouillonPertinent({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'nouveau-hash',
  }), null)
})

/* ── Critère 3 — « Ignorer » ⇒ document serveur intact ──────────────────── */
test('lire/ignorer un brouillon ne modifie JAMAIS le brouillon lui-même (aucune écriture, aucun effacement de sa clé)', () => {
  const donnees = new Map()
  const ecrituresParCle = []
  const effacementsParCle = []
  const storage = stockageFactice(donnees)
  const storageEspionne = {
    // `lireBrouillon`/`brouillonPertinent` sondent l'accessibilité du storage
    // par une écriture+effacement d'une clé SONDE dédiée (voir
    // `stockageUtilisable` dans `brouillon.js`) : ce n'est PAS une écriture du
    // brouillon lui-même. Ce test isole donc les appels touchant LA CLÉ DU
    // BROUILLON, la seule dont l'intégrité importe ici.
    getItem: (c) => storage.getItem(c),
    setItem: (c, v) => { ecrituresParCle.push(c); storage.setItem(c, v) },
    removeItem: (c) => { effacementsParCle.push(c); storage.removeItem(c) },
  }
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash' })
  const original = { zones: [{ id: 'z1' }] }
  ecrireBrouillon(storage, cle, original, '2026-09-21T09:30:00.000Z')

  const propose = brouillonPertinent({
    storage: storageEspionne, calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash',
  })
  assert.ok(propose)
  // « Ignorer » : l'appelant ne fait RIEN d'autre que fermer le bandeau — la
  // LECTURE seule ne doit ni réécrire ni effacer la clé du brouillon (donc,
  // a fortiori, ne touche à AUCUN document serveur : cette fonction ne parle
  // qu'à `localStorage`).
  assert.ok(!ecrituresParCle.includes(cle))
  assert.ok(!effacementsParCle.includes(cle))
  // Le brouillon local, lui, reste en place et INCHANGÉ tant que rien ne
  // l'efface explicitement (seul un enregistrement réussi l'efface, CALX68).
  assert.deepEqual(lireBrouillon(storage, cle), {
    layout: original, horodatage: '2026-09-21T09:30:00.000Z',
  })
})

/* ── Critère 4 — localStorage indisponible ⇒ aucune erreur, aucun bandeau ── */
test('storage absent (null) — aucune exception, jamais de brouillon proposé', () => {
  assert.doesNotThrow(() => {
    assert.equal(ecrireBrouillon(null, 'cle', { zones: [] }), false)
    assert.equal(lireBrouillon(null, 'cle'), null)
    assert.equal(effacerBrouillon(null, 'cle'), false)
    assert.equal(brouillonPertinent({
      storage: null, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    }), null)
  })
})

test('storage qui LÈVE (quota nul en navigation privée) — aucune exception, jamais de brouillon proposé', () => {
  const storage = stockageQuiLeve()
  assert.doesNotThrow(() => {
    assert.equal(ecrireBrouillon(storage, 'cle', { zones: [] }), false)
    assert.equal(lireBrouillon(storage, 'cle'), null)
    assert.equal(effacerBrouillon(storage, 'cle'), false)
    assert.equal(brouillonPertinent({
      storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    }), null)
  })
})

test('creerGestionnaireBrouillon avec storage qui lève — notifierGeste/enregistrerMaintenant renvoient false, jamais une exception', () => {
  const storage = stockageQuiLeve()
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: null,
    obtenirLayout: () => ({ zones: [{ id: 'z1' }] }),
  })
  assert.doesNotThrow(() => {
    assert.equal(gestionnaire.notifierGeste(), false)
    assert.equal(gestionnaire.enregistrerMaintenant(), false)
    assert.equal(gestionnaire.effacer(), false)
  })
})

test('obtenirLayout qui lève (builder pas prêt) — jamais une exception, no-op', () => {
  const storage = stockageFactice()
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h',
    intervalleSecondes: null,
    obtenirLayout: () => { throw new Error('builder non prêt') },
  })
  assert.doesNotThrow(() => {
    assert.equal(gestionnaire.notifierGeste(), false)
  })
  assert.equal(storage._donnees.size, 0)
})

/* ── Effacement après enregistrement réussi ─────────────────────────────── */
test('effacer() — le brouillon disparaît (appelé par la page après un enregistrement réussi)', () => {
  const storage = stockageFactice()
  let layout = { zones: [{ id: 'z1' }] }
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'srv-hash',
    intervalleSecondes: null,
    obtenirLayout: () => layout,
  })
  gestionnaire.notifierGeste() // amorce (ACAL84)
  layout = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  gestionnaire.notifierGeste()
  assert.ok(lireBrouillon(storage, gestionnaire.cle))
  assert.equal(gestionnaire.effacer(), true)
  assert.equal(lireBrouillon(storage, gestionnaire.cle), null)
})

/* ── ACAL84 — aucune écriture sans geste, clé serveur, purge, reprise ───── */
test('premier tic sans geste → aucune écriture (les deux modes)', () => {
  for (const intervalleSecondes of [null, 30]) {
    const storage = stockageFactice()
    const { minuteur, tic } = minuteurFactice()
    const gestionnaire = creerGestionnaireBrouillon({
      storage, calepinageId: 41, utilisateurId: 7, hashBase: 'e'.repeat(64),
      intervalleSecondes,
      obtenirLayout: () => ({ zones: [{ id: 'z1' }] }),
      minuteur,
    })
    gestionnaire.demarrer()
    tic(1)
    tic(1)
    assert.equal(storage._donnees.size, 0, `mode intervalle=${intervalleSecondes}`)
    assert.equal(gestionnaire.enregistrerMaintenant(), false)
    assert.equal(storage._donnees.size, 0)
    gestionnaire.arreter()
  }
})

test('R105-2 — le dossier a changé ailleurs : le brouillon n’est plus purgé en silence, il est proposé « modifié depuis »', () => {
  const storage = stockageFactice()
  const empreinte = 'a'.repeat(64)
  const ids = { calepinageId: 41, utilisateurId: 7 }
  // Le jeton SERVEUR (design-context / réponse d'écriture) est la clé, tel quel.
  const courante = construireCle({ ...ids, hashBase: empreinte })
  assert.equal(courante, `calepinage_brouillon:41:7:${empreinte}`)
  const perimee = construireCle({ ...ids, hashBase: 'b'.repeat(64) })
  const plusVieille = construireCle({ ...ids, hashBase: 'e'.repeat(64) })
  const identique = construireCle({ ...ids, hashBase: 'f'.repeat(64) })
  const autreUtilisateur = construireCle({ calepinageId: 41, utilisateurId: 8, hashBase: 'c'.repeat(64) })
  const autreCalepinage = construireCle({ calepinageId: 42, utilisateurId: 7, hashBase: 'd'.repeat(64) })
  const servi = { zones: [{ id: 'z1' }] }
  const monTravail = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  ecrireBrouillon(storage, perimee, monTravail, '2026-12-20T10:00:00.000Z')
  ecrireBrouillon(storage, plusVieille, { zones: [{ id: 'vieux' }] }, '2026-12-19T10:00:00.000Z')
  ecrireBrouillon(storage, identique, { zones: [{ id: 'z1' }] }, '2026-12-21T10:00:00.000Z') // rien de non enregistré
  for (const cle of [autreUtilisateur, autreCalepinage]) ecrireBrouillon(storage, cle, { zones: [] })
  const propose = brouillonPerimeAProposer({ storage, ...ids, hashBase: empreinte, layoutServi: servi })
  // Le plus récent qui porte un travail non enregistré ; il dit qu'il date d'avant le changement.
  assert.deepEqual(propose, { layout: monTravail, horodatage: '2026-12-20T10:00:00.000Z', perime: true })
  // Rien n'a été retiré sans le dire — sauf la copie IDENTIQUE au document servi, qui ne portait rien.
  assert.ok(lireBrouillon(storage, perimee))
  assert.ok(lireBrouillon(storage, plusVieille))
  assert.equal(lireBrouillon(storage, identique), null)
  assert.ok(lireBrouillon(storage, autreUtilisateur))
  assert.ok(lireBrouillon(storage, autreCalepinage))
  // Aucun brouillon d'une autre empreinte : rien à proposer. Storage défaillant : `null`, jamais une exception.
  assert.equal(brouillonPerimeAProposer({ storage: stockageFactice(), ...ids, hashBase: empreinte, layoutServi: servi }), null)
  assert.equal(brouillonPerimeAProposer({ storage: stockageQuiLeve(), ...ids, hashBase: empreinte, layoutServi: servi }), null)
})

test('R105-2 — les deux gestes : « reprendre sur la nouvelle version » re-range le brouillon sous l’empreinte servie, « effacer » retire le proposé', () => {
  const ids = { calepinageId: 41, utilisateurId: 7 }
  const [ancienne, nouvelle] = ['b'.repeat(64), 'a'.repeat(64)]
  const monTravail = { zones: [{ id: 'z1' }, { id: 'z2' }] }
  const preparer = () => {
    const storage = stockageFactice()
    ecrireBrouillon(storage, construireCle({ ...ids, hashBase: ancienne }), monTravail, '2026-12-20T10:00:00.000Z')
    ecrireBrouillon(storage, construireCle({ calepinageId: 41, utilisateurId: 8, hashBase: ancienne }), { zones: [] })
    return storage
  }
  // Reprendre : le même brouillon (même date), sous la clé de la version servie ; un rechargement le retrouve.
  let storage = preparer()
  const ecrits = []
  const estBrouillon = (cle) => cle.startsWith('calepinage_brouillon:')
  const miroir = {
    getItem: storage.getItem,
    setItem: (cle, v) => { if (estBrouillon(cle)) ecrits.push(cle); storage.setItem(cle, v) },
    // Le miroir n'efface AUCUN brouillon : son effacement partirait au serveur après la copie tout juste renvoyée.
    removeItem: (cle) => { assert.equal(estBrouillon(cle), false); storage.removeItem(cle) },
  }
  assert.equal(rebaserBrouillonPerime({ storage, miroir, ...ids, hashBase: nouvelle }, { layout: monTravail, horodatage: '2026-12-20T10:00:00.000Z', perime: true }), true)
  assert.deepEqual(lireBrouillon(storage, construireCle({ ...ids, hashBase: nouvelle })), { layout: monTravail, horodatage: '2026-12-20T10:00:00.000Z' })
  assert.deepEqual(ecrits, [construireCle({ ...ids, hashBase: nouvelle })]) // parti par le miroir : la copie serveur suit
  assert.equal(lireBrouillon(storage, construireCle({ ...ids, hashBase: ancienne })), null)
  assert.equal(brouillonPerimeAProposer({ storage, ...ids, hashBase: nouvelle, layoutServi: { zones: [] } }), null)
  // Effacer (geste choisi) : le brouillon PROPOSÉ part ; celui d'un collègue reste.
  storage = preparer()
  assert.equal(effacerBrouillonsPerimes({ storage, ...ids, hashBase: nouvelle }, { layout: monTravail, horodatage: '2026-12-20T10:00:00.000Z', perime: true }), 1)
  assert.equal(lireBrouillon(storage, construireCle({ ...ids, hashBase: ancienne })), null)
  assert.ok(lireBrouillon(storage, construireCle({ calepinageId: 41, utilisateurId: 8, hashBase: ancienne })))
})

test('Constat 2 — la reprise porte son empreinte de base et sa date : consommée sur le même document, écartée après un enregistrement', () => {
  const storage = stockageFactice()
  const ids = { calepinageId: 41, utilisateurId: 7 }
  const layout = { zones: [{ id: 'z9' }] }
  const horodatage = '2026-12-20T10:00:00.000Z'
  assert.equal(memoriserReprise(storage, ids, layout, { base: 'a'.repeat(64), horodatage }), true)
  assert.deepEqual(consommerReprise(storage, ids, { base: 'a'.repeat(64) }), { layout, base: 'a'.repeat(64), horodatage })
  // Restée en attente pendant qu'un enregistrement change le document servi : l'ANCIEN dessin n'est pas chargé, ni gardé.
  memoriserReprise(storage, ids, layout, { base: 'a'.repeat(64), horodatage })
  assert.equal(consommerReprise(storage, ids, { base: 'b'.repeat(64) }), null)
  assert.equal(consommerReprise(storage, ids, { base: 'a'.repeat(64) }), null, 'écartée pour de bon')
  // Une reprise d'avant ce champ (sans base) ne prouve pas sur quoi elle porte : écartée aussi.
  memoriserReprise(storage, ids, layout)
  assert.equal(consommerReprise(storage, ids, { base: 'a'.repeat(64) }), null)
})

test('Constat 9 — « Effacer » ou « Reprendre » UN brouillon périmé ne retire que lui : les autres sont proposés à leur tour', () => {
  const ids = { calepinageId: 41, utilisateurId: 7 }
  const [cleA, cleB] = ['b', 'c'].map((c) => construireCle({ ...ids, hashBase: c.repeat(64) }))
  const hashBase = 'a'.repeat(64)
  for (const geste of ['effacer', 'reprendre']) {
    const storage = stockageFactice()
    ecrireBrouillon(storage, cleA, { zones: [{ id: 'recent' }] }, '2026-12-20T10:00:00.000Z')
    ecrireBrouillon(storage, cleB, { zones: [{ id: 'autre-travail' }] }, '2026-12-19T10:00:00.000Z')
    const propose = brouillonPerimeAProposer({ storage, ...ids, hashBase })
    assert.equal(propose.layout.zones[0].id, 'recent')
    if (geste === 'effacer') effacerBrouillonsPerimes({ storage, ...ids, hashBase }, propose)
    else assert.equal(rebaserBrouillonPerime({ storage, ...ids, hashBase }, propose), true)
    assert.equal(lireBrouillon(storage, cleA), null, `${geste} : le proposé quitte son ancienne clé`)
    assert.equal(brouillonPerimeAProposer({ storage, ...ids, hashBase })?.layout.zones[0].id, 'autre-travail', `${geste} : l’autre reste proposable`)
  }
})

test('Constats 3 et 4 — le brouillon trouvé à l’ouverture, non choisi, n’est ni écrasé par le travail en cours ni effacé par un enregistrement', async () => {
  const base = stockageFactice()
  const appels = []
  const storage = creerStockageMiroir({
    base, calepinageId: 31, envoyer: (_id, corps) => { appels.push(`PUT ${corps.layout.zones[0].id}`) }, effacer: () => { appels.push('DELETE') },
  })
  const { minuteur } = minuteurFactice()
  let layout = { zones: [] }
  const gestionnaire = creerGestionnaireBrouillon({ storage, calepinageId: 31, utilisateurId: 7, hashBase: 'E1', obtenirLayout: () => layout, minuteur, fenetre: null })
  ecrireBrouillon(base, gestionnaire.cle, { zones: [{ id: 'propose' }] }, '2026-10-05T09:00:00.000Z', 'toit')
  const copies = (id) => [...base._donnees].filter(([, v]) => v.includes(`"${id}"`)).map(([cle]) => cle)
  gestionnaire.demarrer()
  assert.deepEqual(copies('propose'), [gestionnaire.cle], 'ouvrir n’écrit rien')
  for (const id of ['courant-1', 'courant-2']) { layout = { zones: [{ id }] }; assert.equal(gestionnaire.notifierGeste(), true) }
  assert.deepEqual(copies('courant-2'), [gestionnaire.cle], 'le travail en cours garde son filet normal')
  assert.equal(copies('courant-1').length, 0)
  assert.equal(copies('propose').length, 1, 'le proposé est rangé à part')
  assert.equal(gestionnaire.effacerEtAmorcer(layout), true)
  assert.equal(copies('courant-2').length, 0)
  assert.equal(copies('propose').length, 1, 'enregistrer n’efface pas un brouillon non choisi')
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(appels.filter((a) => a.includes('propose')), [], 'la copie à part ne part jamais au serveur')
  assert.equal(appels.at(-1), 'DELETE')
})

test('Constats 3 et 4 — stockage plein : le brouillon proposé ne peut pas être rangé à part ⇒ il n’est pas écrasé, et c’est dit', () => {
  const base = stockageFactice()
  const ecrireVraiment = base.setItem
  let plein = true
  base.setItem = (cle, valeur) => { if (plein && cle.includes('_garde:')) throw new Error('QuotaExceededError'); ecrireVraiment(cle, valeur) }
  const dits = []
  const storage = creerStockageMiroir({ base, calepinageId: 32, signaler: (m) => dits.push(m) })
  const { minuteur } = minuteurFactice()
  let layout = { zones: [] }
  const gestionnaire = creerGestionnaireBrouillon({ storage, calepinageId: 32, utilisateurId: 7, hashBase: 'E1', obtenirLayout: () => layout, minuteur, fenetre: null })
  ecrireBrouillon(base, gestionnaire.cle, { zones: [{ id: 'propose' }] }, '2026-10-05T09:00:00.000Z')
  gestionnaire.demarrer()
  layout = { zones: [{ id: 'courant' }] }
  assert.equal(gestionnaire.notifierGeste(), false)
  assert.equal(lireBrouillon(base, gestionnaire.cle).layout.zones[0].id, 'propose')
  assert.match(dits.at(-1), /stockage de ce navigateur est plein/)
  plein = false // de la place : le même travail part, la phrase est levée
  assert.equal(gestionnaire.notifierGeste(), true)
  assert.equal(lireBrouillon(base, gestionnaire.cle).layout.zones[0].id, 'courant')
  assert.equal(dits.at(-1), null)
})

test('Lignée — la copie serveur EN RETARD du travail repris n’est ni rangée à part ni reproposée, et l’enregistrement ne laisse rien', () => {
  const ids = { calepinageId: 51, utilisateurId: 7 }
  const doc = (id) => ({ zones: [{ id }] })
  const horloge = Date.now
  const VraieDate = Date
  let t = Date.parse('2026-12-24T09:00:00Z')
  globalThis.Date = class extends VraieDate { constructor(...a) { if (a.length) super(...a); else super(t) } }
  try {
    for (const perime of [false, true]) {
      const storage = stockageFactice()
      const ouvrir = (hashBase, reprise) => {
        ouvrirGarde(ids); suivre(ids, reprise)
        const etat = { layout: doc('depart') }
        const g = creerGestionnaireBrouillon({ storage, ...ids, hashBase, obtenirLayout: () => etat.layout, minuteur: minuteurFactice().minuteur, fenetre: null })
        const ecrire = (id) => { t += 4000; etat.layout = doc(id); assert.equal(g.notifierGeste(), true); return lireBrouillon(storage, g.cle) }
        return { g, ecrire }
      }
      const premiere = ouvrir('E1')
      premiere.g.demarrer()
      const serveur = premiere.ecrire('etat-5') // parti au serveur ; le suivant, écrit à la fermeture, n'y est jamais arrivé
      premiere.ecrire('etat-6')
      premiere.g.arreter()
      const hashBase = perime ? 'E2' : 'E1'
      const courant = brouillonPertinent({ storage, ...ids, hashBase })
      const choisi = brouillonLocalLePlusRecent({ courant, storage, ...ids, hashBase })
      assert.equal(choisi.layout.zones[0].id, 'etat-6')
      if (perime) assert.equal(rebaserBrouillonPerime({ storage, ...ids, hashBase }, choisi), true)
      const seconde = ouvrir(hashBase, choisi.horodatage)
      mettreEnAttente(ids, serveur, storage) // la copie serveur arrive avant ou après le démarrage
      seconde.g.demarrer()
      mettreEnAttente(ids, serveur, storage)
      seconde.ecrire('etat-7')
      mettreEnAttente(ids, serveur, storage)
      assert.equal(storage._donnees.size, 1, 'un seul brouillon : le travail en cours')
      seconde.g.effacerEtAmorcer(doc('etat-7'))
      assert.deepEqual([...storage._donnees.keys()], [], 'enregistré : plus rien à reproposer')
      seconde.g.arreter()
    }
  } finally { globalThis.Date = VraieDate; assert.equal(Date.now, horloge) }
})

test('Lignée — non choisi : seul l’état le plus récent d’un même travail est gardé, un travail indépendant garde sa place', () => {
  const ids = { calepinageId: 52, utilisateurId: 7 }
  const storage = stockageFactice()
  const cle = construireCle({ ...ids, hashBase: 'E1' })
  const [t4, t5, t6] = [4, 5, 6].map((n) => `2026-12-24T0${n}:00:00.000Z`)
  ecrireBrouillon(storage, cle, { zones: [{ id: 'etat-6' }] }, t6, '', [t5])
  let layout = { zones: [] }
  ouvrirGarde(ids)
  mettreEnAttente(ids, { layout: { zones: [{ id: 'etat-5' }] }, horodatage: t5 }, storage)
  mettreEnAttente(ids, { layout: { zones: [{ id: 'independant' }] }, horodatage: t4 }, storage)
  const g = creerGestionnaireBrouillon({ storage, ...ids, hashBase: 'E1', obtenirLayout: () => layout, minuteur: minuteurFactice().minuteur, fenetre: null })
  g.demarrer()
  layout = { zones: [{ id: 'nouveau' }] }
  assert.equal(g.notifierGeste(), true)
  mettreEnAttente(ids, { layout: { zones: [{ id: 'etat-5' }] }, horodatage: t5 }, storage) // arrivée tardive
  const ranges = () => [...storage._donnees.values()].map((v) => JSON.parse(v).layout.zones[0].id).sort()
  assert.deepEqual(ranges(), ['etat-6', 'independant', 'nouveau'])
  g.effacerEtAmorcer(layout)
  assert.deepEqual(ranges(), ['etat-6', 'independant'], 'enregistrer n’efface pas ce qui n’a pas été choisi')
  g.arreter()
})

test('Copies à part — trois au plus par calepinage et par compte : la plus ancienne part, jamais la plus récente, ni celle qu’on vient de ranger ou de proposer', () => {
  const ids = { calepinageId: 53, utilisateurId: 7 }
  const autre = { calepinageId: 53, utilisateurId: 8 }
  const storage = stockageFactice()
  const copie = (jour) => ({ layout: { zones: [{ id: `j${jour}` }] }, horodatage: `2026-12-0${jour}T09:00:00.000Z` })
  const gardees = (de = ids) => lireGardes(storage, de).map((b) => b.layout.zones[0].id).sort()
  ouvrirGarde(ids)
  mettreDeCote(storage, autre, copie(1))
  for (const jour of [2, 3, 4, 5, 6]) assert.equal(mettreDeCote(storage, ids, copie(jour)), true)
  assert.deepEqual(gardees(), ['j4', 'j5', 'j6'])
  // Plus ancienne que toutes, mais tout juste rangée : elle vaut un travail non choisi, elle reste.
  mettreDeCote(storage, ids, copie(1))
  assert.deepEqual(gardees(), ['j1', 'j5', 'j6'])
  // Celle que le bandeau propose reste aussi, quoi qu'on range ensuite.
  proteger(ids, copie(1).horodatage)
  mettreDeCote(storage, ids, copie(7))
  mettreDeCote(storage, ids, copie(8))
  assert.deepEqual(gardees(), ['j1', 'j7', 'j8'])
  assert.deepEqual(gardees(autre), ['j1'], 'un autre compte garde les siennes')
})

test('R105-2 — enregistrer dans un onglet n’efface pas le brouillon écrit par un AUTRE onglet (même navigateur, même clé)', () => {
  const storage = stockageFactice()
  const commun = { storage, calepinageId: 41, utilisateurId: 7, hashBase: 'srv', intervalleSecondes: null }
  let layoutA = { zones: [{ id: 'z1' }] }
  let layoutB = { zones: [{ id: 'z1' }] }
  const ongletA = creerGestionnaireBrouillon({ ...commun, obtenirLayout: () => layoutA })
  const ongletB = creerGestionnaireBrouillon({ ...commun, obtenirLayout: () => layoutB })
  ongletA.demarrer(); ongletB.demarrer()
  layoutA = { zones: [{ id: 'z1' }, { id: 'travail-de-A' }] }
  assert.equal(ongletA.notifierGeste(), true)
  // B enregistre SON document (un autre) : le brouillon de A, que B n'a ni écrit ni vu à son ouverture, reste.
  layoutB = { zones: [{ id: 'z1' }, { id: 'travail-de-B' }] }
  ongletB.effacerEtAmorcer(layoutB)
  assert.deepEqual(lireBrouillon(storage, ongletA.cle)?.layout, layoutA)
  // Témoins : son PROPRE brouillon s'efface à l'enregistrement ; un brouillon déjà là à l'ouverture aussi (P87-3).
  assert.equal(ongletA.effacerEtAmorcer(layoutA), true)
  assert.equal(lireBrouillon(storage, ongletA.cle), null)
  ecrireBrouillon(storage, ongletA.cle, { zones: [{ id: 'vu-a-l-ouverture' }] }, '2026-12-01T08:00:00.000Z')
  const ongletC = creerGestionnaireBrouillon({ ...commun, obtenirLayout: () => layoutB })
  ongletC.demarrer()
  assert.equal(ongletC.effacerEtAmorcer(layoutB), true)
  assert.equal(lireBrouillon(storage, ongletC.cle), null)
  for (const g of [ongletA, ongletB, ongletC]) g.arreter()
})

test('reprise — mémorisée puis consommée UNE fois au boot suivant', () => {
  const storage = stockageFactice()
  const ids = { calepinageId: 41, utilisateurId: 7 }
  assert.equal(consommerReprise(storage, ids), null)
  assert.equal(memoriserReprise(storage, ids, { zones: [{ id: 'z9' }] }), true)
  assert.deepEqual(consommerReprise(storage, ids), { layout: { zones: [{ id: 'z9' }] } })
  assert.equal(consommerReprise(storage, ids), null)
  assert.equal(memoriserReprise(stockageQuiLeve(), ids, { zones: [] }), false)
  assert.equal(consommerReprise(stockageQuiLeve(), ids), null)
})

/* ACAL400 — le miroir SERVEUR du brouillon (`brouillonServeur.js`). Les
   réponses viennent du contrat committé `calepinage_brouillon.json` (PACT13). */
const CONTRAT_BROUILLON = documentContrat('calepinage', 'calepinage_brouillon')

test('ACAL400 — le miroir écrit en local ET envoie au serveur, puis efface des deux côtés', async () => {
  const envois = []
  const effacements = []
  const local = stockageFactice()
  const miroir = creerStockageMiroir({
    base: local, calepinageId: 41,
    envoyer: (id, corps) => { envois.push([id, corps]); return Promise.resolve() },
    effacer: (id) => { effacements.push(id); return Promise.resolve() },
  })
  const { layout, horodatage, base_empreinte: empreinte } = CONTRAT_BROUILLON.corps_ecriture
  const g = creerGestionnaireBrouillon({
    storage: miroir, calepinageId: 41, utilisateurId: 7, hashBase: empreinte,
    intervalleSecondes: 30, obtenirLayout: (() => {
      let n = 0
      return () => (n++ === 0 ? { zones: [] } : layout)
    })(),
    obtenirEtape: () => CONTRAT_BROUILLON.corps_ecriture.etape, // R105-5 — le corps du contrat porte l'étape
    minuteur: { definir: () => 1, annuler: () => {} },
  })
  g.demarrer() // amorce : aucune écriture
  assert.equal(envois.length, 0)
  assert.equal(g.enregistrerMaintenant(), true)
  assert.ok(lireBrouillon(local, g.cle), 'le localStorage reste la première source')
  assert.equal(envois.length, 1)
  assert.equal(envois[0][0], 41)
  assert.deepEqual(Object.keys(envois[0][1]).sort(), Object.keys(CONTRAT_BROUILLON.corps_ecriture).sort())
  assert.equal(envois[0][1].base_empreinte, empreinte)
  assert.deepEqual(envois[0][1].layout, layout)
  assert.ok(typeof horodatage === 'string')
  g.effacer()
  await new Promise((r) => setTimeout(r, 0)) // R2-04 — le DELETE part en file, après le PUT
  assert.deepEqual(effacements, [41])
  assert.equal(lireBrouillon(local, g.cle), null)
})

test('ACAL400 — « aucun-document » part comme l’empreinte vide ; les autres clés ne partent jamais', () => {
  assert.equal(baseServeur('aucun-document'), '')
  assert.equal(baseServeur(null), '')
  const envois = []
  const miroir = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 4,
    envoyer: (id, corps) => { envois.push(corps); return Promise.resolve() },
  })
  miroir.setItem('__calepinage_brouillon_sonde__', '1')
  miroir.setItem(construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'x' }), '{"layout":{},"horodatage":"t"}')
  assert.equal(envois.length, 0, 'ni la sonde ni un autre calepinage (41 ≠ 4)')
  miroir.setItem(construireCle({ calepinageId: 4, utilisateurId: 7, hashBase: 'aucun-document' }),
    '{"layout":{"zones":[]},"horodatage":"t"}')
  assert.deepEqual(envois, [{ layout: { zones: [] }, horodatage: 't', base_empreinte: '' }])
})

test('ACAL400 — lecture serveur : exemple ⇒ proposé (serveur), exemple_vide ⇒ null ; base différente ⇒ proposé « modifié depuis » (R105-2)', async () => {
  const exemple = CONTRAT_BROUILLON.exemple
  const lire = (donnees) => () => Promise.resolve({ data: donnees })
  const propose = await lireBrouillonServeur({
    lire: lire(exemple), calepinageId: 41, hashBase: exemple.base_empreinte,
  })
  assert.deepEqual(propose, { layout: exemple.layout, horodatage: exemple.horodatage, serveur: true, etape: exemple.etape })
  assert.equal(await lireBrouillonServeur({
    lire: lire(CONTRAT_BROUILLON.exemple_vide), calepinageId: 41, hashBase: exemple.base_empreinte,
  }), null)
  // R105-2 — le document a changé ailleurs : le brouillon n'est plus caché, il se dit d'avant le changement.
  assert.deepEqual(await lireBrouillonServeur({
    lire: lire(exemple), calepinageId: 41, hashBase: 'autre-empreinte',
  }), { layout: exemple.layout, horodatage: exemple.horodatage, serveur: true, perime: true, etape: exemple.etape })
  assert.equal(await lireBrouillonServeur({
    lire: lire(exemple), calepinageId: 41, hashBase: 'autre-empreinte', layoutServi: exemple.layout,
  }), null)
  assert.equal(await lireBrouillonServeur({
    lire: () => Promise.reject(new Error('réseau')), calepinageId: 41, hashBase: 'x',
  }), null)
})

test('R2-04 — un brouillon serveur IDENTIQUE au document servi (clés dans un autre ordre) n’est jamais proposé', async () => {
  const exemple = CONTRAT_BROUILLON.exemple
  const lire = () => Promise.resolve({ data: exemple })
  const inverser = (v) => (Array.isArray(v) ? v.map(inverser) : (v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, inverser(x)])) : v))
  const autreOrdre = inverser(exemple.layout)
  assert.equal(await lireBrouillonServeur({
    lire, calepinageId: 41, hashBase: exemple.base_empreinte, layoutServi: autreOrdre,
  }), null)
  assert.ok(await lireBrouillonServeur({
    lire, calepinageId: 41, hashBase: exemple.base_empreinte, layoutServi: { zones: ['autre'] },
  }), 'un document servi différent laisse le brouillon proposé')
})

test('R2-04 — les envois du miroir partent EN FILE : le DELETE ne passe jamais devant un PUT en vol', async () => {
  const journal = []
  let finirPut
  const miroir = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 41,
    envoyer: () => new Promise((resolu) => { journal.push('put-debut'); finirPut = () => { journal.push('put-fin'); resolu() } }),
    effacer: () => { journal.push('delete'); return Promise.resolve() },
  })
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'h1' })
  miroir.setItem(cle, JSON.stringify({ layout: { a: 1 }, horodatage: 'x' }))
  miroir.removeItem(cle)
  await Promise.resolve()
  assert.deepEqual(journal, ['put-debut'], 'le DELETE attend la fin du PUT')
  finirPut()
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(journal, ['put-debut', 'put-fin', 'delete'])
})

test('ACAL1248 — un PUT encore en attente quand la clé est effacée ne part plus : aucun PUT entre le PUT en vol et le DELETE', async () => {
  const journal = []
  const termines = []
  const miroir = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 41,
    envoyer: (id, corps) => new Promise((resolu) => {
      journal.push(`put-${corps.layout.n}`); termines.push(() => { journal.push(`fin-${corps.layout.n}`); resolu() })
    }),
    effacer: () => { journal.push('delete'); return Promise.resolve() },
  })
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'h1' })
  miroir.setItem(cle, JSON.stringify({ layout: { n: 1 }, horodatage: 'x' })) // en vol
  miroir.setItem(cle, JSON.stringify({ layout: { n: 2 }, horodatage: 'y' })) // en attente
  miroir.removeItem(cle) // enregistrement réussi
  await Promise.resolve()
  termines[0]()
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(journal, ['put-1', 'fin-1', 'delete'], 'le PUT 2, en attente, est annulé par l’effacement')
  // Un brouillon écrit APRÈS l'effacement (même clé) repart normalement.
  miroir.setItem(cle, JSON.stringify({ layout: { n: 3 }, horodatage: 'z' }))
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(journal.at(-1), 'put-3')
})

test('ACAL1248 — enregistrer ôte la référence de l’ancienne minuterie : aucun PUT après le DELETE, une vraie modification repart', async () => {
  const journal = []
  const miroir = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 41,
    envoyer: (id, corps) => { journal.push(`put-${corps.layout.n}`); return Promise.resolve() },
    effacer: () => { journal.push('delete'); return Promise.resolve() },
  })
  let doc = { n: 0 }
  let tic = null
  const g = creerGestionnaireBrouillon({
    storage: miroir, calepinageId: 41, utilisateurId: 7, hashBase: 'h1', intervalleSecondes: 30,
    obtenirLayout: () => doc,
    minuteur: { definir: (fn) => { tic = fn; return 1 }, annuler: () => {} },
  })
  g.demarrer()
  doc = { n: 1 } // l'utilisateur modifie puis clique « Enregistrer » avant le prochain tic
  g.effacerEtAmorcer() // enregistrement réussi : le document courant EST le document servi
  tic() // l'ancienne minuterie, encore vivante jusqu'au prochain rendu
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(journal, ['delete'], 'aucun brouillon fantôme après l’enregistrement')
  doc = { n: 2 }
  tic()
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(journal, ['delete', 'put-2'], 'une modification POSTÉRIEURE reste brouillonnée')
})

test('ACAL1248 — le renvoi après panne (effacer seul) garde la référence : ce qui a changé depuis se re-brouillonne', () => {
  const storage = stockageFactice()
  let doc = { n: 0 }
  let tic = null
  const g = creerGestionnaireBrouillon({
    storage, calepinageId: 41, utilisateurId: 7, hashBase: 'h1', intervalleSecondes: 30,
    obtenirLayout: () => doc, minuteur: { definir: (fn) => { tic = fn; return 1 }, annuler: () => {} },
  })
  g.demarrer()
  doc = { n: 1 }
  g.effacer()
  tic()
  assert.ok(lireBrouillon(storage, g.cle), 'modifié depuis la référence ⇒ re-brouillonné')
})

test('ACAL1345 — trois pans : choisir le pan 2, le 3, revenir au 1 ne change pas l’empreinte et n’écrit aucun brouillon', async () => {
  const sommets = (x) => [[x, 0], [x + 4, 0], [x + 4, 3], [x, 3]]
  const document3Pans = (actif) => ({ // forme réelle de `serializeLayout` : `outline`/`pin` suivent le pan actif
    version: 2, zones: [{ id: 'p1', vertices: sommets(0) }, { id: 'p2', vertices: sommets(10) }, { id: 'p3', vertices: sommets(20) }],
    activeAreaId: actif, outline: sommets({ p1: 0, p2: 10, p3: 20 }[actif]), pin: { lat: 33.5, lng: -7.6 + { p1: 0, p2: 1, p3: 2 }[actif] },
    scene: { sunDay: 172, sunHour: 12 },
  })
  assert.notEqual(hacherLayout(sansVue(document3Pans('p1'))), hacherLayout(sansVue(document3Pans('p2'))),
    'sans neutralisation, le choix du pan CHANGE le document : c’est ce que le test garde')
  const envois = []
  const miroir = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 9,
    envoyer: (id, corps) => { envois.push(corps); return Promise.resolve() },
  })
  let doc = document3Pans('p1')
  let tic = null
  const g = creerGestionnaireBrouillon({
    storage: miroir, calepinageId: 9, utilisateurId: 1, hashBase: 'h', intervalleSecondes: 30,
    obtenirLayout: () => sansVue(doc), hacher: empreinteSansVue,
    minuteur: { definir: (fn) => { tic = fn; return 1 }, annuler: () => {} },
  })
  g.demarrer()
  const reference = empreinteSansVue(doc)
  for (const actif of ['p2', 'p3', 'p1']) {
    doc = document3Pans(actif)
    assert.equal(empreinteSansVue(doc), reference, `pan actif ${actif} : même empreinte`)
    tic()
  }
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(envois.length, 0, 'aucun PUT de brouillon')
  // Une vraie modification, elle, s'écrit — avec le contenu ENTIER (pan actif et épingle compris : la reprise reste fidèle).
  doc = { ...document3Pans('p2'), zones: [{ id: 'p1', vertices: sommets(0) }, { id: 'p2', vertices: sommets(11) }, { id: 'p3', vertices: sommets(20) }] }
  tic()
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(envois.length, 1)
  assert.equal(envois[0].layout.activeAreaId, 'p2')
  assert.ok(envois[0].layout.pin && envois[0].layout.outline)
  // Une épingle posée à la main est une donnée : la déplacer modifie l'empreinte.
  const manuel = { ...document3Pans('p1'), pinSource: 'manuel' }
  assert.notEqual(empreinteSansVue(manuel), empreinteSansVue({ ...manuel, pin: { lat: 34, lng: -7 } }))
})

test('D1 — solarAccess.computedAt (horodatage de calcul) est ignoré à la comparaison, jamais dans le contenu enregistré', () => {
  const doc = (computedAt, ombre = 0.1) => ({ version: 2, zones: [{ id: 'p1', geometry: { solarAccess: { computedAt, ombre } } }] })
  assert.equal(empreinteSansVue(doc('2026-12-05T05:57:05.949Z')), empreinteSansVue(doc('2026-12-05T06:21:45.681Z')))
  assert.notEqual(empreinteSansVue(doc('a')), empreinteSansVue(doc('a', 0.2)), 'une vraie valeur de l’accès solaire reste comparée')
  const b = { layout: doc('2026-12-05T06:21:45.681Z') }
  assert.equal(brouillonLocalAProposer(b, doc('2026-12-05T05:57:05.949Z')), null, 'pas de faux brouillon d’un autre poste')
  assert.equal(b.layout.zones[0].geometry.solarAccess.computedAt, '2026-12-05T06:21:45.681Z', 'le contenu garde l’horodatage')
})

test('ACAL1345 — écarts de 1e-10 à la re-sérialisation : même empreinte ; 1 cm ou un obstacle : empreinte différente', () => {
  const doc = (dx, obstacles = []) => ({
    version: 2, zones: [{ id: 'p1', vertices: [{ lat: 33.5 + dx, lng: -7.6 + dx }, { lat: 33.50001, lng: -7.6 }] }],
    panneaux: [{ x: 12.345678 + dx, y: 3 }], obstacles,
  })
  assert.equal(empreinteSansVue(doc(1e-10)), empreinteSansVue(doc(0)), 'un écart de 1e-10 n’est pas une modification')
  assert.notEqual(empreinteSansVue(doc(1e-5)), empreinteSansVue(doc(0)), 'au-delà de 1e-6, l’écart reste vu')
  const panneauDeplace = doc(0)
  panneauDeplace.panneaux[0].x += 0.01
  assert.notEqual(empreinteSansVue(panneauDeplace), empreinteSansVue(doc(0)), 'un panneau déplacé de 1 cm')
  assert.notEqual(empreinteSansVue(doc(0, [{ id: 'o1', x: 1, y: 2 }])), empreinteSansVue(doc(0)), 'un obstacle ajouté')
})

/* Lot 18 — le document servi et sa re-sérialisation sans geste ne diffèrent que par du DÉRIVÉ (résultats recalculés,
   besoin de panneaux redérivé en taille automatique, bruit de virgule flottante) : ni brouillon écrit, ni bandeau. */
const docAtelier = ({ dx = 0, kwh = 9000, besoin = 10, auto = true, obstacles = [], setbacksM = { haut: 0.5 } } = {}) => ({
  version: 2, activeAreaId: 'p1', setbacksM,
  zones: [{
    id: 'p1', vertices: [[-7.6 + dx, 33.5], [-7.59, 33.5 + dx], [-7.59, 33.51]], obstacles,
    neededPanels: besoin, neededAuto: auto, result: { annualKwh: kwh },
    geometry: { count: 10, kwc: 4.1 + dx, panels: [{ cx: 1.2 + dx, cy: 3 }] },
  }],
  result: { panels: 10, kwc: 4.1 + dx, annualKwh: kwh, savings: null },
})

test('Lot 18 — ouvrir sans rien toucher : résultats recalculés et bruit de 1e-11 n’écrivent AUCUN brouillon, aucun bandeau', async () => {
  const servi = docAtelier()
  let doc = structuredClone(servi)
  const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => doc })
  g.demarrer()
  doc = docAtelier({ dx: 1e-11, kwh: 9123.4, besoin: 12 }) // le calcul revient après l'ouverture
  await attendre(60_000)
  assert.equal(puts.length, 0, `${puts.length} PUT sans geste`)
  assert.equal(brouillonLocalAProposer({ layout: doc, horodatage: 't' }, servi), null, 'brouillon local : même document')
  const lire = async () => ({ data: { layout: doc, horodatage: 't', base_empreinte: 'E1' } })
  assert.equal(await lireBrouillonServeur({ lire, calepinageId: 1, hashBase: 'E1', layoutServi: servi }), null,
    'brouillon d’un autre poste : même document')
})

test('Lot 18 — témoin : un nombre de panneaux CHOISI, un retrait ou un obstacle restent toujours vus', async () => {
  const servi = docAtelier()
  const vrais = {
    'nombre de panneaux choisi': docAtelier({ besoin: 10, auto: false }),
    'nombre choisi modifié': [docAtelier({ besoin: 12, auto: false }), docAtelier({ besoin: 10, auto: false })],
    'retrait modifié': docAtelier({ setbacksM: { haut: 0.8 } }),
    'obstacle ajouté': docAtelier({ obstacles: [{ id: 'o1', centerLng: -7.595, centerLat: 33.505, lengthM: 1, widthM: 1 }] }),
  }
  for (const [nom, cas] of Object.entries(vrais)) {
    const [apres, avant] = Array.isArray(cas) ? cas : [cas, servi]
    assert.notEqual(empreinteSansVue(apres), empreinteSansVue(avant), `${nom} : empreinte différente`)
    assert.ok(brouillonLocalAProposer({ layout: apres, horodatage: 't' }, avant), `${nom} : bandeau proposé`)
    let doc = structuredClone(avant)
    const { g, puts, attendre } = atelierFactice({ obtenirLayout: () => doc })
    g.demarrer()
    doc = apres
    await attendre(20_000)
    assert.equal(puts.length, 1, `${nom} : un brouillon écrit`)
  }
})

test('ACAL945 — estPanneReseau : vrai sans réponse ou ERR_NETWORK ; faux pour ECONNABORTED et toute réponse HTTP', () => {
  assert.equal(estPanneReseau(new Error('Network Error')), true)
  assert.equal(estPanneReseau({ code: 'ERR_NETWORK' }), true)
  assert.equal(estPanneReseau({ code: 'ECONNABORTED' }), false)
  assert.equal(estPanneReseau({ code: 'ETIMEDOUT' }), false)
  assert.equal(estPanneReseau({ response: { status: 409, data: {} } }), false)
  assert.equal(estPanneReseau({ response: { status: 500 } }), false)
})

test('H1 — sansVue : l’instant du soleil (`scene`) ne compte pas, le reste du document si ; l’original est intact', () => {
  const ete = { version: 2, zones: [{ id: 'z1' }], scene: { sunDay: 172, sunHour: 15 } }
  const hiver = { version: 2, zones: [{ id: 'z1' }], scene: { sunDay: 355, sunHour: 12 } }
  assert.notEqual(hacherLayout(ete), hacherLayout(hiver))
  assert.equal(hacherLayout(sansVue(ete)), hacherLayout(sansVue(hiver)))
  assert.notEqual(hacherLayout(sansVue({ ...ete, zones: [] })), hacherLayout(sansVue(hiver)))
  assert.deepEqual(ete.scene, { sunDay: 172, sunHour: 15 }, 'jamais muté : un enregistrement garde tout')
  assert.equal(sansVue(null), null)
  const sans = { version: 2 }
  assert.equal(sansVue(sans), sans)
})

test('H1 — gestionnaire de brouillon nourri par sansVue : changer de saison n’écrit AUCUN brouillon', () => {
  const storage = new Map()
  const st = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) }
  let doc = { version: 2, zones: [], scene: { sunDay: 355, sunHour: 12 } }
  let tic = null
  const g = creerGestionnaireBrouillon({
    storage: st, calepinageId: 9, utilisateurId: 1, hashBase: 'h', intervalleSecondes: 30,
    obtenirLayout: () => sansVue(doc),
    minuteur: { definir: (fn) => { tic = fn; return 1 }, annuler: () => {} },
  })
  g.demarrer()
  doc = { ...doc, scene: { sunDay: 172, sunHour: 15 } }
  tic()
  assert.equal(storage.has(g.cle), false)
  doc = { ...doc, zones: [{ id: 'z1' }] }
  tic()
  assert.equal(storage.has(g.cle), true)
})

/* T4-U1-013 — « Brouillon local du 15:12 » revenait à chaque réouverture juste après « Conception enregistrée » : un
   brouillon IDENTIQUE au document servi (vue et clés dans un autre ordre comprises) n'a rien de non enregistré. */
test('T4-U1-013 — brouillon local identique au document servi ⇒ jamais proposé ; différent ⇒ proposé', () => {
  const servi = { scene: { jour: 172, heure: 12 }, zones: [{ id: 'z1', geometry: { count: 12, kwc: 8.52 } }], version: 2 }
  const identique = { layout: { version: 2, zones: [{ geometry: { kwc: 8.52, count: 12 }, id: 'z1' }] }, horodatage: '2026-11-24T15:12:00Z' }
  assert.equal(brouillonLocalAProposer(identique, servi), null)
  const different = { layout: { version: 2, zones: [{ id: 'z1', geometry: { count: 13, kwc: 9.23 } }] }, horodatage: '2026-11-24T15:12:00Z' }
  assert.equal(brouillonLocalAProposer(different, servi), different)
  assert.equal(brouillonLocalAProposer(null, servi), null)
  assert.equal(brouillonLocalAProposer(different, null), different)
})

test('T4-U1-013 — brouillon SERVEUR identique au document servi à l’état de vue près ⇒ jamais proposé', async () => {
  const servi = { scene: { jour: 172, heure: 12 }, zones: [{ id: 'z1' }] }
  const lire = () => Promise.resolve({ data: { layout: { zones: [{ id: 'z1' }] }, horodatage: 'h', base_empreinte: 'E1' } })
  assert.equal(await lireBrouillonServeur({ lire, calepinageId: 1, hashBase: 'E1', layoutServi: servi }), null)
})

/* ACAL1661 — « aucun geste depuis l'ouverture » : la référence de « modifié ? » suit la scène jusqu'au PREMIER geste, puis
   se fige à l'état d'AVANT ce geste. Le modèle ci-dessous reprend, ligne pour ligne, `ToitureDesign.jsx::sceneEstModifiee`. */
function sceneSuivie(cible) {
  const etat = { scene: 'A', reference: 'A' }
  const suivi = suivreGestes(cible, () => { etat.reference = etat.scene })
  const modifiee = () => {
    if (!suivi.aGeste()) { etat.reference = etat.scene; return false }
    return etat.scene !== etat.reference
  }
  return { etat, suivi, modifiee }
}
const geste = (cible, type, target = {}) => { const e = new Event(type); Object.defineProperty(e, 'target', { value: target }); cible.dispatchEvent(e) }

test('ACAL1661 — l’outil réécrit la scène tout seul après l’ouverture, sans geste ⇒ jamais « modifié »', () => {
  const cible = new EventTarget()
  const { etat, modifiee } = sceneSuivie(cible)
  etat.scene = 'A+pose recalculée'
  assert.equal(modifiee(), false)
  etat.scene = 'A+pose recalculée+kWh servis'
  assert.equal(modifiee(), false)
})

test('ACAL1661 — course : un geste dans la première seconde fige la référence AVANT lui ; sa modification se voit', () => {
  const cible = new EventTarget()
  const { etat, modifiee } = sceneSuivie(cible)
  etat.scene = 'A+reglage tout seul' // l'ouverture se termine…
  geste(cible, 'pointerdown') // …l'utilisateur agit AVANT le prochain sondage (aucun appel de `modifiee()` entre les deux)
  assert.equal(modifiee(), false, 'le réglage d’ouverture n’est pas son geste')
  etat.scene = 'A+reglage tout seul+sa modification'
  assert.equal(modifiee(), true)
})

test('ACAL1661 — chaque geste passe : clavier, saisie d’un panneau latéral (sans historique du constructeur), collage, dépôt', () => {
  for (const type of ['keydown', 'input', 'change', 'paste', 'drop', 'touchstart']) {
    const cible = new EventTarget()
    const { etat, modifiee } = sceneSuivie(cible)
    geste(cible, type)
    etat.scene = 'A+edition'
    assert.equal(modifiee(), true, type)
  }
})

test('ACAL1661 — un clic sur un onglet n’est pas un geste ; un seul appel ; arrêter retire les écouteurs', () => {
  const cible = new EventTarget()
  let appels = 0
  const suivi = suivreGestes(cible, () => { appels += 1 })
  geste(cible, 'pointerdown', { closest: (sel) => (sel === '[role="tab"]' ? {} : null) })
  assert.equal(suivi.aGeste(), false)
  geste(cible, 'pointerdown', { closest: () => null })
  geste(cible, 'keydown')
  assert.equal(appels, 1)
  assert.equal(suivi.aGeste(), true)
  const autre = new EventTarget()
  const s2 = suivreGestes(autre, null)
  s2.arreter()
  geste(autre, 'pointerdown')
  assert.equal(s2.aGeste(), false)
})

test('R5A-N5 — naviguer n’est pas éditer : un clic dans une barre de navigation et les touches de focus ne sont pas un geste', () => {
  const cible = new EventTarget()
  let appels = 0
  const suivi = suivreGestes(cible, () => { appels += 1 })
  const dansNav = { closest: (sel) => (sel.includes('nav') ? {} : null) }
  geste(cible, 'pointerdown', dansNav)
  geste(cible, 'touchstart', dansNav)
  for (const key of ['Tab', 'Shift', 'Control', 'Alt', 'Meta']) {
    const e = new Event('keydown')
    Object.defineProperty(e, 'key', { value: key })
    Object.defineProperty(e, 'target', { value: {} })
    cible.dispatchEvent(e)
  }
  assert.equal(suivi.aGeste(), false)
  assert.equal(appels, 0)
  // Un vrai geste d'édition passe toujours : une frappe de lettre, un clic hors navigation.
  const lettre = new Event('keydown')
  Object.defineProperty(lettre, 'key', { value: 'a' })
  Object.defineProperty(lettre, 'target', { value: {} })
  cible.dispatchEvent(lettre)
  assert.equal(suivi.aGeste(), true)
  assert.equal(appels, 1)
})

test('Lot 21 — le brouillon que CE poste a écrit sur le serveur n’est jamais annoncé « d’un autre poste »', async () => {
  const base = stockageFactice()
  const miroir = creerStockageMiroir({
    base, calepinageId: 41, envoyer: () => Promise.resolve(),
  })
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'E1' })
  miroir.setItem(cle, JSON.stringify({ layout: { zones: ['a'] }, horodatage: '2026-12-05T10:00:00Z' }))
  const serveur = {
    layout: { zones: ['a'] }, horodatage: '2026-12-05T10:00:00Z', base_empreinte: 'E1',
  }
  const lire = () => Promise.resolve({ data: serveur })
  const ids = { calepinageId: 41, utilisateurId: 7 }
  const propose = await lireBrouillonServeur({ lire, calepinageId: 41, hashBase: 'E1', base, utilisateurId: 7 })
  assert.equal(propose.serveur, true)
  assert.equal(propose.cePoste, true, 'écrit par ce navigateur : même poste')
  assert.equal(brouillonEcritParCePoste(base, ids, serveur.horodatage), true)
  // Un autre compte sur le même navigateur n'est pas « ce poste ».
  const autreCompte = await lireBrouillonServeur({ lire, calepinageId: 41, hashBase: 'E1', base, utilisateurId: 8 })
  assert.notEqual(autreCompte.cePoste, true)
  // Un brouillon d'un autre poste (horodatage jamais écrit ici) reste annoncé comme tel.
  const etranger = await lireBrouillonServeur({
    lire: () => Promise.resolve({ data: { ...serveur, horodatage: '2026-12-05T11:00:00Z' } }),
    calepinageId: 41, hashBase: 'E1', base, utilisateurId: 7,
  })
  assert.notEqual(etranger.cePoste, true)
  // Sans stockage (hors ligne, navigation privée) : comportement d'avant.
  const sans = await lireBrouillonServeur({ lire, calepinageId: 41, hashBase: 'E1' })
  assert.notEqual(sans.cePoste, true)
})

test('Lot 69 — un brouillon serveur du même compte ne dit jamais « autre poste » : qui et quand (date + heure)', () => {
  const b = { serveur: true, horodatage: '2026-12-05T14:10:00Z', layout: {} }
  const l = libelleBrouillonPropose(b, { nom: 'Amal Idrissi' })
  assert.match(l.titre, /^Brouillon non enregistré du \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}$/)
  assert.doesNotMatch(JSON.stringify(l), /autre poste/i)
  assert.match(l.lieu, /Amal Idrissi/)
  assert.match(libelleBrouillonPropose({ ...b, cePoste: true }).lieu, /cet appareil/)
  assert.equal(libelleBrouillonPropose({ horodatage: 'illisible' }).titre, 'Brouillon non enregistré')
  assert.equal(nomCompletUtilisateur({ first_name: 'Amal', last_name: 'Idrissi' }), 'Amal Idrissi')
  assert.equal(nomCompletUtilisateur(null), '')
})

test('ACAL400 — un PUT brouillon refusé (400, pan de plus de 10 hectares) est DIT avec la phrase du serveur, puis levé au PUT suivant qui passe', async () => {
  const phrase = 'Le pan « Zone 3 » n’est pas enregistré : son tracé dépasse 10 hectares. Zoomez sur le toit, effacez ce pan et retracez-le.'
  const dits = []
  let refuser = true
  const local = stockageFactice()
  const miroir = creerStockageMiroir({
    base: local, calepinageId: 41, signaler: (m) => dits.push(m),
    envoyer: () => (refuser
      ? Promise.reject({ response: { status: 400, data: { 'layout.zones.2.vertices': phrase } } })
      : Promise.resolve()),
  })
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'abc' })
  const corps = JSON.stringify({ layout: { zones: [] }, horodatage: '2026-12-21T10:00:00.000Z' })
  miroir.setItem(cle, corps)
  miroir.setItem(cle, corps)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(dits, [phrase], 'dit une fois, avec la phrase du serveur, jamais un numéro')
  assert.ok(lireBrouillon(local, cle), 'la copie locale reste intacte')
  refuser = false
  miroir.setItem(cle, corps)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(dits, [phrase, null])
})

test('ACAL400 — deux miroirs successifs partageant le même `signaler` : le premier envoi réussi du second lève le refus du premier', async () => {
  const dits = []
  const phrase = 'Le pan « Zone 3 » n’est pas enregistré : son tracé dépasse 10 hectares.'
  const cle = construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'abc' })
  const corps = JSON.stringify({ layout: { zones: [] }, horodatage: '2026-12-21T10:00:00.000Z' })
  const refuse = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 41, signaler: (m) => dits.push(m),
    envoyer: () => Promise.reject({ response: { status: 400, data: { champ: phrase } } }),
  })
  refuse.setItem(cle, corps)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(dits, [phrase])
  const neuf = creerStockageMiroir({
    base: stockageFactice(), calepinageId: 41, signaler: (m) => dits.push(m),
    envoyer: () => Promise.resolve(),
  })
  neuf.setItem(cle, corps)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(dits, [phrase, null])
})

test('P88-Y2 — page fermée avant le sondage : le brouillon est écrit tout de suite, plus rien après arreter()', () => {
  const storage = stockageFactice()
  const { minuteur } = minuteurFactice()
  const fenetre = Object.assign(new EventTarget(), { document: { visibilityState: 'visible' } })
  let layout = { zones: [] }
  const gestionnaire = creerGestionnaireBrouillon({
    storage, calepinageId: 1, utilisateurId: 2, hashBase: 'h', obtenirLayout: () => layout, minuteur, fenetre,
  })
  gestionnaire.demarrer()
  layout = { zones: [{ id: 'z1' }] } // le tracé vient d'être fermé : aucun tic n'a encore passé
  fenetre.dispatchEvent(new Event('visibilitychange'))
  assert.equal(storage._donnees.size, 0, 'page toujours visible : rien')
  fenetre.dispatchEvent(new Event('pagehide'))
  assert.equal(storage._donnees.size, 1)
  gestionnaire.arreter()
  gestionnaire.effacer()
  layout = { zones: [{ id: 'z2' }] }
  fenetre.dispatchEvent(new Event('pagehide'))
  assert.equal(storage._donnees.size, 0)
})

test('Constat 6 — quitter l’atelier (démontage) écrit ce qui a changé depuis la dernière écriture, une fois, et rien sans geste', async () => {
  const ouvrir = (calepinageId) => {
    const etat = { layout: { zones: [] }, suivi: { geste: false } }
    const storage = stockageFactice()
    let ecritures = 0
    const { setItem } = storage
    storage.setItem = (cle, valeur) => { if (cle.startsWith('calepinage_brouillon:')) ecritures += 1; setItem(cle, valeur) }
    const fenetre = new EventTarget()
    const gestionnaire = creerGestionnaireBrouillon({
      storage, calepinageId, utilisateurId: 2, hashBase: 'h', obtenirLayout: () => etat.layout, minuteur: minuteurFactice().minuteur, fenetre,
      aucunGeste: () => etat.suivi?.geste === false, // comme l'écran : son suivi est retiré AVANT l'arrêt du gestionnaire
    })
    gestionnaire.demarrer()
    return { etat, storage, fenetre, gestionnaire, ecritures: () => ecritures }
  }
  const a = ouvrir(51)
  a.fenetre.dispatchEvent(new Event('pointerdown')); a.etat.suivi.geste = true
  await new Promise((r) => setTimeout(r, 0))
  a.etat.layout = { zones: [{ id: 'dernier-trace' }] } // aucun tic avant de partir
  a.etat.suivi = null
  a.gestionnaire.arreter(); a.gestionnaire.arreter()
  assert.equal(lireBrouillon(a.storage, a.gestionnaire.cle)?.layout.zones[0].id, 'dernier-trace')
  assert.equal(a.ecritures(), 1)
  // Sans geste, ce que l'outil réécrit tout seul n'est pas un travail à garder.
  const b = ouvrir(52)
  b.etat.layout = { zones: [{ id: 'recalcul' }] }
  b.etat.suivi = null
  b.gestionnaire.arreter()
  assert.equal(b.ecritures(), 0)
  // Rien de neuf depuis la dernière écriture : aucune écriture de plus. Jamais démarré : rien.
  const c = ouvrir(53)
  c.etat.suivi.geste = true
  c.etat.layout = { zones: [{ id: 'z1' }] }
  assert.equal(c.gestionnaire.notifierGeste(), true)
  c.etat.suivi = null
  c.gestionnaire.arreter()
  assert.equal(c.ecritures(), 1)
})

test('Constat 6 — clé neuve après un enregistrement : ce qui a changé pendant lui, écrit à l’arrêt sous l’ancienne clé, ne laisse aucun double', () => {
  const storage = stockageFactice()
  let layout = { zones: [] }
  const ouvrir = (hashBase, reference = null) => {
    const g = creerGestionnaireBrouillon({
      storage, calepinageId: 54, utilisateurId: 2, hashBase, obtenirLayout: () => layout, minuteur: minuteurFactice().minuteur, fenetre: null, referenceInitiale: () => reference,
    })
    g.demarrer()
    return g
  }
  const ancien = ouvrir('E1')
  const enregistre = { zones: [{ id: 'z1' }] }
  layout = { zones: [{ id: 'z1' }, { id: 'pendant-l-envoi' }] }
  ancien.effacerEtAmorcer(enregistre)
  ancien.arreter()
  const neuf = ouvrir('E2', hacherLayout(enregistre))
  assert.equal(neuf.notifierGeste(), true)
  assert.deepEqual([...storage._donnees.keys()], [neuf.cle])
  assert.equal(neuf.effacerEtAmorcer(layout), true)
  neuf.arreter()
  assert.equal(storage._donnees.size, 0)
})

/* ── R105-5 — le bandeau dit ce que le brouillon CONTIENT ─────────────────── */
test('R105-5 — résumé d’un brouillon : nombre de panneaux posés (pans + surfaces de pose) et étape où il a été écrit', () => {
  const layout = {
    zones: [
      { id: 'z1', geometry: { panels: [{ cx: 0, cy: 0 }, { cx: 1, cy: 0 }, { cx: 2, cy: 0 }] } },
      { id: 'z2', geometry: { count: 4 } }, // pose enregistrée sans liste : son compte
      { id: 'z3' }, // pan sans pose
    ],
    poseSurfaces: [{ engine: { modules: 5 } }, { engine: null }],
  }
  assert.deepEqual(resumerBrouillon({ layout, horodatage: 't', etape: 'panneaux' }), { panneaux: 12, etape: 'panneaux', texte: '12 panneaux posés · étape Panneaux' })
  assert.equal(resumerBrouillon({ layout: { zones: [{ geometry: { panels: [{}] } }] }, etape: 'toit' }).texte, '1 panneau posé · étape Toit')
  // Étape inconnue (brouillon d'avant, ou clé qui n'est pas une étape) : elle n'est pas inventée.
  assert.equal(resumerBrouillon({ layout: { zones: [] }, etape: 'ailleurs' }).texte, 'aucun panneau posé')
  assert.equal(resumerBrouillon({ layout: null }).texte, '')
  assert.equal(resumerBrouillon(null).texte, '')
})

test('R105-5 — l’étape voyage avec le brouillon : écrite par le gestionnaire, envoyée au serveur, relue des deux côtés', async () => {
  const base = stockageFactice()
  const envois = []
  const miroir = creerStockageMiroir({ base, calepinageId: 41, envoyer: (id, corps) => { envois.push(corps); return Promise.resolve() } })
  let layout = { zones: [{ id: 'z1' }] }
  let etape = 'toit'
  const gestionnaire = creerGestionnaireBrouillon({
    storage: miroir, calepinageId: 41, utilisateurId: 7, hashBase: 'E1', intervalleSecondes: null,
    obtenirLayout: () => layout, obtenirEtape: () => etape,
  })
  gestionnaire.notifierGeste() // amorce
  layout = { zones: [{ id: 'z1' }, { id: 'z2' }] }; etape = 'panneaux'
  assert.equal(gestionnaire.notifierGeste(), true)
  assert.equal(lireBrouillon(base, gestionnaire.cle).etape, 'panneaux')
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(envois.at(-1).etape, 'panneaux')
  // Relu du serveur : l'étape suit ; vide ou absente : pas de clé.
  const lire = (etapeServie) => () => Promise.resolve({ data: { layout, horodatage: 't', base_empreinte: 'E1', etape: etapeServie } })
  assert.equal((await lireBrouillonServeur({ lire: lire('panneaux'), calepinageId: 41, hashBase: 'E1' })).etape, 'panneaux')
  assert.equal('etape' in (await lireBrouillonServeur({ lire: lire(''), calepinageId: 41, hashBase: 'E1' })), false)
  // Un brouillon d'avant un changement fait ailleurs garde la sienne, proposé puis re-rangé.
  const propose = brouillonPerimeAProposer({ storage: base, calepinageId: 41, utilisateurId: 7, hashBase: 'E2' })
  assert.equal(propose.etape, 'panneaux')
  rebaserBrouillonPerime({ storage: base, calepinageId: 41, utilisateurId: 7, hashBase: 'E2' }, propose)
  assert.equal(lireBrouillon(base, construireCle({ calepinageId: 41, utilisateurId: 7, hashBase: 'E2' })).etape, 'panneaux')
})

/* ── R105-9 — le mot juste selon l'appareil ───────────────────────────────── */
test('R105-9 — « ce téléphone » ne se dit que sur un téléphone : ordinateur, tablette, ou « cet appareil » quand rien ne le dit', () => {
  const fenetre = (vraies) => ({ matchMedia: (requete) => ({ matches: vraies.some((v) => requete.includes(v)) && !(requete.includes('min-width') && !vraies.includes('large')) }) })
  assert.equal(nomDeCetAppareil(fenetre([])), 'cet ordinateur') // souris : pas « au doigt »
  assert.equal(nomDeCetAppareil(fenetre(['pointer: coarse'])), 'ce téléphone')
  assert.equal(nomDeCetAppareil(fenetre(['pointer: coarse', 'min-width', 'large'])), 'cette tablette')
  assert.equal(nomDeCetAppareil({}), 'cet appareil')
  assert.equal(nomDeCetAppareil(null), 'cet appareil')
  assert.equal(nomDeCetAppareil({ matchMedia: () => { throw new Error('refusé') } }), 'cet ordinateur')
})

test('Lot 69 — écran quitté pendant l’enregistrement : sa réussite efface le brouillon identique (local, serveur, lignée), jamais un contenu différent', async () => {
  const doc = (id) => ({ zones: [{ id }] })
  for (const [calepinageId, apresLeClic] of [[61, null], [62, 'geste-apres-le-clic']]) {
    const base = stockageFactice()
    const appels = []
    const storage = creerStockageMiroir({
      base, calepinageId, envoyer: (_id, corps) => { appels.push(`PUT ${corps.layout.zones[0].id}`) }, effacer: () => { appels.push('DELETE') },
    })
    const { minuteur } = minuteurFactice()
    let layout = doc('ouvert')
    const gestionnaire = creerGestionnaireBrouillon({ storage, calepinageId, utilisateurId: 7, hashBase: 'E1', obtenirLayout: () => layout, minuteur, fenetre: null, enregistrementEnCours: () => true })
    const ids = { calepinageId, utilisateurId: 7 }
    mettreDeCote(base, ids, { layout: doc('etat-ancien'), horodatage: '2026-10-05T08:00:00.000Z' })
    mettreDeCote(base, ids, { layout: doc('autre-travail'), horodatage: '2026-10-05T07:00:00.000Z' })
    ecrireBrouillon(base, gestionnaire.cle, doc('avant'), '2026-10-05T09:00:00.000Z', '', ['2026-10-05T08:00:00.000Z'])
    gestionnaire.demarrer()
    gestionnaire.solderSiParti(doc('envoye'))
    assert.ok(lireBrouillon(base, gestionnaire.cle), 'écran encore là : rien')
    suivre(ids, '2026-10-05T08:00:00.000Z') // le travail en cours continue ce brouillon
    layout = doc(apresLeClic ?? 'envoye')
    gestionnaire.arreter() // l'écran part, envoi en vol : dernière écriture
    ouvrirGarde(ids) // puis il a été rouvert : l'état d'ouverture du module est neuf
    gestionnaire.solderSiParti(doc('envoye'))
    await new Promise((r) => setTimeout(r, 0))
    const restes = [...base._donnees].filter(([k]) => /^calepinage_brouillon(_garde)?:/.test(k)).map(([, v]) => v).map((v) => JSON.parse(v).layout.zones[0].id).sort()
    if (apresLeClic) {
      assert.deepEqual(restes, ['autre-travail', 'etat-ancien', apresLeClic])
      assert.ok(!appels.includes('DELETE'))
    } else {
      assert.deepEqual(restes, ['autre-travail'])
      assert.equal(appels.at(-1), 'DELETE')
    }
  }
})
