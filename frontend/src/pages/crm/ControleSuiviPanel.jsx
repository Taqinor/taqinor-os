// COCKPIT-CONTRÔLE (fondateur, 30/09/2026 : « … to make reading the data and if
// the commercial did everything as she should ») — le bloc « Contrôle du suivi »
// du cockpit CRM : UNE lecture répond à « ce qui devait être fait l'a-t-il été ? ».
//
// Deux lecteurs, un même écran (décision de transparence CKP3/CKP5) : la
// commerciale traite sa journée dans « À faire aujourd'hui », le responsable lit ici, en
// quelques secondes, ce qui a été fait, tardé ou oublié. Même bloc pour tous les
// rôles : seule la portée serveur (`scope_queryset` via le lead) borne la lecture ;
// une seule ligne d'aide (sous « Dossiers sans prochaine étape ») est réservée au
// responsable / à l'admin, car la carte qu'elle vise ne s'affiche que pour eux.
//
// REPLIABLE, replié par défaut : le titre, le BANDEAU du verdict, la phrase de la
// période et le bouton « Voir le détail » se lisent toujours ; les sélecteurs, la
// comparaison, la frise, les listes d'exceptions, le détail par étape, le premier
// contact et les résultats sont derrière ce bouton. Le choix (déplié / replié) est
// mémorisé PAR NAVIGATEUR (`CLE_DETAIL`), jamais par rôle ; la requête part au
// montage dans les deux états.
//
// Ce que la recherche (Outreach, HubSpot, Close, Pipedrive, Gong, Zoho, noCRM,
// Odoo ; NN/g) a établi, et qui est appliqué ici :
//   · aucune « note » unique : un VERDICT court, des indicateurs séparés, et la
//     LISTE des dossiers derrière chaque chiffre ;
//   · couleur ET forme ET texte, jamais la couleur seule ; les retards d'abord ;
//   · une liste d'exceptions plutôt que des tableaux ; l'état de l'INSTANT (les
//     exceptions) séparé de l'activité de la PÉRIODE (verdict, frise, détail) ;
//   · une frise d'un jour par case, chaque case ouvre la liste de son jour.
//
// Forme lue : `GET relance-etapes/controle/?jours=&owner=`, contrat committé
// `apps/crm/contract_samples/controle_suivi.json` (PACT10) — les tests montent
// l'exemple du contrat, jamais un objet retapé. Aucun chiffre n'est recalculé
// ici (voir `controleSuiviTexte.js`) ; les noms d'étapes et de réponses sont lus
// dans la table du parcours (`parcours_suivi.json`).
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, ClipboardCheck } from 'lucide-react'
import crmApi from '../../api/crmApi'
import {
  Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton,
} from '../../ui'
import { cn } from '../../lib/cn'
import { safeGet, safeSet } from '../../lib/safeStorage'
import {
  heureCasa, jourCourt, jourLong, libelleJour, momentTraitement, numeroJour, phraseAnnulees,
  libelleSegment,
} from './controleSuiviTexte'
import {
  Forme, Selecteurs, Bandeau, Comparaison,
} from '../../features/crm/relances/controle/BandeauControle'
import {
  LienLead, Exceptions, DetailParEtape, PremierContactEtResultats, CommentLire, Squelette,
  SqueletteDetail,
} from '../../features/crm/relances/controle/DetailControle'

const PERIODE_DEFAUT = 14

// Le détail (sélecteurs, frise, listes…) est REPLIÉ par défaut ; le choix de
// l'utilisateur est mémorisé PAR NAVIGATEUR (jamais par rôle), avec l'aide
// défensive du dépôt (`lib/safeStorage`) : un stockage indisponible = replié.
const CLE_DETAIL = 'crm.cockpit.controle.detail'
const lireDetailOuvert = () => safeGet(CLE_DETAIL) === true

