import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PVGIS_LIVE_LOSS_PCT } from '@rooflib/systemLoss'
import { tailleDifferente, texteKwc } from '@roofpro/tailleConception' // T4-X9 — LE prédicat de taille
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import { ecartEstNul, formatDate, formatEcartPct, formatNumber, formatPercent } from '../../../lib/format'
import { PARAM_ONGLET } from '../atelier/onglets'
import { ecouterResultat, relireResultatPartage } from '../atelier/simulationFraiche'
import { estProfilDepart, MENTION_PUBLIEE, referenceLisible } from '../reglages/profilDepart'
import {
  abonnerPeremptionDatee, devisQuiAnnonce, devisRecuServi, estIncomplet, ligneDuRegistre, nomDeComposante, nomDuReglage, periodeMeteo, peremptionDateeMontee,
  phraseSimulationARefaire, simulationARefaire, valeurDuReglage,
} from './BandeauProvenanceProduction.helpers'
import { plansDesPans, productionHorsPose } from '../productionDeLaPose' // P08-1
import { libelleSource } from './DiagrammePertes.helpers'
import { MOTIF_PRODUCTION_NULLE, productionNulleAvecPanneaux } from './chiffresServis'
import Pourquoi from '../commun/Pourquoi'
import { lienManque } from './lienManque'

/* ============================================================================
   CALX65 — DIRE, DANS L'ATELIER, LAQUELLE DES DEUX PRODUCTIONS PARLE.
   ----------------------------------------------------------------------------
   Constat : `apps/web/src/lib/roofEstimate.ts:16-21` passe `loss=20` à PVGIS
   `PVcalc` pour la carte « Recommandation » du constructeur (`optimizer.ts`,
   `paintCard`, décision D4 — ce paramètre reste TEL QUEL, ce bandeau ne le
   modifie JAMAIS et ne touche AUCUNE ligne de cette carte). Après CALX5 le
   panneau Production publie un P50 issu de la chaîne de pertes RÉELLE : rien
   ne disait pourquoi les deux nombres diffèrent. Parité OpenSolar, qui NOMME
   le calculateur derrière chaque résultat affiché (PVWatts ou SAM) :
   https://support.opensolar.com/hc/en-us/articles/4410730225177.

   AUCUN CALCUL ICI. `p50_kwh` et `calcule_le` viennent tels quels de
   `GET resultat/` (CALX70, contrat `calepinage_resultat.json`) ; la mention
   « pertes forfaitaires 20 % » est un TEXTE FIXE qui décrit le paramètre
   `loss=20` de la carte du constructeur (D4), jamais une valeur relue dessus.

   SANS SIMULATION, UNE SEULE MENTION (Done). Le bandeau n'affirme jamais
   qu'une simulation existe là où `production.total.p50_kwh` vaut `null` — ce
   qui couvre AUSSI le cas périmé (CALX70 : `production` publiée `null` en
   entier tant que le document a changé depuis le dernier calcul).
   ========================================================================== */

/* ACAL894 — PVGIS n'est nommé que s'il a répondu pour la carte (attribut
   `data-source-prod` de `#rp9-reco-why`, posé par `optimizer.ts::paintCard`) ;
   la perte citée est la constante réellement passée au service, importée. */
const MENTION_PVGIS = `Estimation rapide (PVGIS PVcalc, pertes forfaitaires ${PVGIS_LIVE_LOSS_PCT} %)`
/* R81 — la mention de l'atelier ne parle JAMAIS de simulation : « avant la simulation » contredisait, sur la même ligne,
   « — Simulation : P50 … » dès qu'une simulation existait (y compris celle que le serveur lance seul après un
   enregistrement). Jamais simulé : la ligne dit seulement ce qu'est le chiffre ; simulé : la moitié « Simulation »
   vient à sa suite. */
const MENTION_ATELIER = "Estimation rapide de l'atelier"
const pvgisARepondu = (source) => /PVGIS/.test(source || '') && !/indisponible|table/i.test(source || '')

/** Une ligne du tableau d'incertitude : composante, σ, source, référence (« non publié » quand le serveur n'en sert pas). */
function LigneIncertitude({ c }) {
  return (
    <tr className="border-t border-border/60" data-testid="enf15-composante">
      <td className="min-w-[10rem] px-3 py-1">{nomDeComposante(c.nom)}</td>
      <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">
        {formatPercent(c.sigma_relatif * 100, { decimals: 1 })}
      </td>
      <td className="px-3 py-1">{c.source ? libelleSource(c.source) : 'non publié'}</td>
      <td className="px-3 py-1">
        <span className="block max-w-[14rem] truncate" title={nonPublie(c.reference)} data-testid="enf15-reference">
          {nonPublie(c.reference)}
        </span>
      </td>
    </tr>
  )
}

function useSourceCarte() {
  const lire = () => document.getElementById('rp9-reco-why')?.dataset?.sourceProd ?? ''
  const [source, setSource] = useState(lire)
  useEffect(() => {
    const obs = new MutationObserver(() => setSource(lire()))
    obs.observe(document.body, { subtree: true, childList: true, attributeFilter: ['data-source-prod'] })
    return () => obs.disconnect()
  }, [])
  return source
}

