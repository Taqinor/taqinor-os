import { useContext, useEffect, useState } from 'react'
import { Link, useInRouterContext, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowDownToLine, Info } from 'lucide-react'
import { formaterHeureBrouillon } from '../atelier/contexteAtelier'
import usePeutGenererDevis from '../usePeutGenererDevis'
import { DELAI_PREPARATION_LONGUE_MS, MINUTES_DE_DELAI } from './telechargement'
import ApercuDocument from './ApercuDocument'
import Vignette from './Vignettes'
import { avisLuDansLApercu, CARTE_PAR_DEFAUT } from './cartesGuide'
import { publicDeLaPiece } from './publicDesPieces'
import { useModeExpert } from '../atelier/modeExpert'
import Attente from './Attente'
import { PARAM_ONGLET } from '../atelier/onglets'
import { PARAM_CHAMP } from '../atelier/ouvrirChamp'
import { lienEtape, lienManque } from '../production/lienManque'
import {
  LIBELLE_LECTURE_PRET, useEtatLecturePret, useLectureDeLaColonne, usePointsBloquants,
} from '../commun/lecturePretAEnvoyer'
import { ContexteDevisSigne } from '../commun/devisSigne'
import { cibleDuReglage } from '../commun/PretAEnvoyer.helpers'

/* ACAL1193 / ACAL1726 / ACAL1834 — « Documents du projet » (colonne de droite de la maquette v2 `Documents.dc.html`) :
   la COLONNE D'APERÇU du document choisi (320 px, avec « Aperçu » et « Télécharger » et la note bleue sous elle) et
   les cinq cartes (386 px) — vignette portrait, titre (qui choisit), deux lignes, pastille d'état « Prêt · PDF » ou
   « Il manque … » (celle que le serveur sert), icône de téléchargement. Cette colonne ne FAIT QUE présenter : les gestes
   (`onTelecharger`, `onApercu`, `chargerHtml`) et leurs erreurs sont ceux de `PanneauDocuments` (mêmes helpers, mêmes
   textes). Une pièce indisponible reste grisée avec son motif servi. */

function Erreurs({ erreurs }) {
  if (!erreurs?.length) return null
  return (
    <ul role="alert" className="cdoc-erreurs" data-testid="cal-docs-erreurs">
      {erreurs.map((e) => (
        <li key={`${e.champ}-${e.message}`}>{e.message}</li>
      ))}
    </ul>
  )
}

/** L'état de la pièce, en un mot : le format quand elle est prête, ce qui manque (libellé SERVI) sinon. */
function etatDeLaCarte(carte) {
  if (carte.disponible && (carte.aAffecter || carte.reglage)) return { ton: 'manque', texte: `Sans chaînes · ${String(carte.entree?.format || 'DXF').toUpperCase()}` }
  if (carte.disponible) return { ton: 'pret', texte: `Prêt · ${String(carte.entree?.format || 'PDF').toUpperCase()}` }
  // Lot 69 — « sans objet » SERVI par `sorties/` (la note de calcul d'un pompage) : jamais déduit du type de lead ici.
  if (carte.entree?.sans_objet) return { ton: 'manque', texte: 'Sans objet pour un pompage' }
  // ACAL2155 — la simulation repart seule (« en cours ») ou attend un geste (« à relancer ») : la carte le dit.
  if (carte.simulation === 'en_cours') return { ton: 'manque', texte: 'Simulation en cours' }
  if (carte.simulation === 'conception_en_recalcul') return { ton: 'manque', texte: 'Conception en recalcul' }
  if (carte.simulation === 'a_relancer') return { ton: 'manque', texte: 'Simulation à relancer' }
  const manque = carte.entree?.manque?.[0]?.libelle
  // N2 (lot 11) — « Sans objet » est réservé au schéma d'un POMPAGE (pas d'onduleur) : indisponible sans « manque » servi,
  // avec son motif. Une simulation PÉRIMÉE est à relancer, pas « sans objet » ; tout autre motif sans manque : « Pas encore
  // prête ». Le motif servi est dit sous la carte dans les trois cas.
  if (!manque && carte.motif && carte.code === 'plan_cablage' && !carte.nonExportable) return { ton: 'manque', texte: 'Sans objet pour ce projet' }
  if (!manque && /périmée/i.test(carte.motif || '')) return { ton: 'manque', texte: 'Simulation à relancer' }
  return { ton: 'manque', texte: manque ? `Il manque : ${manque}` : 'Pas encore prête' }
}

/** Lot 69 (ACAL1721) — l'avis (« Enregistrez le calepinage pour que le plan porte les chaînes. ») et la mention
    « Provisoire » d'une carte de `cartesGuide` : UN composant, rendu par la carte guidée ET par la ligne DXF de la vue
    Expert (`PanneauDocuments.jsx::SectionSorties`), qui rendait l'ancienne carte sans cette phrase. Les deux passent
    à la ligne, jamais coupés par l'ellipse du motif (`.cdoc-carte-avis`, `.cdoc-carte-mention`). */
