import { useContext } from 'react'
import { Button } from '../../../ui'
import { STAGE_LABELS } from '../../../features/crm/stages'
import { nomLead } from '../../../features/crm/stages'
import { RechercheEnCours } from './nombresExacts'

const NOMMES = 3
const direLead = (l) => [
  nomLead(l),
  ` (${[
    STAGE_LABELS[l.stage] ?? l.stage,
    l.owner_nom ? `responsable : ${l.owner_nom}` : 'sans responsable',
    l.perdu && 'perdu',
    l.is_archived && 'archivé',
  ].filter(Boolean).join(', ')})`,
].join('')

/* Ce que la recherche des leads dit en plus de ses résultats. Elle filtre la
   liste CHARGÉE, qui exclut les archivés par défaut (incident 02/10/2026) : ils
   sont proposés tant qu'ils ne sont pas lus, avec ou sans résultat. « Aucun
   lead » n'est écrit que si c'est vrai : liste entièrement lue (`complet`) et
   rien non plus derrière les filtres. `recherche` : voir `bilanRecherche`. */
export default function ArchivedSearchHint({
  q, archived, count, recherche, complet = true, loading, onWiden, onSansFiltres,
}) {
  const enCours = useContext(RechercheEnCours)
  const texte = String(q || '').trim()
  if (loading || !texte) return null
  const { suspendus = [], hors = [], ecartes = 0 } = recherche ?? {}
  const aElargir = (archived ?? 'actifs') === 'actifs'
  const rien = count === 0 && ecartes === 0
  if (!aElargir && !suspendus.length && !hors.length && !ecartes) return null
  const reste = hors.length - NOMMES
  return (
    <div className="lp-archived-hint" role="status">
      {suspendus.length > 0 && (
        <p className="w-full">La recherche ne se limite pas {suspendus.join(' ni ')}.</p>
      )}
      {hors.length > 0 && (
        <p className="w-full">
          Trouvés hors de la vue : {hors.slice(0, NOMMES).map(direLead).join(' ; ')}
          {reste > 0 && (complet ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : ' et d’autres')}.
        </p>
      )}
      {ecartes > 0 && (
        <p className="w-full">
          {complet
            ? `${ecartes} lead${ecartes > 1 ? 's correspondent aussi, écartés' : ' correspond aussi, écarté'} par vos filtres.`
            : 'D’autres leads correspondent aussi, écartés par vos filtres.'}{' '}
          <Button type="button" variant="link" size="sm" onClick={onSansFiltres}>
            Chercher sans les filtres
          </Button>
        </p>
      )}
      {aElargir && (
        <p className="w-full">
          {rien && enCours && 'Recherche…'}
          {rien && !enCours && (complet
            ? `Aucun lead actif ne correspond à « ${texte} ».`
            : `Rien trouvé pour « ${texte} » parmi les leads déjà lus.`)}
          {!rien && 'Les leads archivés ne sont pas cherchés.'}{' '}
          <Button type="button" variant="link" size="sm" onClick={onWiden}>
            Chercher aussi dans les leads archivés
          </Button>
        </p>
      )}
    </div>
  )
}
