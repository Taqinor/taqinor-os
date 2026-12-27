/* ============================================================================
   CAL188 — LE BADGE « CALEPINAGE PÉRIMÉ » DANS L'ERP (parité PVUNI).
   ----------------------------------------------------------------------------
   Constat de la tâche : la péremption est calculée CÔTÉ SERVEUR et rendue au
   CLIENT (`builder.py` `layout_stale`, bloc `#roof3d-stale` de la page
   publique, CAL189) — mais aucun écran ERP ne l'affichait : le commercial
   apprenait le décalage par la page de SON client, jamais avant.

   LU DU MÊME CHAMP SERVEUR, JAMAIS RECALCULÉ ICI. `layoutStale` vient soit
   du détail devis (`apps.ventes.serializers`, CAL189), soit de la liste/du
   détail calepinage (`CalepinageSerializer`/`detail_calepinage`, CAL189/
   CAL188) — TOUS lisent `apps.ventes.selectors.peremption_layout_devis`, le
   MÊME calcul que la page client. Ce composant ne compare rien : il AFFICHE.

   TROIS ÉTATS, RENDUS TELS QUELS (discipline « zéro chiffre inventé ») :
     * `true`  → le badge « Calepinage périmé » ;
     * `false` → RIEN (à jour n'est pas une alerte) ;
     * `null`  → RIEN (INCONNU — sans devis, il n'y a rien à comparer ; un
       badge affiché sur un `null` afficherait « périmé » là où le serveur
       n'a rien pu mesurer).
   ========================================================================== */

import { CLASSES_PASTILLE_PERIMEE, estPerime } from './BadgePerime.helpers'
import { compte } from '@roofpro/accord'

export default function BadgePerime({ layoutStale, layoutNbPanneaux = null }) {
  if (!estPerime(layoutStale)) return null

  return (
    <span
      data-testid="cal-badge-perime"
      title={
        layoutNbPanneaux != null
          ? `Cette vue 3D a été étudiée pour ${compte(layoutNbPanneaux, 'panneau')} : `
            + 'les chiffres du devis ne correspondent plus à cette conception.'
          : 'Les chiffres du devis ne correspondent plus à cette conception.'
      }
      className={CLASSES_PASTILLE_PERIMEE}
    >
      Calepinage périmé
    </span>
  )
}
