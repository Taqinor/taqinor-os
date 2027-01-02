import { useCallback, useEffect, useRef, useState } from 'react'
import { creerRepere, lngLatVersMetres, ORDRE_LNGLAT } from '../repere'
import { formatNumber } from '../../../lib/format'
import { plansDesPans, productionHorsPose } from '../productionDeLaPose' // P08-1 — LA fonction « la production affichée est-elle celle de cette pose ? »
import { lireServi, oublierLecturesServies, useLectureServie, useRelireTantQueCalcul } from '../atelier/coque/etapes/panneaux/lectures'
import { etatSimulation, partDAutreTaille, partDeLaConceptionDite, partServie, productionComptee, simulationPartielle } from '../production/chiffresServis'

/** T4-X8-007 — l'état d'adresse posé par le relevé (« Voir en 3D ») : la vue client sait qu'on vient de lui. */
export const DEPUIS_RELEVE = { depuis: 'releve' }

/** ACAL1319 — où revient « Terminer le relevé » : l'adresse d'où le relevé a été ouvert (`state.depuis`, posé par chaque lien
    d'entrée), sinon la fiche du calepinage. Seule une adresse DE L'APPLICATION est suivie (« /… », jamais « //… » ni un
    schéma) : un lien profond ou un démarrage hors ligne n'a pas d'origine. */
export function retourDuReleve(state, id) {
  const depuis = state?.depuis
  const interne = typeof depuis === 'string' && depuis.startsWith('/') && !depuis.startsWith('//')
  return interne ? depuis : `/calepinage/${id}`
}

/* ACAL1353 — LE MOTEUR DU TOIT N'EST PLUS DANS LE PAQUET DE LA VUE CLIENT. Les deux fonctions du constructeur dont la vue
   a besoin (`modulesDuDocument` : les modules posés ; `memeTaille` / `tailleDifferente` : les prédicats de taille de
   l'atelier) se chargent par UN
   import dynamique, dans le hook qui nourrit la vue (`useMoteurToit`). Sans moteur (chargement, ou échec du chargement — le
   bouton « Réessayer » le relance) : le plan 2D des pans seul, et les tuiles sans production de la conception (jamais sans
   pouvoir vérifier la taille : « kWh par an » ne se montre qu'à côté d'une pose de la MÊME taille). Lot 23 — le P50 d'une
   simulation à jour de CETTE pose n'a pas de taille à vérifier : il se montre avec ou sans moteur. */
let moteurCharge = null
export function chargerMoteur() {
  if (!moteurCharge) {
    moteurCharge = Promise.all([import('@roofpro/modulesGeo'), import('@roofpro/tailleConception')])
      .then(([geo, taille]) => ({ modulesDuDocument: geo.modulesDuDocument, memeTaille: taille.memeTaille, tailleDifferente: taille.tailleDifferente }))
    moteurCharge.catch(() => { moteurCharge = null }) // un import échoué se retente
  }
  return moteurCharge
}

/** Le moteur chargé (`null` tant qu'il charge ou s'il a échoué) ; `echec` dit l'échec ; `reessayer` relance le chargement. */
export function useMoteurToit(charger = chargerMoteur) {
  const [etat, setEtat] = useState({ moteur: null, echec: false, essai: 0 })
  useEffect(() => {
    let annule = false
    charger().then(
      (moteur) => { if (!annule) setEtat((e) => ({ ...e, moteur, echec: false })) },
      () => { if (!annule) setEtat((e) => ({ ...e, moteur: null, echec: true })) },
    )
    return () => { annule = true }
  }, [etat.essai, charger])
  const reessayer = useCallback(() => setEtat((e) => (e.echec ? { moteur: null, echec: false, essai: e.essai + 1 } : e)), [])
  return { moteur: etat.moteur, echec: etat.echec, reessayer }
}

/* ============================================================================
   « MONTRER AU CLIENT » — lectures pures (maquette TelephoneClient).
   Chaque chiffre vient du calepinage ENREGISTRÉ (son document) ou de son résultat
   PUBLIÉ (`GET resultat/`) ; une tuile sans donnée servie est omise. Aucun prix, aucune
   marge, aucun prix d'achat : rien de monétaire n'est lu ici.
   ========================================================================== */

const zonesTracees = (document) => (Array.isArray(document?.zones) ? document.zones : [])
  .filter((z) => z && Array.isArray(z.vertices) && z.vertices.length >= 3)

