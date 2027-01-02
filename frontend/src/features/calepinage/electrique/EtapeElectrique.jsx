import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import { MESSAGE_DELAI_DEPASSE } from '../../../lib/apiError'
import { estDelaiDepasse } from '../delaiReseau'
import useResource from '../../../hooks/useResource'
import { formatNumber } from '../../../lib/format'
import { heureMaroc } from '../../../lib/dateLocale'
import { toastSuccess } from '../../../lib/toast'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger, ErrorBoundary, Spinner } from '../../../ui'
import { SurCarte } from '../atelier/coque/emplacements'
import { echecBloquantServi, etatCoupleServi } from '../atelier/coque/projet'
import { usePoseVivante } from '../atelier/coque/etapes/panneaux/constructeur'
import { estAtelierPompage } from '../atelier/contexteAtelier'
import { publierResultat } from '../atelier/simulationFraiche'
import OutilPosePompage from '../commun/OutilPosePompage'
import { CarteFlottante, Icone, Indicateur } from '../atelier/coque/primitives'
import { PARAM_ONGLET, ongletParCle } from '../atelier/onglets'
import { premierOngletEtape } from '../atelier/parcoursGuide'
import { PARAM_CHAMP, attendreElement } from '../atelier/ouvrirChamp'
import PretAEnvoyer from '../commun/PretAEnvoyer'
import {
  DELAIS_RELECTURE_MS, PLAFOND_RECALCUL_MS, signalerPoseDifferente, suiteDeRelectures, usePhraseDuRefus,
} from '../commun/lecturePretAEnvoyer'
import AffectationChaines, { BarreRaccordement } from '../plan/AffectationChaines'
import { AlerteEcriture, AvisConflit, AvisLectureSeule } from './AvisSaisies'
import CarteBatterie from './CarteBatterie'
import ConfigurationsOnduleur from './ConfigurationsOnduleur'
import DevisRetenu, { EcartOnduleurDuDevis } from './DevisRetenu'
import { ligneCalculSansModele, modeleDuResultat, modeleJugeAutre, raisonOnduleurNonPropose, refusParChamp } from './entreeElectrique'
import { ROLES, libelleChampManquant } from './MaterielElectrique.helpers'
import {
  CASE_CABLE, casesPastille, chainesServies, conceptionEnRecalcul, libelleChaine, provenanceLiaisonDc,
} from './resumeRaccordement'
import ChutesTension from './ChutesTension'
import { useOnduleurSurCarte } from './onduleurSurCarte'
import { useEcritureElectrique } from './useEcritureElectrique'

/* ============================================================================
   ACAL1299 / ACAL1300 — L'ÉTAPE « ÉLECTRIQUE » DE LA COQUE (maquette `Electrique.dc.html`).
   ----------------------------------------------------------------------------
   Panneau de droite (sous « Étape 3 sur 5 · Le raccordement », rendu par la coque) : la carte de
   l'onduleur (le VRAI choix : `entree-electrique/`, comme l'onglet Matériel), « Comparer avec N autres
   onduleurs » (`ConfigurationsOnduleur`), « Prêt à envoyer ? » COURT filtré sur l'électrique, la carte
   « Schéma électrique — Voir » (ouvre le sous-écran `?onglet=schema`), puis « Réglages avancés » qui
   range les huit sections d'avant (rien n'est retiré). Le bouton « Voir les résultats → » est le pied
   par défaut de la coque (`action`). Sur la carte : la pastille « Chaînes | Onduleur | Câble côté
   panneaux », la légende des chaînes et la barre « Raccorder automatiquement / Modifier une chaîne ».
   Tout chiffre est LU (`resultat/`, `configurations-onduleur/`) ; une case non servie est omise.
   ========================================================================== */

const SECTIONS_ELECTRIQUES = [
  { cle: 'equipements-electriques', libelle: 'Équipements' },
  { cle: 'verdict-electrique', libelle: 'Verdict' },
  { cle: 'cheminement-cables', libelle: 'Cheminement & câbles' },
  { cle: 'raccordement', libelle: 'Raccordement' },
  { cle: 'materiel-electrique', libelle: 'Matériel' },
  { cle: 'saisies-electriques', libelle: 'Saisies' },
  { cle: 'decisions-electriques', libelle: 'Décisions' },
  { cle: 'controle-chaine', libelle: 'Contrôle rapide d’une chaîne' }, // ACAL628
]
// R73-elec — les sections qui lisent le câblage et ses verdicts SERVIS : tant que la pose a changé depuis, elles ne montrent rien.
const SECTIONS_SUR_LE_CABLAGE = ['verdict-electrique', 'cheminement-cables', 'raccordement', 'decisions-electriques']
// L'onglet qui OUVRE l'étape (parcoursGuide › ECRANS_ETAPE.electrique.ouverture) : il ne déplie rien.
const OUVERTURE = 'verdict-electrique'
const nb = (v, decimals = 0) => formatNumber(v, { decimals, locale: 'fr' })

// Lot 69 (refus-section-masquee) — ce que « Régler » (`?champ=`) demandait, dit en clair quand la section qui le porte est masquée.
const GESTE_DU_CHAMP = {
  'acal154-champ-justification_continuite': 'cochez la justification de la continuité de la terre (« Mise à la terre »)',
}

/** La vraie première étape quand le lien d'un refus mène à une section masquée (pose changée depuis le raccordement) :
    refaire le raccordement, puis le geste demandé. Le bouton enregistre la pose et relit le raccordement. */
export function AvisSectionMasquee({ champ, onRefaire, enCours = false, lectureSeule = false }) {
  const suite = GESTE_DU_CHAMP[champ] || 'réglez ensuite le point demandé'
  return (
    <div role="alert" data-testid="cal-elec-section-masquee" className="cel-refus">
      <p>{`La pose a changé depuis le raccordement : refaites le raccordement, puis ${suite}.`}</p>
      <button type="button" className="cel-bouton-contour" disabled={lectureSeule || enCours} onClick={onRefaire}>
        Enregistrer la pose et refaire le raccordement
      </button>
    </div>
  )
}

