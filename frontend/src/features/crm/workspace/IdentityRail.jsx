import { useEffect } from 'react'
import {
  Badge,
  Avatar, AvatarFallback,
  Popover, PopoverTrigger, PopoverContent,
} from '../../../ui'
import { initials } from '../../../ui/Avatar'
import { normalizePhoneE164 } from '../../../lib/format'
import { buildWaUrl } from '../../../lib/contactLinks'
import { signalerWhatsAppExemple } from '../../onboarding/priseEnMain/priseEnMainApi'
import useWhatsAppExemple from '../../onboarding/priseEnMain/useWhatsAppExemple'
import useDroitMetier from '../../sav/useDroitMetier' // code fin, sinon palier (HasPermissionOrLegacy)
import ScoreBadge from '../ScoreBadge'
import StageControl from './StageControl'
import { getField, leadOppose } from './draftCore'
import { releveEauRequis } from './missingFields'
import BadgeParcage from './BadgeParcage'
import RecontactFroid from './RecontactFroid'
import BandeauxIdentite from './BandeauxIdentite'
import SuiviIdentite from './SuiviIdentite'
import PucesIdentite from './PucesIdentite'
import lireConception from './lectureConception'
import FaitsIdentite from './FaitsIdentite'
import ActionsIdentite from './ActionsIdentite'
import { catalogueCiBloque, raisonCatalogueCi } from './devisTabLogique'
import useAppelLead from './useAppelLead'
import FenetreAppel from './FenetreAppel'

// Rail identité (zone gauche, 288px) : tout ce qu'on regarde AVANT d'appeler.
// Bannières intelligentes (LW18) · identité + contact cliquable (LW14) · étape
// (LW16 StageControl) · score expliqué (LW17) · triade responsable/prochaine
// action/relance (LW15) · chips de préparation QX28 (LW14) · pile d'actions
// (LW14).
//
// Contrat de props (blueprint D4 / lane 1) : { state, onAction, users,
// archiveBusy }. Lecture des champs via getField (brouillon-sur-serveur) ; les
// richesses serveur brutes (devis_auto, roof_point, client, score_reasons,
// next_activity, stage_since_days…) sur state.server. TOUTES les sorties/
// mutations passent par onAction (routé leaveGuard par le shell) — jamais de
// navigation/patch direct ici. Les liens tel:/wa.me et l'ouverture de la fiche
// client (nouvel onglet) n'altèrent pas le lead → hors garde de sortie.
// CAD152 — seule exception documentée : le panneau d'appel guidé écrit une
// réponse par le chemin de la fiche (PATCH, erreur sous le champ) puis
// demande `onAction('refresh')`, pour que le brouillon relise le serveur.
//
// Extensions onAction que le shell doit câbler (au-delà du contrat existant) :
//   'set-field' { key, value } → setField(key, value)  (responsable, relance)
//   'change-stage' key         → draft.changeStage(key) (StageControl)

