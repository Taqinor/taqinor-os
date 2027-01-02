// L5 lot 7 — un lien n'est posé que si le compte ouvre l'écran visé (mêmes
// gardes que les routes : palier admin et compte sans rôle fin passent).
import { useSelector } from 'react-redux'
import {
  useCanLireChantiers, useHasPermission, useIsAdmin, useIsAdminOrResponsable,
} from '../../../hooks/useHasPermission'

export function useLiens() {
  const admin = useIsAdmin()
  const responsable = useIsAdminOrResponsable()
  const sansRoleFin = !useSelector((s) => s.auth.role_nom)
  const aVentes = useHasPermission('ventes_voir')
  const aCrm = useHasPermission('crm_voir')
  const chantiers = useCanLireChantiers()
  const ventes = admin || sansRoleFin || aVentes
  return {
    ancien: responsable,
    ventes,
    balance: responsable && ventes,
    crm: admin || sansRoleFin || aCrm,
    chantiers,
  }
}

// Le dossier derrière une ligne de détail, quand la route existe.
export function lienDossier(ligne, liens) {
  const id = ligne.lien_id ?? ligne.id
  if (ligne.type === 'devis' && liens.ventes) return `/ventes/devis/${id}`
  const facture = ligne.type === 'facture' ? id
    : ['paiement', 'avoir'].includes(ligne.type) ? ligne.lien_id : null
  if (facture != null && liens.ventes) return `/ventes/factures?id=${facture}`
  if (ligne.type === 'chantier' && liens.chantiers) return `/chantiers?id=${id}`
  return null
}