/* Les props du rail (calepinageId, builderApi, onRecharger, lectureSeule, documentVivant) sont
   relayées TELLES QUELLES à chaque section avancée. */
function Section({ cle, libelle, propsDuRail, surEnregistre, perime = false, arrivee = null }) {
  const Composant = perime && SECTIONS_SUR_LE_CABLAGE.includes(cle) ? null : ongletParCle(cle)?.composant
  return (
    <AccordionItem value={cle} data-testid={`cal-electrique-section-${cle}`}>
      <AccordionTrigger>{libelle}</AccordionTrigger>
      <AccordionContent>
        <ErrorBoundary fallback={<p role="alert" className="text-sm text-destructive">{`La section « ${libelle} » n’a pas pu s’afficher.`}</p>}>
          <Suspense fallback={<Spinner />}>
            {Composant && <Composant {...propsDuRail} surEnregistre={surEnregistre} />}
            {perime && SECTIONS_SUR_LE_CABLAGE.includes(cle) && arrivee && <AvisSectionMasquee {...arrivee} />}
            {perime && SECTIONS_SUR_LE_CABLAGE.includes(cle) && !arrivee && (
              <p className="cel-refus">Le câblage date d’avant le dernier changement de la pose : recalculez-le pour le lire ici.</p>
            )}
          </Suspense>
        </ErrorBoundary>
      </AccordionContent>
    </AccordionItem>
  )
}

/* T4-X2-004 — « proposé pour N panneaux » se lisait sur le seul compte du chaînage, à côté d'un verdict « Bloquant » :
   la ligne lit désormais les MÊMES contrôles que le verdict (contrôles bloquants servis du raccordement, verdict de la
   configuration retenue) et, quand l'un d'eux échoue, dit que l'onduleur ne convient pas et pourquoi. */
function motifInadapte(retenue, resultat) {
  // Lot 69 (couple-suite) — seul un verdict du COUPLE dit que l'onduleur ne convient pas (`echecBloquantServi`, la même
  // lecture que l'en-tête) ; un verdict bloquant d'un autre objet est dit à part, par `aRegler`.
  const bloquant = echecBloquantServi(resultat)
  const echec = bloquant?.duCouple ? bloquant.verdict : null
  // T4-X9-002 — la raison COURTE servie (le fait et son sens, sans sigle) passe devant « libellé (détail) ».
  if (echec?.raison) return echec.raison
  if (echec?.libelle) return echec.detail ? `${echec.libelle} (${echec.detail})` : echec.libelle
  if (retenue?.verdict === 'bloquant') return retenue.bloquants?.[0] || 'un contrôle bloquant échoue'
  return null
}

/** La ligne sous le nom de l'onduleur : puissance et entrées de la configuration RETENUE servie,
    nombre de panneaux du chaînage servi — chaque morceau seulement s'il est servi.
    R26-7 — `aLaMain` (provenance servie « explicite ») : l'onduleur est CHOISI, jamais « proposé » ; refusé par le ratio, il dit la
    phrase servie du bandeau (`phraseRefus`), la même, sans la recomposer. Rejeu 31 (3) — `mot` : la provenance servie
    (`onduleur_provenance.mot`, « repris de l’original ») remplace « choisi à la main ». */
function ligneOnduleur(retenue, resultat, { aLaMain = false, phraseRefus = null, mot = 'choisi à la main' } = {}) {
  const kw = retenue?.puissance_ac_totale_kw
  const entrees = retenue?.mppt_disponibles
  const panneaux = resultat?.electrique?.chainage?.modules
  const motif = motifInadapte(retenue, resultat) || (aLaMain ? phraseRefus : null)
  const nPanneaux = typeof panneaux === 'number' && panneaux > 0 ? `${panneaux} panneau${panneaux > 1 ? 'x' : ''}` : null
  // Lot 61 — un couple SOUS RÉSERVE servi n'est pas « proposé » : il est « à vérifier », avec sa raison (même source que l'en-tête).
  // Lot 69 (couple-suite) — un contrôle bloquant qui ne juge pas le couple (optimiseur…) : « à régler » et ce qu'il dit.
  const etat = motif ? null : etatCoupleServi(resultat)
  const aRegler = etat?.etat === 'a_regler' ? etat : null
  const reserve = etat?.etat === 'a_verifier' ? etat : null
  return [
    typeof kw === 'number' ? `${nb(kw, Number.isInteger(kw) ? 0 : 1)} kW` : null,
    typeof entrees === 'number' ? `${entrees} entrée${entrees > 1 ? 's' : ''}` : null,
    aLaMain ? `${mot}${!motif && !aRegler && nPanneaux ? ` pour ${nPanneaux}` : ''}` : null,
    motif
      ? `ne convient pas${nPanneaux ? ` pour ${nPanneaux}` : ''} : ${motif} — comparez avec un autre onduleur`
      : aRegler ? `à régler : ${aRegler.raison}`
        : reserve?.raison ? `à vérifier${nPanneaux && !aLaMain ? ` pour ${nPanneaux}` : ''} : ${reserve.raison}`
          : nPanneaux && !aLaMain ? `proposé pour ${nPanneaux}` : null,
  ].filter(Boolean).join(' · ')
}

/* P100-07 — le nombre d'onduleurs se SAISIT (`nombre_onduleurs` de l'entrée, mise à jour partielle) ; rien n'est arrondi
   ni refusé ici (le serveur juge et nomme le champ) ; case vide = le calcul propose le nombre. */
