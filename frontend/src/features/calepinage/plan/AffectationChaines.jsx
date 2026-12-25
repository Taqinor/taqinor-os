import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import calepinageApi from '../../../api/calepinageApi'
import useResource from '../../../hooks/useResource'
import AvisLectureEnEchec from '../commun/AvisLectureEnEchec'
import { Button, Card, Spinner } from '../../../ui'
import RetourAtelier from '../atelier/RetourAtelier'
import {
  affectationComplete, couleurParModule, drapeauOptimiseur, libelleGroupe, marquerModules, onduleursInexistants,
  identifiantDeNumero, numerosAffiches, renumeroter, grilleDesModules, positionsDesModules,
} from './AffectationChaines.helpers'
import { phrasesChaines } from '../electrique/tensionsChaines'
import { etatAffiche, etatPerime, libelleEtat } from '../electrique/etatVerdict'
import { reessayerRelecture, useEtatLecturePret } from '../commun/lecturePretAEnvoyer'
import { AlerteEcriture, AvisConflit } from '../electrique/AvisSaisies'
import { useEcritureElectrique } from '../electrique/useEcritureElectrique'
import ImportAffectation from './ImportAffectation'
import OutilsOnduleur from '../electrique/OutilsOnduleur'
import { toucheAnnulation } from '../electrique/onduleurSurCarte'
import ZoneEcriture from '../commun/ZoneEcriture'

/* ACAL44 — le motif d'un bouton d'écriture en lecture seule (devis lié figé). */
const MOTIF_LECTURE_SEULE = 'Conception figée : révisez le devis (nouvelle version) pour la modifier.'

/* Lot 22 — un bouton « Teinter par … » garde son libellé entier dans une carte étroite : il passe à la ligne (hauteur
   libre, au moins celle d'un contrôle) et ne dépasse jamais la largeur de sa rangée. */
const CLASSE_BOUTON_TEINTE = 'h-auto min-h-[var(--control-h)] max-w-full whitespace-normal py-1 text-left'

/* « Relancer l'affectation automatique » : UNE requête (l'affectation manuelle vidée), partagée par
   l'écran ci-dessous et la barre de la carte de l'étape Électrique (« Raccorder automatiquement »).
   Rend le résultat recalculé ; un refus rend `{champ: motif}` (le serveur NOMME le champ). */
const DEMANDE_AUTO = { corps: { affectation_manuelle: [] }, geste: true }
function refusAffectation(err, defaut, phrase = null) {
  if (phrase) return { affectation_manuelle: phrase }
  const corps = err?.response?.data
  // `error` = l'enveloppe technique du serveur (code, request_id…) : jamais un champ à l'écran.
  const champs = corps && typeof corps === 'object' && !Array.isArray(corps)
    ? Object.entries(corps).filter(([cle]) => cle !== 'error') : []
  return champs.length ? Object.fromEntries(champs) : { affectation_manuelle: defaut }
}
const REFUS_AUTO = 'Rétablissement refusé par le serveur.'

/** Item 12 (T4-U4-012) — des chaînes formées ne sont pas pour autant BONNES : les verdicts servis non conformes de la
    réponse (`electrique.verdicts[]`, conforme === false — ex. chaîne trop courte, MPPT hors plage par forte chaleur) et les
    alertes servies (`electrique.alertes[]`, si le serveur les publie) sont dits avec SES mots. `[]` quand tout est bon. */
function alertesDuRaccordement(electrique) {
  const verdicts = (Array.isArray(electrique?.verdicts) ? electrique.verdicts : [])
    .filter((v) => v && v.conforme === false)
    // R5C-N3 — la phrase SERVIE du refus (`raison` : de quoi on parle et ce que l'onduleur admet) d'abord ; la mesure
    // brute (`detail`, « … borne de fiche … ») n'est qu'un repli quand le serveur n'en dit pas.
    .map((v) => (typeof v.raison === 'string' && v.raison.trim())
      || (typeof v.detail === 'string' && v.detail.trim()) || v.libelle)
  const alertes = (Array.isArray(electrique?.alertes) ? electrique.alertes : [])
    .map((a) => (typeof a === 'string' ? a : (a?.libelle || a?.detail || null)))
  return [...new Set([...verdicts, ...alertes].filter((t) => typeof t === 'string' && t.trim()))]
}

/** T4-U4-018 — les causes SERVIES par l'évaluation (`manquantes`, puis `bloquants`, `alertes`) et les alertes de la
    réponse du raccordement, chacune une fois, telles quelles. */
function causesServies(evaluation, alertesReponse = []) {
  const phrases = (cle) => (Array.isArray(evaluation?.[cle]) ? evaluation[cle] : [])
  return [...new Set([...phrases('manquantes'), ...phrases('bloquants'), ...phrases('alertes'), ...alertesReponse]
    .filter((t) => typeof t === 'string' && t.trim()))]
}

/** ACAL1536 — la phrase qui dit pourquoi aucune chaîne n'est apparue, d'après les rôles absents servis. */
function causeSansChaine(absents) {
  const manque = absents ?? []
  if (manque.includes('module')) return 'Choisissez d’abord le module de ce toit (module non désigné pour l’électrique).'
  if (manque.includes('onduleur')) return 'Choisissez d’abord l’onduleur : sans lui, aucune chaîne n’est formée.'
  return 'Aucune chaîne n’a pu être formée : vérifiez le module et l’onduleur choisis.'
}

/* D-ACAL-169 (rejeu 3) — le serveur raccorde le calepinage ENREGISTRÉ : une pose non enregistrée est d'abord rangée. */
const PHRASE_ENREGISTRER_POSE = 'Enregistrez la pose : le raccordement automatique lit le calepinage enregistré.'
/** Une `manquante` de FICHE servie par l'évaluation (`chaines.py` : « module : <champ> », « module « X » : <champ> »). */
const FICHE_MANQUANTE = /^(module|onduleur)(?: « (.+?) »)? : /
const DE_LA_FICHE = { module: 'du module', onduleur: 'de l’onduleur' }

/* Le matériel absent SERVI par `resoudre_materiel` (`services/electrique.py`, LIBELLES_ROLES + GESTE_DESIGNATION) : le texte
   exact du serveur, sans code. Une fiche « incomplète » d'un rôle absent n'est qu'une conséquence : jamais dite. */