/** `variante` (T4-X7-013, revue) : l'atelier est sur la variante d'un devis (`contexte.variante`, `?devis=`) — `chiffrage`
    est alors celui du devis de la VARIANTE, alors que `conception.devis_lie` de `GET resultat/` est le devis du calepinage
    de BASE : jamais sa référence à côté du chiffre d'un autre devis. Le contexte ne sert pour la variante ni référence ni
    « à jour » : la ligne dit « Le devis annonce » sans nommer de devis, comme avant. */
export default function BandeauProvenanceProduction({ calepinageId, chiffrage = null, devisLie = false, variante = false }) {
  const source = useSourceCarte()
  const { data: lu, loading: enLecture } = useResource(
    () => relireResultatPartage(calepinageId), calepinageId, // ACAL2075 — lecture partagée
    {
      select: (r) => r.data,
      errorMessage: 'Provenance de la production indisponible.',
      enabled: Boolean(calepinageId),
    },
  )
  // T4-X8-013 — le résultat que l'étape Résultats relit prime sur cette lecture (faite parfois avant la simulation).
  const [publie, setPublie] = useState({ id: null, data: null })
  useEffect(() => ecouterResultat(calepinageId, (d) => setPublie({ id: calepinageId, data: d })), [calepinageId])
  const data = publie.id === calepinageId && publie.data ? publie.data : lu
  // ACAL995 — la ligne « devis annonce » est UNE seule à l'écran : quand l'étape Résultats la porte (essentiel), ce bandeau la tait.
  const annonceDansEtape = useSyncExternalStore(abonnerAnnonce, () => annonceMontee(calepinageId))
  // Lot 52 (point 6) — la phrase DATÉE de l'onglet Production est à l'écran : la ligne non datée ne la redit pas.
  const peremptionDatee = useSyncExternalStore(abonnerPeremptionDatee, () => peremptionDateeMontee(calepinageId))

  const p50 = data?.production?.total?.p50_kwh
  const aSimulation = p50 !== null && p50 !== undefined
  // R2-06 — un P50 incomplet est une borne haute : la MÊME mention que l'onglet Production.
  const borneHaute = aSimulation ? mentionBorneHaute(data?.production?.total) : null
  // P95-11 — un P50 servi à 0 n'est pas une production : « non calculée », jamais un zéro ni un écart (−100 %) tiré de lui.
  const sansProduction = aSimulation && !(p50 > 0)

  return (
    <p className="mt-2 text-xs text-foreground" data-testid="calx65-bandeau">
      <span data-testid="calx65-rapide">{pvgisARepondu(source) ? MENTION_PVGIS : MENTION_ATELIER}</span>
      {!aSimulation && simulationARefaire(data) && !peremptionDatee && (
        <span className="block" data-testid="cal-simulation-a-refaire">
          {`${phraseSimulationARefaire(data)} `}
          <Link to={`/calepinage/${calepinageId}?${PARAM_ONGLET}=production`} className="text-primary-text underline">
            relancer la simulation
          </Link>
        </span>
      )}
      {/* Reprise lot 22 — recalculé et toujours partiel : la phrase servie, sans lien de relance (même fichier, même
          résultat) ; le geste (fichier de douze mois ou source par défaut) est dans la phrase. */}
      {!aSimulation && !simulationARefaire(data) && periodeMeteo(data) && (
        <span className="block" data-testid="cal-periode-meteo">{periodeMeteo(data).message}</span>
      )}
      {aSimulation && (
        <span data-testid="calx65-simulation">
          {productionNulleAvecPanneaux(data) && ` — Simulation : ${MOTIF_PRODUCTION_NULLE}`}
          {!productionNulleAvecPanneaux(data) && (sansProduction
            ? ' — Simulation : production non calculée'
            : <>{' — Simulation : P50 '}{formatNumber(p50, { decimals: 0 })}{' kWh/an'}</>)}
          {borneHaute && <span data-testid="calx65-borne-haute">{` (${borneHaute})`}</span>}
          {', chaîne de pertes du '}
          {data?.calcule_le ? formatDate(data.calcule_le) : 'date non publiée'}
          {' — '}
          <Link
            to={`/calepinage/${calepinageId}?${PARAM_ONGLET}=production`}
            className="text-primary-text underline"
            data-testid="calx65-lien-production"
          >
            voir la Production
          </Link>
        </span>
      )}
      <EcartDevis annonce={devisQuiAnnonce(data)} borneHaute={borneHaute} sansProduction={sansProduction} />
      {/* R77 — état de lecture neutre : tant que `GET resultat/` n'a pas répondu, la taille de la pose est inconnue et la ligne
          disait « Conception du lead … » avant de changer de phrase. Rien de chiffré avant la lecture (échec : l'ancienne ligne). */}
      {!(enLecture && !data) && !annonceDansEtape && (
        <DevisAnnonce chiffrage={chiffrage} p50={aSimulation && !sansProduction ? p50 : null} borneHaute={borneHaute} devisLie={devisLie}
          kwcPose={data?.pose?.kwc} plans={plansDesPans(data?.pose?.pans)} conception={variante ? null : data?.conception}
          devisRecu={variante ? null : devisRecuServi(data)}
          motifEcart={variante || data?.ecart_devis != null ? '' : data?.ecart_devis_motif}
          nomDevisLie={data?.devis_lie_reference || data?.conception?.devis_lie?.reference || ''} />
      )}
    </p>
  )
}

