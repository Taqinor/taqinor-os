// VX233 — la liste du journal des changements de paramètres (audit N55,
// lecture seule), en mots de l'équipe (TP-45 : `reglage`, `avant`, `apres`
// viennent du serveur ; repli sur les champs bruts).
//   • prop `section` : feed VERROUILLÉ sur cette section (« Voir l'historique »
//     sur TarificationSection) ;
//   • prop `params` : filtres envoyés au serveur (page du journal) ;
//   • prop `onChoisir` : chaque ligne devient un bouton ;
//   • prop `onLu` : reçoit la première page lue.
import { useCallback, useEffect, useState } from 'react'
import parametresApi from '../../api/parametresApi'
import { jourParle } from './jourParle'
import { ecartsJournal } from './ecartsJournal'
import { Button, EmptyState, Spinner } from '../../ui'
import EchecLecture from './EchecLecture'

// « aujourd’hui à 08:52 » → le titre du jour, puis l'heure sur la ligne.
function parJour(lignes) {
  const jours = []
  lignes.forEach((row) => {
    const [jour, heure = ''] = jourParle(row.timestamp).split(' à ')
    if (jours.at(-1)?.jour !== jour) jours.push({ jour, lignes: [] })
    jours.at(-1).lignes.push({ row, heure })
  })
  return jours
}

// `court` : deux lignes au plus, le détail dit la valeur entière.
function AvantApres({ row, court }) {
  const classe = `break-words text-muted-foreground${court ? ' line-clamp-2' : ''}`
  if (row.note) return <span className={classe}>{row.note}</span>
  // Un objet coupé par le serveur : on dit les seules valeurs qui changent.
  const parties = ecartsJournal(row)?.parties
  if (parties?.length) {
    return (
      <span className={classe}>
        {parties.map((p, i) => (
          <span key={p.nom}>
            {i > 0 && ' ; '}{p.nom} : {p.avant}{' → '}
            <strong className="font-medium text-foreground">{p.apres}</strong>
          </span>
        ))}
      </span>
    )
  }
  const avant = row.avant ?? row.old_value
  const apres = row.apres ?? row.new_value
  return (
    <span className={classe}>
      {avant !== '' && <>{avant || '—'}{' → '}</>}
      <strong className="font-medium text-foreground">{apres || '—'}</strong>
    </span>
  )
}

export default function SettingsAuditFeed({
  section = null, params = null, limit = 50, className = '',
  onChoisir = null, choisie = null, onLu = null, libellePlus = 'Charger plus',
}) {
  const [audit, setAudit] = useState(null) // null = rien de lu avec succès
  const [erreur, setErreur] = useState(null)
  // APAR32 — pagination serveur : `next` = offset de la page suivante (null
  // en fin de journal) ; « Charger plus » ajoute la page suivante.
  const [next, setNext] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  // Filtres un par un : un objet neuf à chaque rendu ne relit rien.
  const { onglet, famille, user, date_debut: dateDebut } = params ?? {}

  const lire = useCallback(
    (offset) => parametresApi.getAudit({
      limit, offset,
      ...(section && { section }),
      ...(onglet && { onglet }),
      ...(famille && { famille }),
      ...(user && { user }),
      ...(dateDebut && { date_debut: dateDebut }),
    }),
    [limit, section, onglet, famille, user, dateDebut])

  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let perime = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- début d'une relecture (opération réseau de l'effet) (D-ENF22)
    setAudit(null); setErreur(null)
    lire(0)
      .then(r => {
        if (perime) return
        setAudit(r.data.results ?? r.data)
        onLu?.(r.data.results ?? r.data)
        setNext(r.data?.next ?? null)
      })
      .catch(e => { if (!perime) setErreur(e || true) })
    return () => { perime = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onLu` reçoit la lecture, il ne la relance pas
  }, [lire, essai])

  const chargerPlus = () => {
    if (next == null) return
    setLoadingMore(true)
    setErreur(null)
    lire(next)
      .then(r => {
        setAudit(prev => [...(prev ?? []), ...(r.data.results ?? [])])
        setNext(r.data?.next ?? null)
      })
      .catch(e => setErreur(e || true))
      .finally(() => setLoadingMore(false))
  }

  const Ligne = onChoisir ? 'button' : 'div'

  return (
    <div className={className}>
      {audit === null && !erreur && (
        <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
          <Spinner className="size-4 text-primary" /> Chargement…
        </div>
      )}
      {audit?.length === 0 && (
        <EmptyState title="Aucun changement"
          description="Rien à montrer pour ces choix." className="py-6" />
      )}
      {audit?.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {parJour(audit).map(({ jour, lignes }) => (
            <div key={`${jour}-${lignes[0].row.id}`} className="flex flex-col gap-1.5">
              {jour && (
                <h2 className="pt-1 text-xs font-semibold text-muted-foreground first-letter:uppercase">{jour}</h2>
              )}
              {lignes.map(({ row, heure }) => (
                <Ligne key={row.id}
                  {...(onChoisir && {
                    type: 'button', 'aria-pressed': choisie === row.id,
                    onClick: () => onChoisir(row),
                  })}
                  className={`flex min-h-11 flex-col gap-0.5 rounded-md border px-3 py-1.5 text-left text-[13px] ${
                    choisie === row.id ? 'border-primary' : 'border-border'}`}>
                  <strong className="break-words font-medium text-foreground">
                    {row.reglage || row.field_label || row.field}
                  </strong>
                  <AvantApres row={row} court={!!onChoisir} />
                  <span className="text-xs text-muted-foreground">
                    {[row.qui || row.user_nom || '—', heure].filter(Boolean).join(' · ')}
                    {row.famille_label && <span className="max-sm:hidden"> · {row.famille_label}</span>}
                  </span>
                </Ligne>
              ))}
            </div>
          ))}
        </div>
      )}
      <EchecLecture erreur={erreur}
        onRetry={audit === null ? () => setEssai(n => n + 1) : chargerPlus} />
      {next != null && audit !== null && !erreur && (
        <Button type="button" variant="outline" size="sm" className="mt-1.5"
          loading={loadingMore} disabled={loadingMore} onClick={chargerPlus}>
          {libellePlus}
        </Button>
      )}
    </div>
  )
}
