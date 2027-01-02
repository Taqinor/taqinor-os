import { plansDesPans, productionHorsPose } from '../../../productionDeLaPose' // P08-1
import { Fragment, useContext, useEffect, useRef, useState } from 'react'
import { panneauxDuModule } from '../../cibleAuModule'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import useResource from '../../../../../hooks/useResource'
import { useOnlineStatus } from '../../../../../ui/OfflineState'
import { VALEURS_HORS_LIGNE, VALEURS_RELECTURE_EN_COURS, VALEURS_RELECTURE_IMPOSSIBLE } from '@roofpro/affichageErp'
import calepinageApi from '../../../../../api/calepinageApi'
import { ecartEstNul, formatDate, formatEcartPct, formatNumber } from '../../../../../lib/format'
import { reviserDepuisAtelier } from '../../gardeSortie'
import { AnnonceDuDevis, Suppose } from '../../../production/BandeauProvenanceProduction'
import { periodeMeteo } from '../../../production/BandeauProvenanceProduction.helpers'
import {
  batterieDuDevis, champDeLaConsommation, etatSimulation, kwcDeLaConception, MOTIF_PRODUCTION_NULLE, partDAutreTaille, partServie, productionComptee,
  productionNulleAvecPanneaux, raisonPartAbsente,
} from '../../../production/chiffresServis'
import { DuSoleilAuReseau } from '../../../production/CartePostesPertes'
import { LEGENDE_REGLAGES } from '../../../production/nomsPertes'
import DiagrammePertes from '../../../production/DiagrammePertes'
import { lienManque } from '../../../production/lienManque'
import { MoisParMois } from '../../../production/GraphiqueMensuel'
import { NoteValeursPubliees } from '../../../production/LigneValeursPubliees'
import { reglagesPublies } from '../../../production/LigneValeursPubliees.helpers'
import PiedResultats from '../../../production/PiedResultats'
import { PiedEtape } from '../emplacements'
import ResultatAvantSimulation from '../../../production/ResultatAvantSimulation'
import { AlerteConceptionRefusee, LienHorsReglages } from '../../../production/PanneauProduction'
import ResultatIncomplet from '../../../production/ResultatIncomplet'
import { refusDejaDansLaListe } from '../../../production/ResultatIncomplet.helpers'
import { useBureau } from '../../../client/vueClient.helpers'
import TuilesResultat from '../../../production/TuilesResultat'
import { memeTaille, phraseTailles, tailleDifferente } from '@roofpro/tailleConception' // T4-X9 — LE prédicat de taille de l'atelier
import { messageResultatIndisponible } from '../../../delaiReseau'
import { estAtelierPompage } from '../../contexteAtelier'
import EtatEcranAtelier from '../../EtatEcranAtelier'
import OutilPosePompage from '../../../commun/OutilPosePompage'
import { useModeExpert } from '../../modeExpert'
import { PARAM_ONGLET } from '../../onglets'
import { aReglerDuRail, premierOngletEtape } from '../../parcoursGuide'
import { ContexteDevisSigne } from '../../../commun/devisSigne'
import {
  useAReglerPret, useCompleterLecturePret, useEtatLecturePret, useLecturePretInitiale,
} from '../../../commun/lecturePretAEnvoyer'
import { dernierResultat, ecouterResultat, relireResultatPartage, erreurDefinitive, raisonDeRelance, usePoseModifiee } from '../../simulationFraiche'
import { conceptionRefuseeServie, publierRefus, sansLaFicheDuRefus, useRefusPublie } from '../../../production/refusPublie'
import { GESTE_PRODUCTION_NULLE, TITRE_PRODUCTION_NULLE, causesProductionNulle, raisonsProductionNulle } from '../../../production/productionNulle'
import PanneauPertes from '../../PanneauPertes'
import ChutesTension from '../../../electrique/ChutesTension'
import { useLectureServie } from './panneaux/lectures'
import { designationsCourantes } from '../projet'
import { donneesALEcran, sansKwcServi, usePoseVivante } from './panneaux/constructeur'

/* ============================================================================
   L'ÉTAPE « RÉSULTATS » DU PARCOURS GUIDÉ (maquettes Resultats.dc.html et
   ResultatsIncomplet.dc.html) : pleine largeur du centre de l'atelier, sans carte ni
   panneau de droite. UNE lecture de `GET resultat/` nourrit tout l'écran.
     · résultat complet  : quatre tuiles, « Mois par mois » + « Du soleil au réseau »,
                           pied « Année basse… » + bouton de l'étape suivante (le bouton, seul, dans
                           les deux autres états — ACAL1958) ;
     · résultat incomplet : carte « au plus » + « Pour un résultat complet » (ACAL700) ;
     · jamais simulé / périmé : ResultatAvantSimulation (carte sombre + bouton de calcul,
                           « Pour un résultat complet », « Ce qui est déjà sûr »).
   Rien n'est calculé ici : chaque figure est servie ou son bloc est omis. L'ancien contenu
   (diagramme de pertes détaillé, édition d'un poste de perte, réglages utilisés, bouton de
   calcul) reste TOUT dans « Détail des pertes et réglages » (ouvert d'office en expert) ;
   les onglets Production, etc. restent dans le rail en expert. `action` = {libelle, onClick}
   de l'étape suivante, relayée par le shell (à défaut, l'URL ouvre l'étape Documents).
   ========================================================================== */

/** ACAL396 — le diagramme ET l'édition d'un poste ; chaque poste enregistré remonte le
    diagramme (nouvelle `key`) qui relit `GET resultat/` : le bandeau « périmée » apparaît. */
function PertesAvance({ calepinageId, lectureSeule, onEnregistre, sourcesOuvertes, onSources }) {
  const [relecture, setRelecture] = useState(0)
  return (
    <div data-testid="cal-pertes-unifie" className="flex flex-col gap-4">
      <DiagrammePertes key={relecture} calepinageId={calepinageId}
        sourcesOuvertes={sourcesOuvertes} onSources={onSources} />
      <PanneauPertes calepinageId={calepinageId} lectureSeule={lectureSeule}
        onEnregistre={() => { setRelecture((n) => n + 1); onEnregistre?.() }} />
    </div>
  )
}

/** ACAL1956 (D-ACAL-90) + ACAL1755 (D-ACAL-86, D-ACAL-96) — la production RETENUE PAR LE DEVIS lié (`production_devis` de
    `GET resultat/` : devis envoyé ou accepté ; à défaut `ecart_devis` : tout devis lié dont le PDF imprime la figure) :
    l'étape n'est jamais vide. UN SEUL chiffre quand la simulation de la pose (la plus réaliste) et le devis portent le même ;
    sinon les DEUX, chacun nommé, et — pour un devis que le client a reçu — « Réviser le devis » (le devis envoyé n'est jamais
    modifié : la révision en crée une V2). Rien n'est recalculé ici. `p50` : la simulation de la pose, seulement quand
    elle est complète (un plafond « au plus » n'est pas un chiffre à comparer). */
/** « Réviser le devis » (devis reçu : jamais touché, la révision en fait une V2 — même geste que `BoutonDevis`). */
function useReviser(devis, { surLaConception = false } = {}) {
  const navigate = useNavigate()
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState('')  // R27-3 — le refus reste dans la page (le toast passe)
  const reviser = async () => {
    if (enCours) return
    setEnCours(true)
    setRefus('')
    let v2 = null
    try {
      await reviserDepuisAtelier({
        devis: { id: devis.devis, reference: devis.reference, statut: devis.statut },
        surLaConception,
        onRefus: setRefus,
        onApres: (nouveau) => { v2 = nouveau },
        // ACAL2035 (rejeu 24) — l'atelier du brouillon DIT la version créée (`versionCreee`, lu par la coque).
        navigate: () => {
          if (v2?.id != null) {
            navigate(`/ventes/devis/${v2.id}/design`,
              { state: { versionCreee: { id: v2.id, reference: v2.reference, version: v2.version } } })
          }
        },
      })
    } finally {
      setEnCours(false)
    }
  }
  return [enCours, reviser, refus]
}

/** R27-3 — la phrase d'un refus de « Réviser le devis » (raison et geste, servis), gardée sous le bouton. */
const RefusDeRevision = ({ refus }) => (refus
  ? <p role="alert" className="cal-res-sourdine text-red-700" data-zone="reviser-refus">{refus}</p> : null)

/** P95-06 — le devis reçu par le client se nomme par SON statut servi : un devis accepté n'est pas dit « envoyé ». */
const etatDuDevis = (statut) => (statut === 'accepte' ? 'accepté' : 'envoyé')

