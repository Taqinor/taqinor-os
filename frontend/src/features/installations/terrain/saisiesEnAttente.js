// Nouveau fichier car : règle partagée par la check-list du chantier et « Ma journée »
// (les deux doivent dire le même compte hors réseau).
import { useCallback, useEffect, useState } from 'react'
import { toast } from '../../../ui/Toaster'
import { toastError } from '../../../lib/toast'
import { interventionStatusRank } from '../statuses'
import { onOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { BINARY_OPS, binaryOutbox, FIELD_OPS, fieldOutbox, remettreRefus } from '../offline/fieldOutbox'

/* Verdict P4 n°1 (G2, G3) — ce qui est gardé sur le téléphone et pas encore envoyé.
   Une saisie REFUSÉE par le serveur (`serverError`) n'est pas « en attente » : elle
   est dite « en échec » ailleurs et n'entre dans aucun compte. */
const meme = (a, b) => String(a) === String(b)

/* Tour 9 (T8-TOIT-1) — le message d'un refus gardé ne survit pas à son renvoi, même parti AVANT que le message sorte. */
const refusDits = new Set()
const retirerRefusPartis = (ops) => {
  const encore = new Set(ops.filter((o) => o.serverError && o.cible).map((o) => o.cible))
  for (const cible of refusDits) if (!encore.has(cible)) { refusDits.delete(cible); toast.dismiss(cible) }
}
/** Dit un refus ; `cible` = celle donnée à la file. Rend `false`, sans rien dire, si la saisie est déjà repartie et acceptée. */
export async function direRefus(cible, message, err) {
  if (!err?.refusGarde) { toastError(message, { id: cible }); return true }
  const refusee = (ops) => ops.some((o) => o.serverError && o.cible === cible)
  if (!refusee(await fieldOutbox.pending())) return false
  toastError(message, { id: cible })
  refusDits.add(cible)
  retirerRefusPartis(await fieldOutbox.pending())
  return refusDits.has(cible)
}

/** Dernière coche gardée par point : `Map(cle -> { avant, fait })`. `avant` = l'état
    d'avant la première coche gardée (une coche inverse toujours l'état affiché). */
export function cochesEnAttente(ops, chantier) {
  const points = new Map()
  for (const op of ops) {
    const p = op.payload ?? {}
    if (op.op_type !== FIELD_OPS.COCHER_CHECKLIST || op.serverError || !meme(p.chantier, chantier)) continue
    points.set(p.cle, { avant: points.get(p.cle)?.avant ?? !p.fait, fait: !!p.fait })
  }
  return points
}

/** Les points d'une check-list, coches gardées comprises. */
export function pointsAvecCoches(items, coches) {
  if (coches.size === 0) return items
  return items.map((it) => (coches.has(it.cle) ? { ...it, fait: coches.get(it.cle).fait } : it))
}

/* B08 — un geste de trajet gardé se lit tout de suite (« à envoyer »), ne se refait pas et ouvre la suite. */
const TRAJET = [
  [FIELD_OPS.DEPART_DEPOT, 'depart_depot_le', 'en_route'],
  [FIELD_OPS.CHECKIN, 'arrivee_site_le', 'sur_site'],
  [FIELD_OPS.RETOUR, 'retour_depot_le', null],
]
const annulees = new Set()
/** « Annuler » : une saisie retirée de la file ne se retient pas comme envoyée. */
export const oublierSaisie = (id) => annulees.add(id)
const gestesDeTrajet = (ops, intervention) => TRAJET.flatMap(([type, champ]) => {
  const op = ops.findLast((o) => o.op_type === type && !o.serverError && meme(o.payload?.intervention, intervention))
  return op ? [{ id: op.client_op_id, champ, instant: op.client_ts }] : []
})
/** L'arrêt avec ces heures, et le statut qu'elles impliquent (jamais en arrière). */
export function avecHeures(stop, gestes) {
  if (!gestes.length) return stop
  const la = { ...stop }
  for (const { champ, instant } of gestes) {
    la[champ] = instant
    const statut = TRAJET.find((t) => t[1] === champ)[2]
    if (statut && interventionStatusRank(la.statut) < interventionStatusRank(statut)) la.statut = statut
  }
  return la
}
/** Les heures de trajet pas encore relues du serveur : `{ la, aEnvoyer }`. Une heure partie reste montrée tant que
    l'arrêt n'est pas relu (sinon son bouton reviendrait et l'arrivée se pointerait deux fois). */
export function useArretAvecHeures(stop, ops) {
  const enFile = gestesDeTrajet(ops, stop.id)
  const [vues, setVues] = useState({ de: stop, ops, gestes: enFile })
  if (vues.de !== stop || vues.ops !== ops) {
    const refusees = new Set(ops.filter((o) => o.serverError).map((o) => o.client_op_id))
    const parties = vues.de === stop ? vues.gestes.filter((g) => !annulees.has(g.id) && !refusees.has(g.id)
      && !enFile.some((e) => e.champ === g.champ)) : []
    setVues({ de: stop, ops, gestes: [...parties, ...enFile] })
  }
  return { la: avecHeures(stop, vues.gestes), aEnvoyer: new Set(enFile.map((g) => g.champ)) }
}

/* B11 — un geste unique gardé (signature des consignes, « Tout est chargé ») : fait dès l'appui, « à envoyer » tant
   qu'il attend, et encore montré fait une fois parti, jusqu'à ce que l'écran ait relu (`lu`). */
export function useGesteGarde(lu, ops, type, intervention) {
  const id = ops.findLast((o) => o.op_type === type && !o.serverError
    && meme(o.payload?.intervention, intervention))?.client_op_id ?? null
  const [vu, setVu] = useState({ lu, ops, id })
  if (vu.lu !== lu || vu.ops !== ops) {
    const refuse = ops.some((o) => o.client_op_id === vu.id && o.serverError)
    setVu({ lu, ops, id: id ?? (vu.lu === lu && !refuse && !annulees.has(vu.id) ? vu.id : null) })
  }
  return { fait: !!(id ?? vu.id), aEnvoyer: !!id }
}

/** Les interventions dont la signature des consignes est partie de ce téléphone (`Map` identifiant en texte -> saisie) : gardée,
    ou acceptée depuis (une signature ne se défait pas) ; refusée ou annulée, elle n'y est plus. */
export function useSignaturesGardees() {
  const { ops } = useSaisiesEnAttente()
  const [vues, setVues] = useState({ ops: null, signees: new Map() })
  if (vues.ops === ops) return vues.signees
  const signatures = ops.filter((o) => o.op_type === FIELD_OPS.SIGNER_SAFETY)
  const refusees = new Set(signatures.filter((o) => o.serverError).map((o) => o.client_op_id))
  const signees = new Map([...vues.signees].filter(([, id]) => !annulees.has(id) && !refusees.has(id)))
  for (const o of signatures) if (!o.serverError) signees.set(String(o.payload?.intervention), o.client_op_id)
  setVues({ ops, signees })
  return signees
}

/** Les lignes d'une préparation, coches gardées comprises. */
export function preparationAvecCoches(prep, ops, intervention) {
  let attente = 0
  const poser = (lignes, type, champ) => {
    const gardees = new Map(ops.filter((o) => o.op_type === type && !o.serverError
      && meme(o.payload?.intervention, intervention)).map((o) => [o.payload.ligne, o.payload[champ]]))
    attente += gardees.size
    return (lignes ?? []).map((l) => (gardees.has(l.id) ? { ...l, [champ]: !!gardees.get(l.id) } : l))
  }
  if (!prep) return prep
  const materiel = poser(prep.materiel, FIELD_OPS.COCHER_MATERIEL, 'charge')
  const outils = poser(prep.outils, FIELD_OPS.COCHER_OUTIL, 'coche')
  const total = materiel.length + outils.length
  // B5-10 — des coches gardées : la barre les compte (même formule que le serveur), jamais sinon.
  const completion = attente && total
    ? Math.round((100 * (materiel.filter((l) => l.charge).length + outils.filter((l) => l.coche).length)) / total)
    : prep.completion
  return { ...prep, materiel, outils, completion }
}

/** Un arrêt de « Ma journée », saisies gardées comprises : heures de trajet, « Tout est chargé », check-list, photos, séries.
    Un compte que le serveur ne sert pas reste absent (jamais inventé). */
export function arretAvecSaisies(stop, { ops, photos }) {
  let ecart = 0
  for (const c of cochesEnAttente(ops, stop.installation).values()) ecart += Number(c.fait) - Number(c.avant)
  const enPhotos = photos.filter((o) => o.op_type === BINARY_OPS.PHOTO_INTERVENTION
    && !o.serverError && meme(o.meta?.intervention, stop.id)).length
  const enSeries = new Set(ops.filter((o) => o.op_type === FIELD_OPS.SERIAL && !o.serverError
    && meme(o.payload?.intervention, stop.id))
    .map((o) => String(o.payload.numero_serie ?? '').trim().toUpperCase()).filter(Boolean)).size
  const la = avecHeures(stop, gestesDeTrajet(ops, stop.id))
  // « Tout est chargé » gardé : le rappel « Confirmer le chargement » ne le redemande pas.
  const charge = 'preparation_confirmee' in stop && ops.some((o) => o.op_type === FIELD_OPS.CONFIRMER_CHARGE
    && !o.serverError && meme(o.payload?.intervention, stop.id))
  const enPlus = charge ? { preparation_confirmee: true } : null
  if (!ecart && !enPhotos && !enSeries) return enPlus ? { ...la, ...enPlus } : la
  const { checklist: ck, series, bilan_du_jour: bilan } = stop
  return {
    ...la,
    ...enPlus,
    ...(ck && { checklist: { ...ck, faits: Math.min(ck.total, Math.max(0, ck.faits + ecart)) } }),
    ...(series && { series: { ...series, faits: series.faits + enSeries } }),
    ...(bilan && { bilan_du_jour: {
      ...bilan,
      ...(bilan.photos != null && { photos: bilan.photos + enPhotos }),
      // C09 — le relevé gardé sur le téléphone compte, et se dit « à envoyer ».
      ...(bilan.series_total != null && { series_total: bilan.series_total + enSeries, series_en_file: enSeries }),
      ...(bilan.series_jour != null && { series_jour: bilan.series_jour + enSeries }),
    } }),
  }
}

/** Les coches gardées d'un chantier, lues dans la file (file illisible = aucune). */
export async function lireCoches(chantier) {
  try { return cochesEnAttente(await fieldOutbox.pending(), chantier) } catch { return new Map() }
}

/** Renvoie ce qui a été refusé et rend les coches que le serveur vient de prendre : elles se montrent faites
    sans attendre la relecture de la check-list. Une coche refusée de nouveau reste dans la file, donc décochée. */
export async function renvoyerRefus(ops, flush, chantier) {
  await remettreRefus()
  await flush()
  const restent = new Set((await fieldOutbox.pending()).map((o) => o.client_op_id))
  return cochesEnAttente(ops.filter((o) => o.serverError && !restent.has(o.client_op_id))
    .map((o) => ({ ...o, serverError: null })), chantier)
}

const RIEN = { ops: [], photos: [] }
/** Les saisies gardées, relues à chaque changement de file ; `onEnvoye` est appelé quand il en attend moins : une
    saisie partie, ou refusée (ce qui la montrait faite doit alors revenir à l'état du serveur). */
export function useSaisiesEnAttente(onEnvoye) {
  const [saisies, setSaisies] = useState(RIEN)
  const lire = useCallback(async () => {
    try {
      const [ops, photos] = await Promise.all([fieldOutbox.pending(), binaryOutbox.pending()])
      return { ops, photos }
    } catch { return RIEN }
  }, [])
  useEffect(() => {
    let vivant = true
    let avant = [0, 0]
    const relire = () => lire().then((s) => {
      if (!vivant) return
      const tout = [...s.ops, ...s.photos]
      const n = [tout.length, tout.filter((o) => !o.serverError).length]
      setSaisies(s)
      // Tour 8 — un refus renvoyé avec succès (ou reparti) n'affiche plus son message : `id` du message = `cible`.
      retirerRefusPartis(s.ops)
      if (n.some((x, i) => x < avant[i])) onEnvoye?.(s)
      avant = n
    })
    relire()
    const desabonner = onOfflineOutboxChange(relire)
    return () => { vivant = false; desabonner() }
  }, [lire, onEnvoye])
  return saisies
}
