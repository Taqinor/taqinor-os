import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { adresses } from '../../commun/api'
import { heure, quantite } from '../../commun/mots'
import { montant, quantiteNommee, raison } from './donnees'

/* Stock L5 — Achats : relire puis envoyer. Le bon est créé en brouillon ; il n'est dit « envoyé » que si le courriel
   est parti, ou si la personne confirme que WhatsApp est parti. */
export default function Envoi({ groupe, contact, fiches, lignes, voitPrix, envoyer, creer, cleDe, onPartie, onFermer }) {
  const [choix, setCanal] = useState(null)
  const canal = choix ?? (!contact || contact.email || !contact.telephone ? 'courriel' : 'whatsapp')
  const [etape, setEtape] = useState({ nom: 'relire' })
  const [bon, setBon] = useState(null)
  const verrou = useRef(false)
  const total = lignes.every((l) => l.prix !== null) ? lignes.reduce((s, l) => s + l.q * l.prix, 0) : null

  /* Un seul geste à la fois : le double appui ne part qu'une fois. */
  const tenter = async (geste) => {
    if (verrou.current) return
    verrou.current = true
    setEtape((e) => ({ ...e, encours: true, erreur: null }))
    try { await geste() } catch (err) { setEtape((e) => ({ ...e, encours: false, erreur: raison(err), ancien: err.ancien })) }
    verrou.current = false
  }
  /* Rien n'est gardé sur le téléphone : « envoyée » ne se dit qu'après la réponse du serveur. */
  const engager = (titre, url, corps, nom) => envoyer({ titre, url, corps, cle: cleDe(nom), gardable: false })
  const partir = () => tenter(async () => {
    const cree = bon ?? await creer(lignes)
    setBon(cree)
    const { id } = cree
    if (canal === 'courriel') {
      await engager('Envoi par courriel', adresses.courriel(id), {}, `courriel:${id}`)
      setEtape({ nom: 'envoyee', par: 'courriel', a: new Date().toISOString() })
      onPartie()
    } else {
      const { donnees } = await engager('Message WhatsApp', adresses.whatsapp(id), { marquer: false }, `whatsapp:${id}`)
      const lien = donnees.wa_link ?? donnees.wa_url
      window.open(lien, '_blank', 'noopener')
      setEtape({ nom: donnees.statut === 'envoye' ? 'marquee' : 'demander', lien })
      if (donnees.statut === 'envoye') onPartie()
    }
  })
  const confirmer = () => tenter(async () => {
    await engager('Commande envoyée', adresses.confirmerEnvoi(bon.id), { canal: 'whatsapp' }, `confirmer:${bon.id}`)
    setEtape({ nom: 'envoyee', par: 'WhatsApp', a: new Date().toISOString() })
    onPartie()
  })
  const coordonnee = (adresse) => (contact ? adresse || 'non renseigné' : 'inconnu')

  const lienBon = bon && <Link className="st-bouton st-bouton--lien" to={`/stock/bons-commande-fournisseur?ref=${bon.reference}`}>Ouvrir le bon {bon.reference}</Link>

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
            {[['courriel', 'Courriel', contact?.email], ['whatsapp', 'WhatsApp', contact?.telephone]].map(([code, mot, adresse]) => (
              <button type="button" role="radio" aria-checked={canal === code} key={code} disabled={!adresse || etape.encours} onClick={() => setCanal(code)} className="st-bouton st-bouton--contour">
                {canal === code ? '✓ ' : ''}{mot} : {coordonnee(adresse)}
              </button>
            ))}
          </div>
          {!contact && (fiches.chargement
            ? <p className="st-achats__avis" role="status">Lecture de la fiche du fournisseur…</p>
            : (
              <p className="st-achats__avis" data-ton="manque" role="alert">
                La fiche du fournisseur ne s&apos;est pas lue : courriel et téléphone inconnus.
                <button type="button" className="st-bouton st-bouton--discret" onClick={fiches.relire}>Réessayer</button>
              </p>
            ))}
          <p className="st-achats__avis">{canal === 'courriel' ? 'Le bon de commande part en pièce jointe.' : 'WhatsApp s\'ouvre avec le message et le lien du bon.'}</p>
          {etape.erreur && (
            <p className="st-achats__avis" data-ton="manque" role="alert">
              Pas partie : {etape.erreur} {bon ? `Le bon ${bon.reference} est gardé en brouillon.` : etape.ancien ? `Le brouillon ${etape.ancien} n'a pas été mis à jour.` : "La création du bon n'a pas abouti."}
            </p>
          )}
          <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours || !(canal === 'courriel' ? contact?.email : contact?.telephone)} onClick={partir}>
            {etape.encours ? 'Envoi en cours…' : etape.erreur ? 'Réessayer' : `Envoyer par ${canal === 'courriel' ? 'courriel' : 'WhatsApp'}`}
          </button>
        </>
      )}
      {etape.nom === 'demander' && (
        <>
          <p>WhatsApp est ouvert avec le message prêt. L&apos;avez-vous envoyé ?</p>
          <a className="st-bouton st-bouton--lien" href={etape.lien} target="_blank" rel="noreferrer">Rouvrir WhatsApp</a>
          {etape.erreur && <p className="st-achats__avis" data-ton="manque" role="alert">Pas notée envoyée : {etape.erreur}</p>}
          <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours} onClick={confirmer}>Oui, envoyée</button>
          <button type="button" className="st-bouton st-bouton--contour" disabled={etape.encours} onClick={() => setEtape({ nom: 'pas_partie' })}>Pas partie</button>
        </>
      )}
      {etape.nom === 'marquee' && (
        <>
          <p role="status" className="st-achats__ok">Marquée envoyée par le serveur.</p>
          <p className="st-achats__avis">WhatsApp est ouvert avec le message prêt.</p>
          <a className="st-bouton st-bouton--lien" href={etape.lien} target="_blank" rel="noreferrer">Rouvrir WhatsApp</a>
        </>
      )}
      {etape.nom === 'pas_partie' && <p role="status">Pas partie : la commande reste en brouillon.</p>}
      {etape.nom === 'envoyee' && <p role="status" className="st-achats__ok">Envoyée à {heure(etape.a)} par {etape.par}.</p>}
      {lienBon}
      <button type="button" className="st-bouton st-bouton--discret" disabled={etape.encours} onClick={() => onFermer(Boolean(bon))}>Fermer</button>
    </section>
  )
}