/** Rejeu 24 — exportée pour son test (le module de test de l'étape dépasse 2 000 lignes). Un P50 de 0 pour une pose qui a
    des panneaux (`pose`) n'est pas un chiffre : la ligne dit la raison, jamais « 0 kWh ». */
export function ProductionDuDevis({ bloc, p50, incomplet = false, pose = null }) {
  const [enCours, reviser, refus] = useReviser(bloc)
  if (!bloc) return null
  const kwh = typeof bloc.production_annuelle_kwh === 'number' ? bloc.production_annuelle_kwh : null
  const lien = <Link to={`/ventes/devis/${bloc.devis}`} className="cal-res-lien-devis">{bloc.reference || 'voir le devis'}</Link>
  const nulle = productionNulleAvecPanneaux({ production: { total: { p50_kwh: p50 } }, pose })
  const simule = typeof p50 === 'number' && !nulle ? p50 : null
  const dit = (n) => `${formatNumber(n, { decimals: 0 })} kWh par an`
  if (kwh != null && simule != null && Math.round(kwh) === Math.round(simule)) {
    return (
      <section className="cal-res-carte flex flex-col gap-1" data-zone="production-devis" data-chiffre="un-seul">
        <p>
          {`Production : ${dit(simule)} — le devis `}
          {lien}
          {' et la simulation de la pose portent le même chiffre.'}
        </p>
      </section>
    )
  }
  return (
    <section className="cal-res-carte flex flex-col gap-1" data-zone="production-devis"
      data-chiffre={simule != null && kwh != null ? 'deux' : undefined}>
      <p>
        {kwh != null
          ? `Production retenue par le devis : ${dit(kwh)}`
          : 'Production retenue par le devis : le devis ne la porte pas'}
        {' — '}
        {lien}
      </p>
      <p>
        {simule != null
          ? `Production la première année : ${dit(simule)}`
          : nulle ? MOTIF_PRODUCTION_NULLE // Rejeu 24 — la raison, jamais « 0 kWh »
          : (incomplet
            ? 'La simulation de la pose est incomplète : elle ne donne qu’un plafond, pas un chiffre à comparer.'
            : 'Simulez la pose pour la comparer à ce chiffre.')}
      </p>
      {simule != null && kwh != null && bloc.statut && (
        <>
          <p className="cal-res-sourdine">
            {`Le devis ${etatDuDevis(bloc.statut)} n’est pas modifié : « Réviser le devis » crée une nouvelle version à ajuster sur la simulation de la pose.`}
          </p>
          <button type="button" className="cal-res-lien" style={{ alignSelf: 'flex-start' }} disabled={enCours}
            onClick={reviser} data-testid="cal-reviser-devis-ecart">
            {enCours ? 'Révision…' : 'Réviser le devis'}
          </button>
        </>
      )}
      <RefusDeRevision refus={refus} />
    </section>
  )
}

/** Relecture E5 M2 — l'option qu'un devis a retenue, en mots du vendeur. */
const LIBELLE_OPTION = { sans: 'option sans batterie', avec: 'option avec batterie' }
/* ACAL700 (décision du fondateur du 06/12/2026) : la production de la pose porte UN seul nom, « Production la première
   année » (maquette v2), même quand la conception est servie à côté : l'ancien nom « Production simulée de la pose » est retiré. */
/** T4-X7-006 — « Réviser le devis » de la conception : ce que le serveur fait réellement. */
const phraseReviserSurLaConception = (statut) => `Le devis ${etatDuDevis(statut)} n’est pas modifié : « Réviser le devis » en crée une `
  + 'nouvelle version, copie de ce devis remise sur la conception du lead si elle a changé depuis. Si votre pose '
  + 'demande d’autres lignes, « Resynchroniser le devis » (étape Documents) les montre avant de les changer.'

/** ACAL2015 (C4-E5, D-ACAL-96) — LA conception (`conception` de `GET resultat/`) : UN chiffre de production, celui que le
    moteur unique a rangé ; un devis ENVOYÉ dont l'écart servi (`devis_envoye.ecart_devis`, lignes de ventes) porte la
    production est NOMMÉ (référence, date d'envoi) avec « Réviser le devis » quand ventes le permet. Rien n'est recalculé. */
/** T4-X5-001 — LA taille de la conception : `chiffrage.kwc` servi du design-context (le lecteur de la bande Panneaux et de
    la vue client) ; le nombre de panneaux est celui de `cible` quand il décrit cette même taille, sinon il est tu. */
/** T4-X7-013 — la taille servie AVEC la production, sur le bloc `conception` de `GET resultat/` (même option, même version,
    `puissance_kwc` / `nb_panneaux`), prime : la production et sa taille vont ensemble, jamais une production fraîche à côté
    de la taille d'une lecture plus ancienne. Sans elle (serveur d'avant), le design-context comme avant. */
function tailleDeLaConception(contexte, bloc = null) {
  const propre = typeof bloc?.puissance_kwc === 'number' ? bloc.puissance_kwc : null
  const kwc = contexte?.chiffrage?.kwc
  const valeur = propre ?? (kwc?.etat === 'servi' && typeof kwc.valeur === 'number' ? kwc.valeur : null)
  if (valeur == null) return null
  const cible = contexte?.cible
  const cibleDeCetteTaille = typeof cible?.panneaux === 'number' && memeTaille(cible?.kwc, valeur)
  const servis = propre != null && typeof bloc?.nb_panneaux === 'number' ? bloc.nb_panneaux : null
  const panneaux = servis ?? (cibleDeCetteTaille ? cible.panneaux : null)
  // T4-X3-009 — le compte de la conception nomme SON panneau (« 8 panneaux de 550 W ») quand la cible décrit ce même compte.
  const watt = panneaux != null && cibleDeCetteTaille && cible.panneaux === panneaux ? cible?.panel_watt ?? null : null
  return { kwc: valeur, panneaux, watt }
}

/** T4-X9-008 — la part de la consommation servie pour un calepinage de lead est celle de la CONCEPTION
    (`services/etapes/autoconsommation.py::_publier`) : à une autre taille que la pose, la phrase des deux tailles (prédicat
    et formateur uniques de l'atelier) remplace le chiffre ; `null` sinon (même taille, ou taille inconnue). */
function phraseCouvertureConception(data, contexte) {
  // T4-X7-002 — le serveur a trouvé un écart réel et publié les taux de la POSE simulée (`autre_installation`) : le chiffre
  // est celui de cette pose, de ses énergies ; aucune phrase ne le remplace. `'pose'` (sans batterie : la simulation
  // fait foi, D-ACAL-324 ; ou aucun taux de conception) : son chiffre est montré, sauf taille différente connue.
  // Lot 23 — LE sélecteur partagé avec « Montrer au client » (`partDAutreTaille`), qui tait la part dans le même cas.
  const chiffrage = contexte?.etat === 'ok' ? contexte.donnees?.chiffrage : null
  return partDAutreTaille(data, chiffrage, tailleDifferente)
    ? phraseTailles('Part de la consommation', kwcDeLaConception(chiffrage, data.conception), data.pose.kwc) : null
}

/** Le motif de l'atelier (`affichageErp.ts::raisonSansValeur`) : « X kWc », le nombre de panneaux en plus s'il est servi. */
const ditTaille = ({ panneaux, kwc, watt = null }) => `${formatNumber(kwc, { decimals: 2 })} kWc${
  typeof panneaux === 'number' ? ` (${panneauxDuModule(panneaux, watt)})` : ''}`

