import { useCallback, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import {
  BellRing, Calendar, CalendarClock, Check, ChevronDown, Ellipsis, Flag, Folder, Link as LienIcone, Plus, X,
} from 'lucide-react'

import { frenchError } from '../../../lib/frenchError'
import {
  ajouterPoint, annulerGeste, classerErreur, creerProjet, lireTache, listerTousLesProjets, marquerEssentiel,
  modifierReglages, modifierTache, repeterRappel, retirerPoint, rouvrirTache,
  trancherTache,
} from '../../../api/tachesApi'
import {
  avecPointsEnAttente, cocherPoint, cocherTache, planifierOuEnfiler, pointsEnAttente,
} from '../horsligne/captureQueue'
import { cocherPointGarde, lireDetail, retenirDetail } from '../horsligne/cacheDetails'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '../../../ui/DropdownMenu'
import {
  apercu, cleBrouillonFiche, envoyerEnPartant, garderBrouillonFiche, lireBrouillonFiche, oublierBrouillonFiche, signalerEcrite,
  useApresCreation,
} from '../lib/fiche'
import { refusPerime, versionVue } from '../lib/versions'
import { demanderSerie } from '../lib/serie'
import { estEnLigne, useCompteTaches, useEnLigne } from '../lib/enLigne'
import { annoncer, proposerAnnuler } from '../lib/gestes'
import {
  ETATS_LIEN, aujourdhuiIso, ecartJours, echeanceTexte, heure, heureDuConflit, jourCourt, jourNomme,
  phraseAbandon, phraseCloseParErp, phraseRappel,
} from '../lib/textes'
import BandeauConflit from '../ui/BandeauConflit'
import FichePlus, { AttenteEnTete } from './FichePlus'
import Joindre from './Joindre'
import CaseRonde from '../ui/CaseRonde'
import Etoile from '../ui/Etoile'
import FeuilleACrans from '../ui/FeuilleACrans'
import SelecteurProjet from '../ui/SelecteurProjet'
import SelecteurQuand, { ajouterJours, dateComplete } from '../ui/SelecteurQuand'

/* ============================================================================
   TCH84 — Fiche d'une tâche (`?tache=<id>`, ouverte par un clic sur une ligne ou par un rappel).
   Champs visibles : Quand je la fais · Échéance · Projet · Priorité · ★ Essentielle · Notes ·
   Check-list ; pied : Reporter à {jour} · Fait (faite : Rouvrir). Le reste est dans « Plus »
   (TCH85). Source : textes.md « Fiche d'une tâche, Quand, Rappel » ; arbitrage A16-N8.
   Règles tenues ici :
     · chaque champ s'enregistre SEUL (PATCH `{champ, lock_version}`), la réponse remplace la tâche ; les
       écritures partent l'une après l'autre ; titre et notes s'enregistrent en continu (R2-044) ;
     · une erreur s'affiche SOUS le champ fautif (400) ; rien n'est corrigé d'office ;
     · CONFLIT (409 `conflit_version`, modifiée sur un autre appareil) : la saisie en cours reste à
       l'écran ; « Garder la mienne » la renvoie avec la version de l'autre, « Prendre l'autre »
       adopte la tâche de l'autre SANS vider ce qui est en cours de frappe ;
     · ouverte par un rappel envoyé : « Encore 10 min · Encore 1 h · Demain 9 h » en tête.
   Maquettes : ecran-fiche.html, rappel-ouvert.html, etat-conflit.html.
   ========================================================================== */

const CHAMP_DE_ERREUR = {
  jour_prevu: 'quand', heure_debut: 'quand', moment: 'quand', quelque_jour: 'quand',
  echeance: 'echeance', echeance_heure: 'echeance', titre: 'titre', notes: 'notes', priorite: 'priorite',
  projet_id: 'projet', essentielle: 'essentielle', essentielles: 'essentielle', libelle: 'checklist', etiquettes: 'etiquettes',
  // critique serveur n° 7 — la boucle de blocage sous « En attente de », une règle de répétition refusée sous « Répéter »
  en_attente_de: 'attente', relancer_le: 'attente', bloquee_par_id: 'attente', recurrence: 'repeter', estimation_minutes: 'duree',
  // R4 couture — le refus d'un rappel (jour hors bornes, heure illisible, plafond de 5 par tâche…) se dit sous le champ du rappel
  jour: 'rappel', heure: 'rappel', ancre: 'rappel', decalage_jours: 'rappel', rappel: 'rappel',
  lien: 'lien', // TT-76 C4 : fiche hors portée ou non liable
}
const SOUS_LE_CHAMP = { erreurSousLeChamp: true }
const PRIORITES = [['Haute', 3], ['Moyenne', 2], ['Basse', 1]] // ordre de textes.md §2.3 / §2.6 : Haute · Moyenne · Basse

/** `{champ: [messages]}` d'un 400 → `{ champDeLaFiche: premier message }` (le reste : `general`). */
const CLES_HORS_CHAMP = new Set(['error', 'code', 'detail'])

/** R2-042 — le message de format de date de l'API (« Date has wrong format. Use … YYYY-MM-DD. ») n'est jamais montré
 *  tel quel : il devient « Date incomplète. ». */
const MESSAGE_FORMAT_DATE = /YYYY|AAAA-MM-JJ|wrong format|format de date/i
const DATE_INCOMPLETE = 'Date incomplète.'
/** La fiche ouverte sans réseau : ce qu'on sait déjà reste lisible, la suite vient d'elle-même au retour. */
const SUITE_HORS_LIGNE = "Hors ligne : ses notes et sa check-list s'afficheront au retour du réseau."
const FICHE_HORS_LIGNE = "Hors ligne : cette tâche s'affichera au retour du réseau."

function erreursParChamp(champs) {
  const sortie = {}
  Object.entries(champs ?? {}).forEach(([cle, liste]) => {
    if (CLES_HORS_CHAMP.has(cle)) return // le 400 porte aussi `error` (et `code`) à la racine : jamais un champ
    const message = Array.isArray(liste) && typeof liste[0] === 'string' ? liste[0] : ''
    if (message) sortie[CHAMP_DE_ERREUR[cle] ?? 'general'] = MESSAGE_FORMAT_DATE.test(message) ? DATE_INCOMPLETE : message
  })
  return sortie
}

/** R2-042 — les raccourcis d'échéance, comme ceux de « Quand » : Demain · Vendredi (le prochain, jamais aujourd'hui) ·
 *  Fin de mois ; calculés en UTC à partir du jour de la fiche (jamais décalés par l'heure d'été). */
function raccourcisEcheance(aujourdhui) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(aujourdhui ?? ''))
  if (!m) return []
  const jour = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const versVendredi = ((5 - jour.getUTCDay() + 7) % 7) || 7
  const finDeMois = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString().split('T')[0]
  return [
    { cle: 'demain', titre: 'Demain', jour: ajouterJours(aujourdhui, 1) },
    { cle: 'vendredi', titre: 'Vendredi', jour: ajouterJours(aujourdhui, versVendredi) },
    { cle: 'mois', titre: 'Fin de mois', jour: finDeMois },
  ]
}