/** Les pans et les modules du document, en mètres locaux (y vers le nord), ou `null` sans pan. */
export function planDessus(document, moteur = null) {
  const zones = zonesTracees(document)
  if (!zones.length) return null
  const repere = creerRepere({ origine_lnglat: zones[0].vertices[0], ordre: ORDRE_LNGLAT })
  const versM = (p) => lngLatVersMetres(repere, p, ORDRE_LNGLAT)
  const pans = zones.map((z) => z.vertices.map(versM))
  // ACAL1353 — sans moteur : les pans seuls (aucun module n'est deviné), `sansModules` le dit.
  const pansModules = !moteur ? [] : moteur.modulesDuDocument(document)
  const modules = pansModules.flatMap((pan) => pan.quads.map((q) => q.map(versM)))
  // Un pan posé mais non dessinable (module introuvable…) : le motif du moteur est gardé, jamais perdu en silence.
  const motifs = [...new Set(pansModules.map((pan) => pan.motif).filter(Boolean))]
  const tous = [...pans.flat(), ...modules.flat()]
  const xs = tous.map((p) => p.x)
  const ys = tous.map((p) => p.y)
  return { origine: zones[0].vertices[0], pans, modules, motifs, sansModules: !moteur, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
}

/** Le nombre de panneaux POSÉS dans le document enregistré, ou `null` : les pans du toit (centres des modules) ET les surfaces de
    pose (champ au sol, ombrière, façade : `engine.modules`), comme le serveur (`geometrie.pans_du_document`). P94-01 : 5 panneaux
    montrés au client pour 33 posés, et la production tue (le compte de la simulation n'était jamais celui-là). */
export function panneauxDuDocument(document) {
  const zones = Array.isArray(document?.zones) ? document.zones : []
  const surfaces = Array.isArray(document?.poseSurfaces) ? document.poseSurfaces : []
  const n = zones.reduce((t, z) => t + (Array.isArray(z?.geometry?.panels) ? z.geometry.panels.length : 0), 0)
    + surfaces.reduce((t, s) => t + (Number(s?.engine?.modules) > 0 ? Math.trunc(Number(s.engine.modules)) : 0), 0)
  return n > 0 ? n : null
}

const DIRECTIONS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']

/** J1 — l'orientation du toit, SEULEMENT si elle est certaine : la face SERVIE de chaque pan tracé
    (`geometry.azimuthDeg`, 0 = nord, 180 = sud — la face lue par `#rp9-facing-value`) ; un seul pan → « pan sud »,
    tous les pans dans la même direction → « orienté sud » ; deux directions, ou une face manquante : le seul nombre de
    pans tracés, « 2 pans » (L93, ACAL1837) ; un seul pan sans face → rien. */
export function orientationToit(document) {
  const zones = zonesTracees(document)
  if (!zones.length) return ''
  const directions = zones.map((z) => {
    const az = Number(z?.geometry?.azimuthDeg)
    if (z?.geometry?.azimuthDeg == null || !Number.isFinite(az)) return null
    return DIRECTIONS[Math.round((((az % 360) + 360) % 360) / 45) % 8]
  })
  if (directions.some((d) => d === null) || new Set(directions).size !== 1) return zones.length > 1 ? `${zones.length} pans` : ''
  return zones.length === 1 ? `pan ${directions[0]}` : `orienté ${directions[0]}`
}

/** J1 — l'instant du soleil enregistré dans la scène (`scene{sunDay,sunHour}`, CALX88) a-t-il été CHOISI ? Le
    constructeur sérialise toujours l'instant ; le sien par défaut (solstice d'hiver = jour 355, midi —
    `WINTER_SOLSTICE_DAY`, `harnaisDocument`) ne dit pas un choix du commercial. Sans scène : non choisi. */
export const INSTANT_PAR_DEFAUT = { sunDay: 355, sunHour: 12 }
export function instantSoleilChoisi(document) {
  const s = document?.scene
  if (!s || !Number.isFinite(Number(s.sunDay)) || !Number.isFinite(Number(s.sunHour))) return false
  return !(Number(s.sunDay) === INSTANT_PAR_DEFAUT.sunDay && Number(s.sunHour) === INSTANT_PAR_DEFAUT.sunHour)
}

/* L92L-1 — LE SOLEIL DU DÉCOR suit l'heure et la saison. Sa hauteur et son azimut sont ceux que le constructeur donne à la
   lumière de la maison (`sunDirection`, passée par l'hôte) ; le disque se pose du côté d'où elle vient, vu du cap de la caméra.
   Repère de la maquette TelephoneClient : à midi, à l'ouverture, il est à 81,5 % de la largeur (318 px sur 390) ; le 21 juin, tout en haut. */
const X_MAQUETTE = 0.815
const X_BORDS = [0.08, 0.93]
const JOUR_ETE = 172
/** Le côté d'où vient la lumière à l'écran : -1 à gauche, +1 à droite, 0 au-dessus ou dans l'axe. */
const cote = ({ elevationDeg, azimuthDeg }, cap) => Math.cos((elevationDeg * Math.PI) / 180) * Math.sin(((azimuthDeg - cap) * Math.PI) / 180)

/** `{ x, bas }` : la part de la largeur (0 à 1) et la descente vers l'horizon (0 au plus haut, 1 à l'horizon), ou `null` quand
 *  la latitude, la date ou l'heure manque (le disque garde alors sa place de la maquette, aucune position supposée). */
export function soleilDuDecor({ sunDirection, latitude, date, heure, cap, capOuverture = cap, xMaquette = X_MAQUETTE }) {
  const [a, m, j] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '')?.slice(1).map(Number) ?? []
  if (!sunDirection || !Number.isFinite(latitude) || !a || heure == null || !Number.isFinite(cap)) return null
  const jour = Math.round((Date.UTC(a, m - 1, j) - Date.UTC(a, 0, 1)) / 86400000) + 1
  const direction = sunDirection(latitude, jour, Number(heure))
  const [c, c0] = [cote(direction, cap), cote(sunDirection(latitude, jour, 12), capOuverture)]
  const x = c >= c0 ? xMaquette + ((c - c0) / (1 - c0)) * (X_BORDS[1] - xMaquette) : xMaquette - ((c0 - c) / (1 + c0)) * (xMaquette - X_BORDS[0])
  const haut = Math.sin((Math.max(0, direction.elevationDeg) * Math.PI) / 180) / Math.sin((sunDirection(latitude, JOUR_ETE, 12).elevationDeg * Math.PI) / 180)
  return { x, bas: (1 - Math.min(1, haut)) ** 1.5 }
}

