// Aides PARTAGÉES des specs « Tâches » (taches-journee / taches-saisie / taches-projets / taches-a11y).
//
// Ce que ce module garantit à chaque spec :
//   - un état de départ connu : `reinitialiser` efface les tâches du compte `demo_admin` par la vraie route
//     « Tout effacer » (`POST tout-effacer/ {confirmation: "EFFACER"}`, un seul compte, une seule société) ;
//   - des données qu'elle CRÉE elle-même par l'API (titres uniques) : aucune dépendance à `seed_taches_demo`
//     (dont la journée du 24/11 suppose une horloge figée que la pile de CI n'a pas) ni à l'ordre des specs ;
//   - aucune attente fixe : on attend des états visibles ou des réponses observées.
// Les hooks DOM lus ici sont ceux que les écrans posent déjà : `.tch[data-ecran]`, `data-ligne`, `data-fiche`,
// `data-jeton`, les rôles et noms accessibles (voir `frontend/src/features/taches/**`).
import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'

export const API = '/api/django/taches'

let _seq = 0
/** Suffixe UNIQUE fait de lettres seules : « k3 » ou « 2h » seraient lus comme une heure ou une durée par l'analyse de la saisie. */
export function suffixe() {
  _seq += 1
  return `${String(Date.now()).slice(-8)}${_seq}`.replace(/\d/g, (c) => 'abcdefghij'[Number(c)])
}
/** Un titre unique : « Appeler le fournisseur bcdfhgaeab ». */
export const titreUnique = (prefixe) => `${prefixe} ${suffixe()}`

async function json(res, quoi) {
  expect(res.ok(), `${quoi} → HTTP ${res.status()} ${await res.text()}`).toBeTruthy()
  return res.json()
}

const cle = () => ({ 'Idempotency-Key': randomUUID() })

/** Efface les tâches du compte connecté (la route que l'écran « Mes données » appelle). */
export async function reinitialiser(page) {
  await json(await page.request.post(`${API}/tout-effacer/`, { data: { confirmation: 'EFFACER' } }), 'tout-effacer')
  // couture L7 — `tout-effacer/` ne touche pas aux activités de l'ERP : un compte qui en a pour aujourd'hui (pile locale,
  // compte de démonstration) voyait sa « journée vide » remplie par elles. La spec ne dépend jamais du contenu de la
  // journée du compte : les activités ERP quittent Aujourd'hui (réglage « Afficher mes activités ERP dans Aujourd'hui »).
  await json(await page.request.patch(`${API}/reglages/`, { data: { erp_dans_journee: false } }), 'reglages')
}

/** Un objectif DIT au palier le plus haut (12, `PALIER_MAX` de `apps/taches/moteur/rythme.py`). Proposé rend
 *  `objectif − faites` tâches, et « faites » compte aussi les activités ERP que le compte a closes ce jour — que
 *  `tout-effacer/` ne touche pas. Dans la matrice complète du nocturne, les specs jouées avant celles-ci en closent
 *  pour `demo_admin` : à l'objectif par défaut (5), Proposé était VIDE et tout test qui en attend une ligne échouait
 *  (7 tests rouges chaque nuit du 20/11 au 04/12/2026). La progression lit alors « {faites} sur 12 ». */
export async function poserObjectif(page, objectif = 12) {
  await json(await page.request.post(`${API}/rythme/`, { data: { mode: 'pousser', objectif } }), 'objectif dit')
}

/** Le jour du SERVEUR (`AAAA-MM-JJ`) : celui de `aujourdhui/`, jamais l'horloge du test. */
export async function jourServeur(page) {
  return (await json(await page.request.get(`${API}/aujourdhui/`), 'aujourdhui')).jour
}

/** L'état de la journée tel que le SERVEUR le rend (`aujourdhui/`) : le jour, l'objectif, le compte « faites »
 *  (tâches faites ce jour + activités ERP closes, que `tout-effacer/` ne touche pas : jamais 0 par hypothèse) et
 *  les tâches proposées (`propose.pour_objectif`) — les tests lisent ces nombres, ils ne les devinent pas. */
export async function etatJournee(page) {
  const corps = await json(await page.request.get(`${API}/aujourdhui/`), 'aujourdhui')
  const lignes = corps.propose?.pour_objectif ?? []
  return {
    jour: corps.jour,
    ouvre: corps.jour_ouvre !== false, // PT-2 : un samedi ou un férié, ni « Garder » ni objectif à l'écran
    objectif: corps.objectif?.nb,
    faites: corps.progression?.faites ?? 0,
    lignes: lignes.length,
    taches: lignes.filter((l) => l.type === 'tache').map((l) => l.id),
  }
}

/** Le bouton de progression : « {faites} sur {objectif} faites{suite}. Détail de la journée ». */
export const progression = (page, { faites, objectif }, suite = '') => page.getByRole('button', {
  name: new RegExp(`^${faites} sur ${objectif} faites${suite}\\. Détail de la journée$`),
})

/** Le bouton « Garder ces N » (ou « Garder celle-ci » quand il n'en reste qu'une) de la liste proposée. */
export const boutonGarder = (page, n) => page.getByRole('button', { name: n >= 2 ? `Garder ces ${n}` : 'Garder celle-ci', exact: true }).first()

