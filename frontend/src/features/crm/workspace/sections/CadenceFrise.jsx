// MRY15 — Frise de la cadence de relance du lead : TOUTES les touches (tous
// statuts, toutes cadences confondues, MRY5 `?lead=<id>`), triées serveur
// cadence puis ordre. Auto-suffisant (comme InitRelanceButton juste
// au-dessus) : charge lui-même via `crmApi`, jamais un second appel réseau
// pour les champs déjà posés sur le lead (`prochaine_touche_at` etc., MRY16).
import { Fragment, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check, SkipForward, Clock3, Ban, MapPin,
} from 'lucide-react'
import crmApi from '../../../../api/crmApi'
import { Spinner, Badge } from '../../../../ui'
import { formatDate } from '../../../../lib/format'
import { fuseauMaroc, jourEcheanceSociete } from '../../../../lib/dateLocale'
import { toastError } from '../../../../lib/toast'
import RelanceEtapeRow from '../../relances/RelanceEtapeRow'
import ToucheMessageDialog from '../../relances/ToucheMessageDialog'
import { traiterGesteTouche } from '../../relances/refusGeste'
import { STATUT_VISITE_TONE, visitePassee, libelleFaiteParPlanification } from '../../relances/visiteGuidance'

const CADENCE_LABELS = {
  contact: 'Contact',
  apres_devis: 'Après devis',
  reveil: 'Réveil',
  generique: 'Générique',
  deuxieme_affaire: 'Deuxième affaire',
}

const CANAL_LABELS = {
  appel: 'Appel',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  visite: 'Visite',
}

// CKP1/CKP4 — `annulee` (arrêt MOTEUR, `Ban`) reste une icône DISTINCTE de
// `sautee` (action humaine, `SkipForward`) : la vérité des sautées ne se
// limite pas au badge de `RelanceEtapeRow`, la frise a sa propre icône.
const STATUT_ICON = {
  fait: Check,
  sautee: SkipForward,
  annulee: Ban,
  a_faire: Clock3,
}

/** F3/MRY15 — `due_at` (ISO) → « HH:MM » heure Casablanca, fuseau EXPLICITE
 *  (même calcul que `heureDue` dans `pages/crm/RelancesDuJourWidget.jsx`),
 *  copié plutôt qu'importé (page → section, sens d'import inverse) : SANS le
 *  repli « maintenant » de ce dernier, propre à la file DU JOUR — ici la
 *  frise couvre tout l'historique, une touche passée garde son horaire réel,
 *  jamais un mot qui écraserait la date. `null` (absente/invalide) laisse
 *  l'appelant n'afficher que la date. */
function heureDueAt(dueAt) {
  if (!dueAt) return null
  const t = new Date(dueAt).getTime()
  if (Number.isNaN(t)) return null
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: fuseauMaroc(t),
  }).format(t)
}

/** CAD44 — « AAAA-MM-JJ » d'aujourd'hui À CASABLANCA (jamais le fuseau du
 *  navigateur), comparable par ordre de chaîne à `due_date` — même calcul que
 *  `todayCasa` du cockpit « Relances du jour », copié (page → section, sens
 *  d'import inverse) : les deux écrans appliquent la MÊME règle « à venir ». */
function aujourdhuiCasablanca() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())
}

// RLC1 — fenêtre d'annulation d'une touche traitée, la MÊME que le serveur
// (`crm.services.ANNULATION_TOUCHE_HEURES`). L'écran ne fait que CACHER un
// bouton hors fenêtre ; c'est le serveur qui refuse, avec son motif.
const ANNULATION_HEURES = 24

/** RLC1 — cette touche porte-t-elle « Annuler » ? Traitée par quelqu'un
 *  (fait/sautée — jamais une annulation MOTEUR, qui n'est le geste de
 *  personne) et depuis moins de 24 h. Sans `traite_le` (lignes d'avant MRY30),
 *  pas de bouton : on n'invente pas une date de traitement. */
function annulable(etape) {
  if (etape.statut !== 'fait' && etape.statut !== 'sautee') return false
  const t = etape.traite_le ? new Date(etape.traite_le).getTime() : NaN
  if (Number.isNaN(t)) return false
  return Date.now() - t < ANNULATION_HEURES * 3600 * 1000
}