// L'ÉTAT d'un jour de la frise : la forme + le mot de la légende.
const ETATS_JOUR = {
  vert: { glyphe: '●', texte: 'text-success', mot: 'tout traité le jour même' },
  orange: { glyphe: '◆', texte: 'text-warning-text', mot: 'traité en retard ou sauté' },
  // Le retard se compte en JOURS OUVRÉS (contrat `notes.retard`) : « rouge » = il reste
  // une étape ouverte ET en retard ; « en cours » = il en reste, mais aucune n'est
  // encore en retard (aujourd'hui, ou un jour passé sans jour ouvré depuis).
  rouge: { glyphe: '▲', texte: 'text-destructive', mot: 'il en reste en retard' },
  en_cours: { glyphe: '◔', texte: 'text-info', mot: 'encore dans les temps' },
  vide: { glyphe: '–', texte: 'text-muted-foreground', mot: 'rien de dû' },
}
const ORDRE_LEGENDE = ['vert', 'orange', 'rouge', 'en_cours', 'vide']

// ── Frise ──────────────────────────────────────────────────────────────────
function StatutBadgeJour({ etape }) {
  // Une étape encore à faire est « À faire » — jamais « En retard » : `etape.overdue` est
  // CALENDAIRE, alors que le retard de ce bloc se compte en jours OUVRÉS ; c'est la CASE
  // de la frise (▲ ou ◔) qui dit si le jour est en retard, pas un badge par ligne.
  if (etape.statut === 'a_faire') return <Badge tone="outline">À faire</Badge>
  if (etape.statut === 'fait') return <Badge tone="success">{etape.statut_libelle || 'Fait'}</Badge>
  if (etape.statut === 'sautee') return <Badge tone="neutral">{etape.statut_libelle || 'Sautée'}</Badge>
  return <Badge tone="outline">{etape.statut_libelle || etape.statut}</Badge>
}

/** Les étapes dues CE jour-là (`GET relance-etapes/suivi/` sur [jour, jour]),
 *  en lecture : un dossier par ligne, jamais un geste de traitement ici. */
