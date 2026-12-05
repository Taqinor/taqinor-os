// NTMOB1 — tests de la file hors-ligne GÉNÉRALISÉE (multi-module).
// Run: node --test src/lib/offlineOutbox.test.mjs
//
// Le scénario du plan : une action CRM posée hors-ligne (noter un lead) est
// mise en file, puis appliquée UNE SEULE FOIS à la reconnexion — même si le
// flush est rejoué deux fois (réponse serveur perdue, onglet rechargé…).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BinaryOutbox, OFFLINE_MODULES, Outbox, countByPayloadKey, discardModuleOp,
  flushModuleOutboxes, getModuleOutbox, notifyOfflineOutboxChange,
  onOfflineOutboxChange, oublierFilesModules, pendingCountByTarget, pendingModuleOps,
  purgeModuleOutboxes, queueIfOffline, queueOperation, setModuleSender,
} from './offlineOutbox.js'
// L'ancien chemin terrain doit rester utilisable — il RÉEXPORTE ce moteur.
import { Outbox as OutboxTerrain } from '../features/installations/offline/outbox.js'

// Serveur factice : dédoublonne par client_op_id (contrat d'idempotence du
// point de synchro `POST /offlinesync/operations/batch/`).
function fakeServer({ refuse = () => null, perdreLaReponse = false } = {}) {
  const applied = []      // ops réellement APPLIQUÉES (l'effet métier)
  const vues = new Set()
  let perdre = perdreLaReponse
  const sender = async (ops) => {
    const results = ops.map((op) => {
      const motif = refuse(op)
      if (motif) return { client_op_id: op.client_op_id, status: 'error', error: motif }
      if (vues.has(op.client_op_id)) {
        return { client_op_id: op.client_op_id, status: 'replayed', result: {} }
      }
      vues.add(op.client_op_id)
      applied.push(op)
      return { client_op_id: op.client_op_id, status: 'applied', result: {} }
    })
    if (perdre) {
      // L'effet a eu lieu côté serveur mais la réponse n'arrive jamais : le
      // terminal garde l'op en file et la rejouera.
      perdre = false
      throw Object.assign(new Error('réseau coupé'), { response: undefined })
    }
    return { results }
  }
  return { sender, applied, vues }
}

async function reset() {
  await purgeModuleOutboxes()
  setModuleSender()
}

test('les modules déclarés sont ceux du backend (OfflineOperation.Module)', () => {
  assert.deepEqual(OFFLINE_MODULES,
    ['crm', 'ventes', 'stock', 'installations', 'sav', 'visites'])
  assert.throws(() => getModuleOutbox('marketing'), /Module hors-ligne inconnu/)
})

test('UN SEUL moteur : le chemin terrain réexporte la même classe', () => {
  assert.equal(OutboxTerrain, Outbox)
})

test('une op filée porte sa clé, son module, sa cible et son horodatage', async () => {
  await reset()
  const id = await queueOperation('crm', 'crm.lead.noter',
    { lead: 7, body: 'Client rappelé depuis le toit' }, { target: 7 })
  const ops = await pendingModuleOps()
  assert.equal(ops.length, 1)
  const [op] = ops
  assert.equal(op.client_op_id, id)
  assert.equal(op.module, 'crm')
  assert.equal(op.op_type, 'crm.lead.noter')
  assert.equal(op.target, 7)
  assert.ok(op.queued_at, 'l’horodatage terminal accompagne l’op')
  await reset()
})

test('appliquée UNE SEULE FOIS même si le flush est rejoué deux fois', async () => {
  await reset()
  const serveur = fakeServer()
  setModuleSender(serveur.sender)
  await queueOperation('crm', 'crm.lead.noter', { lead: 7, body: 'Note' }, { target: 7 })

  const premier = await flushModuleOutboxes()
  assert.equal(premier.flushed, 1)
  assert.equal((await pendingModuleOps()).length, 0)

  // Rejeu complet : plus rien en file, donc AUCUN second effet.
  const second = await flushModuleOutboxes()
  assert.equal(second.flushed, 0)
  assert.equal(serveur.applied.length, 1, 'l’effet métier n’a lieu qu’une fois')
  await reset()
})

