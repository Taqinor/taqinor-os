import { ecartDeDroits } from './comparerDroits'

const droitsDe = (n) => `${n} droit${n > 1 ? 's' : ''}`

function Bloc({ titre, domaines, teinte }) {
  if (domaines.length === 0) return null
  return (
    <div>
      <p className={`text-sm font-semibold ${teinte}`}>{titre}</p>
      <ul className="mt-1 flex flex-col gap-1 text-sm text-foreground">
        {domaines.map((d) => <li key={d.label}><strong className="font-medium">{d.label}</strong> : {d.droits.join(', ')}</li>)}
      </ul>
    </div>
  )
}

/** TR-49, TR-50, TR-51 — ce que gagnent et perdent les personnes en passant d'une liste de droits à l'autre. */
export default function EcartDeDroits({ avant, apres }) {
  const { gagne, perd, nGagne, nPerd, portee, autres, rien } = ecartDeDroits(avant, apres)
  if (rien) return <p className="text-sm text-foreground">Les droits sont les mêmes.</p>
  return (
    <div className="flex max-h-[40vh] flex-col gap-3 overflow-y-auto">
      <Bloc titre={`Gagne ${droitsDe(nGagne)}`} domaines={gagne} teinte="text-success" />
      <Bloc titre={`Perd ${droitsDe(nPerd)}`} domaines={perd} teinte="text-destructive" />
      {portee && (
        <p className="text-sm text-foreground">
          <strong className="font-medium">Dossiers visibles</strong> : {portee.apres}. Avant : {portee.avant}.
        </p>
      )}
      {autres && <p className="text-sm text-foreground">Les applications montrées dans le menu changent aussi.</p>}
    </div>
  )
}
