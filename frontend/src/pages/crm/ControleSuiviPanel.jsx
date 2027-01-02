// COCKPIT-CONTRÔLE (fondateur, 30/09/2026 : « … to make reading the data and if
// the commercial did everything as she should ») — le bloc « Contrôle du suivi »
// du cockpit CRM : UNE lecture répond à « ce qui devait être fait l'a-t-il été ? ».
//
// Deux lecteurs, un même écran (décision de transparence CKP3/CKP5) : la
// commerciale traite sa journée dans « À faire aujourd'hui », le responsable lit ici, en
// quelques secondes, ce qui a été fait, tardé ou oublié. Même bloc pour tous les
// rôles : seule la portée serveur (`scope_queryset` via le lead) borne la lecture ;
// une seule ligne d'aide (sous « Fiches sans prochaine étape ») est réservée au
// responsable / à l'admin, car la carte qu'elle vise ne s'affiche que pour eux.
//
// L5S-160 — la PIÈCE de la colonne : le titre, le verdict en une ligne, les grands
// chiffres SERVIS (`exceptions.*.total`) et « Voir le détail ». Replié par défaut :
// le bandeau, la phrase de la période, les sélecteurs, la comparaison, la frise, les listes d'exceptions, le détail par étape, le premier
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
import { useContext, useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import crmApi from '../../api/crmApi'
import { Badge, Button } from '../../ui'
import { cn } from '../../lib/cn'
import { safeGet, safeSet } from '../../lib/safeStorage'
import { MOTS_NIVEAU, libelleSegment, nombre, phrasePortee, pl } from './controleSuiviTexte'
import {
  Selecteurs, Bandeau, Comparaison,
} from '../../features/crm/relances/controle/BandeauControle'
import {
  Exceptions, DetailParEtape, PremierContactEtResultats, CommentLire, Squelette, SqueletteDetail,
} from '../../features/crm/relances/controle/DetailControle'
import PageControle from '../../features/crm/relances/controle/PageControle'
import PanneauControle from '../../features/crm/relances/controle/PanneauControle'
import { pointsDuControle, usePublierPoints } from '../../features/crm/relances/controle/pointsControle'
import { Frise } from '../../features/crm/relances/controle/ListesControle'
import SigneEtat from '../../features/crm/relances/SigneEtat'
import { PieceRepliee } from '../../features/crm/relances/marqueSuivi'

const PERIODE_DEFAUT = 14

/* L5S-160 — les grands chiffres de la pièce : ceux de la maquette que le contrat
   sert, lus tels quels. « Décision attendue » n'est pas servie : absente. */
// Le signe du suivi pour chaque niveau servi ; un niveau inconnu reste un mot.
const ETATS = { ok: 'ok', attention: 'surveiller', alerte: 'regler' }

const CHIFFRES = [
  { cle: 'en_retard', testId: 'controle-chiffre-retard', un: 'étape en retard', plusieurs: 'étapes en retard' },
  { cle: 'sans_prochaine_etape', testId: 'controle-chiffre-sans-suite', un: 'fiche sans suite', plusieurs: 'fiches sans suite' },
  // L5S-160 — une part des tâches en attente, jamais un retard de plus : une question de prix en retard est déjà
  // dans le premier nombre, et le titre « points à voir » ne l'ajoute pas.
  {
    cle: 'taches_en_attente', lire: (bloc) => bloc?.decisions_attendues, testId: 'controle-chiffre-decisions',
    un: 'décision attendue', plusieurs: 'décisions attendues',
    parmi: (bloc) => (bloc.decisions_attendues > 0 && bloc.total > 0 ? `parmi ${nombre(bloc.total)} ${pl(bloc.total, 'tâche', 'tâches')} en attente` : null),
  },
]

// Le détail (sélecteurs, frise, listes…) est REPLIÉ par défaut ; le choix de
// l'utilisateur est mémorisé PAR NAVIGATEUR (jamais par rôle), avec l'aide
// défensive du dépôt (`lib/safeStorage`) : un stockage indisponible = replié.
const CLE_DETAIL = 'crm.cockpit.controle.detail'
const lireDetailOuvert = () => safeGet(CLE_DETAIL) === true

/** AGR543 — l'écho `segment` d'une réponse (contrat controle_suivi.json), ou `null`. */
function donneesSegment(donnees) {
  const valeur = donnees?.segment
  return typeof valeur === 'string' && valeur ? valeur : null
}

/** `rafraichir` : un compteur que la page incrémente quand la file voisine vient d'écrire
 *  (une étape traitée, reportée, une cadence arrêtée…) — le bloc relit alors le serveur,
 *  sans changer ni la période ni le commercial choisis. `pleine` (L5S-161) : le même
 *  contrôle en page entière, avec ses listes et leurs gestes ; `depart` : les filtres de la pièce qui
 *  l'a ouvert par-dessus la file, pour annoncer les mêmes nombres. `onEcrit` : un geste a écrit. */
export default function ControleSuiviPanel({
  rafraichir = 0, onCommerciaux, onResume, onEcrit, pleine = false, depart = null,
} = {}) {
  const navigate = useNavigate()
  const repliee = useContext(PieceRepliee)
  const [jours, setJours] = useState(depart?.jours ?? PERIODE_DEFAUT)
  // `null` = toute l'équipe ; sinon l'identifiant du commercial servi par le
  // serveur (jamais un nom écrit dans le code).
  const [ownerId, setOwnerId] = useState(depart?.ownerId ?? null)
  // AGR543 — `null` = tous les segments (aucun paramètre envoyé).
  const [segment, setSegment] = useState(depart?.segment ?? null)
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
        if (Array.isArray(r?.data?.commerciaux)) {
          setCommerciaux(r.data.commerciaux)
        }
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
  // Ouvert par-dessus la file, c'est la pièce dessous qui tient le compte du rail.
  usePublierPoints(donnees, !panne && !depart && ownerId === null && segment === null)

  // L5S-160 — la ligne du bloc replié (écran étroit) : le signe du niveau SERVI et le compte du rail. Aucun point mais
  // un niveau qui n'est pas « ok » (une tâche qui attend) : son mot, jamais « rien à signaler ».
  const niveauServi = donnees?.verdict?.niveau
  const points = donnees ? pointsDuControle(donnees) : 0
  const etatResume = panne ? null : ETATS[niveauServi] ?? null
  const resume = panne ? 'indisponible, réessayer'
    : !MOTS_NIVEAU[niveauServi] ? null
      : points > 0 ? `${nombre(points)} ${pl(points, 'point à voir', 'points à voir')}`
        : niveauServi === 'ok' ? 'rien à signaler' : MOTS_NIVEAU[niveauServi].toLowerCase()
  useEffect(() => { onResume?.(resume && { etat: etatResume, texte: resume }) }, [etatResume, resume, onResume])

  // AGR543 — le titre dit le segment SERVI (écho du serveur), jamais le choix
  // local seul : un refus ou une réponse en retard ne ment pas sur le filtre.
  const segmentServi = donneesSegment(resultat.donnees)

  // La pièce Équipe voisine : la même réponse, aucune lecture de plus. Retards = les étapes en
  // retard MAINTENANT servies par personne (`par_commercial`), dans l'ordre de `commerciaux`
  // (aucun classement) ; absents pour `hors_role`. Elle apprend aussi le segment et la panne.
  useEffect(() => {
    if (!donnees) return
    const par = donnees.raison === 'hors_role' ? [] : (donnees.par_commercial ?? [])
    onCommerciaux?.(
      commerciaux.map((c) => ({ ...c, retards: par.find((p) => p.id === c.id)?.en_retard_actuel })),
      { segment: segmentServi ? libelleSegment(segmentServi) : null, perime: panne },
    )
  }, [commerciaux, donnees, segmentServi, panne, onCommerciaux])

  const changerPeriode = (v) => { setJours(v) }
  const changerCommercial = (v) => { setOwnerId(v) }
  const changerSegment = (v) => { setSegment(v) }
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

  // Qui n'a rien à suivre (`hors_role`) reçoit des zéros que rien n'a comptés : aucun chiffre.
  const chiffres = !donnees || donnees.raison === 'hors_role' ? [] : CHIFFRES
    .map((c) => ({ ...c, bloc: donnees.exceptions?.[c.cle] }))
    .map((c) => ({ ...c, total: c.lire ? c.lire(c.bloc) : c.bloc?.total }))
    .filter((c) => typeof c.total === 'number')
  // Détail déplié : le verdict est dit par son bandeau, une seule fois.
  const niveau = donnees?.verdict?.niveau
  const signe = !detailOuvert && donnees
    ? { etat: ETATS[niveau] ?? null, mot: MOTS_NIVEAU[niveau] ?? (niveau ? `Niveau « ${niveau} »` : 'Niveau inconnu') }
    : null

  const etat = chargement && !donnees ? (
    <Squelette />
  ) : !chargement && panne && !donnees ? (
    <div className="flex flex-wrap items-center gap-2" data-testid="controle-panne">
      <p className="text-sm text-muted-foreground">Indisponible pour le moment.</p>
      <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>
        Réessayer
      </Button>
    </div>
  ) : donnees && !chargement && panne ? (
    <div className="flex flex-wrap items-center gap-2" role="status" data-testid="controle-pas-a-jour">
      <span className="text-sm text-muted-foreground">Pas à jour — le serveur n’a pas répondu.</span>
      <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>
        Réessayer
      </Button>
    </div>
  ) : null

  const selecteurs = (
    <Selecteurs
      jours={jours} onJours={changerPeriode}
      ownerId={ownerId} onOwner={changerCommercial}
      segment={segment} onSegment={changerSegment}
      commerciaux={commerciaux} erreurs={chargement ? null : erreurs}
    />
  )
  if (pleine) {
    return (
      <PageControle
        donnees={donnees} commerciaux={commerciaux} ownerId={ownerId}
        filtres={{ jours, owner: ownerId ?? undefined, segment: segment ?? undefined }}
        version={`${tentative}|${rafraichir}`} rafraichir={`${tentative}|${rafraichir}`}
        navigate={navigate} onEcrit={() => { setTentative((t) => t + 1); onEcrit?.() }}
        selecteurs={selecteurs} etat={<>{etat}{!donnees && selecteurs}</>}
      />
    )
  }

  return (
    <div className="cs-controle" data-testid="controle-suivi-panel">
      <div className="cs-carte__tete">
        <h2 className={repliee ? 'sr-only' : 'cs-carte__titre'}>Contrôle{' '}<span className="sr-only">du suivi</span></h2>
        {signe && (
          <span
            role="status" className="cs-controle__verdict"
            data-testid="controle-verdict" data-niveau={donnees.verdict?.niveau}
          >
            {signe.etat
              ? <SigneEtat etat={signe.etat}>{signe.mot}</SigneEtat>
              : signe.mot}
          </span>
        )}
        <button
          type="button" className="cs-carte__lien focus-ring"
          aria-expanded={detailOuvert} aria-controls={idDetail} onClick={basculerDetail}
          data-testid="controle-bascule-detail"
        >
          {detailOuvert ? 'Masquer le détail' : 'Voir le détail'}
        </button>
        <PanneauControle onEcrit={() => { setTentative((t) => t + 1); onEcrit?.() }}>
          {(signaler) => <ControleSuiviPanel pleine depart={{ jours, ownerId, segment }} onEcrit={signaler} />}
        </PanneauControle>
      </div>
      {(commercialActif || segmentServi) && (
        <div className="flex flex-wrap gap-2">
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
      )}

      {/* Le chargement et la panne se disent dans la pièce, détail replié ou non :
          une panne n'est jamais « rien à signaler ». */}
      {etat}

      {chiffres.length > 0 && (
        <ul
          className={cn('cs-controle__chiffres transition-opacity', chargement && 'opacity-60')}
          aria-busy={chargement || undefined}
        >
          {chiffres.map((c) => (
            <li key={c.cle} data-testid={c.testId}>
              <span className="cs-controle__nombre">{nombre(c.total)}</span>{' '}
              <span className="cs-controle__nom">{c.total > 1 ? c.plusieurs : c.un}</span>
              {c.parmi?.(c.bloc) && <>{' '}<span className="cs-controle__parmi">{c.parmi(c.bloc)}</span></>}
            </li>
          ))}
        </ul>
      )}

      {detailOuvert && (
        <div id={idDetail} className="flex flex-col gap-4" data-testid="controle-detail-corps">
          <p className="text-sm text-muted-foreground">
            Ce qui devait être fait l&apos;a-t-il été ?{' '}
            <span data-testid="controle-portee">{phrasePortee(donnees?.portee)}</span>
          </p>
          {donnees && (
            <div
              className={cn('transition-opacity', chargement && 'opacity-60')}
              aria-busy={chargement || undefined}
            >
              <Bandeau donnees={donnees} />
            </div>
          )}
          {selecteurs}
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
    </div>
  )
}