/** La latitude du toit enregistré (premier sommet du premier pan), ou `null`. */
export const latitudeDuToit = (document) => {
  const lat = Number(zonesTracees(document)[0]?.vertices?.[0]?.[1] ?? NaN)
  return Number.isFinite(lat) ? lat : null
}

/** La puissance installée du toit ENREGISTRÉ, lue par le serveur sur ce document (`resultat.pose.kwc`,
    `services/electrique.py::resultat_calepinage` → `bloc_pose`) — un fait de la pose, pas une estimation ; dite
    seulement quand cette pose compte LES panneaux dessinés (`panneaux`), sinon omise. */
function puissancePose(resultat, panneaux) {
  const kwc = Number(resultat?.pose?.kwc)
  if (panneaux === null || Number(resultat?.pose?.total_modules) !== panneaux) return null
  return Number.isFinite(kwc) && kwc > 0 ? kwc : null
}

/** ACAL2023 — une grandeur SERVIE du bloc `chiffrage` (`etat: 'servi'` + nombre), sinon `null`. */
const servi = (g) => (g?.etat === 'servi' && g.valeur != null && Number.isFinite(Number(g.valeur)) ? Number(g.valeur) : null)

/** ACAL2023 — le premier calcul de la conception est en cours : la production est omise pour ce motif (jamais un zéro). */
const calculEnCours = (chiffrage) => (chiffrage?.omissions ?? [])
  .some((o) => o?.grandeur === 'production_annuelle_kwh' && /en cours/i.test(o?.motif ?? ''))

/** B1 — la phrase quand la conception n'a pas la taille de la pose : aucun chiffre d'une autre taille, jamais un zéro. */
export const PRODUCTION_A_LA_MISE_A_JOUR = 'Production : calculée à la mise à jour de la conception.'

