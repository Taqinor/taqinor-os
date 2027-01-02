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
import { Button, EmptyState, Spinner } from '../../ui'
import EchecLecture from './EchecLecture'

const COLONNES = 'grid gap-1 sm:grid-cols-[7.5rem_6.5rem_minmax(0,1.4fr)_minmax(0,1fr)] sm:gap-3'

function AvantApres({ row }) {
  if (row.note) return <span className="text-muted-foreground">{row.note}</span>
  const avant = row.avant ?? row.old_value
  const apres = row.apres ?? row.new_value
  return (
    <span className="break-words text-muted-foreground">
      {avant !== '' && <>{avant || '—'}{' → '}</>}
      <strong className="font-medium text-foreground">{apres || '—'}</strong>
    </span>
  )
}

export default function SettingsAuditFeed({
  section = null, params = null, limit = 50, className = '',
  onChoisir = null, choisie = null, onLu = null,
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
          <div className={`${COLONNES} hidden px-3 text-[11px] text-muted-foreground sm:grid`}>
            <span>Quand</span><span>Qui</span><span>Réglage</span>
            <span>Avant, puis après</span>
          </div>
          {audit.map(row => (
            <Ligne key={row.id}
              {...(onChoisir && {
                type: 'button', 'aria-pressed': choisie === row.id,
                onClick: () => onChoisir(row),
              })}
              className={`${COLONNES} rounded-md border px-3 py-2 text-left text-[13px] ${
                choisie === row.id ? 'border-primary' : 'border-border'}`}>
              <span className="block text-muted-foreground first-letter:uppercase">{jourParle(row.timestamp)}</span>
              <span className="text-foreground">{row.qui || row.user_nom || '—'}</span>
              <span>
                <strong className="block font-medium text-foreground">
                  {row.reglage || row.field_label || row.field}
                </strong>
                <span className="text-xs text-muted-foreground">{row.famille_label}</span>
              </span>
              <AvantApres row={row} />
            </Ligne>
          ))}
        </div>
      )}
      <EchecLecture erreur={erreur}
        onRetry={audit === null ? () => setEssai(n => n + 1) : chargerPlus} />
      {next != null && audit !== null && !erreur && (
        <Button type="button" variant="outline" size="sm" className="mt-1.5"
          loading={loadingMore} disabled={loadingMore} onClick={chargerPlus}>
          Charger plus
        </Button>
      )}
    </div>
  )
}
