// NT-21 — un mot à écrire sous une ligne de la cloche : motif de refus, réponse.
// La saisie reste affichée tant que le serveur ne l'a pas acceptée.
import { useId, useState } from 'react'

export default function SaisieCloche({ libelle, bouton, onEnvoyer, onFermer }) {
  const id = useId()
  const [texte, setTexte] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const envoyer = (e) => {
    e.preventDefault()
    if (!texte.trim() || enCours) return
    setEnCours(true)
    setErreur('')
    onEnvoyer(texte.trim()).catch((err) => {
      setErreur(err?.response?.data?.detail || 'Non envoyé. Réessayez.')
      setEnCours(false)
    })
  }
  return (
    <form className="nb-saisie" onSubmit={envoyer}>
      <label htmlFor={id}>{libelle}</label>
      <textarea id={id} rows={2} value={texte} autoFocus onChange={(e) => setTexte(e.target.value)} />
      {erreur && <p role="alert" className="nb-saisie-erreur">{erreur}</p>}
      <span className="nb-saisie-pied">
        <button type="submit" className="nb-geste nb-geste-principal" disabled={!texte.trim() || enCours}>
          {bouton}
        </button>
        <button type="button" className="nb-geste" onClick={onFermer}>Annuler</button>
      </span>
    </form>
  )
}
