import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ChevronDown, CircleX, Search } from 'lucide-react'

import NomModifiable from '../../features/taches/ui/NomModifiable'
import CoquilleTaches from '../../features/taches/coquille/CoquilleTaches'
import { BandeauPasAJour } from '../../features/taches/aujourdhui/Sections'
import { estEnLigne, useEnLigne, useRetourReseau } from '../../features/taches/lib/enLigne'
import { cocherTache } from '../../features/taches/horsligne/captureQueue'
import { frenchError } from '../../lib/frenchError'
import {
  annulerGeste, classerErreur, creerVue, listerToutesLesEtiquettes, listerTousLesProjets, listerVues, modifierVue, rouvrirTache, supprimerVue,
  listerTaches, rechercher, listerToutesLesTaches } from '../../api/tachesApi'
import { proposerAnnuler } from '../../features/taches/lib/gestes'
import { parcourir, useClavierListe } from '../../features/taches/lib/clavierListe'
import { annulerEtRecaler, versionDe } from '../../features/taches/lib/versions'
import { ABR_JOURS, ABR_MOIS, accord, aujourdhuiIso, ecartJours } from '../../features/taches/lib/textes'
import LigneTache from '../../features/taches/ui/LigneTache'
import { useActionsLigne } from '../../features/taches/ui/ActionsLigne'
import { useApresCreation, useOuvrirFiche } from '../../features/taches/lib/fiche'
import { ajouterJours } from '../../features/taches/ui/SelecteurQuand'

/* ============================================================================
   TCH87 — Recherche (`/taches/recherche?q=`) : un champ « Chercher dans mes tâches », ses groupes
   « Ouvertes ({n}) », « Faites ({n}) », « Abandonnées ({n}) » puis « Closes par l'ERP ({n}) ». Filtres visibles : En retard · Faites la semaine dernière (TT-55) · Faites cette semaine (R2-124 : groupes par jour,
   « Aujourd'hui (n) », « Hier (n) », « mar. 17 (n) ») · Faites aussi · Projet ▾ · Priorité haute ;
   repliés : Aujourd'hui · À revoir · 7 prochains jours · Sans date · En attente · Plus tard · Faites depuis 4 semaines (TT-83) · Avec échéance ·
   Étiquette ▾, le tri, « Enregistrer cette vue » (« Nom de la vue ») et les vues déjà enregistrées (TCH166 : un
   appui les rouvre, mêmes filtres). Vide : « Rien pour « {q} » ».
   D'OÙ VIENNENT LES LIGNES : sans filtre côté serveur, `recherche/` (projets + tâches par mots) ; dès que
   Faites aussi, Projet, Priorité haute, Étiquette ou Plus tard est posé, `taches/` (liste paginée, filtres
   de l'API) ; les puces de jour (Aujourd'hui, 7 jours…) et le tri s'appliquent ensuite sur les lignes lues,
   d'après leurs dates. La dernière liste reste affichée si une lecture échoue (hors ligne).
   Maquettes : recherche.html, recherche-filtres.html, recherche-vide.html.
   ========================================================================== */

const DELAI_MS = 300
const TRIS = [['manuel', 'Manuel'], ['priorite', 'Priorité'], ['echeance', 'Échéance'], ['jour', 'Jour'], ['creation', 'Création']]
const PUCES_JOUR = [
  ['aujourdhui', "Aujourd'hui"], ['a_revoir', 'À revoir'], ['sept_jours', '7 prochains jours'], ['sans_date', 'Sans date'],
  ['en_attente', 'En attente'], ['avec_echeance', 'Avec échéance'],
]

// StatutTache : a_faire · en_attente · fait · annule (« abandonnée » à l'écran)
const ouverte = (t) => t.statut !== 'fait' && t.statut !== 'annule'

/* R3-093 — « Ajoutées récemment » (« où est la tâche notée hier ? ») : les tâches ouvertes, la dernière notée en haut
   (ordre de création = numéro croissant), les RECENTES_MAX premières. La ligne d'une tâche ne porte pas sa date de
   création (forme ITEM) : la fenêtre « 7 jours » demandera ce champ au serveur ; aucune date n'est devinée ici. */
const RECENTES_MAX = 10
// une de plus est demandée au serveur : elle dit, sans la montrer, que la liste est coupée
const RESULTATS_MAX = 25

/* R2-124 — « Faites cette semaine » (le Journal de Things) : `GET taches/?periode=faites_semaine` sert les faites depuis
   lundi, la plus récente d'abord ; l'écran les groupe par jour de `fait_le` (heure murale servie : la date est la
   partie avant « T »). Le filtre vit dans l'adresse (`?periode=faites_semaine`) : retour arrière et lien gardent la vue. */
