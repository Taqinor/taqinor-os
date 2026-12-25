import { Button } from '../../ui'
import installationsApi from '../../api/installationsApi'
import { useEstDirecteur } from '../../hooks/useHasPermission'
import { useSuppressionDirecteur } from '../../hooks/useSuppressionDirecteur'
import { useConfirmDialog } from '../../ui/confirm'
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
   engagés) est dit ici, par la phrase du serveur ; un « Annuler » dans le
   dialogue du passe-outre ne dit rien de plus. */

// Étapes où la suppression est permise à l'équipe (miroir AUD304 côté serveur :
// `views/installation.py::_STATUTS_SUPPRESSION_AUTORISEE`) — n'ouvre ni ne ferme
// rien : elle choisit seulement s'il faut confirmer ici ou laisser le serveur demander.
// APOD13 — exportée : comparée au contrat partagé `chantier_suppression_etapes.json`.
// eslint-disable-next-line react-refresh/only-export-components
export const ETAPES_SANS_GEL = ['signe', 'materiel_commande', 'planifie']

export default function SupprimerChantierDirecteur({ installation, onDeleted }) {
  const estDirecteur = useEstDirecteur()
  const { confirm } = useConfirmDialog()
  const { busy, supprimer: lancer } = useSuppressionDirecteur()
  if (!estDirecteur) return null

  const supprimer = async () => {
    const gele = !ETAPES_SANS_GEL.includes(canonicalStatus(installation.statut))
    if (!gele && !(await confirm({
      title: `Supprimer définitivement le chantier ${installation.reference} ?`,
      description: 'Ses interventions, jalons et documents sont supprimés avec lui.',
      confirmLabel: 'Supprimer',
    }))) return
    await lancer(
      () => installationsApi.deleteInstallation(installation.id, { suppressErrorToast: true }),
      `Chantier ${installation.reference} supprimé.`, onDeleted)
  }

  return (
    // Passe 2 bureau (G2) : geste rare et dangereux, jamais le bouton le plus fort du pied
    // collant — contour neutre, mot en rouge ; la confirmation porte le rouge plein.
    <Button variant="outline" className="text-destructive hover:text-destructive" loading={busy} onClick={supprimer}>
      Supprimer le chantier
    </Button>
  )
}