/** Crée un projet ; rend l'objet projet (`{id, nom, …}`). */
export async function creerProjet(page, nom, priorite = 0) {
  const corps = await json(
    await page.request.post(`${API}/projets/`, { data: { nom, priorite }, headers: cle() }), `créer le projet « ${nom} »`)
  return corps.projet ?? corps
}

/** Crée des tâches (une par titre, dans l'ordre) par `saisie-rapide/` ; `commun` = champs de ligne communs
 *  (`projet_id`, `jour_prevu`…). Rend `[{id, titre, …}]` dans l'ordre des titres. */
export async function creerTaches(page, titres, commun = {}) {
  const lignes = titres.map((titre, index) => ({ index, client_id: `${randomUUID()}:${index}`, titre, ...commun }))
  const corps = await json(
    await page.request.post(`${API}/saisie-rapide/`, { data: { lignes, apercu: false }, headers: cle() }),
    `créer ${titres.length} tâche(s)`)
  const creees = corps.creees ?? []
  expect(creees, 'les tâches créées sont rendues').toHaveLength(titres.length)
  return titres.map((titre) => {
    const trouvee = creees.find((t) => t.titre === titre)
    expect(trouvee, `la tâche « ${titre} » est rendue par la création`).toBeTruthy()
    return trouvee
  })
}

/** « Garder » la journée par la vraie route `journee/planifier/` (celle que « Garder ces N » appelle) : les tâches
 *  passent dans Prévu ET le plan du jour est validé (`plan.planifie_le`) — sans quoi l'écran n'offre pas la ★ sur
 *  Prévu (invite « Touche ★ pour ton essentiel » seulement après un Garder). */
export async function garderParApi(page, taches) {
  const jour = await jourServeur(page)
  await json(await page.request.post(`${API}/journee/planifier/`, {
    data: { jour, mode: 'express', lignes: taches.map((t) => ({ type: 'tache', id: t.id })), essentielles: [], triage: [] },
    headers: cle(),
  }), 'garder la journée')
}

/** « Garder » la journée comme la personne le peut CE jour-là : le bouton un jour travaillé ; un jour non travaillé l'écran
 *  n'en a pas (PT-2), la même route le fait. Les specs se jouent aussi le samedi. */
export async function garderLaJournee(page) {
  const etat = await etatJournee(page)
  if (etat.ouvre) return page.getByRole('button', { name: /^Garder (ces \d+|celle-ci)$/ }).first().click()
  await garderParApi(page, etat.taches.map((id) => ({ id })))
  return attendreAujourdhui(page)
}

/** La tâche complète (forme TACHE : `lock_version`, `statut`, `jour_prevu`, `projet`, `reports`…). */
export async function lireTache(page, id) {
  return json(await page.request.get(`${API}/taches/${id}/`), `lire la tâche ${id}`)
}

/** Les tâches dont le titre contient ces mots (faites comprises). */
export async function chercherTaches(page, mots) {
  const corps = await json(
    await page.request.get(`${API}/taches/`, { params: { q: mots, inclure_faites: 'true' } }), `chercher « ${mots} »`)
  return Array.isArray(corps) ? corps : (corps.results ?? [])
}

/** Les projets du compte (toutes les pages utiles aux specs : moins de 50). */
export async function listerProjets(page) {
  const corps = await json(await page.request.get(`${API}/projets/`), 'lister les projets')
  return Array.isArray(corps) ? corps : (corps.results ?? [])
}

/** Ouvre un écran de l'app et attend sa coquille (`.tch[data-ecran]`). */
export async function ouvrirEcran(page, chemin, ecran) {
  await page.goto(chemin)
  await expect(page.locator(`.tch[data-ecran="${ecran}"]`)).toBeVisible()
}

/** La ligne d'une tâche (Aujourd'hui, Projet, À trier : même hook `data-ligne`). */
export const ligne = (page, id) => page.locator(`[data-ligne="tache:${id}"]`)

/** Le toast « … · Annuler » (un seul à la fois). */
export const toast = (page) => page.getByRole('group', { name: 'Geste effectué' })

/** La région `role=status` qui annonce chaque geste au lecteur d'écran. */
export const annonce = (page) => page.locator('.tch .annonce')

/** Ouvre le menu « Actions pour « titre » » d'une ligne. Le bouton n'est cliquable qu'au survol (bureau) ou au
 *  focus : on survole donc la ligne d'abord, comme le fait la personne. */
export async function ouvrirActions(page, laLigne, titre) {
  await laLigne.hover()
  await laLigne.getByRole('button', { name: `Actions pour « ${titre} »` }).click()
}

/** Attend qu'Aujourd'hui ait lu sa journée (la ligne de progression est là). */
export async function attendreAujourdhui(page) {
  await ouvrirEcran(page, '/taches/aujourdhui', 'aujourdhui')
  await expect(page.getByRole('button', { name: /Détail de la journée$/ })).toBeVisible()
}

/** La section d'Aujourd'hui qui porte ce titre (Essentiel, Prévu, Ce soir). */
export const section = (page, titre) => page.locator('section.section')
  .filter({ has: page.getByRole('heading', { name: titre, exact: true }) })