/**
 * @param {number|string|null} leadId
 * @param {number} [reloadToken]  Incrémenté par le parent (Relancer/Arrêter
 *   la cadence) pour forcer un rechargement — jamais un polling.
 * @param {boolean} [sansGestes]  la fiche porte déjà les gestes au panneau « Prochaine
 *   action » : la frise n'est alors que le plan (« Annuler » reste).
 * @param {number|null} [dejaMontree]  l'étape à faire que le panneau « Prochaine action » montre :
 *   la frise ne la redit pas.
 * @param {() => void} [onChanged]  MRY32 — appelé après Fait/Sauter/Reporter/
 *   WhatsApp sur une touche rendue ICI en mode compact (la prochaine à faire,
 *   ou toute touche en retard). Le parent (`SectionPipeline.jsx`) l'utilise
 *   pour à la fois bumper `friseReload` (qui repasse un nouveau `reloadToken`
 *   à cette frise — le rechargement de LA FRISE elle-même passe déjà par là,
 *   jamais un second appel réseau ici) ET rafraîchir la fiche entière
 *   (`refData.onRelanceChanged`, `LeadWorkspace.jsx`) — une touche « Fait »
 *   peut avancer l'étape/les tags du lead (règles d'arrêt MRY9).
 */
/**
 * SUIVI-BLOCAGE (30/09/2026) — deux props de plus pour la fenêtre « Appeler »
 * de la fiche lead (`IdentityRail`), qui n'avait aucun bouton pour saisir
 * l'issue de l'appel :
 *   - `seulementActionnable` : ne rend QUE la ou les lignes actionnables (la
 *     prochaine touche à faire, les touches en retard), avec leurs boutons —
 *     jamais l'historique ni le dépliant des touches passées ;
 *   - `appelOuvert` : ces lignes se montent avec leur panneau d'appel ouvert ;
 *   - `onEtapes(actionnables)` : appelé après chaque lecture avec les touches
 *     actionnables (vide = aucune étape ouverte : l'appelant montre alors le
 *     script seul et renvoie vers « Journaliser »).
 */
