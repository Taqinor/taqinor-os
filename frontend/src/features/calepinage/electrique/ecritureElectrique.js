/* R105-7 — le JETON d'écriture de l'étape Électrique, commun à toutes ses cartes : l'écriture part avec l'empreinte LUE ;
   refusée parce que les réglages ont changé ailleurs (409 `document_modifie`), elle relit et rapproche clé par clé. Ce qui
   n'a changé que d'un côté se rejoint sans rien demander ; un même réglage changé des deux côtés est un conflit que
   seul l'utilisateur tranche. */
import calepinageApi from '../../../api/calepinageApi'
import { estPanneReseau } from '../brouillon'
import { lireConflit } from '../conflitEcriture'
import { TERRE_CHAMPS } from './DecisionsElectriques.helpers'
import { ROLES } from './MaterielElectrique.helpers'

export const RELECTURE_EN_PANNE = 'Saisies non enregistrées : ces réglages ont été modifiés ailleurs et n’ont pas pu être relus. Réessayez.'
export const SANS_RESEAU = 'Non enregistré : pas de réseau.'
export const SANS_REPONSE = 'Le serveur n’a pas répondu à temps : l’enregistrement n’est pas confirmé.'
export const ERREUR_SERVEUR = 'Le serveur a rencontré une erreur : l’enregistrement n’est pas confirmé.'
/* Un délai dépassé ou une panne n'est pas un refus : l'écran RELIT le serveur avant de dire quoi que ce soit. */
export const RETROUVE = 'La réponse n’est pas arrivée ; relu sur le serveur : votre saisie est bien enregistrée.'
export const PAS_RETROUVE = 'La réponse n’est pas arrivée ; relu sur le serveur : votre saisie n’apparaît pas enregistrée. Réessayez.'
/** Relectures sans conflit tentées de suite (d'autres cartes écrivent la même entrée) avant de rendre la main. */
export const ESSAIS = 3

export const lireServeur = async (id) => {
  const { data } = (await calepinageApi.calepinages.entreeElectrique(id, { suppressErrorToast: true })) ?? {}
  return { entree: data?.entree ?? {}, empreinte: data?.empreinte ?? null, candidats: data?.candidats ?? null }
}

/** Le refus est montré par l'écran, sous son champ ou en bandeau. Sans jeton servi, aucun en-tête : l'écriture reste acceptée. */
export const configEcriture = (empreinte) => ({
  suppressErrorToast: true,
  ...(empreinte ? { headers: { 'If-Match': `"${empreinte}"` } } : {}),
})

/** Les deux documents à jeton de l'étape : l'entrée électrique, et le raccordement (sa propre clé stockée). */
export const PORTE_ENTREE = {
  lire: lireServeur,
  ecrire: (id, ...reste) => calepinageApi.calepinages.enregistrerEntreeElectrique(id, ...reste),
}
export const PORTE_RACCORDEMENT = {
  lire: async (id) => {
    const { data } = (await calepinageApi.calepinages.raccordement(id, { suppressErrorToast: true })) ?? {}
    return { entree: data?.saisie ?? {}, empreinte: data?.empreinte ?? null }
  },
  ecrire: (id, ...reste) => calepinageApi.calepinages.enregistrerRaccordement(id, ...reste),
}

/** Vrai quand le serveur n'a rien refusé : pas de réponse (délai, réseau) ou erreur 5xx. Un refus est un 4xx. */
export const sansRefus = (err) => !err?.response || err.response.status >= 500

/** L'affectation relue, sans les centres `cx`/`cy` que le serveur ajoute aux lignes envoyées sans (`memoriser_centres`). */
const sansCentresAjoutes = (servies, envoyees) => (!Array.isArray(servies) ? servies : servies.map((ligne, rang) => {
  const envoyee = envoyees?.[rang]
  if (!estObjet(ligne) || !estObjet(envoyee) || !rien(envoyee.cx) || !rien(envoyee.cy)) return ligne
  const { cx: _cx, cy: _cy, ...reste } = ligne
  return reste
}))

/** Chaque clé envoyée se retrouve-t-elle telle quelle dans le document relu ? */
export const estEnregistre = (corps, lu) => Object.entries(corps).every(([cle, v]) => memeReglage(
  cle === 'affectation_manuelle' ? sansCentresAjoutes(lu?.[cle], v) : lu?.[cle],
  typeof v === 'string' ? v.trim() : v)) // le serveur range un texte sans ses espaces de bord