function NombreOnduleurs({ id, entree, lectureSeule, onApplique }) {
  const enregistre = String(entree?.entree?.nombre_onduleurs ?? '')
  // La frappe vaut pour l'entrée lue : une entrée relue reprend la parole.
  const [frappe, setFrappe] = useState(null)
  const { ecrire, enCours, conflits, garder, recharger } = useEcritureElectrique(id, { relire: onApplique })
  const [refus, setRefus] = useState(null)
  const texte = frappe != null && frappe.entree === entree ? frappe.texte : enregistre
  const enregistrer = (evenement) => {
    evenement.preventDefault()
    const saisi = texte.trim()
    const valeur = saisi === '' ? null : Number.isFinite(Number(saisi)) ? Number(saisi) : saisi
    setRefus(null)
    ecrire({
      corps: { nombre_onduleurs: valeur }, depart: { nombre_onduleurs: entree?.entree?.nombre_onduleurs ?? null },
      lecture: entree, geste: true, config: { suppressErrorToast: true },
      apres: (res, retrouve) => {
        if (!retrouve) toastSuccess('Nombre d’onduleurs enregistré') // retrouvé : le geste l'a déjà annoncé
        return onApplique()
      },
      refus: (err, phrase) => {
        const parChamp = refusParChamp(err?.response?.data)
        setRefus(phrase || parChamp.nombre_onduleurs || Object.values(parChamp)[0]
          || 'Nombre d’onduleurs non enregistré : le serveur a refusé ce choix.')
      },
    })
  }
  return (
    <form className="cel-nombre" noValidate onSubmit={enregistrer}>
      <label htmlFor="cel-nombre-onduleurs" className="cel-libelle">Nombre d’onduleurs de ce modèle</label>
      <div className="cel-nombre-ligne">
        <input id="cel-nombre-onduleurs" data-testid="cal-elec-nombre-onduleurs" type="number" step="any" inputMode="numeric"
          value={texte} placeholder="Proposé par le calcul" disabled={lectureSeule || enCours}
          onChange={(e) => { setRefus(null); setFrappe({ entree, texte: e.target.value }) }} />
        <button type="submit" className="cel-lien" disabled={lectureSeule || enCours || texte === enregistre}>
          Enregistrer
        </button>
      </div>
      <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || enCours} />
      {refus && <AlerteEcriture className="cel-refus">{refus}</AlerteEcriture>}
    </form>
  )
}

