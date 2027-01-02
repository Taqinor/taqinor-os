// L5S-158 — la fiche ouverte à côté de la file vit dans l'adresse (`?lead=…&file=suivi&etape=…`) : un lien la
// rouvre, et « Retour » la ferme avant de quitter l'écran.
import { useCallback, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

const CLES = ['lead', 'file', 'etape']
const entier = (texte) => (/^\d+$/.test(texte ?? '') ? Number(texte) : null)

export default function useFicheACote() {
  const [params, setParams] = useSearchParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const lead = params.get('file') === 'suivi' ? entier(params.get('lead')) : null
  // F8 — la fiche demandée et pas encore affichée : son lien reste occupé jusqu'à `arrivee()`.
  const [attendue, setAttendue] = useState(null)
  const arrivee = useCallback(() => setAttendue(null), [])
  const changer = (modifier, options) => setParams((avant) => {
    const apres = new URLSearchParams(avant)
    modifier(apres)
    return apres
  }, options)
  return {
    lead,
    enOuverture: attendue === lead ? attendue : null,
    arrivee,
    etape: lead === null ? null : entier(params.get('etape')),
    // D'une fiche à l'autre, l'adresse change sans s'empiler : un seul « Retour » rend la file.
    ouvrir: (etape) => {
      if (etape.lead !== lead) setAttendue(etape.lead)
      changer((p) => {
        p.set('lead', etape.lead); p.set('file', 'suivi'); p.set('etape', etape.id)
      }, { replace: lead !== null, state: lead === null ? { ...state, ficheACote: true } : state })
    },
    fermer: () => {
      if (state?.ficheACote) navigate(-1)
      else changer((p) => CLES.forEach((cle) => p.delete(cle)), { replace: true })
    },
  }
}
