// L5S-188 — « Laisser une remarque » et « Demander une décision » : un champ sous la ligne. Rien ne part au
// client ; un refus se lit sous le champ, le formulaire reste ouvert avec sa saisie.
import { useEffect, useRef, useState } from 'react'
import { Button, Label, Textarea } from '../../../ui'
import BoutonDore from './BoutonDore'
import NoterConfier from './NoterConfier'
import { messageRefus } from './brouillonTouche'
import { placerALecran } from './placerALecran'
import suiviApi, { LONGUEUR_SIGNAL } from './suiviApi'
import { noterSignalCree } from './signauxLigne'

const MODES = {
  remarque: {
    question: 'Votre remarque sur cette fiche', manque: 'Écrivez la remarque avant de l’enregistrer.',
  },
  decision: {
    question: 'Quelle décision demandez-vous ?', manque: 'Écrivez ce que vous voulez savoir.',
  },
}

/** Le refus du serveur : le message du champ quand il en sert un, sinon la phrase commune. */
export function refusDuSignal(err, champ) {
  const donnees = err?.response?.data
  const dit = [donnees?.[champ] ?? donnees?.erreurs?.[champ]].flat()[0]
  return typeof dit === 'string' && dit ? dit : messageRefus(err)
}

/** Le champ, son compteur, « rien ne part au client », et l'envoi. Le formulaire est amené entier à l'écran. */
export function FormulaireSignal({ id, question, manque, bouton, champRefus, envoyer, onFerme }) {
  const [texte, setTexte] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  const racine = useRef(null)

  useEffect(() => {
    const placer = () => placerALecran(racine.current, racine.current)
    const minuteries = [setTimeout(placer, 0), setTimeout(placer, 300)]
    return () => minuteries.forEach(clearTimeout)
  }, [])

  const valider = async () => {
    const propre = texte.trim()
    const faute = !propre ? manque
      : propre.length > LONGUEUR_SIGNAL && `${LONGUEUR_SIGNAL} signes au plus : enlevez-en ${propre.length - LONGUEUR_SIGNAL}.`
    if (faute) { setRefus(faute); document.getElementById(id)?.focus(); return }
    setOccupe(true)
    setRefus('')
    try {
      await envoyer(propre)
    } catch (err) {
      setRefus(refusDuSignal(err, champRefus))
      setOccupe(false)
    }
  }

  return (
    <div className="cs-signal__form" ref={racine}>
      <Label className="text-xs" htmlFor={id}>{question}</Label>
      <Textarea
        id={id} rows={3} value={texte} autoFocus aria-invalid={Boolean(refus)}
        aria-describedby={refus ? `${id}-refus` : `${id}-compte`}
        onChange={(e) => { setTexte(e.target.value); setRefus('') }}
      />
      {refus && <p id={`${id}-refus`} role="alert" className="text-xs cs-refus">{refus}</p>}
      <p id={`${id}-compte`} className="text-xs text-muted-foreground">
        {texte.trim().length} / {LONGUEUR_SIGNAL} signes. Rien ne part au client.
      </p>
      <div className="flex flex-wrap gap-2">
        <BoutonDore type="button" size="sm" disabled={occupe} onClick={valider}>{bouton}</BoutonDore>
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Annuler</Button>
      </div>
    </div>
  )
}

export default function RemarqueLigne({ mode, etape, libelle, onFerme }) {
  const envoyer = async (texte) => {
    const corps = { lead: etape.lead, etape: etape.id, type: mode, texte }
    const { data } = await suiviApi.creerSignal(corps)
    noterSignalCree(etape, data?.id ? data : { ...corps, statut: 'ouvert' })
    onFerme()
  }
  return (
    <div className="cs-ligne__hors" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid={`panneau-${mode}`}>
      <FormulaireSignal
        id={`${mode}-${etape.id}`} {...MODES[mode]} bouton="Enregistrer" champRefus="texte"
        envoyer={envoyer} onFerme={onFerme}
      />
    </div>
  )
}

/** Les panneaux qui touchent la fiche : un signal de suivi, sinon « Noter », « Confier » ou « Classer ». */
export function PanneauFiche(props) {
  return MODES[props.mode] ? <RemarqueLigne {...props} /> : <NoterConfier {...props} />
}
