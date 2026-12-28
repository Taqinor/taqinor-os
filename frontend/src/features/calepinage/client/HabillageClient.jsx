import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone, Segmente } from '../atelier/coque/primitives'
import { gestes, useConstructeur } from '../atelier/coque/etapes/panneaux/constructeur'
import { jourMois } from '../atelier/coque/etapes/panneaux/formats'
import { AttenteScene, AvisEchec3D, AvisMoteurEchec, PastilleAttente, PiedClient, PlanDessus, PuceProjet, TuilesClient, IconeTourner } from './partiesClient'
import { instantSoleilChoisi, latitudeDuToit, soleilDuDecor, useBureau } from './vueClient.helpers'
import { useHorsVueClientInerte } from './inerteHorsClient'
import DecorClient from './DecorClient'

/* ============================================================================
   « MONTRER AU CLIENT » — L'HABILLAGE DE L'ATELIER EN MODE PRÉSENTATION
   (maquette TelephoneClient, 390 × 844). Rendu PAR la coque (`ContextePresentation`)
   autour de la VRAIE 3D du constructeur, jamais un second constructeur.
   - Sur la scène : la puce du projet ; tant que la 3D n'est pas prête, le toit
     enregistré dessiné de dessus (repli 2D) et « La vue 3D se prépare… ».
   - J1 — LA VUE DE TROIS QUARTS TENUE : `builderApi.modePresentation(true, { vue: 'client', … })`
     (roofPro11/presentationCarte.ts) la pose et la REPOSE après tout mouvement de caméra qui n'est pas
     un geste de l'utilisateur (atterrissage du boot, hydratation, cadrage tardif), jusqu'à ce qu'il
     tourne la maison ; `surPrete` dit quand elle est posée et le toit cadré : la 3D est alors montrée.
   - Le soleil : RE-PRÉSENTÉ, renvoyé aux vrais contrôles (`#rp9-sun-hour`,
     `[data-sun-season]`, `#rp9-sun-play-day`). J1 — la vue s'ouvre en été à midi (maquette), sauf
     si la scène enregistrée porte un instant CHOISI par le commercial (gardé).
   - Les DONNÉES (tuiles, puce) sont tenues par la vue client hors de l'atelier (`donnees`) : elles ne
     dépendent pas du démarrage de la 3D, et « Réessayer » ne les efface pas.
   Aucune écriture : des lectures (GET) et des gestes d'affichage.
   ========================================================================== */

/** ACAL1839 — la zone de la carte que les pièces flottantes laissent LIBRE : la puce en haut ; au bureau la carte de chiffres
    à droite et la barre du soleil en bas ; au téléphone le corps en bas. Relue à chaque cadrage (la mise en page s'installe
    après l'ouverture), pour que la maison entière tienne dans cette zone, avec de l'air, jamais sous une carte.
    Lot 64 (B62-G4-F1) — l'aide « Glissez un doigt » en est : le haut de la zone est son bas MESURÉ, plus un forfait. */
const PIECES_CLIENT = '[data-testid="client-projet"], [data-testid="client-aide-geste"], [data-testid="client-soleil"], [data-testid="client-tuiles"], [data-testid="cal-vue-client"], [data-testid="client-envoyer-lien"]'
function margesClient(bureau, doc = document) {
  const carte = doc.getElementById('rp9-map')?.getBoundingClientRect()
  const m = { haut: 0, gauche: 0, droite: 0, bas: 0 }
  if (!carte?.width || !carte.height) return m
  for (const el of doc.querySelectorAll(PIECES_CLIENT)) {
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) continue
    if (r.top > carte.top + 0.4 * carte.height && r.width > 0.6 * carte.width) m.bas = Math.max(m.bas, carte.bottom - r.top)
    else if (r.left > carte.left + 0.5 * carte.width && r.top < carte.top + 0.7 * carte.height) m.droite = Math.max(m.droite, carte.right - r.left)
    else if (r.bottom < carte.top + 0.35 * carte.height) m.haut = Math.max(m.haut, r.bottom - carte.top)
  }
  // L93 (ACAL1838) — la maquette Presentation centre la maison à 612 sur 1440, pas au milieu des 1040 px libres : 184 px gardés à gauche.
  if (bureau && m.droite) m.gauche = Math.max(m.gauche, 0.1278 * carte.width)
  return m
}

