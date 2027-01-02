import { useId, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { Button, Input, Label } from '../../ui'
import { compressImage } from '../../ui/file-utils'
import recordsApi from '../../api/recordsApi'
import { AvisMontantReserve } from '../../pages/sav/SavCommun'
import { ETATS_POINT } from './etatsPoint'

/* D6 / XS-F19 — un point de la fiche d'entretien : Bon, Anomalie ou Sans
   objet. La photo ou la mesure ne sont demandées que sur une anomalie.
   `onChange` reçoit une fonction (valeur courante → nouvelle) : la photo
   arrive après coup et ne doit pas écraser ce qui a été tapé entre-temps. */

const PAS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

function ChoixEtat({ etat, labelledBy, disabled, onChoisir }) {
  const refs = useRef([])
  const courant = ETATS_POINT.findIndex(([v]) => v === etat)
  const auClavier = (e, i) => {
    if (!PAS[e.key]) return
    e.preventDefault()
    const j = (i + PAS[e.key] + ETATS_POINT.length) % ETATS_POINT.length
    onChoisir(ETATS_POINT[j][0])
    refs.current[j]?.focus()
  }
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-3 gap-2">
      {ETATS_POINT.map(([v, texte], i) => (
        <Button key={v} ref={(el) => { refs.current[i] = el }} type="button" variant="outline"
          role="radio" aria-checked={etat === v} disabled={disabled}
          tabIndex={i === Math.max(courant, 0) ? 0 : -1}
          className={`h-auto min-h-11 whitespace-normal px-2 ${etat === v ? 'border-2 border-primary font-semibold' : ''}`}
          onClick={() => onChoisir(v)} onKeyDown={(e) => auClavier(e, i)}>
          {etat === v && <Check aria-hidden="true" className="size-4 shrink-0" />}
          {texte}
        </Button>
      ))}
    </div>
  )
}

function Preuve({ libelle, value, onChange, disabled, ticketId }) {
  const id = useId()
  const fichier = useRef(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)

  const joindre = async (e) => {
    const choisi = e.target.files?.[0]
    e.target.value = ''
    if (!choisi) return
    setEnvoi(true); setErreur(null)
    try {
      const r = await recordsApi.uploadAttachment('sav.ticket', ticketId, await compressImage(choisi))
      onChange((v) => (v?.etat === 'anomalie' ? { ...v, photo: r.data.id } : v))
    } catch (err) {
      setErreur(err?.response?.data?.detail || "La photo n'a pas pu être envoyée.")
    } finally { setEnvoi(false) }
  }
  const saisir = (cle) => (e) => {
    const texte = e.target.value
    onChange((v) => ({ ...v, [cle]: texte }))
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Anomalie : photo ou mesure demandée.</p>
      <input ref={fichier} type="file" accept="image/*" className="hidden"
        aria-label={`Photo : ${libelle}`} disabled={disabled} onChange={joindre} />
      {value.photo ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Photo jointe</span>
          <Button type="button" variant="ghost" className="min-h-11" disabled={disabled}
            onClick={() => onChange((v) => ({ ...v, photo: null }))}>
            Retirer
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" className="min-h-11 self-start" loading={envoi}
          disabled={disabled || envoi} onClick={() => fichier.current?.click()}>
          Ajouter une photo
        </Button>
      )}
      {erreur && <p className="form-error" role="alert">{erreur}</p>}
      <Label htmlFor={`${id}-mesure`}>Mesure</Label>
      <Input id={`${id}-mesure`} className="min-h-11" disabled={disabled}
        value={value.mesure ?? ''} onChange={saisir('mesure')} />
      <Label htmlFor={`${id}-note`}>Note (facultative)</Label>
      <Input id={`${id}-note`} className="min-h-11" disabled={disabled}
        value={value.note ?? ''} onChange={saisir('note')} />
    </div>
  )
}

export default function PointEntretien({ champ, value, onChange, disabled, ticketId, feuille }) {
  const id = useId()
  const libelle = champ.libelle || champ.cle
  const etat = value?.etat
  const choisir = (v) => onChange((avant) => (
    v === 'anomalie' ? { ...avant, etat: v } : { etat: v }))
  return (
    <div className="flex flex-col gap-2">
      <span id={id} className="text-sm font-medium">{libelle}</span>
      <ChoixEtat etat={etat} labelledBy={id} disabled={disabled} onChoisir={choisir} />
      {etat === 'anomalie' && (
        <Preuve libelle={libelle} value={value} onChange={onChange}
          disabled={disabled} ticketId={ticketId} />
      )}
      <AvisMontantReserve reponse={feuille} champ={champ.cle} />
    </div>
  )
}