/** R27-2 — exportée pour son test (le module de test de l’étape dépasse 2 000 lignes). */
export function ProductionDeLaConception({ bloc, taille = null, pose = null, simulee = false, p50 = null, sansChiffre = false, avant = false, enregistree = false, horsPose = null, onduleurs = null, conceptionRefusee = null }) {
  // R104-9 — une autre pose est à l'écran : celle des chiffres servis se nomme « la pose enregistrée », jamais « votre pose ».
  const [laPose, deLaPose] = enregistree ? ['la pose enregistrée', 'de la pose enregistrée'] : ['votre pose', 'de votre pose']
  const kwh = typeof bloc.production_annuelle_kwh === 'number' ? bloc.production_annuelle_kwh : null
  const dit = (n) => `${formatNumber(n, { decimals: 0 })} kWh par an`
  // Lot 69 (Y5) — un chiffre montré avant toute simulation de la pose se dit comme tel.
  const estimation = avant && kwh != null ? ' — estimation avant simulation' : ''
  // T4-X5-001 — une pose d'une AUTRE taille que la conception : le chiffre de la conception dit sa taille, la pose est
  // renvoyée à sa propre simulation (jamais deux productions de deux tailles sans le dire). Même taille : une ligne.
  const autreTaille = kwh != null && tailleDifferente(taille?.kwc, pose?.kwc)
  const envoye = bloc.devis_envoye
  const lie = bloc.devis_lie ?? null
  const ecarts = envoye?.ecart_devis ?? []
  // Relecture E5 M2 — la production QUE LE DEVIS ENVOYÉ A RANGÉE (`devis_envoye.production_annuelle_kwh`, servie par
  // le serveur), comparée au chiffre AFFICHÉ ici : jamais déduite de l'absence d'une ligne d'écart.
  const duDevis = typeof envoye?.production_annuelle_kwh === 'number' ? envoye.production_annuelle_kwh : null
  // D-ACAL-86/96 : le chiffre le plus réaliste est la simulation de la pose (`p50`, complète) ; « même chiffre » ne se dit
  // que si le devis égale les deux chiffres servis.
  const different = duDevis != null && (kwh == null || Math.round(duDevis) !== Math.round(kwh)
    || (typeof p50 === 'number' && Math.round(duDevis) !== Math.round(p50)))
  // R27-2 — une version qui remplace DÉJÀ ce devis envoyé (servie) : nommée, jamais une seconde révision.
  const plusRecente = envoye?.version_plus_recente ?? null
  const reviserPossible = !plusRecente && (ecarts.length === 0 || ecarts.some((e) => e?.reviser_possible))
  const option = different && envoye?.option && envoye.option !== bloc.option ? ` (${LIBELLE_OPTION[envoye.option] ?? envoye.option})` : ''
  const [enCours, reviser, refus] = useReviser(envoye, { surLaConception: true })  // T4-X5-011 : V2 sur la conception
  const lien = envoye ? <Link to={`/ventes/devis/${envoye.devis}`} className="cal-res-lien-devis">{envoye.reference || 'voir le devis'}</Link> : null
  // P95-06 — une version plus récente le remplace : dit aussi quand les chiffres sont égaux (l'en-tête nomme la nouvelle).
  const remplace = plusRecente ? (
    <>{', remplacé par '}<Link to={`/ventes/devis/${plusRecente.devis}`} className="cal-res-lien-devis">{plusRecente.reference}</Link>{','}</>
  ) : null
  const lieSansLaPose = lie && lie.a_jour === false && lie.devis !== envoye?.devis
  // ACAL2015 / D-ACAL-86 — la simulation à jour est LE chiffre : la carte ne garde que ses phrases sans chiffre.
  const { phrases: designees, note: noteOnduleur } = designationsCourantes(bloc, onduleurs) // lot 90 (B68) — jamais l'onduleur d'avant
  // L93 (ACAL1833) — la conception refusée le dit dans SON alerte : cette carte ne redit pas la fiche absente, et disparaît sans chiffre.
  const phrases = sansLaFicheDuRefus(designees, conceptionRefusee?.motif)
  if (phrases.length < designees.length && kwh == null && !phrases.length && !noteOnduleur && !envoye && !lie) return null
  if (sansChiffre && !phrases.length && !noteOnduleur && !lieSansLaPose && !lie?.ecart) return null
  return (
    <section className="cal-res-carte cal-res-carte-conception flex flex-col gap-1" data-zone="production-conception"
      data-chiffre={different ? 'deux' : 'un-seul'}>
      {horsPose ? (
        // P08-1 — la conception n'est pas calculée pour cette pose : aucun kWh ne lui est attribué ; simulée, son chiffre est ci-dessous.
        sansChiffre || simulee ? null : <p data-zone="pose-non-simulee">{horsPose.phrase}</p>
      ) : autreTaille ? (
        <>
          <p>
            {`Production de la conception : ${dit(kwh)}, calculée pour la conception du lead : ${ditTaille(taille)} — `
              + `${laPose} en compte ${ditTaille({ panneaux: pose.total_modules, kwc: pose.kwc })}${estimation}.`}
          </p>
          <p className="cal-res-sourdine">
            {simulee ? `La production simulée ${deLaPose} est ci-dessous.`
              : `La production ${deLaPose} sera celle de sa simulation.`}
          </p>
        </>
      ) : sansChiffre ? null : (
        <p>{kwh != null ? `Production de la conception : ${dit(kwh)}${estimation}` : 'Production de la conception : non calculée'}</p>
      )}
      {/* D-ACAL-109 / D-ACAL-110 — le matériel désigné à la main : quelle option il sert, l'arrondi au module désigné
          (phrases SERVIES par ventes, `conception.designations`, affichées telles quelles). */}
      {/* Rejeu 24 (ACAL2028) — une phrase longue se replie derrière SA tête servie (avant « : », jamais réécrite). */}
      {noteOnduleur && <p className="cal-res-sourdine" data-zone="onduleur-change">{noteOnduleur}</p>}
      {phrases.map((phrase) => (phrase.length > 90 && phrase.includes(' : ') ? (
        <details key={phrase} className="cal-res-sourdine cal-res-repli" data-zone="designation-conception">
          <summary>{phrase.split(' : ')[0]}</summary><p>{phrase}</p>
        </details>
      ) : <p key={phrase} className="cal-res-sourdine" data-zone="designation-conception">{phrase}</p>))}
      {envoye && duDevis == null && (
        <p className="cal-res-sourdine">{`Le devis ${etatDuDevis(envoye.statut)} `}{lien}{remplace}{' ne porte pas de production enregistrée.'}</p>
      )}
      {envoye && duDevis != null && !different && !horsPose && (
        <p className="cal-res-sourdine">{`Le devis ${etatDuDevis(envoye.statut)} `}{lien}{remplace}{' porte le même chiffre.'}</p>
      )}
      {different && (
        <>
          <p>
            {'Devis '}{lien}{`${envoye.statut === 'accepte' ? ' accepté,' : ''} envoyé${envoye.envoye_le ? ` le ${formatDate(envoye.envoye_le)}` : ''}${option} : ${dit(duDevis)}`}
          </p>
          {/* R28-3 (ACAL1956) — POURQUOI la pose en donne une autre : la phrase SERVIE (`devis_envoye.raison_ecart`), telle quelle. */}
          {envoye.raison_ecart?.phrase && <p className="cal-res-sourdine" data-zone="raison-ecart">{envoye.raison_ecart.phrase}</p>}
          {/* T4-X7-006 — ce que la révision fait VRAIMENT (`reviser_sur_la_conception`) : une copie du devis, remise sur
              la conception du lead seulement si elle a changé depuis ce devis (L92J-3). */}
          <p className="cal-res-sourdine" data-zone="reviser-explique">
            {plusRecente ? (
              <>
                {'Une version plus récente de ce devis existe déjà : '}
                <Link to={`/ventes/devis/${plusRecente.devis}`} className="cal-res-lien-devis">{plusRecente.reference}</Link>
                {plusRecente.statut === 'brouillon' ? ' (brouillon).' : '.'}
              </>
            ) : phraseReviserSurLaConception(envoye.statut)}
            {reviserPossible && (
              <>
                {' '}
                <button type="button" className="cal-res-lien" disabled={enCours}
                  onClick={reviser} data-testid="cal-reviser-devis-ecart">
                  {enCours ? 'Révision…' : 'Réviser le devis'}
                </button>
              </>
            )}
          </p>
          <RefusDeRevision refus={refus} />
        </>
      )}
      {/* T4-X7-006 — le devis LIÉ (la V2 brouillon après une révision) qui ne porte pas la pose enregistrée : l'écart
          reste NOMMÉ (servi `conception.devis_lie.a_jour`, prédicat des empreintes), avec le geste qui le comble. */}
      {(lieSansLaPose || lie?.ecart) && (
        <p className="cal-res-sourdine" data-zone="devis-lie-pose">
          {'Le devis lié '}
          <Link to={`/ventes/devis/${lie.devis}`} className="cal-res-lien-devis">{lie.reference || 'voir le devis'}</Link>
          {lie.ecart ? ` : ${lie.ecart}` : ' ne porte pas votre pose : « Resynchroniser le devis » (étape Documents) le met sur la pose.'}
          {lie.ecart && lieSansLaPose && lie.statut === 'brouillon' ? ' « Resynchroniser le devis » (étape Documents) montre ce qui changerait.' : ''}
        </p>
      )}
    </section>
  )
}

/** Le bloc « devis » à comparer : `production_devis` (devis reçu : statut servi), à défaut `ecart_devis` (devis lié, sans statut). */
function blocDuDevis(data) {
  if (data?.production_devis) return data.production_devis
  const ecart = data?.ecart_devis
  if (!ecart || ecart.devis == null) return null
  return { devis: ecart.devis, reference: ecart.reference, statut: null, production_annuelle_kwh: ecart.production_devis_kwh }
}

