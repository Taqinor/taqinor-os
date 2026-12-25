// Course pré-auth → post-auth du refresh 401 (e2e auth.setup, run CI
// 34698649953 du 12/09/2026) : un 401 PRÉ-connexion (les providers globaux de
// /login tirent des endpoints authentifiés) déclenche un POST /token/refresh/ ;
// l'utilisateur se connecte PENDANT qu'il est en vol ; l'échec 401 du refresh
// retombe APRÈS le login réussi — les gardes du bridge passent alors (plus sur
// /login, session active) et la session NEUVE était « expirée » à tort.
// Contrat : les DEUX clients (axios.js, iaApi.js) figent l'état de session
// AVANT le refresh et, si une session est APPARUE pendant le vol, REJOUENT la
// requête au lieu d'appeler emitSessionExpired().
// Verified against SOURCE (no node_modules in worktree lanes — axios.js pulle
// ../lib/toast → sonner/React, inexécutable seul) :
//   node --test src/api/axiosRefreshRace.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import { estPanneDeRefresh, reprendreApresPanne } from './refreshCoordinator.js'
import {
  ENTETE_PASSE_OUTRE, avecPasseOutre, brancherDemandePasseOutre,
  demanderPasseOutre, effetDuPasseOutre, estRefusFranchissable, messageDuRefus,
  texteDuDialogue, rejeuAvecMotif,
  CHAMP_MOTIF_PASSE_OUTRE, rejeuSansMotif,
} from '../lib/passeOutre.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const CLIENTS = {
  'axios.js': readFileSync(join(HERE, 'axios.js'), 'utf8'),
  'iaApi.js': readFileSync(join(HERE, 'iaApi.js'), 'utf8'),
}

for (const [nom, src] of Object.entries(CLIENTS)) {
  test(`${nom} : fige l'état de session AVANT le refresh 401`, () => {
    assert.match(src, /const sessionAvantRefresh = sessionEstActive\(\)/)
    // Le gel précède l'appel au refresh partagé.
    const gelIdx = src.indexOf('const sessionAvantRefresh')
    const refreshIdx = src.indexOf('await refreshSession(ORIGIN)')
    assert.ok(gelIdx !== -1 && refreshIdx !== -1 && gelIdx < refreshIdx)
  })

  test(`${nom} : une session APPARUE pendant le refresh rejoue au lieu d'expirer`, () => {
    assert.match(src, /if \(!sessionAvantRefresh && sessionEstActive\(\)\)/)
    // La garde de rejeu précède emitSessionExpired() : le monde d'avant ne
    // tue jamais la session naissante.
    const gardeIdx = src.indexOf('!sessionAvantRefresh && sessionEstActive()')
    const emitIdx = src.indexOf('emitSessionExpired()')
    assert.ok(gardeIdx !== -1 && emitIdx !== -1 && gardeIdx < emitIdx)
  })

  test(`${nom} : importe sessionEstActive depuis le bridge (source vivante, jamais une copie)`, () => {
    assert.match(src, /import \{ emitSessionExpired, sessionEstActive \} from '\.\.\/providers\/session-bridge'/)
  })
}

// ── ERR-JPB-REFRESH-MUET-SESSION-EXPIREE ────────────────────────────────────
// Un refresh qui échoue pour une raison RÉSEAU (502 de déploiement, coupure,
// délai) n'est pas une session expirée : la modale « reconnectez-vous » ne
// s'ouvre que sur un vrai refus (401/403), et la panne laisse une ligne.

