// T4-B4-010 — la DERNIÈRE lecture de « Prêt à envoyer ? » par calepinage, rangée par étape : le rail des étapes la lit
// pour dire « N à régler » sur la MÊME liste que la colonne (plus de tuile « fait » quand la liste a des points à
// régler dans cette étape). Aucun appel réseau ici : PretAEnvoyer publie ce qu'il a lu ; sans lecture, `null`.
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { cibleDuReglage, groupeDuControle, pointsServis, sansCleInterne } from './PretAEnvoyer.helpers'

const lectures = new Map() // id → { [etape]: nombre de contrôles à régler ou bloquants }
const abonnes = new Set()
const completes = new Set() // ids dont la lecture publiée couvre TOUTES les étapes (une lecture sans `filtre` a eu lieu)
const tentees = new Set() // ids dont la relecture complète a déjà été lancée (une seule par demande, réussie ou non)
/* Lot 69 — un enregistrement périme la lecture ; sans carte montée (étape Toit), personne ne la relisait : « Devis bloqué »
   disparaissait et « Générer le devis » redevenait cliquable. La péremption DEMANDE maintenant une relecture complète, et
   les points bloquants de la dernière lecture servie restent dits jusqu'à ce que le serveur en serve d'autres. */
const demandes = new Map() // id → nombre de relectures complètes demandées par une péremption
const rangTentative = new Map() // id → rang de la dernière relecture complète lancée
const derniersBloquants = new Map() // id → points bloquants de la dernière lecture servie (gardés quand elle est périmée)
const estBloquant = (p) => p.etat === 'bloquant'
const phrasesUnSeulChiffre = new Map() // id → `valeur_texte` SERVIE du contrôle `un_seul_chiffre` (D-ACAL-223 : la phrase d'un devis signé)
const pointsLus = new Map() // id → [{ code, etape, texte? }] : les points à régler / bloquants de la dernière lecture servie (`texte` : la phrase SERVIE d'un refus jugé)
/* Reprise R42 — la lecture publiée n'était jamais périmée : un point corrigé puis enregistré restait « 1 à régler » sur le
   rail, qui la préfère au parcours. Chaque lecture porte un RANG (horloge croissante, sans date) : une publication est
   rangée à son arrivée, une relecture complète et le parcours à leur DEMANDE. Quand un parcours demandé APRÈS une
   publication est servi, il la périme (`perimerLecturePret`) : le rail dit l'état le plus récent. */
let horloge = 0
const rangs = new Map() // id → { [etape]: rang de la lecture qui l'a publiée }
const perimes = new Map() // id → rang du dernier parcours servi : une lecture DEMANDÉE avant lui n'est plus publiée

/** Le rang d'une lecture (pris à la demande ou à l'arrivée) : strictement croissant. */
export function rangDeLecture() {
  horloge += 1
  return horloge
}

/** R26-7 — la phrase SERVIE d'un point refusé PAR UN SEUIL (`seuil_source` servi) : c'est la phrase du bandeau, reprise telle quelle.
    Un « Non calculé : … » (aucun seuil jugeant) n'est pas un refus : pas de phrase. */
const texteDuRefus = (c) => (c.etat === 'a_regler' && c.seuil_source && typeof c.valeur_texte === 'string' && c.valeur_texte
  ? { texte: c.valeur_texte } : {})

/* Lot 69 (devis-bloque) — un point lu garde aussi son état, son libellé, sa cause et sa cible SERVIS : le bouton du devis,
   rendu dans un portail (hors du contexte de la liste), sait AVANT l'envoi qu'un point bloque le devis et où il se règle. */
const pointLu = (c, etape) => ({
  code: c.code, etape, etat: c.etat, libelle: typeof c.libelle === 'string' ? c.libelle : '',
  cause: pointsServis(c)[0]?.phrase || sansCleInterne(c.cause), cible: cibleDuReglage(c) ?? null, ...texteDuRefus(c),
})