/** P08-1 — la production servie n'est pas celle de la pose : la phrase du CLIENT. La consigne (et son geste) reste à l'atelier. */
export const PRODUCTION_EN_CALCUL = 'Production en cours de calcul pour votre toiture'
/** Lot 90 (B62) — la même tuile quand AUCUN calcul ne tourne : l'état vrai, jamais une attente que rien ne tiendra. */
export const PRODUCTION_PAS_ENCORE_CALCULEE = 'Production pas encore calculée pour votre toiture'

/** Lot 90 (B62) — un calcul tourne-t-il VRAIMENT ? Trois faits servis : la simulation automatique, la relance de la
    conception, son premier calcul. */
const calculVivant = (resultat, chiffrage) => resultat?.simulation_automatique?.en_cours === true
  || resultat?.conception?.en_recalcul === true || calculEnCours(chiffrage)

/** La pilule de la carte bleu nuit : « Estimation », comme la maquette, dans TOUS les états (D-ACAL-419, fondateur, 28/12/2026) — le P50 de
    l'étape Résultats (devant le client, une production simulée en reste une ; l'atelier garde « Simulation à jour ») comme la production de
    la conception avant un résultat complet (jamais simulé, périmé, incomplet). Ce qui distingue les deux est dit SOUS la carte : « Simulée
    sur votre toit… » ou « Estimation de la pose… » (D-ACAL-88), et par l'unité (« kWh la première année » / « kWh par an »). */
export const ETIQUETTE_SIMULATION = 'Estimation'
export const ETIQUETTE_PARTIELLE = 'Simulation partielle' // lot 69 (P95-12) — des panneaux câblés manquent au calcul
export const ETIQUETTE_ESTIMATION = 'Estimation'

/** Lot 23 — la simulation de l'étape Résultats est-elle celle de CE document ? À jour et complète (LE sélecteur de l'étape,
    `etatSimulation`) et comptant les panneaux dessinés : sinon ce n'est pas la pose montrée au client. */
const simulationDuDocument = (resultat, panneaux) => panneaux !== null && etatSimulation(resultat).complet
  && Number(resultat?.pose?.total_modules) === panneaux

/** ACAL2023 (D-ACAL-275, replay 20) — devis ENVOYÉ (`ecart_devis.recu`) : sa production reste la sienne ; l'écran dit en UNE
    phrase pourquoi la pose en donne une autre, chiffres servis seulement (`ecart_devis.production_devis_kwh`, P50 de la pose),
    et « N panneaux sur M sont raccordés » quand la clé servie `hors_chaine` le dit — jamais une raison inventée. */
export function phraseDevisEnvoye(resultat) {
  const ecart = resultat?.ecart_devis
  const devis = ecart?.recu === true ? Math.round(Number(ecart.production_devis_kwh)) : NaN
  const p50 = Math.round(Number(resultat?.production?.total?.p50_kwh))
  if (!(devis > 0) || !(p50 > 0) || devis === p50) return null
  const nombre = (n) => formatNumber(n, { locale: 'fr' })
  const horsChaine = resultat?.production?.hors_chaine?.modules
  const poses = resultat?.pose?.total_modules
  const raccordes = typeof horsChaine === 'number' && horsChaine > 0 && typeof poses === 'number' && poses > horsChaine
    ? ` : ${nombre(poses - horsChaine)} ${poses - horsChaine === 1 ? 'panneau' : 'panneaux'} sur ${nombre(poses)} ${poses - horsChaine === 1 ? 'est raccordé' : 'sont raccordés'}` : ''
  return `Le devis envoyé annonce ${nombre(devis)} kWh/an ; la pose actuelle en donne ${nombre(p50)}${raccordes}.`
}

/** Lot 69 (D-ACAL-310) — LA règle d'ordre de la part « de votre consommation », lue par la vue client ET relayée par la page
    hôte à l'atelier (`affichageErp.ts::couvertureServie`) : un seul chiffre par valeur.
    1. Simulation à jour et complète (`etatSimulation`) : la part SERVIE (`autoconsommation.taux_couverture`, celle de l'étape
       Résultats) ; omise pour une conception d'une autre taille ou une taille invérifiable (sans prédicat).
    2. Simulation périmée (ou `resultat/` sans réponse) : rien — jamais la part d'avant.
    3. Sinon la part de la CONCEPTION (`chiffrage.couverture_pct` = `couverture_sans|avec` de l'étude horaire de l'option
       retenue, autoconsommé ÷ consommation), à côté d'une pose de la même taille et si la simulation ne l'a pas tue ; et
       seulement pour un devis SANS batterie (`economie_annee1_mad.option`) : c'est alors la grandeur que la simulation sert
       (pose simulée sans batterie). Avec batterie ou option inconnue : autre grandeur ⇒ `aLancer` (« simulation à lancer »).
    Rend `{ source: 'simulation' | 'conception' | null, taux: 0..1 | null, aLancer?: true }`. */
