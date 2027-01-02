// L5F-163 — les vues de la liste des leads et LEURS NOMBRES. Module pur.
// La règle d'urgence vient de views/groupesUrgence.js, jamais réécrite ici.
import {
  COLD_STAGE, EMPTY_FILTERS, SANS_RESPONSABLE, SIGNED_STAGE, filterLeads, estOppose, isPerdu,
} from '../../../features/crm/stages'
import { GROUPES_URGENCE, groupeUrgence, grouperParUrgence } from './views/groupesUrgence'

export const VUES_URGENCE = [{ cle: 'a_traiter', libelle: 'À traiter' }, ...GROUPES_URGENCE]

// Les listes de « Autres listes » : chacune remplace les filtres en cours.
export const LISTES = [
  { cle: 'sans_responsable', libelle: 'Sans responsable', filtres: { owner: SANS_RESPONSABLE } },
  { cle: 'tous', libelle: 'Tous les leads', filtres: { archived: 'tous', perdus: 'avec' } },
  { cle: 'signes', libelle: 'Signés', filtres: { stage: SIGNED_STAGE } },
  { cle: 'froid', libelle: 'Froid', filtres: { stage: COLD_STAGE } },
  { cle: 'archives', libelle: 'Archivés', filtres: { archived: 'seuls' } },
]

/**
 * La rangée des vues faute de place — règle écrite UNE fois : les dernières
 * passent dans « Autres listes », une à une, tant que la rangée déborde. `vues`
 * = tout ce que porte la rangée, dans l'ordre : `{ cle, largeur, fixe }` ; une
 * entrée `fixe` (vue active, outil) ne sort jamais. Sans largeur mesurée
 * (`disponible` nul), rien ne sort.
 */
export function vuesEnTrop(vues, disponible, ecart = 0) {
  const sorties = new Set()
  if (!(disponible > 0)) return sorties
  let total = vues.reduce((s, v) => s + v.largeur + ecart, -ecart)
  for (let i = vues.length - 1; i >= 0 && total > disponible; i -= 1) {
    if (vues[i].fixe) continue
    sorties.add(vues[i].cle)
    total -= vues[i].largeur + ecart
  }
  return sorties
}

export const cherche = (filters) => Boolean((filters.q ?? '').trim())

// Un nom de personne choisi comme responsable ; « Sans responsable » est une
// liste, pas une personne.
/** `?owner=` a trois formes : un nom, « Sans responsable », ou l'identifiant des liens du cockpit,
    remplacé par le nom dès qu'un lead lu le porte. */
export function responsableNomme(filters, leads) {
  if (!/^\d+$/.test(filters.owner ?? '')) return filters
  const nom = (leads ?? []).find((l) => String(l.owner) === filters.owner)?.owner_nom
  return nom ? { ...filters, owner: nom } : filters
}

const parPersonne = (filters) => Boolean(filters.owner) && filters.owner !== SANS_RESPONSABLE

/** Les filtres que l'écran applique : une recherche porte sur tous les leads
    chargés, donc sans la vue d'urgence, sans filtre de responsable et sans le
    masquage des perdus de départ. */
export const filtresAffiches = (filters) => (cherche(filters) ? {
  ...filters,
  vue: '',
  mesLeads: false,
  owner: parPersonne(filters) ? EMPTY_FILTERS.owner : filters.owner,
  perdus: filters.perdus === EMPTY_FILTERS.perdus ? 'avec' : filters.perdus,
} : filters)

const retenir = (leads, filters, options) => (
  filterLeads(leads, filtresAffiches(filters), { ...options, groupeUrgence })
)

export const libelleVue = (cle) => VUES_URGENCE.find((v) => v.cle === cle)?.libelle

/** Les leads des filtres, dans l'ordre d'urgence quand c'est le tri choisi
    (les autres tris sont appliqués par les vues). */
export function filtrerLeads(leads, filters, options) {
  const retenus = retenir(leads, filters, options)
  if (filters.tri !== 'urgence') return retenus
  const { groupes, horsATraiter } = grouperParUrgence(retenus)
  return [...groupes.flatMap((g) => g.leads), ...horsATraiter]
}

/** La liste de « Autres listes » que montrent ces filtres, ou undefined. */
export const listeActive = (filters) => (filters.vue ? undefined : LISTES.find(
  (l) => Object.entries(l.filtres).every(([cle, valeur]) => filters[cle] === valeur),
))

/** Les filtres d'une liste : la recherche et le tri restent. */
export const filtresDeListe = (filters, cle) => ({
  ...EMPTY_FILTERS,
  q: filters.q,
  tri: filters.tri,
  ...LISTES.find((l) => l.cle === cle).filtres,
})

