import { XCircle } from 'lucide-react'
import { Button, EmptyState, Textarea } from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'

/* Pièces partagées par les onglets de la boîte d'approbations. */

export function EchecChargement({ titre, onReessayer, ...props }) {
  return (
    <EmptyState
      icon={XCircle}
      tone="error"
      title={titre}
      description="Le serveur n’a pas répondu."
      action={<Button type="button" variant="outline" onClick={onReessayer}>Réessayer</Button>}
      {...props}
    />
  )
}

// APAR41 — dialogue MAISON de saisie d'un motif OBLIGATOIRE (refus unitaire,
// demande de complément) : remplace `window.prompt`. Le bouton de
// confirmation reste inerte tant que le motif est vide ; Annuler n'envoie rien.
export function MotifDialog({ etat, onChange, onAnnuler, onConfirmer, submitting }) {
  if (!etat) return null
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => { if (!o) onAnnuler() }}
      title={etat.titre}
      description={etat.aide || 'Le motif est obligatoire : il est transmis tel quel au demandeur.'}
      footer={(
        <>
          <Button variant="ghost" onClick={onAnnuler} disabled={submitting}>
            Annuler
          </Button>
          <Button variant={etat.destructive ? 'destructive' : 'default'}
                  onClick={onConfirmer}
                  disabled={submitting || !etat.motif.trim()}>
            {etat.bouton}
          </Button>
        </>
      )}
    >
      <Textarea
        aria-label={etat.libelle}
        value={etat.motif}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
      />
    </ResponsiveDialog>
  )
}
