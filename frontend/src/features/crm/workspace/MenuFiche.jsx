import {
  IconButton, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../ui'
import { Ellipsis } from 'lucide-react'
import { EVENEMENT_OUVRIR } from '../../ia/copilotMessages'
import ReglageRaccourcis from './ReglageRaccourcis'

// AIC34 — ouvre le Copilote avec le lead courant (aucun appel réseau ici).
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

/* L5F-219 — le menu « ⋯ » du bandeau : les gestes rares de la fiche. Toute écriture
   passe par `onAction`. Une fiche d'exemple ne garde qu'« Appeler » et le réglage. */
export default function MenuFiche({
  leadId, exemple, archived, alreadyClient, oppose, callPhone, raisonNumero,
  peutModifier, archiveBusy, onAction,
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton type="button" variant="ghost" label="Plus d'actions" className="lw-rail-actions-more">
          <Ellipsis size={18} strokeWidth={1.8} aria-hidden="true" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="lw-rail-actions-menu">
        <DropdownMenuItem
          disabled={!callPhone}
          onSelect={() => window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))}
          title={callPhone ? 'Appeler ce contact' : raisonNumero}
        >
          Appeler
        </DropdownMenuItem>
        {!exemple && (
          <>
            <DropdownMenuItem
              disabled={!leadId}
              onSelect={() => demanderALAssistant(leadId)}
              title="Ouvrir l'assistant avec ce lead : résumé avant l'appel"
            >
              Demander à l&apos;assistant
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => onAction('questionnaire')}
              title="Envoyer un lien de questionnaire au lead (2 min, sections cochables)"
            >
              Envoyer un questionnaire
            </DropdownMenuItem>
            {!alreadyClient && (
              <DropdownMenuItem
                disabled={!peutModifier} onSelect={() => onAction('convert')}
                title="Convertir ce lead en client (nouveau, existant, ou aucun)"
              >
                Convertir en client
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!peutModifier} onSelect={() => onAction('relance-cadence')}
              title="Relancer la cadence de contact de ce lead"
            >
              Relancer la cadence
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!peutModifier} onSelect={() => onAction('relance-arreter')}
              title="Arrêter les cadences de relance en cours (motif demandé)"
            >
              Arrêter la cadence
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!peutModifier}
              onSelect={() => onAction('set-field', { key: 'ne_plus_contacter', value: !oppose })}
            >
              {oppose ? 'Autoriser de nouveau le contact' : 'Ne plus contacter'}
            </DropdownMenuItem>
            <DropdownMenuItem
              destructive={!archived} disabled={archiveBusy || !peutModifier}
              onSelect={() => onAction('archive')}
              title={archived ? 'Restaurer ce lead' : 'Archiver ce lead'}
            >
              {archived ? 'Restaurer' : 'Archiver'}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <ReglageRaccourcis />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
