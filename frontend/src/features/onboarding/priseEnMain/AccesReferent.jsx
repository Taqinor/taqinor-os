/* PEM42 — l'entrée du référent : elle n'existe que s'il suit quelqu'un. Dans l'en-tête, à côté de
   « ? Aide » (icône seule quand la place manque) ; au téléphone, écrite en entier dans le tiroir. */
import { useEffect, useReducer, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { UserCheck } from 'lucide-react'
import { isPortalUser } from '../../portail/portalScope'
import useEstTelephone from '../../../hooks/useEstTelephone'
import { useModuleActif } from '../../../hooks/useModuleActif'
import { mesSuivis, suivreSuivis } from './referentAcces'
import { aValider, prenom } from './outils'

export default function AccesReferent({ tiroir = false, onNavigate }) {
  const user = useSelector((s) => s.auth.user)
  const allumee = useModuleActif('prise_en_main') // éteinte : aucune lecture
  const telephone = useEstTelephone()
  const utile = allumee && (!tiroir || telephone) // le tiroir n'existe qu'au téléphone
  // `accompagne` vient de /auth/me/ : sans lui, aucune demande (la liste répond 403).
  const compte = utile && user?.accompagne && !isPortalUser(user) ? user.id : null
  const [suivis, setSuivis] = useState({ compte: null, liste: [] })
  const [version, relire] = useReducer((n) => n + 1, 0)
  useEffect(() => suivreSuivis(relire), [])
  useEffect(() => {
    if (compte == null) return undefined
    let vivant = true
    mesSuivis(compte).then((liste) => vivant && setSuivis({ compte, liste }))
    return () => { vivant = false }
  }, [compte, version])

  const liste = suivis.compte === compte ? suivis.liste : []
  if (!liste.length) return null
  const premier = liste.find((e) => !e.pret) ?? liste[0]
  const attendent = liste.filter(aValider).length // B5-05
  const libelle = (liste.length > 1 ? `Accompagner (${liste.length})` : `Accompagner ${prenom(premier.employe.nom)}`)
    + (attendent ? ` · ${attendent} à valider` : '')
  const chemin = `/prise-en-main/suivi/${premier.employe.id}`
  if (tiroir) {
    return (
      <Link to={chemin} onClick={onNavigate} className="sidebar-nav-item min-h-12">
        <span className="sidebar-nav-icon"><UserCheck size={18} aria-hidden="true" /></span>
        <span className="sidebar-nav-label">{libelle}</span>
      </Link>
    )
  }
  return (
    <Link to={chemin} aria-label={libelle} title={libelle} data-acces-referent
      className="relative inline-flex min-h-12 min-w-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#f5f4f0] px-3 text-sm font-semibold text-[#0c1335] no-underline dark:bg-[#1a2350] dark:text-white">
      <UserCheck size={18} aria-hidden="true" />
      <span className="hidden lg:inline">{libelle}</span>
      {attendent > 0 && <span data-pastille aria-hidden="true" className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-[#e2b54a] text-[11px] font-bold text-[#0c1335]">{attendent}</span>}
    </Link>
  )
}
