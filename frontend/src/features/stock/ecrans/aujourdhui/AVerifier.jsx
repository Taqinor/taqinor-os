import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import useEnvois from '../../commun/useEnvois'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatLecture } from '../../commun/Pieces'
import { compte, jour, nombreDe, pluriel, quantite, uniteDe } from '../../commun/mots'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { A_DROITE, equipe } from './textes'
import Pannes from './Pannes'
import { frenchError } from '../../../../lib/frenchError'

/* La carte « À vérifier » : les comptages à valider, les demandes des équipes, puis les points à régler. */

const nomComptage = (c) => (/^allée /i.test(c.intitule ?? '') ? `de l'${c.intitule[0].toLowerCase()}${c.intitule.slice(1)}` : c.intitule || c.lieu || c.reference)

function Comptage({ comptage: c, valide }) {
  const ecarts = compte(c.ecarts, 'écart')
  const suite = c.ecarts ? ` ${c.ecarts > 1 ? `Les ${ecarts} sont` : "L'écart est"} à valider${valide ? ' par vous' : ''}.` : ''
  return (
    <Link className="aj-point" to={`/stock/inventaire?comptage=${c.id}`}>
      <span className="aj-point__icone" aria-hidden="true"><Icone nom="liste" taille={20} trait={2} /></span>
      <span className="aj-point__textes">
        <strong>Comptage {nomComptage(c)}{c.ecarts ? ` : ${ecarts}` : ''}</strong>
        <span>{c.comptes} {pluriel(c.comptes, 'article compté', 'articles comptés')} sur {c.total}{c.par ? `, par ${c.par}` : ''}.{suite}</span>
      </span>
      <Icone nom="droite" taille={18} trait={2} />
    </Link>
  )
}

/* La ligne mène à un geste réel (commander, sinon charger) ; sans geste permis, elle reste lisible. */
function Demande({ demande: d, commandes, droits }) {
  const vers = d.deja_compris && droits.commander ? '/stock/achats'
    : droits.charger && d.installation_id ? `/stock/mouvements?geste=charger&chantier=${d.installation_id}` : null
  const articles = d.articles ?? []
  const quoi = articles.map((x) => nombreDe(x.quantite, x)).join(', ')
  const propose = articles.length === 1 ? commandes.find((x) => x.produit_id === articles[0].produit_id) : null
  const combien = propose?.quantite ? `les ${quantite(propose.quantite, uniteDe(propose))}` : 'les articles'
  const compris = d.deja_compris === true ? ` Déjà compris dans ${combien} à\u00a0commander.`
    : d.deja_compris === false ? " Pas compris dans ce qu'on propose de commander." : ''
  const phrase = quoi ? `${quoi}${d.chantier ? ` pour ${d.chantier}` : ''}.` : d.chantier ? `Pour ${d.chantier}.` : ''
  const contenu = (
    <>
      <span className="aj-point__icone" aria-hidden="true"><Icone nom="message" taille={20} trait={2} /></span>
      <span className="aj-point__textes">
        <strong>Demande{equipe(d.equipe) ? ` de l'${equipe(d.equipe)}` : ''}</strong>
        <span>{phrase}{compris}</span>
      </span>
    </>
  )
  if (!vers) return <div className="aj-point">{contenu}</div>
  return (
    <Link className="aj-point" to={vers}>
      {contenu}
      <Icone nom="droite" taille={18} trait={2} />
    </Link>
  )
}

