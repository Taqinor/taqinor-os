import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { adresses } from '../../commun/api'
import { heure, quantite } from '../../commun/mots'
import { montant, quantiteNommee } from './donnees'

/* Stock L5 — Achats : relire puis envoyer. Le bon est créé en brouillon ; il n'est dit « envoyé » que si le courriel
   est parti, ou si la personne confirme que WhatsApp est parti. */
export default function Envoi({ groupe, lignes, voitPrix, envoyer, creer, onFermer }) {
  const contact = groupe.contact ?? {}
  const [canal, setCanal] = useState(contact.email || !contact.telephone ? 'courriel' : 'whatsapp')
  const [etape, setEtape] = useState({ nom: 'relire' })
  const bon = useRef(null)
  const cles = useRef({ creation: makeOpId(), envoi: makeOpId() })
  const total = lignes.every((l) => l.prix !== null) ? lignes.reduce((s, l) => s + l.q * l.prix, 0) : null

  const tenter = async (geste, repli) => {
    setEtape((e) => ({ ...e, encours: true, erreur: null }))
    try { await geste() } catch (err) {
      setEtape((e) => ({ ...e, encours: false, erreur: err?.response?.data?.detail ?? frenchError(err, repli) }))
    }
  }
  const partir = () => tenter(async () => {
    bon.current ??= await creer(lignes, cles.current.creation)
    const { id } = bon.current
    if (canal === 'courriel') {
      await envoyer({ titre: 'Envoi par courriel', url: adresses.courriel(id), corps: {}, cle: cles.current.envoi })
      setEtape({ nom: 'envoyee', par: 'courriel', a: new Date().toISOString() })
    } else {
      const { donnees } = await envoyer({ titre: 'Message WhatsApp', url: adresses.whatsapp(id), corps: { marquer: false } })
      const lien = donnees.wa_link ?? donnees.wa_url
      window.open(lien, '_blank', 'noopener')
      setEtape({ nom: 'demander', lien })
    }
  }, 'Pas partie.')
  const confirmer = () => tenter(async () => {
    await envoyer({ titre: 'Commande envoyée', url: adresses.confirmerEnvoi(bon.current.id), corps: { canal: 'whatsapp' } })
    setEtape({ nom: 'envoyee', par: 'WhatsApp', a: new Date().toISOString() })
  }, "La commande n'a pas été notée envoyée.")

  const lienBon = bon.current && <Link className="st-bouton st-bouton--lien" to={`/stock/bons-commande-fournisseur?ref=${bon.current.reference}`}>Ouvrir le bon {bon.current.reference}</Link>

  return (
    <section className="st-carte st-achats__envoi" aria-label={`Commande pour ${groupe.nom}`}>
      <h2>Commande pour {groupe.nom}</h2>
      <ul>
        {lignes.map((l) => (
          <li key={l.article.produit_id}>
            <span>{quantiteNommee(l.q, l.article)}</span>
            {voitPrix && <span>{l.prix === null ? 'prix à demander' : `${quantite(l.q)} × ${montant(l.prix)} = ${montant(l.q * l.prix)} DH`}</span>}
          </li>
        ))}
      </ul>
      {voitPrix && total !== null && <p className="st-achats__total"><span>Total</span><strong>{montant(total)} <small>DH</small></strong></p>}

      {etape.nom === 'relire' && (
        <>
          <div className="st-achats__canaux" role="radiogroup" aria-label="Envoyer par">
            {[['courriel', 'Courriel', contact.email], ['whatsapp', 'WhatsApp', contact.telephone]].map(([code, mot, adresse]) => (
              <button type="button" role="radio" aria-checked={canal === code} key={code} disabled={!adresse} onClick={() => setCanal(code)} className="st-bouton st-bouton--contour">
                {canal === code ? '✓ ' : ''}{mot} : {adresse || 'non renseigné'}
              </button>
            ))}
          </div>
          <p className="st-achats__avis">{canal === 'courriel' ? 'Le bon de commande part en pièce jointe.' : 'WhatsApp s\'ouvre avec le message et le lien du bon.'}</p>
          {etape.erreur && <p className="st-achats__avis" data-ton="manque" role="alert">Pas partie : {etape.erreur}</p>}
          <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours || !(canal === 'courriel' ? contact.email : contact.telephone)} onClick={partir}>
            {etape.erreur ? 'Réessayer' : `Envoyer par ${canal === 'courriel' ? 'courriel' : 'WhatsApp'}`}
          </button>
        </>
      )}
      {etape.nom === 'demander' && (
        <>
          <p>WhatsApp est ouvert avec le message prêt. L&apos;avez-vous envoyé ?</p>
          <a className="st-bouton st-bouton--lien" href={etape.lien} target="_blank" rel="noreferrer">Rouvrir WhatsApp</a>
          {etape.erreur && <p className="st-achats__avis" data-ton="manque" role="alert">{etape.erreur}</p>}
          <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours} onClick={confirmer}>Oui, envoyée</button>
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => setEtape({ nom: 'pas_partie' })}>Pas partie</button>
        </>
      )}
      {etape.nom === 'pas_partie' && <p role="status">Pas partie : la commande reste en brouillon.</p>}
      {etape.nom === 'envoyee' && <p role="status" className="st-achats__ok">Envoyée à {heure(etape.a)} par {etape.par}.</p>}
      {lienBon}
      <button type="button" className="st-bouton st-bouton--discret" onClick={() => onFermer(Boolean(bon.current))}>Fermer</button>
    </section>
  )
}