/** CYC-VERSIONS — en Guidé aucun onglet ne mène à l'historique : l'entrée le nomme et ouvre le panneau des versions, avec
    leur nombre quand il est servi (liste `versions`) ; non lu ou refusé : l'entrée reste, sans chiffre. */
function EntreeVersions({ calepinageId }) {
  const [parametres, setParametres] = useSearchParams()
  const [nombre, setNombre] = useState(null)
  useEffect(() => {
    let actif = true
    Promise.resolve().then(() => calepinageApi.calepinages.versions(calepinageId))
      .then((r) => { if (actif) setNombre(Array.isArray(r?.data) ? r.data.length : null) })
      .catch(() => {})
    return () => { actif = false }
  }, [calepinageId])
  const ouvrir = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, 'versions')
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  return (
    <div data-zone="versions-entree">
      <button type="button" className="cal-res-lien" onClick={ouvrir}>
        {nombre > 0 ? `Versions de la pose (${formatNumber(nombre, { decimals: 0 })})` : 'Versions de la pose'}
      </button>
    </div>
  )
}

/** ACAL1638 — « Le devis annonce » (ACAL995) à l'étape guidée : le chiffre IMPRIMÉ par le devis lié (`ecart_devis`
    servi, ACAL104) et l'écart avec l'étude technique TEL QUE SERVI ; l'écart est tu quand la simulation est incomplète
    (un plafond n'est pas un chiffre à comparer). Sans devis lié ou sans chiffre servi : rien.
    ACAL2015 / D-ACAL-275 — un devis ENVOYÉ est servi (`conception.devis_envoye`) : « annonce » est à lui, nommé par sa
    référence ; le devis lié plus récent (brouillon), si son chiffre diffère, est dit à part, jamais comme une annonce. */
function DevisAnnonce({ ecart, complet, conception }) {
  const envoye = conception?.devis_envoye
  const statutLu = [conception?.devis_lie, envoye?.version_plus_recente].find((d) => d?.devis === ecart?.devis)?.statut
  // Un envoyé refusé ou expiré cède « annonce » au devis envoyé après lui.
  const remplace = ['refuse', 'expire'].includes(envoye?.statut) && ['envoye', 'accepte'].includes(statutLu)
  const autre = !!envoye && !remplace && ecart?.devis != null && ecart.devis !== envoye.devis
  const lu = typeof ecart?.production_devis_kwh === 'number' ? ecart.production_devis_kwh : null
  const kwh = autre ? envoye.production_annuelle_kwh : lu
  const dit = (n) => `${formatNumber(n, { decimals: 0 })} kWh/an`
  const pct = !autre && complet && typeof ecart?.ecart_pct === 'number' ? ecart.ecart_pct : null
  const apart = autre && lu !== null && (typeof kwh !== 'number' || Math.round(lu) !== Math.round(kwh))
  const reference = remplace ? ecart?.reference : envoye?.reference
  return (
    <>
      {typeof kwh === 'number' && (
        <p className="cal-res-sourdine m-0" data-testid="acal1638-devis-annonce">
          {`Le devis ${reference ? `${reference} ` : ''}annonce : ${dit(kwh)}`}
          {pct !== null && ` (${ecartEstNul(pct) ? 'identique à l’étude technique' : `étude technique : ${formatEcartPct(pct)}`})`}
        </p>
      )}
      {apart && (
        <p className="cal-res-sourdine m-0" data-testid="acal2015-brouillon-a-part">
          {`${statutLu === 'brouillon' ? 'Brouillon' : 'Devis non envoyé'} ${ecart.reference || 'sans référence'} : ${dit(lu)}`}
        </p>
      )}
    </>
  )
}

/** D-ACAL-203 — un devis est lié mais l'écart n'est pas chiffré : une ligne nomme le devis et dit POURQUOI, avec le motif du
    serveur (`ecart_devis_motif`) mot pour mot. Le nom est `devis_lie_reference` (racine, servie même quand la conception est
    incomplète), à défaut `conception.devis_lie.reference` ; sans aucun des deux (serveur d'avant) la ligne dit
    « Devis lié : motif » sans nom (jamais un nom ni un chiffre déduit). Écart servi ou motif vide : rien. */
function DevisSansEcart({ data }) {
  const lie = data?.conception?.devis_lie
  const motif = data?.ecart_devis_motif
  if (data?.ecart_devis != null || typeof motif !== 'string' || !motif) return null
  const racine = typeof data?.devis_lie_reference === 'string' ? data.devis_lie_reference : ''
  const nom = racine || (typeof lie?.reference === 'string' && lie.reference ? lie.reference : null)
  // Le motif « production recalculée à son rendu » est un jargon du serveur (figé par le contrat) : l'écran dit ce qui est su
  // (l'écart n'est pas calculé ici) et quoi faire (ouvrir le devis) ; aucun chiffre.
  if (motif.includes('production recalculée à son rendu')) {
    const devisId = lie?.devis
    const geste = 'ouvrez le devis pour voir sa production.'
    return (
      <p className="cal-res-sourdine m-0" data-testid="cal-res-devis-sans-ecart">
        {`L’écart avec ${nom ? `le devis ${nom}` : 'ce devis'} n’est pas calculé ici : `}
        {devisId ? <Link to={`/ventes/devis/${devisId}`} className="cal-res-lien-devis">{geste}</Link> : geste}
      </p>
    )
  }
  return (
    <p className="cal-res-sourdine m-0" data-testid="cal-res-devis-sans-ecart">
      {nom ? `Le devis lié ${nom} : ${motif}` : `Devis lié : ${motif}`}
    </p>
  )
}

/** D-ACAL-202 — « Ce que ce résultat suppose » : les trois pertes RÉELLEMENT appliquées par la simulation, lues sur leur
    étape servie de `cascade.etapes` (`salissure`, `lid`, `mismatch_fabricant` : `perte_pct`). Une perte non servie est omise
    (jamais une valeur de la maquette) ; aucune servie ⇒ pas de bloc. Rien n'est calculé. */
// Quatrième et cinquième colonnes : le réglage figé de la perte, et le poste de « Du soleil au réseau » qui la contient.
const PERTES_SUPPOSEES = [
  ['salissure', 'Poussière et salissure', 'Poussière', 'salissure_mensuelle_pct', 'poussiere'],
  ['lid', 'Vieillissement initial', 'Vieillissement initial', 'lid_par_techno', 'autres'],
  ['mismatch_fabricant', 'Écarts entre panneaux', 'Écarts entre panneaux', 'mismatch_fabricant_pct', 'autres'],
]
function lignesPertes(cascade) {
  const etapes = cascade?.etapes ?? []
  return PERTES_SUPPOSEES.map(([cle, nom, court, reglage, poste]) => [nom, etapes.find((e) => e?.etape === cle)?.perte_pct, court, reglage, poste])
    .filter(([, pct]) => typeof pct === 'number' && Number.isFinite(pct))
}
function ListePertes({ lignes }) {
  return (
    <>
      <ul className="m-0 list-disc pl-5 text-sm" data-testid="cal-res-suppose-pertes">
        {lignes.map(([nom, pct]) => (
          // Une perte servie mais sous 0,05 % s'arrondirait à « 0,0 % » (faux : elle n'est pas nulle) ; un zéro servi reste « 0,0 % ».
          <li key={nom}>{pct > 0 && pct < 0.05 ? `${nom} : moins de 0,1 %` : `${nom} : ${formatNumber(pct, { decimals: 1 })} %`}</li>))}
      </ul>
      <p className="cal-res-sourdine m-0 text-xs" data-testid="cal-res-suppose-legende">{LEGENDE_REGLAGES}</p>
    </>
  )
}
/** Expert : le bloc des pertes seul (les replis servis et le détail ont leurs propres blocs). */
function CeQueCeResultatSuppose({ cascade }) {
  const lignes = lignesPertes(cascade)
  if (lignes.length === 0) return null
  return (
    <section className="cal-res-carte flex flex-col gap-1" data-testid="cal-res-suppose-bloc">
      <h3 className="cal-res-sourdine m-0 font-medium">Ce que ce résultat suppose</h3>
      <ListePertes lignes={lignes} />
    </section>
  )
}
/** Guidé — décision du fondateur (15/12) : UN SEUL bloc réunit les pertes appliquées, les replis servis (`suppose[]`, chacun
    avec le lien vers son champ) et, en dépliant, le détail des pertes et réglages. Rien n'est calculé. */