test('réponse serveur perdue : l’op reste en file et le rejeu est un no-op', async () => {
  await reset()
  const serveur = fakeServer({ perdreLaReponse: true })
  setModuleSender(serveur.sender)
  await queueOperation('crm', 'crm.lead.noter', { lead: 7, body: 'Note' }, { target: 7 })

  await flushModuleOutboxes()                       // effet appliqué, réponse perdue
  assert.equal((await pendingModuleOps()).length, 1, 'rien n’est perdu')

  const rejeu = await flushModuleOutboxes()          // le serveur répond « replayed »
  assert.equal(rejeu.flushed, 1)
  assert.equal((await pendingModuleOps()).length, 0)
  assert.equal(serveur.applied.length, 1, 'toujours UN SEUL effet métier')
  await reset()
})

test('op refusée : elle ne disparaît jamais en silence (VX119)', async () => {
  await reset()
  const serveur = fakeServer({ refuse: () => 'Lead inconnu.' })
  setModuleSender(serveur.sender)
  const id = await queueOperation('crm', 'crm.lead.noter', { lead: 999, body: 'x' },
    { target: 999 })

  const res = await flushModuleOutboxes()
  assert.equal(res.failed, 1)
  const [op] = await pendingModuleOps()
  assert.equal(op.serverError, 'Lead inconnu.')
  assert.equal(op.attempts, 1)

  // Seul un abandon EXPLICITE la retire.
  await discardModuleOp(id)
  assert.equal((await pendingModuleOps()).length, 0)
  await reset()
})

test('compteur par enregistrement pour le badge de liste (NTMOB24)', async () => {
  await reset()
  await queueOperation('crm', 'crm.lead.noter', { lead: 7, body: 'a' }, { target: 7 })
  await queueOperation('crm', 'crm.lead.tag', { lead: 7, tag: 'chaud' }, { target: 7 })
  await queueOperation('crm', 'crm.lead.noter', { lead: 9, body: 'b' }, { target: 9 })
  await queueOperation('crm', 'crm.lead.noter', { lead: 0, body: 'sans cible' })

  const compte = await pendingCountByTarget('crm')
  assert.equal(compte.get('7'), 2)
  assert.equal(compte.get('9'), 1)
  assert.equal(compte.size, 2, 'une op sans cible n’apparaît sur aucune ligne')
  // Un module jamais utilisé n'ouvre aucune file (donc aucun compteur).
  assert.equal((await pendingCountByTarget('stock')).size, 0)
  await reset()
})

test('queueIfOffline : file sur panne réseau, relance une erreur applicative', async () => {
  await reset()
  const reseauKo = async () => { throw Object.assign(new Error('offline'), { response: undefined }) }
  const refus = async () => { throw Object.assign(new Error('400'), { response: { status: 400 } }) }

  const file = await queueIfOffline('crm', reseauKo, 'crm.lead.noter',
    { lead: 7, body: 'x' }, { target: 7 })
  assert.equal(file.queued, true)
  assert.equal((await pendingModuleOps()).length, 1)

  await assert.rejects(() => queueIfOffline('crm', refus, 'crm.lead.noter',
    { lead: 7, body: 'x' }, { target: 7 }), /400/)
  assert.equal((await pendingModuleOps()).length, 1, 'un refus 4xx n’est jamais filé')

  const ok = await queueIfOffline('crm', async () => 'fait', 'crm.lead.noter', {})
  assert.deepEqual(ok, { queued: false, data: 'fait' })
  await reset()
})

