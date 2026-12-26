/* PEM42 — l'entrée du référent, à côté de « ? Aide » : elle n'existe que s'il suit quelqu'un. */
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { UserCheck } from 'lucide-react'
import { isPortalUser } from '../../portail/portalScope'
import { useModuleActif } from '../../../hooks/useModuleActif'
import { mesSuivis } from './referentAcces'
import { prenom } from './outils'

export default function AccesReferent() {
  const user = useSelector((s) => s.auth.user)
  const allumee = useModuleActif('prise_en_main') // éteinte : aucune lecture
  const compte = allumee && user?.id != null && !isPortalUser(user) ? user.id : null
  const [suivis, setSuivis] = useState({ compte: null, liste: [] })
  useEffect(() => {
    if (compte == null) return undefined
    let vivant = true
    mesSuivis(compte).then((liste) => vivant && setSuivis({ compte, liste }))
    return () => { vivant = false }
  }, [compte])

  const liste = suivis.compte === compte ? suivis.liste : []
  if (!liste.length) return null
  const premier = liste.find((e) => !e.pret) ?? liste[0]
  const libelle = liste.length > 1 ? `Accompagner (${liste.length})` : `Accompagner ${prenom(premier.employe.nom)}`
  return (
    <Link to={`/prise-en-main/suivi/${premier.employe.id}`} aria-label={libelle} title={libelle}
      className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#f5f4f0] px-3 text-sm font-semibold text-[#0c1335] no-underline dark:bg-[#1a2350] dark:text-white">
      <UserCheck size={18} aria-hidden="true" />
      <span className="hidden lg:inline">{libelle}</span>
    </Link>
  )
}