export function partDeLaConsommation(resultat, chiffrage, moteur, kwcPose) {
  if (!resultat) return { source: null, taux: null }
  if (etatSimulation(resultat).complet) {
    const taux = partServie(resultat.autoconsommation)
    const sansPredicat = typeof moteur?.tailleDifferente !== 'function'
    const autreTaille = !!resultat.conception && (sansPredicat || partDAutreTaille(resultat, chiffrage, moteur.tailleDifferente))
    return { source: 'simulation', taux: taux === null || autreTaille ? null : taux }
  }
  if (resultat.simulation_perimee === true) return { source: null, taux: null }
  const pct = servi(chiffrage?.couverture_pct)
  if (pct === null || typeof moteur?.memeTaille !== 'function' || !moteur.memeTaille(servi(chiffrage?.kwc), kwcPose)
    || !partDeLaConceptionDite(resultat)) return { source: 'conception', taux: null }
  if (chiffrage?.economie_annee1_mad?.option !== 'sans_batterie') return { source: 'conception', taux: null, aLancer: true }
  return { source: 'conception', taux: pct / 100 }
}

/** Lot 69 — la part de la conception n'est pas la grandeur de la simulation (devis avec batterie) : un tiret, et la raison. */
export const PART_A_SIMULER = 'de votre consommation : simulation à lancer'

/**
 * Les tuiles de la maquette, dans son ordre ; une donnée non servie ⇒ tuile omise.
 * Lot 23 (rejeu R89, D-ACAL-86) — LA PRODUCTION EST CELLE DE L'ÉTAPE RÉSULTATS, lue par son sélecteur (`etatSimulation`) :
 * simulation à jour et complète de cette pose ⇒ son P50 (`production.total.p50_kwh`), pilule « Estimation », sans prédicat de
 * taille (c'est la pose elle-même) ; sinon, comme l'atelier dans le même état, la production de la CONCEPTION COURANTE du lead
 * (ACAL2023, D-ACAL-97 : bloc `chiffrage` du design-context), à côté d'une pose de la même taille seulement (B1). Aucune
 * estimation propre à la vue, aucun calcul. Les pertes par défaut de la conception sont DITES (`nature: 'pertes'`) ; la
 * conception en cours de calcul ⇒ la tuile « calcul en cours », sans chiffre. Sans production : restent les faits du document
 * enregistré (panneaux posés, puissance de la pose).
 */
/** Lot 69 — la grande valeur de la carte (« 11 531 kWh ») : le formateur de la maison (`formatNumber`, fr), dont l'espace fine insécable
    des milliers (U+202F) est ramenée à l'espace insécable (U+00A0) : la police d'affichage du grand chiffre n'a pas toujours la
    première et le séparateur disparaissait (« 11531 »). Jamais un nombre composé à la main. */
