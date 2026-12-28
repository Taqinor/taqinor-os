import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { LogOut, Settings } from 'lucide-react'
import { Avatar, AvatarFallback, initials } from '../../../../ui/Avatar'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '../../../../ui/DropdownMenu'
import { logoutUser } from '../../../auth/store/authSlice'

/* Compte et déconnexion à un clic sur le bandeau du suivi : la coque remplace le cadre de
   l'ERP au bureau, son menu de compte disparaît avec lui. Mêmes gestes que `Header`. */
export default function CompteSuivi() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const username = useSelector((s) => s.auth?.user?.username) ?? 'Utilisateur'
  const lettres = initials(username) || 'U'
  const deconnecter = async () => {
    await dispatch(logoutUser())
    navigate('/login')
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-full" aria-label={`${lettres} ${username} — Menu utilisateur`}>
          <Avatar>
            <AvatarFallback>{lettres}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{username}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/parametres')}>
          <Settings aria-hidden="true" /> Paramètres
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={deconnecter}>
          <LogOut aria-hidden="true" /> Déconnexion
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
