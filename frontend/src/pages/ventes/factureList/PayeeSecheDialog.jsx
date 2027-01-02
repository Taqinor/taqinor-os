// EZ13 — le marquage sec « payée » explique CE QU'ON PERD et renvoie vers
// « Encaisser », qui garde le mode, la date et la référence.
import { useState } from 'react'
import { FormField, Input } from '../../../ui'
import { ConfirmDialog } from '../../../ui/ConfirmDialog'
import { marquerPayeeFacture } from '../../../features/ventes/store/ventesSlice'

export default function PayeeSecheDialog({ gestes }) {
  const { payeeSecheTarget, setPayeeSecheTarget, payeeSecheMotif, setPayeeSecheMotif, doAction } = gestes
  const [erreur, setErreur] = useState('')
  const fermer = () => { setPayeeSecheTarget(null); setPayeeSecheMotif(''); setErreur('') }
  const marquer = async () => {
    // AERR20 — la boîte reste ouverte, motif gardé, tant que le marquage n'a pas réussi.
    const motif = payeeSecheMotif.trim()
    if (!motif) { setErreur('Motif obligatoire : dites pourquoi cette facture est soldée sans encaissement.'); return }
    if (payeeSecheTarget && await doAction(marquerPayeeFacture, { id: payeeSecheTarget.id, motif })) fermer()
  }
  return (
    <ConfirmDialog
      open={!!payeeSecheTarget}
      onOpenChange={(o) => { if (!o) fermer() }}
      severity="medium"
      title={`Marquer ${payeeSecheTarget?.reference ?? ''} payée sans détail ?`}
      description="Le MODE de règlement, la DATE et la RÉFÉRENCE ne seront pas enregistrés : la facture passera à « payée » sans trace d'encaissement. Préférez « Encaisser » si vous avez ces informations."
      confirmLabel="Marquer payée quand même"
      onConfirm={marquer}
    >
      {/* AUD124 — sans motif, une créance disparaissait de la balance âgée sans trace. */}
      <FormField label="Motif (obligatoire)" htmlFor="motif-payee-seche" error={erreur}>
        <Input id="motif-payee-seche" value={payeeSecheMotif} invalid={!!erreur}
          onChange={(e) => { setPayeeSecheMotif(e.target.value); setErreur('') }}
          placeholder="Ex. : virement encaissé hors ERP, constaté au relevé" />
      </FormField>
    </ConfirmDialog>
  )
}