export default function CadenceFrise({
  leadId, reloadToken = 0, onChanged, sansGestes = false,
  seulementActionnable = false, appelOuvert = false, onEtapes, dejaMontree = null,
}) {
  const [loading, setLoading] = useState(true)
  // Décision fondateur du 24/09/2026 — le panneau d'appel doit rester ouvert
  // d'une réponse à l'autre. Chaque réponse enregistrée rafraîchit la fiche
  // (`onChanged` → `reloadToken`) : si ce rechargement remplaçait la liste par
  // le spinner, chaque ligne (et l'état « panneau ouvert » qu'elle porte)
  // serait démontée puis remontée fermée. Le spinner ne vaut donc que pour
  // la PREMIÈRE lecture d'un lead (`leadLu` : le lead dont les touches sont
  // affichées) ; un rechargement du MÊME lead garde les lignes sous les yeux
  // et les met à jour en place. Un autre lead (navigation J/K) repasse par
  // le spinner : jamais les touches du voisin le temps de la lecture.
  const [leadLu, setLeadLu] = useState(null)
  const [erreur, setErreur] = useState(false)
  const [montrerPassees, setMontrerPassees] = useState(false)
  const [etapes, setEtapes] = useState([])
  // AERR102 — lead dont les touches ont déjà été LUES avec succès (une relecture
  // qui échoue garde alors la frise précédente) ; `essai` = « Réessayer » interne.
  const leadLuOkRef = useRef(null)
  const [essai, setEssai] = useState(0)
  // VISCAD1 — les visites techniques du lead, mêlées à la frise (la visite
  // devient une étape VISIBLE du suivi commercial). État INDÉPENDANT de
  // celui des touches ci-dessus : un échec ici ne doit JAMAIS casser la
  // frise existante (voir le `.catch` silencieux plus bas) — la frise
  // continue de se lire comme avant si les visites sont indisponibles.
  const [visites, setVisites] = useState([])
  // MRY32 — état des actions rendues en mode compact ci-dessous (mêmes noms
  // que `RelancesDuJourWidget.jsx`/`RelancesSuiviPage.jsx`).
  const [busyId, setBusyId] = useState(null)
  const [messageEtape, setMessageEtape] = useState(null)
  // RLC1 — refus SERVEUR de l'annulation, par touche : affiché SOUS la ligne
  // concernée (règle fondateur « le champ fautif, le message exact »), jamais
  // un toast générique qui masquerait le motif du refus.
  const [erreurAnnulation, setErreurAnnulation] = useState({})

  useEffect(() => {
    if (!leadId) return undefined
    let active = true
    queueMicrotask(() => { if (active) { setLoading(true); setErreur(false) } })
    // Garde défensive (même motif que `getLeadVisites` ci-dessous) : des
    // suites existantes mockent `crmApi` sans `getRelanceEtapesLead`.
    const requete = typeof crmApi.getRelanceEtapesLead === 'function'
      ? crmApi.getRelanceEtapesLead(leadId)
      : Promise.reject(new Error('getRelanceEtapesLead indisponible'))
    requete
      .then((r) => {
        if (active) { leadLuOkRef.current = leadId; setEtapes(r.data?.results ?? []); setLeadLu(leadId) }
      })
      .catch(() => {
        if (active) {
          setErreur(true); setLeadLu(leadId)
          // AERR102 — jamais `[]` si ce lead a déjà été lu : on garde la frise.
          setEtapes((prec) => (leadLuOkRef.current === leadId ? prec : []))
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [leadId, reloadToken, essai])

  // SUIVI-BLOCAGE — l'appelant (fenêtre « Appeler » de la fiche) apprend s'il
  // reste une touche actionnable, après CHAQUE lecture (jamais un setState ici).
  useEffect(() => {
    if (!onEtapes || leadLu !== leadId || loading) return
    // AERR102 — lecture en échec SANS touche en mémoire : signal distinct
    // `'echec'` (jamais `[]`, qui se lit « aucune étape ouverte »).
    if (erreur && etapes.length === 0) { onEtapes('echec'); return }
    const aujourdhuiLu = aujourdhuiCasablanca()
    const ouvertes = etapes.filter((e) => e.statut === 'a_faire')
    const prochaine = ouvertes
      .filter((e) => !e.overdue)
      .sort((a, b) => (a.due_at ? new Date(a.due_at).getTime() : Infinity)
        - (b.due_at ? new Date(b.due_at).getTime() : Infinity))[0] ?? null
    onEtapes(ouvertes.filter((e) => e.overdue || (prochaine && e.id === prochaine.id))
      .map((e) => ({ ...e, enAvance: Boolean(e.due_date) && e.due_date > aujourdhuiLu })))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `onEtapes` est une fonction du parent recréée à chaque rendu ; la lecture ne dépend que des touches lues. (D-ENF22)
  }, [etapes, leadLu, leadId, erreur, loading])

  useEffect(() => {
    if (!leadId) return undefined
    let active = true
    // VISCAD1 — appel INDÉPENDANT du fetch des touches ci-dessus : ni
    // bloquant pour le rendu principal, ni fatal pour la frise. Garde
    // défensive `typeof … === 'function'` : de nombreux tests existants
    // (CadenceFrise.mry15, SectionPipeline.relance, LeadWorkspace…) mockent
    // `crmApi` avec un sous-ensemble de méthodes qui ne connaît pas encore
    // `getLeadVisites` — la frise doit continuer de fonctionner À L'IDENTIQUE
    // pour eux (repli silencieux, comme un échec réseau).
    const requete = typeof crmApi.getLeadVisites === 'function'
      ? crmApi.getLeadVisites(leadId)
      : Promise.reject(new Error('getLeadVisites indisponible'))
    requete
      .then((r) => { if (active) setVisites(r.data?.visites ?? []) })
      .catch(() => { if (active) setVisites([]) })
    return () => { active = false }
  }, [leadId, reloadToken])

  // CKP4 / SUIVI-REFUS — voir `traiterGesteTouche` (`relances/refusGeste.js`) :
  // un refus NOMMÉ s'affiche sous le geste, le toast ne reste que pour
  // réseau/5xx. Sur un refus, la frise n'est PAS relue (`onChanged` n'est
  // appelé qu'après un succès) : la ligne garde son panneau ouvert.
  const traiter = (id, action, payload) => traiterGesteTouche({
    action, id, payload, setBusyId,
    surSucces: () => onChanged?.(action),
  })

  // RLC1 — le retour arrière d'une touche traitée par erreur. Le serveur
  // tranche seul (fenêtre 24 h, effets encore défaisables) : ici on relaie son
  // motif de refus sous la ligne, et on recharge la frise + la fiche en cas de
  // succès (l'annulation peut rouvrir des touches et ramener l'étape du lead).
  const annuler = async (id) => {
    setBusyId(id)
    try {
      await crmApi.annulerRelanceEtape(id)
      setErreurAnnulation((etat) => ({ ...etat, [id]: '' }))
      onChanged?.()
    } catch (err) {
      const statutRefus = err?.response?.status
      // ENF11 : le refus d'annulation (hors fenêtre 24 h…) est un refus d'ÉTAT, servi en 409 (400 avant).
      const erreurs = (statutRefus === 400 || statutRefus === 409)
        ? err?.response?.data?.erreurs : null
      const motif = erreurs ? Object.values(erreurs)[0] : null
      if (motif) setErreurAnnulation((etat) => ({ ...etat, [id]: motif }))
      else toastError('Annulation impossible pour le moment.')
    } finally {
      setBusyId(null)
    }
  }

  if (!leadId) return null
  if (loading && leadLu !== leadId) return <Spinner className="size-3.5" />
  if (erreur && etapes.length === 0) {
    if (seulementActionnable) return null
    return <p className="text-xs text-muted-foreground">Frise de cadence indisponible pour le moment.</p>
  }
  if (etapes.length === 0) {
    if (seulementActionnable) return null
    return <p className="text-xs text-muted-foreground">Aucune cadence sur ce lead pour l'instant.</p>
  }

  // VISCAD1 — « la visite devient une étape du suivi commercial » : mêle les
  // touches et les visites dans UNE frise chronologique. Chaque visite se
  // positionne à sa date prévue (ou réalisée, à défaut) ; le tri est STABLE
  // (ES2019+) — deux entrées à date égale gardent leur ordre d'origine
  // (touches d'abord, cadence/ordre serveur intacts).
  const items = [
    ...etapes.map((e) => ({
      kind: 'etape', id: `e${e.id}`, data: e,
      ts: e.due_at ? new Date(e.due_at).getTime() : (e.due_date ? new Date(e.due_date).getTime() : null),
      passee: e.statut !== 'a_faire',
    })),
    ...visites.map((v) => ({
      kind: 'visite', id: `v${v.id}`, data: v,
      ts: v.date_prevue ? new Date(v.date_prevue).getTime()
        : (v.date_realisee ? new Date(v.date_realisee).getTime() : null),
      // Un RETOUR TERRAIN disponible est l'info la plus actionnable de la
      // frise (c'est lui que le closing lit avant de rappeler) : il reste
      // VISIBLE même une fois la visite terminée/validée — seul le repli
      // d'une visite sans retour suit l'historique.
      passee: visitePassee(v) && !v.retour_disponible,
    })),
  ].sort((a, b) => (a.ts ?? Infinity) - (b.ts ?? Infinity))

  // La PROCHAINE touche à faire = la plus PROCHE DANS LE TEMPS — la MÊME
  // règle que le cockpit « Relances du jour » (CADX 15/09/2026 : la fiche et
  // le cockpit ne doivent JAMAIS désigner deux gestes différents ; l'ancien
  // « première à faire dans l'ordre serveur » triait par nom de cadence —
  // « apres_devis » passait devant un appel « contact » dû aujourd'hui).
  // Calculée sur les touches seulement (jamais une visite).
  // (Une touche EN RETARD est déjà actionnable par son propre statut —
  // MRY32 — : la « prochaine » désigne donc la plus proche À VENIR, pour ne
  // jamais retirer ses actions à la suite du protocole.)
  const prochaineId = items.find(
    (it) => it.kind === 'etape' && it.data.statut === 'a_faire'
      && !it.data.overdue,
  )?.data.id ?? null
  // CAD44 — la règle du cockpit, ici aussi : une touche À VENIR s'actionne
  // (Appeler/WhatsApp/Reporter) mais « Fait »/« Sauter » attendent son jour.
  // La frise autorisait « Fait » sur une touche future — deux gestes
  // différents pour la même touche selon l'écran (contraire à CADX).
  const aujourdhui = aujourdhuiCasablanca()

  // QJ-LISIBILITÉ (fondateur 07/09/2026, « all the list is still hashed ») —
  // les entrées PASSÉES (touches faites/sautées, visites terminées/validées)
  // sont repliées par défaut : la frise montre ce qui RESTE à faire/venir,
  // l'historique s'ouvre à la demande.
  // RLC1 — une touche traitée depuis moins de 24 h reste VISIBLE même quand
  // l'historique est replié : c'est précisément celle qu'on vient de cocher par
  // erreur, et son « Annuler » ne servirait à rien caché derrière un clic. Le
  // compteur du dépliant ne compte donc que ce qui est réellement masqué.
  const annulableItem = (it) => it.kind === 'etape' && annulable(it.data)
  const passees = items.filter((it) => it.passee && !annulableItem(it))
  const estActionnable = (it) => it.kind === 'etape' && it.data.statut === 'a_faire'
    && (it.data.id === prochaineId || it.data.overdue)
  const visibles = seulementActionnable
    ? items.filter(estActionnable)
    : (montrerPassees ? items : items.filter((it) => !it.passee || annulableItem(it)))
      // N° 9 — sa note, que le panneau ne dit pas, garde la ligne.
      .filter((it) => !(it.kind === 'etape' && it.data.id === dejaMontree
        && it.data.statut === 'a_faire' && !it.data.note))

  return (
    <>
      {erreur && (
        <p className="text-xs text-muted-foreground" role="status" data-testid="cadence-frise-pas-a-jour">
          Frise pas à jour — la relecture a échoué.{' '}
          <button type="button" className="underline underline-offset-2" onClick={() => setEssai((n) => n + 1)}>
            Réessayer
          </button>
        </p>
      )}
      {!seulementActionnable && passees.length > 0 && (
        <button
          type="button"
          className="text-xs text-muted-foreground underline underline-offset-2"
          onClick={() => setMontrerPassees((v) => !v)}
        >
          {montrerPassees
            ? 'Masquer les touches passées'
            : passees.length > 1 ? `Afficher les ${passees.length} touches passées` : 'Afficher la touche passée'}
        </button>
      )}
      <ol className="flex flex-col gap-1" data-testid="cadence-frise" aria-label="Frise de cadence">
        {visibles.map((item) => {
          // VISCAD1 — une visite technique : étape DISTINCTE de la frise
          // (icône différente, jamais d'actions Fait/Sauter/Reporter — ce
          // n'est pas une touche de relance), statut au libellé SERVEUR
          // (`statut_libelle`, jamais réinventé) + « retour terrain
          // disponible » quand le serveur le signale.
          if (item.kind === 'visite') {
            const visite = item.data
            return (
              <li
                key={item.id}
                data-testid="cadence-frise-visite"
                data-statut={visite.statut}
                className="flex flex-wrap items-center gap-1 text-xs text-foreground"
              >
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Visite technique{visite.date_prevue ? ` — ${formatDate(visite.date_prevue)}` : ''}
                </span>
                <Badge tone={STATUT_VISITE_TONE[visite.statut] ?? 'neutral'}>
                  {visite.statut_libelle ?? visite.statut}
                </Badge>
                {visite.commercial_nom && (
                  <span className="text-muted-foreground">· {visite.commercial_nom}</span>
                )}
                {visite.retour_disponible && (
                  <span className="text-muted-foreground">
                    — Retour terrain disponible{visite.notes ? ` : ${visite.notes}` : ''}
                    {' '}
                    {/* VISCAD6-B (E4, fondateur 24/09/2026) — le texte était
                        inerte : le retour terrain se LIT déjà sur l'écran
                        Visites (`/visites/:id`, `VisiteWizardPage` — même
                        route que `VisiteTab.jsx` dans cette même fiche lead),
                        jamais un second écran à inventer ici. */}
                    <Link to={`/visites/${visite.id}`} className="font-semibold text-primary underline">
                      Ouvrir le retour
                    </Link>
                  </span>
                )}
              </li>
            )
          }
          const etape = item.data
          const Icon = STATUT_ICON[etape.statut] ?? Clock3
          const estProchaine = etape.id === prochaineId
          const heureAt = heureDueAt(etape.due_at)
          // MRY32 — actionnable : la prochaine touche à faire, OU toute
          // touche à faire déjà en retard (les deux peuvent coïncider — le OU
          // logique ne rend alors qu'UNE seule ligne d'action, jamais deux).
          const actionnable = !sansGestes && etape.statut === 'a_faire' && (estProchaine || etape.overdue)
          return (
            <Fragment key={item.id}>
              <li
                data-testid="cadence-frise-etape"
                data-statut={etape.statut}
                className={[
                  'flex flex-wrap items-center gap-1 text-xs',
                  etape.statut === 'sautee' ? 'text-muted-foreground line-through' : '',
                  etape.statut === 'annulee' ? 'text-muted-foreground italic' : '',
                  estProchaine ? 'font-semibold text-foreground' : 'text-muted-foreground',
                ].join(' ')}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{CADENCE_LABELS[etape.cadence] ?? etape.cadence}</span>
                <span aria-hidden="true">·</span>
                <span>{CANAL_LABELS[etape.canal] ?? etape.canal}</span>
                <span aria-hidden="true">·</span>
                <span>{etape.libelle}</span>
                <span aria-hidden="true">·</span>
                <span>{jourEcheanceSociete(etape.due_date, etape.due_at)}{heureAt ? ` ${heureAt}` : ''}</span>
                {/* CKP1/CKP4 — « vérité des sautées » : SAUTEE = action
                    humaine (qui/quand), ANNULEE = arrêt MOTEUR (motif seul,
                    jamais un auteur) — jamais confondues, ici comme dans le
                    badge de `RelanceEtapeRow.jsx`. */}
                {etape.statut === 'sautee' && (
                  <span>
                    Sautée{etape.traite_par_nom ? ` · ${etape.traite_par_nom}` : ''}
                    {heureDueAt(etape.traite_le) ? ` · ${heureDueAt(etape.traite_le)}` : ''}
                  </span>
                )}
                {/* T2-05 — planifier la visite = étape faite, pas une annulation. */}
                {libelleFaiteParPlanification(etape) ? <span>{libelleFaiteParPlanification(etape)}</span> : (
                  <>
                    {etape.statut === 'annulee' && <span>Annulée (moteur)</span>}
                    {etape.note && <span className="text-muted-foreground">— {etape.note}</span>}
                  </>
                )}
                {/* RLC1 — le retour arrière : une touche traitée par erreur se
                    défait pendant 24 h, ICI, sur la frise. Jamais sur une
                    annulation MOTEUR (ce n'est le geste de personne). */}
                {annulable(etape) && (
                  <button
                    type="button"
                    className="text-xs underline underline-offset-2"
                    data-testid="frise-annuler"
                    disabled={busyId === etape.id}
                    onClick={() => annuler(etape.id)}
                  >
                    Annuler
                  </button>
                )}
              </li>
              {erreurAnnulation[etape.id] && (
                <li
                  className="text-xs text-danger" role="alert"
                  data-testid="frise-annuler-erreur"
                >
                  {erreurAnnulation[etape.id]}
                </li>
              )}
              {/* MRY32 — Appeler/WhatsApp/Fait/Sauter/Reporter directement
                  depuis la fiche, sans quitter la frise. Mode compact : pas
                  de nom de lead ni de badges de score/priorité (déjà sous les
                  yeux de qui regarde CETTE fiche). */}
              {actionnable && (
                <RelanceEtapeRow
                  etape={etape} busyId={busyId} compact
                  enAvance={Boolean(etape.due_date) && etape.due_date > aujourdhui}
                  panneauAppelInitial={appelOuvert}
                  onFait={(id, payload) => traiter(id, 'fait', payload)}
                  onSauter={(id, note) => traiter(id, 'sauter', note)}
                  onReporter={(id, dueAt) => traiter(id, 'reporter', dueAt)}
                  onOuvrirMessage={setMessageEtape}
                  onVisiteChanged={onChanged}
                  onPieceRecue={onChanged}
                />
              )}
            </Fragment>
          )
        })}
      </ol>
      <ToucheMessageDialog
        etape={messageEtape}
        open={!!messageEtape}
        onOpenChange={(o) => { if (!o) setMessageEtape(null) }}
        onSent={() => { setMessageEtape(null); onChanged?.() }}
      />
    </>
  )
}
