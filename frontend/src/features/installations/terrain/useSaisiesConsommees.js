// « Consommé » : l'enregistrement des lignes. Chaque saisie part l'une après l'autre, dans l'ordre
// où elle est quittée ; la réponse d'une ligne ne met à jour que cette ligne. Les champs ne sont
// jamais grisés pendant un envoi : un champ grisé perd ce qu'on y tape, sans un mot.
import { useCallback, useRef, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { toast } from '../../../ui'
import { withOfflineFallback, FIELD_OPS } from '../offline/fieldOutbox'
import { phraseDuRefus } from './raisonEchec'

const champDe = (payload) => ('justification' in payload ? 'justification' : 'quantite')
const NOMS = { justification: 'Justification', quantite: 'Quantité utilisée' }

export function useSaisiesConsommees(id, dernier, poser, messageEnFile) {
  const file = useRef(Promise.resolve())
  const rang = useRef(0)
  const rangs = useRef({}) // champ → rang de sa dernière saisie : un échec dépassé ne se dit plus
  const enEchec = useRef({})
  const [echecs, setEchecs] = useState({})
  const direEchec = (cle, echec) => {
    const { [cle]: _ancien, ...autres } = enEchec.current
    enEchec.current = echec ? { ...autres, [cle]: echec } : autres
    setEchecs(enEchec.current)
  }

  /** Relit la liste ; gardée seulement si aucune saisie n'est partie entre-temps. */
  const relire = useCallback(async () => {
    const depart = rang.current
    const r = await installationsApi.getConsommation(id).catch(() => null)
    if (r?.data && depart === rang.current) poser(r.data)
  }, [id, poser])

  /** Un geste après l'autre ; la liste est relue quand plus rien n'attend. */
  const enchainer = (geste) => {
    rang.current += 1
    const mien = rang.current
    const suite = file.current.then(geste)
    file.current = suite.catch(() => null).then(async (r) => {
      if (mien === rang.current && r && !r.queued) await relire()
    })
    return suite
  }

  const envoyer = async (ligne, payload, cle, mien) => {
    const li = dernier.current?.lignes?.find((l) => l.id === ligne.id) ?? ligne
    const champ = champDe(payload)
    try {
      const r = await withOfflineFallback(
        () => installationsApi.modifierLigneConsommation(id, payload),
        FIELD_OPS.CONSOMMATION_LIGNE, { intervention: id, ...payload },
        { baseUpdatedAt: li.date_modification, refus: {
          cible: `conso:${id}:${li.id}:${champ}`, libelle: `${NOMS[champ]}, ${li.designation}` } })
      if (r.queued) toast.success(messageEnFile)
      else if (dernier.current) {
        poser({ ...dernier.current, lignes: (dernier.current.lignes || []).map((l) => (l.id === li.id ? { ...l, ...r.data } : l)) })
      }
      return r
    } catch (err) {
      const phrase = phraseDuRefus(err, 'Mise à jour impossible.')
      if (err?.response?.status !== 401) toast.error(phrase)
      if (rangs.current[cle] === mien) direEchec(cle, { champ, phrase, ligne: li, payload })
      return null
    }
  }

  /** Enregistre une ligne ; `null` si l'écriture a échoué (dit sur la ligne). */
  const enregistrer = (li, payload) => {
    const cle = `${li.id}:${champDe(payload)}`
    const mien = (rangs.current[cle] ?? 0) + 1
    rangs.current[cle] = mien
    direEchec(cle, null)
    return enchainer(() => envoyer(li, payload, cle, mien))
  }

  /** Attend toutes les saisies parties ; rend celles qui n'ont pas pu être enregistrées. */
  const terminer = async () => {
    let vue
    do { vue = file.current; await vue } while (vue !== file.current)
    return Object.values(enEchec.current)
  }

  return { echecs, enregistrer, enchainer, terminer }
}
