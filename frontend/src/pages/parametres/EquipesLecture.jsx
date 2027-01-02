// TP-34 (D-PP-46) — liste des équipes en lecture seule (Leads et Avancé) :
// elles ne se modifient que dans « Équipe ».
import { Link } from 'react-router-dom'
import { Card, CardContent, Badge, Skeleton } from '../../ui'
import { SectionTitle } from './peComponents'
import EchecLecture from './EchecLecture'

export default function EquipesLecture({
  titre, description, vide, chefLabel, testIdPrefix, loading, echec, onRetry,
  equipes, lire, renderExtra = null, children = null,
}) {
  return (
    <Card>
      <CardContent className="pt-4 sm:pt-5">
        <SectionTitle label={titre} icon={<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>}/>
        <p className="mb-2 text-[11.5px] text-muted-foreground">{description}</p>
        <Link to="/parametres?onglet=equipe"
              className="pe-lien-tactile mb-3 inline-block text-sm font-medium text-primary-text underline">
          Modifier dans Équipe
        </Link>
        {children}
        {loading && <Skeleton className="h-9 w-full" />}
        <EchecLecture erreur={echec} onRetry={onRetry} />
        {!loading && !echec && equipes.length === 0 && (
          <p className="text-xs text-muted-foreground">{vide}</p>
        )}
        <ul className="flex flex-col gap-2">
          {equipes.map((eq) => {
            const { responsable, membres, badges } = lire(eq)
            return (
              <li key={eq.id} data-testid={`${testIdPrefix}-${eq.id}`}
                  className="rounded-lg border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{eq.nom}</span>
                  {badges}
                  {eq.actif === false && <Badge tone="neutral">Archivée</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">{chefLabel} : {responsable}</p>
                <p className="text-xs text-muted-foreground">Membres : {membres}</p>
                {renderExtra && renderExtra(eq)}
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
