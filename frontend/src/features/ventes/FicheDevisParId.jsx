import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import ventesApi from '../../api/ventesApi'
import { EmptyState, Spinner } from '../../ui'

/* ACAL866 (a) — D-ACAL-247 (fondateur, 06/12) : « Voir le devis » ouvre la FICHE du devis, pas la liste.
   `/ventes/devis/:id` mène à l'écran EXISTANT qui montre UN devis par son identifiant : la liste des devis
   ouverte sur l'aperçu de CE devis (`?devis=<id>&apercu=1` — QX12 surligne la ligne, EZ3/APX14 ouvre l'aperçu du
   PDF de proposition : lignes, total, PDF). Aucune seconde page de devis. Le devis est d'abord lu par son
   identifiant (le serveur ne rend que ceux de la société) : inconnu ou d'une autre société ⇒ « Ce devis est
   introuvable », jamais une page blanche ; un serveur injoignable n'est pas dit « introuvable ». */
export default function FicheDevisParId() {
  const { id } = useParams()
  const devisId = /^\d+$/.test(id ?? '') ? Number(id) : null
  const [etat, setEtat] = useState(devisId ? 'lecture' : 'introuvable')

  useEffect(() => {
    if (!devisId) return undefined
    let actif = true
    ventesApi.getDevisById(devisId)
      .then((r) => { if (actif) setEtat(r?.data?.id === devisId ? 'trouve' : 'introuvable') })
      .catch((err) => {
        if (!actif) return
        const statut = err?.response?.status
        setEtat(statut === 404 || statut === 403 ? 'introuvable' : 'injoignable')
      })
    return () => { actif = false }
  }, [devisId])

  if (etat === 'trouve') return <Navigate to={`/ventes/devis?devis=${devisId}&apercu=1`} replace />
  if (etat === 'lecture') {
    return <div className="flex justify-center p-8"><Spinner /></div>
  }
  const lienListe = (
    <Link to="/ventes/devis" className="text-sm font-semibold text-primary-text underline">
      Voir la liste des devis
    </Link>
  )
  if (etat === 'injoignable') {
    return (
      <EmptyState icon={AlertTriangle} title="Ce devis n’a pas pu être ouvert"
        description="Le serveur n’a pas répondu. Vérifiez la connexion puis rechargez la page."
        action={lienListe} className="mt-4" />
    )
  }
  return (
    <EmptyState icon={AlertTriangle} title="Ce devis est introuvable"
      description="Le devis de ce lien n’existe plus ou n’est pas accessible depuis votre compte."
      action={lienListe} className="mt-4 border-warning/40" />
  )
}
