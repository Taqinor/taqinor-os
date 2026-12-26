import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toNumber } from '../../../../lib/format'
import { adresses } from '../../commun/api'
import { heure, jour, quantite } from '../../commun/mots'
import { montant, phraseEnvoi, quantiteNommee, raison, sansReponse } from './donnees'

const prixDit = (v) => (toNumber(v) > 0 ? toNumber(v) : null)
/* Ce que porte le bon sur le serveur, dans la forme des lignes affichées. */
const duServeur = (bon, lignes) => (bon.lignes ?? []).map((l) => ({
  cle: l.id, q: toNumber(l.quantite), prix: prixDit(l.prix_achat_unitaire),
  article: lignes.find((x) => x.article.produit_id === l.produit)?.article ?? { produit_id: l.produit, nom: l.produit_nom || l.designation || `Article n° ${l.produit}` },
}))
const signature = (lignes, voitPrix) => lignes.map((l) => `${l.article.produit_id}:${toNumber(l.q)}:${voitPrix ? prixDit(l.prix) : ''}`).sort().join()

/* Stock L5 — Achats : relire puis envoyer. Le bon est créé en brouillon ; il est relu sur le serveur avant de partir,
   et ce qui s'affiche est ce qu'il porte. Il n'est dit « envoyé » que si le serveur le dit, ou si la personne confirme
   que WhatsApp est parti. */
/* Un collègue l'a envoyée avant : son nom et son heure, le jour en plus quand ce n'est pas aujourd'hui. */
const dejaPartie = ({ par, le }, auj) => {
  const leJour = le && le.slice(0, 10) !== auj ? `, ${jour(le.slice(0, 10), { relatif: false, auj })}` : ''
  return `Déjà envoyée par ${par}${leJour}${le ? ` à ${heure(le)}` : ''}.`
}