function BlocSuppose({ cascade, suppose, calepinageId, note = null, children }) {
  const lignes = lignesPertes(cascade)
  /* ACAL1630 — sans supposition ni perte chiffrée, aucun bloc : pas de titre au-dessus de rien. Le détail reste. */
  if (lignes.length === 0 && !(Array.isArray(suppose) && suppose.length > 0)) {
    return <section className="cal-res-carte">{children}</section>
  }
  return (
    <section className="cal-res-carte flex flex-col gap-2" data-testid="cal-res-suppose">
      {/* Lot 92 (maquette v2) — « Ce que ce résultat suppose » est le titre du bloc du pied ; ici, le détail de ce bloc. */}
      <h3 className="cal-res-sourdine m-0 font-medium">{lignes.length > 0 ? 'Le détail de ce qui est supposé' : 'Ce que ce résultat suppose'}</h3>
      {lignes.length > 0 && <ListePertes lignes={lignes} />}
      {note && lignes.length > 0 && <p className="cal-res-sourdine m-0 text-xs">{note}</p>}
      <Suppose suppose={suppose} calepinageId={calepinageId} integre />
      {children}
    </section>
  )
}

/** ACAL1912 — des panneaux posés mais raccordés à aucun onduleur : la phrase SERVIE sur sa clé `panneaux_non_raccordes`
    (revue lot 6, ACAL1623 : jamais un rang de `avertissements`, où la « borne haute » la précède), et la production rapportée
    aux panneaux COMPTÉS — jamais « 13 panneaux » à côté d'un productible calculé sur 9. LA lecture partagée avec « Montrer
    au client » (`chiffresServis.js::productionComptee`) : rien n'est calculé ici. */
function PanneauxNonRaccordes({ data }) {
  const lu = productionComptee(data)
  if (!lu) return null
  return (
    <section className="cal-res-alerte" data-zone="non-raccordes" role="status">
      <p className="cal-res-alerte-titre">{lu.phrase}</p>
      {lu.comptee && <p className="cal-res-alerte-texte">{lu.comptee}</p>}
    </section>
  )
}

/** T4-X7-005 — la simulation complète donne 0 kWh : l'étape le DIT, avec la cause servie (la `raison` des contrôles
    électriques non conformes de `electrique.verdicts`, phrases du serveur telles quelles) et le geste — l'étape Électrique,
    où se corrigent la longueur des chaînes et l'onduleur. Rien n'est calculé ; sans cause servie, la phrase le dit. */
function ProductionNulle({ data }) {
  const [parametres, setParametres] = useSearchParams()
  const [expert] = useModeExpert()
  const raisons = raisonsProductionNulle(data)
  if (!raisons) return null
  const onglet = premierOngletEtape('electrique', expert)
  const allerElectrique = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, onglet)
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  return (
    <section className="cal-res-alerte" data-zone="production-nulle" role="alert">
      <p className="cal-res-alerte-titre">{TITRE_PRODUCTION_NULLE}</p>
      {causesProductionNulle(raisons).map((c) => <p key={c} className="cal-res-alerte-texte">{c}</p>)}
      <p className="cal-res-alerte-texte">{GESTE_PRODUCTION_NULLE}</p>
      {onglet && (
        <button type="button" className="cal-res-lien" style={{ alignSelf: 'flex-start' }} onClick={allerElectrique}>
          Aller à l’étape Électrique
        </button>
      )}
    </section>
  )
}

/** ACAL2171 — la simulation est complète mais l'étape Électrique porte encore N points à régler : une phrase sous le chiffre
    le dit (le chiffre reste affiché) et un bouton ouvre l'étape. N est CELUI DU RAIL (`aReglerDuRail`, mêmes sources : « Prêt
    à envoyer ? », à défaut `parcours.manque`, bloquants compris) ; à 0, devis signé ou compte en relecture : rien. */
function PointsElectriquesARegler({ calepinageId, parcours }) {
  const [parametres, setParametres] = useSearchParams()
  const [expert] = useModeExpert()
  const pret = useAReglerPret(calepinageId)
  useCompleterLecturePret(calepinageId)
  const lecture = useEtatLecturePret(calepinageId)
  const refus = useRefusPublie(calepinageId)
  const chargement = useLecturePretInitiale(calepinageId)
  const signe = useContext(ContexteDevisSigne)
  const n = lecture || signe ? 0
    : aReglerDuRail({ cle: 'electrique', pret, refus, manque: parcours?.manque, chargement }).aRegler
  const onglet = premierOngletEtape('electrique', expert)
  if (!n) return null
  const aller = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, onglet)
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  return (
    <p className="cal-res-sourdine cal-res-points-electriques m-0" data-testid="cal-res-points-electriques" role="status">
      {n > 1 ? `${n} points électriques restent à régler` : '1 point électrique reste à régler'} : le résultat peut changer.{' '}
      {onglet && <button type="button" className="cal-res-lien" data-testid="cal-res-points-electriques-aller" onClick={aller}>Aller à l’étape Électrique</button>}
    </p>
  )
}

/** T4-U4-012 — la simulation donne un chiffre PLAUSIBLE en apparence (4 panneaux sur un onduleur 5 kW : 1 004 kWh) alors que les
    chaînes, trop courtes, passent sous la plage de travail de l'onduleur quand les panneaux chauffent : le raccordement tel
    que dessiné perd l'essentiel de la production, et seul Documents le disait, parmi d'autres points. Quand le résultat servi
    porte ce verdict non conforme (`vmp_hot_over_mppt_min`, sa `raison` servie), l'étape le DIT en une phrase et renvoie à
    l'étape Électrique. Aucun chiffre calculé ici ; le 0 kWh garde sa propre alerte (`ProductionNulle`).
    Le verdict se juge à la chaleur extrême (70 °C) : seule la perte SERVIE de l'étape « Fenêtre MPPT » de la cascade
    (`cascade.etapes[etape='mppt'].perte_pct`, part de l'énergie qui lui arrive) dit si c'est l'essentiel ou quelques
    heures. ≥ 50 % : « l'essentiel » ; en dessous : « la production des heures les plus chaudes » ; aucun chiffre servi :
    la seule phrase du serveur (`CAUSE_TENSION_CHAUD`), jamais « l'essentiel ». */
function CablagePerdLaProduction({ data }) {
  const [parametres, setParametres] = useSearchParams()
  const [expert] = useModeExpert()
  const p50 = data?.production?.total?.p50_kwh
  if (typeof p50 === 'number' && p50 <= 0) return null
  const refus = (code) => (data?.electrique?.verdicts ?? [])
    .find((v) => v?.code === code && v.conforme === false && typeof v.raison === 'string' && v.raison)
  const verdict = refus('vmp_hot_over_mppt_min')
  // L96F-3 (D-ACAL-422) — le sixième contrôle servi : sous la tension de démarrage, l'onduleur risque de ne pas démarrer.
  const demarrage = refus('vmp_hot_over_demarrage')
  if (!verdict && !demarrage) return null
  const phrase = (v) => `${v.raison.charAt(0).toUpperCase()}${v.raison.slice(1)}.`
  const onglet = premierOngletEtape('electrique', expert)
  const allerElectrique = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, onglet)
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  const perte = (data?.cascade?.etapes ?? []).find((e) => e?.etape === 'mppt')?.perte_pct
  const chiffre = typeof perte === 'number' && perte > 0 ? formatNumber(perte, { decimals: 1 }) : null
  let titre = verdict
    ? 'Avec ce raccordement, la production des heures où les panneaux chauffent est perdue.'
    : 'Avec ce raccordement, l’onduleur risque de ne pas démarrer quand les panneaux chauffent.'
  if (verdict && chiffre !== null) {
    titre = perte >= 50
      ? `Le raccordement tel qu’il est dessiné fait perdre l’essentiel de la production : ${chiffre} % de l’énergie est retirée par la plage de tension de l’onduleur.`
      : `Le raccordement tel qu’il est dessiné fait perdre la production des heures les plus chaudes : ${chiffre} % de l’énergie est retirée par la plage de tension de l’onduleur.`
  }
  return (
    <section className="cal-res-alerte" data-zone="cablage-perd-la-production" role="alert">
      <p className="cal-res-alerte-titre">{titre}</p>
      <p className="cal-res-alerte-texte">{`Cause : ${phrase(verdict ?? demarrage)}`}</p>
      {verdict && demarrage && <p className="cal-res-alerte-texte">{`Risque de non-démarrage : ${phrase(demarrage)}`}</p>}
      {onglet && (
        <button type="button" className="cal-res-lien" style={{ alignSelf: 'flex-start' }} onClick={allerElectrique}>
          Aller à l’étape Électrique
        </button>
      )}
    </section>
  )
}

function RendementHorsPlage({ parcours }) {
  const lignes = (parcours?.manque ?? []).filter((m) => m?.code === 'rendement_invraisemblable' && m.message)
  if (lignes.length === 0) return null
  return (
    <section className="cal-res-carte flex flex-col gap-1" data-testid="acal1623-rendement" role="status">
      {[...new Set(lignes.map((m) => m.message))].map((texte) => <p key={texte} className="m-0">{texte}</p>)}
    </section>
  )
}

