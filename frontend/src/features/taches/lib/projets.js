import { ABR_JOURS, ABR_MOIS } from './textes'

/* ============================================================================
   TCH89-TCH90 — Calculs PURS de l'écran « Un projet » (aucun rendu, aucune horloge : le jour est un argument).
   Tout vient de `projet_vue.json` ; rien n'est inventé ici : un compte absent du serveur reste absent.
   ========================================================================== */

/** Les trois vues d'un projet, dans l'ordre du sélecteur (`affichage.vue` : textes.md §2.6 « Vues »). */
export const VUES_PROJET = [['liste', 'Liste'], ['tableau', 'Tableau'], ['chronologie', 'Chronologie']]
export const CODES_VUES = VUES_PROJET.map(([code]) => code)

/** « {faites} sur {total} » d'une étape — seulement si le serveur le sert (`sections[].compteurs`,
 * `sans_section_compteurs` : { ouvertes, faites }, comme `projet.compteurs`), jamais recompté ici. */
export function compteEtape(compteurs) {
  const { faites, ouvertes } = compteurs ?? {}
  const total = Number.isInteger(compteurs?.total) ? compteurs.total : (Number.isInteger(ouvertes) && Number.isInteger(faites) ? ouvertes + faites : null)
  return Number.isInteger(faites) && Number.isInteger(total) && total > 0 ? `${faites} sur ${total}` : ''
}

/* Compteurs d'étape tenus à jour APRÈS un geste (déplacer une carte, cocher, rouvrir, puis « Annuler ») : la règle
   est celle du serveur, écrite dans `backend/django_core/apps/taches/selectors/projets.py::_compteurs` — une tâche
   SANS parent et non annulée compte ; « ouvertes » = à faire ou en attente, « faites » = faite. Appliquée aux seules
   cartes qui bougent ; un compteur que le serveur n'a pas servi n'est jamais inventé. */
const OUVERTS = ['a_faire', 'en_attente']
const genreDe = (statut) => (OUVERTS.includes(statut) ? 'ouvertes' : statut === 'fait' ? 'faites' : null)

function bougerCompteurs(compteurs, de, vers, deplace) {
  if (!compteurs || !Number.isInteger(compteurs.ouvertes) || !Number.isInteger(compteurs.faites)) return compteurs
  const suite = { ...compteurs }
  if (de) suite[de] = Math.max(0, suite[de] - 1)
  if (vers) suite[vers] += 1
  if (deplace && Number.isInteger(suite.total)) suite.total += deplace
  return suite
}

/** `vue` avec `fn` appliquée aux compteurs de l'étape `sectionId` (`null` : « Sans étape »). */
function surCompteurs(vue, sectionId, fn) {
  if (sectionId == null) return { ...vue, sans_section_compteurs: fn(vue.sans_section_compteurs) }
  return { ...vue, sections: (vue.sections ?? []).map((s) => (s.id === sectionId ? { ...s, compteurs: fn(s.compteurs) } : s)) }
}

/** La carte `item` quitte l'étape `deId` pour `versId` (`null` : « Sans étape ») : ses compteurs suivent. */
export function compteursApresDeplacement(vue, item, deId, versId) {
  const genre = genreDe(item?.statut)
  if (deId === versId || item?.parent_id != null || !genre) return vue
  return surCompteurs(surCompteurs(vue, deId, (c) => bougerCompteurs(c, genre, null, -1)), versId, (c) => bougerCompteurs(c, null, genre, 1))
}

/** La carte `item` (de l'étape `sectionId`) devient faite (`faite`) ou rouverte : ouvertes ↔ faites de SON étape. */
export function compteursApresStatut(vue, item, sectionId, faite) {
  if (item?.parent_id != null || item?.statut === 'annule') return vue
  return surCompteurs(vue, sectionId, (c) => bougerCompteurs(c, faite ? 'ouvertes' : 'faites', faite ? 'faites' : 'ouvertes', 0))
}

/** La tâche `item` sort du projet (`sens` = -1 : abandonnée, supprimée, déplacée) ou y revient (+1) : « x sur y » et son étape suivent. */
export function compteursApresRetrait(vue, item, sectionId, sens) {
  const genre = genreDe(item?.statut)
  if (item?.parent_id != null || !genre) return vue
  const { avancement } = vue
  const suite = avancement ? {
    ...vue, avancement: { ...avancement, total: avancement.total + sens, faites: avancement.faites + (genre === 'faites' ? sens : 0) },
  } : vue
  return surCompteurs(suite, sectionId, (c) => bougerCompteurs(c, sens < 0 ? genre : null, sens < 0 ? null : genre, sens))
}

const iso = (valeur) => (typeof valeur === 'string' && valeur ? valeur.slice(0, 10) : null)

/** R3-130 — UNE forme de date pour toute la Chronologie : « mer. 18 nov. » (jour, quantième ET mois, passé comme à venir ; l'année
 *  seulement quand ce n'est pas celle d'aujourd'hui). Avant : « mer. 18/11 » dans l'axe et « sam. 21 nov. » dans les jalons. */