export default function Envoi({ groupe, contact, fiches, lignes, voitPrix, envoyer, creer, relireBon, cleDe, cleFinie, auj, incertain, onIncertain, onPartie, onFermer }) {
  const [choix, setCanal] = useState(null)
  const canal = choix ?? (!contact || contact.email || !contact.telephone ? 'courriel' : 'whatsapp')
  const [etape, setEtape] = useState({ nom: incertain ? 'incertaine' : 'relire' })
  const [bon, setBon] = useState(incertain)
  const [servies, setServies] = useState(null)
  const verrou = useRef(false)
  const montrees = servies ?? lignes
  const total = montrees.every((l) => l.prix !== null) ? montrees.reduce((s, l) => s + l.q * l.prix, 0) : null

  /* Un seul geste à la fois : le double appui ne part qu'une fois. */
  const tenter = async (geste) => {
    if (verrou.current) return
    verrou.current = true
    setEtape((e) => ({ ...e, encours: true, erreur: null }))
    try { await geste(); setEtape((e) => ({ ...e, encours: false })) } catch (err) { setEtape((e) => ({ ...e, encours: false, erreur: raison(err), ancien: err.ancien, dit: Boolean(err.phrase), muet: !err.phrase && sansReponse(err) })) }
    verrou.current = false
  }
  /* Rien n'est gardé sur le téléphone : « envoyée » ne se dit qu'après la réponse du serveur. */
  const engager = (titre, url, corps, nom) => envoyer({ titre, url, corps, cle: cleDe(nom), gardable: false })
  const lire = (id) => relireBon(id).then((b) => b, () => null)
  const dejaEnvoyee = (envoi) => { setEtape({ nom: 'confirmee', envoi }); onPartie() }
  const partir = (renvoyer = false) => tenter(async () => {
    const cree = bon ?? await creer(lignes)
    setBon(cree)
    const { id } = cree
    const servi = await lire(id)
    if (!servi) throw { phrase: `Le bon ${cree.reference} n'a pas pu se relire : rien n'a été envoyé.` }
    if (servi.statut === 'envoye') { dejaEnvoyee(servi.envoi); return }
    const porte = duServeur(servi, lignes)
    if (signature(porte, voitPrix) !== signature(montrees, voitPrix)) {
      setServies(porte)
      setEtape({ nom: 'relire' })
      throw { phrase: "Le bon ne porte pas ce qui était affiché : relisez les lignes et le total, puis envoyez." }
    }
    /* Renvoyer après un doute : toujours par courriel, avec l'accord donné et une clé neuve. */
    if (canal === 'courriel' || renvoyer) {
      try {
        if (renvoyer) cleFinie(`courriel:${id}`)
        await engager('Envoi par courriel', adresses.courriel(id), renvoyer ? { renvoyer: true } : {}, `courriel:${id}`)
      } catch (e) {
        const { code, detail } = e.response?.data ?? {}
        if (code === 'envoi_inconnu') { onIncertain(cree); setEtape({ nom: 'incertaine', detail }); return }
        if (code === 'envoi_en_cours') { setEtape({ nom: 'relire', attente: detail }); return }
        /* Un refus que le serveur a noté se rejoue avec la même clé : l'essai suivant en prend une neuve. */
        if (!sansReponse(e)) cleFinie(`courriel:${id}`)
        if (!sansReponse(e)) { setEtape({ nom: 'relire' }); throw e }
        onIncertain(cree)
        await constater(cree)
        return
      }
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
  /* Le bon relu : envoyé, il est parti ; sinon on ne sait toujours pas. */
  const constater = async (cible) => {
    const servi = await lire(cible.id)
    if (servi?.statut === 'envoye') dejaEnvoyee()
    else setEtape({ nom: 'incertaine', lu: Boolean(servi) })
  }
  const confirmer = () => tenter(async () => {
    try {
      await engager('Commande envoyée', adresses.confirmerEnvoi(bon.id), { canal: 'whatsapp' }, `confirmer:${bon.id}`)
    } catch (e) {
      if ((await lire(bon.id))?.statut !== 'envoye') throw e
    }
    setEtape({ nom: 'envoyee', par: 'WhatsApp', a: new Date().toISOString() })
    onPartie()
  })
  const coordonnee = (adresse) => (contact ? adresse || 'non renseigné' : 'inconnu')

  const lienBon = bon && <Link className="st-bouton st-bouton--lien" to={`/stock/bons-commande-fournisseur?ref=${bon.reference}`}>Ouvrir le bon {bon.reference}</Link>

  return (
    <section className="st-carte st-achats__envoi" aria-label={`Commande pour ${groupe.nom}`}>
      <h2>Commande pour {groupe.nom}</h2>
      <ul>
        {montrees.map((l) => (
          <li key={l.cle ?? l.article.produit_id}>
            <span>{quantiteNommee(l.q, l.article)}</span>
            {voitPrix && <span>{l.prix === null ? 'prix à renseigner' : `${quantite(l.q)} × ${montant(l.prix)} = ${montant(l.q * l.prix)} DH`}</span>}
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
          {etape.attente && <p className="st-achats__avis" role="status">{etape.attente}</p>}
          <p className="st-achats__avis">{canal === 'courriel' ? 'Le bon de commande part en pièce jointe.' : 'WhatsApp s\'ouvre avec le message et le lien du bon.'}</p>
          {etape.erreur && (
            <p className="st-achats__avis" data-ton="manque" role="alert">
              Pas partie : {etape.erreur} {bon ? `Le bon ${bon.reference} est gardé en brouillon.` : etape.ancien ? `Le brouillon ${etape.ancien} n'a pas été mis à jour.` : etape.dit ? null : etape.muet ? "Rien n'a été envoyé ; si le bon a été créé, il sera repris." : "La création du bon n'a pas abouti."}
            </p>
          )}
          <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours || !(canal === 'courriel' ? contact?.email : contact?.telephone)} onClick={() => partir()}>
            {etape.encours ? 'Envoi en cours…' : etape.erreur ? 'Réessayer' : `Envoyer par ${canal === 'courriel' ? 'courriel' : 'WhatsApp'}`}
          </button>
        </>
      )}
      {etape.nom === 'incertaine' && (
        <>
          <p className="st-achats__avis" data-ton="manque" role="alert">
            {etape.detail ?? (bon.envoi?.etat === 'inconnu' && etape.lu === undefined
              ? phraseEnvoi(bon.envoi, auj).replace(/^o/, 'O')
              : `On ne sait pas si le courriel est parti.${etape.lu === true ? ` Le serveur montre le bon ${bon.reference} encore en brouillon.` : etape.lu === false ? ` Le bon ${bon.reference} n'a pas pu se relire.` : ''}`)}
            {etape.erreur ? ` ${etape.erreur}` : ''}
          </p>
          <button type="button" className="st-bouton st-bouton--contour" disabled={etape.encours} onClick={() => tenter(() => constater(bon))}>Relire le bon</button>
          {etape.accord
            ? (
              <>
                <p className="st-achats__avis">Le fournisseur pourrait recevoir la commande deux fois. Renvoyer quand même ?</p>
                <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours} onClick={() => partir(true)}>Oui, renvoyer</button>
                <button type="button" className="st-bouton st-bouton--contour" disabled={etape.encours} onClick={() => setEtape((e) => ({ ...e, accord: false }))}>Non</button>
              </>
            )
            : <button type="button" className="st-bouton st-bouton--or" disabled={etape.encours || !contact?.email} onClick={() => setEtape((e) => ({ ...e, accord: true }))}>Renvoyer quand même</button>}
        </>
      )}
      {etape.nom === 'confirmee' && <p role="status" className="st-achats__ok">{etape.envoi?.par ? dejaPartie(etape.envoi, auj) : `Envoyée : le serveur marque le bon ${bon.reference} envoyé.`}</p>}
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
