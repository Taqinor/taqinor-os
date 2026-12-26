import { useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { adresses, lectures } from '../../commun/api'
import { EtatLecture } from '../../commun/Pieces'
import { compte, nomCourt, quantite } from '../../commun/mots'
import useEnvois from '../../commun/useEnvois'
import useLecture from '../../commun/useLecture'
import { Fait } from './CarteEtape'

/* Étape 4 : le seuil proposé avec sa raison. Rien ne s'applique seul : un appui par article, la valeur corrigeable. */
function Ligne({ a, ecrit }) {
  const { envoyer } = useEnvois()
  const [valeur, setValeur] = useState(a.proposition?.valeur == null ? '' : String(a.proposition.valeur))
  const [refus, setRefus] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const nom = nomCourt(a) || a.nom
  const accepter = async () => {
    setOccupe(true); setRefus(null)
    try {
      await envoyer({ titre: `Seuil ${nom}`, methode: 'patch', url: adresses.produit(a.produit_id), corps: { seuil_alerte: valeur.trim().replace(',', '.') }, gardable: false })
      await ecrit()
    } catch (e) {
      setRefus(frenchError(e, "Le seuil n'a pas été enregistré."))
    }
    setOccupe(false)
  }
  return (
    <li>
      <div>
        <strong>{nom}</strong>
        <span>{a.proposition?.valeur != null ? a.proposition.origine : 'À vous de dire.'}</span>
        <span>Disponible : {quantite(a.disponible, a.unite)}</span>
        {refus ? <p role="alert">{refus}</p> : null}
      </div>
      <input type="text" inputMode="decimal" aria-label={`Seuil de ${nom}`} value={valeur} onChange={(e) => setValeur(e.target.value)} />
      <button type="button" className="st-bouton dm-doux" disabled={occupe || !valeur.trim()} onClick={accepter}>Accepter</button>
    </li>
  )
}

export default function CarteSeuils({ etape, permis, relire }) {
  const seuils = useLecture(lectures.seuils)
  const aDefinir = seuils.donnees?.filter((a) => a.etat === 'seuil_a_definir')
  const ecrit = async () => { await seuils.relire(); relire() }
  return (
    <section className="st-carte dm-seuils" aria-label="Seuils">
      <h2>{aDefinir ? compte(aDefinir.length, 'seuil à définir', 'seuils à définir') : 'Seuils'}</h2>
      <EtatLecture chargement={seuils.chargement} erreur={seuils.erreur} relire={seuils.relire}
        vide={aDefinir && !aDefinir.length ? 'Aucun seuil à définir.' : null} />
      <ul>{aDefinir?.map((a) => <Ligne key={a.produit_id} a={a} ecrit={ecrit} />)}</ul>
      <Fait etape={etape.servi && { ...etape.servi, cle: etape.cle }} permis={permis} relire={relire} />
    </section>
  )
}