/** R2-06 — la mention d'un total incomplet (celle du serveur, à défaut le décompte), ou `null`. */
function mentionBorneHaute(total) {
  if (!estIncomplet(total)) return null
  const manquants = Array.isArray(total.socle_manquant) ? total.socle_manquant : []
  return total.mention || `borne haute — ${manquants.length} pertes non renseignées`
}

/* ACAL995 — ce que le devis ANNONCERA (`chiffrage` de design-context, ACAL993,
   reçu de l'atelier qui l'a déjà lu : jamais un second appel), SEULEMENT quand
   il n'imprime pas la pose réelle (« standard ville ») ; non chiffré ⇒ le motif
   servi. Écart = (simulation − devis) ÷ devis, à l'affichage. */
const ORIGINE_ANNONCE = {
  standard_ville: 'production standard de la ville',
  calepinage_enregistre: 'pose réelle recalculée par le moteur du devis',
  plan_par_defaut: 'production du toit supposé (plan par défaut), sans la pose de ce calepinage', // ADEV155, niveau 15
}
/* T4-U4-006 / T4-U4-017 — sans devis LIÉ au calepinage, le chiffre est celui du moteur du devis sur CETTE pose (la
   production standard de la ville) : jamais « Le devis annonce », qui faisait lire au vendeur l'estimation de l'atelier
   comme le chiffre envoyé au client.
   T4-X7-013 — la ligne ne dit que ce qui est SERVI : `conception.devis_lie` de `GET resultat/` ({devis, reference, statut,
   a_jour}, `null` sans devis lié). Lié et portant la pose ⇒ « Le devis DEV-… annonce » ; lié sans la pose (ou sans savoir) ⇒
   le chiffre est celui de la conception, le devis est nommé et dit à resynchroniser ; non lié ⇒ « aucun devis lié à CE
   calepinage » (le lead peut avoir d'autres devis : l'atelier ne les lit pas). Sans ce bloc (serveur d'avant) : `devisLie`. */
function phraseDuDevis(conception, devisLie) {
  const servi = conception && Object.prototype.hasOwnProperty.call(conception, 'devis_lie')
  if (!servi) return devisLie ? { annonce: 'Le devis annonce' } : { annonce: null }
  const lie = conception.devis_lie
  if (!lie) return { annonce: null }
  // D-ACAL-275 — un devis lié encore en BROUILLON qui porte la pose n'annonce rien : un seul chiffre (la simulation).
  if (lie.statut === 'brouillon' && lie.a_jour === true) return { annonce: null, silence: true }
  const nom = lie.reference ? `Le devis ${lie.reference}` : 'Le devis lié'
  if (lie.a_jour === true) return { annonce: `${nom} annonce` }
  return { annonce: null, suite: lie.a_jour === false ? (lie.ecart ? `${nom} : ${lie.ecart}` : `${nom} ne porte pas la pose enregistrée (à resynchroniser).`) : `Devis lié : ${lie.reference || 'sans référence'}.` }
}

/* ACAL995 — l'étape Résultats (Guidé comme Expert, niveau essentiel) monte `AnnonceDuDevis` : tant qu'elle est montée pour un
   calepinage, le bandeau de la colonne « Avancé » ne redit pas la même ligne (jamais deux sur le même écran). */
const annoncesMontees = new Map()
const abonnesAnnonce = new Set()
const abonnerAnnonce = (rappel) => { abonnesAnnonce.add(rappel); return () => abonnesAnnonce.delete(rappel) }
const annonceMontee = (id) => (annoncesMontees.get(id) || 0) > 0
function inscrireAnnonce(id) {
  annoncesMontees.set(id, (annoncesMontees.get(id) || 0) + 1)
  abonnesAnnonce.forEach((rappel) => rappel())
  return () => {
    annoncesMontees.set(id, (annoncesMontees.get(id) || 1) - 1)
    abonnesAnnonce.forEach((rappel) => rappel())
  }
}

/** La MÊME ligne que celle du bandeau (même composant, même phrase), montée à l'étape Résultats : `data` = le résultat servi
    de l'étape, `contexte` = le design-context de l'atelier (`chiffrage`, `calepinage.devis_lie`, `variante`). Sans la ligne du
    motif (`ecart_devis_motif`) : l'étape la dit déjà, UNE fois, par `EtapeResultats::DevisSansEcart` (relecture p2, B3). */
export function AnnonceDuDevis({ calepinageId, data, contexte }) {
  useEffect(() => inscrireAnnonce(calepinageId), [calepinageId])
  const total = data?.production?.total
  const p50 = total?.p50_kwh
  const aSimulation = p50 !== null && p50 !== undefined
  const variante = Boolean(contexte?.variante)
  return (
    <DevisAnnonce chiffrage={contexte?.chiffrage} p50={aSimulation ? p50 : null} classe="block cal-res-sourdine"
      plans={plansDesPans(data?.pose?.pans)} dejaDit={typeof data?.conception?.production_annuelle_kwh === 'number'}
      borneHaute={aSimulation ? mentionBorneHaute(total) : null}
      devisLie={Boolean(contexte?.calepinage?.devis_lie || contexte?.calepinage?.devis || contexte?.variante?.devis)}
      kwcPose={data?.pose?.kwc} conception={variante ? null : data?.conception}
      devisRecu={variante ? null : devisRecuServi(data)} />
  )
}

