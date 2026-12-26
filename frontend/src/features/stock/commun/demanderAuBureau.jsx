import { useState } from 'react'
import { frenchError } from '../../../lib/frenchError'
import { makeOpId } from '../../../lib/offlineOutbox'
import { adresses } from './api'
import { nomCourt } from './mots'
import useEnvois from './useEnvois'

/* Stock L5 — « Demander au bureau » : UN geste, UNE route, UNE clé (accueil du technicien, fiche au téléphone).
   Corps de demander_au_bureau.json : avec `produit` {installation, note, lignes:[{produit, quantite}]}, sans
   {installation, texte}. `installation` obligatoire pour qui n'a pas le magasin : sans chantier, ne pas ouvrir.
   L'entrée suit `droits.demander_au_bureau`. Styles : `.st-demander`. */

/** Ce que l'envoi est devenu, dit à l'écran qui a ouvert le formulaire. */
export function ResultatDemande({ etat }) {
  if (!etat) return null
  return (
    <p className="st-demander-fait" role="status">
      {etat === 'garde' ? 'Gardé sur le téléphone : la demande partira avec le réseau.' : 'Demande envoyée au bureau.'}
    </p>
  )
}

export default function DemanderAuBureau({ produit = null, chantiers = [], initial, onAnnuler, onEnvoyee }) {
  const { envoyer } = useEnvois()
  // La même clé tant que le geste n'a pas réussi : second appui, panne ou renvoi ne comptent qu'une fois.
  const [cle, setCle] = useState(makeOpId)
  const [texte, setTexte] = useState('')
  const [combien, setCombien] = useState('1')
  const [chantier, setChantier] = useState(initial ?? chantiers[0]?.id ?? '')
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)

  const valider = async (e) => {
    e.preventDefault()
    if (!produit && !texte.trim()) { setErreur('Écrivez ce qui manque.'); return }
    setErreur(null)
    setEnvoi(true)
    const installation = chantier ? { installation: Number(chantier) } : {}
    const nombre = Number(combien.replace(',', '.'))
    const corps = produit ? {
      ...installation,
      ...(texte.trim() ? { note: texte.trim() } : {}),
      // Saisie illisible : envoyée telle quelle, le serveur la refuse et le dit.
      lignes: [{ produit: produit.id ?? produit.produit_id, quantite: combien.trim() && Number.isFinite(nombre) ? nombre : combien }],
    } : { ...installation, texte: texte.trim() }
    try {
      const { etat } = await envoyer({
        titre: `Demande au bureau : ${produit ? nomCourt(produit) : texte.trim()}`, url: adresses.demander, corps, cle,
      })
      setCle(makeOpId())
      setEnvoi(false)
      onEnvoyee?.(etat)
    } catch (err) {
      setErreur(frenchError(err, "La demande n'est pas partie. Réessayez."))
      setEnvoi(false)
    }
  }

  return (
    <form className="st-demander" noValidate onSubmit={valider} aria-label="Demander au bureau">
      <h2>Demander au bureau</h2>
      {produit ? (
        <>
          <p>{nomCourt(produit)}</p>
          <label>Combien<input type="number" step="any" inputMode="decimal" value={combien} onChange={(e) => setCombien(e.target.value)} /></label>
          <label>Précision<input type="text" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
        </>
      ) : <label>Ce qui manque, et combien<input type="text" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>}
      {chantiers.length ? (
        <label>Chantier
          <select value={chantier} onChange={(e) => setChantier(e.target.value)}>
            {chantiers.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </label>
      ) : null}
      {erreur ? <p role="alert">{erreur}</p> : null}
      <button type="submit" className="st-bouton st-bouton--or" disabled={envoi}>Envoyer au bureau</button>
      {onAnnuler ? <button type="button" className="st-bouton st-bouton--contour" onClick={onAnnuler}>Annuler</button> : null}
    </form>
  )
}
