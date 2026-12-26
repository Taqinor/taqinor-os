// « Signé sur papier » : le client a signé la version imprimée. On note son nom
// et la date. Corps envoyé = `corps_marquer_signe` du contrat :
// { signataire_nom, signe_le, version }.
import { useState } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  Button, Input, Label,
} from '../../../ui'
import documentsApi from '../../../api/documentsApi'
import useActeContenu from './useActeContenu'
import PiedDialogue from './PiedDialogue'
import { useSoumission } from './useSoumission'
import { annoncerGeste, dateLisible, signataireParDefaut } from './outils'

// Jour LOCAL (celui que l'agent lit sur son calendrier), « AAAA-MM-JJ ».
function jourLocal(d = new Date()) {
  const deux = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

export default function SignaturePapierDialog({ open, onOpenChange, acte, onDone, onConflit, onPerte }) {
  const { acte: detail } = useActeContenu(acte?.id, open)
  const [nomSaisi, setNomSaisi] = useState(null)
  const [date, setDate] = useState(() => jourLocal())
  const { occupe, erreur, soumettre } = useSoumission({ surConflit: onConflit, relire: onPerte })

  // ACTR45 — la date vit entre le jour d'émission de l'acte et aujourd'hui :
  // une faute d'année avancerait le départ des garanties imprimé.
  const min = acte?.emis_le ? jourLocal(new Date(acte.emis_le)) : undefined
  const max = jourLocal()
  const avantEmission = !!min && !!date && date < min
  const horsBornes = avantEmission || (!!date && date > max)

  const nom = nomSaisi ?? signataireParDefaut(detail?.contenu?.client)

  const enregistrer = async () => {
    const data = await soumettre(() => documentsApi.marquerActeSigne(acte.id, {
      signataire_nom: nom.trim(),
      signe_le: date,
      // Version de la LIGNE montrée à l’agent, jamais celle du détail relu ici (ACTR30).
      version: acte.version,
    }))
    if (data) {
      annoncerGeste(data, 'Acte marqué signé sur papier.')
      onDone?.()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-label="Signature sur papier" className="contrats-dialogue">
        <DialogHeader>
          <DialogTitle>« {acte?.titre} » signé sur papier</DialogTitle>
          <DialogDescription>
            Indiquez qui a signé et quel jour. Une fois marqué signé, l’acte ne se rouvre plus,
            sauf par le Directeur : gardez l’exemplaire papier signé.
          </DialogDescription>
        </DialogHeader>

        <div className="contrats-champ">
          <Label htmlFor="contrats-pap-nom">Nom du signataire</Label>
          <Input id="contrats-pap-nom" value={nom} onChange={(e) => setNomSaisi(e.target.value)} />
        </div>
        <div className="contrats-champ">
          <Label htmlFor="contrats-pap-date">Date de signature</Label>
          <Input id="contrats-pap-date" type="date" min={min} max={max} value={date} onChange={(e) => setDate(e.target.value)} />
          {avantEmission && (
            <p className="contrats-acte__erreur" role="alert">
              La date ne peut pas précéder l’émission ({dateLisible(min)}).
            </p>
          )}
        </div>

        <PiedDialogue erreur={erreur} annuler={() => onOpenChange(false)}>
          <Button
            className="contrats-acte__bouton"
            disabled={occupe || !nom.trim() || !date || horsBornes}
            onClick={enregistrer}
          >
            Marquer signé
          </Button>
        </PiedDialogue>
      </DialogContent>
    </Dialog>
  )
}