/** Publie une lecture servie : `filtre` null = toutes les étapes ; sinon seule l'étape filtrée est remplacée. */
export function publierLecturePret(calepinageId, filtre, controles) {
  if (calepinageId == null || !Array.isArray(controles)) return
  const cle = String(calepinageId)
  const comptes = {}
  const phraseAvant = phrasesUnSeulChiffre.get(cle) ?? null
  for (const c of controles) {
    const etape = groupeDuControle(c)
    if (filtre && etape !== filtre) continue
    if (c.code === 'un_seul_chiffre') phrasesUnSeulChiffre.set(cle, typeof c.valeur_texte === 'string' ? c.valeur_texte : null)
    comptes[etape] = (comptes[etape] ?? 0) + (c.etat === 'a_regler' || c.etat === 'bloquant' ? 1 : 0)
  }
  if (filtre) comptes[filtre] = comptes[filtre] ?? 0
  const rang = rangDeLecture()
  rangs.set(cle, { ...(filtre ? rangs.get(cle) : {}), ...Object.fromEntries(Object.keys(comptes).map((e) => [e, rang])) })
  const points = controles.filter((c) => (c.etat === 'a_regler' || c.etat === 'bloquant')
    && (!filtre || groupeDuControle(c) === filtre)).map((c) => pointLu(c, groupeDuControle(c)))
  if (!filtre) completes.add(cle)
  const pointsAvant = JSON.stringify(pointsLus.get(cle) ?? [])
  pointsLus.set(cle, [...(filtre ? (pointsLus.get(cle) ?? []).filter((p) => p.etape !== filtre) : []), ...points])
  derniersBloquants.set(cle, [...(filtre ? (derniersBloquants.get(cle) ?? []).filter((p) => p.etape !== filtre) : []),
    ...points.filter(estBloquant)])
  const avant = lectures.get(cle)
  const apres = filtre ? { ...(avant ?? {}), ...comptes } : comptes
  if (avant && JSON.stringify(avant) === JSON.stringify(apres) && pointsAvant === JSON.stringify(pointsLus.get(cle))
    && phraseAvant === (phrasesUnSeulChiffre.get(cle) ?? null)) return
  lectures.set(cle, apres)
  abonnes.forEach((f) => f())
}

/** R42 — la lecture COMPLÈTE d'un calepinage, quand seule une étape avait été publiée (l'étape Électrique lit `filtre`) : elle
    ne remplace jamais une étape déjà publiée (sa lecture, plus récente, fait foi), elle complète les autres. */
export function completerLecturePret(calepinageId, controles, rang = rangDeLecture()) {
  if (calepinageId == null || !Array.isArray(controles)) return
  const cle = String(calepinageId)
  // Reprise R42 — demandée avant un parcours déjà servi : plus ancienne que lui, elle ne publie rien.
  if (rang < (perimes.get(cle) ?? 0)) return
  const avant = lectures.get(cle) ?? {}
  const comptes = {}
  const points = []
  for (const c of controles) {
    const etape = groupeDuControle(c)
    if (etape in avant) continue
    const ouvert = c.etat === 'a_regler' || c.etat === 'bloquant'
    if (c.code === 'un_seul_chiffre' && !phrasesUnSeulChiffre.has(cle)) {
      phrasesUnSeulChiffre.set(cle, typeof c.valeur_texte === 'string' ? c.valeur_texte : null)
    }
    comptes[etape] = (comptes[etape] ?? 0) + (ouvert ? 1 : 0)
    if (ouvert) points.push(pointLu(c, etape))
  }
  completes.add(cle)
  pointsLus.set(cle, [...(pointsLus.get(cle) ?? []), ...points])
  derniersBloquants.set(cle, pointsLus.get(cle).filter(estBloquant))
  lectures.set(cle, { ...comptes, ...avant })
  rangs.set(cle, { ...Object.fromEntries(Object.keys(comptes).map((e) => [e, rang])), ...rangs.get(cle) })
  abonnes.forEach((f) => f())
}

/** Lot 69 — la relecture complète peut repartir ; d'ici son retour le rail ne dit ni « fait » ni « à régler ». */
function redemander(cle) {
  tentees.delete(cle)
  terminees.delete(cle)
  demandes.set(cle, (demandes.get(cle) ?? 0) + 1)
}

/** Reprise R42 — un parcours DEMANDÉ au rang `rang` vient d'être servi : les étapes publiées avant cette demande sont
    périmées (le rail retombe sur le parcours, plus récent) ; une étape publiée après reste. Lot 69 — la liste
    complète est alors redemandée UNE fois (`useCompleterLecturePret`) ; les points bloquants connus restent dits d'ici là. */