/** H6 — la maison remplit la scène comme sur la maquette ; J1 — posée plus bas (le ciel gardé en haut).
    ACAL1839 — en vue inclinée, le constructeur cadre le VOLUME (murs compris) dans la zone libre ; au téléphone, sous la
    puce et l'aide « Glissez un doigt » MESURÉES, sur 80 % de la scène qui reste. Caméra seule. Lot 64 (B62-G4-F1, 390 × 844) :
    un ciel forfaitaire de 150 px, sous l'aide qui finit à 112, tassait la maison à 116 × 135 px (10 % du canvas).
    Lot 90 (B23) — au téléphone la maison prend au moins 80 % de la largeur (maquette TelephoneClient : 341 px sur 390) :
    une maison haute descend derrière la feuille du bas, son toit reste entier.
    L93 (ACAL1838) — `largeurMax` : une maison à deux pans, large et basse, prenait 910 px au bureau pour 682 sur la maquette (0,77 du libre, débord du toit en plus).
    ACAL1314 — au téléphone, entre 84 et 82 % de la largeur, une maison à murs hauts rétrécit pour montrer son pied au-dessus de la feuille.
    L94 — téléphone COUCHÉ : aucune feuille en bas (elle est à droite), la maison se montre entière ; tenue à 82 % de la largeur, elle
    perdait son pied sous le bord de l'écran. */
const couche = () => window.innerWidth > window.innerHeight // relu à chaque cadrage : le téléphone tourne pendant la visite
const cadrageClient = (bureau) => ({
  zoomMax: 22, part: bureau ? 0.9 : 0.8, cielPx: bureau ? 110 : 0, largeurMax: bureau ? 0.77 : 0.84, get largeurMin() { return bureau || couche() ? 0 : 0.82 }, get margesPx() { return margesClient(bureau) },
})

const SAISONS = [{ valeur: 'winter', libelle: 'Hiver' }, { valeur: 'summer', libelle: 'Été' }]

/** La vue de trois-quarts TENUE par le constructeur ; `pret` quand elle est posée et le toit cadré. Un constructeur
 *  sans mode présentation : la vue et le cadrage une fois, `pret` aussitôt (rien de plus à attendre). */
function useVueTroisQuarts(builderApi, essai, bureau) {
  // `pret` vaut pour UN essai et UNE instance du constructeur (« Réessayer » repart de zéro).
  const [pretPour, setPretPour] = useState(null)
  // L92L-1 — le cap de la caméra : celui de l'ouverture, puis celui que le doigt lui donne (au degré près).
  const [cap, setCap] = useState({ ouverture: undefined, vu: undefined })
  // L92M (M1) — le contexte graphique perdu (iPhone) : la maison n'est plus à l'écran. `perdue` : l'attente ; `echec` : c'est dit.
  const [scene, setScene] = useState('rendue')
  const disponible = typeof builderApi?.appliquerVue === 'function'
  const tenue = disponible && typeof builderApi.modePresentation === 'function'
  useEffect(() => {
    if (!disponible) return undefined
    if (!tenue) {
      builderApi.appliquerVue('client')
      builderApi.cadrerToit?.(cadrageClient(bureau))
      return undefined
    }
    let vivant = true
    builderApi.modePresentation(true, {
      vue: 'client', cadrage: cadrageClient(bureau), surPrete: () => { if (vivant) setPretPour({ builderApi, essai }) },
      surCap: (c) => { if (vivant) setCap((avant) => ({ ouverture: avant.ouverture ?? c, vu: Math.round(c) })) },
      surScene: (etat) => { if (vivant) setScene(etat) },
    })
    return () => { vivant = false; builderApi.modePresentation(false) }
  }, [builderApi, essai, disponible, tenue, bureau])
  const pret = scene === 'rendue' && disponible && (!tenue || (pretPour?.builderApi === builderApi && pretPour?.essai === essai))
  // Lot 90 (B59) — l'aide « Glissez un doigt » n'est posée qu'une fois la vue prête : la maison est recadrée SOUS elle.
  useEffect(() => { if (pret && tenue) builderApi.cadrerToit?.(cadrageClient(bureau)) }, [pret, tenue, builderApi, bureau])
  return { pret, tourne: tenue, cap, perdue: scene === 'echec' }
}

/** J1 — la saison montrée suit l'état RÉEL : celle que le constructeur dit pressée, sinon (lecture de la journée :
 *  il ne presse plus rien, la date reste) celle dont il a montré cette même date. */
function useSaisonReelle(saison, date) {
  const [vue, setVue] = useState({ date: null, saison: null })
  if (saison && date && (vue.date !== date || vue.saison !== saison)) setVue({ date, saison })
  return saison ?? (date && vue.date === date ? vue.saison : null)
}

