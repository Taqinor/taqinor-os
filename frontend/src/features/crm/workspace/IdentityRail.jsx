import { useEffect } from 'react'
import { buildWaUrl } from '../../../lib/contactLinks'
import { signalerWhatsAppExemple } from '../../onboarding/priseEnMain/priseEnMainApi'
import useWhatsAppExemple from '../../onboarding/priseEnMain/useWhatsAppExemple'
import useDroitMetier from '../../sav/useDroitMetier' // code fin, sinon palier (HasPermissionOrLegacy)
import { RAISON_WHATSAPP_OPPOSE } from '../stages'
import StageControl from './StageControl'
import ChiffresDossier from './ChiffresDossier'
import PanneauAction from './PanneauAction'
import { getField, leadOppose } from './draftCore'
import { contactDuLead } from './contactLead'
import etatDevisAuto from './etatDevisAuto'
import useOuvrirCalepinage from './useOuvrirCalepinage'
import BadgeParcage from './BadgeParcage'
import RecontactFroid from './RecontactFroid'
import BandeauxIdentite from './BandeauxIdentite'
import SuiviIdentite from './SuiviIdentite'
import lireConception from './lectureConception'
import useAppelLead from './useAppelLead'
import FenetreAppel from './FenetreAppel'
import { jumpToField } from './jumpToField'
import { createPortal } from 'react-dom'

/* Le HAUT de la fiche, sous le bandeau : les alertes, puis les étapes et les chiffres
   du dossier à gauche, la prochaine action à droite. Reste monté tant que la fiche est
   ouverte : il écoute `lw:open-whatsapp` et `lw:open-appel` (par `useAppelLead`).

   TOUTES les sorties et écritures passent par `onAction` (gardé par la fiche) :
   'change-stage' clé, 'refresh', 'signe', 'open-devis', 'set-field' { key, value }.
   CAD152 : seule exception, la fenêtre d'appel guidé écrit une réponse par le chemin de
   la fiche puis demande `onAction('refresh')`.

   Props : state, onAction, onFusion, contact, doublonsEnDirect, historique ;
   compact (téléphone : Appeler et WhatsApp sont dans la barre du pouce) ;
   reloadToken (relit les étapes de suivi) ; onRelanceChanged (après un geste du panneau) ;
   emplacementBandeaux : où poser les bandeaux d'identité, qui arrivent après la fiche —
   un nœud hors du haut, pour qu'ils ne poussent ni la note ni le fil (`null` tant qu'il
   n'est pas monté ; absent : ils restent dans les alertes). */
