// L5 lot 7 — « À traiter » : ne suit pas la période ; les impayés n'y sont pas répétés.
import { Link } from 'react-router-dom'
import { Bloc } from './Etats'
import { ecartJours, jourMois, madExact } from './format'

const LIEN = 'inline-block min-h-6 text-foreground underline underline-offset-4'
const LIGNE = 'grid grid-cols-[1fr_auto] gap-x-3 border-b border-border py-1.5 sm:grid-cols-[1.6fr_1.6fr_auto]'
const GROUPE = 'flex items-baseline justify-between gap-3 border-b border-border py-2 text-sm font-semibold'

function expiration(aujourdhui, le) {
  const n = ecartJours(aujourdhui, le)
  if (n <= 0) return "Expire aujourd'hui"
  return `Expire dans ${n} jour${n > 1 ? 's' : ''}`
}

function Devis({ groupe, aujourdhui, liens }) {
  return (
    <section>
      <h3 className={GROUPE}>
        <span>{`Devis qui expirent sous 7 jours (${groupe.nombre})`}</span>
        <span className="num whitespace-nowrap">{`${madExact(groupe.montant)} ${groupe.base}`}</span>
      </h3>
      <ul>
        {groupe.lignes.slice(0, 3).map((l) => (
          <li key={l.id} className={LIGNE}>
            <span className="min-w-0 text-sm">
              {liens.ventes ? <Link to={`/ventes/devis/${l.id}`} className={LIEN}>{l.client}</Link> : l.client}
            </span>
            <span className="text-xs text-warning-text max-sm:col-start-1 max-sm:row-start-2">
              <span aria-hidden="true">● </span>{expiration(aujourdhui, l.expire_le)}
            </span>
            <span className="num whitespace-nowrap text-right text-sm max-sm:col-start-2 max-sm:row-start-1">
              {madExact(l.montant)}
            </span>
          </li>
        ))}
      </ul>
      {liens.ventes && groupe.nombre > 3 && (
        <Link to="/ventes/devis" className={`${LIEN} py-1 text-sm`}>{`Voir les ${groupe.nombre} devis`}</Link>
      )}
    </section>
  )
}

function Approbations({ groupe }) {
  return (
    <section>
      <h3 className={GROUPE}><span>{`Approbations en attente (${groupe.nombre})`}</span></h3>
      <ul>
        {groupe.lignes.slice(0, 3).map((l) => (
          <li key={`${l.source}-${l.id}`} className="flex justify-between gap-3 border-b border-border py-1.5 text-sm">
            <Link to="/approbations" className={LIEN}>{l.titre}</Link>
            {l.en_retard && <span className="text-xs text-destructive">en retard</span>}
          </li>
        ))}
      </ul>
      {groupe.nombre > 3 && (
        <Link to="/approbations" className={`${LIEN} py-1 text-sm`}>{`Voir les ${groupe.nombre} approbations`}</Link>
      )}
    </section>
  )
}

export default function ATraiter({ donnees, aujourdhui, liens, className }) {
  const { devis_expirants: devis, approbations, relances } = donnees
  const retard = relances?.en_retard ?? 0
  const rien = !devis?.nombre && !approbations?.nombre && !retard
  return (
    <Bloc titre="À traiter" className={className}
      precision={`au ${jourMois(aujourdhui)}, quelle que soit la période choisie`}>
      {rien && <p className="text-sm text-muted-foreground">Rien à traiter aujourd&apos;hui.</p>}
      {devis?.nombre > 0 && <Devis groupe={devis} aujourdhui={aujourdhui} liens={liens} />}
      {approbations?.nombre > 0 && <Approbations groupe={approbations} />}
      {retard > 0 && (
        <p className="pt-3 text-sm text-foreground">
          {`Suivi commercial : ${retard} relance${retard > 1 ? 's' : ''} en retard. `}
          {liens.crm && <Link to="/crm/relances" className={LIEN}>Ouvrir le contrôle du suivi</Link>}
        </p>
      )}
    </Bloc>
  )
}