export function perimerLecturePret(calepinageId, rang) {
  if (calepinageId == null || !Number.isFinite(rang)) return
  const cle = String(calepinageId)
  const toutOublier = rang > horloge // un rang jamais donné : tout est oublié, rien n'est redemandé
  if (toutOublier) derniersBloquants.delete(cle)
  perimes.set(cle, Math.max(perimes.get(cle) ?? 0, rang))
  // Reprise de c29a438e8 — un parcours DEMANDÉ après l'enregistrement dont la relecture a échoué est servi : le dossier
  // est relu, l'échec n'a plus lieu d'être dit (geste « Réessayer la lecture », fin d'un calcul, retour sur l'écran).
  const attente = attentes.get(cle)
  const echecEfface = Boolean(attente?.echec && rang >= attente.rang)
  if (echecEfface) attentes.delete(cle)
  const avant = lectures.get(cle)
  const rangsAvant = rangs.get(cle) ?? {}
  const gardees = Object.keys(avant ?? {}).filter((e) => (rangsAvant[e] ?? 0) > rang)
  if (!avant || gardees.length === Object.keys(avant).length) {
    // Une relecture lancée AVANT le dernier enregistrement ne publiera rien : elle est redemandée.
    const caduque = !avant && !toutOublier && (ecritures.get(cle) ?? 0) > (rangTentative.get(cle) ?? Infinity)
    if (caduque) redemander(cle)
    if (echecEfface || caduque) notifier()
    return
  }
  completes.delete(cle)
  if (!gardees.includes(groupeDuControle({ code: 'un_seul_chiffre' }))) phrasesUnSeulChiffre.delete(cle)
  pointsLus.set(cle, (pointsLus.get(cle) ?? []).filter((p) => gardees.includes(p.etape)))
  rangs.set(cle, Object.fromEntries(gardees.map((e) => [e, rangsAvant[e]])))
  if (gardees.length) lectures.set(cle, Object.fromEntries(gardees.map((e) => [e, avant[e]])))
  else lectures.delete(cle)
  if (!toutOublier) redemander(cle)
  abonnes.forEach((f) => f())
}

/* Lot 22 (compte-pose-vivante) — un compte lu sur une AUTRE pose n'est plus montré. Deux causes, un seul état par
   calepinage, lu par tous les lecteurs du compte (rail, carte « Prêt à envoyer ? ») :
   - `en_cours` : une pose vient d'être ENREGISTRÉE ; le parcours (`useParcours`, relu à chaque enregistrement) et les
     cartes montées (relecteurs inscrits) sont relus UNE fois, et tant qu'ils ne sont pas tous servis, aucun nombre ;
   - `a_relire` : la pose à l'écran n'est pas celle du compte lu (`signalerPoseDifferente`, étape Électrique) ;
   - `non_relu` (reprise de c29a438e8) : la relecture d'après l'enregistrement a ÉCHOUÉ. L'écran le dit en clair et offre
     « Réessayer la lecture » (`reessayerRelecture`) ; toute relecture du parcours servie ensuite efface l'état
     (`perimerLecturePret`) — il ne reste plus collé jusqu'au prochain enregistrement. */
const posesDifferentes = new Set()
const attentes = new Map() // id → { rang, echec } : la relecture demandée par le DERNIER enregistrement
const relecteurs = new Map() // id → Set de fonctions qui relisent une carte montée (rendent une promesse)
const ecritures = new Map() // id → rang du DERNIER enregistrement (une lecture demandée avant lui n'est plus celle de la pose)
const relances = new Map() // id → nombre de « Réessayer la lecture » (le parcours le lit et relit tout, une fois par geste)
const notifier = () => abonnes.forEach((f) => f())

/** La pose à l'écran diffère (ou non) de celle sur laquelle le compte a été lu. */
export function signalerPoseDifferente(calepinageId, differente) {
  if (calepinageId == null) return
  const cle = String(calepinageId)
  if (Boolean(differente) === posesDifferentes.has(cle)) return
  if (differente) posesDifferentes.add(cle)
  else posesDifferentes.delete(cle)
  notifier()
}