/** La phrase d'une écriture restée sans réponse (ou jamais relue) ; `null` quand le serveur a répondu un refus. */
export function phraseSansReponse(err) {
  if (err?.phrase) return err.phrase
  if (!sansRefus(err)) return null
  if (err?.response) return ERREUR_SERVEUR
  return estPanneReseau(err) ? SANS_RESEAU : SANS_REPONSE
}

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const rien = (v) => v === null || v === undefined || v === ''

const sansContenu = (v) => rien(v) || (typeof v === 'object' && Object.keys(v).length === 0)

/** Deux valeurs JSON égales : l'ordre des clés, `null`, un bloc vide et l'absence, `12` et `"12"` ne font pas une différence. */
export function memeReglage(a, b) {
  if (sansContenu(a) || sansContenu(b)) return sansContenu(a) && sansContenu(b)
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => memeReglage(v, b[i]))
  }
  if (estObjet(a) || estObjet(b)) {
    return estObjet(a) && estObjet(b)
      && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((cle) => memeReglage(a[cle], b[cle]))
  }
  if (typeof a === 'boolean' || typeof b === 'boolean') return a === b
  return String(a) === String(b) || Number(a) === Number(b)
}

/** Ces clés n'ont de sens qu'ensemble : une batterie et son nombre de packs, un point et ses deux coordonnées. */
const INSEPARABLES = [['produit', 'packs'], ['cx', 'cy']]

/**
 * Rapproche la demande de ce que le serveur porte maintenant. `base` : l'entrée lue par la carte ; `depart` : ce que la
 * carte affichait avant le geste ; `lue` : l'entrée relue. `geste` : la demande entière est voulue (un bouton, une liste),
 * même quand elle renvoie la valeur affichée. Rend `{ corps, conflits }`.
 */
export function rapprocherCorps({ corps, base, depart, lue, geste = false }) {
  const conflits = []
  const feuille = (chemin, b, d, ici, lu) => {
    if (!geste && memeReglage(ici, d) && !memeReglage(lu, b)) return lu
    if (!memeReglage(lu, b) && !memeReglage(lu, ici)) conflits.push({ chemin, enregistre: lu, saisi: ici })
    return ici
  }
  const noeud = (chemin, b, d, ici, lu) => {
    const objets = [ici, lu].some(estObjet) && [b, d, ici, lu].every((v) => estObjet(v) || rien(v))
    if (!objets) return feuille(chemin, b, d, ici, lu)
    const cles = [...new Set([...Object.keys(lu ?? {}), ...Object.keys(ici ?? {})])]
    const fusion = {}
    const lies = INSEPARABLES.find((groupe) => cles.includes(groupe[0])) ?? []
    if (lies.length) {
      const extrait = (v) => Object.fromEntries(lies.filter((c) => !rien(v?.[c])).map((c) => [c, v[c]]))
      Object.assign(fusion, feuille(chemin, extrait(b), extrait(d), extrait(ici), extrait(lu)))
    }
    for (const cle of cles.filter((c) => !lies.includes(c))) {
      const valeur = noeud(`${chemin}.${cle}`, b?.[cle], d?.[cle], ici?.[cle], lu?.[cle])
      if (valeur !== undefined) fusion[cle] = valeur
    }
    return Object.keys(fusion).length || !rien(ici) ? fusion : null
  }
  const fusion = Object.fromEntries(Object.keys(corps).map((cle) => (
    [cle, noeud(cle, base?.[cle], (depart ?? base)?.[cle], corps[cle], lue?.[cle])])))
  return { corps: fusion, conflits }
}

const LIBELLES = {
  ...Object.fromEntries(ROLES.map((r) => [r.champ, r.libelle])),
  ...Object.fromEntries(TERRE_CHAMPS.map((c) => [`terre.${c.cle}`, c.libelle])),
  nombre_onduleurs: 'Nombre d’onduleurs',
  affectation_manuelle: 'Affectation des chaînes',
  batterie: 'Batterie',
  hors_reseau: 'Site hors réseau',
  'protections.ecartes': 'Organes écartés',
  'protections.ajouts': 'Organes ajoutés',
  'protections.exigences.arret_rapide': 'Arrêt rapide',
  polystring: 'Pans regroupés',
  'cheminement.pans': 'Parcours du câble',
  protections: 'Protections',
  terre: 'Mise à la terre',
}

/** Le libellé du réglage, ou celui du bloc qui le contient : jamais une clé brute. */
const libelleDu = (chemin, libelles) => {
  for (let c = chemin; c; c = c.includes('.') ? c.slice(0, c.lastIndexOf('.')) : '') {
    if (libelles[c]) return libelles[c]
  }
  return 'Réglage'
}

