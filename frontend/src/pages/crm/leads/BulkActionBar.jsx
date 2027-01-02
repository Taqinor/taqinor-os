// Barre d'actions EN MASSE (T3) — visible dès qu'au moins un lead est coché,
// partagée par la vue liste et la vue kanban. Chaque action ouvre un petit
// contrôle en ligne puis applique via onAction(action, params) (le parent
// appelle l'API et journalise « en masse » côté serveur). L'export passe par
// onExport. Les règles du funnel sont appliquées SERVEUR — ici, on ne fait que
// présenter les actions.
import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Download, X, MoreHorizontal } from 'lucide-react'
import {
  PIPELINE_STAGES, STAGE_LABELS, PRIORITE_LABELS, COLD_STAGE,
} from '../../../features/crm/stages'
import { RAISONS_PROPOSEES } from '../../../features/crm/raisonsFroid'
import useCanaux from '../../../features/crm/useCanaux'
import {
  Button, Input,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from '../../../ui'
import { useIsAdminOrResponsable } from '../../../hooks/useHasPermission'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { BulkDestructiveConfirm } from '../../../ui/BulkDestructiveConfirm'

// Radix Select interdit la valeur chaîne vide → sentinelle pour « aucun ».
const NO_OWNER = '__none'

/* Combien des `ids` sélectionnés n'ont ni carte ni ligne à l'écran (groupe ou
   colonne repliés, au-delà du palier « Charger plus »). Kanban, liste et
   prévision posent `data-lead-id` ; on lit le DOM, car le repli et le palier
   sont des états internes aux vues. Sans `ids` (autres vues) : on ne dit rien. */
const suivreEcran = (relire) => {
  const observateur = new MutationObserver(relire)
  observateur.observe(document.body, { childList: true, subtree: true })
  return () => observateur.disconnect()
}

function useNonAffiches(ids) {
  return useSyncExternalStore(suivreEcran, () => {
    if (!ids) return 0
    const affiches = new Set(Array.from(
      document.querySelectorAll('[data-lead-id]'), (noeud) => noeud.getAttribute('data-lead-id')))
    return [...ids].filter((id) => !affiches.has(String(id))).length
  })
}

function AideModeles({ lus }) {
  const reglagesOuverts = useIsAdminOrResponsable()
  if (!lus) return 'Les modèles de message ne sont pas encore lus. Si cela dure, rechargez la page.'
  return (
    <>
      Aucun modèle de message pour l'instant. Ils se créent dans{' '}
      {reglagesOuverts
        ? <Link to="/parametres?onglet=leads">Paramètres › Leads</Link>
        : 'Paramètres › Leads, par un responsable ou un administrateur'}.
    </>
  )
}

export default function BulkActionBar({
  count, ids, users = [], canDelete, hasArchivedSelected = false,
  canReassign = true, canWrite = true, canExport = true, // ADRG20 — droits des gestes (crm_*)
  busy, onAction, onExport, onClear, messageTemplates = [],
}) {
  // panneau ouvert ('reassign' | 'stage' | 'tag' | 'relance' | 'perdu' | null)
  const [panel, setPanel] = useState(null)
  const nonAffiches = useNonAffiches(ids)
  const [owner, setOwner] = useState('')
  const [stage, setStage] = useState(PIPELINE_STAGES[0])
  const [parcRaison, setParcRaison] = useState('')
  const versFroid = stage === COLD_STAGE
  // L5F-308 — les refus du serveur, affichés sous la raison.
  const [refusFroid, setRefusFroid] = useState([])
  const { proposables: canaux } = useCanaux()
  const [canalChoisi, setCanal] = useState(null)
  // Tant que rien n'est choisi (ou que le choix n'est plus proposé) : le premier.
  const canal = canaux.some((c) => c.value === canalChoisi) ? canalChoisi : canaux[0]?.value
  const [priorite, setPriorite] = useState('normale')
  const [tag, setTag] = useState('')
  const [relance, setRelance] = useState('')
  const [motif, setMotif] = useState('')
  // WIR229/FG33 — modèle choisi pour la file WhatsApp en masse.
  const [waTemplateId, setWaTemplateId] = useState('')
  // Planifier une activité en masse (records.Activity) : intitulé + échéance.
  const [actSummary, setActSummary] = useState('Appeler')
  const [actDue, setActDue] = useState('')
  // VX244 — la suppression en masse (≥5 leads courant côté kanban/liste) passe
  // par la confirmation TAPÉE (`BulkDestructiveConfirm`, extraite de
  // `ForceDeleteModal`) au lieu d'un `window.confirm` générique — le nombre
  // exact sélectionné doit être retapé pour confirmer.
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)

  // Au téléphone : « Annuler » à côté du compte, l'export rangé sous « ⋯ ».
  const isMobile = useIsMobile()
  const annuler = (
    <Button type="button" size="sm" variant="ghost" className="bulk-bar-clear"
            onClick={onClear}>
      <X /> Annuler
    </Button>
  )

  const toggle = (name) => setPanel((p) => (p === name ? null : name))
  const run = (action, params) => { onAction(action, params); setPanel(null) }
  // Mise au Froid : le panneau ne se ferme que si le serveur n'a rien refusé.
  const mettreAuFroid = async () => {
    setRefusFroid([])
    const refus = await onAction('set_stage', { stage, parc_raison: parcRaison })
    if (refus?.length) setRefusFroid(refus)
    else setPanel((p) => (p === 'stage' ? null : p))
  }

  return (
    <div className="bulk-bar" role="region" aria-label="Actions en masse">
      <div className="bulk-bar-count">
        <strong>{count}</strong> sélectionné{count > 1 ? 's' : ''}
        {nonAffiches > 0 && `, dont ${nonAffiches} non affiché${nonAffiches > 1 ? 's' : ''}`}
      </div>
      {isMobile && annuler}

      {/* VX20 — « soupe d'actions » réduite : Responsable/Étape/Archiver/
          Export restent des boutons directs (les plus fréquents) ; le reste
          (Canal, Priorité, Tag, Relance, Planifier activité, Perdu,
          Restaurer, Supprimer) vit dans un seul menu « Plus ». */}
      <div className="bulk-bar-actions">
        {canReassign && <Button type="button" size="sm" variant="outline"
                onClick={() => toggle('reassign')} disabled={busy}>
          Responsable
        </Button>}
        {canWrite && <Button type="button" size="sm" variant="outline"
                onClick={() => toggle('stage')} disabled={busy}>
          Étape
        </Button>}
        {canWrite && <Button type="button" size="sm" variant="outline"
                onClick={() => run('archive')} disabled={busy}>
          Archiver
        </Button>}
        {canExport && !isMobile && <Button type="button" size="sm" variant="outline"
                onClick={onExport} disabled={busy}>
          <Download /> Exporter Excel
        </Button>}
        {(canWrite || canDelete || (isMobile && canExport)) && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={busy}
                    aria-label="Plus d'actions en masse">
              <MoreHorizontal className="size-4" aria-hidden="true" />
              {!isMobile && 'Plus'}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="bulk-menu">
            {isMobile && canExport && (
              <DropdownMenuItem onSelect={onExport}>
                Exporter Excel
              </DropdownMenuItem>
            )}
            {canWrite && <>
            <DropdownMenuItem onSelect={() => toggle('canal')}>
              Canal
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle('priorite')}>
              Priorité
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle('tag')}>
              Tag
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle('relance')}>
              Relance
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle('activity')}>
              Planifier activité
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle('perdu')}>
              Perdu
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toggle('whatsapp')}>
              WhatsApp en masse
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!hasArchivedSelected}
              title={hasArchivedSelected ? undefined : 'Aucun lead archivé sélectionné'}
              onSelect={() => run('unarchive')}
            >
              Restaurer
            </DropdownMenuItem></>}
            {canDelete && (
              <DropdownMenuItem
                destructive
                onSelect={() => setConfirmBulkDelete(true)}
              >
                Supprimer
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>}
        {!isMobile && annuler}
      </div>

      {panel === 'reassign' && (
        <div className="bulk-panel">
          <Select
            value={owner || NO_OWNER}
            onValueChange={(v) => setOwner(v === NO_OWNER ? '' : v)}
          >
            <SelectTrigger className="bulk-field"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_OWNER}>Aucun responsable</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>{u.username}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm"
                  onClick={() => run('reassign', { owner: owner || null })}>
            Appliquer
          </Button>
        </div>
      )}

      {panel === 'stage' && (
        <div className="bulk-panel">
          <Select value={stage} onValueChange={(v) => { setStage(v); setRefusFroid([]) }}>
            <SelectTrigger className="bulk-field"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PIPELINE_STAGES.map((s) => (
                <SelectItem key={s} value={s}>{STAGE_LABELS[s] ?? s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {versFroid && (
            <Select value={parcRaison}
                    onValueChange={(v) => { setParcRaison(v); setRefusFroid([]) }}>
              <SelectTrigger className="bulk-field" aria-label="Raison de mise au Froid"
                             aria-invalid={refusFroid.length ? true : undefined}
                             aria-describedby={refusFroid.length ? 'bulk-refus-froid' : undefined}>
                <SelectValue placeholder="Raison…" />
              </SelectTrigger>
              <SelectContent>
                {RAISONS_PROPOSEES.map(([code, libelle]) => (
                  <SelectItem key={code} value={code}>{libelle}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button type="button" size="sm" disabled={versFroid && (!parcRaison || busy)}
                  onClick={() => (versFroid ? mettreAuFroid() : run('set_stage', { stage }))}>
            Appliquer
          </Button>
          <span className="bulk-hint">
            Ne recule jamais une étape ; ignore les leads Perdu.
          </span>
          {versFroid && refusFroid.length > 0 && (
            <div id="bulk-refus-froid" className="form-error" role="alert">
              {refusFroid.map((texte) => <p key={texte}>{texte}</p>)}
            </div>
          )}
        </div>
      )}

      {panel === 'canal' && (
        <div className="bulk-panel">
          <Select value={canal} onValueChange={setCanal}>
            <SelectTrigger className="bulk-field"><SelectValue /></SelectTrigger>
            <SelectContent>
              {canaux.map(({ value, label }) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm"
                  onClick={() => run('set_canal', { canal })}>
            Appliquer
          </Button>
        </div>
      )}

      {panel === 'priorite' && (
        <div className="bulk-panel">
          <Select value={priorite} onValueChange={setPriorite}>
            <SelectTrigger className="bulk-field"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(PRIORITE_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm"
                  onClick={() => run('set_priorite', { priorite })}>
            Appliquer
          </Button>
        </div>
      )}

      {panel === 'tag' && (
        <div className="bulk-panel">
          <Input className="bulk-field" placeholder="Étiquette"
                 value={tag} onChange={(e) => setTag(e.target.value)} />
          <Button type="button" size="sm"
                  disabled={!tag.trim()}
                  onClick={() => run('add_tag', { tag: tag.trim() })}>
            Ajouter
          </Button>
          <Button type="button" size="sm" variant="outline"
                  disabled={!tag.trim()}
                  onClick={() => run('remove_tag', { tag: tag.trim() })}>
            Retirer
          </Button>
        </div>
      )}

      {panel === 'relance' && (
        <div className="bulk-panel">
          <Input type="date" className="bulk-field"
                 value={relance} onChange={(e) => setRelance(e.target.value)} />
          <Button type="button" size="sm"
                  disabled={!relance}
                  onClick={() => run('set_relance', { relance_date: relance })}>
            Définir
          </Button>
          <Button type="button" size="sm" variant="outline"
                  onClick={() => run('clear_relance')}>
            Effacer la relance
          </Button>
        </div>
      )}

      {panel === 'activity' && (
        <div className="bulk-panel">
          <Input className="bulk-field" placeholder="Intitulé (ex. Appeler)"
                 value={actSummary} onChange={(e) => setActSummary(e.target.value)} />
          <Input type="date" className="bulk-field"
                 value={actDue} onChange={(e) => setActDue(e.target.value)} />
          <Button type="button" size="sm"
                  disabled={!actSummary.trim() || !actDue}
                  onClick={() => run('plan_activity', {
                    summary: actSummary.trim(), due_date: actDue,
                  })}>
            Planifier
          </Button>
          <span className="bulk-hint">
            Crée une activité ouverte sur chaque lead, assignée à son responsable.
          </span>
        </div>
      )}

      {panel === 'perdu' && (
        <div className="bulk-panel">
          <Input className="bulk-field" placeholder="Motif (optionnel)"
                 value={motif} onChange={(e) => setMotif(e.target.value)} />
          <Button type="button" size="sm"
                  onClick={() => run('set_perdu', { motif: motif.trim() })}>
            Marquer Perdu
          </Button>
          <Button type="button" size="sm" variant="outline"
                  onClick={() => run('unset_perdu')}>
            Annuler Perdu
          </Button>
        </div>
      )}

      {panel === 'whatsapp' && !messageTemplates?.length && (
        <div className="bulk-panel">
          <span className="bulk-hint" role="status">
            <AideModeles lus={Boolean(messageTemplates)} />
          </span>
        </div>
      )}

      {panel === 'whatsapp' && messageTemplates?.length > 0 && (
        <div className="bulk-panel">
          <Select value={waTemplateId} onValueChange={setWaTemplateId}>
            <SelectTrigger className="bulk-field"><SelectValue placeholder="Modèle" /></SelectTrigger>
            <SelectContent>
              {messageTemplates.map((t) => (
                <SelectItem key={t.id} value={String(t.id)}>{t.nom}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm"
                  disabled={!waTemplateId}
                  onClick={() => run('prepare_whatsapp', { template_id: waTemplateId })}>
            Préparer les liens
          </Button>
          <span className="bulk-hint">
            Ouvre une file de liens wa.me pré-remplis — aucun envoi automatique.
          </span>
        </div>
      )}

      <BulkDestructiveConfirm
        open={confirmBulkDelete}
        onOpenChange={setConfirmBulkDelete}
        count={count}
        itemLabel={count > 1 ? 'leads' : 'lead'}
        title={`Supprimer ${count} lead${count > 1 ? 's' : ''} ?`}
        description={
          'Ils iront à la corbeille (restaurables 30 min). Les leads avec des '
          + 'devis liés seront ignorés.'
        }
        confirmLabel="Supprimer"
        loading={busy}
        onConfirm={() => { setConfirmBulkDelete(false); run('delete') }}
      />
    </div>
  )
}