function DevisAnnonce({ chiffrage, p50, plans = [], dejaDit = false, borneHaute = null, devisLie = false, kwcPose = null, conception = null, motifEcart = '', nomDevisLie = '', devisRecu = null, classe = 'block' }) {
  const prod = chiffrage?.production_annuelle_kwh
  if (!prod) return null
  if (prod.etat === 'non_servi' || prod.etat === 'indisponible') {
    const motif = chiffrage.omissions?.find((o) => o.grandeur === 'production_annuelle_kwh')?.motif
    return <span className={classe} data-testid="acal995-devis-annonce">{`Le devis n’est pas encore chiffré : ${motif || 'motif non publié'}`}</span>
  }
  if (prod.etat !== 'servi' || !ORIGINE_ANNONCE[prod.source] || !prod.valeur) return null
  // P08-1 — la conception n'est pas calculée pour la pose : ni son kWh ni un écart. La phrase, une fois (`dejaDit` : la carte
  // de l'étape la porte) ; simulée, la simulation est le chiffre et la ligne se tait. Le motif servi du devis reste.
  const horsPose = productionHorsPose({ chiffrage, plans })
  if (horsPose) {
    return (
      <>
        {typeof p50 !== 'number' && !dejaDit && <span className={classe} data-testid="acal995-devis-annonce">{horsPose.phrase}</span>}
        {motifEcart && <span className={classe} data-testid="acal995-ecart-motif">{nomDevisLie ? `Le devis lié ${nomDevisLie} : ${motifEcart}` : `Devis lié : ${motifEcart}`}</span>}
      </>
    )
  }
  // ACAL1274 — pose réelle : la ligne ne se tait que si le devis imprime la simulation à l'affichage près.
  if (prod.source === 'calepinage_enregistre' && (typeof p50 !== 'number' || Math.round(p50) === Math.round(prod.valeur))) return null
  // T4-X9-004 — le bloc `chiffrage` est TOUJOURS celui de la conception du lead (`chiffrer_conception`, devis lié ou non) :
  // à une autre taille que la pose, la ligne nomme la conception et sa taille, sans écart contre la simulation de la pose.
  const kwcConception = chiffrage?.kwc?.etat === 'servi' ? chiffrage.kwc.valeur : null
  // Rejeu R5B (T4-X9-004, 26/11) — taille de la pose NON servie (`pose.kwc` nul : pan sans puissance lue) : rien ne prouve
  // que le chiffre est celui de « cette pose » — la ligne nomme la conception et SA taille, comme à une autre taille.
  const poseInconnue = typeof kwcConception === 'number' && typeof kwcPose !== 'number'
  if (poseInconnue || tailleDifferente(kwcConception, kwcPose)) {
    // R77 (ACAL995) — pas d'écart à une autre taille, mais le serveur dit POURQUOI (`ecart_devis_motif`, ex. « devis à
    // resynchroniser ») : la ligne le reprend mot pour mot, devis nommé (comme `EtapeResultats::DevisSansEcart`), jamais un chiffre.
    const motif = typeof motifEcart === 'string' ? motifEcart : ''
    // Le cadre du haut de l'étape (« Production de la conception : N kWh par an, calculée pour la conception du lead… ») dit
    // déjà ce chiffre : il n'est écrit qu'une fois (même prédicat que `EtapeResultats::ProductionDeLaConception`).
    const cadreDuHaut = typeof conception?.production_annuelle_kwh === 'number' && !poseInconnue
    return (
      <>
        {!cadreDuHaut && (
          <span className={classe} data-testid="acal995-devis-annonce">
            {`Conception du lead (${texteKwc(kwcConception)}) : ${formatNumber(prod.valeur, { decimals: 0 })} kWh/an — ${ORIGINE_ANNONCE[prod.source]}`}
          </span>
        )}
        {motif && (
          <span className={classe} data-testid="acal995-ecart-motif">
            {nomDevisLie ? `Le devis lié ${nomDevisLie} : ${motif}` : `Devis lié : ${motif}`}
          </span>
        )}
      </>
    )
  }
  const ecart = typeof p50 === 'number' ? ((p50 - prod.valeur) / prod.valeur) * 100 : null
  const { annonce, suite = null, silence = false } = phraseDuDevis(conception, devisLie)
  if (silence) return null
  const chiffre = `${formatNumber(prod.valeur, { decimals: 0 })} kWh/an — ${ORIGINE_ANNONCE[prod.source]}`
  // Rejeu R5B (T4-X9-004) — « cette pose » est la pose ENREGISTRÉE : sa taille est dite, pour qu'une pose vivante d'une
  // autre taille (barre de l'atelier, pas encore enregistrée) ne lise jamais ce chiffre comme le sien.
  const taille = typeof kwcPose === 'number' ? texteKwc(kwcPose) : null
  const surLaPose = taille ? `sur cette pose (${taille} enregistrés)` : 'sur cette pose'
  // ACAL1930 — sans devis lié, la ligne est au CONDITIONNEL (« Le futur devis annoncerait ») ; ce que disait l'ancien libellé
  // (taille de la pose enregistrée, « aucun devis lié à CE calepinage ») est dit en fin de ligne.
  const sansDevis = !annonce && !suite
  const sujet = annonce ?? (suite ? `Conception du lead ${surLaPose}` : 'Le futur devis annoncerait')
  // R104-13 — un devis reçu par le client est servi (cité ailleurs sur l'écran) sans être lié à ce calepinage : il est nommé.
  const nonLie = devisRecu
    ? `e devis ${devisRecu.reference} ${devisRecu.statut === 'accepte' ? 'accepté' : 'envoyé'} du lead n’est pas lié à ce calepinage.`
    : null
  const sansLien = nonLie ? `${taille ? 'l' : 'L'}${nonLie}` : `${taille ? 'aucun' : 'Aucun'} devis lié à ce calepinage.`
  const finSansDevis = sansDevis ? ` ${taille ? `Pose enregistrée : ${taille} ; ` : ''}${sansLien}` : null
  return (
    <span className={classe} data-testid="acal995-devis-annonce">
      {`${sujet} : ${chiffre}`}
      {ecart !== null && ` (${ecartEstNul(ecart) ? 'identique à l’étude technique' : `étude technique : ${formatEcartPct(ecart)}`}${borneHaute ? ` — ${borneHaute}` : ''})`}
      {suite && ` ${suite}`}
      {finSansDevis && `.${finSansDevis}`}
    </span>
  )
}

