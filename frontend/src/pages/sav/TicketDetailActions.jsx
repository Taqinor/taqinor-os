// Fiche ticket — la barre d'actions et ses deux dialogues.
import {
  AlertTriangle, Save, FileText,
  Trash2,
} from 'lucide-react'
import TicketClotureWizard from '../../components/sav/TicketClotureWizard'
import {
  Button,
  Badge,
  Textarea,
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
  Dialog, DialogContent, DialogHeader, DialogTitle,
  FormActions, confirmLeaveIfDirty, isAnyFormDirty,
} from '../../ui'
import { SupprimerTicketDirecteur } from './SavCommun'

/** Barre d'actions de la fiche. */
export function ActionsTicket({
  current, onClose, onSaved, peutGerer, peutVentes, peutTaguer, setAnnulerOpen, devisBusy,
  creerDevis, factureBusy, facturer, overrideRequis, telechargerRapport, saving, save,
}) {
  return (
    <FormActions sticky={false} className="sm:flex-wrap" data-testid="ticket-actions">
      {!current.annule && peutGerer && (
        <Button type="button" variant="destructive" className="mr-auto" onClick={() => setAnnulerOpen(true)}><Trash2 /> Annuler le ticket</Button>
      )}
      <SupprimerTicketDirecteur ticket={current} onDeleted={() => { onClose?.(); onSaved?.() }} />
      {/* XSAV3 — devis de réparation hors garantie (refusé côté serveur
          si le ticket est sous garantie calculée). */}
      {peutGerer && peutVentes && current.sous_garantie_effectif !== 'oui' && (
        current.devis_id_ext ? (
          <Badge tone="success">Devis créé</Badge>
        ) : (
          <Button type="button" variant="outline" loading={devisBusy} onClick={creerDevis}>
            <FileText /> Créer un devis
          </Button>
        )
      )}
      {/* XCTR4 — facturation routée par couverture (garantie/contrat/
          facturable) une fois posée ou calculable ; XFSM1 en repli
          générique sinon. Idempotent (facture_id_ext déjà posé). */}
      {current.facture_id_ext ? (
        <Badge tone="success">Facture générée</Badge>
      ) : peutGerer && peutVentes && (
        <>
          <Button type="button" variant="outline" loading={factureBusy} onClick={() => facturer(false)}>
            <FileText /> Facturer
          </Button>
          {overrideRequis && peutTaguer && (
            <Button type="button" variant="outline" loading={factureBusy} onClick={() => facturer(true)}>
              Facturer quand même
            </Button>
          )}
        </>
      )}
      <Button type="button" variant="outline" onClick={telechargerRapport}>
        <FileText /> Rapport d'intervention (PDF)
      </Button>
      <Button type="button" variant="ghost" onClick={() => confirmLeaveIfDirty(isAnyFormDirty()).then((ok) => ok && onClose())}>Fermer</Button>
      {peutGerer && <Button data-aide="geste-traiter-ticket" type="button" loading={saving} onClick={save}><Save /> Mettre à jour</Button>}
    </FormActions>
  )
}

/** ASAV54 — assistant de résolution / clôture. */
export function DialogueCloture({
  clotureCible, setClotureCible, current, onRefusNonFacture, onTermine,
}) {
  return (
    <Dialog open={!!clotureCible} onOpenChange={(o) => { if (!o) setClotureCible(null) }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Assistant de {clotureCible === 'resolu' ? 'résolution' : 'clôture'}</DialogTitle></DialogHeader>
        {clotureCible && (
          <TicketClotureWizard
            ticket={current}
            statutCible={clotureCible}
            onAnnuler={() => setClotureCible(null)}
            onRefusNonFacture={onRefusNonFacture}
            onTermine={onTermine}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Confirmation d'annulation d'un ticket. */
export function DialogueAnnulation({
  annulerOpen, setAnnulerOpen, current, motif, setMotif, confirmVide, setConfirmVide, annuler,
}) {
  return (
    <AlertDialog open={annulerOpen} onOpenChange={setAnnulerOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Annuler ce ticket ?</AlertDialogTitle>
          <AlertDialogDescription>
            Le ticket {current.reference} sera marqué annulé (avec motif). Vous pourrez le réactiver ensuite.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-1.5">
          <label htmlFor="motif-annulation" className="text-sm font-medium">Motif d'annulation</label>
          <Textarea id="motif-annulation" rows={2} value={motif}
                    onChange={(e) => { setMotif(e.target.value); setConfirmVide(false) }}
                    placeholder="Motif (recommandé)…" />
          {/* L300 — motif vide : demander confirmation au lieu d'accepter en silence. */}
          {confirmVide && (
            <p className="flex items-center gap-1 text-xs text-warning">
              <AlertTriangle className="size-3" aria-hidden="true" />
              Aucun motif saisi. Cliquez de nouveau pour annuler sans motif.
            </p>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setConfirmVide(false)}>Revenir</AlertDialogCancel>
          <AlertDialogAction onClick={(e) => {
            if (!motif.trim() && !confirmVide) { e.preventDefault(); setConfirmVide(true); return }
            annuler()
          }}>Annuler le ticket</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