const ABSENT_SERVI = /^(module PV|onduleur) (non désigné — désignez-le dans l'onglet Matériel électrique|introuvable dans le catalogue de la société)$/
const AUCUN_ONDULEUR = 'Aucun onduleur n’est choisi : choisissez-le dans le menu « Onduleur » ci-dessous, '
  + 'puis relancez « Raccorder automatiquement ».'

/** Les causes dites au vendeur, UNE cause par ligne : le matériel non désigné d'abord (avec le geste de CET écran), puis
    une fiche incomplète NOMMÉE (jamais la liste brute de ses champs), puis le reste tel que servi. Le bouton des fiches
    n'est proposé que pour le module : « Fiches équipements » n'y montre pas l'onduleur. */
function causesLisibles(causes, materiel) {
  const absents = new Set()
  const designer = []
  const fiches = new Map()
  const autres = []
  causes.forEach((c) => {
    const a = ABSENT_SERVI.exec(c)
    if (!a) return
    const role = a[1] === 'onduleur' ? 'onduleur' : 'module'
    absents.add(role)
    if (a[2].startsWith('non')) designer.push(role === 'onduleur' ? AUCUN_ONDULEUR : causeSansChaine(['module']))
  })
  causes.forEach((c) => {
    if (ABSENT_SERVI.exec(c)) { if (!ABSENT_SERVI.exec(c)[2].startsWith('non')) autres.push(c); return }
    if (c === 'module' || c === 'onduleur') { if (!absents.has(c)) autres.push(causeSansChaine([c])); return }
    const m = FICHE_MANQUANTE.exec(c)
    if (!m) { autres.push(c); return }
    if (absents.has(m[1])) return
    const nom = m[2] || materiel?.[m[1]]?.designation || null
    const fin = m[1] === 'module' ? ' Complétez-la dans « Fiches équipements ».' : ''
    fiches.set(`${m[1]}|${nom ?? ''}`, `La fiche ${DE_LA_FICHE[m[1]]}${nom ? ` « ${nom} »` : ''} est incomplète : `
      + `aucune chaîne n’est calculée sans elle.${fin}`)
  })
  return { phrases: [...new Set([...designer, ...fiches.values(), ...autres])], fiche: [...fiches.keys()].some((k) => k.startsWith('module|')) }
}

/* Maquette Électrique (22/11) — LA BARRE D'ACTIONS POSÉE SUR LA CARTE (`cal-elec-actions-carte`).
   « Raccorder automatiquement » = le MÊME geste que « Relancer l'affectation automatique » ci-dessous
   (même requête, même confirmation quand une affectation faite à la main serait effacée, refus du
   serveur affichés tels quels) ; « Modifier une chaîne » ouvre l'écran d'affectation (`onModifier`).
   « Déplacer l'onduleur » n'est PAS proposé : aucune position d'onduleur n'est enregistrée (D-ACAL-70). */
export function BarreRaccordement({
  calepinageId, manuelles = false, nonEnregistre = false, lectureSeule = false, onRaccorde, onModifier, onduleur = null,
  enregistrerAvant = null, aDesRetouches = null, onOuvrirFiches = null, sansPanneau = false, onAllerAuxPanneaux = null,
  lecture = null,
}) {
  const [arme, setArme] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const { ecrire, enCours: ecritureEnCours, conflits, garder, recharger } = useEcritureElectrique(calepinageId, { relire: () => onRaccorde?.() })
  const [refus, setRefus] = useState(null)
  const [aEnregistrer, setAEnregistrer] = useState(false) // D-ACAL-169 (rejeu 3) — la pose n'a pas pu être rangée
  const [ficheIncomplete, setFicheIncomplete] = useState(false)
  // D-ACAL-169 (rejeu 3) — la pose à l'écran non enregistrée est rangée par l'UNIQUE enregistrement de l'atelier
  // (`enregistrerAvant`, comme « Générer le devis »), sans toucher au devis lié ; `false` = rien ne part au serveur.
  const rangerLaPose = async () => {
    let retouches = false
    try { retouches = typeof aDesRetouches === 'function' && !!aDesRetouches() } catch { retouches = false }
    if (!retouches) return true
    if (typeof enregistrerAvant !== 'function') return false
    try { return (await enregistrerAvant({ silencieux: true, sansDevis: true })) !== false } catch { return false }
  }
  const raccorder = async () => {
    if ((manuelles || nonEnregistre) && !arme) { setArme(true); return }
    setArme(false)
    setRefus(null)
    setAEnregistrer(false)
    setFicheIncomplete(false)
    setEnCours(true)
    if (!(await rangerLaPose())) { setAEnregistrer(true); setEnCours(false); return }
    await ecrire({
      ...DEMANDE_AUTO,
      lecture,
      sansRelecture: true,
      apres: (r) => {
        onRaccorde?.(r.data)
        // ACAL1536 — 200 sans chaîne : la CAUSE est dite (matériel absent servi par `entree-electrique`).
        if ((r.data?.electrique?.affectation ?? []).some((l) => l?.chaine != null)) {
          const deLaReponse = alertesDuRaccordement(r.data?.electrique)
          // Lot 20 — la MÊME source que l'onglet Verdict : les alertes de l'évaluation servie (dont la boucle de
          // chaîne au-dessus de la limite réglée), absentes de `electrique.alertes` de la réponse du geste.
          return Promise.resolve(calepinageApi.calepinages.evaluerElectrique?.(calepinageId, {}))
            .then((ev) => (Array.isArray(ev?.data?.alertes) ? ev.data.alertes : [])
              .map((a) => (typeof a === 'string' ? a : (a?.libelle || a?.detail || null))))
            .catch(() => [])
            .then((deLEvaluation) => {
              const alertes = [...new Set([...deLaReponse, ...deLEvaluation]
                .filter((t) => typeof t === 'string' && t.trim()))]
              if (alertes.length) setRefus(['Chaînes formées, mais à revoir :', ...alertes])
              return undefined
            })
        }
        // T4-U4-018 — aucune chaîne : la cause SERVIE (`manquantes` de la conception — matériel non désigné ou fiche
        // incomplète — puis bloquants/alertes, et les alertes de la réponse), jamais une phrase devinée ici. Le serveur
        // câble pans, champs au sol et ombrières (`chaines.py::_pans_poses`). Rien de servi : repli ACAL1536.
        const alertesReponse = alertesDuRaccordement(r.data?.electrique)
        return Promise.resolve(calepinageApi.calepinages.evaluerElectrique?.(calepinageId, {}))
          .then((ev) => causesServies(ev?.data, alertesReponse))
          .catch(() => alertesReponse)
          .then(async (causes) => {
            if (causes.length) {
              const materiel = causes.some((c) => FICHE_MANQUANTE.test(c))
                ? await Promise.resolve(calepinageApi.calepinages.entreeElectrique?.(calepinageId))
                  .then((e) => e?.data?.materiel ?? null).catch(() => null)
                : null
              const lues = causesLisibles(causes, materiel)
              setFicheIncomplete(lues.fiche)
              setRefus(lues.phrases)
              return undefined
            }
            return Promise.resolve(calepinageApi.calepinages.entreeElectrique?.(calepinageId))
              .then((e) => setRefus([causeSansChaine(e?.data?.absents)]))
              .catch(() => setRefus([causeSansChaine(null)]))
          })
      },
      refus: (err, phrase) => setRefus(Object.values(refusAffectation(err, REFUS_AUTO, phrase)).map(String)),
    })
    setEnCours(false)
  }
  return (
    <div className="cel-barre" data-testid="cal-elec-actions-carte">
      {/* Relecture 65 — sans panneau posé, la cause est celle-là : rien n'est demandé au serveur, le renvoi mène aux panneaux. */}
      {sansPanneau && (
        <div className="cel-barre-message" role="status">
          <p>Aucun panneau n’est posé : posez les panneaux à l’étape Panneaux.</p>
          {typeof onAllerAuxPanneaux === 'function' && (
            <button type="button" className="cel-barre-texte" onClick={onAllerAuxPanneaux}>Aller à l’étape Panneaux</button>
          )}
        </div>
      )}
      {aEnregistrer && (
        <div className="cel-barre-message" role="alert">
          <p className="cel-refus font-semibold">{PHRASE_ENREGISTRER_POSE}</p>
          {typeof enregistrerAvant === 'function' && (
            <button type="button" className="cel-barre-texte" onClick={raccorder} disabled={lectureSeule || enCours}>
              Enregistrer et raccorder
            </button>
          )}
        </div>
      )}
      {(arme || refus) && (
        <AlerteEcriture as="div" signal={refus} className="cel-barre-message" role={refus ? 'alert' : 'status'}>
          {arme && (
            <p>
              {nonEnregistre
                ? `Vos modifications non enregistrées seront perdues${manuelles ? ' et l’affectation faite à la main sera effacée' : ''}. Confirmez pour continuer.`
                : 'L’affectation faite à la main sera effacée. Confirmez pour continuer.'}
            </p>
          )}
          {(refus ?? []).map((m) => <p key={m} className="cel-refus font-semibold">{m}</p>)}
          {refus && ficheIncomplete && typeof onOuvrirFiches === 'function' && (
            <button type="button" className="cel-barre-texte" onClick={onOuvrirFiches}>Ouvrir les fiches équipements</button>
          )}
        </AlerteEcriture>
      )}
      {conflits && (
        <div className="cel-barre-message">
          <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || ecritureEnCours} />
        </div>
      )}
      {/* ACAL1317 — Ctrl+Z dans la barre annule le dernier geste ÉLECTRIQUE (jamais une action du plan en silence). */}
      <div role="toolbar" aria-label="Outils du raccordement" className="cel-barre-outils"
        onKeyDown={onduleur?.disponible ? (e) => toucheAnnulation(e, onduleur) : undefined}>
        <button type="button" className="cel-barre-principal" onClick={raccorder}
          disabled={lectureSeule || enCours || sansPanneau} title={lectureSeule ? MOTIF_LECTURE_SEULE : undefined}>
          {arme ? (nonEnregistre && !manuelles ? 'Confirmer : perdre mes modifications' : 'Confirmer : effacer l’affectation manuelle') : 'Raccorder automatiquement'}
        </button>
        <span className="cel-barre-filet" aria-hidden="true" />{/* ACAL1804 — filet et crayon de la maquette v2 (Electrique.dc.html) */}
        <button type="button" className="cel-barre-texte" onClick={onModifier} disabled={lectureSeule} title={lectureSeule ? MOTIF_LECTURE_SEULE : undefined}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
            strokeLinejoin="round" aria-hidden="true"><path d="M4 17h4l10-10-4-4L4 13z" /><path d="M12 5l4 4" /></svg>
          Modifier une chaîne
        </button>
        {/* ACAL1317 — placer / déplacer / retirer l'onduleur (la position est celle du document, `electrical.equipements`). */}
        <OutilsOnduleur onduleur={onduleur} lectureSeule={lectureSeule} motifLectureSeule={MOTIF_LECTURE_SEULE} />
      </div>
    </div>
  )
}

