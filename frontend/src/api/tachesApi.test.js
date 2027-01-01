import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { exempleContrat, documentContrat } from '../test/fixtures/contractSamples'

vi.mock('./axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))
vi.mock('../lib/toast', async (original) => ({ ...(await original()), toastError: vi.fn() }))

const api = (await import('./axios')).default
const { toastError } = await import('../lib/toast')
const client = await import('./tachesApi')

/* TCH42 — chaque fonction du client est EXÉCUTÉE avec un axios simulé et appelle EXACTEMENT
   la méthode et le chemin de la table ci-dessous (api.md §3) ; aucun fichier source n'est lu. */

// [fonction, méthode, chemin de api.md SANS requête, échantillon de réponse]
const ATTENDU = [
  ['lireAujourdhui', 'GET', 'aujourdhui/', 'aujourdhui'],
  ['lireAilleurs', 'GET', 'aujourdhui/ailleurs/', 'ailleurs'],
  ['lireBadge', 'GET', 'badge/', 'badge'],
  ['marquerVu', 'POST', 'vu/', 'vu'],
  ['proposerJournee', 'GET', 'journee/proposition/', 'journee_proposition'],
  ['lirePriorites', 'GET', 'journee/priorites/', 'priorites'],
  ['lirePoint', 'GET', 'journee/point/', 'point'],
  ['garderJournee', 'POST', 'journee/planifier/', 'journee_ecrite'],
  ['marquerEssentiel', 'POST', 'journee/essentiel/', 'tache_ecrite'],
  ['alleger', 'POST', 'journee/alleger/', 'journee_ecrite'],
  ['lireCloture', 'GET', 'journee/cloture/', 'journee_cloture'],
  ['cloturerJournee', 'POST', 'journee/cloturer/', 'journee_cloturee'],
  ['lireAgenda', 'GET', 'agenda/', 'agenda'],
  ['rechercher', 'GET', 'recherche/', 'recherche'],
  ['saisieRapide', 'POST', 'saisie-rapide/', 'saisie_rapide'],
  ['capturer', 'POST', 'capture/', 'capture'],
  ['listerTaches', 'GET', 'taches/'],
  ['creerTache', 'POST', 'taches/', 'tache_ecrite'],
  ['lireTache', 'GET', 'taches/{}/', 'tache'],
  ['modifierTache', 'PATCH', 'taches/{}/', 'tache_ecrite'],
  ['supprimerTache', 'DELETE', 'taches/{}/'],
  ['planifierTache', 'POST', 'taches/{}/planifier/', 'tache_ecrite'],
  ['terminerTache', 'POST', 'taches/{}/terminer/', 'tache_ecrite'],
  ['rouvrirTache', 'POST', 'taches/{}/rouvrir/'],
  ['trancherTache', 'POST', 'taches/{}/trancher/'],
  ['sauterTache', 'POST', 'taches/{}/sauter/'],
  ['attendreTache', 'POST', 'taches/{}/attendre/'],
  ['recevoirTache', 'POST', 'taches/{}/recu/'],
  ['reordonnerTache', 'POST', 'taches/{}/reordonner/'],
  ['restaurerTache', 'POST', 'taches/{}/restaurer/'],
  ['poserRappel', 'POST', 'taches/{}/rappels/', 'tache_ecrite'],
  ['apercuChangement', 'POST', 'taches/{}/changement/apercu/', 'tache_changement'],
  ['traiterLot', 'POST', 'taches/lot/', 'lot'],
  ['lierActivite', 'POST', 'taches/lier-activite/', 'lier_activite'],
  ['convertirActivites', 'POST', 'convertir-activite/', 'convertir_activite'],
  ['retirerRappel', 'DELETE', 'rappels/{}/'],
  ['repeterRappel', 'POST', 'rappels/{}/repeter/', 'rappel_repeter'],
  ['modifierRecurrence', 'PATCH', 'recurrences/{}/'],
  ['ajouterPoint', 'POST', 'checklist/'],
  ['modifierPoint', 'PATCH', 'checklist/{}/'],
  ['retirerPoint', 'DELETE', 'checklist/{}/'],
  ['reordonnerPoint', 'POST', 'checklist/{}/reordonner/'],
  ['listerEtiquettes', 'GET', 'etiquettes/', 'etiquettes'],
  ['creerEtiquette', 'POST', 'etiquettes/'],
  ['modifierEtiquette', 'PATCH', 'etiquettes/{}/'],
  ['supprimerEtiquette', 'DELETE', 'etiquettes/{}/'],
  ['listerVues', 'GET', 'vues/', 'vues'],
  ['creerVue', 'POST', 'vues/'],
  ['modifierVue', 'PATCH', 'vues/{}/'],
  ['supprimerVue', 'DELETE', 'vues/{}/'],
  ['listerSupprimees', 'GET', 'supprimees/', 'supprimees'],
  ['listerGestes', 'GET', 'gestes/', 'gestes'],
  ['annulerGeste', 'POST', 'gestes/{}/annuler/', 'geste_annuler'],
  ['listerSuggestions', 'GET', 'suggestions/', 'suggestions'],
  ['accepterSuggestion', 'POST', 'suggestions/{}/accepter/', 'tache_ecrite'],
  ['refuserSuggestion', 'POST', 'suggestions/{}/refuser/', 'suggestion_refusee'],
  ['listerProjets', 'GET', 'projets/', 'projets_liste'],
  ['creerProjet', 'POST', 'projets/', 'projet_ecrit'],
  ['lireProjet', 'GET', 'projets/{}/', 'projet'],
  ['modifierProjet', 'PATCH', 'projets/{}/', 'projet'],
  ['supprimerProjet', 'DELETE', 'projets/{}/'],
  ['reordonnerProjet', 'POST', 'projets/{}/reordonner/'],
  ['trierProjetsParPriorite', 'POST', 'projets/trier-par-priorite/'],
  ['lireVueProjet', 'GET', 'projets/{}/vue/', 'projet_vue'],
  ['apercuPlanification', 'POST', 'projets/{}/planification/apercu/', 'planification_apercu'],
  ['planifierProjet', 'POST', 'projets/{}/planification/', 'planification'],
  ['decalerProjet', 'POST', 'projets/{}/decaler/', 'decalage'],
  ['terminerProjet', 'POST', 'projets/{}/terminer/', 'projet_ecrit'],
  ['rouvrirProjet', 'POST', 'projets/{}/rouvrir/', 'projet_ecrit'],
  ['restaurerProjet', 'POST', 'projets/{}/restaurer/', 'projet_ecrit'],
  ['dupliquerProjet', 'POST', 'projets/{}/dupliquer/', 'modele_instancier'],
  ['enregistrerModele', 'POST', 'projets/{}/enregistrer-modele/', 'modele'],
  ['creerSection', 'POST', 'sections/'],
  ['modifierSection', 'PATCH', 'sections/{}/'],
  ['supprimerSection', 'DELETE', 'sections/{}/'],
  ['reordonnerSection', 'POST', 'sections/{}/reordonner/'],
  ['listerModeles', 'GET', 'modeles/', 'modeles_liste'],
  ['lireModele', 'GET', 'modeles/{}/'],
  ['renommerModele', 'PATCH', 'modeles/{}/'],
  ['supprimerModele', 'DELETE', 'modeles/{}/'],
  ['instancierModele', 'POST', 'modeles/{}/instancier/', 'modele_instancier'],
  ['lireRevue', 'GET', 'revue/projets/', 'revue_projets'],
  ['deciderRevue', 'PUT', 'revue/projets/{}/', 'revue_decision'],
  ['lireRythme', 'GET', 'rythme/', 'rythme'],
  ['poserMode', 'POST', 'rythme/', 'rythme'],
  ['repondreProposition', 'POST', 'rythme/propositions/{}/repondre/', 'proposition_repondue'],
  ['poserPreference', 'POST', 'preferences/', 'rythme'],
  ['retirerPreference', 'DELETE', 'preferences/{}/', 'rythme'],
  ['lireReglages', 'GET', 'reglages/', 'reglages'],
  ['modifierReglages', 'PATCH', 'reglages/', 'reglages'],
  ['lireReglagesSociete', 'GET', 'reglages-societe/', 'reglages_societe'],
  ['modifierReglagesSociete', 'PATCH', 'reglages-societe/', 'reglages_societe'],
  ['listerJetons', 'GET', 'jetons/', 'jetons_liste'],
  ['creerJeton', 'POST', 'jetons/', 'jeton'],
  ['revoquerJeton', 'POST', 'jetons/{}/revoquer/'],
  ['testerNotification', 'POST', 'mon-iphone/test-notification/'],
  ['lireTuile', 'GET', 'tuile/', 'tuile'],
  ['lireFlux', 'GET', 'flux/{}.ics'],
  ['lireEnteteCoach', 'GET', 'coach/entete/', 'coach_entete'],
  ['exporterMesDonnees', 'GET', 'mes-donnees/', 'mes_donnees'],
  ['toutEffacer', 'POST', 'tout-effacer/', 'tout_effacer'],
  ['listerAgendasExternes', 'GET', 'agendas-externes/', 'agendas_externes'],
  ['ajouterAgendaExterne', 'POST', 'agendas-externes/', 'agenda_externe'],
  ['modifierAgendaExterne', 'PATCH', 'agendas-externes/{}/', 'agenda_externe'],
  ['retirerAgendaExterne', 'DELETE', 'agendas-externes/{}/'],
  ['rafraichirAgendaExterne', 'POST', 'agendas-externes/{}/rafraichir/', 'agenda_externe'],
]

const normaliser = (url) => url.replace(/^\/taches\//, '').replace(/ID/g, '{}')

beforeEach(() => {
  vi.clearAllMocks()
  client.definirProprietaire(null)
  for (const m of ['get', 'post', 'patch', 'put', 'delete']) api[m].mockResolvedValue({ data: {} })
})

describe('TCH42 — une fonction par route de api.md §3', () => {
  it('le tableau attendu porte les 106 routes, chacune une seule fois', () => {
    expect(ATTENDU).toHaveLength(106)
    const attendu = ATTENDU.map(([, methode, chemin]) => `${methode} ${chemin}`)
    expect(new Set(attendu).size).toBe(106)
    expect(new Set(ATTENDU.map(([nom]) => nom)).size).toBe(106)
  })

  it.each(ATTENDU)('%s : %s %s', async (nom, methode, chemin, contrat) => {
    expect(typeof client[nom]).toBe('function')
    const verbe = methode.toLowerCase()
    const donnees = contrat ? exempleContrat('taches', contrat) : { ok: true }
    api[verbe].mockResolvedValue({ data: donnees })
    const jeton = nom === 'capturer' ? ['tqc_exemple'] : []
    const ids = (chemin.match(/\{\}/g) ?? []).map(() => 'ID')
    const args = nom === 'capturer' ? [{ titre: 't' }, ...jeton]
      : (nom === 'lireTuile' || nom === 'lireFlux') ? ['ID'] : [...ids, { x: 1 }]
    const reponse = await client[nom](...args)
    expect(api[verbe]).toHaveBeenCalledTimes(1)
    const appel = api[verbe].mock.calls[0]
    expect(normaliser(appel[0])).toBe(chemin)
    expect(appel[0].startsWith('/taches/')).toBe(true)
    expect(reponse.data).toEqual(donnees)
  })
})

describe('TCH42 — conventions', () => {
  it('une écriture « K » porte une Idempotency-Key générée, rejouable, ou omise par cle:null', async () => {
    await client.creerProjet({ nom: 'A' })
    const cle = api.post.mock.calls[0][2].headers['Idempotency-Key']
    expect(cle).toMatch(/\S{8,}/)
    await client.creerProjet({ nom: 'A' }, { cle: 'rejeu-1' })
    expect(api.post.mock.calls[1][2].headers['Idempotency-Key']).toBe('rejeu-1')
    await client.creerProjet({ nom: 'A' }, { cle: null })
    expect(api.post.mock.calls[2][2]).toBeUndefined()
    // une écriture qui n'a pas de « K » n'en envoie jamais
    await client.creerEtiquette({ nom: 'x' })
    expect(api.post.mock.calls[3]).toHaveLength(2)
  })

  it('F3 acceptation ERR 5 — `carteAssistant` pose X-Taqinor-Carte-Assistant: 1 sur les créations, jamais X-Taqinor-Assistant', async () => {
    const appels = [
      () => client.creerTache({ titre: 'a' }, { carteAssistant: true }),
      () => client.saisieRapide({ lignes: [] }, { carteAssistant: true }),
      () => client.creerProjet({ nom: 'A' }, { carteAssistant: true }),
      () => client.planifierProjet(3, { lock_version: 1 }, { carteAssistant: true }),
    ]
    for (const [i, appel] of appels.entries()) {
      await appel()
      const entetes = api.post.mock.calls[i][2].headers
      expect(entetes['X-Taqinor-Carte-Assistant']).toBe('1')
      expect(entetes['Idempotency-Key']).toMatch(/\S{8,}/)
      expect(entetes).not.toHaveProperty('X-Taqinor-Assistant')
    }
    // Avec cle:null, l'en-tête de carte part seul ; sans l'option, rien ne change.
    await client.creerProjet({ nom: 'A' }, { cle: null, carteAssistant: true })
    expect(api.post.mock.calls[4][2]).toEqual({ headers: { 'X-Taqinor-Carte-Assistant': '1' } })
    await client.creerTache({ titre: 'b' })
    expect(api.post.mock.calls[5][2].headers).not.toHaveProperty('X-Taqinor-Carte-Assistant')
  })

  it('proprietaire_attendu est posé au corps de saisie-rapide, planifier et terminer', async () => {
    client.definirProprietaire(7)
    await client.saisieRapide({ textes: ['a'], apercu: true })
    expect(api.post.mock.calls[0][1]).toMatchObject({ textes: ['a'], proprietaire_attendu: 7 })
    await client.planifierTache(20, { jour_prevu: '2026-11-19', lock_version: 4 })
    expect(api.post.mock.calls[1][1]).toMatchObject({ jour_prevu: '2026-11-19', lock_version: 4, proprietaire_attendu: 7 })
    await client.terminerTache(20)
    expect(api.post.mock.calls[2][1]).toEqual({ proprietaire_attendu: 7 })
    // un corps qui le porte déjà, ou aucun propriétaire connu : rien n'est écrasé ni ajouté
    await client.terminerTache(20, { proprietaire_attendu: 9 })
    expect(api.post.mock.calls[3][1]).toEqual({ proprietaire_attendu: 9 })
    client.definirProprietaire(null)
    await client.terminerTache(20)
    expect(api.post.mock.calls[4][1]).toEqual({})
  })

  it('la déconnexion oublie le propriétaire attendu', async () => {
    client.definirProprietaire(7)
    window.dispatchEvent(new CustomEvent('taqinor:auth-logout'))
    await client.terminerTache(20)
    expect(api.post.mock.calls[0][1]).toEqual({})
  })

  it('les trois routes à jeton envoient le jeton, jamais le cookie seul', async () => {
    await client.capturer({ titre: 'appeler' }, 'tqc_abc')
    expect(api.post.mock.calls[0][2].headers.Authorization).toBe('Bearer tqc_abc')
    await client.lireTuile('tqt_abc')
    expect(api.get.mock.calls[0][1].headers.Authorization).toBe('Bearer tqt_abc')
    await client.lireFlux('tqf_abc')
    expect(api.get.mock.calls[1][0]).toBe('/taches/flux/tqf_abc.ics')
  })

  it('les paramètres de requête passent par params', async () => {
    await client.lireAujourdhui({ jour: '2026-11-17', tout: 1 })
    expect(api.get).toHaveBeenCalledWith('/taches/aujourdhui/', { params: { jour: '2026-11-17', tout: 1 } })
    await client.lireVueProjet(3, { vue: 'tableau' })
    expect(api.get).toHaveBeenLastCalledWith('/taches/projets/3/vue/', { params: { vue: 'tableau' } })
  })

  it('R3-025 — `lireAujourdhui(params, { suppressErrorToast })` : l\'écran qui dit l\'échec tait le toast de l\'ERP', async () => {
    await client.lireAujourdhui(undefined, { suppressErrorToast: true })
    expect(api.get).toHaveBeenLastCalledWith('/taches/aujourdhui/', { params: undefined, suppressErrorToast: true })
    await client.lireAujourdhui({ tout: 1 }, {})
    expect(api.get).toHaveBeenLastCalledWith('/taches/aujourdhui/', { params: { tout: 1 } })
  })

  it('TT-59 — pastille, « vu », agenda, rythme et réglages : chaque écran dit sa panne, jamais le toast commun', async () => {
    const silence = { suppressErrorToast: true }
    await client.lireBadge()
    expect(api.get).toHaveBeenLastCalledWith('/taches/badge/', silence)
    await client.lireAgenda({ du: '2026-11-16', au: '2026-11-22' })
    expect(api.get).toHaveBeenLastCalledWith('/taches/agenda/', { params: { du: '2026-11-16', au: '2026-11-22' }, ...silence })
    await client.listerAgendasExternes()
    expect(api.get).toHaveBeenLastCalledWith('/taches/agendas-externes/', silence)
    await client.lireRythme()
    expect(api.get).toHaveBeenLastCalledWith('/taches/rythme/', silence)
    await client.lireReglages()
    expect(api.get).toHaveBeenLastCalledWith('/taches/reglages/', silence)
    await client.marquerVu({ ecran: 'aujourdhui' })
    expect(api.post).toHaveBeenLastCalledWith('/taches/vu/', { ecran: 'aujourdhui' }, silence)
  })

  it('TT-59 — les lectures d\'À trier, Projets et Recherche transmettent `suppressErrorToast`, pages comprises', async () => {
    const silence = { suppressErrorToast: true }
    const lectures = [
      [() => client.listerTaches({ vue: 'boite' }, silence), '/taches/taches/'],
      [() => client.rechercher({ q: 'a' }, silence), '/taches/recherche/'],
      [() => client.listerProjets({ statut: 'actif' }, silence), '/taches/projets/'],
      [() => client.listerSuggestions(silence), '/taches/suggestions/'],
      [() => client.lireVueProjet(7, { vue: 'liste' }, silence), '/taches/projets/7/vue/'],
    ]
    for (const [lire, chemin] of lectures) {
      await lire()
      expect(api.get).toHaveBeenLastCalledWith(chemin, expect.objectContaining(silence))
    }
    api.get.mockResolvedValue({ data: { results: [], next: null } })
    await client.listerToutesLesTaches({ vue: 'boite' }, silence)
    expect(api.get).toHaveBeenLastCalledWith('/taches/taches/', expect.objectContaining(silence))
    await client.listerTousLesProjets({ statut: 'actif' }, silence)
    expect(api.get).toHaveBeenLastCalledWith('/taches/projets/', expect.objectContaining(silence))
    await client.listerTaches({ vue: 'boite' })
    expect(api.get).toHaveBeenLastCalledWith('/taches/taches/', { params: { vue: 'boite' } })
  })
})

describe('TCH42 — codes 409 distingués (erreurs.json)', () => {
  const erreurs = documentContrat('taches', 'erreurs').exemple

  it('conflit_version rend le lock_version courant et la tâche actuelle', () => {
    const e = client.classerErreur({ response: { status: 409, data: erreurs.conflit_version } })
    expect(e.code).toBe('conflit_version')
    expect(e.lockVersion).toBe(5)
    expect(e.actuel).toMatchObject({ type: 'tache', id: 20 })
    expect(client.estConflitVersion({ response: { status: 409, data: erreurs.conflit_version } })).toBe(true)
  })

  it('chaque autre 409 garde son code ; un 409 sans code reste un conflit', () => {
    for (const code of client.CODES_409) {
      expect(client.classerErreur({ response: { status: 409, data: { code, detail: 'x' } } }).code).toBe(code)
    }
    expect(client.estAutreCompte({ response: { status: 409, data: { code: 'autre_compte' } } })).toBe(true)
    expect(client.classerErreur({ response: { status: 409, data: {} } }).code).toBe('conflit')
    expect(client.classerErreur({ response: { status: 409, data: { code: 'idempotency_en_cours' } } }).code)
      .toBe('idempotency_en_cours')
  })

  it('400 rend les champs fautifs ; 404, 429 et réseau sont distincts', () => {
    const e400 = client.classerErreur({ response: { status: 400, data: erreurs.champ } })
    expect(e400).toMatchObject({ code: 'validation', champs: { projet_id: ['Projet inexistant.'] } })
    const parLigne = client.classerErreur({ response: { status: 400, data: erreurs.par_ligne } })
    expect(parLigne.champs.lignes['3'].titre[0]).toMatch(/titre est vide/)
    expect(client.classerErreur({ response: { status: 404, data: erreurs.introuvable } }).code).toBe('introuvable')
    expect(client.classerErreur({ response: { status: 429, data: {} } }).code).toBe('limite')
    expect(client.classerErreur(new Error('Network Error')).code).toBe('reseau')
  })
})

describe('F2 acceptation — un 409 NOMMÉ est dit par l\'écran, jamais par le toast global de l\'ERP', () => {
  const erreurs = documentContrat('taches', 'erreurs').exemple
  // L'instance de l'ERP, simulée au plus près : `defaults.validateStatus` décide, AU MOMENT DE L'APPEL, si la réponse
  // résout ou rejette ; un rejet passe par le pont global (axios.js L53), qui toaste tout sauf 401/404 et
  // `idempotency_en_cours`.
  const pont = (statut, corps) => (url) => {
    const reponse = { status: statut, data: corps, headers: {}, config: { url } }
    if (api.defaults.validateStatus(statut)) return Promise.resolve(reponse)
    const err = Object.assign(new Error(`Request failed with status code ${statut}`), { response: reponse, config: reponse.config })
    if (corps?.code !== 'idempotency_en_cours') toastError(`toast global : ${corps?.detail ?? statut}`)
    return Promise.reject(err)
  }
  const valider = (statut) => statut >= 200 && statut < 300

  beforeEach(() => {
    api.defaults = { validateStatus: valider }
    toastError.mockClear()
  })
  afterEach(() => { delete api.defaults })

  it('409 `conflit_version` sur modifierTache : aucun toast global, l\'erreur garde son statut et son corps', async () => {
    api.patch.mockImplementation(pont(409, erreurs.conflit_version))
    const err = await client.modifierTache(20, { titre: 'x', lock_version: 4 }).catch((e) => e)
    expect(toastError).not.toHaveBeenCalled()
    expect(err.response.status).toBe(409)
    expect(err.response.data).toEqual(erreurs.conflit_version)
    expect(client.classerErreur(err)).toMatchObject({ code: 'conflit_version', lockVersion: 5 })
    // l'instance de l'ERP retrouve sa règle aussitôt l'appel parti : les autres écrans ne sont pas touchés
    expect(api.defaults.validateStatus).toBe(valider)
  })

  it.each(['deja_lie', 'nom_pris', 'proposition_expiree', 'autre_compte'])('409 `%s` : aucun toast global', async (code) => {
    api.post.mockImplementation(pont(409, erreurs[code]))
    const err = await client.lierActivite({ activite_id: 1, titre: 't' }).catch((e) => e)
    expect(err.response.data.code).toBe(code)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('409 `effacement_occupe` sur toutEffacer : aucun toast global (la phrase est dite sous le champ « Confirmation »)', async () => {
    api.post.mockImplementation(pont(409, erreurs.effacement_occupe))
    const err = await client.toutEffacer({ confirmation: 'EFFACER' }).catch((e) => e)
    expect(client.classerErreur(err).code).toBe('effacement_occupe')
    expect(err.response.data.detail).toBe(erreurs.effacement_occupe.detail)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('409 sans code : le toast de l\'ERP reste (une seule fois), l\'erreur est rejetée', async () => {
    api.patch.mockImplementation(pont(409, { detail: 'Conflit.' }))
    const err = await client.modifierTache(20, { titre: 'x', lock_version: 4 }).catch((e) => e)
    expect(err.response.status).toBe(409)
    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it('409 `idempotency_en_cours` : ni toast (le pont ne le toaste pas non plus) ni résolution', async () => {
    api.post.mockImplementation(pont(409, { code: 'idempotency_en_cours', detail: 'En cours.' }))
    const err = await client.planifierTache(20, { jour_prevu: '2026-11-25' }).catch((e) => e)
    expect(client.classerErreur(err).code).toBe('idempotency_en_cours')
    expect(toastError).not.toHaveBeenCalled()
  })

  it('400 et 500 : le toast global de l\'ERP, exactement comme avant', async () => {
    api.patch.mockImplementation(pont(400, erreurs.champ))
    await client.modifierTache(20, { projet_id: 9 }).catch((e) => e)
    api.patch.mockImplementation(pont(500, { detail: 'Erreur serveur.' }))
    const err = await client.modifierTache(20, { titre: 'x' }).catch((e) => e)
    expect(err.response.status).toBe(500)
    expect(toastError).toHaveBeenCalledTimes(2)
  })

  it('400 dit SOUS LE CHAMP (`erreurSousLeChamp`) : aucun toast global, l\'erreur garde son corps ; 500 : le toast reste', async () => {
    api.patch.mockImplementation(pont(400, { nom: ['Ce nom est trop long.'] }))
    let err = await client.modifierProjet(3, { nom: 'x' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(toastError).not.toHaveBeenCalled()
    expect(err.response.status).toBe(400)
    expect(client.classerErreur(err)).toMatchObject({ code: 'validation', champs: { nom: ['Ce nom est trop long.'] } })
    expect(api.defaults.validateStatus).toBe(valider)
    // refus de FORME (400, validateur de `views/agenda_externe.py`) : « L'adresse doit commencer par https. »
    api.post.mockImplementation(pont(400, { url: ['L\'adresse doit commencer par https.'] }))
    err = await client.ajouterAgendaExterne({ url: 'http://x' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(err.response.data.url).toEqual(['L\'adresse doit commencer par https.'])
    expect(api.post.mock.calls.at(-1)[2].headers['Idempotency-Key']).toBeTruthy() // la clé reste posée
    await client.creerProjet({ nom: '' }, { erreurSousLeChamp: true }).catch((e) => e)
    await client.saisieRapide({ texte: 'x', apercu: true }, { cle: null, erreurSousLeChamp: true }).catch((e) => e)
    expect(toastError).not.toHaveBeenCalled()
    api.patch.mockImplementation(pont(500, { detail: 'Erreur serveur.' }))
    err = await client.modifierProjet(3, { nom: 'x' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(err.response.status).toBe(500)
    expect(toastError).toHaveBeenCalledTimes(1)
  })

  // Un refus d'ÉTAT au champ (`apps/taches/entrees.py::refus_etat`) : 409 `{champ: [message], detail, code:
  // "state_conflict"}` (+ l'enveloppe `error` de l'ERP) ; un identifiant du corps qui ne désigne rien
  // (`entrees.py::introuvable`) : 404 `{champ: [message], detail}`. Corps de la table de vague3-ajouts.md.
  const refusChamp = (champ, message) => ({
    [champ]: [message], detail: message, code: 'state_conflict', error: { code: 'state_conflict', message, fields: null, request_id: 'r' },
  })
  const introuvableChamp = (champ, message) => ({ [champ]: [message], detail: message })

  it('409 `state_conflict` au champ, avec `erreurSousLeChamp` : aucun toast, rendu SOUS LA FORME D\'UN 400 de champ', async () => {
    api.patch.mockImplementation(pont(409, refusChamp('nom', 'Un projet « Ventes » existe déjà.')))
    let err = await client.modifierProjet(3, { nom: 'Ventes' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(toastError).not.toHaveBeenCalled()
    expect(err).toBeInstanceOf(Error)
    expect(err.response).toMatchObject({ status: 400, statutServeur: 409, data: { nom: ['Un projet « Ventes » existe déjà.'] } })
    expect(client.classerErreur(err)).toMatchObject({ statut: 400, code: 'validation', champs: { nom: ['Un projet « Ventes » existe déjà.'] } })
    expect(api.defaults.validateStatus).toBe(valider)
    for (const message of ['Adresse injoignable : vérifie le lien.', 'Cet agenda est déjà ajouté.', '3 agendas au plus.']) {
      api.post.mockImplementation(pont(409, refusChamp('url', message)))
      err = await client.ajouterAgendaExterne({ url: 'https://x' }, { erreurSousLeChamp: true }).catch((e) => e)
      expect(err.response.status).toBe(400)
      expect(err.response.data.url).toEqual([message])
    }
    // 404 au champ (projet cible inconnu) : la même forme
    api.post.mockImplementation(pont(404, introuvableChamp('projet_cible_id', 'Projet inexistant.')))
    err = await client.terminerProjet(3, { issue: 'atteint', projet_cible_id: 99 }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(err.response).toMatchObject({ status: 400, statutServeur: 404 })
    expect(client.classerErreur(err).champs).toMatchObject({ projet_cible_id: ['Projet inexistant.'] })
    // 404 sans champ (`{detail}`) : reste un 404 `introuvable`, sans toast (le pont n'en fait pas non plus)
    api.patch.mockImplementation(pont(404, erreurs.introuvable))
    err = await client.modifierProjet(3, { nom: 'x' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(client.classerErreur(err)).toMatchObject({ statut: 404, code: 'introuvable' })
    api.post.mockImplementation(pont(409, refusChamp('nom', 'Un projet « Ventes » existe déjà.')))
    await client.creerProjet({ nom: 'Ventes' }, { erreurSousLeChamp: true }).catch((e) => e)
    await client.dupliquerProjet(3, { nom: 'Ventes' }, { erreurSousLeChamp: true }).catch((e) => e)
    await client.instancierModele(2, { nom: 'Ventes' }, { erreurSousLeChamp: true }).catch((e) => e)
    api.patch.mockImplementation(pont(409, refusChamp('nom', 'Un modèle « Salon » existe déjà.')))
    await client.renommerModele(2, { nom: 'Salon' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(toastError).not.toHaveBeenCalled()
  })

  it('409 au champ SANS `erreurSousLeChamp` : rien ne change (409 gardé, toast une fois) ; les 409 nommés ne changent pas', async () => {
    api.post.mockImplementation(pont(409, refusChamp('nom', 'Une étiquette « x » existe déjà.')))
    const err = await client.creerEtiquette({ nom: 'x' }).catch((e) => e)
    expect(err.response.status).toBe(409)
    expect(client.classerErreur(err)).toMatchObject({ statut: 409, code: 'state_conflict', champs: null })
    expect(toastError).toHaveBeenCalledTimes(1)
    toastError.mockClear()
    // nommé, avec ou sans l'option : son code, son lock_version, jamais de toast ni de `champs`
    api.patch.mockImplementation(pont(409, erreurs.conflit_version))
    const conflit = await client.modifierProjet(3, { nom: 'x', lock_version: 4 }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(client.classerErreur(conflit)).toMatchObject({ code: 'conflit_version', lockVersion: 5, champs: null })
    api.post.mockImplementation(pont(409, erreurs.effacement_occupe))
    expect(client.classerErreur(await client.toutEffacer({ confirmation: 'EFFACER' }).catch((e) => e)).code).toBe('effacement_occupe')
    api.post.mockImplementation(pont(409, erreurs.nom_pris))
    expect(client.classerErreur(await client.restaurerProjet(3).catch((e) => e))).toMatchObject({ code: 'nom_pris', champs: null })
    // un 409 sans code ni champ (rien à dire sous un champ) : le toast reste, même avec l'option
    api.patch.mockImplementation(pont(409, { detail: 'Conflit.' }))
    await client.modifierProjet(3, { nom: 'x' }, { erreurSousLeChamp: true }).catch((e) => e)
    expect(toastError).toHaveBeenCalledTimes(1)
  })

  it('la prémisse tient avec le VRAI axios : la règle posée pendant l\'appel est celle que la requête emporte', async () => {
    // Le client pose sa règle sur l'instance le temps de l'appel puis la retire : cela ne vaut que si axios
    // fusionne ses réglages DÈS l'appel (synchrone). Une vraie instance, un adaptateur qui applique la règle
    // REÇUE par la requête : si une montée de version d'axios différait cette fusion, ce test rougirait.
    const axios = (await vi.importActual('axios')).default
    const recues = []
    const instance = axios.create({
      adapter: (config) => {
        recues.push(config.validateStatus)
        const reponse = { status: 409, statusText: 'Conflict', data: erreurs.conflit_version, headers: {}, config }
        if (config.validateStatus(409)) return Promise.resolve(reponse)
        return Promise.reject(Object.assign(new Error('Request failed with status code 409'), { response: reponse, config }))
      },
    })
    const regleDeLInstance = instance.defaults.validateStatus
    // témoin : hors du client, la même instance REJETTE un 409 par sa propre règle
    await expect(instance.patch('/taches/taches/20/', {})).rejects.toMatchObject({ response: { status: 409 } })
    expect(recues[0](409)).toBe(false)
    vi.resetModules()
    vi.doMock('./axios', () => ({ default: instance }))
    try {
      const reel = await import('./tachesApi')
      const appel = reel.modifierTache(20, { titre: 'x', lock_version: 4 })
      expect(instance.defaults.validateStatus).toBe(regleDeLInstance) // retirée dès l'appel parti
      const err = await appel.catch((e) => e)
      expect(recues).toHaveLength(2)
      expect(recues[1](409)).toBe(true) // la requête du client, elle, a emporté la règle qui laisse passer le 409
      expect(err.response.status).toBe(409)
      expect(reel.classerErreur(err)).toMatchObject({ code: 'conflit_version', lockVersion: 5 })
      // et une requête lancée APRÈS, hors du client, rejette de nouveau par la règle de l'instance
      await expect(instance.patch('/taches/taches/20/', {})).rejects.toMatchObject({ response: { status: 409 } })
      expect(recues[2](409)).toBe(false)
    } finally {
      vi.doUnmock('./axios')
      vi.resetModules()
    }
  })
})

describe('TCH42 — listes paginées lues en entier', () => {
  it.each([
    ['listerToutesLesTaches', '/taches/taches/'],
    ['listerTousLesProjets', '/taches/projets/'],
    ['listerToutesLesEtiquettes', '/taches/etiquettes/'],
    ['listerTousLesModeles', '/taches/modeles/'],
  ])('%s suit toutes les pages de %s', async (nom, url) => {
    const page = (n) => ({ data: { count: 3, next: n < 2 ? 'x' : null, previous: null, results: n < 2 ? [{ id: 1 }, { id: 2 }] : [{ id: 3 }] } })
    api.get.mockImplementation((_chemin, { params }) => Promise.resolve(page(params.page)))
    const lignes = await client[nom]({ vue: 'boite' })
    expect(lignes.map((l) => l.id)).toEqual([1, 2, 3])
    expect(api.get.mock.calls.every(([chemin, { params }]) => chemin === url && params.vue === 'boite')).toBe(true)
  })

  it('TT-58 — une coche muette et un ajout muet transmettent `suppressErrorToast` ; sans option, rien ne change', async () => {
    const silence = { suppressErrorToast: true }
    await client.terminerTache(41, {}, silence)
    expect(api.post).toHaveBeenLastCalledWith('/taches/taches/41/terminer/', {}, silence)
    await client.saisieRapide({ lignes: [] }, { cle: 'k1', ...silence })
    expect(api.post).toHaveBeenLastCalledWith('/taches/saisie-rapide/', { lignes: [] }, { headers: { 'Idempotency-Key': 'k1' }, ...silence })
    await client.terminerTache(41)
    expect(api.post).toHaveBeenLastCalledWith('/taches/taches/41/terminer/', {})
  })
})