/** ACAL1987 (D-ACAL-90 renversée : « Simulation must start by itself ») — la simulation PARTIE SEULE à l'enregistrement
    d'une pose complète (`simulation_automatique` de `GET resultat/`). En file ou en cours : « Simulation en cours… », sans
    bouton ; `GET resultat/` est relu en silence toutes les `intervalleMs` jusqu'à la fin, puis `onTermine` relit l'écran
    (le résultat s'affiche sans clic). La relecture d'attente ne passe pas par l'état de chargement de l'écran. R27-1 — une
    `raison` servie (PVGIS ne répond pas, nouvel essai automatique) remplace la phrase d'attente, telle quelle. */
function SimulationEnCours({ calepinageId, intervalleMs, onTermine, raison }) {
  useEffect(() => {
    // ACAL2086 — une relecture à la fois (lecture PARTAGÉE), sans plafond de durée : un échec réseau ou un 5xx allonge
    // l'attente (×2 à chaque échec, jusqu'à ×16) mais ne l'arrête pas. Seule la fin servie, ou une erreur définitive, relit l'écran.
    let fini = false
    let minuteur = null
    let echecs = 0
    const tour = () => {
      minuteur = setTimeout(() => {
        relireResultatPartage(calepinageId)
          .then((r) => {
            if (fini) return
            if (r?.data?.simulation_automatique?.en_cours === true) { echecs = 0; tour(); return }
            fini = true
            onTermine?.()
          })
          .catch((e) => {
            if (fini) return
            if (erreurDefinitive(e)) { fini = true; onTermine?.(); return }
            echecs = Math.min(echecs + 1, 4)
            tour()
          })
      }, intervalleMs * 2 ** Math.min(echecs, 4))
    }
    tour()
    return () => { fini = true; clearTimeout(minuteur) }
  }, [calepinageId, intervalleMs, onTermine])
  return (
    <section className="cal-res-carte flex flex-col gap-1" data-zone="simulation-en-cours" role="status">
      <h2 className="cal-res-titre">Simulation en cours…</h2>
      <p className="cal-res-sourdine m-0">
        {typeof raison === 'string' && raison
          ? raison : 'La pose enregistrée est complète : la simulation est partie d’elle-même. Le résultat s’affichera ici.'}
      </p>
    </section>
  )
}

/** ACAL1987 — la dernière pose enregistrée était INCOMPLÈTE : la simulation n'est pas partie, et l'écran dit ce qui
    manque (phrases servies `simulation_automatique.manquants[].motif`, jamais réécrites). Omis sans liste servie. */
