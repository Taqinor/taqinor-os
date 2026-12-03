import { useState } from 'react'
import { Button } from '../../ui'
import installationsApi from '../../api/installationsApi'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { toast, useConfirmDialog } from '../../ui/confirm'
import { canonicalStatus } from '../../features/installations/statuses'

/* Le directeur peut tout (règle fondateur du 03/12/2026) — « Supprimer le
   chantier », offert au SEUL Directeur, à toute étape. L'équipe ne voit rien
   de plus qu'avant (aucun geste de suppression n'existait sur la fiche).

   En deçà de « Planifié », la suppression est permise : confirmation
   ordinaire d'une suppression. Au-delà, la requête part sans question
   préalable : le serveur répond par un refus marqué `passe_outre`, et le
   dialogue COMMUN (intercepteur de `api/axios.js`) relit le refus et ce qui
   disparaît avec le chantier avant « Passer outre » — jamais réécrit ici.
   Un refus non franchissable (matériel sorti, équipements du parc, actes
   engagés) s'affiche par le toast global, comme toute erreur. */

// Étapes où la suppression est permise à l'équipe (miroir AUD304 côté serveur :
// `views/installation.py::_STATUTS_SUPPRESSION_AUTORISEE`) — n'ouvre ni ne ferme
// rien : elle choisit seulement s'il faut confirmer ici ou laisser le serveur demander.
const ETAPES_SANS_GEL = ['signe', 'materiel_commande', 'planifie']

export default function SupprimerChantierDirecteur({ installation, onDeleted }) {
  const estDirecteur = useEstDirecteur()
  const { confirm } = useConfirmDialog()
  const [busy, setBusy] = useState(false)
  if (!estDirecteur) return null

  const supprimer = async () => {
    const gele = !ETAPES_SANS_GEL.includes(canonicalStatus(installation.statut))
    if (!gele && !(await confirm({
      title: `Supprimer définitivement le chantier ${installation.reference} ?`,
      description: 'Ses interventions, jalons et documents sont supprimés avec lui.',
      confirmLabel: 'Supprimer',
    }))) return
    setBusy(true)
    try {
      await installationsApi.deleteInstallation(installation.id)
      toast.success(`Chantier ${installation.reference} supprimé.`)
      onDeleted?.()
    } catch {
      // Refus (ou « Annuler » dans le dialogue du passe-outre) : le toast
      // global l'a déjà dit, ou le Directeur a choisi de ne pas passer outre.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button variant="destructive" loading={busy} onClick={supprimer}>
      Supprimer le chantier
    </Button>
  )
}