export function CarteOnduleur({ id, entree, entreeEtat = null, configs, resultat, lectureSeule, onApplique, perime = false, enRecalcul = false, enRelecture = false }) {
  const [comparer, setComparer] = useState(false)
  const { ecrire, enCours, conflits, garder, recharger } = useEcritureElectrique(id, { relire: onApplique })
  const [refus, setRefus] = useState(null)
  // Le modèle qui vient d'être enregistré reste affiché le temps que l'entrée soit relue (jamais l'ancien, jamais « à désigner »).
  // Valable pour l'entrée lue AVANT l'écriture seulement : dès qu'une nouvelle entrée arrive, c'est elle qui parle.
  const [pose, setPose] = useState(null)
  const servi = entree?.materiel?.onduleur ?? null
  // Lot 90 (B68) — pendant l'écriture (plusieurs secondes), c'est l'onduleur DEMANDÉ qui est nommé, « en cours » ; un refus rend l'enregistré.
  const [demande, setDemande] = useState(null)
  const enEcriture = enCours ? demande : null
  const choisi = enEcriture ?? (pose != null && pose.entree === entree ? pose.onduleur : servi)
  // Lot 90 (B40) — le nom, la configuration et le résultat viennent de trois lectures. Juste après un choix, tant qu'elles ne sont pas
  // toutes relues, le jugement affiché serait celui de l'ANCIEN onduleur : il est « en cours », et ce qui l'accompagne se tait.
  const jugementEnCours = enEcriture != null || (pose != null && (pose.entree === entree || enRelecture))
  const candidats = entree?.candidats?.onduleurs ?? []
  const designations = Object.fromEntries(ROLES.map((r) => [
    r.champ, entree?.materiel?.[r.role]?.produit_id ?? entree?.entree?.[r.champ] ?? null]))
  const configurations = configs?.configurations ?? []
  const retenue = configurations.find((c) => c.role === 'retenue') ?? null
  // R73-elec — la comparaison et la ligne (panneaux, motif) sont calculées sur la pose SERVIE : muettes quand elle a changé.
  const autres = perime ? 0 : configurations.filter((c) => c.role !== 'retenue').length
  const aLaMain = choisi?.provenance === 'explicite'
  const attenteCatalogue = !entree && entreeEtat?.enCours === true
  // Lot 73 (C) — une lecture en échec se dit à côté, même quand l'entrée lue avant reste affichée.
  const echecCatalogue = entreeEtat?.enCours !== true && !!entreeEtat?.erreur
  // En attente ou en échec, l'onduleur désigné reste la valeur du sélecteur, avec sa désignation servie : celui de l'entrée,
  // sinon (entrée pas encore lue) celui que configurations/ retient AVEC la provenance servie « explicite ». Lot 69
  // (onduleur-sol) — un onduleur que le calcul propose n'est jamais pris pour une désignation : il est nommé à côté.
  const designeServi = !entree && retenue?.produit_id != null && configs?.retenue?.provenance === 'explicite'
  const proposeServi = !entree && !designeServi && retenue?.produit_id != null ? retenue.libelle || 'un onduleur' : null
  const courant = choisi ?? (designeServi ? { produit_id: retenue.produit_id, designation: retenue.libelle } : null)
  const phraseRefus = usePhraseDuRefus(id, 'ratio_dc_ac')
  // Rejeu 31 — la provenance servie (`onduleur_provenance`) : l'onduleur venu de l'original (même produit que `choisi`),
  // ou, rien de désigné, celui que le devis prend au catalogue — nommé avec son mot servi ; rien n'est désigné par la lecture.
  const provenance = perime || jugementEnCours ? null : entree?.onduleur_provenance ?? null
  const repris = choisi && provenance?.produit_id != null && String(provenance.produit_id) === String(choisi.produit_id) ? provenance : null
  const catalogue = !choisi && provenance?.designation ? provenance : null
  // Lot 90 — le texte visible (le sélecteur est transparent par-dessus) : l'onduleur que l'en-tête, les Résultats et le schéma
  // comptent, tant que l'entrée n'en nomme aucun ; « à désigner » ne se dit qu'une fois l'entrée LUE, jamais pendant l'attente.
  const nomSansChoix = (perime ? null : modeleDuResultat(resultat))
    || (entree ? 'Onduleur à désigner' : attenteCatalogue ? 'Lecture de l’onduleur en cours…' : echecCatalogue ? 'Onduleur non lu' : 'Onduleur à désigner')
  const nonPropose = entree && !choisi && !catalogue && !retenue && !perime && !modeleDuResultat(resultat)
    ? raisonOnduleurNonPropose(resultat, entree.devis_retenu) : null
  // Lectures finies : un jugement qui porte sur un AUTRE onduleur que celui nommé ne lui est jamais attribué, l'écran dit lequel il juge.
  const autreJuge = !jugementEnCours && !perime ? modeleJugeAutre(choisi, retenue, resultat) : null
  const ligne = perime || proposeServi ? null
    : jugementEnCours ? (entreeEtat?.erreur && !entreeEtat.enCours ? null : 'vérification de cet onduleur en cours…')
    : autreJuge ? `le calcul porte sur « ${autreJuge} », pas sur cet onduleur : recalculez`
    : catalogue ? catalogue.mot
    : (ligneOnduleur(retenue, resultat, { aLaMain, phraseRefus, mot: repris?.mot }) || (choisi || retenue || !entree ? null : ligneCalculSansModele(resultat)))

  const designation = (produit) => {
    const c = candidats.find((x) => String(x.id) === String(produit))
    return c ? { produit_id: c.id, designation: c.libelle, provenance: 'explicite' } : null
  }
  // Choisir = le geste de l'onglet Matériel / « Appliquer » de la comparaison : les trois désignations
  // de l'entrée, `onduleur_produit` remplacé ; l'écran relit ensuite ce que le serveur a stocké.
  const choisir = (evenement) => {
    const produit = evenement.target.value === '' ? null : Number(evenement.target.value)
    setRefus(null)
    setDemande(designation(produit))
    ecrire({
      corps: { ...designations, onduleur_produit: produit }, depart: designations, lecture: entree,
      apres: (res, retrouve) => apresChoix(produit, retrouve), refus: surRefus,
    })
  }
  // Un seul chemin pour le sélecteur et pour « Appliquer » de la comparaison : l'enregistrement est ANNONCÉ (toast unique de
  // l'application) et le modèle choisi reste affiché ; un refus est dit sous le sélecteur, le choix affiché reste l'enregistré.
  const apresChoix = (produit, retrouve = false) => {
    const onduleur = designation(produit)
    if (onduleur) setPose({ entree, onduleur })
    if (!retrouve) toastSuccess('Onduleur enregistré') // retrouvé : le geste l'a déjà annoncé
    return onApplique()
  }
  const surRefus = (err, phrase) => {
    const parChamp = refusParChamp(err?.response?.data)
    setPose(null)
    setRefus(phrase || parChamp.onduleur_produit || Object.values(parChamp)[0]
      || 'Onduleur non enregistré : le serveur a refusé ce choix.')
  }

  return (
    <section className="cel-onduleur" data-testid="cal-elec-onduleur">
      <label htmlFor="cel-onduleur-choix" className="cel-libelle">Onduleur</label>
      <div className="cel-choix" data-vide={courant ? '0' : '1'}>
        <span className="cel-choix-texte" aria-hidden="true">
          {/* L66R-G1-02 — conception en recalcul, onduleur non désigné à la main : son modèle va changer, il n'est pas nommé. */}
          <span className="cel-choix-nom">{enRecalcul && !aLaMain ? 'Onduleur en cours de calcul'
            : choisi?.designation || catalogue?.designation || (proposeServi ? null : retenue?.libelle) || nomSansChoix}</span>
          {ligne && <span className="cel-choix-ligne">{ligne}</span>}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="cel-choix-chevron">
          <path d="M6 9l6 6 6-6" />
        </svg>
        <select id="cel-onduleur-choix" value={courant?.produit_id ?? ''} onChange={choisir}
          disabled={lectureSeule || enCours || candidats.length === 0}>
          {/* F4 — jamais une liste vide muette : l'attente, l'échec et le catalogue vide se disent dans le sélecteur. */}
          {!courant && <option value="">{attenteCatalogue ? 'Chargement des onduleurs…'
            : candidats.length === 0 && entree ? 'Aucun onduleur au catalogue' : '— à désigner —'}</option>}
          {/* Le modèle désigné reste UNE option tant qu'il n'est pas dans la liste lue (catalogue en attente, en échec ou vide) : jamais « — à désigner — » à tort, jamais deux options pour le même modèle. */}
          {courant && !candidats.some((c) => String(c.id) === String(courant.produit_id)) && (
            <option value={courant.produit_id}>{courant.designation || retenue?.libelle || `Onduleur ${courant.produit_id}`}</option>
          )}
          {candidats.map((c) => (
            <option key={c.id} value={c.id} disabled={c.fiche_complete === false}>
              {c.fiche_complete === false
                ? `${c.libelle} — fiche incomplète : ${(c.champs_manquants ?? []).map((k) => libelleChampManquant(k, 'onduleur')).join(', ')}`
                : `${c.libelle}${c.marque ? ` (${c.marque})` : ''}${c.en_stock ? ' · En stock' : ''}`}
            </option>
          ))}
        </select>
      </div>
      <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || enCours} />
      {refus && <AlerteEcriture className="cel-refus">{refus}</AlerteEcriture>}
      {entree && <NombreOnduleurs id={id} entree={entree} lectureSeule={lectureSeule} onApplique={onApplique} />}
      {proposeServi && (
        <p role="status" data-testid="cal-elec-onduleur-propose" className="cel-devis-retenu">{`proposé par le calcul : ${proposeServi}`}</p>
      )}
      {echecCatalogue && (
        <p role="alert" className="cel-refus">
          La liste des onduleurs n’a pas pu être lue.{' '}
          {entreeEtat.erreur === MESSAGE_DELAI_DEPASSE && `${MESSAGE_DELAI_DEPASSE} `}
          {entree && entreeEtat.lueA && `Pas à jour : dernière lecture réussie à ${heureMaroc(entreeEtat.lueA)}. `}
          <button type="button" className="cel-lien" onClick={entreeEtat.relire}>Réessayer</button>
        </p>
      )}
      {/* ACAL1952 — le devis dont vient l'onduleur, nommé ici : « Repris du devis DEV-… (option …) », avec l'écart d'une saisie contraire. */}
      {entree?.devis_retenu && !jugementEnCours && (
        <DevisRetenu retenu={entree.devis_retenu} testId="cal-elec-devis-retenu" className="cel-devis-retenu" classeEcart="cel-devis-ecart"
          repris={!nonPropose} />
      )}
      {nonPropose && <p role="status" data-raison="onduleur-non-propose" className="cel-devis-retenu">{nonPropose}</p>}
      {/* P102-04 — un seul écart à la fois : `devis_retenu` et `onduleur_non_repris` portent déjà le leur. */}
      {entree && !perime && !enRecalcul && !jugementEnCours && !entree.devis_retenu && !entree.onduleur_non_repris?.length && (
        <EcartOnduleurDuDevis id={id} entree={entree} />
      )}
      {/* ACAL2052 — l'onduleur de l'original non repris : la phrase servie par entree-electrique/ (relue à chaque GET),
          jugée sur la pose servie ⇒ muette quand elle a changé (R73-elec). */}
      {(perime || jugementEnCours ? [] : entree?.onduleur_non_repris ?? []).map((n) => (
        <p key={n.option ?? 'unique'} role={n.refuse ? 'alert' : 'status'} data-testid="cal-elec-onduleur-non-repris"
          className={n.refuse ? 'cel-refus' : 'cel-devis-retenu'}>{(n.option != null ? `${n.libelle} : ` : '') + n.note}</p>
      ))}
      {/* Rejeu 29 (d) — pourquoi ce calibre (triphasé plus gros que la pose) : la phrase servie par entree-electrique/,
          la même que l'aperçu du devis dit à côté du sien (une seule source serveur). */}
      {!perime && !jugementEnCours && entree?.onduleur_raison && (
        <p role="status" data-testid="cal-elec-onduleur-raison" className="cel-devis-retenu">{entree.onduleur_raison}</p>
      )}
      {autres > 0 && (
        <button type="button" className="cel-lien" aria-expanded={comparer} onClick={() => setComparer((o) => !o)}>
          {`Comparer avec ${autres} autre${autres > 1 ? 's' : ''} onduleur${autres > 1 ? 's' : ''}`}
        </button>
      )}
      {comparer && !perime && (
        <ConfigurationsOnduleur calepinageId={id} designations={designations} lectureSeule={lectureSeule}
          ouvertDOffice donneesInitiales={configs} apresApplication={apresChoix} surRefus={surRefus}
          lecture={entree} surRecharger={onApplique} />
      )}
    </section>
  )
}

