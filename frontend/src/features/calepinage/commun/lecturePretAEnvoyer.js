// T4-B4-010 — la DERNIÈRE lecture de « Prêt à envoyer ? » par calepinage, rangée par étape : le rail des étapes la lit
// pour dire « N à régler » sur la MÊME liste que la colonne (plus de tuile « fait » quand la liste a des points à
// régler dans cette étape). Aucun appel réseau ici : PretAEnvoyer publie ce qu'il a lu ; sans lecture, `null`.
import { useEffect, useSyncExternalStore } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { groupeDuControle } from './PretAEnvoyer.helpers'

const lectures = new Map() // id → { [etape]: nombre de contrôles à régler ou bloquants }
const abonnes = new Set()
const completes = new Set() // ids dont la lecture publiée couvre TOUTES les étapes (une lecture sans `filtre` a eu lieu)
const tentees = new Set() // ids dont la relecture complète a déjà été lancée (une seule, réussie ou non)
const pointsLus = new Map() // id → [{ code, etape }] : les points à régler / bloquants de la dernière lecture servie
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

/** Publie une lecture servie : `filtre` null = toutes les étapes ; sinon seule l'étape filtrée est remplacée. */
export function publierLecturePret(calepinageId, filtre, controles) {
  if (calepinageId == null || !Array.isArray(controles)) return
  const cle = String(calepinageId)
  const comptes = {}
  for (const c of controles) {
    const etape = groupeDuControle(c)
    if (filtre && etape !== filtre) continue
    comptes[etape] = (comptes[etape] ?? 0) + (c.etat === 'a_regler' || c.etat === 'bloquant' ? 1 : 0)
  }
  if (filtre) comptes[filtre] = comptes[filtre] ?? 0
  const rang = rangDeLecture()
  rangs.set(cle, { ...(filtre ? rangs.get(cle) : {}), ...Object.fromEntries(Object.keys(comptes).map((e) => [e, rang])) })
  const points = controles.filter((c) => (c.etat === 'a_regler' || c.etat === 'bloquant')
    && (!filtre || groupeDuControle(c) === filtre)).map((c) => ({ code: c.code, etape: groupeDuControle(c) }))
  if (!filtre) completes.add(cle)
  const pointsAvant = JSON.stringify(pointsLus.get(cle) ?? [])
  pointsLus.set(cle, [...(filtre ? (pointsLus.get(cle) ?? []).filter((p) => p.etape !== filtre) : []), ...points])
  const avant = lectures.get(cle)
  const apres = filtre ? { ...(avant ?? {}), ...comptes } : comptes
  if (avant && JSON.stringify(avant) === JSON.stringify(apres) && pointsAvant === JSON.stringify(pointsLus.get(cle))) return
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
    comptes[etape] = (comptes[etape] ?? 0) + (ouvert ? 1 : 0)
    if (ouvert) points.push({ code: c.code, etape })
  }
  completes.add(cle)
  pointsLus.set(cle, [...(pointsLus.get(cle) ?? []), ...points])
  lectures.set(cle, { ...comptes, ...avant })
  rangs.set(cle, { ...Object.fromEntries(Object.keys(comptes).map((e) => [e, rang])), ...rangs.get(cle) })
  abonnes.forEach((f) => f())
}

/** Reprise R42 — un parcours DEMANDÉ au rang `rang` vient d'être servi : les étapes publiées avant cette demande sont
    périmées (le rail retombe sur le parcours, plus récent) ; une étape publiée après reste. Aucune requête ici : la
    relecture complète déjà tentée ne repart pas, la prochaine publication de « Prêt à envoyer ? » reprend la main. */
export function perimerLecturePret(calepinageId, rang) {
  if (calepinageId == null || !Number.isFinite(rang)) return
  const cle = String(calepinageId)
  perimes.set(cle, Math.max(perimes.get(cle) ?? 0, rang))
  const avant = lectures.get(cle)
  if (!avant) return
  const rangsAvant = rangs.get(cle) ?? {}
  const gardees = Object.keys(avant).filter((e) => (rangsAvant[e] ?? 0) > rang)
  if (gardees.length === Object.keys(avant).length) return
  completes.delete(cle)
  pointsLus.set(cle, (pointsLus.get(cle) ?? []).filter((p) => gardees.includes(p.etape)))
  rangs.set(cle, Object.fromEntries(gardees.map((e) => [e, rangsAvant[e]])))
  if (gardees.length) lectures.set(cle, Object.fromEntries(gardees.map((e) => [e, avant[e]])))
  else lectures.delete(cle)
  abonnes.forEach((f) => f())
}

/** R42 — vrai quand la lecture publiée du calepinage est PARTIELLE (au moins une étape lue, pas la liste complète). */
export function useLecturePartielle(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner,
    () => Boolean(cle && lectures.has(cle) && !completes.has(cle)), () => false)
}

const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f) }

/** R42 — le rail dit la MÊME chose à chaque étape : quand seule une étape a été lue (l'étape Électrique lit `filtre`),
    il relit UNE FOIS la liste complète, sans bruit en cas d'échec (il garde alors le parcours servi). */
export function useCompleterLecturePret(calepinageId) {
  const partielle = useLecturePartielle(calepinageId)
  useEffect(() => {
    if (!partielle) return
    const cle = String(calepinageId)
    if (tentees.has(cle)) return
    tentees.add(cle)
    const rang = rangDeLecture()
    Promise.resolve().then(() => calepinageApi.calepinages.pretAEnvoyer(calepinageId))
      .then((r) => { if (Array.isArray(r?.data?.controles)) completerLecturePret(calepinageId, r.data.controles, rang) })
      .catch(() => {})
  }, [partielle, calepinageId])
}

/** `{ toit: 2, panneaux: 0, … }` (étapes lues seulement) ou `null` tant que la liste n'a pas été lue. */
export function useAReglerPret(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonner, () => (cle ? lectures.get(cle) ?? null : null), () => null)
}

/** ACAL1980 (revue) — vrai quand la lecture servie liste CE contrôle (par son code) parmi les points à régler. */
export function usePointARegler(calepinageId, code) {
  const cle = calepinageId == null ? null : String(calepinageId)
  const lu = useSyncExternalStore(abonner,
    () => (cle ? lectures.get(cle) ?? null : null), () => null)
  return Boolean(lu && (pointsLus.get(cle) ?? []).some((p) => p.code === code))
}
