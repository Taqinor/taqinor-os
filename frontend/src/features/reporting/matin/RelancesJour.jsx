// L5 lot 7 — les relances de la personne : comptées par le serveur, ne suivent pas la période.
import { Link } from 'react-router-dom'
import { Bloc } from './Etats'
import { jourMois } from './format'

const pluriel = (n) => (n > 1 ? 's' : '')

export default function RelancesJour({ relances, jour, personne, liens, className }) {
  const { en_retard: retard = 0, aujourdhui = 0 } = relances
  return (
    <Bloc titre={personne.moi ? 'Mes relances du jour' : `Relances du jour de ${personne.nom}`}
      className={className} precision={`au ${jourMois(jour)}, quelle que soit la période choisie`}>
      {!retard && !aujourdhui ? <p className="text-sm text-muted-foreground">Aucune relance à faire.</p> : (
        <ul className="text-sm">
          <li className="border-b border-border py-2 text-destructive">
            <span aria-hidden="true">● </span>{`${retard} relance${pluriel(retard)} en retard`}
          </li>
          <li className="border-b border-border py-2 text-warning-text">
            <span aria-hidden="true">● </span>{`${aujourdhui} relance${pluriel(aujourdhui)} aujourd'hui`}
          </li>
        </ul>
      )}
      {liens.crm && (
        <Link to="/crm/relances" className="mt-2 inline-block min-h-6 text-sm text-foreground underline underline-offset-4">
          Ouvrir le suivi
        </Link>
      )}
    </Bloc>
  )
}