/** Sur la carte : la pastille du haut, la légende des chaînes (seulement si le constructeur les
    colore), la barre d'actions du bas. */
function CalquesCarte({
  id, resultat, couleursDessinees, lectureSeule, nonEnregistre = false, onRaccorde, onModifier, builderApi = null,
  enregistreLe = null, nombreOnduleurs = 1, resultatAJour = true, atelier = {}, perime = false, sansPanneau = false,
  onAllerAuxPanneaux = null,
}) {
  // ACAL1317 — l'onduleur posé sur la carte (document), ses gestes et la provenance du tracé de son câble.
  const onduleur = useOnduleurSurCarte({
    builderApi, enregistreLe, nombreAttendu: nombreOnduleurs, lectureSeule, simulationExiste: resultat?.simule === true,
  })
  // Après un geste sur l'onduleur, la longueur servie est celle de l'ANCIEN tracé tant que l'atelier n'est pas
  // enregistré ET relu : elle n'est pas montrée (« à mesurer à l'enregistrement »), jamais un ancien chiffre.
  const cableEnAttente = onduleur.aGeste && (onduleur.aEnregistrer || !resultatAJour)
  const cases = perime ? [] : casesPastille(resultat, { cableEnAttente })
  // Liaison DC tracée (suite ACAL1317) — la longueur DC que la simulation COMPTE, ses parts et leur source : retenue,
  // comme la longueur, tant que le geste sur l'onduleur n'est pas enregistré et relu (elle décrirait l'ancien tracé).
  const liaisonComptee = cableEnAttente ? null : provenanceLiaisonDc(resultat)
  const chaines = couleursDessinees && !perime ? chainesServies(resultat).filter((c) => c.couleur) : []
  const manuelles = (resultat?.electrique?.affectation ?? []).some((l) => l?.source === 'affectation manuelle')
  return (
    <SurCarte>
      {cases.length > 0 && (
        <CarteFlottante className="cel-pastille" data-testid="cal-sur-carte-resume">
          {cases.map((c, i) => (
            <div key={c.libelle} className="cel-pastille-case">
              {i > 0 && <span className="cel-pastille-filet" aria-hidden="true" />}
              <Indicateur libelle={c.libelle} valeur={c.court ? (
                // Rejeu 24 (ACAL2028) — sans longueur : « — », la raison courte, le motif (et la perte supposée) repliés.
                <span className="cel-pastille-omise"><span aria-hidden="true">—</span>
                  <details><summary>{c.court}</summary><span className="cel-pastille-motif">{[c.motif, liaisonComptee].filter(Boolean).join(' ')}</span></details>
                </span>) : c.valeur} />
              {c.libelle === CASE_CABLE && onduleur.provenance && (
                <span className="cal-indicateur-libelle" data-testid="cal-elec-cable-provenance">{onduleur.provenance}</span>
              )}
              {c.libelle === CASE_CABLE && liaisonComptee && !c.court && (
                <span className="cal-indicateur-libelle" data-testid="cal-elec-cable-simulation">{liaisonComptee}</span>
              )}
            </div>
          ))}
        </CarteFlottante>
      )}
      {chaines.length > 0 && (
        <CarteFlottante className="cel-legende" role="group" aria-label="Couleurs des chaînes">
          {chaines.map((c) => (
            <span key={c.chaine} className="cel-legende-ligne">
              {/* La couleur est SERVIE (`couleur_chaine`) : la même que la 3D et le plan de câblage. */}
              <span className="cel-legende-puce" style={{ background: c.couleur }} />
              {libelleChaine(c)}
            </span>
          ))}
        </CarteFlottante>
      )}
      <BarreRaccordement calepinageId={id} manuelles={manuelles} nonEnregistre={nonEnregistre} lectureSeule={lectureSeule}
        onRaccorde={onRaccorde} onModifier={onModifier} onduleur={onduleur} sansPanneau={sansPanneau}
        onAllerAuxPanneaux={onAllerAuxPanneaux} {...atelier} />
    </SurCarte>
  )
}