const MOTS = { le_long_de_la_rangee: 'le long de la rangée', aller_retour: 'aller-retour' }

/** La valeur en mots : un produit par son nom, une liste par son compte ; jamais un identifiant ni un bloc brut. */
function enMots(chemin, valeur, candidats, mots) {
  if (chemin === 'affectation_manuelle') {
    if (!valeur?.length) return 'automatique'
    const n = new Set(valeur.map((l) => l?.chaine).filter((c) => !rien(c))).size
    return `${n} chaîne${n > 1 ? 's' : ''} à la main`
  }
  if (rien(valeur)) return ''
  if (typeof valeur === 'boolean') return valeur ? 'oui' : 'non'
  const nom = (liste, id) => candidats?.[liste]?.find((c) => c.id === Number(id))?.libelle ?? 'un autre produit'
  const role = ROLES.find((r) => r.champ === chemin)
  if (role) return nom(role.candidats, valeur)
  if (Array.isArray(valeur)) {
    const reperes = valeur.map((l) => l?.repere ?? l?.designation).filter(Boolean)
    return reperes.length ? reperes.join(', ') : `${valeur.length} ligne${valeur.length > 1 ? 's' : ''}`
  }
  if (estObjet(valeur)) {
    if (chemin !== 'batterie') return Object.keys(valeur).length ? 'renseigné' : ''
    if (rien(valeur.produit)) return rien(valeur.packs) ? 'aucune' : `${valeur.packs} pack${valeur.packs > 1 ? 's' : ''}`
    return `${nom('batteries', valeur.produit)}${valeur.packs > 1 ? ` × ${valeur.packs}` : ''}`
  }
  return mots[valeur] ?? String(valeur)
}

export const conflitsEnMots = (conflits, candidats, { libelles = {}, mots = {} } = {}) => conflits.map(({ chemin, enregistre, saisi }) => ({
  chemin,
  libelle: libelleDu(chemin, { ...LIBELLES, ...libelles }),
  enregistre: enMots(chemin, enregistre, candidats, { ...MOTS, ...mots }),
  saisi: enMots(chemin, saisi, candidats, { ...MOTS, ...mots }),
}))

/**
 * Écrit `corps` avec le jeton de `lecture`, et rejoue après rapprochement tant que rien ne se contredit. `propre` : ce que
 * cette carte a elle-même enregistré depuis cette lecture (on n'entre jamais en conflit avec soi-même).
 * Rend `{ res, corps }`, ou `{ conflits, corps, lue }` ; lève le refus du serveur tel quel. Sans réponse (ou 5xx), le
 * document est relu : la saisie y est ⇒ `{ res: null, corps, retrouve: true }` ; sinon l'erreur est levée avec sa phrase.
 * `sansRelecture` : l'entrée relue ne prouve pas le CALCUL attendu (liste vidée : raccordement automatique).
 */
export async function ecrireAvecJeton(id, porte, { corps, lecture, depart, geste, config, sansRelecture = false }, propre = {}) {
  const base = { ...(lecture?.entree ?? {}), ...propre }
  let envoi = corps
  let empreinte = lecture?.empreinte ?? null
  for (let essai = 1; ; essai += 1) {
    // `silencieuxExpiration` : le délai dépassé est dit par l'écran seul, jamais doublé par la bulle globale.
    const options = { silencieuxExpiration: true, ...config, ...(empreinte ? configEcriture(empreinte) : {}) }
    try {
      const res = await porte.ecrire(id, envoi, options)
      return { res, corps: envoi }
    } catch (err) {
      if (sansRefus(err) && !sansRelecture) {
        const relu = await porte.lire(id).catch(() => null)
        if (relu && estEnregistre(envoi, relu.entree)) return { res: null, corps: envoi, retrouve: true }
        if (relu && !estPanneReseau(err)) throw Object.assign(err, { phrase: PAS_RETROUVE })
      }
      if (!lireConflit(err)?.documentModifie) throw err
      const lue = essai === ESSAIS ? null : await porte.lire(id).catch(() => null)
      if (!lue) throw Object.assign(new Error(RELECTURE_EN_PANNE), { phrase: RELECTURE_EN_PANNE })
      const rapproche = rapprocherCorps({ corps, base, depart, lue: lue.entree, geste })
      if (rapproche.conflits.length) return { conflits: rapproche.conflits, corps: rapproche.corps, lue }
      envoi = rapproche.corps
      empreinte = lue.empreinte
    }
  }
}
