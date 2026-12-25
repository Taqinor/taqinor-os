import installationsApi from '../../../api/installationsApi'
import { useEstDirecteur } from '../../../hooks/useHasPermission'
import { useSuppressionDirecteur } from '../../../hooks/useSuppressionDirecteur'
import { Button } from '../../../ui'
import { useConfirmDialog } from '../../../ui/confirm'
import { nommerIntervention, poseAVenir } from './interventions'

/* Gestes d'une ligne d'intervention. « Supprimer » est offert au SEUL Directeur
   (règle du 03/12/2026), à tout état. La confirmation nomme l'intervention ; si
   elle est signée ou validée, le serveur répond par un refus marqué et le dialogue
   COMMUN « Passer outre » demande le motif : jamais réécrit ici. */
export default function GestesIntervention({ iv, peutRedater, peutAnnuler, onEditer, onAnnuler, onSupprimee }) {
  const estDirecteur = useEstDirecteur()
  const { confirm } = useConfirmDialog()
  const { busy, supprimer: lancer } = useSuppressionDirecteur()
  const supprimer = async () => {
    const nom = nommerIntervention(iv)
    if (!(await confirm({
      title: 'Supprimer définitivement cette intervention ?',
      description: `${nom}. ${poseAVenir(iv) ? 'Attention, cette pose est encore à venir. ' : ''}`
        + 'Elle ne pourra pas être récupérée ; la suppression sera notée dans le fil du chantier.',
      confirmLabel: 'Supprimer',
      cancelLabel: 'Garder',
      destructive: true,
    }))) return
    await lancer(() => installationsApi.supprimerIntervention(iv.id), `Intervention supprimée : ${nom}.`, onSupprimee)
  }
  return (
    <span className="flex gap-1">
      {peutRedater && <Button size="sm" variant="outline" onClick={onEditer}>Éditer</Button>}
      {!iv.annulee && peutAnnuler && <Button size="sm" variant="ghost" onClick={onAnnuler}>Annuler l&apos;intervention</Button>}
      {estDirecteur && <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" loading={busy} onClick={supprimer}>Supprimer</Button>}
    </span>
  )
}
