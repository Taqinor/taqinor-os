import { createPortal } from 'react-dom'
import useDroitMetier from '../../sav/useDroitMetier' // code fin, sinon palier (HasPermissionOrLegacy)
import { devisRetenu, RAISON_WHATSAPP_OPPOSE } from '../stages'
import StageControl from './StageControl'
import ChiffresDossier from './ChiffresDossier'
import { constatCatalogueCi } from './devisTabLogique'
import PanneauAction from './PanneauAction'
import { getField, leadOppose } from './draftCore'
import { contactDuLead, refusWhatsApp } from './contactLead'
import etatDevisAuto from './etatDevisAuto'
import useRegleReglages from './useRegleReglages'
import LiensReglagesCi from './LiensReglagesCi'
import useOuvrirCalepinage from './useOuvrirCalepinage'
import BadgeParcage from './BadgeParcage'
import RecontactFroid from './RecontactFroid'
import BandeauxIdentite from './BandeauxIdentite'
import SuiviIdentite from './SuiviIdentite'
import lireConception from './lectureConception'
import useAppelLead from './useAppelLead'
import FenetreAppel from './FenetreAppel'
import { jumpToField } from './jumpToField'

/* Le HAUT de la fiche, sous le bandeau : les alertes, puis les étapes et les chiffres
   du dossier à gauche, la prochaine action à droite. Reste monté tant que la fiche est
   ouverte : il écoute `lw:open-appel` (par `useAppelLead`) ; `lw:open-whatsapp` est
   écouté par `PanneauAction` (message préparé).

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
  compact = false, reloadToken = 0, onRelanceChanged, onEtape, placeChiffres, emplacementBandeaux,
}) {
  const server = state.server || {}
  const leadId = server.id ?? null
  const exemple = !!server.exemple // PEM21 (A-14)
  const prenom = getField(state, 'prenom') || ''
  const nomSeul = getField(state, 'nom') || ''
  const nom = `${nomSeul} ${prenom}`.trim() || 'Lead'
  const { telephone, whatsapp, callPhone } = contact ?? contactDuLead(state)
  const oppose = leadOppose(state)
  const pompage = getField(state, 'type_installation') === 'agricole' // ACAL1269
  const peutModifier = useDroitMetier('crm_modifier') // ADRG20
  const devisAuto = etatDevisAuto(server, useRegleReglages())
  const { conceptionCalepinage } = lireConception(server)
  const calepinage = useOuvrirCalepinage({ leadId, pompage, existe: !!conceptionCalepinage })

  const aDessiner = pompage ? 'Dessiner le champ au sol' : 'Dessiner le toit' // P99-03
  const nomCalepinage = conceptionCalepinage ? 'Ouvrir le calepinage' : aDessiner

  const appel = useAppelLead({ leadId, callPhone })
  const bandeaux = (
    <BandeauxIdentite
      state={state} leadId={leadId} exemple={exemple} peutModifier={peutModifier}
      onAction={onAction} onFusion={onFusion} doublonsEnDirect={doublonsEnDirect}
    />
  )

  // L5F-240 — au téléphone, la même pièce est posée dans le groupe « Devis et conception ».
  // L'onglet Devis y offre déjà « Devis automatique » et son refus : ni redit ni doublé.
  const dansLeGroupe = placeChiffres !== undefined
  const chiffres = (
    <ChiffresDossier
      state={state}
      onAjouterFacture={() => jumpToField({ section: 'energie', field: 'lf-facture-hiver' })}
      onOuvrirDevis={() => window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'devis', montrer: true } }))}
      onDevisAuto={dansLeGroupe ? undefined : () => onAction('open-devis', 'auto')}
      onCalepinage={calepinage.ouvrir}
      calepinageNom={nomCalepinage}
      devisAutoRefus={devisAuto.pret ? null : devisAuto.raison}
      devisAutoRefusDit={devisAuto.reglage
        ? <>{constatCatalogueCi(server.devis_auto)} — à régler dans <LiensReglagesCi />.</> : null}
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
          {placeChiffres === undefined ? chiffres : placeChiffres && createPortal(chiffres, placeChiffres)}
        </div>
        <div className="lw-haut-droite">
          <PanneauAction
            key={leadId} leadId={leadId} prenom={prenom} nom={nomSeul}
            telephone={telephone} whatsapp={whatsapp} ville={getField(state, 'ville') || ''}
            nePlusContacter={oppose} refus={refusWhatsApp(state)} exemple={exemple} compact={compact}
            reloadToken={reloadToken} onEtape={onEtape}
            signe={devisRetenu(state.server)?.statut === 'accepte'}
            lead={state.server}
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
