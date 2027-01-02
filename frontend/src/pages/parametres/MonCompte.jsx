// TP-01 — « Mon compte » : la page de chaque compte connecté (tous les rôles),
// ouverte par l'avatar. Elle réutilise les blocs de l'onglet « Sécurité du
// compte » des Paramètres ; elle ne lit que des adresses `/auth/`.
import { useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Button } from '../../ui'
import { MotDePasse, DoubleAuthentification } from './SecuriteCompteSection'
import { nomDuRole } from '../../lib/nomDuRole'

function Lien({ vers, titre, aide }) {
  return (
    <Link to={vers}
          className="focus-ring mt-4 flex items-center justify-between gap-3 rounded-md border-t border-border pt-4">
      <span>
        <span className="block text-sm font-semibold">{titre}</span>
        <span className="block text-[13px] text-muted-foreground">{aide}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  )
}

export default function MonCompte() {
  const navigate = useNavigate()
  const nom = useSelector((s) => s.auth?.user?.first_name || s.auth?.user?.username)
  const role = useSelector((s) => s.auth?.role_nom)

  return (
    <div className="pe-ecran mx-auto flex w-full max-w-lg flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="Retour" onClick={() => navigate(-1)}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">Mon compte</h2>
          <p className="truncate text-[13px] text-muted-foreground">{[nom, nomDuRole(role)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>

      <MotDePasse sobre />

      <DoubleAuthentification sobre>
        <Lien vers="/mes-droits" titre="Mes droits"
              aide="Ce que je vois et fais dans l'application" />
        <Lien vers="/parametres/notifications" titre="Mes notifications"
              aide="Choisir ce que je reçois, sur ce téléphone" />
        {/* D-PP-18 — la seule liste des appareils est « Mes appareils ». */}
        <Lien vers="/mes-appareils" titre="Mes appareils"
              aide="Voir où mon compte est ouvert et déconnecter un appareil" />
      </DoubleAuthentification>
    </div>
  )
}