function GesteAffecter({ onglet = 'affectation', testId = 'cal-docs-affecter', children = 'Affecter les chaînes' }) {
  const [, setParams] = useSearchParams()
  return (
    <button type="button" className="cdoc-carte-lien" data-testid={testId}
      onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set(PARAM_ONGLET, onglet); n.delete(PARAM_CHAMP); return n })}>
      {children}
    </button>
  )
}

function AffecterSiRoutee({ carte }) {
  const routee = useInRouterContext()
  if (!routee) return null
  if (carte?.aAffecter) return <GesteAffecter />
  // Lot 73 (E) — chaînes non calculables : le geste servi qui lève la cause (ex. « Choisir le module et l'onduleur »).
  const reglage = carte?.reglage
  return reglage?.geste && reglage.onglet
    ? <GesteAffecter onglet={reglage.onglet} testId="cal-docs-regler-chaines">{reglage.geste}</GesteAffecter> : null
}

/** Le lien qui accompagne un avis (rien hors d'un routeur). */
export function LienDAvis({ lien, testId }) {
  const routee = useInRouterContext()
  if (!routee || !lien) return null
  return <Link to={lien.vers} className="underline" data-testid={testId}>{lien.texte}</Link>
}

/** Le signe double ne passe jamais seul à la ligne (« protections / : chaque chiffre »). */
const insecable = (texte) => (typeof texte === 'string' ? texte.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : texte)

/** Lot 69 — le geste du contrôle bloquant : la même cible que « Régler » de « Prêt à envoyer ? ». Lot 91 (P2) — la pastille EST le
    geste : « Régler : … » en plus dessous redisait la même phrase et ôtait une rangée à la vignette de la maquette. */
function GesteLever({ calepinageId, point, children }) {
  const routee = useInRouterContext()
  return routee ? <BoutonLever calepinageId={calepinageId} point={point}>{children}</BoutonLever> : children
}

function BoutonLever({ calepinageId, point, children }) {
  const [, setParams] = useSearchParams()
  const naviguer = useNavigate()
  const cible = cibleDuReglage(point)
  if (!cible?.onglet) return children
  const lever = () => {
    if (cible.onglet === 'reglages') return naviguer(lienManque(calepinageId, cible))
    return setParams((p) => {
      const n = new URLSearchParams(p)
      n.set(PARAM_ONGLET, cible.onglet)
      if (cible.champ) n.set(PARAM_CHAMP, cible.champ)
      else n.delete(PARAM_CHAMP)
      return n
    }, cible.etapeSeule ? { state: { etapeChoisie: true } } : undefined)
  }
  return (
    <button type="button" className="cdoc-pastille-geste" data-testid="cal-docs-lever" title={`Régler : ${point.libelle}`} onClick={lever}>
      {children}
    </button>
  )
}

/** Lot 69 — « Prêt » n'est dit que si « Prêt à envoyer ? » le permet, sur le MÊME calcul que la colonne : contrôle pas
    encore lu ou en échec, devis signé (P95-03 : les points sont relevés pour information, rien ne bloque), lecture à
    refaire, ou un contrôle bloque l'ENVOI. A17 (cloud A) : le serveur ne refuse pas la pièce pour ce contrôle
    (`disponible` reste vrai, le bouton télécharge), la carte n'écrit donc pas « Bloqué ». */
function etatSelonLesControles(etat, { colonne, signe, lecture, point }) {
  if (etat.ton !== 'pret') return etat
  if (colonne?.etat === 'echec') return { ton: 'manque', texte: 'Contrôle non lu', echec: colonne }
  if (colonne?.etat === 'attente') return { ton: 'manque', texte: `Contrôles : ${LIBELLE_LECTURE_PRET.en_cours}` }
  if (signe) return etat
  if (lecture) return { ton: 'manque', texte: `Contrôles : ${LIBELLE_LECTURE_PRET[lecture]}` }
  if (point) return { ton: 'manque', texte: `À régler avant l’envoi : ${point.libelle}`, point }
  return etat
}

/** L93 (ACAL1834) — sur la carte du Guidé, un avis qui a son geste (facteur CO₂, « Affecter les chaînes », « Choisir le
    module… ») ou sa mention (conception en recalcul) tient sur UNE ligne : ce geste ou cette mention. La phrase servie reste lue par un lecteur d'écran, en info-bulle, et s'écrit entière dans la
    colonne d'aperçu quand la carte est ouverte. */