test('les abonnés (badge d’en-tête, badges de liste) sont notifiés', async () => {
  await reset()
  let appels = 0
  const desabonner = onOfflineOutboxChange(() => { appels += 1 })
  await queueOperation('crm', 'crm.lead.noter', { lead: 7, body: 'x' }, { target: 7 })
  assert.equal(appels, 1)
  // La file TERRAIN (autre module de code) signale son changement par ce même
  // canal : un seul badge, une seule notification.
  notifyOfflineOutboxChange()
  assert.equal(appels, 2)
  desabonner()
  await queueOperation('crm', 'crm.lead.noter', { lead: 7, body: 'y' }, { target: 7 })
  assert.equal(appels, 2, 'le désabonnement coupe bien la notification')
  await reset()
})

test('NTMOB24 — comptage par clé de corps (file terrain : payload.chantier)', () => {
  const compte = countByPayloadKey([
    { payload: { chantier: 9 } },
    { payload: { chantier: 9 } },
    { payload: { chantier: 12 } },
    { payload: { intervention: 3 } },   // autre clé : ignorée
    { payload: {} },
    {},                                  // op sans corps : jamais un plantage
  ], 'chantier')
  assert.equal(compte.get('9'), 2)
  assert.equal(compte.get('12'), 1)
  assert.equal(compte.size, 2)
  assert.equal(countByPayloadKey(undefined, 'chantier').size, 0)
})

// ADEP17 — file sûre entre onglets et entre appels concurrents. Magasin PARTAGÉ à 5 ms
// de latence (imite IndexedDB) ; `avecUpdate: false` = magasin load/save nu (repli verrouillé).
function storePartage({ avecUpdate = true } = {}) {
  let data = []
  let chaine = Promise.resolve()
  const attendre = () => new Promise((r) => setTimeout(r, 5))
  const s = {
    async load() { await attendre(); return structuredClone(data) },
    async save(ops) { await attendre(); data = structuredClone(ops) },
    contenu: () => data.map((o) => o.client_op_id),
  }
  if (avecUpdate) {
    s.update = (fn) => {
      const p = chaine.then(async () => {
        await attendre()
        data = structuredClone(fn(structuredClone(data)))
        return structuredClone(data)
      })
      chaine = p.catch(() => {})
      return p
    }
  }
  return s
}

for (const avecUpdate of [true, false]) {
  const etiquette = avecUpdate ? 'update atomique' : 'repli load/save verrouillé'

  test(`deux onglets : aucune op écrasée (${etiquette})`, async () => {
    const store = storePartage({ avecUpdate })
    const A = new Outbox({ store, sender: async () => ({ results: [] }) })
    const B = new Outbox({ store, sender: async () => ({ results: [] }) })
    await A.enqueue('t.op', {}, { clientOpId: 'a0' })
    await B.enqueue('t.op', {}, { clientOpId: 'b1' })
    await A.enqueue('t.op', {}, { clientOpId: 'a2' })
    assert.deepEqual(store.contenu(), ['a0', 'b1', 'a2'])
    // Persistance : un onglet neuf voit tout.
    const C = new Outbox({ store })
    assert.deepEqual((await C.pending()).map((o) => o.client_op_id), ['a0', 'b1', 'a2'])
  })

  test(`enqueue concurrents au premier accès (${etiquette})`, async () => {
    const store = storePartage({ avecUpdate })
    const o = new Outbox({ store })
    await Promise.all([
      o.enqueue('t.op', {}, { clientOpId: 'x1' }),
      o.enqueue('t.op', {}, { clientOpId: 'x2' }),
    ])
    assert.deepEqual(store.contenu().sort(), ['x1', 'x2'])
  })

  test(`le flush d'un onglet n'efface pas l'op d'un autre (${etiquette})`, async () => {
    const store = storePartage({ avecUpdate })
    let ouvrir
    const porte = new Promise((r) => { ouvrir = r })
    let appels = 0
    const sender = async (ops) => {
      appels += 1
      // 2e envoi (l'op de B) : coupure réseau, pour isoler la conservation de b1
      if (appels > 1) throw new Error('réseau coupé')
      await porte                         // le réseau « répond » plus tard
      return { results: ops.map((op) => ({ client_op_id: op.client_op_id, status: 'applied' })) }
    }
    const A = new Outbox({ store, sender })
    const B = new Outbox({ store, sender })
    await A.enqueue('t.op', {}, { clientOpId: 'a0' })
    const flushA = A.flush()
    await new Promise((r) => setTimeout(r, 30))   // A a lu a0 et attend le réseau
    await B.enqueue('t.op', {}, { clientOpId: 'b1' })
    ouvrir()
    const res = await flushA
    assert.equal(res.flushed, 1)
    assert.deepEqual(store.contenu(), ['b1'], 'l’op de B n’est jamais perdue')
  })
}

