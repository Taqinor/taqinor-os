import { ArrowRight } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { PARAM_ONGLET } from '../atelier/onglets'
import { cibleDuMotifDuree, phraseDuMotifDuree } from './LigneSurLaDuree.helpers'
import { lienManque } from './lienManque'

/* LE PIED de l'étape Résultats (maquette Resultats.dc.html, rangée 3) : le bouton doré de l'étape suivante et,
   quand la durée est omise, son MOTIF servi. ACAL1302 (D-ACAL-233, la maquette v2 fait foi) : « Année basse … »
   et « Dans N ans … » ne sont PLUS au pied, ils sont les deux pastilles de la tuile de tête (`TuilesResultat`) ;
   `lecturesSurLaDuree.js` est leur UNE source (valeurs SERVIES : `production.total.p90_kwh`, dernière ligne de
   `production.projection`) : une valeur non servie (ou pas publiée : résultat incomplet) est omise, jamais
   « non calculée » ni un tiret. Le bouton est l'action de l'étape reçue du shell (`action` = {libelle, onClick}) ;
   sans elle, il ouvre l'étape Documents par l'URL, comme le rail le fait. */
export default function PiedResultats({ production, action = null }) {
  const [parametres, setParametres] = useSearchParams()
  const { id } = useParams()
  // ACAL1634 (revue) — la durée omise DIT pourquoi (le motif servi) et, quand un champ la règle, y mène : le même
  // motif et le même lien que la ligne « sur la durée » de l'onglet Production (jamais « Dans N ans » sans cause).
  const motifDuree = production?.duree_de_vie?.motif_omission || ''
  const cibleMotif = cibleDuMotifDuree(motifDuree)
  const versDocuments = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, 'documents')
    setParametres(suivants)
  }
  const libelle = action?.libelle || 'Préparer les documents'
  const contenu = (<>{libelle}<ArrowRight size={18} aria-hidden="true" /></>)
  return (
    <div className="cal-res-pied" data-testid="cal-resultats-pied">
      <span className="cal-res-pied-ligne">
        {motifDuree && (
          <span data-testid="cal-resultats-pied-motif">
            {phraseDuMotifDuree(motifDuree, production?.duree_de_vie?.horizon_annees)}
            {cibleMotif && id && (
              <>{' '}<Link to={lienManque(id, cibleMotif.cible)} className="underline">{cibleMotif.libelle}</Link></>
            )}
          </span>
        )}
      </span>
      <button type="button" className="cal-res-cta" onClick={action?.onClick ?? versDocuments}>{contenu}</button>
    </div>
  )
}