export function AvisDeCarte({ carte, court = false }) {
  return (
    <>
      {court && avisLuDansLApercu(carte) ? (
        <p className="cdoc-carte-motif cdoc-carte-avis" data-testid={`cal-docs-avis-${carte.cle}`} title={carte.avis}>
          <span className="sr-only">{carte.avis} </span>
          <LienDAvis lien={carte.avisLien} testId={`cal-docs-avis-lien-${carte.cle}`} />
          {carte.mention ? <span data-testid={`cal-docs-provisoire-${carte.cle}`}>{carte.mention}</span> : null}
        </p>
      ) : carte?.avis ? (
        <p className="cdoc-carte-motif cdoc-carte-avis" data-testid={`cal-docs-avis-${carte.cle}`}>
          {carte.avis} <LienDAvis lien={carte.avisLien} testId={`cal-docs-avis-lien-${carte.cle}`} />
        </p>
      ) : null}
      <AffecterSiRoutee carte={carte} />
      {carte?.mention && !(court && carte.avis) ? (
        <p className="cdoc-carte-motif cdoc-carte-mention" data-testid={`cal-docs-provisoire-${carte.cle}`}>{carte.mention}</p>
      ) : null}
    </>
  )
}

function Carte({ calepinageId, carte, controles, choisie, enCours, enFond, erreurs, onChoisir, onTelecharger }) {
  const { disponible } = carte
  // Lot 69 — une préparation qui dure : au-delà du délai, la carte le dit et propose de relancer (pièces `documents/` seulement).
  const [longue, setLongue] = useState(false)
  const preparation = enCours && carte.entree?.methode !== 'POST'
  useEffect(() => {
    if (!preparation) return undefined
    const minuterie = setTimeout(() => setLongue(true), DELAI_PREPARATION_LONGUE_MS)
    return () => { clearTimeout(minuterie); setLongue(false) }
  }, [preparation])
  const etat = etatSelonLesControles(etatDeLaCarte(carte), controles)
  return (
    <article data-testid="cal-docs-carte" data-document={carte.cle} data-disponible={disponible ? 'oui' : 'non'}
      data-choisie={choisie ? 'oui' : 'non'} className="cdoc-carte">
      <Vignette nom={carte.vignette} />
      <div className="cdoc-carte-texte">
        <button type="button" className="cdoc-carte-titre" aria-pressed={choisie} onClick={() => onChoisir(carte.cle)}>
          {carte.titre}
        </button>
        <p className="cdoc-carte-description">
          {insecable(carte.description)}
        </p>
        <div className="cdoc-carte-etat">
          <span className="cdoc-pastille" data-ton={etat.ton} data-testid={`cal-docs-pastille-${carte.cle}`}>
            <span className="cdoc-pastille-point" aria-hidden="true" />
            {etat.point ? <GesteLever calepinageId={calepinageId} point={etat.point}>{etat.texte}</GesteLever> : etat.texte}
          </span>
          {carte.livre ? (
            // ACAL1723 — la carte livre le schéma ; le plan de câblage (modules teintés), même pièce qu'en Expert, reste à côté.
            <button type="button" className="cdoc-carte-lien" disabled={!disponible || !carte.entree?.disponible || enCours}
              data-testid={`cal-docs-plan-cablage-${carte.cle}`} onClick={() => onTelecharger({ ...carte, livre: undefined })}>
              Plan de câblage
            </button>
          ) : null}
        </div>
        <AvisDeCarte carte={carte} court />
        {etat.echec ? (
          <>
            <p className="cdoc-carte-motif" role="alert">{etat.echec.message}</p>
            <button type="button" className="cdoc-carte-lien" onClick={() => etat.echec.relire()}>Réessayer</button>
          </>
        ) : null}
        {carte.simulation === 'a_relancer' && calepinageId ? (
          <Link className="cdoc-carte-lien" to={lienEtape(calepinageId, 'resultats')} data-testid={`cal-docs-relancer-${carte.cle}`}>
            Relancer dans Résultats
          </Link>
        ) : null}
        {!disponible && carte.motif ? (
          <p className="cdoc-carte-motif" data-testid={`cal-docs-motif-${carte.cle}`}
            data-deja-dit={etat.texte.startsWith('Il manque') ? 'oui' : undefined}>{carte.motif}</p>
        ) : null}
        {preparation ? (
          <Attente className="cdoc-carte-motif cdoc-carte-mention" role="status" data-testid="cal-docs-attente"
            texte={longue
              ? 'La préparation dure plus longtemps que prévu : elle continue, patientez.'
              : enFond ? 'Préparation en cours.' : `Préparation en cours : jusqu'à ${MINUTES_DE_DELAI} minutes.`} />
        ) : null}
        <Erreurs erreurs={erreurs} />
        {!enCours && erreurs?.length && carte.source === 'document' && !carte.livre ? (
          <button type="button" className="cdoc-carte-lien" data-testid="cal-docs-attente-relancer"
            onClick={() => onTelecharger(carte)}>
            Relancer
          </button>
        ) : null}
      </div>
      <button type="button" className="cdoc-icone" disabled={!disponible || enCours} aria-busy={enCours || undefined}
        aria-label={`Télécharger : ${carte.titre}`} title="Télécharger"
        data-testid={`cal-docs-telecharger-${carte.cle}`} onClick={() => onTelecharger(carte)}>
        <ArrowDownToLine size={20} aria-hidden="true" />
      </button>
    </article>
  )
}

