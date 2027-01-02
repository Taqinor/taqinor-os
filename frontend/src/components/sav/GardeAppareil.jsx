// D19 / XS-F22 — appareil du client emporté puis rendu : jours gardés et deux
// reçus. Le serveur pose qui et quand.
import { useState } from 'react'
import { PackageOpen } from 'lucide-react'
import savApi from '../../api/savApi'
import useResource from '../../hooks/useResource'
import { downloadBlob } from '../../utils/downloadBlob'
import { frError } from '../../pages/sav/ticketsLogique'
import { Button, FormField, Input, Textarea } from '../../ui'
import { SectionRepliee } from './SectionRepliee'

const VIDE = { designation: '', serie: '', etat: '', retour: '' }
const jourCourt = (iso) => new Date(iso).toLocaleDateString('fr-FR')
const duree = (jours) => (jours === 0 ? 'depuis aujourd\'hui' : `depuis ${jours} jour${jours > 1 ? 's' : ''}`)
const garde = (jours) => (jours === 0 ? 'Rendu le jour même' : `Gardé ${jours} jour${jours > 1 ? 's' : ''}`)

function Garde({ ligne, recu }) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border p-3 text-sm">
      <span className="font-medium">
        {ligne.designation}{ligne.serie ? ` (série ${ligne.serie})` : ''}
      </span>
      {ligne.etat && <span className="text-muted-foreground">État constaté : {ligne.etat}</span>}
      {ligne.etat_retour && <span className="text-muted-foreground">État au retour : {ligne.etat_retour}</span>}
      <span className="text-muted-foreground">
        Emporté le {jourCourt(ligne.pris_le)}{ligne.pris_par ? ` par ${ligne.pris_par}` : ''}
        {ligne.rendu_le ? `, rendu le ${jourCourt(ligne.rendu_le)}` : ''}
      </span>
      <span>{ligne.rendu_le ? garde(ligne.jours) : `Chez nous ${duree(ligne.jours)}`}</span>
      <span className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={() => recu(ligne.numero, 'prise')}>
          Reçu de prise
        </Button>
        {ligne.rendu_le && (
          <Button type="button" variant="outline" className="min-h-11" onClick={() => recu(ligne.numero, 'retour')}>
            Reçu de retour
          </Button>
        )}
      </span>
    </li>
  )
}

export default function GardeAppareil({ ticketId, peutGerer }) {
  const { data, error, refetch } = useResource(
    () => savApi.getGardeAppareil(ticketId), ticketId,
    { select: (res) => res.data, errorMessage: 'Appareil du client indisponible.' })
  const [saisie, setSaisie] = useState(VIDE)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState(null)
  const gardes = data?.gardes ?? []
  const maj = (champ) => (e) => setSaisie((s) => ({ ...s, [champ]: e.target.value }))

  const agir = async (geste, message) => {
    setRefus(null)
    setOccupe(true)
    try {
      await geste()
      setSaisie(VIDE)
    } catch (err) {
      setRefus(frError(err, message))
    }
    await refetch()
    setOccupe(false)
  }
  const recu = async (numero, sens) => {
    setRefus(null)
    try {
      const res = await savApi.recuGardePdf(ticketId, numero, sens)
      downloadBlob(res.data, `recu-${sens}-${ticketId}.pdf`)
    } catch (err) {
      setRefus(frError(err, 'Reçu indisponible.'))
    }
  }
  const resume = data?.chez_nous ? 'chez nous' : null

  return (
    <SectionRepliee icon={PackageOpen} title="Appareil du client" resume={resume}>
      {error && <p className="text-sm text-muted-foreground">{error}</p>}
      {refus && <p role="alert" className="text-sm text-destructive">{refus}</p>}
      {gardes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {gardes.map((ligne) => <Garde key={ligne.numero} ligne={ligne} recu={recu} />)}
        </ul>
      )}
      {peutGerer && data?.chez_nous && (
        <>
          <FormField label="État au retour" htmlFor="garde-retour"
                     hint="Écrit sur le reçu de retour que le client signe.">
            <Input id="garde-retour" maxLength={500} value={saisie.retour} onChange={maj('retour')} />
          </FormField>
          <Button type="button" variant="outline" className="min-h-11 self-start"
                  disabled={occupe || !saisie.retour.trim()}
                  onClick={() => agir(() => savApi.rendreAppareil(ticketId, { etat: saisie.retour.trim() }),
                    'Retour non enregistré.')}>
            Rendre l&apos;appareil
          </Button>
        </>
      )}
      {peutGerer && data && !data.chez_nous && (
        <>
          {data.appareil ? (
            <p className="text-sm">{data.appareil.designation}
              {data.appareil.serie ? ` (série ${data.appareil.serie})` : ''}</p>
          ) : (
            <>
              <FormField label="Quel appareil ?" htmlFor="garde-designation">
                <Input id="garde-designation" value={saisie.designation} onChange={maj('designation')} />
              </FormField>
              <FormField label="N° de série (facultatif)" htmlFor="garde-serie">
                <Input id="garde-serie" value={saisie.serie} onChange={maj('serie')} />
              </FormField>
            </>
          )}
          <FormField label="État constaté (facultatif)" htmlFor="garde-etat">
            <Textarea id="garde-etat" rows={2} value={saisie.etat} onChange={maj('etat')} />
          </FormField>
          <Button type="button" variant="outline" className="min-h-11 self-start"
                  disabled={occupe || (!data.appareil && !saisie.designation.trim())}
                  onClick={() => agir(() => savApi.prendreAppareil(ticketId, {
                    designation: saisie.designation, serie: saisie.serie, etat: saisie.etat }), 'Prise non enregistrée.')}>
            Emporter l&apos;appareil
          </Button>
        </>
      )}
    </SectionRepliee>
  )
}