export default function IdentityRail({
  state, onAction, onFusion, contact, doublonsEnDirect, historique,
  compact = false, reloadToken = 0, onRelanceChanged, onEtape, emplacementBandeaux,
}) {
  const server = state.server || {}
  const leadId = server.id ?? null
  const exemple = !!server.exemple // PEM21 (A-14)
  const prenom = getField(state, 'prenom') || ''
  const nomSeul = getField(state, 'nom') || ''
  const nom = `${nomSeul} ${prenom}`.trim() || 'Lead'
  const { telephone, whatsapp, callPhone, waPhone } = contact ?? contactDuLead(state)
  const oppose = leadOppose(state)
  const pompage = getField(state, 'type_installation') === 'agricole' // ACAL1269
  const peutModifier = useDroitMetier('crm_modifier') // ADRG20
  const devisAuto = etatDevisAuto(server)
  const { conceptionCalepinage } = lireConception(server)
  const calepinage = useOuvrirCalepinage({ leadId, pompage, existe: !!conceptionCalepinage })

  const aDessiner = pompage ? 'Dessiner le champ au sol' : 'Dessiner le toit' // P99-03
  const nomCalepinage = conceptionCalepinage ? 'Ouvrir le calepinage' : aDessiner

  const messageExemple = useWhatsAppExemple(leadId, exemple)
  const openWhatsApp = () => {
    if (oppose) return
    const url = messageExemple || buildWaUrl(waPhone)  // QJR635 — constructeur unique
    if (url) window.open(url, '_blank', 'noopener')
    if (exemple) signalerWhatsAppExemple(leadId) // Z26 A5-01 — texte lu ou non, il est ouvert
  }
  // Z11 A2-07 — la barre du pouce et le panneau passent par le même chemin.
  useEffect(() => {
    window.addEventListener('lw:open-whatsapp', openWhatsApp)
    return () => window.removeEventListener('lw:open-whatsapp', openWhatsApp)
  })
  const appel = useAppelLead({ leadId, callPhone })
  const bandeaux = (
    <BandeauxIdentite
      state={state} leadId={leadId} exemple={exemple} peutModifier={peutModifier}
      onAction={onAction} onFusion={onFusion} doublonsEnDirect={doublonsEnDirect}
    />
  )

  return (
    <div className="lw-dessus" data-testid="lw-identity-rail">
      <div className="lw-alertes">
        {oppose && (
          <p className="lw-alerte-oppose" role="status" data-testid="lw-ne-plus-contacter">
            <strong>Ne plus contacter.</strong> {RAISON_WHATSAPP_OPPOSE}
          </p>
        )}
        {emplacementBandeaux === undefined && bandeaux}
        <BadgeParcage lead={server} />
        {/* Le client d'un lead au Froid répond : un bouton, le serveur rouvre le dossier. */}
        <RecontactFroid lead={server} onDone={() => onAction('cadence-refresh')} />
        {calepinage.chemin && (
          <div className="lw-banner-card lw-banner-card--warning" role="alert" data-testid="lw-calepinage-bloque">
            Le navigateur a bloqué la nouvelle fenêtre.{' '}
            <a href={calepinage.chemin}>Ouvrir le calepinage ici</a>
          </div>
        )}
      </div>

      {emplacementBandeaux && createPortal(bandeaux, emplacementBandeaux)}

      <div className="lw-haut">
        <div className="lw-piece lw-haut-gauche">
          {/* ERR-QAH-CRM-CHATTER-STAGE-CHANGE-MISSING — le PATCH d'étape répond sans
              `chatter_recent` : on enchaîne une relecture, jalon d'étape inclus. */}
          <StageControl
            disabled={!peutModifier} state={state} historique={historique}
            onChangeStage={(key) => {
              Promise.resolve(onAction('change-stage', key)).then(() => onAction('refresh'))
            }}
            onSigne={() => onAction('signe')}
          />
          <ChiffresDossier
            state={state}
            onAjouterFacture={() => jumpToField({ section: 'energie', field: 'lf-facture-hiver' })}
            onOuvrirDevis={() => window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'devis', montrer: true } }))}
            onDevisAuto={() => onAction('open-devis', 'auto')}
            onCalepinage={calepinage.ouvrir}
            calepinageNom={nomCalepinage}
            devisAutoRefus={devisAuto.pret ? null : devisAuto.raison}
          />
        </div>
        <div className="lw-haut-droite">
          <PanneauAction
            key={leadId} leadId={leadId} prenom={prenom} nom={nomSeul}
            telephone={telephone} whatsapp={whatsapp} ville={getField(state, 'ville') || ''}
            nePlusContacter={oppose} exemple={exemple} compact={compact}
            reloadToken={reloadToken} onEtape={onEtape}
            onChanged={(action) => (onRelanceChanged ?? (() => onAction('refresh')))(action)}
            aides={exemple ? { appeler: 'geste-noter-appel', whatsapp: 'geste-envoyer-whatsapp' } : undefined}
          />
          {/* Fiche d'exemple : le geste guidé « fixer un rappel » a son champ sous les yeux. */}
          {exemple && (
            <SuiviIdentite
              state={state} onAction={onAction} peutModifier={peutModifier}
              data-aide="geste-fixer-rappel"
            />
          )}
        </div>
      </div>

      {/* CAD152 — la fenêtre d'appel guidé, posée hors de la fiche. */}
      <FenetreAppel appel={appel} leadId={leadId} nom={nom} callPhone={callPhone} onAction={onAction} />
    </div>
  )
}