function ListeDuJour({
  date, ownerId, navigate, onFermer, id,
}) {
  const [tentative, setTentative] = useState(0)
  const [resultat, setResultat] = useState({ tentative: null, lignes: [], panne: false })

  useEffect(() => {
    let active = true
    const params = { date_debut: date, date_fin: date }
    if (ownerId !== null) params.owner = ownerId
    Promise.resolve()
      .then(() => crmApi.getRelanceEtapesSuivi(params))
      .then((r) => {
        if (active) setResultat({ tentative, lignes: r?.data?.results ?? [], panne: false })
      })
      .catch(() => { if (active) setResultat({ tentative, lignes: [], panne: true }) })
    return () => { active = false }
  }, [date, ownerId, tentative])

  const chargement = resultat.tentative !== tentative
  // Une touche `annulee` a été retirée du plan par le MOTEUR (le client a répondu) :
  // ni due ni manquée. Elle n'a pas de ligne ici — la liste compte alors autant de
  // lignes que le `du` de la case — mais une phrase discrète dit combien ont été
  // mises de côté (les lignes écartées, comme « total − lignes » ailleurs).
  // La fiche d'exemple du demandeur (`exemple`) n'entre ni dans les lignes ni
  // dans ce compte : la case du jour ne la compte pas.
  const reelles = resultat.lignes.filter((etape) => !etape.exemple)
  const lignes = reelles.filter((etape) => etape.statut !== 'annulee')
  const annulees = reelles.length - lignes.length
  return (
    <div
      id={id} role="region" aria-label={`Étapes du ${jourLong(date)}`}
      className="mt-3 rounded-lg border border-border p-3" data-testid="controle-jour-liste"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold first-letter:uppercase">{jourLong(date)}</h4>
        <Button type="button" size="sm" variant="ghost" onClick={onFermer}>Fermer</Button>
      </div>
      {chargement ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : resultat.panne ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground">Indisponible pour le moment.</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>
            Réessayer
          </Button>
        </div>
      ) : (
        <>
          {lignes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune étape n&apos;était due ce jour-là.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {lignes.map((etape) => {
                const traitee = etape.statut === 'fait' || etape.statut === 'sautee'
                // Traitée : l'heure si c'était CE jour-là, sinon le jour ET l'heure (une
                // étape due le 24 et traitée le 29 ne se lit pas « traitée à 13:33 »).
                const moment = traitee
                  ? momentTraitement(etape.traite_le, date)
                  : (heureCasa(etape.due_at) && `prévue à ${heureCasa(etape.due_at)}`)
                return (
                  <li
                    key={etape.id} data-testid="controle-jour-ligne"
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border/60 px-2 py-1.5 text-sm"
                  >
                    <LienLead leadId={etape.lead} nom={etape.lead_nom} navigate={navigate} />
                    <span className="text-muted-foreground">{etape.libelle}</span>
                    <StatutBadgeJour etape={etape} />
                    {moment && (
                      <span className="text-xs text-muted-foreground">{moment}</span>
                    )}
                    {traitee && etape.traite_par_nom && (
                      <span className="text-xs text-muted-foreground">par {etape.traite_par_nom}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {annulees > 0 && (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="controle-jour-annulees">
              {phraseAnnulees(annulees)}
            </p>
          )}
        </>
      )}
    </div>
  )
}

function Frise({
  donnees, ownerId, navigate, rafraichir,
}) {
  const jours = donnees.jours ?? []
  const [ouvert, setOuvert] = useState(null)
  const [tabIdx, setTabIdx] = useState(null)
  const cases = useRef([])
  const idListe = useId()

  if (jours.length === 0) return null

  // Roving tabindex : la frise n'est QU'UN arrêt de tabulation (jusqu'à 30
  // cases), les flèches / Début / Fin y circulent — même patron que `Segmented`.
  const tabulable = tabIdx ?? jours.length - 1
  const onKeyDown = (e) => {
    const courant = Number(e.target?.dataset?.index)
    if (!Number.isInteger(courant)) return
    let cible
    if (e.key === 'ArrowRight') cible = Math.min(jours.length - 1, courant + 1)
    else if (e.key === 'ArrowLeft') cible = Math.max(0, courant - 1)
    else if (e.key === 'Home') cible = 0
    else if (e.key === 'End') cible = jours.length - 1
    else return
    e.preventDefault()
    setTabIdx(cible)
    cases.current[cible]?.focus()
  }

  return (
    <section aria-labelledby={`${idListe}-titre`} data-testid="controle-frise">
      <h4 id={`${idListe}-titre`} className="mb-1.5 text-sm font-semibold">
        Jour par jour
      </h4>
      <ol
        className="grid grid-cols-7 gap-1 sm:grid-cols-[repeat(auto-fit,minmax(2.5rem,1fr))]"
        onKeyDown={onKeyDown}
      >
        {jours.map((j, i) => {
          const etat = ETATS_JOUR[j.etat] ?? ETATS_JOUR.vide
          const estOuvert = ouvert === j.date
          return (
            <li key={j.date} className="min-w-0">
              <button
                type="button"
                ref={(el) => { cases.current[i] = el }}
                data-index={i}
                data-testid={`controle-jour-${j.date}`}
                data-etat={j.etat}
                aria-label={libelleJour(j)}
                aria-expanded={estOuvert}
                aria-controls={idListe}
                tabIndex={i === tabulable ? 0 : -1}
                onFocus={() => setTabIdx(i)}
                onClick={() => setOuvert(estOuvert ? null : j.date)}
                className={cn(
                  'focus-ring flex w-full flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 text-center transition-colors',
                  estOuvert ? 'border-primary bg-muted' : 'border-border bg-card hover:bg-muted',
                  j.aujourdhui && 'ring-2 ring-primary/60',
                  j.ouvre === false && 'opacity-50',
                )}
              >
                <span aria-hidden="true" className="text-[10px] font-medium uppercase leading-none text-muted-foreground">
                  {jourCourt(j.date)}
                </span>
                <span aria-hidden="true" className="text-sm font-semibold leading-none tabular-nums">
                  {numeroJour(j.date)}
                </span>
                <Forme glyphe={etat.glyphe} className={cn('text-base', etat.texte)} />
              </button>
            </li>
          )
        })}
      </ol>
      {/* Légende : la forme ET le mot — la teinte ne porte jamais seule le sens. */}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" data-testid="controle-legende">
        {ORDRE_LEGENDE.map((cle) => (
          <li key={cle} className="inline-flex items-center gap-1">
            <Forme glyphe={ETATS_JOUR[cle].glyphe} className={ETATS_JOUR[cle].texte} />
            {ETATS_JOUR[cle].mot}
          </li>
        ))}
      </ul>
      {ouvert && (
        <ListeDuJour
          // La liste ouverte d'un jour se relit avec le bloc (`rafraichir`).
          key={`${ouvert}|${ownerId ?? ''}|${rafraichir ?? 0}`}
          id={idListe} date={ouvert} ownerId={ownerId} navigate={navigate}
          onFermer={() => setOuvert(null)}
        />
      )}
    </section>
  )
}

/** AGR543 — l'écho `segment` d'une réponse (contrat controle_suivi.json), ou `null`. */
function donneesSegment(donnees) {
  const valeur = donnees?.segment
  return typeof valeur === 'string' && valeur ? valeur : null
}

/** `rafraichir` : un compteur que la page incrémente quand la file voisine vient d'écrire
 *  (une étape traitée, reportée, une cadence arrêtée…) — le bloc relit alors le serveur,
 *  sans changer ni la période ni le commercial choisis. */
export default function ControleSuiviPanel({ rafraichir = 0 } = {}) {
  const navigate = useNavigate()
  const [jours, setJours] = useState(PERIODE_DEFAUT)
  // `null` = toute l'équipe ; sinon l'identifiant du commercial servi par le
  // serveur (jamais un nom écrit dans le code).
  const [ownerId, setOwnerId] = useState(null)
  // AGR543 — `null` = tous les segments (aucun paramètre envoyé).
  const [segment, setSegment] = useState(null)
  const [tentative, setTentative] = useState(0)
  const [commerciaux, setCommerciaux] = useState([])
  const [resultat, setResultat] = useState({
    cle: null, donnees: null, erreurs: null, panne: false,
  })
  // Replié par défaut ; la préférence du navigateur (`CLE_DETAIL`) la rouvre.
  const [detailOuvert, setDetailOuvert] = useState(lireDetailOuvert)
  const idDetail = useId()

  // Une requête = une CLÉ (période, commercial, tentative) : « en chargement »
  // se DÉDUIT de l'écart entre la clé demandée et celle du dernier résultat,
  // sans setState synchrone dans l'effet.
  const cle = `${jours}|${ownerId ?? ''}|${segment ?? ''}|${tentative}|${rafraichir}`
  useEffect(() => {
    let active = true
    const params = { jours }
    if (ownerId !== null) params.owner = ownerId
    if (segment !== null) params.segment = segment
    Promise.resolve()
      .then(() => crmApi.getControleSuivi(params))
      .then((r) => {
        if (!active) return
        setResultat({ cle, donnees: r?.data ?? null, erreurs: null, panne: false })
        // La liste des commerciaux survit à un refus : sans elle, le sélecteur
        // fautif disparaîtrait avec son message d'erreur.
        if (Array.isArray(r?.data?.commerciaux)) setCommerciaux(r.data.commerciaux)
      })
      .catch((err) => {
        if (!active) return
        // 400 `{erreurs: {champ: message}}` : le message s'affiche SOUS le
        // sélecteur fautif (règle « l'erreur nomme le champ »).
        const statutRefus = err?.response?.status
        const erreurs = (statutRefus === 400 || statutRefus === 409) ? err.response.data?.erreurs : null
        const nomme = erreurs && Object.keys(erreurs).length > 0
        // AERR101 — une panne (non nommée) garde le verdict DÉJÀ lu : seul le
        // refus qui nomme un champ vide l'écran (le message va sous le champ).
        // AERR165 — et seulement pour le MÊME filtre (période|commercial|segment) : une relecture.
        const filtre = (c) => String(c ?? '').split('|').slice(0, 3).join('|')
        setResultat((prec) => ({
          cle,
          donnees: nomme || filtre(prec.cle) !== filtre(cle) ? null : (prec.donnees ?? null),
          erreurs: nomme ? erreurs : null,
          panne: !nomme,
        }))
        // Les sélecteurs vivent dans le détail : un refus qui NOMME un champ le
        // déplie pour montrer le message sous ce champ (sans toucher à la préférence
        // mémorisée — c'est une ouverture forcée, pas un choix).
        if (nomme) setDetailOuvert(true)
      })
    return () => { active = false }
  }, [cle, jours, ownerId, segment])

  const chargement = resultat.cle !== cle
  const { donnees, erreurs, panne } = resultat

  const changerPeriode = (v) => { setJours(v) }
  const changerCommercial = (v) => { setOwnerId(v) }
  const changerSegment = (v) => { setSegment(v) }
  // AGR543 — le titre dit le segment SERVI (écho du serveur), jamais le choix
  // local seul : un refus ou une réponse en retard ne ment pas sur le filtre.
  const segmentServi = donneesSegment(resultat.donnees)
  const basculerDetail = () => {
    const suivant = !detailOuvert
    setDetailOuvert(suivant)
    safeSet(CLE_DETAIL, suivant)
  }
  // Le détail (donc les sélecteurs) peut être replié alors qu'un commercial est
  // choisi : le bandeau ne doit jamais passer pour celui de toute l'équipe.
  const commercialActif = ownerId === null
    ? null
    : (commerciaux.find((c) => c.id === ownerId)?.nom ?? null)

  return (
    <Card data-testid="controle-suivi-panel">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Contrôle du suivi
            </CardTitle>
            <CardDescription>
              Ce qui devait être fait l&apos;a-t-il été ? Mêmes chiffres pour tous les rôles.
            </CardDescription>
          </div>
          {commercialActif && (
            <Badge tone="outline" data-testid="controle-commercial-actif">
              Commercial : {commercialActif}
            </Badge>
          )}
          {segmentServi && (
            <Badge tone="outline" data-testid="controle-segment-actif">
              Segment : {libelleSegment(segmentServi)}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* TOUJOURS visibles, détail replié ou non : le bandeau du verdict et la
            phrase de la période (ou leur squelette / l'indisponibilité), puis le
            bouton qui déplie le reste. */}
        {chargement && !donnees ? (
          <Squelette />
        ) : !chargement && panne && !donnees ? (
          <div className="flex flex-wrap items-center gap-2" data-testid="controle-panne">
            <p className="text-sm text-muted-foreground">Indisponible pour le moment.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>
              Réessayer
            </Button>
          </div>
        ) : donnees ? (
          <div
            className={cn('transition-opacity', chargement && 'opacity-60')}
            aria-busy={chargement || undefined}
          >
            {!chargement && panne && (
              <div className="mb-2 flex flex-wrap items-center gap-2" role="status" data-testid="controle-pas-a-jour">
                <span className="text-sm text-muted-foreground">Pas à jour — le serveur n’a pas répondu.</span>
                <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>
                  Réessayer
                </Button>
              </div>
            )}
            <Bandeau donnees={donnees} />
          </div>
        ) : null}

        <div>
          <Button
            type="button" size="sm" variant="outline" preventDoubleClick={false}
            aria-expanded={detailOuvert} aria-controls={idDetail} onClick={basculerDetail}
            data-testid="controle-bascule-detail"
          >
            {detailOuvert
              ? <ChevronUp aria-hidden="true" />
              : <ChevronDown aria-hidden="true" />}
            {detailOuvert ? 'Masquer le détail' : 'Voir le détail'}
          </Button>
        </div>

        {detailOuvert && (
          <div id={idDetail} className="flex flex-col gap-4" data-testid="controle-detail-corps">
            <Selecteurs
              jours={jours} onJours={changerPeriode}
              ownerId={ownerId} onOwner={changerCommercial}
              segment={segment} onSegment={changerSegment}
              commerciaux={commerciaux} erreurs={chargement ? null : erreurs}
            />
            {donnees ? (
              <div
                className={cn('flex flex-col gap-4 transition-opacity', chargement && 'opacity-60')}
                aria-busy={chargement || undefined}
              >
                <Comparaison verdict={donnees.verdict} />
                {/* La clé suit la DEMANDE (période, commercial), pas la réponse : changer
                    de période ou de commercial referme aussitôt la liste d'un jour,
                    sans attendre le serveur (dont les dates peuvent avoir changé). */}
                <Frise
                  key={`${jours}|${ownerId ?? ''}`}
                  donnees={donnees} ownerId={ownerId} navigate={navigate}
                  rafraichir={rafraichir}
                />
                <Exceptions exceptions={donnees.exceptions} seuils={donnees.seuils} navigate={navigate} />
                <DetailParEtape parType={donnees.par_type} />
                <PremierContactEtResultats donnees={donnees} />
                <CommentLire seuils={donnees.seuils} />
              </div>
            ) : chargement ? (
              <SqueletteDetail />
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