test('BinaryOutbox : deux enqueue concurrents sont tous deux conservés', async () => {
  const store = storePartage()
  const a = new BinaryOutbox({ store })
  const b = new BinaryOutbox({ store })
  const buf = () => new Uint8Array([1, 2, 3]).buffer
  await Promise.all([
    a.enqueue('photo', {}, { bytes: buf() }, { clientOpId: 'p1' }),
    b.enqueue('photo', {}, { bytes: buf() }, { clientOpId: 'p2' }),
  ])
  assert.deepEqual(store.contenu().sort(), ['p1', 'p2'])
})

// ADEP18 — une erreur HTTP non transitoire du lot (4xx hors 401/408/429) n'est pas une
// coupure réseau : les ops du lot sont MARQUÉES (visibles, abandonnables), et une op
// refusée en tête ne bloque plus les suivantes. 5xx / réseau : réessai sans marque.
const erreurHttp = (status, detail) => Object.assign(new Error(`HTTP ${status}`), {
  response: { status, data: detail ? { detail } : {} },
})

test('lot refusé en 400 : ops marquées serverError (ADEP18)', async () => {
  const store = storePartage()
  const ob = new Outbox({ store, sender: async () => { throw erreurHttp(400, 'Aucune société') } })
  for (const id of ['o1', 'o2', 'o3']) await ob.enqueue('t.op', {}, { clientOpId: id })
  let res
  for (let i = 0; i < 3; i += 1) res = await ob.flush()
  assert.equal(res.remaining, 3)
  const echecs = await ob.failed()
  assert.equal(echecs.length, 3, 'les 3 ops sont visibles comme refusées')
  assert.ok(echecs.every((o) => o.serverError === 'Aucune société' && o.attempts === 3))
  // Persistance : un onglet neuf retrouve marques et compteur.
  const autre = new Outbox({ store })
  assert.equal((await autre.failed()).length, 3)
  await ob.discard('o1')
  assert.equal((await ob.failed()).length, 2, 'abandonnable')
})

test('op refusée en tête : les suivantes partent (ADEP18)', async () => {
  const store = storePartage()
  const envoyes = []
  const sender = async (ops) => {
    envoyes.push(ops.map((o) => o.client_op_id))
    return { results: ops.map((o) => ({ client_op_id: o.client_op_id, status: 'applied' })) }
  }
  const ob = new Outbox({ store, sender })
  await ob.enqueue('t.op', {}, { clientOpId: 'refusee' })
  // marquée refusée par un flush antérieur
  await store.update((cur) => cur.map((o) => ({ ...o, serverError: 'Refusée', attempts: 1 })))
  await ob.enqueue('t.op', {}, { clientOpId: 'suite1' })
  await ob.enqueue('t.op', {}, { clientOpId: 'suite2' })
  const res = await ob.flush()
  assert.deepEqual(envoyes, [['suite1', 'suite2']], 'l’op marquée est sautée')
  assert.equal(res.flushed, 2)
  assert.deepEqual(store.contenu(), ['refusee'])
})

