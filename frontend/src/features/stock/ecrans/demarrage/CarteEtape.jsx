import { useState } from 'react'
import { Link } from 'react-router-dom'
import { frenchError } from '../../../../lib/frenchError'
import { adresses } from '../../commun/api'
import { lieu } from '../../commun/mots'
import useEnvois from '../../commun/useEnvois'

/* « C'est fait » : écrit pour toute la société ; le refus du serveur (lieux pas comptés) est dit en clair. */
export function Fait({ etape, permis, relire, pret = true }) {
  const { envoyer } = useEnvois()
  const [refus, setRefus] = useState(null)
  if (!etape) return null
  if (etape.etat === 'fait') return <p className="dm-fait" role="status">Étape faite{etape.termine?.par ? ` par ${etape.termine.par}` : ''}.</p>
  if (!permis) return null
  const marquer = async () => {
    setRefus(null)
    try {
      await envoyer({ titre: etape.titre, methode: 'post', url: adresses.etapeDemarrage(etape.cle), corps: { etat: 'fait' }, gardable: false })
      relire()
    } catch (e) {
      setRefus(e?.response?.data?.detail || frenchError(e, "L'étape n'a pas été enregistrée."))
    }
  }
  return (
    <>
      {refus ? <p className="dm-refus" role="alert">{refus}</p> : null}
      <button type="button" className={`st-bouton ${pret ? 'st-bouton--or' : 'st-bouton--contour'}`} onClick={marquer}>C&apos;est fait</button>
    </>
  )
}

/* Étapes 2 et 3 : ce que le serveur sait des lieux et des comptages. */
export default function CarteEtape({ etape, lieux, guide, relire }) {
  const comptage = etape.cle === 'comptage'
  const lignes = comptage ? guide?.comptage : lieux
  // Tant qu'un lieu reste à compter, le serveur refuse « C'est fait » : le geste mis en avant est l'inventaire.
  const reste = comptage && Boolean(guide?.comptage?.some((l) => l.etat !== 'fait'))
  return (
    <section className="st-carte dm-etape-carte" aria-label={etape.titre}>
      <h2>{etape.titre}</h2>
      <p>{etape.texte}</p>
      <ul>
        {lignes?.map((l) => (
          <li key={l.id}><strong>{lieu(l.nom)}</strong>{comptage ? <span>{l.comptes ? `${l.comptes} comptés sur ${l.total}` : 'pas encore compté'}</span> : null}</li>
        ))}
      </ul>
      {comptage ? <Link className={`st-bouton ${reste ? 'st-bouton--or' : 'st-bouton--contour'}`} to="/stock/inventaire">Ouvrir l&apos;inventaire</Link> : null}
      <Fait etape={etape.servi && { ...etape.servi, cle: etape.cle }} permis={guide?.avancer} relire={relire} pret={!reste} />
    </section>
  )
}
