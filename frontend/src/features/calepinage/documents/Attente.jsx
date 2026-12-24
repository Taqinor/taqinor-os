import { useEffect, useState } from 'react'

/* DOC-ATTENTE — l'attente d'un document se dit avec sa durée : le maximum connu du code (`texte`) et le temps écoulé,
   compté depuis que la ligne est à l'écran (elle apparaît au geste qui lance la demande). */
function ecoulee(secondes) {
  const minutes = Math.floor(secondes / 60)
  return minutes ? `${minutes} min ${secondes % 60} s` : `${secondes} s`
}

export default function Attente({ texte, className, ...props }) {
  const [secondes, setSecondes] = useState(0)
  useEffect(() => {
    const debut = Date.now()
    const minuterie = setInterval(() => setSecondes(Math.floor((Date.now() - debut) / 1000)), 1000)
    return () => clearInterval(minuterie)
  }, [])
  // Le compteur ne s'annonce pas chaque seconde : seul `texte` est lu (`aria-hidden` sur la durée).
  return (
    <p className={className} {...props}>
      {texte}<span aria-hidden="true">{` Écoulé : ${ecoulee(secondes)}.`}</span>
    </p>
  )
}
