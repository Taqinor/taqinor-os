import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import useEnvois from '../../commun/useEnvois'
import { adresses } from '../../commun/api'
import { compte, pluriel } from '../../commun/mots'
import { frenchError } from '../../../../lib/frenchError'

/* La carte « À vérifier » : les comptages à valider, puis les points que Reda règle. */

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

function Point({ point, regle, peutRegler, onRegle }) {
  const { envoyer } = useEnvois()
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState(null)
  const regler = async (decision) => {
    setOccupe(true)
    setRefus(null)
    try {
      const reponse = await envoyer({ titre: 'Point réglé', methode: 'post', url: adresses.regler(point.id), corps: { note: '', decision } })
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
        {refus ? <span role="alert">{refus}</span> : <span>{[point.produit?.nom, point.par?.nom].filter(Boolean).join(', ')}</span>}
      </span>
      {regle ? <span role="status" className="aj-point__fait">{regle === 'garde' ? 'À envoyer' : 'Enregistré'}</span>
        : peutRegler ? choix.map(([mot, decision]) => (
          <button key={mot} type="button" className="st-bouton st-bouton--contour aj-bouton" disabled={occupe} onClick={() => regler(decision)}>{mot}</button>
        )) : null}
    </div>
  )
}

export default function AVerifier({ donnees }) {
  const { a_verifier: aVerifier, comptages, droits = {} } = donnees
  const [regles, setRegles] = useState({})
  if (!aVerifier && !comptages) return null
  const lignes = aVerifier?.lignes ?? []
  return (
    <section className="st-carte aj-verifier" aria-labelledby="aj-verifier">
      <header><h2 id="aj-verifier">À vérifier</h2></header>
      <div className="aj-defile">
        {(comptages ?? []).map((c) => <Comptage key={c.id} comptage={c} valide={droits.appliquer_un_ecart} />)}
        {lignes.map((p) => (
          <Point key={p.id} point={p} regle={regles[p.id]} peutRegler={droits.gerer_le_magasin}
            onRegle={(id, etat) => setRegles((r) => ({ ...r, [id]: etat }))} />
        ))}
      </div>
      {aVerifier && !aVerifier.total ? (
        <p className="aj-pied"><Icone nom="coche" taille={18} trait={2.2} />Aucun chargement ni sortie à vérifier.</p>
      ) : null}
    </section>
  )
}