export function nombreGrand(n) {
  return formatNumber(n, { locale: 'fr' }).replace(/\u202f/g, '\u00a0')
}
export function tuilesClient(document, resultat, chiffrage = null, moteur = null) {
  const tuiles = []
  const panneaux = panneauxDuDocument(document)
  if (panneaux !== null) tuiles.push({ cle: 'panneaux', valeur: formatNumber(panneaux, { locale: 'fr' }), libelle: panneaux === 1 ? 'panneau' : 'panneaux' })
  // ACAL1268 (D-ACAL-66) — un lead de POMPAGE : ni kWh de réseau ni « production estimée » devant le client ; la pose reste (panneaux, kWc).
  const pompage = chiffrage?.marche === 'agricole'
  // B1 — même garde que l'atelier (`affichageErp.ts::productionServie`) : la production et la part servies sont celles de la
  // TAILLE de la conception ; elles ne se lisent qu'à côté d'une pose de la MÊME taille, jamais à côté d'un autre compte de panneaux.
  const kwcConception = servi(chiffrage?.kwc)
  const kwcPose = puissancePose(resultat, panneaux)
  const tuileKwc = () => {
    if (kwcPose !== null) tuiles.push({ cle: 'kwc', valeur: formatNumber(kwcPose, { locale: 'fr', decimals: 2 }), libelle: 'kWc de puissance', marine: true })
    return tuiles
  }
  // Lot 23 (rejeu R89) — LA PART EST CELLE QUE L'ATELIER DIT POUR LE MÊME ÉTAT, lue par ses sélecteurs (`chiffresServis.js`) ;
  // sinon la tuile est omise, jamais un ratio. Le pourcentage s'écrit comme la tuile « De la consommation » des Résultats.
  // P94-02 (D-ACAL-311) — la simulation n'a pas compté la batterie que le devis vend : le libellé le dit, jamais un taux muet.
  const sansCelleDuDevis = resultat?.batterie_du_devis_non_simulee?.phrase ? ', sans la batterie du devis' : ''
  const tuileCouverture = (part) => {
    if (part?.taux != null) tuiles.push({ cle: 'couverture', valeur: `${formatNumber(part.taux * 100, { locale: 'fr', decimals: 0 })} %`,
      libelle: `de votre consommation${part.source === 'simulation' ? sansCelleDuDevis : ''}` })
    else if (part?.aLancer) tuiles.push({ cle: 'couverture', valeur: '—', libelle: PART_A_SIMULER }) // lot 69 — jamais une autre grandeur sous ce libellé
    return tuiles
  }
  // Lot 69 (D-ACAL-310) — LA règle d'ordre partagée avec l'atelier (`partDeLaConsommation`) : simulation à jour ⇒ sa part servie
  // (omise pour une conception d'une AUTRE taille ou sans prédicat, ACAL1353 / T4-X9-008) ; périmée ⇒ rien ; sinon la part de la
  // conception, à côté d'une pose de la même taille (B1), non tue par la simulation (T4-X7-002, R77), et de la MÊME grandeur.
  const part = partDeLaConsommation(resultat, chiffrage, moteur, kwcPose)
  // ACAL2024 — simulation faite sans consommation : le bloc omis porte les taux de la conception pour l'écran de l'atelier
  // seulement ; devant le client ils ne sont pas montrés (la garde du serveur, `rapport/autoconsommation.py::taux_du_rapport`).
  const reserveeALAtelier = !!resultat?.autoconsommation?.motif_absence && resultat.autoconsommation.taux_source === 'conception'
  if (!pompage && simulationDuDocument(resultat, panneaux)) { // Lot 23 — LE chiffre de l'étape Résultats
    const total = resultat.production.total
    if (!(total.p50_kwh > 0)) return tuileKwc() // une production nulle ne se montre pas en grand ; jamais un autre chiffre à sa place
    tuiles.push({
      cle: 'kwh', valeur: nombreGrand(Math.round(total.p50_kwh)), libelle: 'kWh la première année',
      etiquette: simulationPartielle(resultat) ? ETIQUETTE_PARTIELLE : ETIQUETTE_SIMULATION, marine: true, nature: 'simulation', anneeMoyenne: total.portee === 'annee_moyenne',
      // ACAL1602 / ACAL1912 — un P50 compté sur les seuls panneaux raccordés se dit avec SON compte, la phrase de l'étape
      // Résultats (`productionComptee`, clé servie `panneaux_non_raccordes`) : jamais « 15 panneaux » muet à côté d'un P50 de 14.
      comptee: productionComptee(resultat, { locale: 'fr' })?.comptee ?? null,
      devisEnvoye: phraseDevisEnvoye(resultat),
    })
    return tuileCouverture(part.source === 'simulation' && !reserveeALAtelier ? part : null)
  }
  // R28-1 — simulation périmée en train de se refaire (`simulation_automatique.en_cours`, la consommation du lead a changé) :
  // l'attente est dite, jamais l'estimation ni la part d'avant présentées comme actuelles.
  if (panneaux !== null && !pompage && resultat?.simulation_perimee && resultat?.simulation_automatique?.en_cours === true) {
    tuiles.push({ cle: 'calcul', valeur: 'calcul en cours', libelle: 'production estimée', marine: true })
    return tuileKwc()
  }
  const kwh = panneaux === null || pompage ? null : servi(chiffrage?.production_annuelle_kwh) // aucun toit enregistré : rien à chiffrer devant le client
  // P08-1 — la conception n'est pas calculée pour l'orientation ou l'inclinaison de la pose : ni kWh ni part devant le client.
  const horsPose = kwh > 0 ? productionHorsPose({ chiffrage, plans: plansDesPans(resultat?.pose?.pans) }) : null
  if (horsPose) {
    tuiles.push({ cle: 'miseajour', valeur: '', libelle: calculVivant(resultat, chiffrage) ? PRODUCTION_EN_CALCUL : PRODUCTION_PAS_ENCORE_CALCULEE })
    return tuileKwc()
  }
  if (kwh > 0 && !moteur) return tuileKwc() // ACAL1353 — taille invérifiable sans le prédicat de l'atelier : ni production ni part, la puissance seule
  if (kwh > 0 && !moteur.memeTaille(kwcConception, kwcPose)) { // T4-X9 — LE prédicat de taille de l'atelier
    tuiles.push({ cle: 'miseajour', valeur: '', libelle: PRODUCTION_A_LA_MISE_A_JOUR })
    return tuileKwc()
  }
  if (kwh > 0) {
    const pertesParDefaut = chiffrage.production_annuelle_kwh.source !== 'calepinage_enregistre'
    tuiles.push({
      cle: 'kwh', valeur: nombreGrand(Math.round(kwh)), libelle: 'kWh par an', etiquette: ETIQUETTE_ESTIMATION,
      marine: true, ...(pertesParDefaut ? { nature: 'pertes' } : {}),
    })
    return tuileCouverture(part.source === 'conception' ? part : null)
  }
  if (panneaux !== null && !pompage && calculEnCours(chiffrage)) tuiles.push({ cle: 'calcul', valeur: 'calcul en cours', libelle: 'production estimée', marine: true })
  return tuileKwc()
}