/** R2-042 — l'échéance : raccourcis + un champ date qui n'écrit qu'à la SORTIE (ou Entrée) et seulement une date
 *  entière — le champ rendait « 0002-11-27 » au 1er chiffre de l'année, envoyé au serveur (400, « YYYY-MM-DD »). */
function EditeurEcheance({ echeance, aujourdhui, onPoser, onIncomplete }) {
  const [frappe, setFrappe] = useState(null) // { pour: échéance reçue, valeur tapée }
  // R3-060 — la frappe aussi dans une ref : lue au démontage (fiche fermée par le retour arrière ou changée de tâche)
  const frappeRef = useRef(null)
  const valeur = frappe && frappe.pour === (echeance ?? '') ? frappe.valeur : echeance ?? ''
  const taper = (texte) => {
    frappeRef.current = { pour: echeance ?? '', valeur: texte }
    setFrappe(frappeRef.current)
  }
  const ecrire = () => {
    const f = frappeRef.current
    if (!f || f.pour !== (echeance ?? '') || f.valeur === (echeance ?? '')) return
    if (f.valeur && !dateComplete(f.valeur)) { onIncomplete(); return } // la frappe reste, à corriger
    frappeRef.current = null
    setFrappe(null)
    if (!f.valeur) return // champ vidé : « Aucune » retire l'échéance, un champ vide ne l'efface pas en silence
    onPoser(f.valeur)
  }
  const auDemontage = useRef(null)
  useEffect(() => {
    auDemontage.current = () => { if (dateComplete(frappeRef.current?.valeur)) ecrire() }
  })
  useEffect(() => () => auDemontage.current?.(), [])
  const raccourcis = raccourcisEcheance(aujourdhui)
  return (
    <>
      <div className="quand-tuiles" role="radiogroup" aria-label="Choisir l'échéance">
        {raccourcis.map((r) => (
          <button key={r.cle} type="button" role="radio" className="quand-tuile" aria-checked={echeance === r.jour} onClick={() => onPoser(r.jour)}>
            <b>{r.titre}</b>
            <span className="chiffres">{jourNomme(r.jour, aujourdhui)}</span>
          </button>
        ))}
        {echeance ? (
          <button type="button" role="radio" className="quand-tuile" aria-checked={false} onClick={() => onPoser(null)}>
            <b>Aucune</b>
          </button>
        ) : null}
      </div>
      <label className="champ-etiquette" htmlFor="fiche-echeance">
        <span>Choisir un jour</span>
        <input
          id="fiche-echeance"
          type="date"
          className="champ chiffres"
          aria-label="Échéance"
          value={valeur}
          onChange={(e) => taper(e.target.value)}
          onBlur={ecrire}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ecrire() } }}
        />
      </label>
    </>
  )
}

/** R2-044 — délai après la dernière frappe avant l'enregistrement continu (titre, notes). */
const DELAI_ENREGISTREMENT_MS = 1000
const CHAMPS_TEXTE = ['titre', 'notes']
/** R4-23 — dit à la réouverture d'une fiche dont la frappe n'avait pas pu partir (textes.md, Fiche). */
const NOTE_REPRISE = 'Note non enregistrée reprise'
const TITRE_REPRIS = 'Titre non enregistré repris'

/** Compte connecté, lu sans exiger un Provider (la fiche se monte aussi sans store dans les tests). */
function useCompte() {
  const contexte = useContext(ReactReduxContext)
  const user = contexte?.store?.getState?.()?.auth?.user
  return { societe: user?.active_company_id ?? user?.company_id ?? null, compte: user?.id ?? null }
}
const sansCle = (objet, cle) => Object.fromEntries(Object.entries(objet).filter(([k]) => k !== cle))

const majuscule = (texte) => (texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : texte)

const texteQuand = (t, aujourdhui) => {
  if (t.quelque_jour) return 'Plus tard'
  if (!t.jour_prevu) return 'Sans jour'
  const jour = majuscule(t.moment === 'soir' ? 'ce soir' : jourCourt(t.jour_prevu, aujourdhui))
  return t.heure_debut ? `${jour} · ${heure(t.heure_debut)}` : jour
}

/** La puce d'échéance (ecran-fiche.html « échéance mer. 25 ») : le jour nommé dès demain, sinon la phrase de la ligne. */
function texteEcheance(echeance, aujourdhui) {
  if (ecartJours(echeance, aujourdhui) === 1) return `échéance ${jourNomme(echeance, aujourdhui)}`
  return echeanceTexte(echeance, aujourdhui)?.texte ?? ''
}

const PRIORITE_NOMMEE = { 3: 'haute', 2: 'moyenne', 1: 'basse' }

function Erreur({ id, message }) {
  return message ? <p id={id} className="erreur-champ" role="alert">{message}</p> : null
}

/** Une puce de la fiche (ecran-fiche.html) : un toucher ouvre le champ dessous ; le nom du champ (« Quand je la
 *  fais », « Échéance »…) précède la valeur pour le lecteur d'écran ; son erreur est rattachée à la puce. */
function PuceChamp({ nom, valeur, vide = false, ouvert, onBasculer, idErreur, erreur, icone, couleur, children }) {
  return (
    <button
      type="button"
      className={vide ? 'puce vide' : 'puce'}
      data-p={couleur}
      aria-label={`${nom} : ${valeur}`}
      aria-expanded={ouvert}
      aria-describedby={erreur ? idErreur : undefined}
      onClick={onBasculer}
    >
      {icone}
      {children ?? <span className="chiffres">{valeur}</span>}
    </button>
  )
}

