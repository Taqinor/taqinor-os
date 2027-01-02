import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { UserCog } from 'lucide-react'
import automationApi from '../../api/automationApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { jourEnMots } from './mots'

/* L5 H5 — « Vous remplacez … du … au … » : les délégations en cours dont ce
   compte est le suppléant. Lecture impossible : aucun bandeau. */
export default function Remplacements() {
  const moi = useSelector((s) => s.auth.user?.id)
  const [delegations, setDelegations] = useState([])

  useEffect(() => {
    let actif = true
    fetchAllPages((page, extra) => automationApi.getDelegations({ page, ...extra }).then((r) => r.data))
      .then((rows) => {
        if (!actif) return
        const maintenant = new Date()
        setDelegations((rows?.results ?? rows ?? []).filter((d) => d.suppleant === moi
          && d.delegant_nom
          && new Date(d.date_debut) <= maintenant && maintenant <= new Date(d.date_fin)))
      })
      .catch(() => {})
    return () => { actif = false }
  }, [moi])

  return delegations.map((d) => (
    <div
      key={d.id}
      data-testid="approbations-remplacement"
      className="mb-3 flex items-start gap-2 rounded-lg border border-border bg-muted p-3 text-sm"
    >
      <UserCog className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
      <p>
        <strong className="font-semibold">
          Vous remplacez {d.delegant_nom} du {jourEnMots(d.date_debut)} au {jourEnMots(d.date_fin)}
        </strong>
        <span className="block text-muted-foreground">
          Chaque décision prise pour cette personne sera notée « au nom de {d.delegant_nom} ».
        </span>
      </p>
    </div>
  ))
}
