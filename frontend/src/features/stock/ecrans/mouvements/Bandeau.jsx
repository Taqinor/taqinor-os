/* Le bandeau après un geste. Gardé sur le poste, il dit ensuite ce que SES envois sont devenus. */
import { useEffect, useRef } from 'react'
import Icone from '../../dessin/Icone'
import { useIssues } from './usePassage'

export default function Bandeau({ fait, mots, onEcrit, children }) {
  const issues = useIssues(fait.cles)
  const sortis = issues.filter((i) => i.etat !== 'attend').length
  const refuse = issues.some((i) => i.etat === 'refus')
  const relire = useRef(onEcrit)
  useEffect(() => { relire.current = onEcrit })
  // Le formulaire n'est plus forcément là : le journal et la journée se relisent d'ici.
  useEffect(() => { if (sortis) relire.current() }, [sortis])
  const dire = (i) => {
    const phrase = { attend: 'En attente d’envoi.', passe: mots?.[0], refus: `${mots?.[1]} : ${i.raison}` }[i.etat]
    return issues.length > 1 && i.lieu ? `${i.lieu} : ${phrase}` : phrase
  }
  return (
    <div className={refuse ? 'mv-fait mv-fait--refus' : 'mv-fait'} role="status">
      <Icone nom={refuse ? 'alerte' : 'coche'} taille={20} trait={2.4} />
      {sortis ? issues.map((i) => <b key={i.cle}>{dire(i)}</b>)
        : <b>{fait.garde ? `En attente d'envoi · ${fait.titre}` : fait.titre}</b>}
      {children}
    </div>
  )
}