function CheckList({ tache, onChange, onErreur }) {
  const [nouveau, setNouveau] = useState('')
  const points = tache.elements_checklist ?? []
  const connus = useRef(new Map())
  const coupure = useRef(false) // T5 : le message affiché vient d'une coupure, le retour du réseau l'efface
  const reussi = () => { coupure.current = false; signalerEcrite(); onErreur('checklist', '') }
  const refuse = (err, message) => { coupure.current = !err?.response; onErreur('checklist', message) }
  useEffect(() => {
    const retour = () => { if (coupure.current) { coupure.current = false; onErreur('checklist', '') } }
    window.addEventListener('online', retour)
    return () => window.removeEventListener('online', retour)
  }, [onErreur])

  const ajouter = async () => {
    const libelle = nouveau.trim()
    if (!libelle) return
    try {
      const { data } = await ajouterPoint({ tache_id: tache.id, libelle })
      const element = data?.element ?? data
      onChange(element?.id ? [...points, element] : null)
      reussi()
      setNouveau('')
    } catch (err) {
      refuse(err, erreursParChamp(classerErreur(err).champs).checklist || frenchError(err))
    }
  }
  const basculer = async (point, fait) => {
    const poser = (valeur) => onChange((liste) => liste.map((p) => (p.id === point.id ? { ...p, fait: valeur } : p)))
    // l'état connu du serveur avant les gestes en cours sur ce point : c'est lui qu'un refus remet, jamais un geste refusé
    const suivi = connus.current.get(point.id) ?? { fait: Boolean(point.fait), enCours: 0 }
    suivi.enCours += 1
    connus.current.set(point.id, suivi)
    poser(fait)
    try {
      const { data } = await cocherPoint(tache, point, fait, points)
      suivi.fait = fait
      if (data?.enFile) onErreur('checklist', '')
      else reussi()
    } catch (err) {
      if (suivi.enCours === 1) poser(suivi.fait) // un geste plus récent attend encore : c'est lui que l'écran montre
      refuse(err, frenchError(err))
      throw err
    } finally {
      suivi.enCours -= 1
      if (suivi.enCours === 0) connus.current.delete(point.id)
    }
  }
  const retirer = async (point) => {
    onChange(points.filter((p) => p.id !== point.id))
    try {
      await retirerPoint(point.id)
      reussi()
    } catch (err) {
      onChange(points)
      refuse(err, frenchError(err))
    }
  }

  return (
    <ul className="points">
      {points.map((point) => (
        <li key={point.id} className={point.fait ? 'point-liste fait' : 'point-liste'}>
          <CaseRonde coche={Boolean(point.fait)} libelle={`${point.fait ? 'Rouvrir' : 'Fait'} : ${point.libelle}`} onBasculer={(suivant) => basculer(point, suivant)} />
          <span className="libelle">{point.libelle}</span>
          <button type="button" className="bouton-icone" aria-label={`Retirer le point : ${point.libelle}`} onClick={() => retirer(point)}>
            <X className="i i-16" aria-hidden="true" />
          </button>
        </li>
      ))}
      <li className="point-liste ajout">
        <Plus className="i i-16" aria-hidden="true" />
        <input
          type="text"
          className="champ-discret"
          aria-label="Ajouter un point"
          placeholder="Ajouter un point"
          value={nouveau}
          onChange={(e) => setNouveau(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }}
        />
      </li>
    </ul>
  )
}

/** TT-47 — l'objet lié, en haut de la fiche ; un lien illisible dit son état et n'ouvre rien. */
function Lien({ lien }) {
  if (!lien) return null
  const message = ETATS_LIEN[lien.etat]
  return (
    <p className="fiche-lien">
      <LienIcone className="i i-16" aria-hidden="true" />
      {message ? <span>{message}</span> : <a href={lien.url}>{`Lié à : ${lien.libelle}`}</a>}
    </p>
  )
}

/** Maquette rappel-ouvert — ce qui vient de sonner, dit et daté, et ses trois réponses sur une ligne. */
function RappelOuvert({ rappel, aujourdhui, onRepeter }) {
  const quand = rappel.jour && rappel.jour !== aujourdhui ? `${jourCourt(rappel.jour, aujourdhui)} ` : ''
  return (
    <div className="fiche-sonne" role="group" aria-label="Ce rappel vient de sonner">
      <p className="chiffres"><BellRing className="i i-16" aria-hidden="true" />{`Rappel · ${quand}${heure(rappel.heure)}`}</p>
      <div className="puces">
        <button type="button" className="puce" onClick={() => onRepeter(rappel, { dans_minutes: 10 }, 'Rappel dans 10 min')}>Encore 10 min</button>
        <button type="button" className="puce" onClick={() => onRepeter(rappel, { dans_minutes: 60 }, 'Rappel dans 1 h')}>Encore 1 h</button>
        <button type="button" className="puce" onClick={() => onRepeter(rappel, { jour: ajouterJours(aujourdhui, 1), heure: '09:00' }, 'Rappel demain à 09:00')}>Demain 9 h</button>
      </div>
    </div>
  )
}

/** R3-061 — une place réservée (même hauteur que le bloc qui arrive) : la lecture complète le remplace sans saut. */
function Squelette({ nom, lignes = 1 }) {
  return <div className="squelette" data-squelette={nom} aria-hidden="true" style={{ '--tch-squelette-lignes': lignes }} />
}

/** La lecture complète (`GET taches/{id}/`) porte la check-list détaillée ; l'aperçu d'une ligne (ITEM) ne l'a pas. */
const estComplete = (t) => Array.isArray(t?.elements_checklist)

/** R3-061 — une lecture lancée à l'ouverture qui revient APRÈS une écriture ne la défait pas (version plus ancienne). */
const garderLaPlusRecente = (lue) => (avant) => (
  estComplete(avant) && String(avant.id) === String(lue?.id) && (avant.lock_version ?? -1) > (lue?.lock_version ?? -1) ? avant : lue
)

/** TT-44 — le jour servi vaut tant que le départ du compte (aujourd'hui, ou le jour prévu s'il est après) ne change pas. */
const departReport = (jourPrevu, aujourdhui) => (jourPrevu && jourPrevu > aujourdhui ? jourPrevu : aujourdhui)

/** Le titre ENTIER, quelle que soit sa longueur : le champ grandit avec le texte. Entrée valide, jamais de retour à la ligne. */
function ChampTitre({ valeur, invalide, onTaper, onQuitter }) {
  const champ = useRef(null)
  useLayoutEffect(() => {
    const ajuster = () => {
      if (!champ.current) return
      champ.current.style.height = 'auto'
      champ.current.style.height = `${champ.current.scrollHeight}px`
    }
    ajuster()
    window.addEventListener('resize', ajuster)
    return () => window.removeEventListener('resize', ajuster)
  }, [valeur])
  return (
    <textarea
      ref={champ} rows={1} className="fiche-titre-champ" dir="auto" aria-label="Titre" aria-invalid={invalide || undefined}
      value={valeur} onChange={(e) => onTaper(e.target.value.replace(/[\r\n]+/g, ' '))} onBlur={onQuitter}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
    />
  )
}

/** PT-19 — la check-list gardée sur l'appareil, sans réseau : elle se coche (fondateur, 02/01/2027), rien ne s'y ajoute. */
function PointsGardes({ points, onBasculer }) {
  if (points.length === 0) return <p className="aide-champ">Aucun point.</p>
  return (
    <ul className="fiche-checklist" aria-label="Check-list">
      {points.map((p) => (
        <li key={p.id} className={p.fait ? 'point-liste fait' : 'point-liste'}>
          <CaseRonde coche={p.fait} libelle={`${p.fait ? 'Rouvrir' : 'Fait'} : ${p.libelle}`} onBasculer={(suivant) => onBasculer(p, suivant)} />
          <span className="libelle" dir="auto">{p.libelle}</span>
        </li>
      ))}
    </ul>
  )
}