function Point({ point, auj, regle, peutRegler, onRegle }) {
  const { envoyer } = useEnvois()
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState(null)
  // Une clé par choix, tenue tant que la ligne est là : deux appuis ou une panne ne font qu'un geste.
  const [cles] = useState(() => ({ garder: makeOpId(), rendre: makeOpId(), regler: makeOpId() }))
  const regler = async (decision) => {
    setOccupe(true)
    setRefus(null)
    try {
      const reponse = await envoyer({ titre: 'Point réglé', methode: 'post', url: adresses.regler(point.id), corps: { note: '', decision }, cle: cles[decision ?? 'regler'] })
      onRegle(point.id, reponse.etat)
    } catch (erreur) {
      setRefus(frenchError(erreur, "Le stock n'a pas répondu."))
    } finally {
      setOccupe(false)
    }
  }
  const choix = point.type === 'trop_recu' ? [['Garder', 'garder'], ['Rendre', 'rendre']] : [['Régler', null]]
  return (
    <div className="aj-point">
      <span className="aj-point__icone" aria-hidden="true"><Icone nom="message" taille={20} trait={2} /></span>
      <span className="aj-point__textes">
        <strong>{point.message}</strong>
        {refus ? <span role="alert">{refus}</span> : <span>{[point.produit?.nom, point.installation?.nom, point.par?.nom, point.cree_le && jour(point.cree_le, { auj })].filter(Boolean).join(', ')}</span>}
      </span>
      {regle ? <span role="status" className="aj-point__fait">{regle === 'garde' ? 'À envoyer' : 'Enregistré'}</span>
        : peutRegler ? choix.map(([mot, decision]) => (
          <button key={mot} type="button" className="st-bouton st-bouton--contour aj-bouton" disabled={occupe} onClick={() => regler(decision)}>{mot}</button>
        )) : null}
    </div>
  )
}

export default function AVerifier({ donnees, auj, relire }) {
  const { a_verifier: aVerifier, comptages, demandes, droits = {} } = donnees
  const commandes = (donnees.a_commander?.fournisseurs ?? []).flatMap((f) => f.articles)
  const [regles, setRegles] = useState({})
  const [voirTout, setVoirTout] = useState(false)
  // La lecture du jour ne sert que les premiers points : les autres se lisent à la demande, toutes pages.
  const tout = useLecture(voirTout ? lectures.aVerifierTous : null)
  const enPanne = A_DROITE.some((s) => donnees.sections_en_erreur?.includes(s))
  if (!aVerifier && !comptages && !demandes?.length && !enPanne) return null
  const lignes = tout.donnees ?? aVerifier?.lignes ?? []
  const autres = tout.donnees ? 0 : Math.max(0, (aVerifier?.total ?? 0) - lignes.length)
  const voir = lignes.length ? (autres > 1 ? `Voir les ${quantite(autres)} autres` : "Voir l'autre")
    : autres > 1 ? `Voir les ${quantite(autres)} points` : 'Voir le point'
  return (
    <section className="st-carte aj-verifier" aria-labelledby="aj-verifier">
      <header><h2 id="aj-verifier">À vérifier</h2></header>
      <div className="aj-defile" role="group" aria-labelledby="aj-verifier" tabIndex={0}>
        {(comptages ?? []).map((c) => <Comptage key={c.id} comptage={c} valide={droits.appliquer_un_ecart} />)}
        {(demandes ?? []).map((d) => <Demande key={d.id} demande={d} commandes={commandes} droits={droits} />)}
        {lignes.map((p) => (
          <Point key={p.id} point={p} auj={auj} regle={regles[p.id]} peutRegler={droits.gerer_le_magasin}
            onRegle={(id, etat) => setRegles((r) => ({ ...r, [id]: etat }))} />
        ))}
        <Pannes donnees={donnees} parmi={A_DROITE} relire={relire} />
        {autres && !voirTout ? <button type="button" className="st-bouton st-bouton--contour aj-bouton aj-voir" onClick={() => setVoirTout(true)}>{voir}</button> : null}
        <EtatLecture chargement={tout.chargement} erreur={tout.erreur ? "Les autres points n'ont pas pu se charger." : null} relire={tout.relire} />
      </div>
      {autres && !lignes.length ? <p className="aj-pied">{compte(autres, 'point')} à vérifier.</p> : null}
      {aVerifier && !aVerifier.total ? (
        <p className="aj-pied"><Icone nom="coche" taille={18} trait={2.2} />Aucun chargement ni sortie à vérifier.</p>
      ) : null}
    </section>
  )
}
