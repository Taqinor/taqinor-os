import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ENTETE_PASSE_OUTRE, avecPasseOutre, brancherDemandePasseOutre,
  demanderPasseOutre, effetDuPasseOutre, estRefusFranchissable, messageDuRefus,
  texteDuDialogue,
} from './passeOutre.js'

/* Passe-outre du directeur (03/12/2026) : l'écran ne propose de passer outre
   que ce que le serveur a marqué, une seule fois par requête, et répond
   « non » tant qu'aucun dialogue n'est branché. */

const refus = (data, config = {}) => ({ response: { status: 409, data }, config })

test('un 409 marqué par le serveur est franchissable', () => {
  assert.equal(estRefusFranchissable(refus({ detail: 'Figé.', passe_outre: 'directeur' })), true)
})

test('un 409 non marqué, un autre statut ou une autre valeur ne le sont pas', () => {
  assert.equal(estRefusFranchissable(refus({ detail: 'Figé.' })), false)
  assert.equal(estRefusFranchissable(refus({ detail: 'Figé.', passe_outre: true })), false)
  assert.equal(estRefusFranchissable({ response: { status: 403, data: { passe_outre: 'directeur' } } }), false)
  assert.equal(estRefusFranchissable({}), false)
  assert.equal(estRefusFranchissable(undefined), false)
})

test('un rejeu refusé à son tour ne se repropose pas', () => {
  const config = avecPasseOutre({})
  assert.equal(estRefusFranchissable(refus({ passe_outre: 'directeur' }, config)), false)
})

test('messageDuRefus : la phrase du serveur, sinon un repli', () => {
  assert.equal(messageDuRefus(refus({ detail: ' Cet acte est signé. ' })), 'Cet acte est signé.')
  assert.equal(messageDuRefus(refus({})), 'Ce document est figé.')
  assert.equal(messageDuRefus(refus({ detail: ['x'] })), 'Ce document est figé.')
})

test('texteDuDialogue reprend la phrase du serveur et annonce le journal', () => {
  const t = texteDuDialogue('Cet acte est signé.')
  assert.match(t.description, /^Cet acte est signé\. /)
  assert.match(t.description, /journal d'activité/)
  assert.equal(t.confirmLabel, 'Passer outre')
})

test('la conséquence annoncée par le serveur est relue entre le refus et la règle', () => {
  const erreur = refus({ detail: 'Cet acte est émis.', passe_outre: 'directeur', passe_outre_effet: ' Le contrat sera réémis en version 3. ' })
  assert.equal(effetDuPasseOutre(erreur), 'Le contrat sera réémis en version 3.')
  assert.equal(effetDuPasseOutre(refus({ passe_outre: 'directeur' })), '')
  assert.equal(effetDuPasseOutre(refus({ passe_outre_effet: ['x'] })), '')
  const t = texteDuDialogue(messageDuRefus(erreur), effetDuPasseOutre(erreur))
  assert.match(t.description, /^Cet acte est émis\. Le contrat sera réémis en version 3\. Ce blocage/)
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