const FAITES_SEMAINE = 'faites_semaine'
/* TT-55 — la semaine d'avant, même forme (lundi à dimanche) : une seule des deux à la fois, la période de l'adresse. */
const FAITES_SEMAINE_DERNIERE = 'faites_semaine_derniere'
/* TT-83 — les 28 derniers jours : puce repliée (`repliee`), jours anciens datés avec leur mois. */
const FAITES_4_SEMAINES = 'faites_4_semaines'
const SEMAINES = {
  [FAITES_SEMAINE]: { puce: 'Faites cette semaine', fin: 'depuis lundi' },
  [FAITES_SEMAINE_DERNIERE]: { puce: 'Faites la semaine dernière', fin: 'la semaine dernière' },
  [FAITES_4_SEMAINES]: { puce: 'Faites depuis 4 semaines', fin: 'depuis 4 semaines', repliee: true },
}

/** « Aujourd'hui » · « Hier » · « mar. 17 » : le titre du groupe d'un jour de la semaine. */
function titreDuJourFait(jour, aujourdhui, avecMois) {
  const ecart = ecartJours(jour, aujourdhui)
  if (ecart === 0) return "Aujourd'hui"
  if (ecart === -1) return 'Hier'
  const [annee, mois, quantieme] = jour.split('-').map(Number)
  const court = `${ABR_JOURS[new Date(Date.UTC(annee, mois - 1, quantieme)).getUTCDay()]} ${quantieme}`
  return avecMois && ecart < -6 ? `${court} ${ABR_MOIS[mois - 1]}` : court
}

/** Les lignes groupées par jour où elles ont été faites, le plus récent en haut (ordre du serveur gardé dans un jour).
 *  R3-093 — les activités ERP closes de la semaine (`activites_closes` : `{jour, titre}`, comptées dans `total`) prennent
 *  place dans leur jour, après les tâches : « Aujourd'hui (2) » compte ce que « 2 sur 5 » compte. */
function parJourFait(lignes, aujourdhui, activites = [], avecMois = false) {
  const groupes = new Map()
  const groupe = (jour) => {
    if (!groupes.has(jour)) groupes.set(jour, { taches: [], activites: [] })
    return groupes.get(jour)
  }
  lignes.forEach((t) => {
    const jour = String(t.fait_le ?? '').split('T')[0]
    if (jour) groupe(jour).taches.push(t)
  })
  activites.forEach((a) => { if (a?.jour) groupe(String(a.jour).split('T')[0]).activites.push(a) })
  return [...groupes.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([jour, { taches, activites: closes }]) => ({ jour, titre: titreDuJourFait(jour, aujourdhui, avecMois), taches, activites: closes }))
}

/** Puces servies par `GET taches/?periode=` (aujourdhui : jour prévu = J ; semaine : J à J+6) ; ET entre les deux = J. */
function periodeServie(puces) {
  if (puces.includes('en_retard')) return 'retard' // TT-55
  if (puces.includes('aujourdhui')) return 'aujourdhui'
  if (puces.includes('sept_jours')) return 'semaine'
  return null
}

/** Tris servis par `GET taches/?tri=` (rang par défaut) ; « Jour » et « Création » restent triés ici. */
const TRI_SERVI = { priorite: 'priorite', echeance: 'echeance' }

/** Ce que l'écran garde d'une vue (clés FERMÉES du serveur, donnees.md §2.16). `null` quand un filtre n'a pas de
 *  clé (Plus tard, À revoir, Sans date, tris Jour et Création) : l'enregistrer perdrait ce filtre à la
 *  réouverture, donc on ne l'enregistre pas. */
function filtresDeLEcran({ q, faites, haute, reserve, projetId, etiquetteId, puces, tri, semaine, recentes }) {
  if (recentes || reserve || puces.includes('a_revoir') || puces.includes('sans_date') || tri === 'jour' || tri === 'creation') return null
  const filtres = { inclure_faites: Boolean(faites) }
  if (q.trim()) filtres.q = q.trim()
  if (projetId != null) filtres.projets = [projetId]
  if (etiquetteId != null) filtres.etiquettes = [etiquetteId]
  if (haute) filtres.priorite_min = 3
  if (puces.includes('en_attente')) filtres.statuts = ['en_attente']
  const periode = semaine || periodeServie(puces)
  if (periode) filtres.periode = periode
  if (puces.includes('avec_echeance')) filtres.echeance = true
  if (TRI_SERVI[tri]) filtres.tri = TRI_SERVI[tri]
  return filtres
}

/** Les réglages de l'écran qui rendent les `filtres` d'une vue (l'inverse de `filtresDeLEcran`). */
function ecranDeLaVue(filtres) {
  const puces = []
  if (filtres.periode === 'retard') puces.push('en_retard')
  if (filtres.periode === 'aujourdhui') puces.push('aujourdhui')
  if (filtres.periode === 'semaine') puces.push('sept_jours')
  if (filtres.statuts?.includes('en_attente')) puces.push('en_attente')
  if (filtres.echeance) puces.push('avec_echeance')
  return {
    q: filtres.q ?? '',
    faites: Boolean(filtres.inclure_faites),
    haute: (filtres.priorite_min ?? 0) >= 3,
    projetId: filtres.projets?.[0] ?? null,
    etiquetteId: filtres.etiquettes?.[0] ?? null,
    puces,
    tri: TRI_SERVI[filtres.tri] ? filtres.tri : 'manuel',
    semaine: SEMAINES[filtres.periode] ? filtres.periode : null,
  }
}

