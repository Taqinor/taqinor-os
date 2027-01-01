import { useState } from 'react'
import {
  Button, IconButton,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../ui'
import { useCarteDoree } from '../../onboarding/priseEnMain/commun'
import { toast } from '../../../ui/confirm'
import { EVENEMENT_OUVRIR } from '../../ia/copilotMessages'
// CALX47 — la porte du module Calepinage, ouverte depuis la fiche du lead.
import calepinageApi from '../../../api/calepinageApi'
import { RAISON_WHATSAPP_OPPOSE } from '../stages'

// AIC34 — ouvre le Copilote avec le lead courant (aucun appel réseau ici : le
// panneau reçoit l'événement et envoie la question avec son contexte, AIC9).
function demanderALAssistant(leadId) {
  window.dispatchEvent(new CustomEvent(EVENEMENT_OUVRIR, {
    detail: {
      ecran: window.location.pathname,
      lead_id: leadId,
      question: 'Résume-moi ce lead avant mon appel',
      envoyer: true,
    },
  }))
}

// L5F-202 — la pile d'actions du rail : WhatsApp, devis, calepinage, menu « ⋯ ».
export default function ActionsIdentite({
  leadId, exemple, archived, alreadyClient, pompage, hasGps, conceptionCalepinage,
  devisReady, devisNotReadyMsg, oppose, waPhone, callPhone, raisonNumero,
  'data-aide': aideWhatsApp, onWhatsApp, onCall, onAction, peutModifier, archiveBusy,
}) {
  const carteDoree = useCarteDoree() // un seul doré à l'écran : celui du geste guidé

  /* CALX47 — « Ouvrir dans le module Calepinage ».
     La porte serveur est IDEMPOTENTE : un lead qui a déjà un calepinage
     ouvert reçoit CELUI-LÀ, jamais un second. L'atelier s'ouvre dans un
     NOUVEL onglet — comme la fiche client (LW14) : ce geste ne touche pas le
     brouillon du lead, il n'a donc rien à faire passer par la garde de
     sortie. Le refus du serveur est affiché tel quel, précédé du nom du geste
     — jamais un « non enregistré » générique. */
  // MAJEUR2b — fenêtre bloquée : l'écran le dit et donne le lien direct (même onglet, comme la référence de la fiche).
  const [calepinageBloque, setCalepinageBloque] = useState(null)   // { leadId, chemin }
  const ouvrirModuleCalepinage = async () => {
    setCalepinageBloque(null)
    // ACAL1271 — Safari iOS bloque un window.open posé après un await : l'onglet
    // est pré-ouvert ICI, dans le tap (patron VX48), puis dirigé vers l'atelier.
    // Sans `noopener` (il rendrait null) ; le lien opener est coupé à la main.
    const onglet = window.open('', '_blank')
    if (onglet) {
      try { onglet.opener = null } catch (err) {
        console.warn('IdentityRail.ouvrirModuleCalepinage : lien opener non coupé (l’onglet s’ouvre quand même)', err)
      }
    }
    try {
      const res = await calepinageApi.calepinages.depuisLead(leadId)
      const id = res?.data?.calepinage
      if (!id) {
        onglet?.close()
        toast.error('Module Calepinage : le serveur n’a rendu aucun '
          + 'calepinage — rien n’a été ouvert.')
        return
      }
      // P99-03 — pompage sans calepinage encore : l'atelier s'ouvre sur le champ au sol.
      const chemin = `/calepinage/${id}${!conceptionCalepinage && pompage ? '?onglet=terrain' : ''}`
      if (onglet) onglet.location.href = chemin
      else {
        window.open(chemin, '_blank', 'noopener')   // dernier essai : avec `noopener` son succès ne se lit pas
        setCalepinageBloque({ leadId, chemin })
      }
    } catch (err) {
      onglet?.close()
      const corps = err?.response?.data
      const motif = typeof corps === 'string'
        ? corps
        : (corps?.lead ?? corps?.company ?? corps?.detail)
      toast.error(`Module Calepinage : ${
        Array.isArray(motif) ? motif.join(' ') : (motif
          || 'le calepinage n’a pas pu être ouvert.')}`)
    }
  }

  // LWC2 — 2 actions primaires + un menu « ⋯ » pour le reste. « WhatsApp »
  // disparaît sous 768 px : la barre-pouce mobile (LeadWorkspace LW34) la
  // porte déjà — c'était un doublon, pas une commodité. Les handlers sont
  // EXACTEMENT ceux de l'ancienne pile (archiveBusy compris).
  return (
    <>
      {calepinageBloque && calepinageBloque.leadId === leadId && (
        <div className="lw-banner-card lw-banner-card--warning" role="alert" data-testid="lw-calepinage-bloque">
          Le navigateur a bloqué la nouvelle fenêtre.{' '}
          <a href={calepinageBloque.chemin}>Ouvrir le calepinage ici</a>
        </div>
      )}
      {oppose && <p className="gen-hint">{RAISON_WHATSAPP_OPPOSE}</p>}
      <div className="lw-rail-actions">
        {!oppose && (
          <Button
            type="button"
            variant="success"
            className="lw-rail-actions-wa"
            disabled={!waPhone}
            onClick={onWhatsApp}
            data-aide={aideWhatsApp} data-aide-dore={exemple ? '' : undefined}
            title={waPhone ? 'Ouvrir WhatsApp avec ce contact' : raisonNumero}
          >
            🟢 WhatsApp
          </Button>
        )}
        <Button
          type="button"
          disabled={!devisReady}
          onClick={() => onAction('open-devis', 'auto')}
          variant={carteDoree ? 'outline' : 'default'}
          title={devisReady ? 'Créer le devis automatique (affiché ici)' : devisNotReadyMsg}
          // Nom accessible CANONIQUE — le libellé visuel est raccourci pour le
          // rail de 288px, mais le contrat e2e/lecteur d'écran garde
          // « Devis automatique » (classe de bug #29 : dérive de nom accessible).
          // Il COMMENCE par le libellé affiché : axe-core 4.14 compare par mots
          // entiers, « auto » n'est pas « automatique » (label-content-name-mismatch).
          aria-label="Devis auto — Devis automatique"
        >
          ⚡ Devis auto
        </Button>
        {/* ACAL904 — l'UNIQUE porte du calepinage, visible sans menu, sans
            condition de facture (D-ACAL-12 : le même calepinage à chaque fois). */}
        {!exemple && (
          <Button
            type="button"
            variant="outline"
            disabled={!leadId}
            onClick={ouvrirModuleCalepinage}
            title={conceptionCalepinage
              ? `Ouvrir le calepinage ${conceptionCalepinage.reference || `CAL-${conceptionCalepinage.id}`} de ce lead`
              : `Ouvrir le calepinage de ce lead pour dessiner son ${pompage ? 'champ au sol' : 'toit'}`}
          >
            {conceptionCalepinage ? 'Ouvrir le calepinage' : `Dessiner le ${pompage ? 'champ au sol' : 'toit'}${hasGps ? ' 📍' : ''}`}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              type="button"
              variant="outline"
              label="Plus d'actions"
              className="lw-rail-actions-more"
            >
              <span aria-hidden="true">⋯</span>
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="lw-rail-actions-menu">
            <DropdownMenuItem
              disabled={!callPhone}
              onSelect={onCall}
              title={callPhone ? 'Appeler ce contact' : raisonNumero}
            >
              ☎ Appeler
            </DropdownMenuItem>
            {!exemple && (
              <>
                <DropdownMenuItem
                  disabled={!leadId}
                  onSelect={() => demanderALAssistant(leadId)}
                  title="Ouvrir l'assistant avec ce lead : résumé avant l'appel"
                >
                  Demander à l'assistant
                </DropdownMenuItem>
                {/* ACAL904 — plus de portes jumelles ici : « Dessiner le toit »
                    (bouton visible ci-dessus) est l'unique porte du calepinage ;
                    l'ancienne « Concevoir la toiture (3D) » lançait un devis
                    automatique (409 sans facture), elle est retirée. */}
                {/* LANE Q-C (fondateur 25/08/2026) — le commercial choisit quelles
                    informations demander au lead (défaut = ce qui manque),
                    toutes cochables/décochables avant l'envoi. */}
                <DropdownMenuItem
                  onSelect={() => onAction('questionnaire')}
                  title="Envoyer un lien de questionnaire au lead (2 min, sections cochables)"
                >
                  Envoyer un questionnaire
                </DropdownMenuItem>
                {!alreadyClient && (
                  <DropdownMenuItem disabled={!peutModifier}
                    onSelect={() => onAction('convert')}
                    title="Convertir ce lead en client (nouveau, existant, ou aucun)"
                  >
                    Convertir en client
                  </DropdownMenuItem>
                )}
                {/* MRY15 — raccourcis du moteur de relances (le choix complet de
                    cadence + l'arrêt avec motif vivent aussi dans Suivi
                    commercial, SectionPipeline) : jamais de crmApi direct ici
                    (contrat PerduPopover), tout passe par onAction. */}
                <DropdownMenuItem disabled={!peutModifier}
                  onSelect={() => onAction('relance-cadence')}
                  title="Relancer la cadence de contact de ce lead"
                >
                  Relancer la cadence
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!peutModifier}
                  onSelect={() => onAction('relance-arreter')}
                  title="Arrêter les cadences de relance en cours (motif demandé)"
                >
                  Arrêter la cadence
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  destructive={!archived}
                  disabled={archiveBusy || !peutModifier}
                  onSelect={() => onAction('archive')}
                  title={archived ? 'Restaurer ce lead' : 'Archiver ce lead'}
                >
                  {archived ? 'Restaurer' : 'Archiver'}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {leadId && raisonNumero && <p className="lw-raison-numero lw-raison-numero--rail">{raisonNumero}</p>}
    </>
  )
}