function SimulationEnAttente({ calepinageId, manquants }) {
  const lignes = (manquants ?? []).filter((m) => typeof m?.motif === 'string' && m.motif)
  if (lignes.length === 0) return null
  return (
    <section className="cal-res-carte flex flex-col gap-1" data-zone="simulation-manque" role="status">
      <p className="m-0">Il manque {lignes.length > 1 ? 'ceci' : 'une chose'} pour que la simulation parte seule :</p>
      <ul className="m-0">
        {/* Lot 61 (point 2) — le MÊME lien qu'en Expert (`LienHorsReglages`, même condition) : la cible servie `toit` mène à l'étape Toit. */}
        {lignes.map((m) => (
          <li key={m.motif}>
            {m.motif}
            {(!m.cible || m.cible.etape) && <LienHorsReglages calepinageId={calepinageId} champ={m.champ} cible={m.cible} motif={m.motif} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** R104-9 — la pose à l'écran n'est pas celle des chiffres servis (scène modifiée depuis l'enregistrement, signal de la
    coque) : l'étape le DIT, avec les deux nombres quand ils diffèrent, et le geste. Rien n'est calculé : `enregistres` est
    `pose.total_modules` servi, `ecran` le compte du document du constructeur. */
function PoseEcranDifferente({ enregistres, ecran, sansGeste }) {
  const n = (v) => `${formatNumber(v, { decimals: 0 })} panneau${v > 1 ? 'x' : ''}`
  const autreCompte = typeof ecran === 'number' && ecran !== enregistres
  return (
    <section className="cal-res-alerte" data-zone="pose-ecran-differente" role="status">
      <p className="cal-res-alerte-titre">
        {autreCompte
          ? `Les chiffres de cette étape sont ceux de la pose enregistrée de ${n(enregistres)} ; la pose à l’écran en compte ${formatNumber(ecran, { decimals: 0 })}, pas encore enregistrés.`
          : `La pose à l’écran a été modifiée depuis son enregistrement : les chiffres de cette étape sont ceux de la pose enregistrée (${n(enregistres)}).`}
      </p>
      {!sansGeste && <p className="cal-res-alerte-texte">Enregistrez la pose, puis relancez la simulation pour voir ses résultats.</p>}
    </section>
  )
}

/** R104-11 — sans tuiles : POURQUOI la part de la consommation manque et quel champ la débloque (lectures de la tuile). */
function ConsommationAbsente({ data, calepinageId, leadId }) {
  const champ = champDeLaConsommation(data, leadId)
  const lien = champ?.cible ? lienManque(calepinageId, champ.cible) : champ?.lien
  return (
    <section className="cal-res-carte" data-zone="consommation-a-renseigner" role="status">
      <p className="m-0">{raisonPartAbsente(data)}</p>
      {champ && (
        <p className="cal-res-sourdine m-0">
          {champ.texte}
          {lien && <>{' '}<Link to={lien} className="cal-res-lien-devis">{champ.libelle}</Link></>}
        </p>
      )}
    </section>
  )
}

export default function EtapeResultats({
  calepinageId = null, lectureSeule = false, parcours = null, action = null, intervalleMs = 2000, contexte: contexteAtelier = null,
  builderApi = null, // la pose à l'écran : dite quand l'enregistrée est vide (R40 D3)
  enregistrerAvant = null, aDesRetouches = null, // la pose à l'écran est enregistrée avant la simulation
  enregistrementEnCours = false,
}) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute
  const [expert] = useModeExpert()
  const bureau = useBureau()
  const [avanceOuvert, setAvanceOuvert] = useState(null) // null = suit le mode ; sinon le choix de l'utilisateur
  const [sourcesOuvertes, setSourcesOuvertes] = useState(false)
  const { data: lu, loading, error, refetch } = useResource(
    // lecture partagée : une requête pour tous les écrans, publiée seulement si elle vaut pour la pose courante. ACAL2029 —
    // aucune réponse du serveur et un résultat déjà lu : il est redit (un refus du serveur, lui, reste un refus).
    () => relireResultatPartage(id).then((r) => ({ id, data: r.data }), (err) => {
      const garde = err?.response ? null : dernierResultat(id)
      if (garde) return { id, data: garde, nonRelu: true }
      throw err
    }), id,
    { errorMessage: messageResultatIndisponible },
  )
  // N12 — la dernière lecture PUBLIÉE prime (relecture de l'enregistrement, fin de la simulation relancée, lue par la coque ou un
  // autre écran) : « Simulation à jour » (en-tête) et le chiffre viennent de la MÊME lecture ; « en cours » publié se suit ici.
  const [publie, setPublie] = useState(null)
  useEffect(() => ecouterResultat(id, (d) => setPublie({ id, data: d })), [id])
  const data = publie?.id === id ? publie.data : lu?.id === id ? lu.data : null
  // ACAL2029 — hors ligne, les valeurs lues restent et le disent ; au retour du réseau, relues (elles restent affichées).
  const enLigne = useOnlineStatus()
  const coupe = useRef(false)
  useEffect(() => {
    if (!enLigne) { coupe.current = true; return }
    if (coupe.current) { coupe.current = false; refetch() }
  }, [enLigne, refetch])
  // HORSLIGNE — les valeurs à l'écran pendant la coupure restent dites telles tant qu'une autre lecture ne les a pas remplacées.
  const [datantDeLaCoupure, setDatantDeLaCoupure] = useState(null)
  if (!enLigne && data && datantDeLaCoupure !== data) setDatantDeLaCoupure(data)
  // Un résultat redit (`nonRelu`) reste dit tel tant qu'aucune lecture plus récente n'a été publiée.
  const nonRelu = !!error || (!!lu?.nonRelu && (publie?.id !== id || publie.data === lu.data))
  const echec = nonRelu && !loading // la relecture a répondu : sans résultat neuf
  const valeursGardees = (!enLigne || nonRelu || (!!data && datantDeLaCoupure === data)) && (
    <p className="cal-res-sourdine m-0" role="status" data-zone="valeurs-gardees">
      <span>{!enLigne ? VALEURS_HORS_LIGNE : echec ? VALEURS_RELECTURE_IMPOSSIBLE : VALEURS_RELECTURE_EN_COURS}</span>
      {enLigne && echec && (
        <button type="button" onClick={refetch} data-testid="cal-reessayer-lecture"
          className="ml-2 min-h-11 rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground">
          Réessayer
        </button>
      )}
    </p>
  )
  // T4-X8-013 — le résultat lu ici est celui que reprennent le résumé de la feuille « Avancé » et le Total du constructeur :
  // `relireResultatPartage` le publie, et jamais une lecture partie avant un enregistrement (critique K, A2).
  // ACAL1650 — en guidé le blocage vient de `simulation_automatique.manquants` (pas du bouton de calcul) : publié, le
  // rail compte les mêmes lignes que l'écran. Source propre : le retrait n'efface pas la publication du bouton.
  // Un pompage n'affiche pas ces lignes (pas d'onduleur à régler) : rien n'est publié, le rail ne les compte pas.
  const manquantsAuto = estAtelierPompage(contexteAtelier) ? undefined : data?.simulation_automatique?.manquants
  useEffect(() => {
    publierRefus(id, manquantsAuto, 'simulation_automatique')
    return () => publierRefus(id, [], 'simulation_automatique')
  }, [id, manquantsAuto])
  // T4-X5-001 — la taille de la conception (lecture partagée du design-context, jamais un second appel en vol).
  const contexte = useLectureServie('contexte', id, { actif: data?.conception != null })
  // R40 D3 — des panneaux posés à l'écran, aucun d'enregistré : l'étape dit la pose en cours (jamais « 0 », jamais « Posez »).
  // R104-9 — la scène diffère du document enregistré (signal de la coque) : la pose à l'écran est suivie elle aussi.
  const sceneModifiee = usePoseModifiee(id)
  const poseEcran = usePoseVivante(data?.pose?.total_modules === 0 || sansKwcServi(data?.pose) || sceneModifiee, builderApi)
  if (!data && (loading || error)) { // ACAL2029 — un résultat déjà lu ne cède jamais la place au squelette ni à l'erreur
    return (
      <EtatEcranAtelier id={id} loading={loading} error={error} testIdErreur="cal236-erreur" forme="resultats"
        onRetry={refetch} />
    )
  }
  // ACAL1268 (D-ACAL-66 = outil_pose) — un lead de pompage n'a ni production de réseau, ni couverture, ni économies, ni
  // onduleur : l'étape dit la taille de la pose servie et renvoie au devis agricole ; le pied et son bouton restent.
  if (estAtelierPompage(contexteAtelier)) {
    const pose = data?.pose
    const taille = typeof pose?.total_modules === 'number' && pose.total_modules > 0
      ? ` Pose : ${formatNumber(pose.total_modules, { decimals: 0 })} ${pose.total_modules === 1 ? 'panneau' : 'panneaux'}${typeof pose.kwc === 'number' ? ` · ${formatNumber(pose.kwc, { decimals: 2 })} kWc` : ''}.` : ''
    return (
      <div className="cal-res" data-zone="etape-resultats">
        {valeursGardees}
        <OutilPosePompage contexte={contexteAtelier}
          phrase={`Lead de pompage : l’atelier pose les panneaux, sans économies ni énergie du réseau.${taille}`} />
        {!expert && <EntreeVersions calepinageId={id} />}
        <PiedEtape><PiedResultats production={null} action={action} /></PiedEtape>
      </div>
    )
  }
  // Lot 23 — LA lecture partagée avec « Montrer au client » : la vue client montre le même chiffre dans le même état.
  const { simule, incomplet, complet } = etatSimulation(data)
  const Pied = incomplet && bureau ? Fragment : PiedEtape
  const total = data?.production?.total
  const leadId = contexteAtelier?.calepinage?.lead ?? (contexte.etat === 'ok' ? contexte.donnees?.calepinage?.lead : null) ?? null
  // R104-11 — période météo partielle (aucun P50 annuel) : ni tuiles ni état « incomplet », les notes restent dues.
  const periodePartielle = simule && !complet && !!periodeMeteo(data)
  const ouvert = avanceOuvert ?? expert
  const publiees = reglagesPublies(data?.simulation)
  const voirSources = () => { setSourcesOuvertes(true); setAvanceOuvert(true) }
  // « Voir les étapes » (pertes pas encore comptées) : ouvre « Détail des pertes et réglages » ; le défilement
  // jusqu'à lui se fait APRÈS son montage, dans `ResultatIncomplet` (ACAL1939).
  const voirEtapes = () => setAvanceOuvert(true)
  const note = publiees.length > 0
    ? <NoteValeursPubliees simulation={data?.simulation} onVoirSources={voirSources} /> : null
  // Lot 92 (maquette v2) — les pertes du pied, et celles dont le réglage figé est une valeur publiée (point doré du poste).
  const pertesDuPied = complet && !expert ? lignesPertes(data?.cascade) : []
  const pertesPubliees = lignesPertes(data?.cascade)
    .filter(([, , , reglage]) => publiees.some((cle) => cle === reglage || cle.endsWith(`.${reglage}`)))
  const auto = data?.simulation_automatique
  const enCours = !simule && auto?.en_cours === true
  const raisonPerimee = raisonDeRelance(data)
  // ACAL2015 / D-ACAL-86 — sans devis envoyé (aucun devis, ou un brouillon lié), à taille égale, la simulation à jour est LE
  // chiffre (le plus réaliste) : ni la production de la conception ni celle du devis brouillon ne sont redites à côté (les
  // phrases sans chiffre de la conception restent) ; les autres cas (autre taille, devis envoyé) restent comme avant.
  const tailleConception = data?.conception
    ? tailleDeLaConception(contexte.etat === 'ok' ? contexte.donnees : null, data.conception) : null
  const uniqueChiffre = complet && !!data?.conception && !data.conception.devis_envoye
    && memeTaille(tailleConception?.kwc, data?.pose?.kwc)
  // D-ACAL-275 — un devis lié encore en BROUILLON n'annonce rien, quelle que soit la taille ou la complétude du résultat.
  const brouillonLie = !data?.conception?.devis_envoye
    && (data?.conception?.devis_lie?.statut === 'brouillon' || data?.ecart_devis?.recu === false) // `recu` : servi sans conception


  const nonEnregistrees = data?.pose?.total_modules === 0 && poseEcran?.panneaux > 0
  // R104-9 — des panneaux enregistrés, une scène modifiée : les chiffres servis sont ceux de la pose ENREGISTRÉE.
  const autrePose = sceneModifiee && data?.pose?.total_modules > 0 && (poseEcran == null || poseEcran.panneaux > 0)
  const nulle = productionNulleAvecPanneaux(data) // Rejeu 24 — jamais « 0 kWh » pour une pose qui a des panneaux
  const dataAvant = donneesALEcran(data, poseEcran) // GUIDE-PUISSANCE — « Puissance » : celle de la bande Panneaux
  // Lot 69 (Y5) — un chiffre de production est déjà à l'écran (conception, devis ou annonce) : le titre ne le nie pas.
  const chiffreAffiche = [
    data?.pose?.total_modules === 0 ? null : (data?.conception ?? blocDuDevis(data))?.production_annuelle_kwh,
    brouillonLie ? null : data?.ecart_devis?.production_devis_kwh,
  ].some((n) => typeof n === 'number')

  const detail = (
      <details open={ouvert} onToggle={(e) => setAvanceOuvert(e.currentTarget.open)}
        className={complet && !expert ? '' : 'cal-res-carte'} data-zone="avance">
        <summary className="cursor-pointer font-medium">Détail des pertes et réglages</summary>
        {ouvert && (
          <div className="mt-3 flex flex-col gap-4">
            <PertesAvance calepinageId={id} lectureSeule={lectureSeule} onEnregistre={refetch}
              sourcesOuvertes={sourcesOuvertes} onSources={setSourcesOuvertes} />
          </div>
        )}
      </details>
  )

  // ACAL1822 — le pavé de la production (conception ou devis), la phrase « Le devis annonce » et la phrase d'écart : leur
  // hauteur dépend de ce que le serveur sert, le squelette ne peut pas la réserver. Au résultat complet ils se posent SOUS les tuiles
  // (la carte bleu nuit garde sa place, comme au squelette) ; avant, le héros n'existe pas encore : ils restent en tête.
  const paves = (
    <>
      {data?.pose?.total_modules === 0
        // Aucun panneau enregistré : aucune production n'est dite (ni celle de la conception du lead, ni celle d'un devis).
        ? (nonEnregistrees
          ? <p className="cal-res-carte" data-zone="production-pose-non-enregistree">
            {`${formatNumber(poseEcran.panneaux, { decimals: 0 })} panneau${poseEcran.panneaux > 1 ? 'x' : ''} posé${poseEcran.panneaux > 1 ? 's' : ''}, pas encore enregistré${poseEcran.panneaux > 1 ? 's' : ''}. Enregistrez pour voir la production.`}
          </p>
          : <p className="cal-res-carte" data-zone="production-sans-panneau">Posez des panneaux pour voir la production.</p>)
        : data?.conception
          ? <ProductionDeLaConception bloc={data.conception} pose={data?.pose} simulee={complet} taille={tailleConception}
            p50={complet && !nulle ? total?.p50_kwh : null} sansChiffre={uniqueChiffre} avant={!simule} enregistree={autrePose}
            onduleurs={data?.electrique?.onduleurs} conceptionRefusee={simule ? conceptionRefuseeServie(data) : null}
            horsPose={productionHorsPose({ chiffrage: (contexte.etat === 'ok' ? contexte.donnees?.chiffrage : null) ?? contexteAtelier?.chiffrage, plans: plansDesPans(data?.pose?.pans) })} />
          : <ProductionDuDevis bloc={blocDuDevis(data)} p50={complet ? total?.p50_kwh : null} incomplet={incomplet}
            pose={data?.pose} />}
      {/* ACAL1638 / D-ACAL-203 — dès qu'un devis est lié, la ligne dit ce que le document imprime : le chiffre unique
          (ACAL2015) ne remplace que la production de la conception, jamais ce que le devis annonce. */}
      {!uniqueChiffre && !brouillonLie && <DevisAnnonce ecart={data?.ecart_devis} complet={complet} conception={data?.conception} />}
      <DevisSansEcart data={data} />
    </>
  )

  // N23 — pendant l'enregistrement, ou la simulation déjà repartie, le geste n'est plus demandé.
  const autrePoseDite = autrePose && <PoseEcranDifferente enregistres={data.pose.total_modules} ecran={poseEcran?.panneaux ?? null} sansGeste={enregistrementEnCours || auto?.en_cours === true} />
  const alertes = (
    <>
      {!incomplet && autrePoseDite}
      {simule && <PanneauxNonRaccordes data={data} />}
      {/* Lot 41 — la simulation a réussi, la conception est refusée : dit près du résultat (avant simulation, c'est la
          carte du bouton de calcul qui le dit). */}
      {simule && !(incomplet && refusDejaDansLaListe(data, parcours)) && <AlerteConceptionRefusee calepinageId={id} donnees={data} />}
      {complet && <ProductionNulle data={data} />}
      {complet && <CablagePerdLaProduction data={data} />}
      {/* ACAL1623 — le rendement hors de la plage de la société : la phrase SERVIE (`parcours.manque`, code
          `rendement_invraisemblable`), lue en Guidé comme en Expert ; absente dès que la borne n'est plus franchie. */}
      {simule && <RendementHorsPlage parcours={parcours} />}
    </>
  )
  return (
    <div className="cal-res" data-zone="etape-resultats">
      {valeursGardees}
      {/* L92M (ACAL1833) — résultat incomplet : les deux colonnes de la maquette ouvrent l'étape, les bandeaux se lisent DESSOUS ;
          seule reste en tête la pose à l'écran différente de l'enregistrée (elle change le sens de tous les chiffres). */}
      {incomplet && autrePoseDite}
      {!complet && !incomplet && paves}
      {!complet && !incomplet && alertes}
      {enCours && <SimulationEnCours calepinageId={id} intervalleMs={intervalleMs} onTermine={refetch} raison={auto?.raison || raisonPerimee} />}
      {!simule && !enCours && <SimulationEnAttente calepinageId={id} manquants={auto?.manquants} />}
      {!simule && !enCours && (
        <ResultatAvantSimulation calepinageId={id} data={dataAvant} parcours={parcours}
          intervalleMs={intervalleMs} onTermine={refetch} chiffreAffiche={chiffreAffiche}
          enregistrerAvant={lectureSeule ? null : enregistrerAvant} aDesRetouches={aDesRetouches} />
      )}
      {(incomplet || (simule && periodeMeteo(data))) && (
        <ResultatIncomplet calepinageId={id} data={data} parcours={parcours} onVoirEtapes={voirEtapes} />
      )}
      {incomplet && alertes}
      {incomplet && paves}
      {/* R104-11 — résultat incomplet (pas de tuiles) : la batterie du devis (lié, ou reçu du lead) que la simulation ne compte pas reste dite
          (phrase et geste SERVIS, ceux de la tuile « De la consommation » du résultat complet). */}
      {(incomplet || periodePartielle) && batterieDuDevis(data) && (
        <p className="cal-res-carte m-0" data-zone="batterie-du-devis" role="status">
          {batterieDuDevis(data)}
        </p>
      )}
      {periodePartielle && partServie(data?.autoconsommation) === null && <ConsommationAbsente data={data} calepinageId={id} leadId={leadId} />}
      {complet && (
        <>
          <TuilesResultat data={data} nomProduction={autrePose ? 'Production la première année · pose enregistrée' : null}
            phraseCouverture={phraseCouvertureConception(data, contexte)}
            leadId={leadId} />
          {/* ACAL2170 — le milieu suit la tête : sa hauteur (feuille 54, `100cqh - 286px`) suppose les tuiles et une ligne
              au-dessus de lui. Les blocs de hauteur variable (conception, devis, câbles) viennent dessous, sinon à
              1440 × 900 les noms des mois passent sous le pied. Lot 90 : les alertes du résultat non plus ne le poussent pas,
              elles se lisent à DROITE du graphique (colonne qui défile dans sa hauteur). */}
          <section className="cal-res-milieu">
            <MoisParMois data={data} calepinageId={id} />
            <div className="cal-res-droite">
              <div className="cal-res-alertes" data-zone="alertes-resultat">{alertes}</div>
              <DuSoleilAuReseau cascade={data?.cascade} note={pertesDuPied.length > 0 ? null : note} publies={pertesPubliees.map((l) => l[4])}
                avis={<PointsElectriquesARegler calepinageId={id} parcours={parcours} />} />
            </div>
          </section>
          {paves}
          <ChutesTension resultat={data} className="cal-res-carte flex flex-col gap-1"
            classeTitre="cal-res-sourdine font-medium" />
          {/* ACAL995 — « Le futur devis annoncerait … » (ou « Le devis annonce ») : LA ligne du bandeau, au niveau essentiel, sous
              les tuiles. Une seule à l'écran : la ligne de l'écart servi (ACAL1638) la remplace quand elle est rendue plus haut. */}
          {!((!uniqueChiffre && typeof data?.ecart_devis?.production_devis_kwh === 'number') || (uniqueChiffre && !!data?.conception?.devis_lie)) && (
            <AnnonceDuDevis calepinageId={id} data={data} contexte={contexteAtelier ?? (contexte.etat === 'ok' ? contexte.donnees : null)} />
          )}
          {expert && <CeQueCeResultatSuppose cascade={data?.cascade} />}
        </>
      )}
      {/* ACAL1630 — les replis cachés du moteur, servis (`suppose[]`), sous la production ; vide ⇒ rien. En guidé,
          ils sont dans le bloc unique plus bas. */}
      {complet && !expert
        ? <BlocSuppose cascade={data?.cascade} suppose={data?.suppose} calepinageId={calepinageId} note={note}>{detail}</BlocSuppose>
        : <Suppose suppose={data?.suppose} calepinageId={calepinageId} />}
      {/* ACAL1958 — le bouton de l'étape est là dans les TROIS états (avant simulation, incomplet, complet) ;
          la phrase de durée ne lit que les valeurs d'un résultat complet.
          ACAL868 (R13) — posé au PIED du cadre (`<PiedEtape>`), hors du défilement, comme Toit, Panneaux et Électrique ;
          hors coque, rendu sur place. */}
      {/* L92M (ACAL1833) — résultat incomplet au bureau : la maquette n'a pas de barre collée au bas (elle cachait « Années basses » et
          l'indice) ; le bouton reste, à la suite de l'écran. */}
      <Pied>
        <PiedResultats production={complet ? data?.production : null} action={action}
          pastilles={pertesDuPied.map(([, , court]) => court)} publiees={pertesDuPied.length > 0 ? pertesPubliees.length : 0}
          onVoirSources={complet && !expert ? voirSources : null} />
      </Pied>
      {!(complet && !expert) && detail}
      {!expert && <EntreeVersions calepinageId={id} />}
    </div>
  )
}
