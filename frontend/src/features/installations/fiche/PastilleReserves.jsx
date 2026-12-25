import { dateCourte } from './dates'

/* Réserves ouvertes (`useReservesOuvertes`) : le nombre sur l'onglet « Jalons »,
   leur nom dans l'onglet. Aucune réserve lue : rien à l'écran. */
export default function PastilleReserves({ reserves }) {
  const n = reserves.length
  if (!n) return null
  const s = n > 1 ? 's' : ''
  // L'espace sépare le nom de l'onglet du compte pour un lecteur d'écran.
  return <>{' '}<span className="ch-fiche__reserves">{n} réserve{s} ouverte{s}</span></>
}

export function ListeReserves({ reserves }) {
  if (!reserves.length) return null
  return (
    <section className="ch-fiche__liste-reserves" aria-label="Réserves ouvertes">
      <h3>Réserves ouvertes</h3>
      <ul>
        {reserves.map((r) => {
          const suite = [r.bloquante && 'bloquante', r.responsable, dateCourte(r.date_echeance) && `à lever pour le ${dateCourte(r.date_echeance)}`].filter(Boolean).join(' · ')
          return <li key={r.id}><strong>{r.description || 'Sans description'}</strong>{suite ? <span>{suite}</span> : null}</li>
        })}
      </ul>
    </section>
  )
}
