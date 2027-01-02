import { useEffect, useState } from 'react'
import portailApi from '../../api/portailApi'
import { normalizeTenantTheme } from '../../design/tenantTheme'

/* SCA24 / NTPRT19 / ODY33 — la marque montrée AVANT toute session.
   Le serveur la résout par le seul nom de domaine appelant (jamais par un
   paramètre du visiteur, ce qui ferait de la route un annuaire de sociétés) :
   domaine d'une société → SA marque, et jamais la nôtre ; domaine générique →
   la nôtre. Un échec de lecture n'empêche jamais de se connecter. */
const NOM_PRODUIT = import.meta.env.VITE_PRODUCT_NAME || 'Taqinor'

export function useMarqueDuDomaine() {
  const [marque, setMarque] = useState(null)
  useEffect(() => {
    let annule = false
    portailApi.themePublic()
      .then((r) => { if (!annule) setMarque(normalizeTenantTheme(r.data)) })
      .catch(() => { if (!annule) setMarque(null) })
    return () => { annule = true }
  }, [])
  return {
    nom: marque?.nomAffichage || NOM_PRODUIT,
    logoUrl: marque?.logoUrl || null,
    couleur: marque?.couleurPrimaire || null,
    deSociete: !!(marque?.logoUrl || marque?.nomAffichage || marque?.couleurPrimaire),
  }
}
