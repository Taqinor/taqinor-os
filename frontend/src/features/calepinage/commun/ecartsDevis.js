import { useEffect, useState, useSyncExternalStore } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { ecouterMateriel } from '../../../api/calepinageMateriel'

/* D-ACAL-321 / 322 — ce que l'hôte de « Quel matériel garder ? » fait d'un choix. La mise à jour du devis ne touche ni la
   pompe ni le variateur (le serveur NOTE le choix, `choisi`) ; les panneaux se règlent dans le dessin, que cette mise à
   jour suit : eux seuls ne la retiennent pas. */
/** Lot 90 (B69, B72) — où amener qui doit répondre à « Quel matériel garder ? ». */
export const ID_QUESTION_MATERIEL = 'cal-question-materiel'

const HORS_MISE_A_JOUR = ['pompe', 'variateur']

export const suitLaMiseAJour = (element) => !HORS_MISE_A_JOUR.includes(element)

/** Le choix `garde` (`{element: cote}`) appelle-t-il une mise à jour du devis ? */
export const choixAMettreAJour = (garde) => Object.keys(garde).some(suitLaMiseAJour)

/** Les écarts sur lesquels rien n'est encore choisi. */
export const ecartsSansChoix = (ecarts) => ecarts.filter((e) => !e.choisi)

/** Un matériel en écart attend un choix : la mise à jour du devis ne passe pas avant lui. */
export const choixAttendu = (ecarts) => ecartsSansChoix(ecarts).some((e) => e.element !== 'panneau')

/* L96F-6 — le devis sur lequel « Quel matériel garder ? » attend un choix, par calepinage : le haut de l'atelier ne dit
   plus « Devis à jour » pendant que Documents demande quelle batterie garder. Publié par la carte à chaque lecture de
   `ecarts-devis/` ; il reste connu quand on quitte l'étape Documents, jusqu'à la lecture suivante. */
const devisEnEcart = new Map()
const abonnesEcart = new Set()
export function publierDevisEnEcart(calepinageId, devisId) {
  if (calepinageId == null) return
  const cle = String(calepinageId)
  if ((devisEnEcart.get(cle) ?? null) === (devisId ?? null)) return
  if (devisId == null) devisEnEcart.delete(cle)
  else devisEnEcart.set(cle, devisId)
  abonnesEcart.forEach((f) => f())
}
const abonnerEcart = (f) => { abonnesEcart.add(f); return () => abonnesEcart.delete(f) }
/** L'identifiant du devis en attente d'un choix de matériel pour ce calepinage, ou `null`. */
export function useDevisEnEcart(calepinageId) {
  const cle = calepinageId == null ? null : String(calepinageId)
  return useSyncExternalStore(abonnerEcart, () => (cle ? devisEnEcart.get(cle) ?? null : null), () => null)
}

/* Lot 90 (B69) — le nombre de panneaux du devis lié, à côté de celui de la pose. Rien n'est compté ici : un brouillon le
   sert par `ecarts-devis/` (l'écart « panneau »), un devis envoyé par `conception.devis_envoye.ecart_devis`. Sans valeur
   servie, `null` : l'en-tête n'affirme rien. */
/** Une seule valeur « rien à dire » : la relire ne redessine pas la coque. */
const AUCUN_ECART = { devis: null, panneaux: null }

const nombre = (v) => (Number.isInteger(v) && v >= 0 ? v : null)

const panneauxDuDevisEnvoye = (resultat, devisId) => {
  const envoye = resultat?.conception?.devis_envoye
  if (!envoye || envoye.devis !== devisId || !Array.isArray(envoye.ecart_devis)) return null
  return nombre(envoye.ecart_devis.find((e) => e?.valeur === 'nb_panneaux')?.devis)
}

/** `contexte` relu (devis resynchronisé, autre devis lié) ou `relecture` (enregistrement) : l'écart est relu. */
export function usePanneauxDuDevis({ calepinageId, contexte, resultat, actif, relecture }) {
  const lie = contexte?.calepinage?.devis_lie ?? null
  const brouillon = actif && calepinageId != null && lie?.id != null && lie.statut === 'brouillon'
  const [lu, setLu] = useState(AUCUN_ECART)
  const [tour, setTour] = useState(0)
  useEffect(() => (brouillon ? ecouterMateriel(calepinageId, () => setTour((n) => n + 1)) : undefined), [brouillon, calepinageId])
  useEffect(() => {
    if (!brouillon) return undefined
    let vivant = true
    Promise.resolve().then(() => calepinageApi.calepinages.ecartsDevis(calepinageId, { suppressErrorToast: true })).then(
      (res) => {
        const ecart = (res?.data?.ecarts ?? []).find((e) => e?.element === 'panneau')
        const panneaux = nombre(ecart?.devis?.quantite)
        if (vivant) setLu(panneaux == null ? AUCUN_ECART : { devis: res?.data?.devis?.id ?? null, panneaux })
      },
      () => { if (vivant) setLu(AUCUN_ECART) },
    )
    return () => { vivant = false }
  }, [brouillon, calepinageId, lie, relecture, tour])
  if (!actif || lie?.id == null) return null
  if (brouillon) return lu.devis === lie.id ? lu.panneaux : null
  return lie.statut === 'envoye' ? panneauxDuDevisEnvoye(resultat, lie.id) : null
}
