/* PEM21 — sur la fiche d'exemple ouverte et sur son devis d'essai (référence `EXEMPLE-…`). Les
   boutons d'envoi restent là : le serveur refuse, et son message s'affiche. `avis` : le manque que
   le serveur a dit à la création (numéro absent du profil), passé par la navigation — sinon (file,
   adresse directe) relu sur la fiche d'exemple (A2-13).
   `onRetiree` (donné par la fiche du lead seulement) : retirer la fiche ou en reprendre une neuve
   se fait ici, sans fenêtre de confirmation — les gestes déjà faits restent acquis. */
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../../ui'
import useFicheExemple from './useFicheExemple'

export default function BandeauExemple({ className = '', onRetiree }) {
  const avisPasse = useLocation().state?.avisExemple
  const navigate = useNavigate()
  const { fiche, creer, retirer } = useFicheExemple(!avisPasse)
  const avis = avisPasse || fiche?.avis
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')

  const agir = async (neuve) => {
    setOccupe(true)
    setRefus('')
    try {
      await retirer()
      if (!neuve) {
        onRetiree()
        return
      }
      const fiche = await creer()
      navigate(`/crm/leads/${fiche.lead}`, { state: { avisExemple: fiche.avis } })
    } catch (err) {
      setRefus(err?.response?.data?.detail || 'Le geste n’a pas abouti — réessayez.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <div role="note" className={`rounded-lg border border-dashed border-muted-foreground px-3 py-2 text-sm ${className}`}>
      <p className="m-0 font-semibold">Fiche d’exemple — rien n’est envoyé à un client</p>
      {avis && <p className="m-0 mt-1 text-muted-foreground">{avis}</p>}
      {onRetiree && (
        <>
          <p className="m-0 mt-1 text-muted-foreground">
            Archiver, fusionner, transférer, convertir ou dessiner le toit ne valent que sur une
            vraie fiche. Retirer celle-ci garde les gestes déjà faits.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={occupe} onClick={() => agir(false)}>
              Retirer ma fiche d’exemple
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={() => agir(true)}>
              Reprendre une fiche neuve
            </Button>
          </div>
          {refus && <p role="alert" className="m-0 mt-1 text-destructive">{refus}</p>}
        </>
      )}
    </div>
  )
}