export default function IdentityRail({ state, onAction, onFusion, users = [], archiveBusy = false }) {
  const server = state.server || {}

  // ── Identité ───────────────────────────────────────────────────────────────
  const prenom = getField(state, 'prenom') || ''
  const nom = `${getField(state, 'nom') || ''} ${prenom}`.trim() || 'Lead'
  const societe = getField(state, 'societe')
  const ville = getField(state, 'ville')
  const sub = [societe, ville].filter(Boolean).join(' · ')
  const archived = !!server.is_archived
  // PEM21 (A-14) — fiche d'exemple : les gestes d'une vraie fiche ne s'offrent pas.
  const exemple = !!server.exemple

  const leadId = server.id ?? null

  // ── Score + raisons (LW17) ──────────────────────────────────────────────────
  const hasScore = server.score != null || server.score_label != null
  const scoreReasons = Array.isArray(server.score_reasons) ? server.score_reasons : []

  // ── Contact (liens directs — jamais de mutation du lead) ────────────────────
  const telephone = (getField(state, 'telephone') || '').trim()
  const whatsapp = (getField(state, 'whatsapp') || '').trim()
  const email = (getField(state, 'email') || '').trim()
  const gpsLat = getField(state, 'gps_lat')
  const gpsLng = getField(state, 'gps_lng')
  const hasGps = gpsLat != null && gpsLat !== '' && gpsLng != null && gpsLng !== ''
  const callPhone = telephone || whatsapp
  // LW7 — bouton WhatsApp armé UNIQUEMENT sur un numéro normalisable (sinon
  // null). 25/08/2026 — E.164 générale : un numéro étranger arme aussi.
  const waPhone = normalizePhoneE164(whatsapp || telephone)
  // La raison d'un bouton grisé, écrite à côté (« invalide » seulement quand un numéro existe).
  const raisonNumero = !callPhone ? 'Aucun numéro sur cette fiche'
    : (!waPhone ? 'Numéro de téléphone invalide' : null)
  const oppose = leadOppose(state)

  // ── Préparation (chips QX28) ────────────────────────────────────────────────
  // ACAL1269 — pompage : ni toit ni facture d'électricité (champ au sol, gasoil).
  const pompage = getField(state, 'type_installation') === 'agricole'
  // ALEA50 — « prêt » inclut le catalogue C&I (postes fixes sans prix).
  const catalogueBloque = catalogueCiBloque(server.devis_auto)
  // T4-U3-017 — l'avertissement SERVI (kWh contredit par les factures, ACVI97) : pas « prêt », la raison nommée.
  const kwhContredit = server.avertissements?.kwh_factures || null
  const releveEau = releveEauRequis(server.devis_auto) // R11-30 — le moteur refuserait : pas « prêt »
  const devisReady = !!(server.devis_auto && server.devis_auto.pret) && !catalogueBloque && !kwhContredit && !releveEau
  const devisNotReadyMsg = kwhContredit || (catalogueBloque && raisonCatalogueCi(server.devis_auto))
    || (server.devis_auto && server.devis_auto.message) || releveEau?.message
    || 'Renseignez la facture du lead pour activer le devis automatique.'

  const peutReassigner = useDroitMetier('crm_reassign'), peutModifier = useDroitMetier('crm_modifier') // ADRG20
  const lecture = lireConception(server)
  const { conceptionCalepinage } = lecture

  // ── Actions ─────────────────────────────────────────────────────────────────
  const alreadyClient = !!server.client
  const messageExemple = useWhatsAppExemple(leadId, exemple)
  const openWhatsApp = () => {
    if (oppose) return
    const url = messageExemple || buildWaUrl(waPhone)  // QJR635 — constructeur unique
    if (url) window.open(url, '_blank', 'noopener')
    if (exemple) signalerWhatsAppExemple(leadId) // Z26 A5-01 — texte lu ou non, il est ouvert
  }
  // Z11 A2-07 — la barre-pouce mobile passe par le même chemin que ce bouton.
  useEffect(() => {
    window.addEventListener('lw:open-whatsapp', openWhatsApp)
    return () => window.removeEventListener('lw:open-whatsapp', openWhatsApp)
  })
  const appel = useAppelLead({ leadId, callPhone })
  const { setPanneauAppel, call } = appel

  return (
    <>
    <aside className="lw-zone lw-rail-identity" data-testid="lw-identity-rail">
      <BandeauxIdentite
        state={state} leadId={leadId} exemple={exemple} peutModifier={peutModifier}
        onAction={onAction} onFusion={onFusion}
      />

      {/* Identité */}
      <header className="lw-rail-head">
        <Avatar size="lg" className="lw-rail-avatar">
          <AvatarFallback>{initials(nom)}</AvatarFallback>
        </Avatar>
        <div className="lw-rail-headtext">
          <p className="lw-rail-name">
            {nom}
            {archived && <span className="lw-rail-archived">Archivé</span>}
          </p>
          {sub && <p className="lw-rail-sub">{sub}</p>}
        </div>
      </header>

      {/* Étape + pourrissement (LW16) — le changement passe par le moteur
          (onAction('change-stage')) ; SIGNED ouvre la signature.
          ERR-QAH-CRM-CHATTER-STAGE-CHANGE-MISSING (28/09/2026) — le PATCH
          d'étape répond avec le sérialiseur d'ÉCRITURE (sans
          `chatter_recent`, LW30 ne l'embarque qu'au RETRIEVE) : SET_SERVER
          remplace `state.server` tel quel, donc « Historique » et « Historique
          en un coup d'œil » (qui retombent tous deux sur `chatter_recent`
          quand `historique` top-level est encore vide) se vident jusqu'au
          rechargement — alors que le serveur a bien écrit l'entrée « Étape :
          … ». On enchaîne un onAction('refresh') (GET détail complet, même
          geste que CAD152 après une réponse du panneau d'appel) pour
          rapporter `chatter_recent` À JOUR, jalon d'étape inclus. */}
      <StageControl
        disabled={!peutModifier}
        state={state}
        onChangeStage={(key) => {
          Promise.resolve(onAction('change-stage', key)).then(() => onAction('refresh'))
        }}
        onSigne={() => onAction('signe')}
      />

      <BadgeParcage lead={server} />
      {/* Le client d'un lead au Froid répond : un bouton, le serveur rouvre le dossier. */}
      <RecontactFroid lead={server} onDone={() => onAction('cadence-refresh')} />
      {/* Score expliqué (LW17) : popover des raisons (score_reasons). */}
      {hasScore && (
        <div className="lw-rail-score">
          <span className="lw-rail-label">Score</span>
          <Popover>
            <PopoverTrigger asChild>
              <ScoreBadge lead={server} asTrigger />
            </PopoverTrigger>
            <PopoverContent align="start" className="lw-rail-score-pop">
              <p className="lw-rail-score-title">Score de qualité — <span className="num">{server.score ?? 0}/100</span></p>
              {scoreReasons.length > 0 ? (
                <ul className="lw-rail-score-reasons">
                  {scoreReasons.map((r, i) => (
                    <li key={r.facteur ?? i}>
                      <Badge tone={r.points >= 0 ? 'success' : 'danger'}>
                        {r.points >= 0 ? '+' : ''}{r.points}
                      </Badge>
                      <span>{r.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="lw-rail-score-empty">Aucun facteur détaillé pour ce lead.</p>
              )}
              <p className="lw-rail-score-foot">Le score se recalcule à chaque modification.</p>
            </PopoverContent>
          </Popover>
        </div>
      )}

      {/* Contact cliquable */}
      {(callPhone || email || hasGps) && (
        <div className="lw-rail-contact">
          {callPhone && (
            <a
              className="lw-rail-contact-link" href={`tel:${callPhone}`}
              data-aide={exemple ? 'geste-noter-appel' : undefined}
              onClick={(e) => {
                if (!leadId) return
                e.preventDefault()
                setPanneauAppel(true)
              }}
            >
              ☎ {callPhone}
            </a>
          )}
          {email && (
            <a className="lw-rail-contact-link" href={`mailto:${email}`}>
              ✉ {email}
            </a>
          )}
          {hasGps && (
            <a
              className="lw-rail-contact-link lw-gps-link"
              href={`https://www.google.com/maps?q=${gpsLat},${gpsLng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              📍 Voir sur la carte
            </a>
          )}
        </div>
      )}

      <SuiviIdentite
        state={state} users={users} onAction={onAction} exemple={exemple}
        peutReassigner={peutReassigner} peutModifier={peutModifier}
        aideRappel={exemple ? 'geste-fixer-rappel' : undefined}
      />

      <PucesIdentite
        server={server} pompage={pompage} lecture={lecture}
        devisReady={devisReady} devisNotReadyMsg={devisNotReadyMsg}
      />

      <FaitsIdentite state={state} conceptionCalepinage={conceptionCalepinage} />

      <ActionsIdentite
        leadId={leadId} exemple={exemple} archived={archived} alreadyClient={alreadyClient}
        pompage={pompage} hasGps={hasGps} conceptionCalepinage={conceptionCalepinage}
        devisReady={devisReady} devisNotReadyMsg={devisNotReadyMsg}
        oppose={oppose} waPhone={waPhone} callPhone={callPhone} raisonNumero={raisonNumero}
        aideWhatsApp={exemple ? 'geste-envoyer-whatsapp' : undefined}
        onWhatsApp={openWhatsApp} onCall={call} onAction={onAction}
        peutModifier={peutModifier} archiveBusy={archiveBusy}
      />
    </aside>

    {/* CAD152 — le panneau d'appel guidé, portalisé hors du rail (288 px :
        trop étroit pour un script et ses questions). Une réponse écrite
        rafraîchit la fiche par le moteur (`onAction('refresh')`) : le
        brouillon relit la valeur et le score recalculés par le serveur. */}
    <FenetreAppel appel={appel} leadId={leadId} nom={nom} callPhone={callPhone} onAction={onAction} />

    </>
  )
}