/** LE résultat d'« Effacer les filtres », d'où qu'on le déclenche : filtres et
    recherche partent, on reste dans la vue ou la liste affichée. */
export const filtresEffaces = (filters) => ({
  ...EMPTY_FILTERS,
  vue: filters.vue,
  tri: filters.tri,
  ...listeActive(filters)?.filtres,
})

/** Vrai quand « Effacer les filtres » ne changerait rien. */
export const rienAEffacer = (filters) => Object.entries(filtresEffaces(filters))
  .every(([cle, valeur]) => filters[cle] === valeur)

/* « À traiter » est un point de départ, jamais une cage. Les valeurs de filtre
   qui désignent des leads qu'aucune vue d'urgence ne montre, écrites ICI. */
const HORS_VUES = {
  archived: ['tous', 'seuls'],
  perdus: ['avec', 'seuls'],
  stage: [SIGNED_STAGE, COLD_STAGE],
}

/**
 * LA règle, pour tout changement de filtres (`avant` → `apres`), quel qu'en soit
 * l'auteur : une valeur de HORS_VUES qu'on vient de choisir fait quitter la vue
 * d'urgence. Une valeur déjà là ne compte pas : choisir la vue la remet.
 */
export function ajusterVue(avant, apres) {
  if (!apres.vue) return apres
  const demande = Object.entries(HORS_VUES).some(
    ([cle, valeurs]) => apres[cle] !== avant[cle] && valeurs.includes(apres[cle]),
  )
  return demande ? { ...apres, vue: '' } : apres
}

// Les états où la vue n'aurait aucun lead à montrer.
const SANS_RIEN_A_TRAITER = {
  archived: ['seuls'],
  perdus: ['seuls'],
  stage: [SIGNED_STAGE, COLD_STAGE],
}

/**
 * Un état COMPLET qu'on rouvre (adresse, lien, vue enregistrée) n'est pas un
 * changement de filtres : il est repris tel quel. La vue ne tombe que si elle
 * n'aurait rien à montrer.
 */
export const etatRouvert = (filters) => (filters.vue && Object.entries(SANS_RIEN_A_TRAITER)
  .some(([cle, valeurs]) => valeurs.includes(filters[cle]))
  ? { ...filters, vue: '' }
  : filters)

/** Les filtres d'une vue d'urgence : on quitte la liste affichée, les autres
    filtres restent. Le tri de départ (« récent ») cède à l'urgence ; un autre
    tri choisi reste. */
export function filtresDeVue(filters, cle) {
  const suivant = { ...filters, vue: cle }
  if (!suivant.tri || suivant.tri === EMPTY_FILTERS.tri) suivant.tri = 'urgence'
  for (const k of Object.keys(listeActive(filters)?.filtres ?? {})) suivant[k] = EMPTY_FILTERS[k]
  // Seuls les archivés, les seuls perdus, Signé et Froid n'ont aucun lead à
  // traiter : choisir la vue les retire.
  if (suivant.archived === 'seuls') suivant.archived = EMPTY_FILTERS.archived
  if (suivant.perdus === 'seuls') suivant.perdus = EMPTY_FILTERS.perdus
  if (HORS_VUES.stage.includes(suivant.stage)) suivant.stage = EMPTY_FILTERS.stage
  return suivant
}

// Ce que les leads chargés (selon `archived`) permettent de compter.
const couvre = (charges, voulu) => {
  if (voulu === 'tous') return charges === 'tous'
  if (voulu === 'seuls') return charges !== 'actifs'
  return charges !== 'seuls'
}

/** La seule réponse à « la liste est-elle entièrement chargée ? » : toutes les
    pages lues AVEC SUCCÈS. Sinon aucun nombre de leads ne s'affiche. */
export const listeEstComplete = ({ leadsParams, fetchLeadsInFlight, leadsError }) => (
  leadsParams != null && !fetchLeadsInFlight && !leadsError
)

/**
 * LES NOMBRES DE LA PAGE, tous lus ici : `{ a_traiter, retard, jour, rien,
 * plus, mesLeads, sans_responsable, tous, signes, froid, archives }`. Chaque
 * nombre est celui que le clic afficherait. Une clé ABSENTE veut dire « total
 * inconnu » : on n'affiche alors aucun nombre. `complet` = la liste est
 * entièrement chargée. Les totaux du serveur (`leads/compteurs/`) se
 * brancheront ici.
 */