/** Les puces de jour, lues sur la ligne et le jour de l'appareil (ET entre puces). */
function correspond(tache, puce, aujourdhui) {
  const jour = tache.jour_prevu
  switch (puce) {
    case 'aujourdhui': return jour === aujourdhui
    case 'en_retard': return !tache.quelque_jour && ((Boolean(jour) && jour < aujourdhui) || (Boolean(tache.echeance) && tache.echeance < aujourdhui))
    case 'a_revoir': return (Boolean(jour) && jour < aujourdhui) || (tache.reports ?? 0) >= 3
    case 'sept_jours': return Boolean(jour) && jour >= aujourdhui && jour <= ajouterJours(aujourdhui, 6)
    case 'sans_date': return !jour && !tache.quelque_jour
    case 'en_attente': return tache.statut === 'en_attente' || Boolean(tache.bloquee_par) || Boolean(tache.en_attente_de)
    case 'avec_echeance': return Boolean(tache.echeance)
    default: return true
  }
}

/* Recherche tolérante (R2-129) : sans accents ni majuscules, et UNE faute de frappe au plus par mot (lettre oubliée,
   en trop, changée ou deux lettres échangées). Elle ne sert que quand la recherche du serveur ne trouve RIEN ; un mot de
   moins de 4 lettres n'est jamais deviné. */
const MOT_TOLERE_MIN = 4
const sansAccents = (texte) => String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const motsDe = (texte) => sansAccents(texte).split(/[^a-z0-9]+/).filter(Boolean)

/** Vrai si `a` et `b` diffèrent d'une faute au plus. */
function uneFauteAuPlus(a, b) {
  if (a === b) return true
  const [court, long] = a.length <= b.length ? [a, b] : [b, a]
  if (long.length - court.length > 1) return false
  let i = 0
  while (i < court.length && court[i] === long[i]) i += 1
  if (long.length === court.length) {
    return court.slice(i + 1) === long.slice(i + 1)
      || (court[i] === long[i + 1] && court[i + 1] === long[i] && court.slice(i + 2) === long.slice(i + 2))
  }
  return court.slice(i) === long.slice(i + 1)
}

/** La tâche contient-elle chaque mot cherché, à une faute près ? (titre et nom du projet) */
function correspondDePres(tache, mots) {
  const lus = motsDe(`${tache.titre} ${tache.projet?.nom ?? ''}`)
  const plein = sansAccents(`${tache.titre} ${tache.projet?.nom ?? ''}`)
  return motsDe(mots).every((mot) => plein.includes(mot) || (mot.length >= MOT_TOLERE_MIN && lus.some((lu) => (
    uneFauteAuPlus(mot, lu) || uneFauteAuPlus(mot, lu.slice(0, mot.length)) || uneFauteAuPlus(mot, lu.slice(0, mot.length + 1))))))
}

const NUL_DERNIER = (a, b) => (a == null) - (b == null)
/* TT-78 — « En attente » : les ouvertes par personne (`en_attente_de`, sans casse ni accents), la première écriture
   lue fait le titre ; sans nom, en dernier. */
function parPersonne(lignes, ordre) {
  const groupes = new Map()
  lignes.forEach((t) => {
    const nom = String(t.en_attente_de ?? '').trim().replace(/\s+/g, ' ')
    const sans = t.bloquee_par ? 'Après une autre tâche' : 'Sans nom'
    const cle = nom ? `1:${sansAccents(nom)}` : `2:${sans}`
    if (!groupes.has(cle)) groupes.set(cle, { cle, titre: nom || sans, taches: [] })
    groupes.get(cle).taches.push(t)
  })
  groupes.forEach((g) => g.taches.sort(ordre))
  return [...groupes.values()].sort((a, b) => a.cle.localeCompare(b.cle))
}
const TRI = {
  manuel: () => 0,
  priorite: (a, b) => (b.priorite ?? 0) - (a.priorite ?? 0),
  echeance: (a, b) => NUL_DERNIER(a.echeance, b.echeance) || String(a.echeance).localeCompare(String(b.echeance)),
  jour: (a, b) => NUL_DERNIER(a.jour_prevu, b.jour_prevu) || String(a.jour_prevu).localeCompare(String(b.jour_prevu)),
  creation: (a, b) => b.id - a.id,
}

