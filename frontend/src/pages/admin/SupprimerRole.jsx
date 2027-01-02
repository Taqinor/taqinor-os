import { useRef, useState } from 'react'
import api from '../../api/axios'
import rolesApi from '../../api/rolesApi'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { frenchError } from '../../lib/frenchError'
import { resilientMutation } from '../../lib/resilientMutation'
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader,
  AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
  Button, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { toast } from '../../ui/confirm'
import { enListe } from './droitsParDomaine'
import EcartDeDroits from './EcartDeDroits'
import { roleReserve, SUFFIXE_RESERVE } from './roleReserveDirecteur'
import { nomDuRole } from '../../lib/nomDuRole'

const nomDe = (u) => u.nom ?? u.username
const nombre = (r) => r.permissions?.length ?? 0

/** Un rôle que personne ne porte : une question, puis la suppression. */
function SansPersonne({ role, onFermer, onSupprime }) {
  const [ouvert, setOuvert] = useState(true)
  // Confirmer ferme aussi la boîte : tant que le serveur n'a pas répondu, ce n'est pas un abandon.
  const enCours = useRef(false)
  const supprimer = async () => {
    enCours.current = true
    try {
      await rolesApi.deleteRole(role.id)
      await onSupprime()
    } catch (err) {
      // Le message global (api/axios) dit déjà le refus servi ; seul le 404, qu'il tait, est dit ici.
      if (err?.response?.status === 404) toast.error('Impossible de supprimer ce rôle.')
      onFermer()
    }
  }
  return (
    <AlertDialog open={ouvert} onOpenChange={(o) => { if (!o) { setOuvert(false); if (!enCours.current) onFermer() } }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer ce rôle ?</AlertDialogTitle>
          <AlertDialogDescription>Le rôle « {nomDuRole(role.nom)} » sera définitivement supprimé.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Garder ce rôle</AlertDialogCancel>
          <AlertDialogAction onClick={supprimer}>Supprimer</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** TR-51 — un rôle porté : les noms, le rôle qui le remplace, ce qu'ils y gagnent et perdent. */
function AvecPersonnes({ role, roles, onFermer, onSupprime }) {
  const estDirecteur = useEstDirecteur()
  const [restants, setRestants] = useState(role.users)
  const [cible, setCible] = useState(null)
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const remplacant = roles.find((r) => r.id === cible)
  // VX234 — du rôle le moins large au plus large : un clic hâtif ne donne pas tous les droits.
  const choix = roles.filter((r) => r.id !== role.id && !r.nom.startsWith('Portail'))
    .sort((a, b) => nombre(a) - nombre(b))

  // VX117 — le rôle n'est supprimé que si tout le monde a changé ; une relance ne reprend que les échecs.
  const remplacer = async () => {
    setEnvoi(true)
    setErreur(null)
    const { failed } = await resilientMutation(restants, (u) =>
      api.patch(`/users/${u.id}/`, { role: cible }, { suppressErrorToast: true }))
    setRestants(failed.map((f) => f.item))
    if (failed.length > 0) {
      setErreur(`N'ont pas changé de rôle : ${enListe(failed.map((f) => nomDe(f.item)))}. `
        + `${frenchError(failed[0].error, 'Réessayez.')} Le rôle « ${nomDuRole(role.nom)} » reste en place.`)
      setEnvoi(false)
      return
    }
    try {
      await rolesApi.deleteRole(role.id)
      await onSupprime()
    } catch (err) {
      setErreur(frenchError(err, `Ces personnes ont changé de rôle, mais « ${nomDuRole(role.nom)} » n'a pas pu être supprimé.`))
      setEnvoi(false)
    }
  }

  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o && !envoi) onFermer() }}
      title={`Supprimer le rôle « ${nomDuRole(role.nom)} »`} className="max-w-lg">
      <div className="flex flex-col gap-4">
        {restants.length > 0 && (
          <p className="text-sm text-foreground">
            {enListe(restants.map(nomDe))} {restants.length > 1 ? 'portent' : 'porte'} ce rôle. Choisissez celui qui le remplace.
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="role-remplacant">Rôle de remplacement</Label>
          <Select value={cible ? String(cible) : undefined} onValueChange={(v) => setCible(Number(v))}>
            <SelectTrigger id="role-remplacant"><SelectValue placeholder="Choisir un rôle" /></SelectTrigger>
            <SelectContent>
              {choix.map((r) => (
                <SelectItem key={r.id} value={String(r.id)} disabled={roleReserve(r, estDirecteur)}>
                  {nomDuRole(r.nom)}{nombre(r) > nombre(role) && ' (plus large)'}{roleReserve(r, estDirecteur) && SUFFIXE_RESERVE}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {remplacant && (
          <div role="status" className="rounded-lg border border-border bg-muted/50 p-3">
            <EcartDeDroits avant={role.permissions} apres={remplacant.permissions} />
          </div>
        )}
        {erreur && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{erreur}</p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" disabled={envoi} onClick={onFermer}>Annuler</Button>
          <Button type="button" variant="destructive" loading={envoi} disabled={!cible} onClick={remplacer}>
            Donner ce rôle et supprimer
          </Button>
        </div>
      </div>
    </ResponsiveDialog>
  )
}

export default function SupprimerRole({ role, ...suite }) {
  return role.users?.length > 0 ? <AvecPersonnes role={role} {...suite} /> : <SansPersonne role={role} {...suite} />
}
