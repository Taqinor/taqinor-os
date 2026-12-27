/* PEM21 — sur la fiche d'exemple ouverte et sur son devis d'essai (référence `EXEMPLE-…`). Les
   boutons d'envoi restent là : le serveur refuse, et son message s'affiche. `avis` : le manque que
   le serveur a dit à la création (numéro absent du profil), passé par la navigation — sinon (file,
   adresse directe) relu sur la fiche d'exemple (A2-13).
   `onRetiree` (donné par la fiche du lead seulement) : retirer la fiche ou en reprendre une neuve
   se fait ici, sans fenêtre de confirmation — les gestes déjà faits restent acquis.
   A4-02 : `avis` ne dit que le numéro manquant ; il s'ajoute ici, puis la page est rechargée
   pour que tous ses boutons Appeler et WhatsApp le reprennent. */
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, Input } from '../../../ui'
import { ajouterMonNumero } from './priseEnMainApi'
import useFicheExemple, { NUMERO_ENREGISTRE } from './useFicheExemple'

export default function BandeauExemple({ className = '', onRetiree, onNumero = () => window.location.reload() }) {
  const avisPasse = useLocation().state?.avisExemple
  const navigate = useNavigate()
  const { fiche, creer, retirer } = useFicheExemple(!avisPasse)
  const avis = avisPasse || fiche?.avis
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  const [numero, setNumero] = useState('')

  useEffect(() => {
    if (!avis) return undefined
    const reprendre = () => onNumero()
    window.addEventListener(NUMERO_ENREGISTRE, reprendre)
    return () => window.removeEventListener(NUMERO_ENREGISTRE, reprendre)
  }, [avis, onNumero])

  const enregistrerNumero = async (e) => {
    e.preventDefault()
    if (!numero.trim()) return
    setOccupe(true)
    setRefus('')
    try {
      await ajouterMonNumero(numero.trim())
      onNumero()
    } catch (err) {
      setRefus([err?.response?.data?.phone_number].flat().filter(Boolean).join(' ') || 'Numéro non enregistré. Réessayez.')
    } finally {
      setOccupe(false)
    }
  }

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
      {avis && (
        <>
          <p className="m-0 mt-1 text-muted-foreground">{avis}</p>
          <form noValidate onSubmit={enregistrerNumero} className="mt-2 flex flex-wrap items-center gap-2">
            <Input type="tel" aria-label="Mon numéro de téléphone" placeholder="Mon numéro de téléphone"
              className="w-56 max-w-full" value={numero} onChange={(e) => setNumero(e.target.value)} />
            <Button type="submit" size="sm" variant="outline" disabled={occupe}>Ajouter mon numéro</Button>
          </form>
        </>
      )}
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
        </>
      )}
      {refus && <p role="alert" className="m-0 mt-1 text-destructive">{refus}</p>}
    </div>
  )
}