test('5xx et réseau : réessai sans marque (ADEP18)', async () => {
  for (const erreur of [erreurHttp(503), erreurHttp(401), erreurHttp(429), new Error('réseau')]) {
    const ob = new Outbox({ store: storePartage(), sender: async () => { throw erreur } })
    await ob.enqueue('t.op', {}, { clientOpId: 'a' })
    const res = await ob.flush()
    assert.equal(res.remaining, 1)
    assert.equal((await ob.failed()).length, 0, 'aucune marque')
    // ACHT128 : un 503 est réessayé et COMPTÉ (attempts 1, aucune marque) ; 401/429/réseau : non comptés.
    assert.equal((await ob.pending())[0].attempts, erreur.response?.status === 503 ? 1 : undefined)
  }
})

// ADEP16 — un timeout APRES l'effet serveur ne doit jamais produire un second effet :
// la MEME cle d'idempotence voyage avec l'appel en ligne et avec l'op mise en file.
test('queueIfOffline : timeout après effet serveur → une seule application (ADEP16)', async () => {
  await reset()
  const serveur = fakeServer()           // idempotent par client_op_id
  setModuleSender(serveur.sender)
  const ecritures = []                   // clés vues par l'appel EN LIGNE
  const appelEnLigne = async (clientOpId) => {
    // l'effet a lieu côté serveur (dédoublonné par clé), la réponse n'arrive jamais
    if (!serveur.vues.has(clientOpId)) {
      serveur.vues.add(clientOpId)
      serveur.applied.push({ client_op_id: clientOpId, via: 'en ligne' })
    }
    ecritures.push(clientOpId)
    throw Object.assign(new Error('timeout of 20000ms exceeded'), { code: 'ECONNABORTED' })
  }
  const r = await queueIfOffline('visites', appelEnLigne, 'visite.mesures',
    { visite: 1, categorie: 'toit', valeurs: { a: 1 } }, { target: 1 })
  assert.equal(r.queued, true)
  assert.ok(ecritures[0], 'l’appel en ligne reçoit une clé d’idempotence')
  assert.equal(r.clientOpId, ecritures[0], 'l’op filée porte la clé de l’appel en ligne')
  const [op] = await pendingModuleOps()
  assert.equal(op.client_op_id, ecritures[0])

  await flushModuleOutboxes()
  assert.equal(serveur.applied.length, 1, 'UN effet pour UNE action')
  assert.equal((await pendingModuleOps()).length, 0)
  await reset()
})

// AVIS49 — démarrage à FROID : la page se recharge, aucune file n'est encore ouverte
// dans la mémoire de la page, mais l'op est PERSISTÉE (IndexedDB / localStorage).
// Le vidage et la lecture doivent ouvrir chaque file, jamais sauter celles « jamais
// utilisées » dans cette page (T1-F1-012 : l'op `visite.mesures` restait sur l'appareil).
test('AVIS49 — démarrage à froid : la file persistée est lue et vidée', async () => {
  await reset()
  const disque = new Map()
  globalThis.localStorage = {
    getItem: (k) => (disque.has(k) ? disque.get(k) : null),
    setItem: (k, v) => { disque.set(k, String(v)) },
    removeItem: (k) => { disque.delete(k) },
  }
  try {
    oublierFilesModules()
    await queueOperation('visites', 'visite.terminer', { visite: 49 }, { target: 49 })
    oublierFilesModules() // page neuve : mémoire des files vidée, disque intact
    const enAttente = await pendingModuleOps()
    assert.deepEqual(enAttente.map((o) => [o.module, o.op_type]), [['visites', 'visite.terminer']])
    oublierFilesModules()
    const serveur = fakeServer()
    setModuleSender(serveur.sender)
    const res = await flushModuleOutboxes()
    assert.equal(serveur.applied.length, 1, 'l’op persistée part au premier vidage')
    assert.equal(res.flushed, 1)
    oublierFilesModules()
    assert.equal((await pendingModuleOps()).length, 0, 'la file persistée est vide')
  } finally {
    delete globalThis.localStorage
    oublierFilesModules()
    await reset()
  }
})
