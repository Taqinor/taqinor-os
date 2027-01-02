import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import Attente from './Attente'

/* Une adresse de l'application (ex. « Se connecter » après l'invitation) n'existe pas ici : le
   navigateur la redemande au serveur, qui sert l'application. */
export default function HorsDuClient({ ouvrir = (adresse) => window.location.assign(adresse) }) {
  const { pathname, search, hash } = useLocation()
  useEffect(() => { ouvrir(pathname + search + hash) }, [ouvrir, pathname, search, hash])
  return <Attente />
}
