import { useRef, useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import useEnvois from '../../commun/useEnvois'
import { quantite } from '../../commun/mots'
import { DEMANDES, SUITES } from './useDemandes'

export function VotreDemande({ demande, chantiers }) {
  if (!demande) return null
  const [ligne] = demande.lignes
  const chantier = chantiers.find((c) => c.id === demande.chantier)
  const motif = demande.statut === 'refusee' && demande.motif_refus ? ` ${demande.motif_refus}` : ''
  const suite = SUITES[demande.statut]
  return (
    <section className="st-at-demande">
      <strong>{`Votre demande : ${quantite(ligne.quantite)} ${ligne.designation || ligne.produit_nom || ''}`}</strong>
      <span>
        {chantier ? <>Pour {chantier.nom} · {suite}</> : suite.replace(/^./, (l) => l.toUpperCase())}{motif}
      </span>
    </section>
  )
}

export function FormulaireDemande({ chantiers, initial, onAnnuler, onEnvoyee }) {
  const { envoyer } = useEnvois()
  const [article, setArticle] = useState('')
  const [combien, setCombien] = useState('1')
  const [chantier, setChantier] = useState(initial ?? chantiers[0]?.id ?? '')
  const [erreur, setErreur] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  // Une panne au milieu ne recrée pas la demande : on reprend là où elle s'est arrêtée.
  const fait = useRef({ id: null, ligne: false })

  const valider = async (e) => {
    e.preventDefault()
    if (!article.trim()) { setErreur('Écrivez ce qui manque.'); return }
    setErreur(null)
    setEnvoi(true)
    try {
      if (!fait.current.id) {
        const corps = { objet: article.trim(), ...(chantier ? { chantier: Number(chantier) } : {}) }
        fait.current.id = (await envoyer({ url: DEMANDES, corps })).donnees.id
      }
      if (!fait.current.ligne) {
        await envoyer({
          url: '/installations/demandes-achat-lignes/',
          corps: { demande: fait.current.id, designation: article.trim(), quantite: combien.replace(',', '.') },
        })
        fait.current.ligne = true
      }
      await envoyer({ url: `${DEMANDES}${fait.current.id}/soumettre/`, corps: {} })
      onEnvoyee()
    } catch (err) {
      setErreur(frenchError(err, "La demande n'est pas partie. Réessayez."))
      setEnvoi(false)
    }
  }

  return (
    <form className="st-at-formulaire" noValidate onSubmit={valider} aria-label="Demander au bureau">
      <h2>Demander au bureau</h2>
      <label>Ce qui manque<input type="text" value={article} onChange={(e) => setArticle(e.target.value)} /></label>
      <label>Combien<input type="number" step="any" inputMode="decimal" value={combien} onChange={(e) => setCombien(e.target.value)} /></label>
      {chantiers.length ? (
        <label>Chantier
          <select value={chantier} onChange={(e) => setChantier(e.target.value)}>
            {chantiers.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </label>
      ) : null}
      {erreur ? <p role="alert">{erreur}</p> : null}
      <button type="submit" className="st-bouton st-bouton--or" disabled={envoi}>Envoyer au bureau</button>
      <button type="button" className="st-bouton st-bouton--contour" onClick={onAnnuler}>Annuler</button>
    </form>
  )
}