export default function ColonneDocuments({
  calepinageId = null, cartes, enregistreLe = null, enCoursDe, enFondDe = () => false, apercuEnVolDe = () => false, erreursDe, onTelecharger, onApercu, chargerHtml = null, chargerPdf = null, devisEnvoye = null, publics,
}) {
  const [expert, basculerExpert] = useModeExpert()
  const lecture = useEtatLecturePret(calepinageId)
  const colonne = useLectureDeLaColonne(calepinageId)
  const lus = usePointsBloquants(calepinageId)
  const controles = {
    colonne, lecture, signe: useContext(ContexteDevisSigne), point: (colonne ? colonne.bloquants : lus)?.[0],
  }
  const heure = enregistreLe ? formaterHeureBrouillon(enregistreLe) : ''
  const peutDevis = usePeutGenererDevis() // D-ACAL-106 — le Technicien n'a ni devis ni prix : la note ne les promet pas
  // La pièce choisie, tant que l'on n'en a pas choisi une autre : celle de la maquette v2 (le Plan de pose) dès que le serveur
  // la sert (prête ou non : une pièce non prête s'ouvre avec son motif), sinon la première pièce prête, sinon la première.
  const [cleChoisie, setCleChoisie] = useState(null)
  const choisie = cartes.find((c) => c.cle === cleChoisie) ?? cartes.find((c) => c.cle === CARTE_PAR_DEFAUT)
    ?? cartes.find((c) => c.disponible) ?? cartes[0] ?? null
  const note = (
    <div className="cdoc-info" data-testid="cal-docs-info-devis">
      <Info size={18} aria-hidden="true" />
      <span>
        {peutDevis
          ? 'Le devis remis au client ne se fait pas ici\u00a0: il est créé à partir du devis, avec ses prix. «\u00a0Générer le devis\u00a0» prépare ce devis avec ce calepinage.'
          : 'Ces documents ne sont pas le devis remis au client.'}
      </span>
    </div>
  )
  return (
    <section data-testid="cal-docs-liste" aria-labelledby="cdoc-docs-titre" className="cdoc-docs">
      <div className="cdoc-docs-tete">
        <h2 id="cdoc-docs-titre" className="cdoc-titre">Documents du projet</h2>
        {heure ? <span className="cdoc-sous">{`Faits à partir de la version enregistrée à ${heure}.`}</span> : null}
        {/* D107-9 — le Guidé ne montre que cinq pièces : il dit où sont les autres et y mène. B74 : en tête, les cinq cartes
            se partagent toute la hauteur, comme la maquette. */}
        {!expert && cartes.length > 0 && (
          <button type="button" data-testid="cal-docs-vers-expert" onClick={() => basculerExpert(true)} className="cdoc-sous cdoc-lien focus-ring"
            title="Voir les autres documents, classés par destinataire (mode Expert)">Voir les autres (Expert)</button>
        )}
        {devisEnvoye}
      </div>
      {cartes.length === 0 ? (
        <>
          <p className="cdoc-sous" data-testid="cal-docs-vide">Aucun document disponible pour l’instant.</p>
          {note}
        </>
      ) : (
        <div className="cdoc-docs-corps">
          <ApercuDocument key={choisie.cle} carte={choisie} enCours={enCoursDe(choisie) || apercuEnVolDe(choisie)} apercuEnVol={apercuEnVolDe(choisie)} onApercu={onApercu}
            onTelecharger={onTelecharger} chargerHtml={chargerHtml} chargerPdf={chargerPdf} note={note} avisEntier={avisLuDansLApercu(choisie)}
            destinataire={publicDeLaPiece(choisie.livre || choisie.code, publics) /* D107-9 — le public de ce que la carte LIVRE */} />
          <div className="cdoc-cartes">
            {cartes.map((carte) => (
              <Carte key={carte.cle} calepinageId={calepinageId} carte={carte} controles={controles} choisie={carte.cle === choisie.cle} enCours={enCoursDe(carte)} enFond={enFondDe(carte)}
                erreurs={erreursDe(carte)} onChoisir={setCleChoisie} onTelecharger={onTelecharger} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
