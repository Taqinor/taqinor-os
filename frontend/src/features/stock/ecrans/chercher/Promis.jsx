import { useState } from 'react'
import Icone from '../../dessin/Icone'
import { compte, jour, majuscule } from '../../commun/mots'

/** « Promis à » : les deux poses les plus proches ; toute la carte ouvre les autres. */
export default function Promis({ lignes }) {
  const [tout, setTout] = useState(false)
  if (!lignes.length) return null
  const reste = lignes.length - 2
  // Mon chantier passe devant : il se voit sans déplier.
  const rangees = [...lignes].sort((a, b) => Number(!!b.votre_chantier) - Number(!!a.votre_chantier))
  const vues = tout ? rangees : rangees.slice(0, 2)
  const corps = (
    <>
      <span className="ch-promis__tete">
        <span className="ch-titre">Promis à</span>
        <span>{compte(lignes.length, 'chantier')}</span>
      </span>
      {vues.map((l, i) => (
        <span className="ch-promis__ligne" key={l.installation_id ?? `autre-${i}`}>
          <strong>{l.installation_id ? l.nom : majuscule(l.nom)}</strong>
          {l.votre_chantier ? <span className="ch-mien">votre chantier</span> : null}
          <span className="ch-date">{jour(l.date_pose, { relatif: false }) ?? 'sans date'}</span>
        </span>
      ))}
      {reste > 0 ? (
        <span className="ch-promis__ligne ch-autres">
          {tout ? 'Voir moins' : `et ${compte(reste, 'autre')}`}<Icone nom="droite" taille={16} trait={2.2} />
        </span>
      ) : null}
    </>
  )
  if (reste <= 0) return <div className="ch-carte ch-promis">{corps}</div>
  return (
    <button type="button" className="ch-carte ch-promis" aria-expanded={tout}
      aria-label={`Promis à ${lignes.length} chantiers : les voir tous`} onClick={() => setTout((v) => !v)}>
      {corps}
    </button>
  )
}
