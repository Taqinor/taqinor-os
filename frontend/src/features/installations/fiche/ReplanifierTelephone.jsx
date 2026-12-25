import { useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { errorMessageFrom } from '../../../lib/toast'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input } from '../../../ui'
import { toast } from '../../../ui/confirm'
import { dateLongue } from './dates'

/* « Replanifier la pose » au téléphone, où le dialogue du planning reste fermé :
   le jour seulement, sur la MÊME route (`planifier-pose`, gardes du serveur).
   L'équipe se change au bureau. Un refus est dit tel que le serveur l'écrit. */
export default function ReplanifierTelephone({ id, journee, client, onFermer, onFait }) {
  const [date, setDate] = useState(journee.date_prevue)
  const [refus, setRefus] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const enregistrer = async (e) => {
    e.preventDefault()
    if (!date) { setRefus('Choisissez le jour de la pose.'); return }
    setEnvoi(true)
    setRefus(null)
    try {
      await installationsApi.planifierPose(id, { date_pose_prevue: date })
      toast.success(`Pose planifiée le ${dateLongue(date)}.`)
      onFait()
    } catch (err) {
      setRefus(errorMessageFrom(err, 'La nouvelle date n’a pas été enregistrée. Réessayez.'))
      setEnvoi(false)
    }
  }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onFermer() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Replanifier la pose{client ? ` · ${client}` : ''}</DialogTitle>
          <DialogDescription>Journée à faire : {dateLongue(journee.date_prevue)}. L’équipe ne change pas, et le client n’est pas prévenu automatiquement.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={enregistrer} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">Nouvelle date
            <Input type="date" className="min-h-11" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          {refus && <p role="alert" className="ch-fiche__refus">{refus}</p>}
          <Button type="submit" className="min-h-11" loading={envoi}>Enregistrer la date</Button>
          <Button type="button" className="min-h-11" variant="outline" onClick={onFermer}>Annuler</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