/** L'instant que `useEteAMidi` va poser, tel que la barre le montre en attendant (l'année n'est pas affichée). */
const OUVERTURE_ETE = { heure: 12, date: '2027-06-21', saison: 'summer' }
/** L'instant enregistré (`sunDay` : jour d'une année sans 29 février, 172 = 21 juin, 355 = 21 décembre), tel que la barre le montre. */
/** Le jour n° `sunDay` de 2027 en `AAAA-MM-JJ`, lu en UTC des deux côtés : un jour de l'année, jamais « aujourd'hui ». */
const jourDeLAnnee = (sunDay) => {
  const j = new Date(Date.UTC(2027, 0, Number(sunDay)))
  return [j.getUTCFullYear(), j.getUTCMonth() + 1, j.getUTCDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
const instantEnregistre = ({ sunDay, sunHour }) => ({
  heure: Number(sunHour), date: jourDeLAnnee(sunDay),
  saison: { 172: 'summer', 355: 'winter' }[Number(sunDay)] ?? null,
})

/** J1 — l'ouverture : été à midi, sauf instant choisi par le commercial (gardé), une fois, la 3D prête.
 *  L93 (ACAL1837) — rend, tant que la 3D n'est pas prête, l'instant que la vue VA montrer (celui choisi et enregistré, sinon
 *  l'été à midi) : la barre le dit dès l'ouverture, jamais l'instant par défaut du constructeur (« 21 décembre »). */
function useEteAMidi(pret, doc) {
  const fait = useRef(false)
  const [pose, setPose] = useState(false)
  useEffect(() => {
    if (!pret || fait.current || doc.etat !== 'ok') return
    fait.current = true
    setPose(true) // la barre relit alors le vrai état
    if (instantSoleilChoisi(doc.document)) return
    gestes.saison('summer')
    gestes.heure(12)
  }, [pret, doc])
  if (pose) return null
  return doc.etat === 'ok' && instantSoleilChoisi(doc.document) ? instantEnregistre(doc.document.scene) : OUVERTURE_ETE
}

/** ACAL1838 — les repères de la barre du soleil du bureau : de la borne basse à la borne haute SERVIES par le curseur du constructeur. */
const reperes = (min, max) => [0, 1, 2, 3, 4].map((i) => Math.round(min + ((max - min) * i) / 4))


function LecteurSoleil({ bureau = false, enOuverture = null }) {
  const [etat, rafraichir] = useConstructeur()
  const [touche, setTouche] = useState(false)
  useLayoutEffect(() => { if (!enOuverture) rafraichir() }, [enOuverture, rafraichir])
  const { lecture, min, max, ...vrai } = etat.soleil
  const enAttente = Boolean(enOuverture) && !touche && vrai.heure != null
  const { heure, date, saison } = enAttente ? enOuverture : vrai
  const saisonReelle = useSaisonReelle(saison, date)
  if (heure == null) return null
  const g = (geste) => (...a) => { geste(...a); setTouche(true); rafraichir() }
  const quand = [jourMois(date), `${heure} h`].filter(Boolean).join(' · ')
  const rempli = max > min ? ((Number(heure) - min) / (max - min)) * 100 : 0
  return (
    <div className="cal-client-soleil" data-testid="client-soleil">
      <button type="button" className="cal-client-soleil-lecture" aria-label="Faire passer la journée"
        aria-pressed={!!lecture?.active} disabled={!lecture} onClick={g(gestes.lecture)}>
        <Icone nom="lecture" taille={18} epaisseur={2} />
      </button>
      <div className="cal-client-soleil-curseur">
        {bureau && <span className="cal-client-soleil-etiquette">Soleil</span>}
        <span className="cal-client-soleil-quand">{quand}</span>
      </div>
      <div className="cal-client-soleil-piste">
        <input type="range" min={min} max={max} step="1" value={heure} aria-label="Heure du soleil"
          className="cal-pan-heure" style={{ '--cal-pan-rempli': `${rempli}%` }}
          onChange={(e) => g(gestes.heure)(e.target.value)} />
        {bureau && (
          /* L93 — les bornes du jour montré ne sont servies qu'une fois l'instant posé : muettes d'ici là (elles changeaient trois fois). */
          <div className="cal-client-soleil-reperes" aria-hidden="true" style={enAttente ? { visibility: 'hidden' } : undefined}>
            {reperes(min, max).map((h) => <span key={h} data-courant={h === Number(heure) ? '' : undefined}>{`${h} h`}</span>)}
          </div>
        )}
      </div>
      <Segmente libelle="Saison" options={SAISONS} valeur={saisonReelle} onChange={g(gestes.saison)} />
    </div>
  )
}

/** L92L-1 — le décor, son soleil posé pour l'heure et la saison que la scène montre. La formule est celle du constructeur
 *  (`sunDirection`), chargée à part comme le reste du moteur ; absente, le disque reste à sa place de la maquette. */
function DecorDeLHeure({ latitude, cap, bureau, enOuverture }) {
  const [{ soleil: vrai }] = useConstructeur()
  const soleil = enOuverture ?? vrai
  const [sunDirection, setSunDirection] = useState(null)
  useEffect(() => {
    let vivant = true
    import('@rooflib/roofPro2').then((m) => { if (vivant) setSunDirection(() => m.sunDirection) }, () => {})
    return () => { vivant = false }
  }, [])
  return <DecorClient soleil={soleilDuDecor({ sunDirection, latitude, date: soleil.date, heure: soleil.heure, cap: cap.vu, capOuverture: cap.ouverture, xMaquette: bureau ? 0.757 : undefined })} />
}

/** Délai au-delà duquel une 3D toujours pas démarrée est DITE (le repli 2D reste), avec « Réessayer ». */
export const DELAI_3D_MS = 45000

/** Vrai quand la 3D n'a toujours pas démarré `DELAI_3D_MS` après l'ouverture (ou le dernier « Réessayer »). */
function useTroisDEnRetard(pret, essai) {
  const [retardPour, setRetardPour] = useState(null)
  useEffect(() => {
    if (pret) return undefined
    const m = window.setTimeout(() => setRetardPour(essai), DELAI_3D_MS)
    return () => window.clearTimeout(m)
  }, [pret, essai])
  return retardPour === essai && !pret
}

export default function HabillageClient({
  calepinageId, builderApi = null, noeudScene = null, contexte = null,
  donnees, onContexte = null, onRetard = null, onReessayer = null,
}) {
  const [essai, setEssai] = useState(0)
  const bureau = useBureau()
  const { pret, tourne, cap, perdue } = useVueTroisQuarts(builderApi, essai, bureau)
  const enRetard = useTroisDEnRetard(pret, essai)
  const retard = enRetard || perdue
  const enOuverture = useEteAMidi(pret, donnees.doc)
  useHorsVueClientInerte(noeudScene)
  // Le contexte déjà servi à l'atelier remonte à la vue client (puce) : aucune seconde lecture de design-context.
  useEffect(() => { if (contexte) onContexte?.(contexte) }, [contexte, onContexte])
  useEffect(() => { onRetard?.(retard) }, [retard, onRetard])
  // « Réessayer » : seulement ce qui a échoué — le démarrage de la 3D (relancé par la vue client) et la vue tenue ;
  // les tuiles déjà montrées restent.
  // L92M (M1) — un contexte graphique qui n'est pas revenu ne se refait pas dans cette page : elle est rechargée.
  const reessayer = () => { if (perdue) { window.location.reload(); return } setEssai((n) => n + 1); onReessayer?.() }
  // ACAL2023 / lot 23 — les chiffres sont ceux de l'étape Résultats (`donnees.tuiles`, `tuilesClient`) : le P50 de la simulation
  // à jour, sinon la conception courante servie ; aucune estimation lue sur le constructeur de l'atelier.
  const { tuiles } = donnees
  return (
    <>
      {/* Le décor (ciel dégradé, soleil et halo, collines, arbres — maquette TelephoneClient) DERRIÈRE la carte 3D, qui est
          transparente en présentation : posé dans la scène même (parent du nœud des pièces), à z-index -1. */}
      {noeudScene && createPortal(<DecorDeLHeure latitude={latitudeDuToit(donnees.doc.document)} cap={cap} bureau={bureau} enOuverture={enOuverture} />, noeudScene.parentElement ?? noeudScene)}
      {noeudScene && createPortal(
        <>
          {!pret && (
            <div className="cal-client-repli" data-testid="client-repli-2d">
              {/* ACAL1837 — l'attente est présentable (ciel, silhouette) ; le plan dessus ne sert qu'à l'échec de la 3D. */}
              {retard ? donnees.plan && <PlanDessus plan={donnees.plan} /> : <AttenteScene />}
            </div>
          )}
          <PuceProjet titre={donnees.titre} sousTitre={donnees.sousTitre} />
          {!pret && (retard ? <AvisEchec3D onReessayer={reessayer} /> : <PastilleAttente />)}
          {pret && tourne && (
            <span className="cal-client-pastille cal-client-geste" data-testid="client-aide-geste">
              <IconeTourner />
              {bureau ? 'Glissez pour tourner autour' : 'Glissez un doigt pour tourner autour'}
            </span>
          )}
        </>,
        noeudScene,
      )}
      <div className="cal-client-corps" data-testid="cal-vue-client" data-vue-client="">
        <LecteurSoleil bureau={bureau} enOuverture={enOuverture} />
        {donnees.moteurEchec && <AvisMoteurEchec />}
        <TuilesClient tuiles={tuiles} ville={donnees.ville} bureau={bureau}
          sansDevis={contexte?.calepinage?.devis_lie == null} />
      </div>
      <PiedClient id={calepinageId} contexte={contexte} />
    </>
  )
}
