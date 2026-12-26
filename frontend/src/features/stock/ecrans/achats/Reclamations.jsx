import { useState } from 'react'
import { Link } from 'react-router-dom'
import { normalizePhoneE164 } from '../../../../lib/format'
import { adresses } from '../../commun/api'
import { compte } from '../../commun/mots'
import { EtatLecture } from '../../commun/Pieces'
import { quantiteNommee, raison } from './donnees'

/* Stock L5 — Achats : les réclamations ouvertes (articles abîmés), et les retours à valider. « Relancer » ouvre
   WhatsApp avec un message prêt : rien n'est envoyé ni noté. « Réglée » clôt la réclamation sur le serveur. */
const ATTENDU = { remplacement: 'un remplacement', avoir: 'un avoir', remboursement: 'un remboursement' }
const SUITE = { garde: 'à part chez nous', refuse: 'refus au livreur' }

const depuis = (jours) => (jours > 0 ? `depuis ${compte(jours, 'jour')}` : "depuis aujourd'hui")
const attente = (r) => (ATTENDU[r.attente]
  ? `On attend ${ATTENDU[r.attente]} ${depuis(r.jours)}`
  : `Remplacement ou avoir à décider, ${depuis(r.jours)}`)

const message = (r) => [
  `Bonjour ${r.fournisseur ?? ''}`.trim() + ',',
  `Commande ${r.bon_commande.reference} : ${quantiteNommee(r.quantite, { nom: r.nom })}, abîmé à la livraison.`,
  r.numeros_serie?.length ? `Numéros de série : ${r.numeros_serie.join(', ')}.` : null,
  ATTENDU[r.attente] ? `Nous attendons ${ATTENDU[r.attente]}. Pouvez-vous nous dire où cela en est ?` : 'Comment régler cela : remplacement ou avoir ?',
  'Merci.',
].filter(Boolean).join('\n')

function Reclamation({ r, telephone, retours, droits, envoyer, cleDe, cleFinie, onReglee }) {
  const [demande, setDemande] = useState(false)
  const [encours, setEncours] = useState(false)
  const [avis, setAvis] = useState(null)
  const numero = normalizePhoneE164(telephone)
  const photos = r.photos?.length
  const clore = async () => {
    const nom = `regler:${r.id}`
    setEncours(true)
    setAvis(null)
    try {
      await envoyer({ titre: 'Réclamation réglée', url: adresses.reglerReclamation(r.id), corps: { clore: true }, cle: cleDe(nom), gardable: false })
      cleFinie(nom)
      setDemande(false)
      onReglee()
    } catch (e) {
      if (e?.response) cleFinie(nom)
      setAvis({ ton: 'manque', texte: `La réclamation n'est pas close : ${raison(e)}` })
    }
    setEncours(false)
  }
  const relancer = () => {
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(message(r))}`, '_blank', 'noopener')
    setAvis({ texte: 'WhatsApp est ouvert avec le message prêt.' })
  }
  return (
    <>
      <p><b>{r.fournisseur ?? 'Fournisseur non renseigné'}</b></p>
      <p className="st-achats__motif">
        {[quantiteNommee(r.quantite, { nom: r.nom }), SUITE[r.suite], photos ? compte(photos, 'photo') : null].filter(Boolean).join(', ')}
      </p>
      <p className="st-achats__attente"><b>{attente(r)}</b></p>
      {r.numeros_serie?.length > 0 && <p className="st-achats__numeros" title={r.numeros_serie.join(', ')}>N° {r.numeros_serie.join(', ')}</p>}
      {retours}
      {avis && <p role={avis.ton ? 'alert' : 'status'} data-ton={avis.ton}>{avis.texte}</p>}
      {demande && <p>Clore cette réclamation ?</p>}
      <span className="st-achats__ressort" />
      <div className="st-achats__clore">
        {demande ? (
          <>
            <button type="button" className="st-bouton st-bouton--nuit" disabled={encours} onClick={clore}>Oui, réglée</button>
            <button type="button" className="st-bouton st-bouton--discret" disabled={encours} onClick={() => { setDemande(false); setAvis(null) }}>Non</button>
          </>
        ) : (
          <>
            {droits.commander && numero
              ? <button type="button" className="st-bouton st-bouton--discret" onClick={relancer}>Relancer</button>
              : <Link className="st-bouton st-bouton--discret" to={`/stock/bons-commande-fournisseur?ref=${r.bon_commande.reference}`}>Voir la commande</Link>}
            {(droits.recevoir || droits.commander) && <button type="button" className="st-bouton st-bouton--discret" onClick={() => setDemande(true)}>Réglée</button>}
          </>
        )}
      </div>
    </>
  )
}

export default function Reclamations({ reclamations, retours, bons, contacts, ...gestes }) {
  const [toutes, setToutes] = useState(false)
  const liste = reclamations.donnees
  const aValider = (retours.donnees ?? []).filter((r) => r.statut === 'brouillon').length
  const telephoneDe = (r) => {
    const fournisseur = bons.find((b) => b.id === r.bon_commande.id)?.fournisseur
    return contacts.find((f) => f.id === fournisseur)?.telephone
  }
  const aRevoir = (
    <>
      {retours.erreur && (
        <div data-testid="achats-retours-erreur">
          <p>Retours à valider :</p>
          <EtatLecture erreur={retours.erreur} relire={retours.relire} />
        </div>
      )}
      {!retours.erreur && aValider > 0 && (
        <p>{compte(aValider, 'retour')} à valider · <Link to="/stock/retours-fournisseur">Voir</Link></p>
      )}
    </>
  )
  return (
    <section className="st-carte st-achats__tuile st-achats__reclamation" aria-label="Réclamations">
      <h3>{liste?.length ? `Réclamations · ${compte(liste.length, 'ouverte')}` : 'Réclamations'}</h3>
      <EtatLecture chargement={reclamations.chargement && !liste} erreur={reclamations.erreur} relire={reclamations.relire}
        vide={liste && liste.length === 0 ? 'Aucune réclamation ouverte' : null} />
      {(toutes ? liste : liste?.slice(0, 1))?.map((r, i) => (
        <Reclamation key={r.id} r={r} telephone={telephoneDe(r)} retours={i === 0 ? aRevoir : null} onReglee={reclamations.relire} {...gestes} />
      ))}
      {liste?.length > 1 && !toutes && (
        <button type="button" className="st-achats__autres" onClick={() => setToutes(true)}>Voir {compte(liste.length - 1, 'autre')}</button>
      )}
      {!liste?.length && aRevoir}
    </section>
  )
}