for (const [nom, src] of Object.entries(CLIENTS)) {
  test(`${nom} : une panne du refresh journalise et reprend AVANT toute expiration`, () => {
    const prise = src.indexOf('catch (errRefresh)')
    assert.notEqual(prise, -1)
    assert.match(src, /estPanneDeRefresh\(errRefresh\)/)
    assert.match(src, /signalerErreurRequete\(errRefresh, \{ sessionEstActive \}\)/)
    assert.match(src, /return reprendreApresPanne\(ORIGIN, \{/)
    assert.ok(prise < src.indexOf('emitSessionExpired()'))
  })
}

test('refreshSession() borne le refresh par un délai (axios brut : aucun délai hérité)', () => {
  const source = readFileSync(join(HERE, 'refreshCoordinator.js'), 'utf8')
  assert.match(source, /withCredentials: true, timeout: DELAI_REFRESH_MS/)
})

test('estPanneDeRefresh() : réseau, délai, 5xx et 429 sont des pannes ; 401/403/400 un vrai refus', () => {
  for (const err of [
    { code: 'ERR_NETWORK' },
    { code: 'ECONNABORTED' },
    { response: { status: 502 } },
    { response: { status: 503 } },
    { response: { status: 429 } },
  ]) assert.equal(estPanneDeRefresh(err), true, JSON.stringify(err))
  for (const statut of [400, 401, 403]) {
    assert.equal(estPanneDeRefresh({ response: { status: statut } }), false, String(statut))
  }
})

function bancReprise(resultatRefresh) {
  const banc = { pauses: [], rejeux: 0, expirations: 0, signalements: [] }
  banc.options = {
    rafraichir: resultatRefresh,
    attendre: (ms) => { banc.pauses.push(ms); return Promise.resolve() },
    rejouer: () => { banc.rejeux += 1; return Promise.resolve('reponse') },
    expirer: () => { banc.expirations += 1 },
    signaler: (e) => { banc.signalements.push(e) },
  }
  return banc
}

test('reprendreApresPanne() : réseau revenu → la requête est rejouée, aucune modale', async () => {
  const banc = bancReprise(() => Promise.resolve())
  assert.equal(await reprendreApresPanne('', banc.options), 'reponse')
  assert.equal(banc.pauses.length, 1)
  assert.equal(banc.rejeux, 1)
  assert.equal(banc.expirations, 0)
  assert.equal(banc.signalements.length, 0)
})

test('reprendreApresPanne() : panne persistante → signalée et rejetée, JAMAIS une expiration', async () => {
  const panne = { code: 'ERR_NETWORK' }
  const banc = bancReprise(() => Promise.reject(panne))
  await assert.rejects(reprendreApresPanne('', banc.options), (e) => e === panne)
  assert.equal(banc.expirations, 0)
  assert.equal(banc.rejeux, 0)
  assert.deepEqual(banc.signalements, [panne])
})

test('reprendreApresPanne() : au réessai un vrai 401 → la modale reste', async () => {
  const refus = { response: { status: 401 } }
  const banc = bancReprise(() => Promise.reject(refus))
  await assert.rejects(reprendreApresPanne('', banc.options), (e) => e === refus)
  assert.equal(banc.expirations, 1)
  assert.equal(banc.signalements.length, 0)
})

// ── Même intercepteur de réponse : le passe-outre du directeur ──────────────
/* Passe-outre du directeur (03/12/2026) : l'écran ne propose de passer outre
   que ce que le serveur a marqué, une seule fois par requête, et répond
   « non » tant qu'aucun dialogue n'est branché. */

const refusDeGel = (data, config = {}) => ({ response: { status: 409, data }, config })

test('un 409 marqué par le serveur est franchissable', () => {
  assert.equal(estRefusFranchissable(refusDeGel({ detail: 'Figé.', passe_outre: 'directeur' })), true)
})

test('un 409 non marqué, un autre statut ou une autre valeur ne le sont pas', () => {
  assert.equal(estRefusFranchissable(refusDeGel({ detail: 'Figé.' })), false)
  assert.equal(estRefusFranchissable(refusDeGel({ detail: 'Figé.', passe_outre: true })), false)
  assert.equal(estRefusFranchissable({ response: { status: 403, data: { passe_outre: 'directeur' } } }), false)
  assert.equal(estRefusFranchissable({}), false)
  assert.equal(estRefusFranchissable(undefined), false)
})

test('un rejeu refusé à son tour ne se repropose pas', () => {
  const config = avecPasseOutre({})
  assert.equal(estRefusFranchissable(refusDeGel({ passe_outre: 'directeur' }, config)), false)
})

test('messageDuRefus : la phrase du serveur, sinon un repli', () => {
  assert.equal(messageDuRefus(refusDeGel({ detail: ' Cet acte est signé. ' })), 'Cet acte est signé.')
  assert.equal(messageDuRefus(refusDeGel({})), 'Ce document est figé.')
  assert.equal(messageDuRefus(refusDeGel({ detail: ['x'] })), 'Ce document est figé.')
})

test('texteDuDialogue reprend la phrase du serveur et annonce le journal', () => {
  const t = texteDuDialogue('Cet acte est signé.')
  assert.match(t.description, /^Cet acte est signé\. /)
  assert.match(t.description, /journal d'activité/)
  assert.equal(t.confirmLabel, 'Passer outre')
})

test('la conséquence annoncée par le serveur est relue entre le refus et la règle', () => {
  const erreur = refusDeGel({ detail: 'Cet acte est émis.', passe_outre: 'directeur', passe_outre_effet: ' Le contrat sera réémis en version 3. ' })
  assert.equal(effetDuPasseOutre(erreur), 'Le contrat sera réémis en version 3.')
  assert.equal(effetDuPasseOutre(refusDeGel({ passe_outre: 'directeur' })), '')
  assert.equal(effetDuPasseOutre(refusDeGel({ passe_outre_effet: ['x'] })), '')
  const t = texteDuDialogue(messageDuRefus(erreur), effetDuPasseOutre(erreur))
  assert.match(t.description, /^Cet acte est émis\. Le contrat sera réémis en version 3\. Le geste sera inscrit au journal d'activité\.$/)
  const deja = texteDuDialogue('Saut refusé', "Le saut sera inscrit à l'historique du chantier.")
  assert.equal(deja.description, "Saut refusé. Le saut sera inscrit à l'historique du chantier.")
  // P95-08 — un point final manquant ne colle pas deux phrases.
  assert.match(texteDuDialogue('Devis accepté : révisez-le', 'Il reste accepté').description,
    /^Devis accepté : révisez-le\. Il reste accepté\. Le geste sera inscrit/)
})

test('passe-outre court (tour 6, C5-2) : une conséquence en une phrase suffit, sinon le refus reste dit', () => {
  const refus = (passe_outre_effet, config) => ({ config, response: { status: 409, data: { detail: 'Refusé : aucun bon envoyé. Créez-le.', passe_outre_effet } } })
  const une = "Le chantier passera à « Matériel commandé » sans bon envoyé ; ce sera inscrit à l'historique du chantier."
  const texte = (e) => texteDuDialogue(messageDuRefus(e), effetDuPasseOutre(e)).description
  assert.equal(texte(refus(une, { passeOutreCourt: true })), une)
  assert.equal(texte(refus(une, {})), `Refusé : aucun bon envoyé. Créez-le. ${une}`)
  assert.match(texte(refus('Trois étapes. Le stock sortira.', { passeOutreCourt: true })), /^Refusé : aucun bon envoyé\. .*Trois étapes\. Le stock sortira\./)
  assert.match(texte(refus(undefined, { passeOutreCourt: true })), /^Refusé/)
})

test('avecPasseOutre pose l’en-tête sur un objet simple et sur des AxiosHeaders', () => {
  const simple = avecPasseOutre({ headers: { 'Idempotency-Key': 'k' } })
  assert.equal(simple.headers[ENTETE_PASSE_OUTRE], 'directeur')
  assert.equal(simple.headers['Idempotency-Key'], 'k')
  assert.equal(simple._passeOutre, true)

  const poses = {}
  const axiosLike = avecPasseOutre({ headers: { set: (k, v) => { poses[k] = v } } })
  assert.equal(poses[ENTETE_PASSE_OUTRE], 'directeur')
  assert.equal(axiosLike._passeOutre, true)
})

test('sans dialogue branché la réponse est non', async () => {
  assert.equal(await demanderPasseOutre('Figé.'), false)
})

test('le dialogue branché décide ; seule une confirmation franche vaut oui', async () => {
  const recus = []
  let reponse = true
  const debrancher = brancherDemandePasseOutre((m, effet) => { recus.push(m); assert.equal(typeof effet, 'string'); return reponse })
  assert.equal(await demanderPasseOutre('Figé.', 'Effet.'), true)
  reponse = 'alternative'
  assert.equal(await demanderPasseOutre('Figé.'), false)
  reponse = Promise.reject(new Error('fermé'))
  assert.equal(await demanderPasseOutre('Figé.'), false)
  assert.deepEqual(recus, ['Figé.', 'Figé.', 'Figé.'])
  debrancher()
  assert.equal(await demanderPasseOutre('Figé.'), false)
})

test('un dialogue qui lève ne casse jamais la requête', async () => {
  const debrancher = brancherDemandePasseOutre(() => { throw new Error('boum') })
  assert.equal(await demanderPasseOutre('Figé.'), false)
  debrancher()
})

test('axios.js : le refus de gel marqué est proposé puis rejoué avec l’en-tête, une seule fois', () => {
  const src = CLIENTS['axios.js']
  assert.match(src, /if \(estRefusFranchissable\(error\)\) \{/)
  assert.match(src, /await demanderPasseOutre\(messageDuRefus\(error\), effetDuPasseOutre\(error\)\)/)
  assert.match(src, /return api\(avecPasseOutre\(originalRequest, motif\)\)/)
  assert.match(src, /if \(motifDemande\(error\)\) \{/)
  assert.match(src, /const sansMotif = rejeuSansMotif\(error\)\n\s+if \(sansMotif\) return api\(sansMotif\)/)
})

test('P42-05 puis décision du 25/12/2026 : le motif écrit part TOUJOURS dans le corps rejoué, et où le serveur le nomme', async () => {
  const debrancher = brancherDemandePasseOutre(() => ({ motif: '  Pose en avance ' }))
  const motif = await demanderPasseOutre('Une étape à la fois.')
  debrancher()
  assert.equal(motif, 'Pose en avance')
  // Motif facultatif (décision du fondateur) ; exigé seulement quand le serveur vient de le réclamer.
  assert.equal(texteDuDialogue('Figé.').motif, 'facultatif')
  assert.equal(texteDuDialogue('Figé.', '', true).motif, true)
  const vide = brancherDemandePasseOutre(() => ({ motif: ' ' }))
  assert.equal(await demanderPasseOutre('Figé.'), true)
  assert.equal(await demanderPasseOutre('Figé.', '', true), false)
  vide()

  // Décision du 25/12/2026 : écrit, le motif part dès le premier rejeu, sans attendre `motif_requis`.
  const config = avecPasseOutre({ data: '{"statut":"installe"}' }, motif)
  assert.deepEqual(config.data, { statut: 'installe', [CHAMP_MOTIF_PASSE_OUTRE]: 'Pose en avance' })
  assert.equal(CHAMP_MOTIF_PASSE_OUTRE, 'motif_passe_outre')
  // Sans corps (DELETE) : le motif fait le corps. Motif vide : corps intact, rien d'ajouté.
  assert.deepEqual(avecPasseOutre({}, 'x').data, { motif_passe_outre: 'x' })
  assert.equal(avecPasseOutre({ data: '{"statut":"installe"}' }, '  ').data, '{"statut":"installe"}')
  assert.equal(avecPasseOutre({ data: '{"statut":"installe"}' }).data, '{"statut":"installe"}')
  // Route qui refuse la clé (400 qui la nomme) : UN rejeu sans elle, jamais deux ; tout autre 400 reste un refus.
  const strict = (data, cfg) => ({ config: cfg, response: { status: 400, data } })
  const cfgStrict = avecPasseOutre({ data: '{"toit":1}' }, 'x')
  assert.equal(rejeuSansMotif(strict({ detail: 'Quantité invalide.' }, cfgStrict)), null)
  assert.deepEqual(rejeuSansMotif(strict({ motif_passe_outre: ["Champ inconnu : il ne s'écrit pas ici."] }, cfgStrict)).data, { toit: 1 })
  assert.equal(rejeuSansMotif(strict({ motif_passe_outre: ['Champ inconnu.'] }, cfgStrict)), null)
  assert.equal(rejeuSansMotif(strict({ motif_passe_outre: ['Champ inconnu.'] }, avecPasseOutre({ data: '{"toit":1}' }))), null)
  const second = refusDeGel({ passe_outre: 'directeur', motif_requis: 'motif_passe_outre' }, config)
  assert.deepEqual(rejeuAvecMotif(second).data, { statut: 'installe', motif_passe_outre: 'Pose en avance' })
  assert.equal(rejeuAvecMotif(second), null) // jamais deux fois

  // Refus sans demande de motif, ou sans passe-outre confirmé : rien ne repart.
  assert.equal(rejeuAvecMotif(refusDeGel({ passe_outre: 'directeur' }, avecPasseOutre({}, 'x'))), null)
  assert.equal(rejeuAvecMotif(refusDeGel({ motif_requis: 'motif_passe_outre' }, { data: '{}' })), null)
  // Même code d'erreur ailleurs (`code: "motif_requis"`, paiements) : ce n'est pas cette demande.
  assert.equal(rejeuAvecMotif(refusDeGel({ code: 'motif_requis' }, avecPasseOutre({}, 'x'))), null)
  // Envoi de fichier : le champ s'ajoute au formulaire.
  const form = new FormData()
  form.set('statut', 'installe')
  const rejoue = rejeuAvecMotif(refusDeGel({ motif_requis: 'motif_passe_outre' }, avecPasseOutre({ data: form }, 'x')))
  assert.equal(rejoue.data.get('motif_passe_outre'), 'x')
})

test('passe-outre : deux questions en vol se suivent, la seconde ne ferme pas la première', async () => {
  const ouvertes = []
  const debrancher = brancherDemandePasseOutre(
    (message) => new Promise((resolve) => { ouvertes.push({ message, resolve }) }))
  const tour = () => new Promise((r) => setTimeout(r, 0))
  const un = demanderPasseOutre('Un.')
  const deux = demanderPasseOutre('Deux.')
  await tour()
  assert.deepEqual(ouvertes.map((o) => o.message), ['Un.'])
  ouvertes[0].resolve(true)
  assert.equal(await un, true)
  await tour()
  assert.deepEqual(ouvertes.map((o) => o.message), ['Un.', 'Deux.'])
  ouvertes[1].resolve(false)
  assert.equal(await deux, false)
  debrancher()
})