/* ── L'ÉTAT LOCAL : la proposition, rien d'autre ───────────────────────── */

/** Les lignes manuelles ENREGISTRÉES, relues dans la table serveur. */
function manuellesDuServeur(lignes) {
  const proposition = new Map()
  for (const ligne of lignes || []) {
    if (ligne?.source !== 'affectation manuelle') continue
    proposition.set(ligne.module, marquerModules([ligne], drapeauOptimiseur(ligne))[0])
  }
  return proposition
}

/** La table AFFICHÉE = table serveur + proposition locale par-dessus. */
function tableAffichee(lignes, proposition) {
  const table = (lignes || []).map((ligne) => {
    const impose = proposition.get(ligne.module)
    if (!impose) return ligne
    const affichee = {
      ...ligne,
      chaine: impose.chaine,
      mppt: impose.mppt,
      onduleur: impose.onduleur,
      optimiseur: impose.optimiseur,
      source: 'affectation manuelle',
    }
    // ACAL725 — le drapeau proposé remplace celui servi ; absent de la proposition ⇒ absent de la ligne.
    if (!('optimiseur' in impose)) delete affichee.optimiseur
    return affichee
  })
  return proposition.size ? renumeroter(table) : table
}

/** Un entier strictement positif saisi, ou `null` (module décâblé). */
function numeroSaisi(texte) {
  const brut = String(texte ?? '').trim()
  if (brut === '') return null
  const n = Number(brut)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

export default function AffectationChaines({ calepinageId, lectureSeule = false, onModifie = null, onEnregistre = null }) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute

  /* Le `resultat` SERVEUR. `surcharge` est la réponse du dernier
     enregistrement (`entree-electrique/` répond avec le résultat recalculé) :
     aucun second appel n'est enchaîné pour le relire. */
  const { data: servi, loading: chargement, error: erreur, refetch: relireResultat } = useResource(
    () => calepinageApi.calepinages.resultat(id), id,
    { select: (r) => r.data, errorMessage: 'Affectation indisponible.' },
  )
  const [surcharge, setSurcharge] = useState(null)
  const resultat = surcharge ?? servi

  const [mode, setMode] = useState('chaine')
  const [selection, setSelection] = useState(() => new Set())
  /* `editions` = les affectations posées À LA MAIN dans cette session, PAS
     encore enregistrées. Les lignes déjà enregistrées, elles, sont lues dans
     la table serveur (elles y portent `source: « affectation manuelle »`) —
     aucune copie locale d'un état que le serveur détient déjà. */
  const [editions, setEditions] = useState(() => new Map())
  const [chaine, setChaine] = useState('')
  const [mppt, setMppt] = useState('')
  const [onduleur, setOnduleur] = useState('')
  const [optimiseur, setOptimiseur] = useState('inchange') // ACAL725 — 'inchange' | 'oui' | 'non'
  const [erreursChamp, setErreursChamp] = useState({})
  const [verdict, setVerdict] = useState(null)
  const [verdictEnVol, setVerdictEnVol] = useState(false)
  const [armeAuto, setArmeAuto] = useState(false)
  const [enregistre, setEnregistre] = useState(null)
  /* ACAL266 — les affectations OBSOLÈTES (module retiré ou pan supprimé,
     `electrique.affectation_obsolete`) ne sont JAMAIS élaguées en silence :
     leurs lignes ENREGISTRÉES (relues sur `entree-electrique/`) repartent à
     chaque enregistrement, tant que l'utilisateur ne les a pas retirées par
     le geste nommé « Retirer l'affectation obsolète <module> ». */
  const [lecture, setLecture] = useState(null)
  const [relectureEntree, setRelectureEntree] = useState(0)
  const [echecEntree, setEchecEntree] = useState(false) // Lot 69 — sans cette lecture, ni jeton ni obsolètes stockées
  const [retirees, setRetirees] = useState(() => new Set())
  /* S3 — dit à l'étape si l'éditeur porte des modifications NON enregistrées : « Raccorder automatiquement » (barre
     de la carte) remonte l'éditeur, elles seraient perdues sans avertissement. */
  const nonEnregistre = editions.size > 0 || retirees.size > 0
  useEffect(() => {
    onModifie?.(nonEnregistre)
    return () => onModifie?.(false)
  }, [nonEnregistre, onModifie])

  const glisse = useRef(false)

  const lignesServeur = useMemo(
    () => resultat?.electrique?.affectation || [], [resultat],
  )
  const obsoletes = useMemo(
    () => resultat?.electrique?.affectation_obsolete || [], [resultat],
  )
  // Lot 50 (rejeu 18) — numéros d'onduleur / d'entrée MPPT hors du matériel
  // désigné : « à revoir » avec la raison servie ; fiche muette : « non vérifié ».
  const aRevoir = resultat?.electrique?.controle_affectation?.a_revoir || []
  const nonVerifie = resultat?.electrique?.controle_affectation?.non_verifie || []
  // R105-7 — l'entrée est lue à l'ouverture et après chaque écriture : elle porte le jeton que la suivante renvoie.
  useEffect(() => {
    let monte = true
    Promise.resolve(calepinageApi.calepinages.entreeElectrique?.(id))
      .then((r) => { if (monte) { setLecture(r?.data ?? null); setEchecEntree(false) } })
      // La dernière lecture reste (les lignes aussi) ; l'échec se dit, avec « Réessayer ».
      .catch(() => { if (monte) setEchecEntree(true) })
    return () => { monte = false }
  }, [id, relectureEntree])
  const stockees = useMemo(() => new Map((lecture?.entree?.affectation_manuelle || [])
    .filter((ligne) => ligne?.module).map((ligne) => [ligne.module, ligne])), [lecture])
  const lignes = useMemo(
    () => tableAffichee(lignesServeur, editions), [lignesServeur, editions],
  )
  const { couleurs, legende } = useMemo(
    () => couleurParModule(lignes, mode), [lignes, mode],
  )

  /* CALX16 — LA CHAÎNE LA PLUS FAIBLE EN OMBRAGE, telle que le serveur la
     DÉSIGNE (`electrique.chaine_la_plus_faible`, contrat
     `calepinage_resultat.json`). Rien n'est calculé ici : ni l'accès solaire,
     ni l'écart, ni la chaîne retenue. La clé est CONDITIONNELLE — absente
     quand le document ne porte aucun accès solaire par module, auquel cas le
     motif est déjà dans `avertissements` et rien n'est teinté (un module sans
     accès calculé n'est pas un module non ombré). */
  const chaineFaible = resultat?.electrique?.chaine_la_plus_faible || null
  const estFaible = useCallback(
    (ligne) => Boolean(chaineFaible)
      && ligne.chaine === chaineFaible.chaine
      && ligne.pan === chaineFaible.pan,
    [chaineFaible],
  )

  const appliquerResultat = useCallback((donnees) => {
    setSurcharge(donnees)
    setEditions(new Map())
    setSelection(new Set())
    setVerdict(null)
    setRetirees(new Set())
    onEnregistre?.() // ACAL1516 — la carte et l'en-tête relisent le résultat, sans attendre la sortie de l'éditeur
  }, [onEnregistre])

  const { ecrire, enCours: ecritureEnCours, conflits, garder, recharger } = useEcritureElectrique(id, {
    relire: () => {
      setSurcharge(null)
      setEditions(new Map())
      setSelection(new Set())
      setRetirees(new Set())
      setRelectureEntree((n) => n + 1)
      return relireResultat()
    },
  })

  /* ── LE VERDICT EN DIRECT, ANTI-REBOND ───────────────────────────────────
     Rien n'est persisté par cet appel : la garde de `evaluer-electrique` est
     en LECTURE. Proposition vide ⇒ aucun appel (il n'y a rien à verdicter). */
  /* L'affectation manuelle COMPLÈTE envoyée au serveur : celle déjà
     enregistrée (relue dans la table) + les éditions en cours par-dessus.
     Sans cette union, enregistrer une chaîne effacerait les précédentes. */
  const lignesProposees = useMemo(() => {
    const par_module = manuellesDuServeur(lignesServeur)
    // ACAL266 — les obsolètes ENREGISTRÉES repartent telles quelles, sauf
    // celles retirées par le geste nommé.
    for (const { module } of obsoletes) {
      if (retirees.has(module)) continue
      const stockee = stockees.get(module)
      if (stockee) par_module.set(module, marquerModules([stockee], drapeauOptimiseur(stockee))[0])
    }
    editions.forEach((ligne, module) => par_module.set(module, ligne))
    return Array.from(par_module.values())
  }, [lignesServeur, editions, obsoletes, stockees, retirees])

  useEffect(() => {
    // Aucune édition en cours ⇒ rien à verdicter (et rien à effacer : le
    // verdict affiché est déjà conditionné par `aProposition`).
    if (editions.size === 0) return undefined
    let monte = true
    const minuteur = setTimeout(() => {
      if (!monte) return
      setVerdictEnVol(true)
      calepinageApi.calepinages.evaluerElectrique(id, {
        entree_electrique: { affectation_manuelle: lignesProposees },
      })
        .then((r) => { if (monte) setVerdict(r.data) })
        .catch((err) => {
          if (!monte) return
          // Un 400 NOMME son champ : on le rend sous ce champ-là.
          const refus = refusAffectation(err, '')
          if (refus.affectation_manuelle !== '') setErreursChamp(refus)
          setVerdict(null)
        })
        .finally(() => { if (monte) setVerdictEnVol(false) })
    }, 300)
    return () => { monte = false; clearTimeout(minuteur) }
  }, [id, editions, lignesProposees])

  /* ACAL647 — les modules ombrés à proposer pour un optimiseur : la LISTE vient du serveur
     (`modules_sous_seuil`, d'après le seuil société) ; rien n'est calculé ici. Relue à l'ouverture
     et après chaque enregistrement. */
  const [proposes, setProposes] = useState([])
  // ACAL1535 — l'état du dossier ENREGISTRÉ. Reprise R42 — la lecture porte le JETON de la demande qui l'a lancée
  // (id, enregistrement, « Réessayer ») : une lecture d'une demande dépassée ne vaut rien, l'état est alors « en cours »
  // ('en_cours' | 'echec' | 'lue') — sans compte servi lu pour CETTE demande, le résumé ne montre AUCUN nombre.
  const [relecture, setRelecture] = useState(0) // « Réessayer » relit le compte du dossier (un appel par clic)
  const jetonPublication = useMemo(() => ({ id, surcharge, relecture }), [id, surcharge, relecture])
  const [lue, setLue] = useState(null) // { jeton, publication, etat }
  useEffect(() => {
    let monte = true
    Promise.resolve(calepinageApi.calepinages.evaluerElectrique(id, {}))
      .then((r) => {
        if (!monte) return
        setProposes(r?.data?.modules_sous_seuil || [])
        setLue({ jeton: jetonPublication, publication: r?.data?.publication || null, etat: 'lue' })
      })
      .catch(() => {
        if (monte) { setProposes([]); setLue({ jeton: jetonPublication, publication: null, etat: 'echec' }) }
      })
    return () => { monte = false }
  }, [id, jetonPublication])
  const lueAJour = lue?.jeton === jetonPublication ? lue : null
  const publication = lueAJour?.publication ?? null
  const lecturePublication = lueAJour?.etat ?? 'en_cours'
  // Lot 22 (compte-pose-vivante) — le compte du rail périmé (« à relire » / « lecture en cours… ») vaut ici aussi.
  const compteDuRail = useEtatLecturePret(id)

  // P100-04 — le document dessiné, lu par la porte existante `layout/` : il porte le centre de chaque panneau.
  const [dessin, setDessin] = useState({ lu: false, positions: new Map() })
  const [echecDessin, setEchecDessin] = useState(false)
  const [relanceDessin, setRelanceDessin] = useState(0)
  useEffect(() => {
    let monte = true
    Promise.resolve()
      .then(() => calepinageApi.calepinages.layout(id))
      .then((r) => {
        const positions = positionsDesModules(r?.data?.roof_layout)
        if (monte) { setDessin({ lu: true, positions }); setEchecDessin(false) }
      })
      .catch(() => { if (monte) setEchecDessin(true) })
    return () => { monte = false }
  }, [id, relanceDessin])

  /* ── LE GESTE : GLISSER SUR LES MODULES ─────────────────────────────── */
  const basculer = useCallback((module, additif) => {
    setSelection((precedente) => {
      const suivante = new Set(additif ? precedente : [])
      if (additif && precedente.has(module)) suivante.delete(module)
      else suivante.add(module)
      return suivante
    })
  }, [])

  useEffect(() => {
    const relacher = () => { glisse.current = false }
    window.addEventListener('pointerup', relacher)
    return () => window.removeEventListener('pointerup', relacher)
  }, [])

  const affecterSelection = () => {
    // Reprise lot 22 — le bouton est désactivé (`aria-disabled`, raison dite à côté) tant que rien n'est sélectionné ; ce garde
    // ne sert qu'au geste qui passerait outre (Entrée au clavier sur un bouton resté focalisable).
    if (selection.size === 0) return
    const numeroChaine = numeroSaisi(chaine)
    const numeroMppt = numeroSaisi(mppt)
    const numeroOnduleur = numeroSaisi(onduleur)
    const erreurs = {}
    if (numeroChaine === undefined) {
      erreurs.chaine = 'Le numéro de chaîne doit être un entier strictement positif.'
    }
    if (numeroMppt === undefined) {
      erreurs.mppt = 'Le numéro d’entrée MPPT doit être un entier strictement positif.'
    }
    if (numeroOnduleur === undefined) {
      erreurs.onduleur = 'Le numéro d’onduleur doit être un entier strictement positif.'
    }
    // Des numéros À MOITIÉ saisis : rien n'est écrit en silence à `null` — l'erreur nomme le champ vide.
    const saisis = [numeroChaine, numeroMppt, numeroOnduleur].filter((n) => n !== null && n !== undefined).length
    if (saisis > 0 && saisis < 3) {
      const manque = 'Renseignez aussi ce numéro (ou videz les trois champs) : un champ vide décâblerait le module.'
      if (numeroChaine === null) erreurs.chaine = manque
      if (numeroMppt === null) erreurs.mppt = manque
      if (numeroOnduleur === null) erreurs.onduleur = manque
    }
    setErreursChamp(erreurs)
    if (Object.keys(erreurs).length > 0) return
    // ACAL725 — « inchangé » garde le drapeau que le module porte déjà (absent s'il n'en a pas).
    const actuel = new Map(lignes.map((l) => [l.module, drapeauOptimiseur(l)]))
    const actuelles = new Map(lignes.map((l) => [l.module, l]))
    // ACAL1642 — le drapeau seul (trois numéros vides, optimiseur oui/non) MARQUE les modules et GARDE leur câblage ;
    // « décâbler » reste le geste « numéros vides, optimiseur inchangé ». Le serveur compte la longueur d'une chaîne
    // sur les lignes IMPOSÉES seules : le drapeau seul écrit donc la table AFFICHÉE complète (comme « Les équiper »).
    const drapeauSeul = numeroChaine === null && numeroMppt === null && numeroOnduleur === null
      && optimiseur !== 'inchange'
    setEditions((precedente) => {
      const suivante = new Map(precedente)
      if (drapeauSeul) {
        lignes.forEach((l) => {
          if (!suivante.has(l.module)) suivante.set(l.module, marquerModules([l], drapeauOptimiseur(l))[0])
        })
      }
      selection.forEach((module) => {
        const valeur = { oui: true, non: false }[optimiseur] ?? actuel.get(module)
        const base = drapeauSeul ? (suivante.get(module) ?? actuelles.get(module) ?? {}) : null
        const [ligne] = marquerModules(
          [{
            module,
            chaine: base ? base.chaine : numeroChaine === null ? null : identifiantDeNumero(lignes, numeroChaine),
            mppt: base ? base.mppt : numeroMppt,
            onduleur: base ? base.onduleur : numeroOnduleur,
          }], valeur)
        suivante.set(module, ligne)
      })
      return suivante
    })
    setEnregistre(null)
  }

  /* Les trois écritures de l'écran : même jeton, même conflit ; l'entrée est relue ensuite pour le jeton suivant. */
  const ecrireAffectation = (lignesPosees, annonce, defaut = 'Enregistrement refusé par le serveur.') => {
    setErreursChamp({})
    setEnregistre(null)
    ecrire({
      corps: { affectation_manuelle: lignesPosees },
      lecture,
      geste: true,
      sansRelecture: true,
      apres: (r) => {
        appliquerResultat(r.data)
        setEnregistre(annonce)
        setRelectureEntree((n) => n + 1)
      },
      refus: (err, phrase) => setErreursChamp(refusAffectation(err, defaut, phrase)),
    })
  }
  const enregistrer = () => {
    ecrireAffectation(lignesProposees, 'Affectation manuelle enregistrée.')
  }

  // ACAL647 — les proposés qui n'ont pas déjà le drapeau : « Les équiper » les marque EN BLOC
  // (`marquerModules`, ACAL725), numéros de chaîne / entrée / onduleur gardés, et enregistre.
  const aEquiper = lignes.filter((l) => proposes.includes(l.module) && drapeauOptimiseur(l) !== true)
  const equiper = () => {
    const marques = marquerModules(aEquiper, true)
    // Le bouton voisin « Enregistrer l'affectation manuelle » reste grisé (aucune proposition manuelle en cours) :
    // l'écran dit donc ce qui s'est passé, avec le nombre — l'écriture a déjà eu lieu.
    ecrireAffectation(affectationComplete(lignes, lignesProposees, marques), marques.length === 1
      ? '1 module équipé d’un optimiseur — enregistré'
      : `${marques.length} modules équipés d’un optimiseur — enregistré`)
  }

  const relancerAuto = () => {
    if (!armeAuto) { setArmeAuto(true); return }
    setArmeAuto(false)
    ecrireAffectation(DEMANDE_AUTO.corps.affectation_manuelle, 'Affectation automatique rétablie.', REFUS_AUTO)
  }

  if (chargement) {
    return (
      <>
        <RetourAtelier calepinageId={id} />
        <Spinner />
      </>
    )
  }
  if (erreur && !resultat) {
    return (
      <>
        <RetourAtelier calepinageId={id} />
        <AvisLectureEnEchec message={erreur} onReessayer={relireResultat} testId="cal234-erreur" />
      </>
    )
  }

  const parPan = new Map()
  lignes.forEach((ligne) => {
    const pan = ligne.pan || '—'
    if (!parPan.has(pan)) parPan.set(pan, [])
    parPan.get(pan).push(ligne)
  })

  const bloquants = verdict?.bloquants || []
  // ACAL935 — l'état se lit comme au cadre du devis (mêmes mots : `etatVerdict.js`) ;
  // un serveur sans `etat` garde l'ancienne lecture du verdict à quatre mots.
  const etatLu = verdict && (verdict.etat
    ? (compteDuRail ? etatPerime(verdict, compteDuRail) : etatAffiche(verdict, publication, lecturePublication))
    : libelleEtat(
      { bloquant: 'bloquant', indetermine: 'a_completer' }[verdict.verdict] || 'pret',
      verdict.verdict === 'bloquant' ? bloquants.length : (verdict.manquantes || []).length))
  const alertes = verdict?.alertes || []
  const aProposition = editions.size > 0 || retirees.size > 0
  // Lot 51 (point 4) — l'évaluation à chaud ne borne pas les numéros quand le dossier a des manquantes (réponse
  // anticipée, `bloquants: []`), ni pendant qu'elle est en vol : l'onduleur inexistant est dit ICI, avec la phrase
  // du serveur, et bloque l'enregistrement comme un bloquant servi.
  const bloquantsVus = [...new Set([...bloquants, ...(aProposition
    ? onduleursInexistants(lignesProposees, resultat?.electrique?.onduleurs?.[0]?.nombre, numerosAffiches(lignes)) : [])])]
  // CALX53 — les avertissements publiés AVEC le résultat (coefficients de
  // température non sourcés, exemplaire d'onduleur non nommé…).
  const avertissements = resultat?.avertissements || []
  const autresAvertissements = [...new Set(avertissements)].filter((m) => !String(m).startsWith('Aucune norme électrique'))

  return (
    <>
      <RetourAtelier calepinageId={id} />
      <Card className="flex flex-col gap-4 p-4" data-testid="cal234-ecran">
      {erreur ? <AvisLectureEnEchec perimee message={erreur} onReessayer={relireResultat} testId="cal234-perime" /> : null}
      {echecEntree ? (
        <AvisLectureEnEchec perimee={lecture !== null} message="Les affectations enregistrées n’ont pas pu être relues."
          onReessayer={() => setRelectureEntree((n) => n + 1)} testId="cal234-entree-illisible" />
      ) : null}
      {echecDessin ? (
        <AvisLectureEnEchec message="La disposition des modules sur le toit n’a pas pu être lue : les listes ne la suivent pas."
          onReessayer={() => setRelanceDessin((n) => n + 1)} testId="cal234-dessin-illisible" />
      ) : null}
      <header className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Affectation des chaînes</h2>
        <p className="text-sm text-muted-foreground">
          Glissez sur les modules pour les sélectionner, puis affectez-les à une
          chaîne. Le serveur vérifie la contrainte à chaque modification ; rien
          n’est enregistré tant que vous ne validez pas.
        </p>
      </header>

      {/* ACAL266 — les affectations OBSOLÈTES, avec leur motif : gardées
          jusqu'au geste nommé, jamais élaguées en silence au POST. */}
      {obsoletes.length
        ? (
          <section className="flex flex-col gap-1" data-testid="acal266-obsoletes">
            <p className="text-sm font-medium">Affectations obsolètes</p>
            {/* Lot 50 (D-ACAL-228) — le panneau est nommé par le `libelle` servi, jamais par sa clé. */}
            {obsoletes.map(({ module, motif, libelle = 'un panneau qui n’est plus posé' }) => (
              <div
                key={module}
                className="flex flex-wrap items-center gap-2 text-xs"
                data-testid={`acal266-obsolete-${module}`}
              >
                <span>{`${libelle.charAt(0).toUpperCase()}${libelle.slice(1)} — ${motif}`}</span>
                {retirees.has(module)
                  ? <span className="text-muted-foreground">retirée (à enregistrer)</span>
                  : (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={lectureSeule}
                      onClick={() => setRetirees((avant) => new Set(avant).add(module))}
                      data-testid={`acal266-retirer-${module}`}
                    >
                      {`Retirer l’affectation obsolète (${libelle})`}
                    </Button>
                  )}
              </div>
            ))}
          </section>
        )
        : null}

      {aRevoir.length
        ? (
          <section className="flex flex-col gap-1" data-testid="lot50-a-revoir">
            <p className="text-sm font-medium text-destructive">Affectation à revoir</p>
            {aRevoir.map((raison) => (
              <p key={raison} className="text-xs text-destructive" data-testid="lot50-a-revoir-raison">{raison}</p>
            ))}
          </section>
        )
        : null}
      {nonVerifie.map((raison) => (
        <p key={raison} className="text-xs text-muted-foreground" data-testid="lot50-non-verifie">{raison}</p>
      ))}

      {/* CALX53 — AVANT la grille et les bornes : ce que le serveur avertit
          sur les données qui ont servi à les calculer. RECOPIÉ mot pour mot. */}
      {avertissements.length
        ? (
          <section className="flex flex-col gap-1" data-testid="calx53-avertissements">
            {/* ACAL1662 — chaque phrase UNE fois ; « aucune norme » = une phrase courte + le lien, le détail replié. */}
            {[...new Set(avertissements)].filter((m) => String(m).startsWith('Aucune norme électrique')).map((message) => (
              <details
                key={message}
                className="rounded border border-border bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
                data-testid="acal1662-norme"
              >
                <summary className="cursor-pointer">
                  Choisissez la norme électrique dans les{' '}
                  <Link to="/calepinage/reglages" className="underline">réglages</Link>.
                </summary>
                <p data-testid="calx53-avertissement">{message}</p>
              </details>
            ))}
            {autresAvertissements.length
              ? (
                <details
                  className="rounded border border-border bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
                  data-testid="acal1662-autres"
                >
                  <summary className="cursor-pointer">
                    {autresAvertissements.length === 1 ? '1 avertissement à lire' : `${autresAvertissements.length} avertissements à lire`}
                  </summary>
                  {autresAvertissements.map((message) => (
                    <p key={message} data-testid="calx53-avertissement">{message}</p>
                  ))}
                </details>
              )
              : null}
          </section>
        )
        : null}

      {/* Lot 22 — la rangée se replie et chaque libellé passe à la ligne dans une carte étroite : « Teinter par MPPT »
          débordait de sa carte (bouton `whitespace-nowrap` à hauteur fixe dans une rangée qui ne se repliait pas). */}
      <div className="flex min-w-0 flex-wrap items-center gap-2" data-testid="lot22-modes-teinte">
        <Button
          type="button"
          variant={mode === 'chaine' ? 'default' : 'outline'}
          onClick={() => setMode('chaine')}
          data-testid="cal234-mode-chaine"
          className={CLASSE_BOUTON_TEINTE}
        >
          Teinter par chaîne
        </Button>
        <Button
          type="button"
          variant={mode === 'mppt' ? 'default' : 'outline'}
          onClick={() => setMode('mppt')}
          data-testid="cal234-mode-mppt"
          className={CLASSE_BOUTON_TEINTE}
        >
          Teinter par MPPT
        </Button>
      </div>

      {/* LA GRILLE — un bouton par module, teinté par la table SERVEUR ; P100-04 : rangées et colonnes du toit. */}
      {Array.from(parPan.entries()).map(([pan, modules]) => {
        const grille = grilleDesModules(modules.map((l) => l.module), dessin.positions)
        const boutons = modules.map((ligne) => {
          const place = grille?.cases.get(ligne.module)
          return (
              <button
                key={ligne.module}
                type="button"
                data-testid={`cal234-module-${ligne.module}`}
                data-selectionne={selection.has(ligne.module) ? 'oui' : 'non'}
                data-source={ligne.source}
                data-chaine-faible={estFaible(ligne) ? 'oui' : 'non'}
                data-optimiseur={ligne.optimiseur === true ? 'oui' : 'non'}
                aria-pressed={selection.has(ligne.module)}
                aria-label={ligne.optimiseur === true ? `${ligne.module.split('#').pop()} — optimiseur` : undefined}
                title={`${ligne.module} — ${libelleGroupe(ligne, mode)} (${ligne.source})${
                  ligne.optimiseur === true ? ' — optimiseur' : ''
                }${estFaible(ligne) ? ' — chaîne la plus faible en ombrage' : ''}`}
                style={{
                  backgroundColor: couleurs.get(ligne.module) || undefined,
                  ...(place ? { gridRow: place.rang, gridColumn: place.colonne } : {}),
                }}
                className={`h-7 w-12 rounded text-xs text-foreground ${
                  selection.has(ligne.module) ? 'ring-2 ring-foreground' : ''
                } ${ligne.optimiseur === true ? 'border-2 border-solid border-primary' : ''} ${
                  estFaible(ligne) ? 'outline outline-2 outline-dashed outline-amber-500' : ''}`}
                disabled={lectureSeule}
                onPointerDown={(e) => {
                  if (lectureSeule) return
                  glisse.current = true
                  basculer(ligne.module, e.shiftKey || e.ctrlKey || e.metaKey)
                }}
                onPointerOver={() => {
                  // LE GLISSÉ : survoler pendant que le bouton est enfoncé
                  // AJOUTE le module à la sélection (jamais ne l'enlève).
                  if (!glisse.current) return
                  setSelection((precedente) => {
                    if (precedente.has(ligne.module)) return precedente
                    const suivante = new Set(precedente)
                    suivante.add(ligne.module)
                    return suivante
                  })
                }}
                onPointerUp={() => { glisse.current = false }}
              >
                {ligne.module.split('#').pop()}
              </button>
          )
        })
        return (
          <section key={pan} className="flex min-w-0 flex-col gap-1" data-testid={`cal234-pan-${pan}`}>
            <p className="text-xs font-medium text-muted-foreground">{pan}</p>
            {grille ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Vu de dessus, comme le toit dessiné ; le bas de la grille est le côté vers lequel le pan est orienté.
                </p>
                {/* Grande toiture : la grille garde ses cases lisibles et défile de côté. */}
                <div className="max-w-full overflow-x-auto p-1">
                  <div className="grid w-max gap-1" style={{ gridTemplateColumns: `repeat(${grille.colonnes}, 3rem)` }}>
                    {boutons}
                  </div>
                </div>
              </>
            ) : (
              <>
                {dessin.lu && !echecDessin && (
                  <p className="text-xs text-muted-foreground">
                    La disposition de ces modules sur le toit n’a pas pu être lue : cette liste ne la suit pas,
                    repérez-les sur le plan du toit.
                  </p>
                )}
                <div className="flex flex-wrap gap-1">{boutons}</div>
              </>
            )}
          </section>
        )
      })}

      <p className="text-xs text-muted-foreground" data-testid="cal234-aide-selection">
        Un clic sélectionne un module. Maj + clic pour ajouter un module à la sélection ; la souris maintenue
        enfoncée sur plusieurs modules les ajoute aussi.
      </p>
      <p className="text-sm" data-testid="cal234-selection">
        {selection.size === 0
          ? 'Aucun module sélectionné.'
          : `${selection.size} module(s) sélectionné(s).`}
      </p>

      <div className="flex flex-wrap items-end gap-3">
        {[
          ['chaine', 'Chaîne', chaine, setChaine],
          ['mppt', 'Entrée MPPT', mppt, setMppt],
          ['onduleur', 'Onduleur', onduleur, setOnduleur],
        ].map(([code, libelle, valeur, poser]) => (
          <div key={code} className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor={`cal234-${code}`}>
              {libelle}
            </label>
            <input
              id={`cal234-${code}`}
              data-testid={`cal234-champ-${code}`}
              value={valeur}
              disabled={lectureSeule}
              onChange={(e) => poser(e.target.value)}
              className="w-24 rounded border border-border px-2 py-1 text-sm"
              inputMode="numeric"
            />
            {/* L'ERREUR SOUS LE CHAMP QU'ELLE CONCERNE, jamais un bandeau vague. */}
            {erreursChamp[code]
              ? (
                <p className="text-xs text-destructive" data-testid={`cal234-erreur-${code}`}>
                  {erreursChamp[code]}
                </p>
              )
              : null}
          </div>
        ))}
        {/* ACAL725 — l'électronique AU MODULE : inchangé / oui / non, posé avec la sélection. */}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-muted-foreground" htmlFor="cal234-optimiseur">Optimiseur</label>
          <select id="cal234-optimiseur" data-testid="cal234-champ-optimiseur" value={optimiseur} disabled={lectureSeule}
            onChange={(e) => setOptimiseur(e.target.value)}
            className="min-h-11 rounded border border-border bg-background px-2 text-sm">
            <option value="inchange">Inchangé</option>
            <option value="oui">Oui</option>
            <option value="non">Non</option>
          </select>
          {erreursChamp.optimiseur
            ? <p className="text-xs text-destructive" data-testid="cal234-erreur-optimiseur">{String(erreursChamp.optimiseur)}</p>
            : null}
        </div>
        {/* Reprise lot 22 — désactivé tant que rien n'est sélectionné : `aria-disabled` (le bouton reste focalisable et lu par
            un lecteur d'écran) ET la raison en toutes lettres à côté, reliée par `aria-describedby`. */}
        <Button type="button" onClick={affecterSelection} disabled={lectureSeule} data-testid="cal234-affecter"
          aria-disabled={selection.size === 0 ? 'true' : 'false'}
          aria-describedby={selection.size === 0 ? 'cal234-affecter-raison' : undefined}
          className={selection.size === 0 ? 'opacity-60' : undefined}>
          Affecter la sélection
        </Button>
        {selection.size === 0
          ? <p id="cal234-affecter-raison" className="text-sm text-muted-foreground" data-testid="cal234-affecter-raison">
            Sélectionnez d’abord un ou plusieurs panneaux
          </p>
          : null}
      </div>

      {aEquiper.length > 0
        ? (
          <section className="flex flex-wrap items-center gap-3" data-testid="acal647-proposition">
            <p className="text-sm" data-testid="acal647-phrase">
              {aEquiper.length === 1
                ? '1 module ombré pourrait recevoir un optimiseur'
                : `${aEquiper.length} modules ombrés pourraient recevoir un optimiseur`}
            </p>
            <Button type="button" className="min-h-11" onClick={equiper} disabled={lectureSeule}
              title={lectureSeule ? MOTIF_LECTURE_SEULE : undefined} data-testid="acal647-equiper">
              Les équiper
            </Button>
          </section>
        )
        : null}

      {/* ACAL631 — un CSV valide REMPLIT la proposition (rien n'est enregistré avant « Enregistrer »). */}
      <ZoneEcriture>
      <ImportAffectation
        calepinageId={id}
        lectureSeule={lectureSeule}
        onProposer={(lignes) => {
          setEditions((precedente) => new Map([...precedente, ...lignes.map((l) => [l.module, l])]))
          setEnregistre(null)
        }}
      />
      </ZoneEcriture>

      {/* LE VERDICT — RECOPIÉ du serveur, jamais reformulé. */}
      <section className="flex flex-col gap-1" data-testid="cal234-verdict">
        {!aProposition
          ? <p className="text-sm text-muted-foreground">Affectation automatique : aucune proposition manuelle en cours.</p>
          : null}
        {aProposition && verdictEnVol
          ? <p className="text-sm text-muted-foreground" data-testid="cal234-verdict-en-vol">Vérification en cours…</p>
          : null}
        {verdict
          ? (
            <p className="text-sm" data-testid="cal234-verdict-etat">
              Verdict du serveur :
              {' '}
              {etatLu?.libelle}
              {etatLu?.lecture === 'echec'
                ? (
                  <>
                    {' — '}
                    <Button type="button" variant="outline" data-testid="cal234-compte-reessayer"
                      onClick={() => setRelecture((n) => n + 1)}>
                      Réessayer
                    </Button>
                  </>
                )
                : null}
              {/* Reprise lot 22 — la relecture d'après l'enregistrement a échoué : le geste pour la refaire est ICI aussi (comme
                  la carte « Prêt à envoyer ? »), jamais une phrase sans issue. */}
              {etatLu?.lecture === 'non_relu'
                ? (
                  <>
                    {' — '}
                    <Button type="button" variant="outline" data-testid="cal234-compte-relire"
                      onClick={() => reessayerRelecture(id)}>
                      Réessayer la lecture
                    </Button>
                  </>
                )
                : null}
            </p>
          )
          : null}
        {/* ACAL619 — la tension de chaque chaîne affectée dans cette session, d'après `chaines[]` servi. */}
        {phrasesChaines(verdict?.chaines, new Set([...editions.values()].map((e) => e.chaine))).map((phrase) => (
          <p key={phrase} role="status" className="text-sm text-foreground" data-testid="acal619-bulle">{phrase}</p>
        ))}
        {bloquantsVus.map((motif) => (
          <p key={motif} className="text-sm text-destructive" data-testid="cal234-bloquant">{motif}</p>
        ))}
        {alertes.map((motif) => (
          <p key={motif} className="text-sm text-muted-foreground" data-testid="cal234-alerte">{motif}</p>
        ))}
        {/* TOUT refus serveur est rendu, y compris sous une clé que cet écran
            ne connaît pas (`entree_electrique`, `temperatures`, …) : un 400
            SILENCIEUX serait exactement le « non enregistré » générique que la
            règle fondateur du 08/09/2026 interdit. Les clés déjà rendues sous
            leur propre champ ne sont pas répétées ici. */}
        {Object.entries(erreursChamp)
          .filter(([code]) => !['chaine', 'mppt', 'onduleur', 'optimiseur', 'selection'].includes(code))
          .map(([code, message]) => (
            <AlerteEcriture
              key={code}
              signal={erreursChamp}
              className="text-sm text-destructive"
              data-testid={code === 'affectation_manuelle' ? 'cal234-erreur-affectation' : `cal234-erreur-${code}`}
            >
              {Array.isArray(message) ? message.join(' ') : String(message)}
            </AlerteEcriture>
          ))}
      </section>

      <AvisConflit conflits={conflits} onGarder={garder} onRecharger={recharger} lectureSeule={lectureSeule || ecritureEnCours} />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={enregistrer}
          disabled={lectureSeule || ecritureEnCours || !aProposition || bloquantsVus.length > 0}
          title={lectureSeule ? MOTIF_LECTURE_SEULE : undefined}
          data-testid="cal234-enregistrer"
        >
          Enregistrer l’affectation manuelle
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={relancerAuto}
          disabled={lectureSeule || ecritureEnCours}
          title={lectureSeule ? MOTIF_LECTURE_SEULE : undefined}
          data-testid="cal234-relancer-auto"
        >
          {armeAuto
            ? 'Confirmer : effacer l’affectation manuelle'
            : 'Relancer l’affectation automatique'}
        </Button>
        {armeAuto
          ? (
            <p className="text-sm text-destructive" data-testid="cal234-confirmation-auto">
              L’affectation faite à la main sera effacée. Confirmez pour continuer.
            </p>
          )
          : null}
        {enregistre
          ? <p className="text-sm text-muted-foreground" data-testid="cal234-enregistre">{enregistre}</p>
          : null}
      </div>

      <ul className="flex flex-wrap gap-3 text-xs" data-testid="cal234-legende">
        {legende.map((entree) => (
          <li key={entree.cle ?? 'non-affecte'} className="flex items-center gap-1">
            <span
              className="inline-block h-3 w-3 rounded"
              style={{ backgroundColor: entree.couleur }}
            />
            {entree.libelle}
            {' '}
            (
            {entree.nombre}
            )
          </li>
        ))}
      </ul>

      {/* CALX16 — LA CHAÎNE À REGARDER, ET CE QUE CE SIGNAL N'EST PAS.
          La légende le dit en toutes lettres : c'est un signal de CÂBLAGE
          (le courant d'une série est celui de son module le plus faible),
          pas une perte d'énergie — l'énergie de l'ombrage est publiée dans
          le diagramme de pertes, jamais ici. La méthode est RECOPIÉE du
          serveur : l'écran n'en reformule rien. */}
      {chaineFaible
        ? (
          <section
            className="flex flex-col gap-1 rounded border border-amber-500/60 p-3 text-xs"
            data-testid="calx16-chaine-faible"
          >
            <p className="font-medium">
              Chaîne la plus faible en ombrage :
              {' '}
              <span data-testid="calx16-chaine">
                {`chaîne ${chaineFaible.chaine_affichee ?? chaineFaible.chaine} (${chaineFaible.pan})`}
              </span>
            </p>
            <p className="text-muted-foreground" data-testid="calx16-module">
              {`Module le plus mal exposé : ${chaineFaible.module}`}
              {chaineFaible.acces_solaire === null
                || chaineFaible.acces_solaire === undefined
                ? ''
                : ` — accès solaire ${Math.round(chaineFaible.acces_solaire * 1000) / 10} %`}
            </p>
            <p className="text-muted-foreground" data-testid="calx16-methode">
              {chaineFaible.methode}
            </p>
            <p className="text-muted-foreground" data-testid="calx16-legende">
              Signal de câblage, pas une perte d’énergie : aucun kWh n’est
              retiré de la production à cause de ce repère. L’énergie de
              l’ombrage est publiée par le diagramme de pertes.
            </p>
          </section>
        )
        : null}
    </Card>
    </>
  )
}
