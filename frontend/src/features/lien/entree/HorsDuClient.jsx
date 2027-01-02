import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import Attente from './Attente'

// L'adresse à laquelle le serveur a répondu par client.html : la redemander rendrait la même page, sans fin.
const ADRESSE_SERVIE = window.location.pathname

/* Une adresse de l'application (ex. « Se connecter » après l'invitation) n'existe pas ici : le
   navigateur la redemande au serveur, qui sert l'application. Un lien abîmé (segment en trop) le dit. */
export default function HorsDuClient({
  servie = ADRESSE_SERVIE, ouvrir = (adresse) => window.location.assign(window.location.origin + adresse),
}) {
  const { pathname, search, hash } = useLocation()
  const abime = pathname === servie
  useEffect(() => { if (!abime) ouvrir(pathname + search + hash) }, [abime, ouvrir, pathname, search, hash])
  if (!abime) return <Attente />
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-3 p-4 pt-[12vh]">
      <h1 className="font-display text-xl font-semibold">Ce lien est incomplet</h1>
      <p role="alert">Ouvrez-le depuis le message que vous avez reçu, sans le recopier. S'il ne s'ouvre toujours pas, répondez à ce message : on vous en enverra un autre.</p>
    </main>
  )
}