/** Une carte montée s'inscrit pour être relue après un enregistrement ; rend la désinscription. */
export function inscrireRelecteur(calepinageId, relire) {
  if (calepinageId == null || typeof relire !== 'function') return () => {}
  const cle = String(calepinageId)
  if (!relecteurs.has(cle)) relecteurs.set(cle, new Set())
  relecteurs.get(cle).add(relire)
  return () => relecteurs.get(cle)?.delete(relire)
}

/** Une pose vient d'être enregistrée : `demandees` (les lectures déjà lancées, ex. le parcours) et chaque carte inscrite
    sont relues UNE fois ; le compte est « en cours de lecture » jusqu'à ce que toutes soient servies. Seule la
    DERNIÈRE attente compte (un second enregistrement la remplace, l'issue de la première est ignorée). */
export function attendreRelecture(calepinageId, rang, demandees = []) {
  if (calepinageId == null || !Number.isFinite(rang)) return
  const cle = String(calepinageId)
  ecritures.set(cle, rang)
  attentes.set(cle, { rang, echec: false })
  notifier()
  const relues = [...(relecteurs.get(cle) ?? [])].map((relire) => Promise.resolve().then(relire))
  Promise.allSettled([...demandees, ...relues]).then((issues) => {
    if (attentes.get(cle)?.rang !== rang) return
    if (issues.some((i) => i.status === 'rejected')) attentes.set(cle, { rang, echec: true })
    else attentes.delete(cle)
    notifier()
  })
}

/* Lot 69 — ce que la colonne « Prêt à envoyer ? » MONTÉE affiche (`attente`, `echec`, `lu` avec ses points bloquants),
   pour les cartes de documents posées à côté d'elle : un seul calcul, le sien. La dernière colonne montée fait foi. */
const colonnes = new Map() // id → [vue]

/** La colonne signale ce qu'elle affiche ; rend le retrait de CE signalement. */
export function signalerColonne(calepinageId, vue) {
  if (calepinageId == null) return undefined
  const cle = String(calepinageId)
  colonnes.set(cle, [...(colonnes.get(cle) ?? []), vue])
  notifier()
  return () => {
    colonnes.set(cle, (colonnes.get(cle) ?? []).filter((v) => v !== vue))
    notifier()
  }
}

/** `null` quand aucune colonne n'est montée pour ce calepinage. */
export function useLectureDeLaColonne(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? colonnes.get(cle)?.at(-1) ?? null : null), () => null)
}

/* Lot 55 — le calcul de l'outil n'a pas pu être relu au retour du réseau, reprises épuisées (`useRelireAuRetour`) :
   « relecture impossible » et « Réessayer la lecture », comme une relecture d'après enregistrement en échec. */
const calculsNonRelus = new Set()
function signalerCalculNonRelu(calepinageId, nonRelu) {
  const cle = String(calepinageId)
  if (Boolean(nonRelu) === calculsNonRelus.has(cle)) return
  if (nonRelu) calculsNonRelus.add(cle)
  else calculsNonRelus.delete(cle)
  notifier()
}

function etatDeLecture(cle) {
  if (!cle) return null
  const attente = attentes.get(cle)
  if (attente && !attente.echec) return 'en_cours'
  if (attente?.echec || calculsNonRelus.has(cle)) return 'non_relu'
  return posesDifferentes.has(cle) ? 'a_relire' : null
}

/** Un geste « Réessayer la lecture » : le parcours (`useParcours`) relit le dossier et les cartes montées, comme après un
    enregistrement (« lecture en cours… », puis le compte, ou de nouveau « relecture impossible »). */
export function reessayerRelecture(calepinageId) {
  if (calepinageId == null) return
  const cle = String(calepinageId)
  relances.set(cle, (relances.get(cle) ?? 0) + 1)
  notifier()
}

/** Le nombre de gestes « Réessayer la lecture » du calepinage (0 sans geste). */
export function useRelanceRelecture(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? relances.get(cle) ?? 0 : 0), () => 0)
}

/** Lot 55 — les attentes entre deux relectures du calcul au retour du réseau : relu à 0, puis 1,5 s, 4,5 s et 10,5 s
    (trois reprises, de plus en plus espacées) ; verdict 12 s après la dernière (22,5 s en tout). */
