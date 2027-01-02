import useLectureSeule from './useLectureSeule'
import { EtatPageLecture } from './EtatsSection'
import { Cable } from 'lucide-react'
import coreApi from '../../api/coreApi'
import { Badge, Card, CardContent } from '../../ui'

/* ============================================================================
   NTOBS11 — Paramètres → Fiabilité → État des dépendances. Combine les
   statuts réels (core.health.check_services) avec la matrice d'impact
   humain (core.degraded_mode.DEGRADED_MODE_MATRIX, versionnée dans le code)
   pour montrer, dépendance par dépendance, ce qui reste fonctionnel.
   ========================================================================== */

const STATUT_LABEL = {
  ok: 'Opérationnel',
  degraded: 'Dégradé',
  down: 'Panne',
  unknown: 'Inconnu',
}
const STATUT_TONE = {
  ok: 'success',
  degraded: 'warning',
  down: 'danger',
  unknown: 'neutral',
}

// À quoi sert chaque dépendance, avec son nom technique en petit. Une clé
// inconnue garde le libellé servi.
const A_QUOI_SERT = {
  db: ['Base de données', 'PostgreSQL'],
  cache: ['Mémoire rapide', 'Redis'],
  celery_broker: ['Tâches automatiques', 'Celery et Redis'],
  storage: ['Fichiers et photos', 'MinIO'],
  llm_ia: ['Assistants IA', 'lecture de documents et rédaction'],
}

export default function EtatDependancesPage() {
  const { data: dependances, loading, erreur, relire } = useLectureSeule(
    () => coreApi.degradedMode.getStatus(),
    [], [])

  if (loading || erreur) return (
    <EtatPageLecture loading={loading} erreur={erreur} onRetry={relire}
      titre="État des dépendances" />
  )

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-6">
      <div className="flex items-center gap-2">
        <Cable className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold">État des dépendances</h1>
      </div>
      <div className="space-y-3">
        {dependances.map((dep) => {
          const [nom, technique] = A_QUOI_SERT[dep.cle] ?? [dep.label, null]
          return (
          <Card key={dep.cle}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {nom}
                  {technique && <span className="ml-2 text-xs font-normal text-muted-foreground">{technique}</span>}
                </p>
                <Badge tone={STATUT_TONE[dep.statut] || 'neutral'}>
                  {STATUT_LABEL[dep.statut] || dep.statut}
                </Badge>
              </div>
              {dep.impactees.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Impacté si en panne :</p>
                  <ul className="ml-4 list-disc text-xs text-muted-foreground">
                    {dep.impactees.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              )}
              {dep.continuent.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Continue de fonctionner :</p>
                  <ul className="ml-4 list-disc text-xs text-muted-foreground">
                    {dep.continuent.map((item) => <li key={item}>{item}</li>)}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
          )
        })}
      </div>
    </div>
  )
}
