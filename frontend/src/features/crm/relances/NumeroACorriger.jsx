/* L5S-189 — signaler un numéro à corriger : un geste à part de « Pas sur WhatsApp » et de « Numéro invalide ».
   La fiche reste ouverte et ce formulaire ne propose jamais « Perdu ». */
import { useEffect, useRef, useState } from 'react'
import { Button, Label, Textarea } from '../../../ui'
import BoutonDore from './BoutonDore'
import { phraseSansRefus } from './brouillonTouche'
import { marquerNumeroACorriger } from './numeroACorriger'
import { placerALecran } from './placerALecran'
import suiviApi, { LONGUEUR_SIGNAL } from './suiviApi'

const LIBELLE = 'Numéro à corriger'

function phraseDuRefus(err) {
  const donnees = err?.response?.data
  const message = [donnees?.texte ?? donnees?.erreurs?.texte ?? donnees?.detail].flat()[0]
  return typeof message === 'string' && message ? message : phraseSansRefus(err)
}

export default function NumeroACorriger({ etape, onFait, onFerme }) {
  const [texte, setTexte] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  const cadre = useRef(null)
  const champ = `numero-a-corriger-${etape.id}`

  // Le formulaire ENTIER à l'écran, une fois monté puis une fois les panneaux voisins repliés.
  useEffect(() => {
    const placer = () => placerALecran(cadre.current, cadre.current)
    const minuteries = [setTimeout(placer, 0), setTimeout(placer, 300)]
    return () => minuteries.forEach(clearTimeout)
  }, [])

  const envoyer = async () => {
    const dit = texte.trim()
    if (dit.length > LONGUEUR_SIGNAL) {
      setRefus(`${LONGUEUR_SIGNAL} caractères au plus (${dit.length} saisis).`)
      return
    }
    setOccupe(true)
    setRefus('')
    try {
      await suiviApi.creerSignal({ lead: etape.lead, etape: etape.id, type: 'numero_a_corriger', texte: dit })
    } catch (err) {
      setRefus(phraseDuRefus(err))
      setOccupe(false)
      return
    }
    marquerNumeroACorriger(etape)
    onFait?.()
    onFerme()
  }

  return (
    <div ref={cadre} className="cs-ligne__hors" role="group" aria-label={`${LIBELLE} : ${etape.lead_nom}`} data-testid="panneau-numero">
      <p className="text-sm font-medium">{LIBELLE}</p>
      <p className="text-xs text-muted-foreground">Plus aucun appel sur ce numéro. La fiche reste ouverte. Rien ne part au client.</p>
      <Label className="text-xs" htmlFor={champ}>Qu’est-ce qui ne va pas avec ce numéro ? (facultatif)</Label>
      <Textarea
        id={champ} rows={2} value={texte} aria-invalid={Boolean(refus)} aria-describedby={refus ? `${champ}-refus` : undefined}
        onChange={(e) => { setTexte(e.target.value); setRefus('') }}
      />
      {refus && <p id={`${champ}-refus`} role="alert" className="text-xs cs-refus">{refus}</p>}
      <div className="flex flex-wrap gap-2">
        <BoutonDore type="button" size="sm" disabled={occupe} onClick={envoyer}>Signaler ce numéro</BoutonDore>
        <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Fermer</Button>
      </div>
    </div>
  )
}

// Sous « Pas joint » et « Autre réponse » du panneau « Fait » : un bouton, puis le même formulaire.
export function NumeroSousLesReponses({ etape, onFerme }) {
  const [ouvert, setOuvert] = useState(false)
  if (!etape.lead || etape.exemple) return null
  if (ouvert) return <NumeroACorriger etape={etape} onFait={onFerme} onFerme={() => setOuvert(false)} />
  return (
    <div>
      <Button type="button" size="sm" variant="outline" data-geste="numero" onClick={() => setOuvert(true)}>{LIBELLE}</Button>
    </div>
  )
}