function Groupe({ titre, lignes, activites = [], ...rappels }) {
  const n = lignes.length + activites.length
  if (n === 0) return null
  return (
    <section className="section" aria-label={`${titre} (${n})`}>
      <h2 className="section-titre"><span>{`${titre} (${n})`}</span></h2>
      <div className="liste" role="list">
        {lignes.map((item) => <LigneTache key={`${item.type}:${item.id}`} item={item} contexte="recherche" {...rappels} />)}
        {/* R3-093 — une activité ERP close : lue seulement (elle vit dans sa fiche ERP), dite comme telle */}
        {activites.map((a, rang) => (
          <div key={`activite:${a.jour}:${rang}`} className="ligne-cadre es-activite-close" role="listitem">
            <div className="ligne faite">
              <span className="case vide"><span className="pastille-erp"><Check aria-hidden="true" /></span></span>
              <div className="ligne-corps">
                <div className="titre">{a.titre}</div>
                <div className="meta"><span>Activité ERP</span></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function Recherche({ aujourdhui = aujourdhuiIso() }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [saisie, setSaisie] = useState(q)
  const [faites, setFaites] = useState(false)
  const [haute, setHaute] = useState(false)
  const [recentes, setRecentes] = useState(false)
  const [reserve, setReserve] = useState(false)
  const [projetId, setProjetId] = useState(null)
  const [etiquetteId, setEtiquetteId] = useState(null)
  const [puces, setPuces] = useState([])
  const [tri, setTri] = useState('manuel')
  const [replie, setReplie] = useState(() => Boolean(SEMAINES[params.get('periode')]?.repliee))
  const [projets, setProjets] = useState([])
  const [etiquettes, setEtiquettes] = useState([])
  const [selecteur, setSelecteur] = useState(false)
  const [resultat, setResultat] = useState({ projets: [], taches: [] })
  const [lu, setLu] = useState(false)
  const [erreur, setErreur] = useState('')
  // TT-59 — la lecture des résultats ratée en ligne : le bandeau, qui la relance
  const [echecLecture, setEchecLecture] = useState(false)
  const [derniere, setDerniere] = useState('')
  const [relire, setRelire] = useState(0)
  // une écriture de la fiche (Supprimer, son « Annuler »…) ou un ajout : les résultats se relisent, comme sur les autres écrans
  useApresCreation(useCallback(() => setRelire((n) => n + 1), []))
  const enLigne = useEnLigne()
  useRetourReseau(() => setRelire((n) => n + 1))
  const [vues, setVues] = useState([])
  const [nomVue, setNomVue] = useState('')
  const [erreurVue, setErreurVue] = useState('')
  const [prochesLues, setProches] = useState(null) // { pour: les mots, lignes: [...] } — [] : rien de proche non plus
  const champ = useRef(null)

  // Le curseur est dans le champ à l'ouverture : on tape directement (R2-129)
  // (RouteFocus ne vole plus le focus à une saisie en cours : Layout.test.jsx, Lot 58)
  const poserChamp = useCallback((el) => { champ.current = el; if (el) { el.focus(); requestAnimationFrame(() => { if (document.activeElement !== el) el.focus() }) } }, [])
  // la saisie reste TELLE QUE TAPÉE ; l'adresse (`?q=`) la suit après une courte pause
  useEffect(() => {
    const minuteur = setTimeout(() => {
      if (saisie === q) return
      setParams((actuels) => {
        const suite = new URLSearchParams(actuels)
        if (saisie) suite.set('q', saisie)
        else suite.delete('q')
        return suite
      }, { replace: true })
    }, DELAI_MS)
    return () => clearTimeout(minuteur)
  }, [saisie, q, setParams])

  const semaine = SEMAINES[params.get('periode')] ? params.get('periode') : null // null, ou laquelle
  const poserSemaine = useCallback((laquelle) => setParams((actuels) => {
    const suite = new URLSearchParams(actuels)
    if (laquelle) suite.set('periode', laquelle)
    else suite.delete('periode')
    return suite
  }, { replace: true }), [setParams])
  const periode = semaine || periodeServie(puces)
  const triServi = TRI_SERVI[tri]
  const attente = puces.includes('en_attente') // TT-78 : lit même sans mot (les bloquées aussi : pas de `statut=`)
  const serveur = attente || recentes || faites || haute || reserve || projetId != null || etiquetteId != null || periode != null
  const mots = q.trim()

  useEffect(() => {
    if (!serveur && !mots) return undefined
    let courant = true
    const filtres = {
      q: mots || undefined,
      projet: projetId ?? undefined,
      etiquette: etiquetteId ?? undefined,
      priorite_min: haute ? 3 : undefined,
      inclure_faites: faites ? true : undefined,
      vue: reserve ? 'quelque_jour' : undefined,
      periode: periode ?? undefined, // Raccord F2 : « Aujourd'hui » / « 7 jours » servis ; R2-124 « Faites cette semaine »
      tri: triServi,
    }
    // Liste paginée (50) : la page 1 suffit tant que `next` est vide, sinon on lit tout (api.md §0).
    // R3-093 — « Ajoutées récemment » lit TOUTES les ouvertes (les dernières notées peuvent être sur n'importe quelle page).
    // parametres-requete: q, projet, etiquette, priorite_min, inclure_faites, vue, periode, tri
    const silence = { suppressErrorToast: true } // TT-59 — le bandeau le dit
    const toutes = recentes ? listerToutesLesTaches(filtres, silence).then((taches) => ({ projets: [], taches })) : null
    const lecture = toutes ?? (serveur
      ? listerTaches(filtres, silence).then(async (r) => ({
        projets: [],
        taches: r.data?.next ? await listerToutesLesTaches(filtres, silence) : (r.data?.results ?? []),
        // R3-093 (contrat L1, `faites_semaine.json`) : `total` et `activites_closes` sont servis sur chaque page de
        // `periode=faites_semaine` — la page 1 suffit pour eux ; la liste, elle, est lue en entier
        semaineServie: SEMAINES[periode] && Number.isInteger(r.data?.total)
          ? { total: r.data.total, activites: Array.isArray(r.data.activites_closes) ? r.data.activites_closes : [] }
          : null,
      }))
      : rechercher({ q: mots, limite: RESULTATS_MAX + 1 }, silence).then((r) => ({
        projets: r.data?.projets ?? [], taches: (r.data?.taches ?? []).slice(0, RESULTATS_MAX), deborde: r.data?.taches?.length > RESULTATS_MAX,
      })))
    lecture
      .then((suite) => {
        if (courant) { setResultat(suite); setLu(true); setErreur(''); setEchecLecture(false); setDerniere(new Date().toTimeString().slice(0, 5)) }
      })
      .catch((err) => { if (courant) { setEchecLecture(estEnLigne()); setErreur(estEnLigne() ? '' : frenchError(err)) } })
    return () => { courant = false }
  }, [mots, serveur, recentes, faites, haute, reserve, projetId, etiquetteId, periode, triServi, relire])

  // Rien trouvé par les mots seuls : une seconde lecture, tolérante aux accents et à une faute de frappe
  const aucunResultat = lu && !serveur && mots.length > 0 && resultat.taches.length === 0 && resultat.projets.length === 0
  const cherchePres = aucunResultat && mots.length >= MOT_TOLERE_MIN
  useEffect(() => {
    if (!cherchePres) return undefined
    let courant = true
    listerToutesLesTaches({ inclure_faites: true })
      .then((toutes) => { if (courant) setProches({ pour: mots, lignes: toutes.filter((t) => correspondDePres(t, mots)) }) })
      .catch(() => { if (courant) setProches({ pour: mots, lignes: [] }) })
    return () => { courant = false }
  }, [cherchePres, mots, relire])
  const proches = cherchePres && prochesLues?.pour === mots ? prochesLues.lignes : null

  const chargerProjets = useCallback(() => {
    if (projets.length === 0) listerTousLesProjets().then(setProjets).catch((err) => setErreur(frenchError(err)))
  }, [projets.length])
  // Sans étiquette au compte, le filtre « Étiquette » n'apparaît pas (textes.md « Recherche »).
  const [etiquettesLues, setEtiquettesLues] = useState(false)
  // TT-118 — renommée ou supprimée dans la fiche : le filtre la relit
  useApresCreation(useCallback(() => setEtiquettesLues(false), []))
  useEffect(() => {
    if (!replie || etiquettesLues) return
    listerToutesLesEtiquettes()
      .then(setEtiquettes)
      .catch(() => setEtiquettes([]))
      .finally(() => setEtiquettesLues(true))
  }, [replie, etiquettesLues])

  // Les vues enregistrées (`vues/`, ≤ 30, `{"results"}`) : lues une fois, à l'arrivée : leurs puces
  // restent à l'écran (repliées avec les filtres, une vue enregistrée ne se retrouvait pas).
  const [vuesLues, setVuesLues] = useState(false)
  useEffect(() => {
    if (vuesLues) return
    listerVues({ suppressErrorToast: true })
      // liste fermée, plafonnée par le serveur (30 vues au plus, non paginée) : jamais de page suivante
      .then((r) => { const { results } = r.data; setVues(results ?? []) })
      .catch((err) => setErreurVue(frenchError(err)))
      .finally(() => setVuesLues(true))
  }, [vuesLues])

  const filtresAEnregistrer = filtresDeLEcran({ q: saisie, faites, haute, reserve, projetId, etiquetteId, puces, tri, semaine, recentes })
  const rouvrirVue = (vue) => {
    const suite = ecranDeLaVue(vue.filtres ?? {})
    setSaisie(suite.q); setFaites(suite.faites); setHaute(suite.haute); setReserve(false); setRecentes(false)
    setProjetId(suite.projetId); setEtiquetteId(suite.etiquetteId); setPuces(suite.puces); setTri(suite.tri)
    poserSemaine(suite.semaine)
    if (suite.projetId != null) chargerProjets()
    setErreurVue('')
  }
  // TT-118 — renommer / supprimer une vue sur sa puce ; « Annuler » défait et relit les vues
  const proposerDefaireVue = (message, geste) => proposerAnnuler({
    message,
    onAnnuler: geste ? async () => {
      await annulerGeste(geste)
      const { results } = (await listerVues()).data
      setVues(results ?? [])
    } : undefined,
  })
  const renommerVue = async (id, nom) => {
    const { data } = await modifierVue(id, { nom }, { erreurSousLeChamp: true })
    setVues((liste) => liste.map((v) => (v.id === id ? { ...v, nom: data.nom } : v)))
    proposerDefaireVue('Renommée', data.geste_id)
  }
  const oublierVue = async (id) => {
    try {
      const { data } = await supprimerVue(id)
      setVues((liste) => liste.filter((v) => v.id !== id))
      proposerDefaireVue('Supprimée', data?.geste_id)
    } catch (err) {
      setErreurVue(frenchError(err))
    }
  }
  const enregistrerVue = async () => {
    try {
      // couture L7 — vue déjà existante, « 30 au plus » (409) : dits une fois, sous le champ, sans toast
      const { data } = await creerVue({ nom: nomVue.trim(), filtres: filtresAEnregistrer }, { erreurSousLeChamp: true })
      const { geste_id: geste, ...vue } = data
      setVues((liste) => [...liste, vue])
      setNomVue(''); setErreurVue('')
      proposerAnnuler({
        message: 'Vue enregistrée',
        onAnnuler: geste ? async () => { await annulerGeste(geste); setVues((liste) => liste.filter((v) => v.id !== vue.id)) } : undefined,
      })
    } catch (err) {
      setErreurVue(classerErreur(err).champs?.nom?.[0] || classerErreur(err).champs?.filtres?.[0] || frenchError(err))
    }
  }

  const actif = serveur || Boolean(mots)
  const approches = cherchePres && proches !== null && proches.length > 0
  const source = approches ? proches : resultat.taches
  const lignes = useMemo(() => {
    const filtrees = (actif ? source : []).filter((t) => puces.every((p) => correspond(t, p, aujourdhui)))
    if (!recentes) return filtrees.sort(TRI[tri])
    return filtrees.filter(ouverte).sort(TRI.creation).slice(0, RECENTES_MAX)
  }, [actif, source, puces, tri, aujourdhui, recentes])
  const ouvertes = lignes.filter(ouverte)
  const faitesLignes = lignes.filter((t) => t.statut === 'fait')
  // une tâche que l'ERP a fermée n'a pas été abandonnée par la personne : son groupe à part (décision du 02/01/2027)
  const abandonnees = lignes.filter((t) => t.statut === 'annule' && !t.clos_par_erp)
  const closesParErp = lignes.filter((t) => t.statut === 'annule' && t.clos_par_erp)
  // une tâche rouverte ici reste dans son jour, case vide : on la recoche sans la chercher (geste réversible sur place)
  // R3-093 — la semaine servie : total (= la tête de la Revue, l'Agenda) et les activités ERP closes. Elles ne suivent
  // que les mots tapés : une puce de jour, un projet, une priorité ne les concernent pas (elles n'en ont pas) — on les tait alors.
  const semaineServie = semaine && actif ? resultat.semaineServie ?? null : null
  const autresFiltres = puces.length > 0 || faites || haute || reserve || recentes || projetId != null || etiquetteId != null
  const motsActivite = sansAccents(mots)
  const activitesSemaine = semaineServie && !autresFiltres
    ? semaineServie.activites.filter((a) => !motsActivite || sansAccents(a.titre).includes(motsActivite))
    : []
  const joursFaits = semaine ? parJourFait(lignes, aujourdhui, activitesSemaine, semaine === FAITES_4_SEMAINES) : []
  const totalSemaine = semaineServie && !autresFiltres && !mots ? semaineServie.total : lignes.length + activitesSemaine.length
  // dans un groupe, le tri choisi ; par défaut, le jour prévu le plus proche
  const personnes = attente && !semaine ? parPersonne(ouvertes, tri === 'manuel' ? TRI.jour : TRI[tri]) : null
  const projetsTrouves = serveur || !actif ? [] : resultat.projets

  const ouvrirLaFiche = useOuvrirFiche()
  const ouvrirFiche = (item) => ouvrirLaFiche(item.id)
  const majLigne = (id, suite) => setResultat((r) => ({ ...r, taches: r.taches.map((t) => (t.id === id ? { ...t, ...suite } : t)) }))

  const terminer = async (item, suivant) => {
    // abandonnée ou close par l'ERP : le serveur ne termine qu'une tâche ouverte ; on la rouvre d'abord, puis « Faite »
    const ouverte = suivant && item.statut === 'annule'
      ? { ...item, statut: 'a_faire', lock_version: (await rouvrirTache(item.id)).data?.tache?.lock_version } : item
    const { data } = await (suivant ? cocherTache(ouverte) : rouvrirTache(item.id))
    majLigne(item.id, { statut: data?.tache?.statut ?? (suivant ? 'fait' : 'a_faire'), clos_par_erp: '' })
    if (suivant && !data?.enFile) {
      proposerAnnuler({
        message: 'Faite',
        onAnnuler: data?.geste_id ? async () => {
          const retour = await annulerEtRecaler(data.geste_id, [item.id]) // la version change : la ligne garde celle du serveur
          majLigne(item.id, { statut: 'a_faire', lock_version: versionDe(retour, item.id, item.lock_version) })
        } : undefined,
      })
    }
  }
  // Raccord F2 — le gestionnaire commun des actions de ligne : chaque geste change la ligne sur place, sans relire.
  const actions = useActionsLigne({
    aujourdhui,
    maj: majLigne,
    relire: () => setRelire((n) => n + 1),
    retirer: (item) => {
      let rang = -1
      setResultat((r) => { rang = r.taches.findIndex((t) => t.id === item.id); return { ...r, taches: r.taches.filter((t) => t.id !== item.id) } })
      return () => setResultat((r) => {
        const taches = r.taches.filter((t) => t.id !== item.id) // relue entre-temps : jamais deux fois la même ligne
        taches.splice(rang < 0 ? 0 : Math.min(rang, taches.length), 0, item)
        return { ...r, taches }
      })
    },
  })
  const action = actions.surAction

  // Clavier des résultats (R2-036, choix C-10) : j/k de ligne en ligne, Espace coche, e/h ouvre la fiche ; jamais une
  // touche seule qui fait disparaître une ligne. Muet dans le champ de recherche et sous un dialogue.
  const racine = useClavierListe((touche, { cle }) => {
    const item = cle ? lignes.find((t) => `${t.type}:${t.id}` === cle) : null
    if (!item) return
    if (touche === 'terminer') terminer(item, ouverte(item)).catch((err) => setErreur(frenchError(err)))
    else if (touche === 'renommer' || touche === 'heure') ouvrirLaFiche(item.id, { focus: touche === 'renommer' ? 'titre' : 'heure' })
  }, { actif: !actions.feuille && !actions.selecteurProjet && !selecteur })

  const pucesFaites = (repliees) => Object.entries(SEMAINES).filter(([, f]) => Boolean(f.repliee) === repliees).map(([cle, { puce }]) => (
    <button key={cle} type="button" className="puce" role="checkbox" aria-checked={semaine === cle} onClick={() => poserSemaine(semaine === cle ? null : cle)}>{puce}</button>
  ))
  const basculerPuce = (cle) => setPuces((l) => (l.includes(cle) ? l.filter((c) => c !== cle) : [...l, cle]))
  const projetChoisi = projets.find((p) => p.id === projetId)
  const rien = actif && lu && lignes.length === 0 && activitesSemaine.length === 0 && projetsTrouves.length === 0 && !(cherchePres && proches === null)

  return (
    <CoquilleTaches
      ecran="recherche"
      titre="Recherche"
      feuille={actions.feuille}
      conflit={actions.conflit}
      selecteurProjet={actions.selecteurProjet ?? {
        ouverte: selecteur, onFermer: () => setSelecteur(false), projets, sansProjet: false,
        onChoisir: (id) => { setProjetId(id); setSelecteur(false) },
        onNouveau: () => setSelecteur(false),
      }}
    >
      {/* recherche.html : la loupe DANS le champ, le champ aligné sur le contenu (gouttière), les filtres dessous */}
      <div className="es-recherche">
        <label className="es-champ">
          <Search className="i" aria-hidden="true" />
          <input
            ref={poserChamp}
            type="search"
            className="valeur"
            aria-label="Chercher dans mes tâches"
            placeholder="Chercher dans mes tâches"
            autoComplete="off"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            // R3-093 — ↓ depuis le champ va au premier résultat (puis j/k, Espace, Entrée) ; sans résultat, rien ne bouge
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !racine.current) return
              if (parcourir(racine.current, 1)) e.preventDefault()
            }}
          />
          {saisie ? (
            <button type="button" className="es-effacer" aria-label="Effacer la recherche" onClick={() => { setSaisie(''); champ.current?.focus() }}>
              <CircleX className="i i-16" aria-hidden="true" />
            </button>
          ) : null}
        </label>
      </div>

      <div className="puces es-filtres" aria-label="Filtres">
        <button type="button" className="puce" role="checkbox" aria-checked={recentes} onClick={() => setRecentes((v) => !v)}>Ajoutées récemment</button>
        <button type="button" className="puce" role="checkbox" aria-checked={puces.includes('en_retard')} onClick={() => basculerPuce('en_retard')}>En retard</button>
        {pucesFaites(false)}
        <button type="button" className="puce" role="checkbox" aria-checked={faites} onClick={() => setFaites((v) => !v)}>Faites aussi</button>
        <button
          type="button"
          className="puce"
          aria-haspopup="dialog"
          aria-pressed={projetId != null}
          onClick={() => { chargerProjets(); if (projetId != null) setProjetId(null); else setSelecteur(true) }}
        >
          {projetId != null ? `Projet : ${projetChoisi?.nom ?? '…'} ×` : <>Projet<ChevronDown className="i i-16" aria-hidden="true" /></>}
        </button>
        <button type="button" className="puce" role="checkbox" aria-checked={haute} onClick={() => setHaute((v) => !v)}>Priorité haute</button>
        <button type="button" className="puce vide" aria-expanded={replie} onClick={() => setReplie((v) => !v)}>Plus de filtres</button>
      </div>

      {vues.length > 0 ? (
        <div className="puces es-filtres" role="group" aria-label="Mes vues">
          {vues.map((vue) => (
            <NomModifiable key={vue.id} nom={vue.nom} max={60} onRenommer={(nom) => renommerVue(vue.id, nom)} onSupprimer={() => oublierVue(vue.id)}>
              <button type="button" className="puce" onClick={() => rouvrirVue(vue)}>{vue.nom}</button>
            </NomModifiable>
          ))}
        </div>
      ) : null}

      {replie ? (
        <div className="recherche-replies">
          <div className="puces" aria-label="Plus de filtres">
            {PUCES_JOUR.map(([cle, libelle]) => (
              <button key={cle} type="button" className="puce" role="checkbox" aria-checked={puces.includes(cle)} onClick={() => basculerPuce(cle)}>{libelle}</button>
            ))}
            <button type="button" className="puce" role="checkbox" aria-checked={reserve} onClick={() => setReserve((v) => !v)}>Plus tard</button>
            {pucesFaites(true)}
          </div>
          {etiquettes.length > 0 ? (
            <label className="champ-etiquette">
              <span>Étiquette</span>
              <select className="champ" value={etiquetteId ?? ''} onChange={(e) => setEtiquetteId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Toutes</option>
                {etiquettes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
              </select>
            </label>
          ) : null}
          <label className="champ-etiquette">
            <span>Tri</span>
            <select className="champ" value={tri} onChange={(e) => setTri(e.target.value)}>
              {TRIS.map(([cle, libelle]) => <option key={cle} value={cle}>{libelle}</option>)}
            </select>
          </label>
          <div className="recherche-vue">
            <input
              type="text"
              className="champ"
              aria-label="Nom de la vue"
              placeholder="Nom de la vue"
              maxLength={60}
              value={nomVue}
              onChange={(e) => { setNomVue(e.target.value); setErreurVue('') }}
              onKeyDown={(e) => { if (e.key === 'Enter' && filtresAEnregistrer) { e.preventDefault(); enregistrerVue() } }}
            />
            <button type="button" className="bouton second" disabled={!filtresAEnregistrer} onClick={enregistrerVue}>Enregistrer cette vue</button>
          </div>
          {erreurVue ? <p className="erreur-champ" role="alert">{erreurVue}</p> : null}
        </div>
      ) : null}

      {echecLecture && enLigne && (serveur || mots) ? <BandeauPasAJour derniere={derniere} onReessayer={() => setRelire((n) => n + 1)} /> : null}
      {erreur ? <p className="erreur-champ" role="alert">{erreur}</p> : null}

      {projetsTrouves.length > 0 ? (
        <div className="liste es-projets" role="list" aria-label="Projets trouvés">
          {projetsTrouves.map((p) => (
            <button key={p.id} type="button" role="listitem" className="fiche-ligne" data-p={p.couleur} onClick={() => navigate(`/taches/projets/${p.id}`)}>
              <span><i className="point" aria-hidden="true" /> {p.nom}</span>
            </button>
          ))}
        </div>
      ) : null}

      {/* passe visuelle n° 46 (recherche.html) : le mot cherché surligné, la méta de statut de chaque résultat */}
      {approches ? <p className="es-sous es-approche" role="status">{`Rien de tel pour « ${mots} » : voici ce qui s'en approche.`}</p> : null}
      {actif && !approches && resultat.deborde ? <p className="es-sous" role="status">{`Seulement les ${RESULTATS_MAX} premières tâches trouvées : précise ta recherche.`}</p> : null}
      {semaine && totalSemaine > 0 ? <p className="es-sous" role="status">{`${accord(totalSemaine, 'faite')} ${SEMAINES[semaine].fin}`}</p> : null}
      <div ref={racine} className="es-resultats">
        {semaine ? joursFaits.map((groupe) => (
          <Groupe key={groupe.jour} titre={groupe.titre} lignes={groupe.taches} activites={groupe.activites} aujourdhui={aujourdhui} surligne={mots} onOuvrir={ouvrirFiche} onTerminer={terminer} onAction={action} />
        )) : (
          <>
            {(personnes ?? [{ cle: 'ouvertes', titre: 'Ouvertes', taches: ouvertes }]).map((g) => (
              <Groupe key={g.cle} titre={g.titre} lignes={g.taches} aujourdhui={aujourdhui} surligne={approches ? '' : mots} onOuvrir={ouvrirFiche} onTerminer={terminer} onAction={action} />
            ))}
            <Groupe titre="Faites" lignes={faitesLignes} aujourdhui={aujourdhui} surligne={approches ? '' : mots} onOuvrir={ouvrirFiche} onTerminer={terminer} onAction={action} />
            <Groupe titre="Abandonnées" lignes={abandonnees} aujourdhui={aujourdhui} surligne={approches ? '' : mots} onOuvrir={ouvrirFiche} onTerminer={terminer} onAction={action} />
            <Groupe titre="Closes par l'ERP" lignes={closesParErp} aujourdhui={aujourdhui} surligne={approches ? '' : mots} onOuvrir={ouvrirFiche} onTerminer={terminer} onAction={action} />
          </>
        )}
      </div>

      {rien ? (
        <div className="vide-etat">
          <span className="vide-picto"><Search className="i" aria-hidden="true" /></span>
          <p className="vide-phrase">{mots ? `Rien pour « ${mots} »` : (semaine ? `Rien de fait ${SEMAINES[semaine].fin}` : 'Rien pour ces filtres')}</p>
        </div>
      ) : null}
    </CoquilleTaches>
  )
}
