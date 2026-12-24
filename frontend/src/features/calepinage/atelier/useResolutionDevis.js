// Extrait de `pages/ventes/ToitureDesign.jsx` — la résolution du CALEPINAGE lié à
// la route `/ventes/devis/:id/design` (ACAL37, D-ACAL-1) ; l'écran ne fait que la rendre.
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
// Lot 2 critique #27 — lecture du calepinage d'un devis (fiche devis) quand la
// porte de résolution est refusée (403, droit de VOIR seulement).
import ventesApi from '../../../api/ventesApi'
import { toastInfo } from '../../../lib/toast'
import { cleDuCorps, oublierCle } from '../cleIdempotence'

function messageResolution(err) {
  const code = err?.response?.status
  const data = err?.response?.data
  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string' && data.detail.trim()) return data.detail.trim()
    const premier = Object.values(data).find((v) => v)
    if (premier) return Array.isArray(premier) ? premier.join(' ') : String(premier)
  }
  if (code === 404) return 'Devis introuvable.'
  return 'Impossible d’ouvrir la conception de ce devis — réessayez.'
}

/** Lot 2 critique #22 (ACAL92) — la notice d'un devis RÉVISÉ : la route d'une
 *  version remplacée ouvre la conception de la version EN VIGUEUR. */
const noticeDevisRevise = (reference) => (
  `Ce devis a été révisé — conception de la version en vigueur${reference ? ` (${reference})` : ''}`)

/** Lot 2 critique #27 (ACAL37) — un utilisateur qui n'a que le droit de VOIR
 *  ouvre la conception du devis en LECTURE SEULE, par une porte de lecture. */
export const RAISON_LECTURE_SEULE_DROIT = 'Lecture seule : vous pouvez consulter cette conception, pas la modifier.'
const AUCUNE_CONCEPTION_LECTURE = 'Aucune conception pour ce devis — un utilisateur habilité doit la créer.'

/* Lot 70 — clé d'idempotence de la résolution « depuis-modele » d'un devis : au niveau du MODULE (et non du composant) pour survivre
   au démontage / remontage d'un écran dont la réponse s'est perdue ; une clé neuve dès que le devis change ou qu'une réponse arrive. */
const cleConception = { current: null }

/** `{ devisId, resolution }` : `resolution` = `{ calepinageId, erreur, lectureSeule?, varianteDuDevis? }`. */
export function useResolutionDevis() {
  const { id: devisId } = useParams()
  const navigate = useNavigate()
  const [resolution, setResolution] = useState(() => (devisId
    ? { calepinageId: null, erreur: null }
    : { calepinageId: null, erreur: 'Aucun devis indiqué.' }))

  useEffect(() => {
    if (!devisId) return undefined
    let annule = false
    const corps = { devis_id: Number(devisId) }
    Promise.resolve(calepinageApi.calepinages.depuisModele(corps, { idempotencyKey: cleDuCorps(cleConception, corps) }))
      .then((res) => {
        oublierCle(cleConception)
        if (annule) return
        const calepinageId = res?.data?.id ?? null
        // Lot 2 critique #22 (ACAL92) — le calepinage résolu est lié à une
        // AUTRE version (ce devis a été révisé, la conception suit la V2) :
        // jamais l'atelier éditable sous l'URL de la version remplacée.
        const lie = res?.data?.devis
        if (calepinageId && lie?.id != null && String(lie.id) !== String(devisId)) {
          // ACON80 — un second devis actif porté par une VARIANTE n'est pas une révision.
          Promise.resolve()
            .then(() => calepinageApi.calepinages.designContext(calepinageId, { devis: Number(devisId) }))
            .catch(() => null)
            .then((ctx) => {
              if (annule) return
              if (ctx?.data?.variante) {
                setResolution({ calepinageId, erreur: null, varianteDuDevis: true })
                return
              }
              toastInfo(noticeDevisRevise(lie.reference))
              navigate(`/ventes/devis/${lie.id}/design`, { replace: true })
            })
          return
        }
        setResolution(calepinageId
          ? { calepinageId, erreur: null }
          : { calepinageId: null, erreur: 'Impossible d’ouvrir la conception de ce devis — réessayez.' })
      })
      .catch((err) => {
        if (err?.response) oublierCle(cleConception)
        if (annule) return
        if (err?.response?.status !== 403) {
          setResolution({ calepinageId: null, erreur: messageResolution(err) })
          return
        }
        // Lot 2 critique #27 — la porte de résolution est une ÉCRITURE
        // possible (créer / adopter) : sans ce droit, le calepinage existant
        // est lu sur la fiche devis (`calepinage.id`, lecture), puis ouvert
        // en LECTURE SEULE. Aucune écriture n'est tentée.
        Promise.resolve(ventesApi.getDevisById(devisId))
          .then((res) => {
            if (annule) return
            const lu = res?.data?.calepinage?.id ?? null
            setResolution(lu
              ? { calepinageId: lu, erreur: null, lectureSeule: true }
              : { calepinageId: null, erreur: AUCUNE_CONCEPTION_LECTURE })
          })
          .catch((errLecture) => {
            if (!annule) setResolution({ calepinageId: null, erreur: messageResolution(errLecture) })
          })
      })
    return () => { annule = true }
  }, [devisId, navigate])
  return { devisId, resolution }
}