export const DELAIS_RELECTURE_MS = [1500, 3000, 6000, 12000]
/** Lot 58 — tant que le serveur dit « recalcul en cours » (`chiffrage.recalcul_en_cours`), les reprises continuent au-delà
    du calendrier fixe, au dernier écart (12 s), sans jamais rendre le verdict plus de 90 s après le départ de la suite. */
export const PLAFOND_RECALCUL_MS = 90000

/** Lot 61 (R26-1) — LA suite de relectures espacées, commune à `useRelireAuRetour` et à la relecture du premier calcul de
    la conception (`panneaux/lectures.js::useCibleFactures`) : `relire()` part (sa promesse est attendue, un échec ne coupe
    rien), puis après `delai(k)` `continuer(k, total)` décide d'une reprise (`total` : le temps attendu depuis le départ) ;
    sinon `fin()`. `immediat: false` commence par l'attente ; `depart` = le rang du premier délai. Rend l'arrêt : minuterie
    nettoyée, aucune reprise après lui. */
export function suiteDeRelectures({ relire, delai, continuer, fin = () => {}, depart = 0, immediat = true }) {
  let vivante = true
  let minuterie = null
  const attendre = (k, ecoule) => {
    minuterie = setTimeout(() => {
      if (!vivante) return
      const total = ecoule + delai(k)
      if (continuer(k, total)) tenter(k + 1, total)
      else fin()
    }, delai(k))
  }
  const tenter = (k, ecoule) => new Promise((ok) => ok(relire())).catch(() => {}).then(() => {
    if (vivante) attendre(k, ecoule)
  })
  if (immediat) tenter(depart, 0)
  else attendre(depart, 0)
  return () => { vivante = false; clearTimeout(minuterie) }
}

/** ACAL2029 — `relire` (la relecture du calcul de l'outil) part TOUTE SEULE au retour du réseau (événement `online`) et
    à chaque geste « Réessayer la lecture ». Lot 55 — une seule relecture ne suffisait pas (en échec, ou servie à
    l'ancienne taille avant le recalcul du serveur) : l'outil restait sur « recalcul en cours ». Désormais, tant que
    `enAttente()` (l'outil dit encore « valeurs du dernier calcul, … »), une reprise part après chaque délai de
    `DELAIS_RELECTURE_MS` ; épuisées, le calcul est « non relu » (« Réessayer la lecture » relance la même suite). Une
    coupure ou le démontage arrête tout (minuteries nettoyées). Rend `true` tant qu'une suite de relectures est en cours.
    Lot 58 — la conception se recalcule EN FILE après une écriture : tant que `recalculServi()` (le serveur le dit), la
    suite continue au-delà du calendrier fixe, bornée par `PLAFOND_RECALCUL_MS` ; signal jamais servi : lot 55 inchangé.
    ACAL1501 — la suite part aussi quand le serveur SE MET à dire « recalcul en cours » (relecture d'après enregistrement) :
    sans elle, la puce restait sans chiffre jusqu'au rechargement. */
export function useRelireAuRetour(calepinageId, relire, enAttente = () => false, recalculServi = () => false) {
  const relances = useRelanceRelecture(calepinageId)
  const vu = useRef(relances)
  const suite = useRef(null) // l'arrêt de la suite en cours (`suiteDeRelectures`)
  const [enCours, setEnCours] = useState(false)
  const relireMaintenant = useEffectEvent(() => relire())
  const attendEncore = useEffectEvent(() => enAttente())
  const recalculEnFile = useEffectEvent(() => recalculServi())
  const arreter = useEffectEvent(() => {
    suite.current?.()
    suite.current = null
    setEnCours(false)
  })
  const demarrer = useEffectEvent((immediat = true) => {
    arreter()
    const id = calepinageId
    signalerCalculNonRelu(id, false)
    setEnCours(true)
    const dernier = DELAIS_RELECTURE_MS.length - 1
    const delai = (k) => DELAIS_RELECTURE_MS[Math.min(k, dernier)]
    let attend = false
    suite.current = suiteDeRelectures({
      relire: () => relireMaintenant(),
      delai,
      immediat,
      continuer: (k, total) => {
        const enFile = recalculEnFile()
        attend = attendEncore() || enFile
        const prolonge = k + 1 > dernier && enFile && total + delai(k + 1) <= PLAFOND_RECALCUL_MS
        return attend && (k + 1 <= dernier || prolonge)
      },
      fin: () => {
        suite.current = null
        signalerCalculNonRelu(id, attend)
        setEnCours(false)
      },
    })
  })
  useEffect(() => {
    if (relances === vu.current) return
    vu.current = relances
    demarrer()
  }, [relances])
  const enFile = recalculServi()
  useEffect(() => {
    // La relecture qui vient de servir le signal compte pour la première : la suite commence par son attente.
    if (calepinageId != null && enFile && !suite.current) demarrer(false)
  }, [enFile, calepinageId])
  useEffect(() => {
    if (calepinageId == null) return undefined
    const auRetour = () => demarrer()
    const aLaCoupure = () => arreter()
    window.addEventListener('online', auRetour)
    window.addEventListener('offline', aLaCoupure)
    return () => {
      window.removeEventListener('online', auRetour)
      window.removeEventListener('offline', aLaCoupure)
      arreter()
      signalerCalculNonRelu(calepinageId, false)
    }
  }, [calepinageId])
  return enCours
}

