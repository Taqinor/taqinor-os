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
   sans elle, il ouvre l'étape Documents par l'URL, comme le rail le fait.
   Lot 69 (maquette v2) — le titre n'est pas « Ce que ce résultat suppose » : en Guidé ce titre appartient au bloc unique du corps (D-ACAL-260). `pastilles` : les NOMS des pertes que le résultat suppose, servies par la cascade (`lignesPertes`) ;
   une perte non servie n'a pas de pastille, aucune servie ⇒ pas de bloc. `onVoirSources` : « Voir les sources » ouvre le détail. */
export default function PiedResultats({ production, action = null, pastilles = [], publiees = 0, onVoirSources = null }) {
  const [parametres, setParametres] = useSearchParams()
  const { id } = useParams()
  // ACAL1634 (revue) — la durée omise DIT pourquoi (le motif servi) et, quand un champ la règle, y mène : le même
  // motif et le même lien que la ligne « sur la durée » de l'onglet Production (jamais « Dans N ans » sans cause).
  const motifDuree = production?.duree_de_vie?.motif_omission || ''
  const cibleMotif = cibleDuMotifDuree(motifDuree)
  const [phrase, champs = ''] = phraseDuMotifDuree(motifDuree, production?.duree_de_vie?.horizon_annees).split(/ (?=Non renseigné)/)
  const versDocuments = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, 'documents')
    setParametres(suivants)
  }
  const libelle = action?.libelle || 'Préparer les documents'
  const contenu = (<>{libelle}<ArrowRight size={18} aria-hidden="true" /></>)
  // Lot 92 (maquette v2) — avec « Ce que ce résultat suppose », la ligne de durée tient DANS cette carte (une seule carte et le bouton).
  const ligne = (
    <span className="cal-res-pied-ligne">
      {motifDuree && (
        <span data-testid="cal-resultats-pied-motif">
          {/* L93 (maquette v2) — une seule ligne : les champs à remplir restent lus et en info-bulle, le lien y mène. */}
          <span title={champs || undefined}>{phrase}</span>{champs && <span className="sr-only"> {champs}</span>}
          {cibleMotif && id && (
            <>{' '}<Link to={lienManque(id, cibleMotif.cible)} className="underline">{cibleMotif.libelle}</Link></>
          )}
        </span>
      )}
    </span>
  )
  return (
    <div className="cal-res-pied" data-testid="cal-resultats-pied">
      {pastilles.length > 0 && (
        <section className="cal-res-pied-suppose" data-zone="pied-suppose" aria-labelledby="cal-res-pied-suppose-titre">
          <span className="cal-res-pied-suppose-titres">
            <span id="cal-res-pied-suppose-titre" className="cal-res-pied-suppose-titre">Ce que ce résultat suppose</span>
            <span className="cal-res-pied-suppose-sous">
              {publiees === pastilles.length // chaque perte du bloc vient d'une valeur publiée : dit comme la maquette
                ? (publiees === 1 ? '1 valeur publiée, pas mesurée sur ce chantier' : `${publiees} valeurs publiées, pas mesurées sur ce chantier`)
                : pastilles.length === 1 ? '1 perte appliquée au calcul' : `${pastilles.length} pertes appliquées au calcul`}
            </span>
          </span>
          <ul className="cal-res-pied-pastilles">
            {pastilles.map((nom) => (
              <li key={nom} className="cal-res-pied-pastille"><span aria-hidden="true" />{nom}</li>))}
          </ul>
          {onVoirSources && (
            <button type="button" className="cal-res-lien cal-res-pied-sources" onClick={onVoirSources}>Voir les sources</button>
          )}
          {ligne}
        </section>
      )}
      {pastilles.length === 0 && ligne}
      <button type="button" className="cal-res-cta" onClick={action?.onClick ?? versDocuments}>{contenu}</button>
    </div>
  )
}