/* ============================================================================
   ACAL105 (D-ACAL-6) — LA PRODUCTION DU DEVIS ET L'ÉCART, SERVIS PAR LE SERVEUR.
   ----------------------------------------------------------------------------
   `GET resultat/` porte `ecart_devis` (ACAL104, contrat
   `calepinage_resultat.json`) : la production IMPRIMÉE au client (moteur du
   devis) et l'écart au P50 de l'étude. AUCUN calcul ici : les deux nombres
   sont affichés tels que servis ; `null` ⇒ rien. ACAL2015b / D-ACAL-275 —
   « imprimée au client » est celle du devis ENVOYÉ, nommé (`devisQuiAnnonce`).
   ========================================================================== */
function EcartDevis({ annonce, borneHaute = null, sansProduction = false }) {
  if (!annonce) return null
  const { reference, kwh, pct } = annonce
  return (
    <span className="block" data-testid="acal-ecart-devis">
      {`Devis ${reference ? `${reference} ` : ''}: `}
      {formatNumber(kwh, { decimals: 0 })}
      {' kWh/an (production imprimée au client)'}
      {/* ACAL2150 — un écart arrondi à 0,0 % n'est pas un écart (le serveur n'y joint aucune mention) : « identique ». */}
      {sansProduction && ' — écart non calculé'}
      {!sansProduction && pct !== null && pct !== undefined && (ecartEstNul(pct)
        ? <>{' — identique à l’étude technique'}{borneHaute ? ` (${borneHaute})` : ''}</>
        : <>{' — écart '}{formatEcartPct(pct)}{borneHaute ? ` (${borneHaute})` : ''}</>)}
    </span>
  )
}

// Lot 22 (ACAL1648) — le TITRE de chaque ligne (en mots de métier) ; le « ? » de la longueur de chaîne lit la clé `production.longueur_chaine` du registre servi.
const TITRES_SUPPOSE = { longueur_chaine_dossier: 'Longueur des chaînes', allee_par_defaut: 'Allée technique' }

/* ACAL980 — « Ce qui est supposé » : les replis cachés du moteur (`suppose[]` de
   `GET resultat/`, contrat `calepinage_resultat.json`), chacun avec sa valeur et
   le champ à renseigner. Rien n'est calculé ici ; liste vide ou absente ⇒ rien. */
