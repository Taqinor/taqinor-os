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
import { useEffect, useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp, ClipboardCheck } from 'lucide-react'
import crmApi from '../../api/crmApi'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui'
import { cn } from '../../lib/cn'
import { safeGet, safeSet } from '../../lib/safeStorage'
import { MOTS_NIVEAU, libelleSegment, nombre } from './controleSuiviTexte'
import {
  Selecteurs, Bandeau, Comparaison,
} from '../../features/crm/relances/controle/BandeauControle'
import {
  Exceptions, DetailParEtape, PremierContactEtResultats, CommentLire, Squelette, SqueletteDetail,
} from '../../features/crm/relances/controle/DetailControle'
import { Frise } from '../../features/crm/relances/controle/ListesControle'

const PERIODE_DEFAUT = 14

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
 *  sans changer ni la période ni le commercial choisis. */
export default function ControleSuiviPanel({ rafraichir = 0, onCommerciaux, onResume } = {}) {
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
        if (Array.isArray(r?.data?.commerciaux)) {
          setCommerciaux(r.data.commerciaux)
          onCommerciaux?.(r.data.commerciaux)  // L5S-134 — la pièce Équipe voisine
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
  }, [cle, jours, ownerId, segment, onCommerciaux])

  const chargement = resultat.cle !== cle
  const { donnees, erreurs, panne } = resultat

  // Le résumé d'une ligne du bloc replié (écran étroit) : le niveau et les retards SERVIS.
  const mot = MOTS_NIVEAU[donnees?.verdict?.niveau]
  const retards = Number(donnees?.exceptions?.en_retard?.total) || 0
  const servi = mot ? [mot, retards > 0 && `${nombre(retards)} en retard`].filter(Boolean).join(' · ') : null
  const resume = panne ? 'Indisponible' : servi
  useEffect(() => { onResume?.(resume) }, [resume, onResume])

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