export function compterVues(leads, filters, { myUsername, complet } = {}) {
  const comptes = {}
  if (!complet) return comptes
  const charges = filters.archived ?? 'actifs'
  const compter = (f) => retenir(leads, f, { myUsername }).length
  if (couvre(charges, 'actifs')) {
    // Sous une recherche la vue est suspendue : elle n'a pas de nombre à dire.
    if (!cherche(filters)) {
      for (const { cle } of VUES_URGENCE) comptes[cle] = compter(filtresDeVue(filters, cle))
    }
    // Une recherche suspend aussi « Mes leads » : pas de nombre à dire.
    if (!cherche(filters)) {
      comptes.mesLeads = compter({ ...filtresDeVue(filters, 'a_traiter'), mesLeads: true })
    }
  }
  for (const { cle } of LISTES) {
    const f = filtresDeListe(filters, cle)
    if (couvre(charges, f.archived)) comptes[cle] = compter(f)
  }
  return comptes
}

/**
 * « Chaque vue garde son nombre quand une autre est active » : ouvrir « Archivés »
 * relit une autre liste, qui ne permet plus de compter « À traiter ». Le dernier
 * nombre EXACT reste alors, tant que ni les autres filtres ni les leads n'ont
 * bougé (`gestes` = numéro de la dernière écriture, `complet` = rien n'est en panne).
 * `memoire` = `{ cle, comptes }` du rendu d'avant ; rend la suivante.
 */
export function garderComptes(memoire, comptes, filters, { gestes, myUsername } = {}) {
  const base = { ...filtresDeVue(filters, 'a_traiter'), tri: '' }
  const cle = JSON.stringify([gestes, myUsername, base])
  const avant = memoire?.cle === cle ? memoire.comptes : {}
  const suivants = { ...avant, ...comptes }
  const change = memoire?.cle !== cle || Object.keys(suivants).some((k) => suivants[k] !== avant[k])
  return change ? { cle, comptes: suivants } : memoire
}

const RAISONS = ['En cours', 'Froid', 'Archivées', 'Signé', 'Perdues', 'Ne plus contacter']
const raison = (lead) => {
  if (lead.is_archived) return 'Archivées'
  if (lead.stage === COLD_STAGE) return 'Froid'
  if (lead.stage === SIGNED_STAGE) return 'Signé'
  if (isPerdu(lead)) return 'Perdues'
  // Sous « Perdus seuls », ce sont les leads en cours qui sont masqués.
  return estOppose(lead) ? 'Ne plus contacter' : 'En cours'
}

/**
 * L5F-165 — ce que « À traiter » (ou la liste sans vue) masque : `tout` = les
 * filtres de « Tout montrer » (recherche et autres filtres gardés), `raisons` =
 * les seules raisons réellement présentes, `nombre` = le total exact, ou null
 * tant que les archivés et toutes les pages ne sont pas chargés.
 */
export function fichesMasquees(leads, filters, { myUsername, complet } = {}) {
  const base = filters.vue ? filtresDeVue(filters, 'a_traiter') : filters
  const tout = { ...base, vue: '', archived: 'tous', perdus: 'avec' }
  const vus = new Set(retenir(leads, base, { myUsername }))
  const masques = retenir(leads, tout, { myUsername }).filter((l) => !vus.has(l))
  const presentes = new Set(masques.map(raison))
  return {
    tout,
    raisons: RAISONS.filter((r) => presentes.has(r)),
    nombre: complet && filters.archived === 'tous' ? masques.length : null,
    // Les masquées hors archivées : exactes dès que la liste des actifs est lue.
    actives: complet ? masques.filter((l) => !l.is_archived).length : null,
  }
}

/**
 * Ce qu'une recherche doit DIRE, à partir des leads qu'elle affiche (`affiches`).
 * `suspendus` : ce qu'elle laisse de côté ; `hors` : les trouvés que l'écran sans
 * recherche ne montrerait pas (`restreindre` = lien d'équipe) ;
 * `ecartes` : ceux qui répondent mais que les filtres choisis retiennent encore.
 */
export function bilanRecherche(leads, filters, affiches, { myUsername, restreindre, lien } = {}) {
  if (!cherche(filters)) return null
  const tous = filterLeads(leads, {
    ...EMPTY_FILTERS, q: filters.q, perdus: 'avec', archived: filters.archived,
  })
  const normal = new Set(restreindre(filterLeads(affiches, filters, { myUsername, groupeUrgence })))
  const suspendus = [
    filters.vue && `à « ${libelleVue(filters.vue)} »`,
    filters.mesLeads && 'à « Mes leads »',
    parPersonne(filters) && 'au responsable choisi',
    lien === 'equipe' && 'à l’équipe choisie',
  ].filter(Boolean)
  return {
    suspendus,
    hors: affiches.filter((l) => !normal.has(l)),
    ecartes: Math.max(0, tous.length - affiches.length),
  }
}