export function Suppose({ suppose, calepinageId = null, integre = false }) {
  const { id: idUrl } = useParams()
  const id = calepinageId ?? idUrl
  if (!Array.isArray(suppose) || suppose.length === 0) return null
  return (
    <div className="text-sm" data-testid="acal980-suppose">
      {/* `integre` : posé DANS le bloc unique « Ce que ce résultat suppose » de l'étape Résultats guidée (son titre). */}
      {!integre && <p className="text-xs font-medium text-muted-foreground">Ce qui est supposé</p>}
      <ul className="list-disc pl-5 text-xs">
        {suppose.map((repli) => (
          <li key={repli.code} data-testid={`acal980-${repli.code}`}>
            {TITRES_SUPPOSE[repli.code] && (
              <span className="block font-medium text-foreground" data-testid="acal980-titre">
                {TITRES_SUPPOSE[repli.code]}
                {/* Réponse n° 7 — aucune longueur servie ⇒ « à confirmer », sans chiffre (jamais un « 16 » inventé). */}
                {repli.code === 'longueur_chaine_dossier' && repli.valeur == null && ' à confirmer'}
                {repli.code === 'longueur_chaine_dossier' && <Pourquoi cle="production.longueur_chaine" />}
              </span>
            )}
            {repli.libelle}
            {/* ACAL1630 (revue) — la cible SERVIE (`suppose[].cible`) fait du champ un lien ; sans cible, du texte.
                Critique O (A3) — « À renseigner » seulement quand la valeur est vraiment absente (`valeur` nulle) ;
                une valeur servie (repli du moteur, constat) est « À vérifier », le mot du pompage. */}
            <span className="block text-muted-foreground" data-testid="acal980-etiquette">
              {repli.valeur == null ? 'À renseigner : ' : 'À vérifier : '}
              {repli.cible && id
                ? <Link to={lienManque(id, repli.cible)} className="text-primary-text underline">{repli.champ}</Link>
                : repli.champ}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ACAL854 — l'écart à PVGIS que la simulation calcule déjà (`validation`,
   `services/validation.py::ecart_vs_pvcalc`) : la valeur servie, une décimale,
   signée. Aucun seuil ici : sans tolérance réglée par la société, pas de verdict. */
export function EcartPvgis({ validation }) {
  const pct = validation?.ecart_pct
  if (typeof pct !== 'number') return null
  const sansVerdict = validation.tolerance_pct == null && validation.verdict == null
  // ACAL1933 — « sans <designation>, que PVGIS compte » : les étapes omises SERVIES (`pertes_totales.omises_vs_pvgis`).
  const omises = (Array.isArray(validation.pertes_totales?.omises_vs_pvgis) ? validation.pertes_totales.omises_vs_pvgis : [])
    .map((o) => o?.designation).filter((d) => typeof d === 'string' && d)
  const sans = omises.length > 0
    ? `, sans ${omises.length > 1 ? `${omises.slice(0, -1).join(', ')} ni ${omises[omises.length - 1]}` : omises[0]}, que PVGIS compte`
    : ''
  return (
    <p className="text-sm text-muted-foreground" data-testid="acal854-ecart-pvgis">
      {`Comparé à PVGIS au même endroit${validation.pertes_totales?.egales === true ? ', à pertes système égales' : ''}${sans} : `}{formatEcartPct(pct)}
      <Pourquoi cle="production.ecart_pvgis" valeurs={{ validation }} />{/* ACAL873 */}
      {sansVerdict && (
        <span className="block text-xs" data-testid="acal854-sans-verdict">
          {'écart publié sans verdict — la tolérance n\'est pas réglée ('}
          <Link to="/calepinage/reglages#calx69-tolerance_validation_pct" className="text-primary-text underline"
            data-testid="acal854-lien-tolerance">régler la tolérance</Link>{')'}
        </span>
      )}
      <VoyantPvgis validation={validation} />
    </p>
  )
}

/* ACAL855 — le voyant affiche le `verdict` SERVI et la tolérance de la société ;
   il ne décide d'aucun seuil. */
function VoyantPvgis({ validation }) {
  const { verdict, tolerance_pct: tol, avertissement } = validation
  if (verdict !== 'dans_la_tolerance' && verdict !== 'hors_tolerance') return null
  const tolerance = `±${formatNumber(tol, { decimals: Number.isInteger(tol) ? 0 : 1 })} %`
  if (verdict === 'dans_la_tolerance') {
    return (
      <span className="mt-1 block w-fit rounded bg-success/10 px-2 py-1 text-xs text-success-text"
        data-testid="acal855-voyant" data-verdict="vert">
        {`Dans la tolérance de ${tolerance} réglée par votre société`}
      </span>
    )
  }
  return (
    <span className="mt-1 block w-fit rounded border border-warning/40 bg-warning/10 px-2 py-1 text-xs text-warning"
      data-testid="acal855-voyant" data-verdict="orange">
      {`Hors de la tolérance de ${tolerance} : vérifiez les pertes et la météo `}
      <Link to={`?${PARAM_ONGLET}=pertes`} className="underline" data-testid="acal855-lien-pertes">voir les pertes</Link>
      {avertissement && <span className="block" data-testid="acal855-avertissement">{avertissement}</span>}
    </span>
  )
}

export function BandeauBorneHaute({ total }) {
  if (!estIncomplet(total)) return null
  const manquants = Array.isArray(total.socle_manquant) ? total.socle_manquant : []
  const mention = mentionBorneHaute(total)
  return (
    <div
      className="flex flex-col gap-1 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
      role="status"
      data-testid="acal52-borne-haute"
    >
      <p className="font-medium" data-testid="acal52-mention">{mention}</p>
      {manquants.length > 0 && (
        <>
          {/* ACAL1968 — la mention SERVIE compte toutes les pertes pas encore comptées ; cette liste est la part du
              socle, celle qui empêche P75, P90 et P95 : on le dit, pour que le compte et la liste ne se contredisent pas. */}
          <p className="m-0 text-xs text-muted-foreground" data-testid="acal52-socle-titre">
            Parmi elles, celles qui bloquent P75, P90 et P95 :
          </p>
          <ul className="list-disc pl-5 text-xs text-muted-foreground" data-testid="acal52-socle-manquant">
            {manquants.map((poste) => <li key={poste}>{poste}</li>)}
          </ul>
        </>
      )}
      <Link
        to="/calepinage/reglages#calx69-section-simulation"
        className="w-fit text-xs font-medium text-primary underline"
        data-testid="acal52-lien-reglages"
      >
        Ouvrir les réglages de simulation
      </Link>
    </div>
  )
}

/** ACAL1654 (R44) — le registre des réglages SERVI (`GET parametres/` → `registre`) : l'unité et les mots de liste de chaque
    clé. Une lecture qui échoue (ou pas encore revenue) rend `null` : les valeurs se lisent alors sans unité, jamais fausses. */
function useRegistreReglages() {
  const { data } = useResource(
    () => calepinageApi.parametres.get(), null,
    { select: (r) => r?.data?.registre ?? null },
  )
  return data
}

/** Les réglages FIGÉS au calcul (`simulation.reglages_utilises`, D-ACAL-8) :
    clé, valeur, source — tels que le serveur les a gravés. ACAL698 : `ouvert`
    (facultatif) est piloté par `LigneValeursPubliees` ; absent = comportement
    d'origine (`<details>` non contrôlé). */
export function ReglagesUtilises({ simulation, ouvert, onBascule }) {
  const reglages = simulation?.reglages_utilises
  const registre = useRegistreReglages()
  const cles = reglages && typeof reglages === 'object' ? Object.keys(reglages) : []
  if (cles.length === 0) return null
  return (
    <details
      className="text-sm"
      data-testid="acal52-reglages-utilises"
      open={ouvert === undefined ? undefined : ouvert}
      onToggle={onBascule ? (e) => onBascule(e.currentTarget.open) : undefined}
    >
      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
        Réglages utilisés
      </summary>
      {/* ACAL1617 — replié, le tableau est retiré de la mise en page (`display: none`) : sinon ses cellules
          gardent une boîte à l'angle du panneau et recouvrent « Irradiance incidente », « Relief et horizon… ». */}
      <table className="mt-1 w-full text-xs [details:not([open])>&]:hidden">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="py-1 font-normal">Réglage</th>
            <th className="py-1 font-normal">Valeur</th>
            <th className="py-1 font-normal">Source</th>
          </tr>
        </thead>
        <tbody>
          {cles.map((cle) => (
            <tr key={cle} className="border-t border-border/60" data-testid="acal52-reglage">
              <td className="py-1">{nomDuReglage(cle, registre)}</td>
              <td className="py-1 tabular-nums" title={referenceLisible(reglages[cle]?.reference) || undefined}>
                {valeurDuReglage(cle.replace(/^electrique_societe\./, ''), reglages[cle]?.valeur, ligneDuRegistre(cle, registre))}
                {estProfilDepart(reglages[cle]?.reference) && (
                  <span className="block text-muted-foreground" data-testid="acal405-publiee">
                    {MENTION_PUBLIEE}
                  </span>
                )}
              </td>
              <td className="py-1">{libelleSource(reglages[cle]?.source)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

/* ============================================================================
   ENF15 — LA SOURCE MÉTÉO ET L'INCERTITUDE, TELLES QUE SERVIES.
   ----------------------------------------------------------------------------
   `GET resultat/` publie `meteo` (contrat `calepinage_meteo.json`, CALX143) et
   `incertitude` (contrat `calepinage_incertitude.json`, CALX144) depuis CALX70,
   mais aucun écran ne les lisait : le P90 s'affichait sans dire de quoi son σ
   est fait ni de quelle base météo il sort. AUCUN CALCUL ICI : chaque valeur
   est affichée telle que servie ; `null` ⇒ « non publié », jamais un zéro.
   ========================================================================== */
const nonPublie = (v) => (v === null || v === undefined || v === '' ? 'non publié' : String(v))

/** Le bloc `meteo` : service, bases, fenêtre, horizon, fuseau, date d'obtention. */
/** ACAL745 — « Deuxième source météo » : l'écart annuel servi entre deux bases
    (`meteo.comparaison_base`), son motif quand il est `null`, et le détail
    mensuel replié. Aucun verdict, aucune couleur : les valeurs telles que
    servies. Clé absente : rien. */
export function EcartBases({ comparaison }) {
  if (!comparaison || typeof comparaison !== 'object') return null
  const ecart = comparaison.ecart_pct
  const mois = Array.isArray(comparaison.mensuel) ? comparaison.mensuel : []
  if (ecart === null || ecart === undefined) {
    return (
      <p className="text-sm" data-testid="acal745-ecart">
        {`Deuxième source météo non comparée : ${comparaison.motif || 'motif non publié'}`}
      </p>
    )
  }
  return (
    <div className="text-sm" data-testid="acal745-ecart">
      <p>
        {`Deuxième source météo (${comparaison.base_comparee}) : ${formatPercent(ecart, { decimals: 1 })} `
          + `de rayonnement par an par rapport à ${comparaison.base_principale}`}
      </p>
      {mois.length > 0 && (
        <details data-testid="acal745-mensuel">
          <summary className="min-h-11 cursor-pointer text-sm">Mois par mois</summary>
          <ul className="text-sm">
            {mois.map((m) => (
              <li key={m.mois} data-testid={`acal745-mois-${m.mois}`}>
                {`Mois ${m.mois} : ${formatPercent(m.ecart_pct, { decimals: 1 })}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** ACAL746 (D-ACAL-81) — la comparaison NASA POWER servie (`meteo.comparaison_nasa_power`), EN UNE LIGNE à côté de la
    comparaison PVGIS-ERA5 : les deux irradiations horizontales annuelles et l'écart tels que servis, PVGIS restant
    la source du chiffre ; quand le service ne répond pas (`ecart_pct` null), le motif servi mot pour mot. Clé absente
    ou null : rien. Aucun calcul, aucun verdict. */
export function EcartNasaPower({ comparaison }) {
  if (!comparaison || typeof comparaison !== 'object') return null
  const ghi = comparaison.irradiation_horizontale_kwh_m2 || {}
  if (typeof comparaison.ecart_pct !== 'number' || typeof ghi.nasa_power !== 'number' || typeof ghi.pvgis !== 'number') {
    return (
      <p className="text-sm" data-testid="acal746-nasa">
        {`NASA POWER non comparée : ${comparaison.motif || 'motif non publié'}`}
      </p>
    )
  }
  return (
    <p className="text-sm" data-testid="acal746-nasa">
      {`NASA POWER : ${formatNumber(ghi.nasa_power, { decimals: 0 })} kWh/m² par an de rayonnement horizontal contre `
        + `${formatNumber(ghi.pvgis, { decimals: 0 })} pour PVGIS (${formatPercent(comparaison.ecart_pct, { decimals: 1 })}) — `
        + 'PVGIS reste la source du chiffre'}
    </p>
  )
}

/* Revue lot 6 (ACAL1715) — le mode météo dans les mots de l'écran des réglages (registre `mode_meteo`,
   `parametres_cles.LIBELLES_ENUM`), jamais le code brut « tmy ». Un mode inconnu reste tel que servi. */
const LIBELLES_MODE_METEO = { tmy: 'Année type (TMY)', pluriannuel: 'Plusieurs années réelles' }

export function SourceMeteo({ meteo }) {
  if (!meteo?.service) return null
  const horizon = meteo.horizon?.origine
    ? `${meteo.horizon.origine}${meteo.horizon.base_horizon ? ` (${meteo.horizon.base_horizon})` : ''}`
    : null
  const obtenue = meteo.obtenue_le
    ? `${formatDate(meteo.obtenue_le)}${meteo.depuis_cache ? ' (depuis le cache)' : ''}`
    : null
  const lignes = [
    ['Service PVGIS', meteo.service],
    ['Base de rayonnement', meteo.base_rayonnement],
    ['Base météo', meteo.base_meteo],
    ['Mode', LIBELLES_MODE_METEO[meteo.mode] ?? meteo.mode],
    ['Fenêtre', meteo.fenetre_annees],
    ['Horizon', horizon],
    ['Fuseau du site', meteo.heure?.fuseau_site],
    ['Obtenue le', obtenue],
  ]
  return (
    <>
    <details className="text-sm" data-testid="enf15-source-meteo">
      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Source météo</summary>
      <dl className="mt-1 grid grid-cols-2 gap-x-3 text-xs">
        {lignes.map(([libelle, valeur]) => (
          <div key={libelle} className="contents">
            <dt className="text-muted-foreground">{libelle}</dt>
            <dd data-testid="enf15-meteo-valeur">{nonPublie(valeur)}</dd>
          </div>
        ))}
      </dl>
    </details>
    <EcartBases comparaison={meteo.comparaison_base} />
    <EcartNasaPower comparaison={meteo.comparaison_nasa_power} />
    </>
  )
}

/** Le bloc `incertitude` : composantes sourcées, σ composé, ou le refus nommé. */
export function IncertitudeSigma({ incertitude }) {
  if (!incertitude) return null
  const composantes = Array.isArray(incertitude.composantes) ? incertitude.composantes : []
  const sigma = incertitude.sigma_total
  return (
    <details className="text-sm" data-testid="enf15-incertitude" open>
      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
        {'Incertitude (σ) : '}
        {sigma === null || sigma === undefined ? 'non composée' : formatPercent(sigma * 100, { decimals: 2 })}
        {incertitude.methode ? ` · ${incertitude.methode}` : ''}
        {incertitude.portee ? ` · portée ${incertitude.portee}` : ''}
      </summary>
      {incertitude.motif_refus && (
        <p className="mt-1 text-xs text-warning" data-testid="enf15-incertitude-refus">{incertitude.motif_refus}</p>
      )}
      {composantes.length > 0 && (
        // R87 D5 — 12 px de marge de chaque côté de chaque cellule (px-3), Composante sur 2 lignes au plus (largeur
        // minimale), Référence bornée et tronquée (texte entier au survol), défilement horizontal si la carte est étroite.
        <div className="mt-1 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="min-w-[10rem] px-3 py-1 font-normal">Composante</th>
                <th className="px-3 py-1 text-right font-normal">σ</th>
                <th className="px-3 py-1 font-normal">Source</th>
                <th className="px-3 py-1 font-normal">Référence</th>
              </tr>
            </thead>
            <tbody>
              {composantes.map((c) => <LigneIncertitude key={c.nom} c={c} />)}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}
