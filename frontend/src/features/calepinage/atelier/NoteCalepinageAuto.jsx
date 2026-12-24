// Extrait de `pages/ventes/ToitureDesign.jsx` — la note « calepinage automatique » et
// sa règle d'affichage. Aucun état ; seul `useId` (lien bouton / raison).
import { useId } from 'react'
import { documentPorteUnePose } from '@roofpro/documentPose' // Lot 66 — même règle que l’outil
import { contourExploitable } from '../../crm/workspace/traceToit'
import { fermetureAtelier, raisonLectureSeule } from '../conflitEcriture'
import { contourUtilisableDuLead } from './contexteAtelier.js'

export default function NoteCalepinageAuto({ estCalepinage, estLead, contexte, lead, toitClientPresent, builderApi, chipClass, lectureSeule = false }) {
  // Lecture seule : « Recommencer » ÉCRIT le dessin (l'outil le refuse, `roofPro11/lectureSeule.ts`). Atelier fermé : il
  // disparaît (FERMETURE, plus bas) ; fermé sans motif servi : désactivé, avec la raison générique.
  const idRaison = useId()
  const raison = lectureSeule ? raisonLectureSeule(contexte) : undefined
  // AP-F2 (fondateur 26/08/2026) — note « calepinage automatique » : visible quand
  // les panneaux à l'écran viennent d'un SEMIS AUTOMATIQUE depuis le tracé client
  // (roofPro11 applyHydration / applyDevisHydration, repli lead-like), jamais d'un
  // calepinage enregistré par un commercial — celui-ci reste libre de VÉRIFIER avant
  // d'envoyer. Mode lead : dès qu'un contour exploitable existe — MÊME garde que la
  // bascule L-MAP (`toitClientPresent`), jamais un second prédicat. Mode devis :
  // seulement si le devis n'a JAMAIS reçu de design enregistré (`roof_layout` sans
  // zones — sinon un commercial a déjà calepiné et rien ne doit le recouvrir) ET
  // qu'un contour exploitable existe (`contour_client`, sinon `outline` — même repli
  // que le serveur quand `roof_layout` est absent, apps/ventes/selectors.py). Mode
  // AO : jamais affichée (hors périmètre — une affaire n'a pas de tunnel public).
  // AP2 — un devis créé AUTOMATIQUEMENT à l'arrivée du lead porte désormais la zone
  // du client DANS son layout (apps/ventes/services.zone_toit_depuis_contour), donc
  // `zones` n'est plus vide alors que PERSONNE n'a validé ce calepinage : le serveur
  // l'estampille `_origine_calepinage: 'contour_client'`. Ce marqueur disparaît dès
  // que le commercial enregistre sa conception (`sync-layout` REMPLACE le layout par
  // la sérialisation du builder, qui ne l'émet jamais) — c'est exactement le moment
  // où la note doit s'éteindre.
  const layoutPoseAutomatiquement =
    contexte?.geometrie?.roof_layout?._origine_calepinage === 'contour_client'
  // Lot 66 (H813-1) — une surface de pose (champ au sol) vaut conception : pas de note.
  const devisRoofLayoutSansZones = !(contexte?.geometrie?.roof_layout?.zones?.length > 0)
    && !documentPorteUnePose(contexte?.geometrie?.roof_layout)
  const contourClientOuOutlinePourNote = contourExploitable(contexte?.geometrie?.contour_client)
    ? contexte?.geometrie?.contour_client
    : contexte?.geometrie?.outline
  // CAL37 — le mode calepinage suit la règle du mode DEVIS, pas celle du mode
  // lead : son contexte porte aussi `geometrie.roof_layout`, donc dès qu'une
  // conception avec zones existe, quelqu'un a déjà calepiné et la note
  // « automatique » n'a plus lieu d'être.
  const calepinageAutomatiqueVisible = estCalepinage
    ? (layoutPoseAutomatiquement
      || (devisRoofLayoutSansZones && contourExploitable(contourClientOuOutlinePourNote)))
    : (estLead && toitClientPresent && contourUtilisableDuLead(lead))
  // Le bouton « Recommencer » relit `opts.referenceContour`, c'est-à-dire le contour
  // CLIENT et lui seul : il n'est proposé que si ce contour-là existe encore. Sans ce
  // garde-fou la branche `layoutPoseAutomatiquement` pourrait afficher un bouton
  // inerte (layout estampillé, mais tracé du lead effacé depuis).
  // FERMETURE — atelier fermé (la variante, elle, dessine encore) : la note informe, le geste d'écriture disparaît.
  const recommencerDisponible = estCalepinage
    ? !['sans_droit', 'archive', 'revisable', 'fige'].includes(fermetureAtelier(contexte).etat) && contourExploitable(contexte?.geometrie?.contour_client)
    : (estLead && toitClientPresent && contourUtilisableDuLead(lead))

  return (
    <>
    {/* AP-F2 (fondateur 26/08/2026) — note explicite quand les panneaux à
        l'écran viennent d'un SEMIS AUTOMATIQUE depuis le tracé client, jamais
        d'un calepinage enregistré par un commercial (voir calepinageAutomatiqueVisible
        ci-dessus). Le bouton reseme la zone active depuis CE MÊME contour et relance
        l'optimiseur (roof-tool-pro11.ts recommencerDepuisTraceClient) — n'est rendu
        que si un contour exploitable existe (la condition de la note l'implique déjà). */}
    {calepinageAutomatiqueVisible && (
      <div
        className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-brass-400/40 p-4"
        data-testid="rp9-calepinage-auto-note"
      >
        <p className="text-sm text-foreground" role="status">
          Calepinage automatique depuis le tracé client — à vérifier
        </p>
        {recommencerDisponible && (
          <button
            type="button"
            className={chipClass}
            disabled={lectureSeule}
            title={raison}
            aria-describedby={lectureSeule ? idRaison : undefined}
            onClick={() => builderApi.current?.recommencerDepuisTraceClient?.()}
            data-testid="rp9-recommencer-trace-client"
          >
            Recommencer depuis le tracé client
          </button>
        )}
        {recommencerDisponible && lectureSeule && (
          <p id={idRaison} className="w-full text-xs text-muted-foreground">{raison}</p>
        )}
      </div>
    )}
    </>
  )
}
