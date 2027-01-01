import { useEffect, useMemo, useState } from 'react'
import crmApi from '../../../api/crmApi'

/**
 * useDeepLinkedLead — résout le lead du lien profond `?lead=<id>`.
 *
 * D'abord dans la liste CHARGÉE (cas courant, aucune requête). Incident
 * 02/10/2026 — un lead ARCHIVÉ n'est pas dans la liste par défaut
 * (« Actifs ») : le lien (recherche ⌘K, récents, ventes) n'ouvrait alors
 * RIEN et le lead semblait disparu. Repli : on charge la fiche elle-même
 * (le serveur sert un lead archivé en détail) ; la fiche montre « Archivé »
 * et propose « ⋯ → Restaurer ».
 */
// Les fiches LUES EN ENTIER par la page (lien profond, doublon ouvert) : la fiche qui s'ouvre dessus ne les redemande
// pas (`ficheLue` de LeadWorkspace) — une seule lecture de `leads/<id>/` à l'ouverture.
const fichesLues = new WeakSet()
export const marquerFicheLue = (lead) => { if (lead && typeof lead === 'object') fichesLues.add(lead); return lead }
export const estFicheLue = (lead) => !!lead && typeof lead === 'object' && fichesLues.has(lead)

// `leadsLoading` reste dans la signature des appelants (T4-U3-014 : plus lu).
export default function useDeepLinkedLead(wantedLeadId, leads, leadsLoading, onEchec) {
  const inList = useMemo(() => {
    if (!wantedLeadId) return null
    return (leads ?? []).find((l) => String(l.id) === String(wantedLeadId)) ?? null
  }, [wantedLeadId, leads])

  const [fetched, setFetched] = useState(null)
  const fetchedMatches = !!(wantedLeadId && fetched && String(fetched.id) === String(wantedLeadId))

  // T4-U3-014 — la fiche n'attend plus la liste (`leadsLoading` n'arrête plus la lecture) : une liste lente ou en
  // échec ne bloque jamais le lead demandé par son lien. Une fiche déjà lue en entier continue de servir quand la liste
  // arrive ensuite (sinon la fiche ouverte changerait de source et serait relue une seconde fois).
  useEffect(() => {
    if (!wantedLeadId || inList || fetchedMatches) return undefined
    let vivant = true
    crmApi.getLead(wantedLeadId)
      .then((r) => { if (vivant && r?.data?.id != null) setFetched(marquerFicheLue(r.data)) })
      // L5F-109 — un lien qui ne mène à rien se dit : l'appelant reçoit le numéro demandé et le code d'erreur.
      .catch((err) => { if (vivant) onEchec?.({ id: wantedLeadId, statut: err?.response?.status ?? null }) })
    return () => { vivant = false }
  }, [wantedLeadId, inList, fetchedMatches, onEchec])

  return fetchedMatches ? fetched : inList
}