/** `null` (le compte lu est celui de la pose), `'en_cours'` (relecture d'après enregistrement), `'a_relire'` (pose changée
    à l'écran) ou `'non_relu'` (la relecture a échoué). */
export function useEtatLecturePret(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => etatDeLecture(cle), () => null)
}

/** Les mots, SANS nombre, qui remplacent un compte périmé. */
export const LIBELLE_LECTURE_PRET = {
  en_cours: 'lecture en cours…', a_relire: 'à relire', non_relu: 'relecture impossible',
}

/** R42 — vrai quand la lecture publiée du calepinage est PARTIELLE (au moins une étape lue, pas la liste complète). */
export function useLecturePartielle(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner,
    () => Boolean(cle && lectures.has(cle) && !completes.has(cle)), () => false)
}

const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }

const terminees = new Set() // ids dont la première lecture complète demandée par le rail a abouti OU échoué

/** Lot 22 (R81) — vrai tant que la liste « Prêt à envoyer ? » du calepinage n'a été lue par personne et que la lecture du
    rail n'est pas revenue : le rail ne dit alors ni « fait » ni « à régler » (il dirait l'état du parcours, puis un autre
    quand la liste arrive, sans aucune écriture). Une lecture qui échoue met fin à l'attente : le parcours servi fait foi. */
export function useLecturePretInitiale(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner,
    () => Boolean(cle && !lectures.has(cle) && !terminees.has(cle)), () => false)
}

/** R42 — le rail dit la MÊME chose à chaque étape : quand seule une étape a été lue (l'étape Électrique lit `filtre`),
    il relit UNE FOIS la liste complète, sans bruit en cas d'échec (il garde alors le parcours servi). Lot 22 (R81) — il fait
    de même quand AUCUNE lecture n'existe (première ouverture, aucune carte montée) : sans cela l'étape restait « fait »
    jusqu'à ce qu'une carte lise la liste et la contredise. Lot 69 — et une fois après chaque péremption (enregistrement). */
export function useCompleterLecturePret(calepinageId) {
  const partielle = useLecturePartielle(calepinageId)
  const demande = useSyncExternalStore(abonner,
    () => (calepinageId == null ? 0 : demandes.get(String(calepinageId)) ?? 0), () => 0)
  useEffect(() => {
    if (calepinageId == null) return
    const cle = String(calepinageId)
    if (!partielle && lectures.has(cle)) return
    if (tentees.has(cle)) return
    // Lot 69 — une carte montée est déjà en train de relire : sa publication relance cet effet s'il manque des étapes.
    if (demande && !lectures.has(cle) && attentes.has(cle) && relecteurs.get(cle)?.size) return
    tentees.add(cle)
    const rang = rangDeLecture()
    rangTentative.set(cle, rang)
    // Première lecture (aucune publiée) : rangée à son ARRIVÉE, comme une publication — le parcours demandé en même temps
    // qu'elle ne la périme pas. Seul un enregistrement survenu pendant la lecture la rend caduque.
    const initiale = !lectures.has(cle)
    const fin = () => { terminees.add(cle); notifier() }
    Promise.resolve().then(() => calepinageApi.calepinages.pretAEnvoyer(calepinageId))
      .then((r) => {
        if (!Array.isArray(r?.data?.controles)) return
        if (initiale && (ecritures.get(cle) ?? 0) > rang) return
        completerLecturePret(calepinageId, r.data.controles, initiale ? rangDeLecture() : rang)
      })
      .catch(() => {})
      .then(fin)
  }, [partielle, calepinageId, demande])
}

