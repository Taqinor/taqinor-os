// TP-01 — « Mon compte » : la page de chaque compte connecté (tous les rôles),
// ouverte par l'avatar. Elle réutilise les blocs de l'onglet « Sécurité du
// compte » des Paramètres ; elle ne lit que des adresses `/auth/`.
import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Button } from '../../ui'
import { MotDePasse, DoubleAuthentification, SessionsActives } from '../parametres/SecuriteCompteSection'

export default function MonCompte() {
  const navigate = useNavigate()
  const nom = useSelector((s) => s.auth?.user?.username)
  const role = useSelector((s) => s.auth?.role_nom)
  // Changer le mot de passe déconnecte les autres appareils : la liste est relue.
  const [relecture, setRelecture] = useState(0)

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label="Retour" onClick={() => navigate(-1)}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">Mon compte</h2>
          <p className="truncate text-xs text-muted-foreground">{[nom, role].filter(Boolean).join(' · ')}</p>
        </div>
      </div>

      <MotDePasse sobre onChange={() => setRelecture((n) => n + 1)} />

      <DoubleAuthentification sobre>
        <Link to="/parametres/notifications"
              className="focus-ring mt-4 flex items-center justify-between gap-3 rounded-md border-t border-border pt-4">
          <span>
            <span className="block text-sm font-semibold">Mes notifications</span>
            <span className="block text-xs text-muted-foreground">Choisir ce que je reçois, sur ce téléphone</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      </DoubleAuthentification>

      <SessionsActives key={relecture} sobre />
    </div>
  )
}
