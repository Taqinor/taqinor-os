// N91/F21/VX119 — bandeau discret d'état de la synchro terrain hors-ligne.
//
// Affiché en tête du volet de capture d'une intervention : indique si on est
// hors ligne, combien d'actions attendent d'être synchronisées, et — SIGNAL
// DISTINCT — combien ont été REJETÉES par le serveur (message + détail par
// op, jamais une disparition silencieuse ; une signature client capturée
// hors-ligne doit rester visible tant qu'elle n'est pas résolue). Bouton
// « Synchroniser » pour forcer le flush. Reste silencieux (rien affiché)
// quand on est en ligne, la file vide et aucune erreur — zéro bruit visuel
// dans le cas nominal.
import { useState } from 'react'
import { CloudOff, RefreshCw, AlertTriangle } from 'lucide-react'
import { Button, Badge } from '../../../ui'
import { useFieldOutbox } from './useFieldOutbox'
import { BINARY_OPS, FIELD_OPS, fieldOutbox, remettreRefus } from './fieldOutbox'
import { estConflit } from './outbox'

// Ce qu'un technicien lit d'un envoi refusé, plutôt que son code.
const NOMS = {
  [BINARY_OPS.PHOTO_INTERVENTION]: 'Photo', [BINARY_OPS.CHOIX_PHOTOS_CLIENT]: 'Photos pour le client',
  [BINARY_OPS.MOT_POUR_DEMAIN]: 'Mot pour demain',
  [FIELD_OPS.DEPART_DEPOT]: 'Départ du dépôt', [FIELD_OPS.CHECKIN]: 'Arrivée sur site', [FIELD_OPS.RETOUR]: 'Retour au dépôt',
  [FIELD_OPS.SERIAL]: 'Numéro de série', [FIELD_OPS.CONSOMMATION_LIGNE]: 'Matériel utilisé', [FIELD_OPS.RESERVE]: 'Réserve',
  [FIELD_OPS.COCHER_SAFETY]: 'Consigne de sécurité', [FIELD_OPS.COCHER_CHECKLIST]: 'Case de la check-list',
  [FIELD_OPS.SIGNER_CLIENT]: 'Signature du client', [FIELD_OPS.COCHER_MATERIEL]: 'Matériel à charger', [FIELD_OPS.COCHER_OUTIL]: 'Outil à charger',
  [FIELD_OPS.CONFIRMER_CHARGE]: '« Tout est chargé »', [FIELD_OPS.SIGNER_SAFETY]: 'Signature des consignes',
}
const accord = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** `detailOuvert` : les motifs de refus se lisent sans appui de plus. */
export default function OfflineSyncIndicator({ detailOuvert = false } = {}) {
  const {
    online, pending, pendingPhotos, failed, flushing, flush, discard,
    persistentPhotos,
  } = useFieldOutbox()
  const [showFailed, setShowFailed] = useState(detailOuvert)
  const hasFailed = failed.length > 0
  // EZ8 — le badge reste visible TANT QU'une photo attend : une photo en file
  // est un travail non remis, jamais un état silencieux.
  if (online && pending === 0 && pendingPhotos === 0 && !hasFailed) return null
  const enAttente = pending + pendingPhotos
  return (
    <div className="mt-2 flex flex-col gap-2 rounded border border-border bg-muted/40 p-2 text-[12px]"
      data-testid="offline-sync-indicator">
      <div className="flex items-center gap-2">
        {!online && <CloudOff className="size-4 text-amber-600" aria-hidden="true" />}
        {hasFailed && <AlertTriangle className="size-4 text-destructive" aria-hidden="true" />}
        <span className="flex-1">
          {!online ? 'Hors ligne — ' : ''}
          {hasFailed
            ? (
              <button
                type="button"
                className="underline decoration-dotted underline-offset-2"
                onClick={() => setShowFailed((v) => !v)}
              >
                {accord(failed.length, 'action')} en échec — voir détail
              </button>
            )
            : enAttente > 0
              ? (
                <>
                  {pending > 0 && <>{accord(pending, 'action')} en attente de synchro</>}
                  {pending > 0 && pendingPhotos > 0 && ' · '}
                  {pendingPhotos > 0 && (
                    <span data-testid="offline-photos-pending">
                      {accord(pendingPhotos, 'photo')} en attente d’envoi
                    </span>
                  )}
                </>
              )
              : 'rien en attente d’envoi.'}
        </span>
        {hasFailed && <Badge tone="danger">{failed.length}</Badge>}
        {enAttente > 0 && !hasFailed && <Badge tone="warning">{enAttente}</Badge>}
        {(enAttente > 0 || hasFailed) && online && (
          <Button size="sm" variant="outline" disabled={flushing}
            onClick={async () => { if (hasFailed) await remettreRefus(); await flush() }}>
            <RefreshCw className={`size-4${flushing ? ' animate-spin' : ''}`} aria-hidden="true" />
            Synchroniser
          </Button>
        )}
      </div>
      {/* EZ8 — honnêteté du stockage : la file n'est pas un coffre-fort. */}
      {pendingPhotos > 0 && (
        <p className="text-[11px] text-muted-foreground">
          {persistentPhotos
            ? 'Les photos en attente sont gardées sur l’appareil. Sur iPhone, '
              + 'Safari peut les effacer après ~7 jours sans ouvrir l’app : '
              + 'synchronisez dès que le réseau revient.'
            : 'Stockage persistant indisponible sur ce navigateur : les photos '
              + 'en attente seront perdues si vous fermez l’onglet.'}
        </p>
      )}
      {hasFailed && showFailed && (
        <ul className="flex flex-col gap-1 border-t border-border pt-2">
          {failed.map((op) => (
            <li key={op.client_op_id} className="flex items-center justify-between gap-2">
              <span className="flex-1 text-destructive">
                {op.libelle ?? NOMS[op.op_type] ?? op.op_type} — {op.serverError}
                {op.attempts > 1 ? ` (${op.attempts} tentatives)` : ''}
              </span>
              {/* ACHT33 — une op en conflit se REJOUE (le terminal écrase la
                  valeur serveur) ou s'abandonne ; jamais perdue en silence. */}
              {estConflit(op) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await fieldOutbox.rejouer(op.client_op_id)
                    await flush()
                  }}
                >
                  Rejouer
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => discard(op.client_op_id)}
              >
                Abandonner
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