const ETAT_DOC = { chargement: 'chargement', echec: 'erreur', ok: 'ok' }

/** J1 — une lecture échouée (délai dépassé sous charge) est relue seule, une fois, après ce délai (GET). */
export const RELECTURE_MS = 5000

/** Relit une fois, après `RELECTURE_MS`, chaque lecture en échec ; `reessayer()` relit tout de suite celles en échec. */
function useRelectures(lectures) {
  const relues = useRef(new Set())
  const etats = lectures.map((l) => l.etat).join('|')
  useEffect(() => {
    const minuteurs = lectures.map((l, i) => {
      if (l.etat !== 'echec' || relues.current.has(i)) return null
      return window.setTimeout(() => { relues.current.add(i); l.reessayer() }, RELECTURE_MS)
    })
    return () => minuteurs.forEach((m) => m && window.clearTimeout(m))
  }, [etats]) // eslint-disable-line react-hooks/exhaustive-deps -- relancé sur les états seuls
  const enEchec = lectures.filter((l) => l.etat === 'echec')
  return useCallback(() => enEchec.forEach((l) => l.reessayer()), [etats]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Les tuiles qui dépendent du résultat publié et du moteur : retenues tant que l'un des deux n'est pas lu. */
const TUILES_DE_PRODUCTION = ['miseajour', 'kwh', 'couverture', 'calcul']

/** Les lectures de la vue client (GET seulement, PARTAGÉES avec l'atelier : `panneaux/lectures.js`) : document
    enregistré, contexte, résultat publié. `contexte` déjà chargé par l'atelier : aucune seconde lecture ;
    `lireContexte: false` (l'atelier démarre et le lira) : le contexte n'est pas lu ici.
    J1 — tenues par la vue client HORS de l'atelier : les tuiles ne dépendent pas du démarrage de la 3D. */
export function useDonneesClient(id, { contexte: contexteServi = null, lireContexte = true, chargerMoteur: charger = chargerMoteur } = {}) {
  const lu = useLectureServie('document', id)
  const lectureContexte = useLectureServie('contexte', id, { servi: contexteServi, actif: lireContexte })
  const lectureResultat = useLectureServie('resultat', id)
  // Lot 90 (B70) — un calcul tourne à l'ouverture : le résultat ET le contexte sont relus jusqu'à sa fin réelle (jamais seulement au
  // rechargement) ; la dernière lecture réussie reste montrée pendant la suivante. Aucun calcul : aucune lecture de plus.
  const [frais, setFrais] = useState(null)
  const relu = frais?.id === id ? frais : null
  const contexte = relu?.contexte ?? lectureContexte.donnees
  const resultat = relu?.resultat ?? lectureResultat.donnees
  useRelireTantQueCalcul(calculVivant(resultat, contexte?.chiffrage ?? null), async () => {
    const lire = (nature) => { oublierLecturesServies(nature, id); return lireServi(nature, id).catch(() => null) }
    const [resultatRelu, contexteRelu] = await Promise.all([lire('resultat'), lire('contexte')])
    setFrais((avant) => ({ id, resultat: resultatRelu ?? (avant?.id === id ? avant.resultat : null),
      contexte: contexteRelu ?? (avant?.id === id ? avant.contexte : null) }))
  })
  const relireLectures = useRelectures([lu, lectureResultat, lectureContexte])
  const { moteur, echec: moteurEchec, reessayer: relireMoteur } = useMoteurToit(charger) // ACAL1353
  const reessayer = useCallback(() => { relireLectures(); relireMoteur() }, [relireLectures, relireMoteur])
  const donnees = lu.donnees
  const ok = lu.etat === 'ok' && donnees !== null && typeof donnees === 'object'
  const document = ok && donnees.roof_layout && typeof donnees.roof_layout === 'object' ? donnees.roof_layout : {}
  const resultatConnu = (resultat !== null || lectureResultat.etat !== 'chargement') && (moteur !== null || moteurEchec)
  const doc = { etat: ok ? 'ok' : ETAT_DOC[lu.etat] ?? 'chargement', document: ok ? document : null }
  const ville = (contexte?.calepinage?.client_ville ?? '').trim()
  return {
    doc,
    contexte, // D-ACAL-191 — le pied y lit le devis lié et le lead (« Envoyer le lien »)
    plan: ok ? planDessus(document, moteur) : null,
    moteurEchec, // ACAL1353 — le moteur n'a pas pu se charger : plan 2D des pans seul ; l'écran le dit (`AvisMoteurEchec`)
    // ACAL2023 — la conception courante servie (bloc `chiffrage` du design-context) : la vue ne calcule rien.
    // L93 — tant que le résultat (ou le moteur) n'est pas lu, rien n'est affirmé sur la production : ni « calculée à la mise à
    // jour… » (vue 3 s sur un dossier simulé), ni un chiffre qu'un autre remplacerait. Une lecture en échec ne retient plus rien.
    tuiles: ok ? tuilesClient(document, resultat, contexte?.chiffrage ?? null, moteur)
      .filter((t) => !TUILES_DE_PRODUCTION.includes(t.cle) || resultatConnu) : [],
    // Le nom servi du projet ; sinon le client du devis lié (servi) ; sinon le nom que l'atelier donne lui-même
    // au calepinage (« Calepinage N », coque/projet.js).
    titre: (contexte?.calepinage?.titre ?? '').trim() || (contexte?.calepinage?.devis_lie?.client_nom ?? '').trim()
      || (contexte ? `Calepinage ${id}` : ''),
    ville,
    // J1 — l'orientation seulement si elle est certaine (face servie de chaque pan), jamais le nom d'un pan.
    // L93 — avec la ville seulement une fois le contexte lu : « pan sud » seul, sans nom ni ville, ne disait rien.
    sousTitre: [ville, ok && contexte ? orientationToit(document) : ''].filter(Boolean).join(' · '),
    reessayer,
  }
}

/** La disposition « bureau » (grand écran à la souris : la présentation de la maquette Presentation). */
export const MEDIA_BUREAU = '(min-width: 1024px)'

/** Vrai quand la fenêtre a la largeur du bureau ; suit le redimensionnement. Sans `matchMedia` : le téléphone. */
export function useBureau() {
  const lire = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(MEDIA_BUREAU).matches
  const [bureau, setBureau] = useState(lire)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia(MEDIA_BUREAU)
    const maj = () => setBureau(mq.matches)
    maj()
    mq.addEventListener?.('change', maj)
    return () => mq.removeEventListener?.('change', maj)
  }, [])
  return bureau
}

/** Vrai si le navigateur peut rendre la 3D (WebGL). */
export function webglDisponible() {
  try {
    const toile = document.createElement('canvas')
    return !!(toile.getContext('webgl2') || toile.getContext('webgl'))
  } catch {
    return false
  }
}
