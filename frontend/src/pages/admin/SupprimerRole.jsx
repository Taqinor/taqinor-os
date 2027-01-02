import { useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import api from '../../api/axios'
import rolesApi from '../../api/rolesApi'
import { resilientMutation } from '../../lib/resilientMutation'
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
  Badge, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { toast } from '../../ui/confirm'

// Le message global (api/axios) dit déjà le refus servi ; seul le 404, qu'il
// tait, est dit ici : jamais deux messages pour une erreur, et la liste reste.
const signaler404 = (e) => {
  if (e?.response?.status === 404) toast.error('Impossible de supprimer ce rôle.')
}

/** Supprimer `role` : la question, puis le rôle de remplacement si des personnes le portent. */
export default function SupprimerRole({ role: aSupprimer, roles, onFermer, onSupprime }) {
  const [pendingDelete, setPendingDelete] = useState(aSupprimer)
  const [reassign, setReassign] = useState(null) // { role, target }
  const [reassignError, setReassignError] = useState(null)
  // Confirmer ferme aussi la boîte : tant que le serveur n'a pas répondu, ce n'est pas un abandon.
  const enCours = useRef(false)
  const fermeture = (fermer) => (o) => {
    if (o) return
    if (enCours.current) fermer(null)
    else onFermer()
  }

  const handleDelete = async (role) => {
    enCours.current = true
    try {
      await rolesApi.deleteRole(role.id)
      await onSupprime()
    } catch (err) {
      // Suppression bloquée car des utilisateurs y sont assignés → proposer la
      // réassignation dans le même dialogue (perform_destroy → PermissionDenied).
      // ERR101 — On se base sur users_count seul : le sérialiseur de liste peut
      // omettre le tableau `users` imbriqué, mais le dialogue doit quand même
      // s'ouvrir dès qu'il y a au moins un utilisateur.
      enCours.current = false
      if (role.users_count > 0 && err.response?.data?.code !== 'role_plus_large') {
        setReassignError(null)
        setReassign({ role, target: '' })
      } else {
        signaler404(err)
        onFermer()
      }
    }
  }

  // Réassigne tous les utilisateurs du rôle bloqué vers `target`, puis supprime.
  // VX117 — allSettled + rapport nominatif : le rôle n'est JAMAIS supprimé
  // tant qu'un utilisateur n'est pas migré, et une relance ne retente QUE les
  // utilisateurs en échec (jamais un re-PATCH des déjà-migrés).
  const handleReassignAndDelete = async () => {
    const { role, target } = reassign
    if (!target) return
    enCours.current = true
    setReassignError(null)
    const { succeeded, failed } = await resilientMutation(role.users || [], (u) =>
      api.patch(`/users/${u.id}/`, { role: Number(target) }))
    if (failed.length > 0) {
      enCours.current = false
      const noms = failed.map(f => f.item.username || `#${f.item.id}`).join(', ')
      setReassign({
        role: { ...role, users: failed.map(f => f.item), users_count: failed.length },
        target,
      })
      setReassignError(
        `${succeeded.length} utilisateur(s) réassigné(s). Échec pour : ${noms}. `
        + 'Rôle non supprimé — corrigez puis réessayez (seuls les échecs seront retentés).')
      return
    }
    try {
      await rolesApi.deleteRole(role.id)
      await onSupprime()
    } catch (err) {
      enCours.current = false
      setReassign({ role, target })
      setReassignError(err.response?.data?.detail
        || 'Utilisateurs réassignés, mais suppression du rôle impossible.')
    }
  }

  return (
    <>
      {/* ── Dialogue de suppression (contrôlé par état — VX152, déclenché
          depuis rowActions du DataTable) ── */}
      <AlertDialog open={!!pendingDelete} onOpenChange={fermeture(setPendingDelete)}>
        {pendingDelete && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer ce rôle ?</AlertDialogTitle>
              <AlertDialogDescription>
                {pendingDelete.users_count > 0
                  ? `Le rôle « ${pendingDelete.nom} » est porté par ${pendingDelete.users_count} utilisateur(s). `
                    + 'Vous devrez les réassigner avant la suppression.'
                  : `Le rôle « ${pendingDelete.nom} » sera définitivement supprimé.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={() => handleDelete(pendingDelete)}>
                Supprimer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>

      {/* ── Dialogue de réassignation (suppression bloquée) ── */}
      <AlertDialog open={!!reassign} onOpenChange={fermeture(setReassign)}>
        {reassign && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Réassigner avant de supprimer</AlertDialogTitle>
              <AlertDialogDescription>
                Le rôle « {reassign.role.nom} » est assigné à {reassign.role.users_count} utilisateur(s).
                Choisissez un rôle de remplacement pour les réassigner, puis le rôle sera supprimé.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-2">
              <Label htmlFor="reassign-target" className="flex items-center gap-1.5">
                <Lock className="size-3.5" aria-hidden="true" /> Nouveau rôle
              </Label>
              <Select
                value={reassign.target ? String(reassign.target) : undefined}
                onValueChange={v => setReassign(s => ({ ...s, target: Number(v) }))}
              >
                <SelectTrigger id="reassign-target">
                  <SelectValue placeholder="Choisir un rôle…" />
                </SelectTrigger>
                <SelectContent>
                  {/* VX234 — trié par nombre de permissions CROISSANT : un clic
                      hâtif tombe d'abord sur les rôles les moins larges plutôt
                      que sur « Administrateur » en tête de liste alphabétique. */}
                  {roles
                    .filter(r => r.id !== reassign.role.id)
                    .slice()
                    .sort((a, b) => (a.permissions?.length ?? 0) - (b.permissions?.length ?? 0))
                    .map(r => {
                      const wider = (r.permissions?.length ?? 0) > (reassign.role.permissions?.length ?? 0)
                      return (
                        <SelectItem key={r.id} value={String(r.id)}>
                          {r.nom} {r.est_systeme ? '(Système)' : '(Personnalisé)'}
                          {' '}({r.permissions?.length ?? 0} permission{(r.permissions?.length ?? 0) !== 1 ? 's' : ''})
                          {wider ? ' ⚠ plus large' : ''}
                        </SelectItem>
                      )
                    })}
                </SelectContent>
              </Select>
              {reassign.target && (() => {
                const targetRole = roles.find(r => r.id === reassign.target)
                const wider = targetRole
                  && (targetRole.permissions?.length ?? 0) > (reassign.role.permissions?.length ?? 0)
                return wider ? (
                  <Badge tone="warning">⚠ plus large que « {reassign.role.nom} »</Badge>
                ) : null
              })()}
              <p className="text-xs text-muted-foreground">
                Utilisateurs concernés :{' '}
                {(reassign.role.users || []).map(u => u.username).join(', ') || '—'}
              </p>
              {/* VX117 — rapport nominatif, DANS le dialogue. */}
              {reassignError && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                  {reassignError}
                </p>
              )}
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction
                disabled={!reassign.target}
                onClick={handleReassignAndDelete}
              >
                Réassigner et supprimer
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  )
}
