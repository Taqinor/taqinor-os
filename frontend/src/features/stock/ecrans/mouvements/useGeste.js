/* Envoi d'un geste du panneau. La clé d'un envoi resté sans réponse survit à l'écran (`clesGeste`) ; « quand même » ne
   vaut que pour le refus montré, avec le même contenu : un nouveau 409 se remontre. */
import { useState } from 'react'
import { useSelector } from 'react-redux'
import useEnvois from '../../commun/useEnvois'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { aRepondu, clesDe, contenu } from './clesGeste'
import usePassage from './usePassage'
import { PAS_PARTI, articleEnCause } from './lignesGeste'

const empreinte = (e) => `${e.id} ${JSON.stringify(e.corps)}`
const ATTEND = 'Un envoi précédent est resté sans réponse : il attend sur ce poste et partira seul.'
const MEME = 'Un envoi précédent est resté sans réponse. Le renvoyer ne le comptera pas deux fois.'
const AUTRE = 'Un envoi précédent est resté sans réponse. Regardez le journal avant d’envoyer.'

export default function useGeste(onFait, suivi) {
  const { envoyer, gardes = [] } = useEnvois()
  const user = useSelector((s) => s.auth?.user)
  const cles = clesDe(`${user?.active_company_id ?? user?.company_id ?? ''}:${user?.id ?? ''}`)
  const [memoire] = useState(() => new Map())
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState(null) // { phrases, montre, lignes } — `lignes` : les chiffres servis d'un 409
  const passage = usePassage({ concerne: () => false, ...suivi, occupe: enCours })
  const enFile = (cle) => gardes.some((g) => g.cle === cle)

  /** Ce qu'il faut dire avant d'envoyer. `bloque` : le même geste (`vise`, sinon le même contenu) attend déjà. */
  const avant = (envois) => {
    if (passage.bloque) return { bloque: true, phrase: '' }
    if (enCours || !envois.length) return { bloque: false, phrase: '' }
    const attend = envois.some((e) => gardes.some((g) => g.url === e.url
      && (e.vise ? e.vise(g.corps) : contenu(g) === contenu(e))))
    if (attend) return { bloque: true, phrase: ATTEND }
    const restes = Object.entries(cles.lire()).filter(([, x]) => x.direct && envois.some((e) => e.id === x.id))
    if (!restes.length || refus) return { bloque: false, phrase: '' }
    return { bloque: false, phrase: restes.every(([c]) => envois.some((e) => contenu(e) === c)) ? MEME : AUTRE }
  }

  /** `envois` : [{ id, url, corps, gardable?, vise? }], dans l'ordre. `onPasse(envoi)` retire ce qui est parti. */
  const lancer = async (titre, envois, { accepter = null, onPasse } = {}) => {
    setEnCours(true)
    setRefus(null)
    passage.oublier()
    const reponses = []
    const gardees = []
    let passes = 0
    try {
      for (const e of envois) {
        const corps = accepter === empreinte(e) ? { ...e.corps, accepter_depassement: true } : e.corps
        const c = contenu(e)
        let note = cles.lire()[c]
        // Une clé confiée à la file et qu'elle ne tient plus : le serveur a répondu, le geste suivant en est un neuf.
        if (note && !note.direct && !enFile(note.cle)) { cles.oublier(c); memoire.delete(c); note = null }
        const cle = note?.cle ?? memoire.get(c) ?? makeOpId()
        memoire.set(c, cle)
        const entree = { cle, id: e.id, direct: note?.direct || e.gardable === false }
        cles.noter(c, entree)
        try {
          const r = await envoyer({ titre, url: e.url, cle, corps, gardable: e.gardable })
          reponses.push(r)
          if (r?.etat === 'garde') gardees.push({ cle, lieu: e.lieu })
          if (r?.etat !== 'garde') { cles.oublier(c); memoire.delete(c) }
        } catch (err) {
          if (aRepondu(err)) cles.oublier(c)
          else cles.noter(c, { ...entree, direct: true })
          const d = err?.response?.data
          const depassement = d?.code === 'depassement'
          const cause = articleEnCause(corps, d)
          const phrases = depassement && d.lignes?.length ? d.lignes.map((l) => l.message || d.detail)
            : cause ? [PAS_PARTI] : [d?.detail || frenchError(err, "Le serveur n'a pas répondu. Réessayez.")]
          if (passes) phrases.push(`${passes} article${passes > 1 ? 's sont déjà passés' : ' est déjà passé'} et ne repartir${passes > 1 ? 'ont' : 'a'} pas.`)
          setRefus({ phrases, montre: depassement ? empreinte(e) : null, lignes: depassement ? d.lignes : undefined, cause })
          return
        }
        passes += e.corps.lignes?.length ?? 1
        onPasse?.(e)
      }
      onFait?.({ garde: gardees.length > 0, cles: gardees, donnees: reponses.map((r) => r?.donnees).filter(Boolean) })
    } finally { setEnCours(false) }
  }
  /** Le disponible que le serveur vient d'opposer pour cet article. */
  const servi = (produit) => refus?.lignes?.find((l) => l.produit_id === produit)?.disponible
  const dit = (produit) => (refus?.cause?.produit === produit ? refus.cause.phrase : null)
  const fautif = (produit) => (refus?.cause?.produit === produit ? refus.cause.numero : null)
  return { lancer, avant, enCours, refus, servi, dit, fautif, passage }
}