export function jourFrise(date, aujourdhui) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date ?? ''))
  if (!m) return ''
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const texte = `${ABR_JOURS[new Date(Date.UTC(annee, mois - 1, jour)).getUTCDay()]} ${jour} ${ABR_MOIS[mois - 1]}`
  return aujourdhui && String(annee) !== String(aujourdhui).slice(0, 4) ? `${texte} ${annee}` : texte
}

/** Un jour AVANT aujourd'hui (en retard s'il porte une tâche ouverte, une étape ou un jalon non faits). */
export const estPasse = (jour, aujourdhui) => Boolean(jour) && Boolean(aujourdhui) && String(jour).slice(0, 10) < aujourdhui

/** Toutes les tâches chargées d'une vue : les étapes, puis « Sans étape ». */
export const toutesLesTaches = (vue) => [...(vue.sections ?? []).flatMap((s) => s.taches ?? []), ...(vue.sans_section ?? [])]

/** « {faites} sur {total} faites » d'une étape entièrement faite, sinon « {faites} sur {total} » ; rien sans compte servi. */
function detailEtape(compteurs) {
  const { faites, ouvertes } = compteurs ?? {}
  if (!Number.isInteger(faites) || !Number.isInteger(ouvertes) || faites + ouvertes === 0) return { texte: '', faite: false }
  const faite = ouvertes === 0
  return { texte: `${faites} sur ${faites + ouvertes}${faite ? ' faites' : ''}`, faite }
}

/**
 * Les éléments de la chronologie : étapes (`etape`), jalons (`jalon`), aujourd'hui (`auj`), échéance du projet
 * (`fin`) — ordonnés par date ; une étape sans date se range au jour même (« Sans date »). `sansDate` : les
 * tâches ouvertes qui n'ont ni jour prévu ni échéance.
 */
export function elementsChronologie(vue, aujourdhui) {
  const elements = []
  for (const s of vue.sections ?? []) {
    const debut = iso(s.date_debut)
    const fin = iso(s.date_fin)
    const { texte, faite } = detailEtape(s.compteurs)
    elements.push({ type: 'etape', id: `e${s.id}`, nom: s.nom, debut, fin, detail: texte, faite, date: debut ?? fin })
  }
  const sansDate = []
  for (const t of toutesLesTaches(vue)) {
    const jour = iso(t.echeance) ?? iso(t.jour_prevu)
    if (t.jalon && jour) elements.push({ type: 'jalon', id: `j${t.id}`, nom: t.titre, date: jour, detail: 'Jalon' })
    if (!iso(t.echeance) && !iso(t.jour_prevu) && !t.jalon) sansDate.push(t)
  }
  elements.push({ type: 'auj', id: 'auj', date: aujourdhui })
  if (iso(vue.projet?.echeance)) elements.push({ type: 'fin', id: 'fin', nom: 'Échéance du projet', date: iso(vue.projet.echeance) })
  const ordre = { etape: 0, jalon: 1, auj: 2, fin: 3 }
  // R3-130 — une étape sans aucune date va tout à la FIN (« Sans date » en dernier) ; elle prenait la clé d'aujourd'hui et se
  // rangeait AU MILIEU de la frise, avant ou après « Aujourd'hui » selon l'ordre des types
  const cle = (e) => e.date ?? '9999-12-31'
  elements.sort((a, b) => (cle(a) < cle(b) ? -1 : cle(a) > cle(b) ? 1 : ordre[a.type] - ordre[b.type]))
  return { elements, sansDate }
}

// ── TCH157 — modèles de projet ──────────────────────────────────────────────

/** Les étapes d'un contenu de modèle (`modele.json`) et leur nombre de tâches ; « Sans étape » en dernier s'il y en a. */
export function etapesDuModele(contenu) {
  const sections = contenu?.sections ?? []
  const taches = contenu?.taches ?? []
  const lignes = sections.map((s, i) => ({ nom: s.nom, n: taches.filter((t) => t.section_index === i).length }))
  const sans = taches.filter((t) => t.section_index == null).length
  return sans > 0 ? [...lignes, { nom: 'Sans étape', n: sans }] : lignes
}

/** Les étapes d'un projet lu (`projet_vue.json`) et leur nombre de tâches, tels que le serveur les compte. */
export function etapesDuProjet(vue) {
  const nombre = (c) => (c && Number.isInteger(c.ouvertes) && Number.isInteger(c.faites) ? c.ouvertes + c.faites : null)
  const lignes = (vue?.sections ?? []).map((s) => ({ nom: s.nom, n: nombre(s.compteurs) }))
  const sans = nombre(vue?.sans_section_compteurs)
  return sans > 0 ? [...lignes, { nom: 'Sans étape', n: sans }] : lignes
}

/** Les NOMS des étapes d'un projet lu, sans leur nombre : celui du projet n'est pas celui d'une copie (tâches
 *  confidentielles écartées, sous-tâches comprises) ; le nombre d'une copie vient de l'aperçu du serveur. */
export const nomsDesEtapes = (vue) => etapesDuProjet(vue).map(({ nom }) => ({ nom, n: null }))

/** Le premier jour daté d'un aperçu d'instanciation (`modele_instancier.json`), ou `null` sans aucune date. */
export function premiereDate(apercu) {
  const jours = (apercu?.taches ?? []).map((t) => t.jour_prevu ?? t.echeance).filter(Boolean).sort()
  return jours[0] ?? null
}
