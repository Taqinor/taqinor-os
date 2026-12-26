import { useState } from 'react'
import Icone from '../../dessin/Icone'
import useEnvois from '../../commun/useEnvois'
import { heure, nomCourt } from '../../commun/mots'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { frenchError } from '../../../../lib/frenchError'

/** « Demander au bureau » : une demande d'achat sans prix ni quantité, au nom de l'article. */
export default function Demander({ article, chantier, children }) {
  const { envoyer } = useEnvois()
  const [cle] = useState(makeOpId)
  const [etat, setEtat] = useState({ pas: 'libre' })

  const demander = async () => {
    setEtat({ pas: 'en_cours' })
    const titre = `Demande au bureau : ${nomCourt(article)}`
    try {
      const r = await envoyer({
        titre, methode: 'post', url: '/installations/demandes-achat/', cle,
        corps: { objet: `${nomCourt(article)} (${article.sku})`.slice(0, 255), ...(chantier ? { chantier } : {}) },
      })
      setEtat({ pas: 'fait', texte: r.etat === 'garde' ? 'Gardée sur le téléphone, sera envoyée' : `Demande envoyée au bureau · ${heure(new Date().toISOString())}` })
    } catch (erreur) {
      setEtat({ pas: 'libre', refus: frenchError(erreur, "La demande n'est pas partie.") })
    }
  }

  return (
    <>
      <div className="ch-arrivage">
        {children}
        {etat.pas === 'fait' ? <p className="ch-fait" role="status">{etat.texte}</p> : (
          <button type="button" className="ch-demander" disabled={etat.pas === 'en_cours'} onClick={demander}>
            <Icone nom="message" taille={18} trait={2} />{etat.pas === 'en_cours' ? 'Envoi…' : 'Demander au bureau'}
          </button>
        )}
      </div>
      {etat.refus ? <p className="st-etat" role="alert">{etat.refus}</p> : null}
    </>
  )
}
