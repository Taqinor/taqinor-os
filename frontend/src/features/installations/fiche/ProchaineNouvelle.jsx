import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { errorMessageFrom } from '../../../lib/toast'
import { dateLongue } from './dates'

/* PT-12 — la date annoncée au client sur sa page de suivi (contrat
   chantier_prochaine_nouvelle.json). Dite seulement si une personne la saisit ici ;
   cette personne est rappelée ce jour-là. Lecture refusée ou en panne : aucune ligne. */
export default function ProchaineNouvelle({ id }) {
  const [etat, setEtat] = useState(null)
  const [saisie, setSaisie] = useState(null) // null : pas en train de saisir
  const [refus, setRefus] = useState(null)
  const [occupe, setOccupe] = useState(false)

  useEffect(() => {
    let vivant = true
    Promise.resolve().then(() => installationsApi.getProchaineNouvelle(id))
      .then((r) => { if (vivant) setEtat(r?.data ?? null) })
      .catch(() => { if (vivant) setEtat(null) })
    return () => { vivant = false }
  }, [id])

  const enregistrer = async (date) => {
    if (occupe) return
    setOccupe(true)
    setRefus(null)
    try {
      setEtat((await installationsApi.fixerProchaineNouvelle(id, date)).data)
      setSaisie(null)
    } catch (err) {
      setRefus([err?.response?.data?.date].flat()[0]
        || errorMessageFrom(err, 'La date n’a pas pu être enregistrée. Réessayez.'))
    } finally {
      setOccupe(false)
    }
  }

  if (!etat || (!etat.date && !etat.peut_fixer)) return null
  return (
    <div className="ch-nouvelle">
      <p>{etat.date
        ? `Le client lit : « Prochaine nouvelle le ${dateLongue(etat.date)} ». ${etat.par || 'La personne qui l’a annoncée'} reçoit un rappel ce jour-là.`
        : 'Aucune date de prochaine nouvelle n’est annoncée au client.'}</p>
      {etat.peut_fixer && saisie === null && (
        <button type="button" onClick={() => setSaisie(etat.date || '')}>{etat.date ? 'Changer la date' : 'Annoncer une date'}</button>
      )}
      {saisie !== null && (
        <form onSubmit={(e) => { e.preventDefault(); if (saisie) enregistrer(saisie) }}>
          <label>Prochaine nouvelle le<input type="date" required value={saisie} onChange={(e) => setSaisie(e.target.value)} /></label>
          <p>Le client lira cette date. Vous recevez un rappel ce jour-là pour l’appeler ou lui écrire.</p>
          <button type="submit" disabled={occupe}>Annoncer au client</button>
          {etat.date ? <button type="button" disabled={occupe} onClick={() => enregistrer(null)}>Ne plus annoncer de date</button> : null}
          <button type="button" disabled={occupe} onClick={() => { setSaisie(null); setRefus(null) }}>Annuler</button>
        </form>
      )}
      {refus ? <p role="alert">{refus}</p> : null}
    </div>
  )
}
