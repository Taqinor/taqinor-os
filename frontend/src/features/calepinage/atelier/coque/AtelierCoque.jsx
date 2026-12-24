import AtelierPanneaux from '../../AtelierPanneaux'
import BuilderCarte from '../BuilderCarte'
import BuilderOutils from '../BuilderOutils'
import BuilderPose from '../BuilderPose'
import BuilderToit from '../BuilderToit'
import InspecteurBuilder from '../InspecteurBuilder'
import { estAtelierPompage } from '../contexteAtelier'
import { StatutCarte } from './BandeauxCoque'
import CoqueAtelier from './CoqueAtelier'
import { devisAJourDuContexte, phraseDevisFige, sousTitreProjet, titreProjet } from './projet'

/* ============================================================================
   COQUE — LE BRANCHEMENT de l'écran de conception (pages/ventes/ToitureDesign,
   mode calepinage) sur la coque plein écran. Ce fichier ne tient AUCUN état :
   il compose les nœuds (groupes du constructeur, panneau de l'atelier) et les
   textes du bandeau à partir de ce que le serveur a servi (design-context).
   ========================================================================== */

const retourNomme = (retour, onFermer) => ({ ...retour, onClick: onFermer ? () => onFermer(retour.to) : null })

export default function AtelierCoque({
  calepinageId, contexte, devisId, devisReference, devisLabel, calepinageTitre, lectureSeule,
  enregistrement, proprietesBuilder, enregistreLe, onEtape, ecranProps, alertes, avance, atelierPanneaux,
  onFermer = null, onReviser = null,
}) {
  const devisLie = contexte?.calepinage?.devis_lie ?? null
  // ACAL351 S-H — devis lié figé (accepté…) : le haut le DIT, et n'offre plus de le resynchroniser (même au Directeur).
  const devisFige = phraseDevisFige(contexte)
  // FERMETURE (R5-2) — l'hôte ferme l'atelier d'une variante par `ecranProps.lectureSeule` : la coque le suit aussi.
  const ferme = lectureSeule || ecranProps?.lectureSeule === true
  return (
    <CoqueAtelier
      calepinageId={calepinageId}
      // R105-3 — le retour mène où il le DIT : `onFermer(to)` confirme une conception non enregistrée, puis va à `to`.
      retour={retourNomme(devisId ? { to: `/ventes/devis/${devisId}`, libelle: 'Devis' } : { to: '/calepinage', libelle: 'Calepinages' }, onFermer)}
      titre={titreProjet({ devisId, devisReference, calepinageTitre, calepinageId, contexte })}
      sousTitre={sousTitreProjet({ devisId, devisLabel, contexte })}
      enregistrement={ferme ? null : enregistrement}
      libelleDevis={devisLie ? 'Resynchroniser le devis' : 'Générer le devis'}
      // R41-8 — le brouillon lié porte déjà la pose enregistrée (dit par le serveur) : le haut DIT l'état, sans inviter.
      devisAJour={ferme ? null : devisAJourDuContexte(contexte)}
      // Lot 69 — un lead agricole : pas de « Générer le devis » en haut (refusé, 409) ; le devis agricole est le bouton de l'atelier.
      devisPossible={!ferme && !devisFige && !estAtelierPompage(contexte)}
      devisFige={devisFige}
      carte={<BuilderCarte {...proprietesBuilder} />}
      statut={<StatutCarte />}
      groupes={{
        outils: <BuilderOutils {...proprietesBuilder} />,
        toit: <BuilderToit {...proprietesBuilder} />,
        // La recommandation du constructeur (`rp9-results`, cible, besoin) accompagne la pose (étape Panneaux).
        // P89-3 — en lecture seule, les gestes de pose ET l'inspecteur sont inertes ; les résultats restent lisibles.
        pose: <><div className="contents" data-zone="gestes-pose" inert={ferme || undefined}><BuilderPose {...proprietesBuilder} sansReseau={estAtelierPompage(contexte)} /></div><InspecteurBuilder estCalepinage lectureSeule={ferme} sansReseau={estAtelierPompage(contexte)} /></>,
      }}
      alertes={alertes}
      avance={avance}
      ecranProps={ecranProps}
      enregistreLe={enregistreLe}
      onEtape={onEtape}
      onReviser={onReviser}
      renderAtelierPanneaux={atelierPanneaux ? (coque) => (
        <AtelierPanneaux calepinageId={calepinageId} contexte={contexte} {...atelierPanneaux}
          dansCoque expert={coque.expert} onBasculerExpert={coque.onBasculerExpert}
          parcours={coque.parcours} portailDevis={coque.portailDevis} />
      ) : null}
    />
  )
}