export default function Fiche({ id, onFermer, aujourdhui = aujourdhuiIso(), section, focus }) {
  // R3-061 — la fiche s'ouvre sur l'aperçu de la ligne (titre, Quand, projet, priorité, ★, version) : lisible et
  // modifiable à la première image ; notes, check-list et « Plus » ont leur place réservée jusqu'à la lecture
  const [tache, setTache] = useState(() => apercu(id))
  const [chargement, setChargement] = useState(true)
  const [echec, setEchec] = useState('')
  const [erreurs, setErreurs] = useState({})
  const [saisie, setSaisie] = useState({})
  const [conflit, setConflit] = useState(null)
  const [avertissements, setAvertissements] = useState([])
  const [report, setReport] = useState(null) // { id, depart, jour } : « Reporter », tel que le serveur l'a servi
  const [ouvert, setOuvert] = useState('')
  const [projets, setProjets] = useState(null)
  const [questionTitres, setQuestionTitres] = useState(false)
  const [plusOuvert, setPlusOuvert] = useState(false)
  const [supprimerDemande, setSupprimerDemande] = useState(0)
  const courant = useRef(id)
  const enLigne = useEnLigne()
  const montee = useRef(true) // critique serveur n° 7 : la fiche peut-elle encore dire un refus sous son champ ?
  useEffect(() => { montee.current = true; return () => { montee.current = false } }, [])
  const { societe, compte } = useCompte()
  const { userId, societe: societeTaches } = useCompteTaches()
  const cleBrouillon = useRef(cleBrouillonFiche(societe, compte, id))
  useEffect(() => { cleBrouillon.current = cleBrouillonFiche(societe, compte, id) })
  // R2-050 — au bureau, le panneau reste ouvert quand on touche une autre ligne : la fiche change de tâche sans se
  // refermer. Rien de la précédente ne survit (saisie, erreurs, conflit, volets ouverts) — on repart de la lecture.
  const [fichePour, setFichePour] = useState(id)
  if (fichePour !== id) {
    setFichePour(id)
    setTache(apercu(id)); setChargement(true); setEchec(''); setErreurs({}); setSaisie({}); setConflit(null)
    setAvertissements([]); setOuvert(''); setQuestionTitres(false); setPlusOuvert(false); setSupprimerDemande(0)
  }

  // lecture (et relecture après un « Annuler ») : la réponse n'est gardée que pour la fiche encore ouverte
  const charger = useCallback(() => Promise.all([lireTache(id), pointsEnAttente()])
    .then(([r, attente]) => {
      if (courant.current !== id) return
      // un point coché sans réseau et pas encore arrivé reste coché à l'écran
      setTache(garderLaPlusRecente(estComplete(r.data)
        ? { ...r.data, elements_checklist: avecPointsEnAttente(r.data.elements_checklist, attente) } : r.data)); setEchec('')
      setReport({ id, depart: departReport(r.data?.jour_prevu, aujourdhui), jour: r.data?.prochain_jour_ouvre ?? null })
    })
    .catch((err) => { if (courant.current === id) setEchec(classerErreur(err).code === 'introuvable' ? 'Introuvable.' : frenchError(err)) })
    .finally(() => { if (courant.current === id) setChargement(false) }), [id, aujourdhui])

  useEffect(() => { courant.current = id; charger() }, [id, charger])
  // la file vient d'être rejouée : la fiche ouverte montre ce que le serveur a (un point retiré ailleurs disparaît)
  useApresCreation(useCallback((detail) => { if (detail.rejeu) charger() }, [charger]))
  // TT-44 — le jour prévu a changé au-delà d'aujourd'hui : le jour servi ne vaut plus, on relit (jamais recalculé ici)
  const depart = departReport(tache?.jour_prevu, aujourdhui)
  const jourPerime = !!tache && report?.id === id && report.depart !== depart
  useEffect(() => { if (jourPerime) charger() }, [jourPerime, depart, charger])
  const jourReport = report?.id === id && !jourPerime ? report.jour : null
  // R2-040 — la fiche fermée (croix, Échap, retour arrière), l'écran se relit une dernière fois
  useEffect(() => () => signalerEcrite(), [])

  // R2-021b / R2-025b — ouverte pour un geste précis (`useOuvrirFiche()(id, { section, focus })`, lu dans l'adresse
  // ou passé en prop) : « Découper en sous-tâches » déplie « Plus » et y met le curseur ; `titre` le met dans le titre ; `heure`
  // ouvre Quand sur le champ Heure. Une seule fois par tâche, dès qu'elle est lue.
  const racineFiche = useRef(null)
  const curseurPose = useRef(null) // l'identifiant dont la demande a déjà été servie
  const [demande, setDemande] = useState(null) // { pour: id, cible: 'decouper' | 'titre' | 'heure' | null }
  if (tache && String(tache.id) === String(id) && demande?.pour !== id) {
    const adresse = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
    const voulue = section ?? adresse?.get('section')
    const curseur = focus ?? adresse?.get('focus')
    const cible = voulue === 'decouper' ? 'decouper' : ['titre', 'heure'].includes(curseur) ? curseur : null
    setDemande({ pour: id, cible })
    if (cible === 'decouper') setPlusOuvert(true)
    if (cible === 'heure') setOuvert('quand')
  }
  useEffect(() => {
    if (!demande?.cible || curseurPose.current === demande.pour) return
    const cibles = { decouper: 'input[aria-label="Découper en sous-tâches"]', titre: '.fiche-titre-champ', heure: 'input[aria-label="Heure"]' }
    const champ = racineFiche.current?.querySelector(cibles[demande.cible])
    if (!champ) return
    curseurPose.current = demande.pour
    champ.focus()
    champ.scrollIntoView?.({ block: 'center' })
  })

  const erreur = useCallback((champ, message) => setErreurs((e) => ({ ...e, [champ]: message })), [])

  const appliquer = useCallback((data) => {
    setTache(data?.tache ?? data)
    setAvertissements(data?.avertissements ?? [])
    if (data?.question_titres) setQuestionTitres(true)
    return data?.geste_id ?? null
  }, [])

  // R2-044 — les écritures partent L'UNE APRÈS L'AUTRE, chacune avec la `lock_version` rendue par la précédente :
  // l'enregistrement continu des notes (une écriture par pause de frappe) ne se heurte plus à son propre verrou (409).
  const verrou = useRef(null)
  const file = useRef(Promise.resolve())
  useEffect(() => { if (tache) verrou.current = tache.lock_version }, [tache])
  const minuteurs = useRef({}) // champ → minuteur d'enregistrement continu
  const saisieRef = useRef(saisie)
  const tacheRef = useRef(tache)
  const conflitRef = useRef(conflit)
  useEffect(() => { saisieRef.current = saisie; tacheRef.current = tache; conflitRef.current = conflit })

  /** Un enregistrement : `appel(lock_version)` ; 400 → sous le champ, 409 → bandeau, la saisie reste. */
  const enVol = useRef(0) // R4-23 — écritures en cours (un envoi en partant ne part pas par-dessus : même verrou)
  const ecrire = useCallback((appel, champ, lock, relire = false) => {
    const tour = file.current.then(async () => {
      enVol.current += 1
      try {
        const { data } = await appel(lock ?? verrou.current)
        const ecrite = data?.tache ?? (data?.id ? data : null)
        if (ecrite?.lock_version != null) verrou.current = ecrite.lock_version
        // R4-23 — le serveur a le texte de ce champ : un brouillon gardé en partant n'a plus rien à reprendre
        if (CHAMPS_TEXTE.includes(champ)) oublierBrouillonFiche(cleBrouillon.current, [champ])
        erreur(champ, '')
        setConflit(null)
        // R2-040 — l'écran sous la fiche (Aujourd'hui, Agenda, Projet…) se relit : la ligne suit ce qu'on vient de faire
        if (!data?.enFile) signalerEcrite(ecrite) // TT-58 : rien à relire sans réseau
        if (relire) { await charger(); return { data, geste: data?.geste_id ?? null } }
        return { data, geste: appliquer(data) }
      } catch (err) {
        const classee = classerErreur(err)
        if (classee.code === 'conflit_version') {
          setConflit({ appel, champ, lock: classee.lockVersion, actuel: classee.actuel })
        } else if (classee.code === 'validation') {
          // un refus sans message lisible au premier niveau (`{recurrence: {frequence: […]}}`) se dit sous le champ du geste
          const parChamp = erreursParChamp(classee.champs)
          const repli = Object.keys(parChamp).length === 0 ? frenchError(err) : undefined
          setErreurs((e) => ({ ...e, ...parChamp, [champ]: parChamp[champ] ?? repli ?? e[champ] }))
        } else {
          const perime = refusPerime(err) // CONC — close ou supprimée ailleurs : dit ici, et tout se relit
          // sans réseau, un geste qui n'a pas de file le dit comme partout ; un texte tapé, lui, reste dans son champ
          const grise = !estEnLigne() && !err?.response && !CHAMPS_TEXTE.includes(champ)
          erreur(champ, perime ?? (grise ? 'Possible une fois connecté' : frenchError(err)))
          if (perime) { signalerEcrite(); if (classee.statut !== 404) await charger() }
        }
        return null
      } finally {
        enVol.current -= 1
      }
    })
    file.current = tour
    return tour
  }, [erreur, appliquer, charger])

  const toastDe = (message, geste) => ({
    message,
    onAnnuler: geste ? async () => { await annulerGeste(geste); setAvertissements([]); signalerEcrite(); await charger() } : undefined,
  })
  const annulable = (message, geste) => proposerAnnuler(toastDe(message, geste))

  // Critique serveur n° 7 — un refus au champ (400, ou 409 d'ÉTAT : heure sans échéance, sous-tâche non déplaçable, boucle
  // de blocage) se dit SOUS son champ de la fiche, sans toast par-dessus ; une écriture partie au démontage (la fiche
  // n'est plus là pour le dire) garde le toast du pont
  const patcher = (corps, champ) => ecrire((lock) => modifierTache(id, { ...corps, lock_version: lock },
    ...(montee.current ? [SOUS_LE_CHAMP] : [])), champ)

  const garderLaMienne = async () => {
    const { appel, champ, lock } = conflit
    // un texte en cours (notes, titre) : c'est la frappe d'AUJOURD'HUI qui part, pas celle d'avant le conflit
    if (CHAMPS_TEXTE.includes(champ) && saisieRef.current[champ] !== undefined) { await enregistrerTexte(champ, lock); return }
    await ecrire(appel, champ, lock ?? verrou.current)
  }
  const prendreLautre = () => {
    if (conflit.actuel) setTache(conflit.actuel)
    setConflit(null)
  }

  const planifier = async (quand) => {
    const avant = tache
    const r = await ecrire((lock) => planifierOuEnfiler({ ...tache, id }, quand, lock, aujourdhui), 'quand')
    if (!r || r.data?.enFile) return
    const toast = toastDe(quand.quelque_jour ? 'Plus tard' : `Prévue ${jourCourt(quand.jour_prevu, aujourdhui) || 'sans jour'}`, r.geste)
    if (!demanderSerie({ tache: r.data?.tache, avant, toast, apres: appliquer })) proposerAnnuler(toast)
  }
  const reporter = async (jour) => {
    const quand = { jour_prevu: jour, moment: '', quelque_jour: false }
    const r = await ecrire((lock) => planifierOuEnfiler({ ...tache, id }, quand, lock, aujourdhui), 'quand')
    if (r && !r.data?.enFile) annulable(`Reportée à ${jourNomme(jour, aujourdhui)}`, r.geste)
  }
  const terminer = async () => {
    const r = await ecrire(() => cocherTache({ ...tache, id }), 'general')
    if (!r || r.data?.enFile) return
    const suivante = r.data?.suivante?.jour_prevu
    annulable(suivante ? `Faite · prochaine ${jourCourt(suivante, aujourdhui)}` : 'Faite', r.geste)
  }
  const rouvrir = async () => { await ecrire(() => rouvrirTache(id), 'general') }
  // ⋯ de l'en-tête (textes.md §2.4 « Pied » : Abandonner · Supprimer) — les MÊMES gestes que dans « Plus »
  const abandonner = async () => {
    const r = await ecrire((lock) => trancherTache(id, { choix: 'abandonner', ...versionVue({ lock_version: lock }) }), 'general', undefined, true)
    if (r) { annulable('Abandonnée', r.data?.geste_id); onFermer?.() }
  }
  const demanderSuppression = () => { setPlusOuvert(true); setSupprimerDemande((n) => n + 1) }
  const basculer = (champ) => setOuvert((o) => (o === champ ? '' : champ))
  // R4-24 — « Poser le jour » (rappel d'une tâche sans jour) : « Quand je la fais » s'ouvre, et la fiche y remonte
  const poserLeJour = () => {
    setOuvert('quand')
    racineFiche.current?.querySelector('.fiche-champs')?.scrollIntoView?.({ block: 'start' })
  }
  const essentielle = async (suivant) => {
    await ecrire(() => marquerEssentiel({ tache_id: tache.id, essentielle: suivant }), 'essentielle')
  }
  const choisirProjet = (projetId) => { setOuvert(''); patcher({ projet_id: projetId }, 'projet') }
  const nouveauProjet = async (nom) => {
    try {
      const { data } = await creerProjet({ nom }, { erreurSousLeChamp: true })
      const cree = data?.projet ?? data // POST projets/ rend `projet_ecrit` : { projet, deplacees, … }
      setProjets((liste) => (liste ? [...liste, cree] : liste))
      choisirProjet(cree.id)
    } catch (err) {
      erreur('projet', erreursParChamp(classerErreur(err).champs).projet || classerErreur(err).champs?.nom?.[0] || frenchError(err))
    }
  }
  const ouvrirProjet = () => {
    setOuvert((o) => (o === 'projet' ? '' : 'projet'))
    if (!projets) listerTousLesProjets().then(setProjets).catch((err) => erreur('projet', frenchError(err)))
  }
  const repeter = async (rappel, corps, message) => {
    try {
      const { data } = await repeterRappel(rappel.id, corps)
      signalerEcrite()
      annulable(message, data?.geste_id)
      await charger()
    } catch (err) {
      erreur('general', frenchError(err))
    }
  }
  const repondreTitres = async (oui) => {
    setQuestionTitres(false)
    try { await modifierReglages({ titres_notifications: oui }) } catch (err) { erreur('general', frenchError(err)) }
  }

  const closeParErp = phraseCloseParErp(tache?.clos_par_erp)
  const fait = tache?.statut === 'fait' || Boolean(closeParErp) // TT-74 : fermée par l'ERP, elle se rouvre
  const abandonnee = tache?.statut === 'annule' && !closeParErp
  // le DERNIER qui a sonné : celui de la veille ne se présente pas à la place de celui de ce matin
  const instant = (r) => `${r.jour} ${r.heure}`
  const rappelEnvoye = (tache?.rappels ?? []).filter((r) => r.statut === 'envoye').sort((a, b) => instant(b).localeCompare(instant(a)))[0]
  const rappelPose = phraseRappel(tache?.rappels, aujourdhui)
  const titre = saisie.titre ?? tache?.titre ?? ''
  const notes = saisie.notes ?? tache?.notes ?? ''
  const complete = estComplete(tache)
  // PT-19 — la fiche lue garde ses notes et sa check-list sur l'appareil ; sans réseau, elle les montre
  useEffect(() => { if (complete) retenirDetail(userId, societeTaches, tache) }, [complete, tache, userId, societeTaches])
  const [, relireGarde] = useReducer((n) => n + 1, 0)
  const garde = complete || (enLigne && (!echec || echec === 'Introuvable.')) ? null : lireDetail(userId, societeTaches, id)
  const points = (complete ? tache.elements_checklist : garde?.points) ?? []
  const basculerGarde = async (point, fait) => {
    await cocherPoint(tache, point, fait, garde.points)
    cocherPointGarde(userId, societeTaches, tache.id, point.id, fait)
    relireGarde()
  }
  // ouverte sans réseau, la fiche se lit d'elle-même à son retour
  useEffect(() => { if (enLigne && echec && !complete) charger() }, [enLigne]) // eslint-disable-line react-hooks/exhaustive-deps -- au retour du réseau seulement

  /** Envoie le texte en cours d'un champ (titre, notes). La frappe reste à l'écran tant qu'elle est plus récente que
   *  ce qui est parti : on ne retire la saisie que si elle n'a pas bougé pendant l'envoi. */
  const enregistrerTexte = (champ, lock) => {
    clearTimeout(minuteurs.current[champ])
    delete minuteurs.current[champ]
    const valeur = saisieRef.current[champ]
    const garderSiInchangee = (s) => (s[champ] === valeur ? sansCle(s, champ) : s)
    if (valeur === undefined || valeur === tacheRef.current?.[champ]) { setSaisie(garderSiInchangee); return Promise.resolve(null) }
    return ecrire((l) => modifierTache(id, { [champ]: valeur, lock_version: l }), champ, lock)
      .then((r) => { if (r) setSaisie(garderSiInchangee); return r })
  }
  const enregistrerRef = useRef(enregistrerTexte)
  useEffect(() => { enregistrerRef.current = enregistrerTexte })

  // R2-044 — enregistrement CONTINU : ~1 s après la dernière frappe (et à la sortie du champ), plus quand la page passe
  // en arrière-plan ou se ferme (iOS tue l'appli sans « blur ») ; jamais pendant un conflit (la personne choisit).
  const taper = (champ, valeur) => {
    saisieRef.current = { ...saisieRef.current, [champ]: valeur }
    setSaisie((s) => ({ ...s, [champ]: valeur }))
    clearTimeout(minuteurs.current[champ])
    if (champ === 'titre' && !valeur.trim()) { delete minuteurs.current[champ]; return } // un titre vidé se retape
    minuteurs.current[champ] = setTimeout(() => {
      delete minuteurs.current[champ]
      if (!conflitRef.current) enregistrerRef.current(champ)
    }, DELAI_ENREGISTREMENT_MS)
  }
  /** R4-23 — la page s'en va (rechargement, retour arrière, appli fermée) ou passe en arrière-plan (iOS la tue sans
   *  prévenir) : la frappe pas encore partie (titre, notes) est gardée en brouillon local PUIS envoyée en UN `fetch`
   *  keepalive avec le verrou courant — l'appel ordinaire (axios) serait coupé avec la page. Une écriture déjà en vol
   *  (même verrou : un 409 de soi-même) ou un conflit en attente : le brouillon seul, repris à la réouverture. La page
   *  revenue, la réponse rend le verrou ; les écritures suivantes l'attendent (file). */
  const partirEnPartant = () => {
    const t = tacheRef.current
    const s = saisieRef.current
    if (!t || String(t.id) !== String(id)) return
    const champs = CHAMPS_TEXTE.filter((c) => s[c] !== undefined && s[c] !== (t[c] ?? '') && !(c === 'titre' && !s[c].trim()))
    if (champs.length === 0) return
    champs.forEach((c) => { clearTimeout(minuteurs.current[c]); delete minuteurs.current[c] })
    const corps = Object.fromEntries(champs.map((c) => [c, s[c]]))
    garderBrouillonFiche(cleBrouillon.current, corps)
    if (enVol.current > 0 || conflitRef.current) return
    const cle = cleBrouillon.current
    enVol.current += 1
    const envoi = envoyerEnPartant(id, { ...corps, lock_version: verrou.current })
    const tour = file.current.then(() => envoi).then(async (reponse) => {
      if (!reponse?.ok) return null // refusé (session, conflit) : le brouillon reste, repris à la réouverture
      const data = await reponse.json()
      const rendue = data?.tache ?? data
      oublierBrouillonFiche(cle, champs)
      signalerEcrite(rendue)
      if (courant.current !== id) return null
      if (rendue?.lock_version != null) verrou.current = rendue.lock_version
      if (rendue?.id != null) setTache(rendue)
      setSaisie((x) => champs.reduce((acc, c) => (acc[c] === corps[c] ? sansCle(acc, c) : acc), x))
      return null
    }, () => null) // aucun envoi possible (hors ligne, page partie) : le brouillon est là
      .finally(() => { enVol.current -= 1 })
    file.current = tour
  }
  const partirRef = useRef(partirEnPartant)
  useEffect(() => { partirRef.current = partirEnPartant })
  useEffect(() => {
    const partir = () => partirRef.current()
    const surVisibilite = () => { if (document.visibilityState === 'hidden') partir() }
    window.addEventListener('pagehide', partir)
    document.addEventListener('visibilitychange', surVisibilite)
    return () => {
      window.removeEventListener('pagehide', partir)
      document.removeEventListener('visibilitychange', surVisibilite)
    }
  }, [])
  // R4-23 — rouverte après une page partie trop tôt : le brouillon que le serveur n'a pas reçu revient dans son champ,
  // est DIT, et repart (enregistrement continu) ; celui que le serveur a déjà s'efface sans un mot. Une fois par tâche,
  // sur la lecture complète (jamais sur l'aperçu de la ligne, qui ne porte pas les notes).
  const repriseFaite = useRef(null)
  useEffect(() => {
    if (!complete || String(tache.id) !== String(id) || repriseFaite.current === id) return
    repriseFaite.current = id
    const brouillon = lireBrouillonFiche(cleBrouillon.current)
    if (!brouillon) return
    const repris = Object.keys(brouillon).filter((c) => brouillon[c] !== (tache[c] ?? '') && !(c === 'titre' && !brouillon[c].trim()))
    const deja = Object.keys(brouillon).filter((c) => !repris.includes(c))
    if (deja.length > 0) oublierBrouillonFiche(cleBrouillon.current, deja)
    if (repris.length === 0) return
    repris.forEach((c) => taper(c, brouillon[c]))
    proposerAnnuler({ message: repris.includes('notes') ? NOTE_REPRISE : TITRE_REPRIS })
  })
  // fiche fermée ou changée de tâche avec une frappe pas encore partie : elle part quand même, pour CETTE tâche
  useEffect(() => () => {
    const champs = Object.keys(minuteurs.current)
    champs.forEach((champ) => clearTimeout(minuteurs.current[champ]))
    minuteurs.current = {}
    const t = tacheRef.current
    const s = saisieRef.current
    const aEnvoyer = champs.filter((champ) => t && s[champ] !== undefined && s[champ] !== t[champ])
    if (aEnvoyer.length === 0) return
    const lockDepart = verrou.current
    // R3-060 — dans la FILE des écritures : une heure ou une échéance tapées, envoyées au même démontage, partent après
    // avec le verrou rendu (jamais deux écritures concurrentes sur le même `lock_version` : un 409 de soi-même)
    const suite = aEnvoyer.reduce((chaine, champ) => chaine
      .then((lock) => modifierTache(id, { [champ]: s[champ], lock_version: lock }))
      .then(({ data }) => {
        const rendue = data?.tache ?? data
        signalerEcrite(rendue)
        // la fiche a pu passer à une autre tâche (panneau du bureau) : son verrou n'est pas celui-ci
        if (rendue?.lock_version != null && courant.current === id) verrou.current = rendue.lock_version
        return rendue?.lock_version
      }), file.current.then(() => (courant.current === id ? verrou.current : lockDepart)))
      .catch((err) => annoncer(`Modification non enregistrée : ${frenchError(err)}`))
    file.current = suite
  }, [id])

  return (
    <div ref={racineFiche} data-fiche={id} className="fiche">
      {/* R2-050 — la ligne de la tâche ouverte est surlignée dans la liste restée visible (ecran-fiche.html
          « ligne selectionnee ») ; règle limitée à `.tch`, l'identifiant passé par Number (jamais du texte libre) */}
      {Number.isFinite(Number(id)) ? (
        <style>{`.tch [data-ligne="tache:${Number(id)}"] > .ligne { background: var(--tch-selection); }`}</style>
      ) : null}
      {/* la fiche vit dans l'adresse (`?tache=`) : le retour arrière la ferme déjà, pas d'entrée d'historique en plus */}
      <FeuilleACrans ouverte onFermer={onFermer} titre={tache?.titre ?? "Fiche d'une tâche"} cranInitial="85" historique={false} variante="panneau">
        {/* R3-061 — sans aperçu (lien direct, rappel) : la fiche a déjà sa forme ; jamais une petite feuille qui saute */}
        {chargement && !tache && !echec ? (
          <div className="fiche-corps">
            <p className="sr" role="status">Chargement de la tâche</p>
            <Squelette nom="titre" />
            <Squelette nom="puces" />
            <div className="fiche-section"><Squelette nom="notes" /></div>
            <div className="fiche-section"><Squelette nom="checklist" lignes={2} /></div>
          </div>
        ) : null}
        {echec && !complete ? (enLigne
          ? <p className="erreur-champ" role="alert">{echec}</p>
          : <p className="apercu-note" role="status">{!tache ? FICHE_HORS_LIGNE : garde ? `Hors ligne : notes et check-list lues ${garde.jour === aujourdhui ? '' : `${jourCourt(garde.jour, aujourdhui)} `}à ${garde.heure}.` : SUITE_HORS_LIGNE}</p>) : null}
        {tache ? (
          <div className="fiche-corps">
            {conflit ? <BandeauConflit heure={heureDuConflit(conflit.actuel)} onGarder={garderLaMienne} onPrendre={prendreLautre} /> : null}
            {rappelEnvoye && ['a_faire', 'en_attente'].includes(tache.statut) ? <RappelOuvert rappel={rappelEnvoye} aujourdhui={aujourdhui} onRepeter={repeter} /> : null}
            {questionTitres ? (
              <div className="fiche-question" role="group" aria-label="Question sur l'écran verrouillé">
                <p>Montrer le titre sur l'écran verrouillé ?</p>
                <div className="carte-actions">
                  <button type="button" className="bouton second" onClick={() => repondreTitres(true)}>Oui</button>
                  <button type="button" className="bouton second" onClick={() => repondreTitres(false)}>Non</button>
                </div>
                <p className="aide-champ">Sans réponse, l'écran verrouillé n'affiche que des nombres.</p>
              </div>
            ) : null}

            {/* UN seul titre : celui de la fiche, en grand (la barre de la feuille n'en répète aucun, saisie.css) */}
            <ChampTitre valeur={titre} invalide={Boolean(erreurs.titre)} onTaper={(texte) => taper('titre', texte)}
              onQuitter={() => enregistrerTexte('titre')} />
            <Erreur message={erreurs.titre} />
            <Lien lien={tache.lien} />
            <AttenteEnTete tache={tache} aujourdhui={aujourdhui} ecrire={ecrire} annulable={annulable} />
            {tache.lien && <Joindre lien={tache.lien} />}

            {/* Quand je la fais · Échéance · Projet · Priorité : des PUCES (ecran-fiche.html) ; un toucher ouvre le champ dessous */}
            <div className="puces fiche-champs">
              <PuceChamp
                nom="Quand je la fais"
                valeur={texteQuand(tache, aujourdhui)}
                ouvert={ouvert === 'quand'}
                onBasculer={() => basculer('quand')}
                idErreur="fiche-err-quand"
                erreur={erreurs.quand}
                icone={<Calendar className="i i-16" aria-hidden="true" />}
              />
              <PuceChamp
                nom="Échéance"
                valeur={tache.echeance ? texteEcheance(tache.echeance, aujourdhui).replace(/^échéance /, '') : 'aucune'}
                vide={!tache.echeance}
                ouvert={ouvert === 'echeance'}
                onBasculer={() => basculer('echeance')}
                idErreur="fiche-err-echeance"
                erreur={erreurs.echeance}
                icone={<CalendarClock className="i i-16" aria-hidden="true" />}
              >
                <span className="chiffres">{tache.echeance ? texteEcheance(tache.echeance, aujourdhui) : 'Échéance'}</span>
              </PuceChamp>
              <PuceChamp
                nom="Projet"
                valeur={tache.projet ? tache.projet.nom : 'Sans projet'}
                vide={!tache.projet}
                couleur={tache.projet?.couleur}
                ouvert={ouvert === 'projet'}
                onBasculer={ouvrirProjet}
                idErreur="fiche-err-projet"
                erreur={erreurs.projet}
                icone={tache.projet ? <i className="point" aria-hidden="true" /> : <Folder className="i i-16" aria-hidden="true" />}
              >
                <span className="projet-nom">{tache.projet ? tache.projet.nom : 'Sans projet'}</span>
              </PuceChamp>
              <PuceChamp
                nom="Priorité"
                valeur={PRIORITE_NOMMEE[tache.priorite] ?? 'aucune'}
                vide={!PRIORITE_NOMMEE[tache.priorite]}
                ouvert={ouvert === 'priorite'}
                onBasculer={() => basculer('priorite')}
                idErreur="fiche-err-priorite"
                erreur={erreurs.priorite}
                icone={<Flag className="i i-16" aria-hidden="true" />}
              >
                <span>{PRIORITE_NOMMEE[tache.priorite] ? `Priorité ${PRIORITE_NOMMEE[tache.priorite]}` : 'Priorité'}</span>
              </PuceChamp>
            </div>

            {ouvert === 'quand' ? (
              <div className="fiche-editeur">
                <SelecteurQuand
                  valeur={{ jour_prevu: tache.jour_prevu, moment: tache.moment, heure_debut: tache.heure_debut, quelque_jour: tache.quelque_jour }}
                  aujourdhui={aujourdhui}
                  reporterA={jourReport}
                  onChoisir={planifier}
                />
              </div>
            ) : null}
            {closeParErp ? <p className="apercu-note">{closeParErp}</p> : null}
            {abandonnee ? <p className="apercu-note">{phraseAbandon(tache.annule_le, aujourdhui)}</p> : null}
            <Erreur id="fiche-err-quand" message={erreurs.quand} />
            {avertissements.map((a) => <p key={a.code} className="apercu-note">{a.message}</p>)}

            {ouvert === 'echeance' ? (
              <div className="fiche-editeur">
                <EditeurEcheance
                  echeance={tache.echeance}
                  aujourdhui={aujourdhui}
                  onPoser={(jour) => { erreur('echeance', ''); patcher({ echeance: jour }, 'echeance') }}
                  onIncomplete={() => erreur('echeance', DATE_INCOMPLETE)}
                />
              </div>
            ) : null}
            <Erreur id="fiche-err-echeance" message={erreurs.echeance} />

            {ouvert === 'projet' ? (
              <div className="fiche-editeur">
                <SelecteurProjet projets={projets ?? []} valeur={tache.projet?.id ?? null} sansProjet onChoisir={choisirProjet} onNouveau={nouveauProjet} />
              </div>
            ) : null}
            <Erreur id="fiche-err-projet" message={erreurs.projet} />

            {ouvert === 'priorite' ? (
              <div className="fiche-editeur">
                <div className="segmente" role="radiogroup" aria-label="Priorité">
                  {PRIORITES.map(([libelle, niveau]) => (
                    <button
                      key={niveau}
                      type="button"
                      role="radio"
                      aria-checked={tache.priorite === niveau}
                      onClick={() => patcher({ priorite: tache.priorite === niveau ? 0 : niveau }, 'priorite')}
                    >
                      {libelle}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <Erreur id="fiche-err-priorite" message={erreurs.priorite} />
            <Erreur message={erreurs.essentielle} />

            <div className="fiche-section">
              <label className="fiche-label" htmlFor="fiche-notes">Notes</label>
              {/* R3-061 — l'aperçu n'a pas les notes : leur place est gardée, jamais un champ vide qu'on écraserait */}
              {complete ? <textarea
                id="fiche-notes"
                className="saisie-champ fiche-notes"
                dir="auto"
                // R2-045 — une invite, un nom lu, et une seule ligne quand c'est vide (le champ grandit avec le texte)
                placeholder="Ajouter une note…"
                aria-label="Notes"
                rows={Math.min(Math.max(notes.split('\n').length, 1), 12)}
                aria-invalid={erreurs.notes ? true : undefined}
                value={notes}
                onChange={(e) => taper('notes', e.target.value)}
                onBlur={() => enregistrerTexte('notes')}
              /> : garde ? <p className="fiche-note-lue" dir="auto">{garde.notes || 'Aucune note.'}</p> : <Squelette nom="notes" />}
              <Erreur message={erreurs.notes} />
            </div>

            <div className="fiche-section">
              <p className="fiche-label">
                <span>Check-list</span>
                {(complete || garde) && points.length > 0 ? <span className="compte chiffres">{`${points.filter((p) => p.fait).length}/${points.length}`}</span> : null}
                {!complete && !garde && tache.checklist?.total > 0 ? <span className="compte chiffres">{`${tache.checklist.faits}/${tache.checklist.total}`}</span> : null}
              </p>
              {complete ? (
                <CheckList
                  key={tache.id}
                  tache={tache}
                  onChange={(liste) => (liste
                    ? setTache((t) => ({ ...t, elements_checklist: typeof liste === 'function' ? liste(t.elements_checklist ?? []) : liste })) : charger())}
                  onErreur={erreur}
                />
              ) : garde ? <PointsGardes points={points} onBasculer={basculerGarde} /> : <Squelette nom="checklist" lignes={(tache.checklist?.total ?? 0) + 1} />}
              <Erreur message={erreurs.checklist} />
            </div>

            {/* « Plus » en gras, son indice et son chevron (ecran-fiche.html) ; le nom lu reste « Plus » */}
            <button type="button" className="fiche-plus-bouton" aria-expanded={plusOuvert} aria-describedby={rappelPose ? `rappel-${id}` : undefined} onClick={() => setPlusOuvert((v) => !v)}>
              Plus
              <span id={`rappel-${id}`} className="indice" aria-hidden="true">{rappelPose || 'Répéter, durée, étiquettes, en attente de…'}</span>
              <ChevronDown className="i i-16" aria-hidden="true" />
            </button>
            {plusOuvert && !complete ? <Squelette nom="plus" lignes={4} /> : null}
            {plusOuvert && complete ? (
              <FichePlus
                tache={tache}
                aujourdhui={aujourdhui}
                ecrire={ecrire}
                patcher={patcher}
                erreur={erreur}
                erreurs={erreurs}
                annulable={annulable}
                charger={charger}
                onFermer={onFermer}
                supprimerDemande={supprimerDemande}
                onPoserJour={poserLeJour}
              />
            ) : null}
            <Erreur message={erreurs.general} />

            {/* ☆ et ⋯ dans l'en-tête de la feuille, à droite (ecran-fiche.html), posés par saisie.css */}
            <div className="fiche-entete-actions">
              <Etoile active={Boolean(tache.essentielle)} onBasculer={essentielle} titre={tache.titre} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="bouton-icone" aria-label="Actions">
                    <Ellipsis className="i" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {abandonnee ? null : <DropdownMenuItem onSelect={abandonner}>Abandonner</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={demanderSuppression}>Supprimer</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        ) : null}
        {tache ? (
          <div className="feuille-pied">
            {jourReport && !abandonnee && !fait ? (
              <button type="button" className="bouton second accent" onClick={() => reporter(jourReport)}>
                {`Reporter à ${jourNomme(jourReport, aujourdhui)}`}
              </button>
            ) : null}
            <button type="button" className={fait || abandonnee ? 'bouton second large' : 'bouton fait large'} onClick={fait || abandonnee ? rouvrir : terminer}>
              {fait || abandonnee ? null : <Check className="i i-16" aria-hidden="true" />}
              {abandonnee ? 'Reprendre' : fait ? 'Rouvrir' : 'Fait'}
            </button>
          </div>
        ) : null}
      </FeuilleACrans>
    </div>
  )
}