/** `{ toit: 2, panneaux: 0, … }` (étapes lues seulement) ou `null` tant que la liste n'a pas été lue. */
export function useAReglerPret(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? lectures.get(cle) ?? null : null), () => null)
}

/** D-ACAL-223 — la phrase que la lecture « Prêt à envoyer ? » SERT pour la ligne « Un seul chiffre de production »
    (`null` tant qu'aucune lecture ne l'a servie). Jamais recopiée côté écran : seul le serveur sait si le devis signé est resté
    aux anciennes règles. */
export function usePhraseUnSeulChiffre(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? phrasesUnSeulChiffre.get(cle) ?? null : null), () => null)
}

/** ACAL1980 (revue) — vrai quand la lecture servie liste CE contrôle (par son code) parmi les points à régler. */
export function usePointARegler(calepinageId, code) {
  const cle = calepinageId == null ? null : String(calepinageId)
  const lu = useSyncExternalStore(abonner,
    () => (cle ? lectures.get(cle) ?? null : null), () => null)
  return Boolean(lu && (pointsLus.get(cle) ?? []).some((p) => p.code === code))
}

/** L93J-3 — la liste, lue EN ENTIER et à jour, ne demande de resynchroniser ni la conception ni le chiffre de production : le devis
    n'a rien à recevoir. Relue après chaque calcul, elle passe devant le `devis_lie.a_jour` lu à l'ouverture de l'écran. */
export function useRienAResynchroniser(calepinageId) {
  const lue = useAReglerPret(calepinageId) != null
  const partielle = useLecturePartielle(calepinageId)
  const perimee = useEtatLecturePret(calepinageId)
  const conception = usePointARegler(calepinageId, 'conception_perimee')
  const chiffre = usePointARegler(calepinageId, 'un_seul_chiffre')
  return lue && !partielle && !perimee && !conception && !chiffre
}

/** R26-7 — la phrase que « Prêt à envoyer ? » SERT pour le refus de CE contrôle (`null` : pas refusé par un seuil, pas lu, ou lecture
    périmée — pose changée, relecture en cours). Jamais recomposée à l'écran : la carte de l'onduleur dit la même phrase que le bandeau. */
export function usePhraseDuRefus(calepinageId, code) {
  const cle = calepinageId == null ? null : String(calepinageId)
  const etat = useEtatLecturePret(calepinageId)
  const phrase = useSyncExternalStore(abonner, () => (cle && lectures.has(cle)
    ? (pointsLus.get(cle) ?? []).find((p) => p.code === code)?.texte ?? null : null), () => null)
  return etat ? null : phrase
}

/** Lot 69 (devis-bloque) — les points BLOQUANTS de la dernière lecture servie (`[]` : aucun), avec leur libellé, cause et
    cible servis ; `null` tant que la liste n'a jamais été lue. Une lecture périmée (enregistrement, relecture en cours ou en
    échec) ne les efface pas : ils restent dits jusqu'à la lecture suivante, jamais « prêt » par défaut. */
export function usePointsBloquants(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? derniersBloquants.get(cle) ?? null : null), () => null)
}

/* Lot 90 (B61) — ces points bloquants ne ferment que l'ENVOI au client (`ventes/domain/envoi.py` : ombrage à recalculer, kWh contredit ;
   `pret_a_envoyer._ratio_hors_usage`) : le serveur accepte de mettre le devis à jour, l'écran ne dit donc pas le contraire. */
const BLOQUENT_L_ENVOI_SEUL = ['ombrage_chiffre', 'kwh_declare', 'ratio_dc_ac']
export const bloqueLeDevis = (point) => estBloquant(point) && !BLOQUENT_L_ENVOI_SEUL.includes(point.code)

/** Les points qui feraient refuser « Générer » ou « Resynchroniser » : `usePointsBloquants` sans ceux qui ne ferment que l'envoi. */
export function usePointsBloquantLeDevis(calepinageId) {
  return usePointsBloquants(calepinageId)?.filter(bloqueLeDevis) ?? null
}