export default function EtapeElectrique(props) {
  // Reçus de la coque, non relayés aux sections (le pied « Voir les résultats → » est celui de la coque).
  const {
    parcours: _parcours, action: _action, enregistreLe = null, actionDevis: _actionDevis,
    ouvert = null, enregistrerAvant = null, aDesRetouches = null, ...propsDuRail
  } = props
  const id = propsDuRail.calepinageId
  const { builderApi = null, lectureSeule = false } = propsDuRail
  const [parametres, setParametres] = useSearchParams()
  const [relecture, setRelecture] = useState(0)
  const [editeur, setEditeur] = useState(false)
  const [editeurModifie, setEditeurModifie] = useState(false) // S3 — brouillon non enregistré de l'éditeur d'affectation
  const relire = () => setRelecture((n) => n + 1)
  const [lectureSaisie, setLectureSaisie] = useState(0) // ACAL1516 — un enregistrement de l'éditeur relit le résultat
  const apresSaisie = useCallback(() => setLectureSaisie((n) => n + 1), [])
  const cle = { id, relecture, enregistreLe, lectureSaisie } // ACAL1317 — un enregistrement de l'atelier relit la longueur mesurée
  // ACAL1317 — le résultat garde l'enregistrement de l'atelier pour lequel il a été LU : la longueur mesurée n'est
  // montrée que lue après le dernier enregistrement (relecture en cours ⇒ « à mesurer »).
  // Lot 59 (rejeu 25) — le résultat relu (onduleur désigné, raccordement) est PUBLIÉ : l'en-tête de la coque le reprend.
  const { data: resultatLu, loading: resultatEnCours } = useResource((p) => Promise.resolve(calepinageApi.calepinages.resultat(p.id))
    .then((r) => { if (r?.data) publierResultat(p.id, r.data); return { data: r?.data ?? null, le: p.enregistreLe } }), cle)
  const resultat = resultatLu?.data ?? null
  const resultatAJour = !resultatEnCours && String(resultatLu?.le ?? null) === String(enregistreLe ?? null)
  const [entreeLueA, setEntreeLueA] = useState(null) // heure de la dernière lecture réussie (« pas à jour »)
  const { data: entree, loading: entreeEnCours, error: entreeErreur, refetch: relireEntree } = useResource((p) => calepinageApi.calepinages.entreeElectrique(p.id), cle, {
    select: (r) => { setEntreeLueA(new Date()); return r?.data ?? null },
    errorMessage: (err) => (estDelaiDepasse(err) ? MESSAGE_DELAI_DEPASSE : null),
  })
  const { data: configs, loading: configsEnCours } = useResource((p) => calepinageApi.calepinages.configurationsOnduleur(p.id), cle, { select: (r) => r?.data ?? null })

  // Les couleurs de chaîne sont dessinées par le constructeur (`scene3d`, ACAL286) à partir de la table
  // SERVIE : l'étape la lui repousse à l'ouverture et après chaque raccordement (la carte d'ensoleillement
  // de l'étape Panneaux écrit le même canal).
  const peutColorer = typeof builderApi?.setAffectationChaines === 'function'
  const lignes = resultat?.electrique?.affectation
  const obsoletes = resultat?.electrique?.affectation_obsolete // D-ACAL-426 : le câblage à la main devenu périmé
  // R73-elec — la pose VIVANTE (document du constructeur) face au chaînage SERVI : le serveur câble le calepinage
  // ENREGISTRÉ, l'écran peut avoir changé depuis (obstacle, panneau retiré) ou la relecture suivre l'enregistrement.
  // Tant que les deux comptes diffèrent, aucun verdict, ligne ni couleur de l'ancienne pose n'est montré.
  // Lot 22 (critique 13282cc30) — garde d'hydratation, jumelle de CoqueAtelier (`poseLue.panneaux > 0 || modifiee`) :
  // `onApiReady` arrive AVANT l'hydratation, et le document encore vide se lit « 0 panneau ». Une pose à 0 n'est une
  // pose que si la scène est hydratée ET retouchée (`aDesRetouches` = `sceneHydratee && sceneEstModifiee()`) ; sinon
  // elle est inconnue : aucun jugement « la pose a changé », aucun verdict masqué pendant le chargement.
  const poseLue = usePoseVivante(typeof builderApi?.serializeLayout === 'function', builderApi)
  const poseVivante = poseLue && (poseLue.panneaux > 0 || aDesRetouches?.() === true) ? poseLue : null
  const panneauxServis = resultat?.electrique?.chainage?.modules
  const perime = typeof panneauxServis === 'number' && poseVivante != null && poseVivante.panneaux !== panneauxServis
  // L66R-G1-02 (lot 67) — juste après « Enregistrer », la conception du lead est en recalcul : les chaînes et l'onduleur
  // servis sont ceux de l'ANCIENNE version et basculeraient seuls ~20 s plus tard. Ils ne sont pas montrés (ni pastille,
  // ni légende, ni teinte, ni modèle) : l'écran dit « en cours de calcul » et relit jusqu'au résultat (plafond 90 s).
  const enRecalcul = conceptionEnRecalcul(resultat)
  const masque = perime || enRecalcul
  useEffect(() => {
    if (!peutColorer) return
    if (enRecalcul) builderApi.setAffectationChaines(null, 'chaine')
    else if (!perime && Array.isArray(lignes)) builderApi.setAffectationChaines(lignes, 'chaine', ...(obsoletes?.length ? [obsoletes] : []))
  }, [peutColorer, builderApi, lignes, obsoletes, perime, enRecalcul])
  const [attenteLongue, setAttenteLongue] = useState(false)
  useEffect(() => {
    if (!enRecalcul) return undefined
    const dernier = DELAIS_RELECTURE_MS.length - 1
    const arreter = suiteDeRelectures({
      relire: () => setRelecture((n) => n + 1), delai: (k) => DELAIS_RELECTURE_MS[Math.min(k, dernier)],
      continuer: (_k, total) => total < PLAFOND_RECALCUL_MS, fin: () => setAttenteLongue(true), immediat: false,
    })
    return () => { arreter(); setAttenteLongue(false) }
  }, [enRecalcul])
  // Lot 22 (compte-pose-vivante) — la pose à l'écran n'est pas celle du compte lu : le rail et les cartes disent « à relire »
  // (aucun nombre) tant que dure l'écart ; l'étape démontée ne le signale plus.
  useEffect(() => {
    signalerPoseDifferente(id, perime)
    return () => signalerPoseDifferente(id, false)
  }, [id, perime])
  const [recalcul, setRecalcul] = useState({ enCours: false, refus: false })
  const recalculer = async () => {
    setRecalcul({ enCours: true, refus: false })
    let rangee = true
    try { rangee = typeof enregistrerAvant === 'function' ? (await enregistrerAvant({ silencieux: true, sansDevis: true })) !== false : true } catch { rangee = false }
    setRecalcul({ enCours: false, refus: !rangee })
    if (rangee) relire()
  }

  const ouvrirOnglet = (onglet) => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, onglet)
    suivants.delete(PARAM_CHAMP)
    setParametres(suivants)
  }

  // Relecture 65 — aucun panneau posé : la pose vivante (si elle en compte) prime, sinon le compte servi du résultat.
  const sansPanneau = (poseVivante?.panneaux ?? resultat?.pose?.total_modules) === 0
  const allerAuxPanneaux = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, premierOngletEtape('panneaux'))
    suivants.delete(PARAM_CHAMP)
    setParametres(suivants, { state: { etapeChoisie: true } })
  }

  const demandee = ouvert !== OUVERTURE && SECTIONS_ELECTRIQUES.some((s) => s.cle === ouvert) ? ouvert : null
  /* T4-U4-007 — « Régler » mène au point : la section demandée (par l'URL, ou par « Régler » sur « Dossier électrique »
     dont la cible est l'onglet d'OUVERTURE, que l'URL ne peut pas redemander) est dépliée sous « Réglages avancés »,
     amenée à l'écran et reçoit le focus — avant, elle s'ouvrait sous le pli, ou pas du tout. */
  const ecranRef = useRef(null)
  const [avances, setAvances] = useState(demandee ? ['avances'] : [])
  const [sections, setSections] = useState(demandee ? [demandee] : [])
  const [cibleFocus, setCibleFocus] = useState(demandee ? { cle: demandee, n: 0 } : null)
  // ACAL2141 — arrivée par « Régler » sur une case (`?champ=`) : la case prend le focus dès son montage (`useOuvrirChamp`) ;
  // l'en-tête du volet ne le prend que si elle ne vient pas.
  const [champArrivee] = useState(() => (demandee ? parametres.get(PARAM_CHAMP) : null))
  useEffect(() => {
    if (!cibleFocus) return undefined
    const declencheur = () => ecranRef.current?.querySelector(`[data-testid="cal-electrique-section-${cibleFocus.cle}"] button`)
    const focaliserEntete = () => declencheur()?.focus?.({ preventScroll: true })
    const champ = cibleFocus.n === 0 ? champArrivee : null
    const arreter = champ ? attendreElement(champ, { surAbandon: focaliserEntete }) : null
    if (!champ) focaliserEntete()
    // Les volets se déplient en animant leur hauteur : la section n'est amenée à l'écran qu'une fois dépliée.
    const id = window.setTimeout(() => {
      if (!champ || !document.getElementById(champ)) declencheur()?.scrollIntoView?.({ block: 'start' })
    }, 320)
    return () => { window.clearTimeout(id); arreter?.() }
  }, [cibleFocus, champArrivee])
  const reglerIci = (cible) => {
    if (cible?.onglet !== OUVERTURE) return false // les autres cibles changent l'URL : l'écran se remonte dessus
    setAvances((a) => (a.includes('avances') ? a : [...a, 'avances']))
    setSections((s) => (s.includes(OUVERTURE) ? s : [...s, OUVERTURE]))
    setCibleFocus((c) => ({ cle: OUVERTURE, n: (c?.n ?? 0) + 1 }))
    return true
  }
  // Lot 20 — un raccordement réussi depuis l'éditeur de chaîne ramène au verdict (réponse du geste), l'éditeur se ferme :
  // la barre (donc ses phrases « à revoir ») reste montée, le même nœud portant la carte dans les deux écrans.
  const calques = (
    <CalquesCarte id={id} resultat={resultat} couleursDessinees={peutColorer} lectureSeule={lectureSeule} nonEnregistre={editeur && editeurModifie}
      onRaccorde={() => { setEditeur(false); setEditeurModifie(false); relire() }} onModifier={() => setEditeur(true)} builderApi={builderApi} enregistreLe={enregistreLe}
      nombreOnduleurs={entree?.entree?.nombre_onduleurs ?? 1} resultatAJour={resultatAJour} perime={masque}
      sansPanneau={sansPanneau} onAllerAuxPanneaux={allerAuxPanneaux}
      atelier={{ lecture: entree, enregistrerAvant, aDesRetouches, onOuvrirFiches: () => ouvrirOnglet('fiches') }} />
  )

  // ACAL1268 (D-ACAL-66 = outil_pose) — un pompage n'a ni onduleur ni batterie ni raccordement au réseau : l'étape ne les
  // présente pas et renvoie au devis agricole, où se chiffre le pompage.
  if (estAtelierPompage(propsDuRail.contexte)) {
    return (
      <div data-testid="cal-etape-electrique-ecran" className="cel-ecran">
        <OutilPosePompage contexte={propsDuRail.contexte}
          phrase="Un système de pompage n’a ni onduleur ni batterie : l’électrique de la pompe se règle au devis agricole." />
      </div>
    )
  }

  if (editeur) {
    return (
      <div data-testid="cal-etape-electrique-ecran" className="cel-ecran">
        {calques}
        {lectureSeule && <AvisLectureSeule contexte={propsDuRail.contexte} />}
        <button type="button" className="cel-retour" onClick={() => { setEditeur(false); relire() }}>
          <Icone nom="retour" taille={18} epaisseur={2} />
          Raccordement
        </button>
        {/* S3 — « Raccorder automatiquement » (barre ci-dessus) efface l'affectation manuelle et fait `relire` : sans
            cette clé, l'éditeur gardait SA copie du résultat (anciennes chaînes, ancien verdict) jusqu'au rechargement. */}
        <AffectationChaines key={relecture} calepinageId={id} lectureSeule={lectureSeule} onModifie={setEditeurModifie} onEnregistre={apresSaisie} />
      </div>
    )
  }

  return (
    <div data-testid="cal-etape-electrique-ecran" className="cel-ecran" ref={ecranRef}>
      {calques}
      {lectureSeule && <AvisLectureSeule contexte={propsDuRail.contexte} />}
      {perime && (
        <section className="cel-schema" style={{ order: 0 }} data-testid="cal-elec-pose-changee" role="status">
          <span className="cel-schema-texte">
            <span className="cel-schema-titre">
              {`La pose a changé (${poseVivante.panneaux} panneau${poseVivante.panneaux > 1 ? 'x' : ''}) : le câblage ci-dessous date d’avant`}
            </span>
            {recalcul.refus && (
              <span role="alert" className="cel-refus">Pose non enregistrée : le câblage n’a pas été recalculé.</span>
            )}
          </span>
          {/* Lot 22 (critique 13282cc30) — le geste ENREGISTRE la pose (`enregistrerAvant`) avant de relire : il le dit. */}
          <button type="button" className="cel-bouton-contour" disabled={lectureSeule || recalcul.enCours} onClick={recalculer}>
            Enregistrer la pose et recalculer
          </button>
        </section>
      )}
      {enRecalcul && !perime && (
        <section className="cel-schema" style={{ order: 0 }} data-testid="cal-elec-en-recalcul" role="status">
          <span className="cel-schema-texte">
            <span className="cel-schema-titre">
              {attenteLongue ? 'Le calcul du raccordement prend plus de temps que prévu : les chaînes et l’onduleur ne sont pas encore connus.'
                : 'Raccordement en cours de calcul : les chaînes et l’onduleur s’afficheront dès que le calcul sera fini.'}
            </span>
          </span>
          {attenteLongue && <button type="button" className="cel-bouton-contour" onClick={relire}>Relire</button>}
        </section>
      )}
      {/* ACAL1830 — la carte « Prêt à envoyer ? » est EN TÊTE du panneau (maquette v2), avant l'onduleur. Muette quand la
          pose a changé : ses points sont ceux de l'ancienne pose (R73-elec). */}
      {!perime && (
        <PretAEnvoyer key={relecture} calepinageId={id} filtre="electrique" court unSeulPoint testIdCompte="cal-electrique-synthese"
          surRegler={reglerIci} />
      )}
      <CarteOnduleur id={id} entree={entree} entreeEtat={{ enCours: entreeEnCours, erreur: entreeErreur, lueA: entreeLueA, relire: relireEntree }} configs={configs} resultat={resultat} lectureSeule={lectureSeule}
        onApplique={relire} perime={masque} enRecalcul={enRecalcul} enRelecture={entreeEnCours || configsEnCours || resultatEnCours} />
      <section className="cel-schema" data-testid="cal-elec-schema-voir">
        <span className="cel-schema-picto" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 13h4M20 13h4" /><rect x="6" y="8" width="6" height="10" rx="1.5" /><rect x="14" y="8" width="6" height="10" rx="1.5" />
            <path d="M16 16l2-6" />
          </svg>
        </span>
        <span className="cel-schema-texte">
          <span className="cel-schema-titre">Schéma électrique</span>
          <span className="cel-schema-detail">Dessiné tout seul à partir du raccordement</span>
        </span>
        <button type="button" className="cel-bouton-contour" onClick={() => ouvrirOnglet('schema')}>Voir</button>
      </section>
      {!masque && (
        <ChutesTension resultat={resultat} className="cel-schema flex-col" style={{ alignItems: 'stretch', gap: 4 }}
          classeTitre="cel-schema-titre" classeLigne="cel-schema-detail" />
      )}
      {/* Le sélecteur de batterie n'est pas dans la maquette : il garde sa fonction mais passe en zone secondaire,
          SOUS la carte Schéma et au-dessus des réglages avancés (question posée au fondateur). */}
      <CarteBatterie id={id} entree={entree} lectureSeule={lectureSeule} onApplique={relire} />
      <Accordion type="multiple" className="cel-avances" value={avances} onValueChange={setAvances}>
        <AccordionItem value="avances" data-testid="cal-electrique-avances">
          <AccordionTrigger className="cel-avances-lien">Réglages avancés</AccordionTrigger>
          <AccordionContent>
            <Accordion type="multiple" value={sections} onValueChange={setSections}>
              {SECTIONS_ELECTRIQUES.map((s) => <Section key={s.cle} {...s} propsDuRail={propsDuRail} surEnregistre={relire} perime={perime}
                arrivee={champArrivee && s.cle === demandee ? { champ: champArrivee, onRefaire: recalculer, enCours: recalcul.enCours, lectureSeule } : null} />)}
            </Accordion>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
