// Fiche ticket — l'en-tête de DÉCISION (XS-S4), collant en haut de la fiche :
// statut, priorité, technicien et « Enregistrer ». Seul exemplaire de ces
// champs (mêmes `fields` que le formulaire), le refus d'enregistrement avec eux.
import { AlertTriangle, Save } from 'lucide-react'
import { TICKET_PRIORITES, statusLabel } from '../../features/sav/ticketStatuses'
import {
  Button,
  Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'

function Champ({ libelle, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">{libelle}</span>
      {children}
    </div>
  )
}

/** Refus du serveur, et le forçage motivé d'une clôture sans facture (ACSV60). */
function Refus({
  saveError, forcerSansFacture, peutTaguer, motifSansFacture, setMotifSansFacture, saving,
  cloturerSansFacture,
}) {
  return (
    <>
      {saveError && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span className="break-words">{saveError}</span>
        </div>
      )}
      {forcerSansFacture && peutTaguer && (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-2 text-sm" data-testid="cloture-sans-facture">
          <label htmlFor="motif-sans-facture" className="font-medium">Motif de la clôture sans facture</label>
          <Textarea id="motif-sans-facture" rows={2} value={motifSansFacture}
                    onChange={(e) => setMotifSansFacture(e.target.value)}
                    placeholder="Ex. : geste commercial" />
          <Button type="button" variant="outline" loading={saving}
                  disabled={!motifSansFacture.trim()} onClick={cloturerSansFacture}>
            Clôturer sans facture
          </Button>
        </div>
      )}
    </>
  )
}

export function EnTeteDecision({
  isDesktopSplit, fields, set, statutsProposes, technicienOptions, peutGerer, peutReassigner,
  saving, save, ...refus
}) {
  return (
    <section
      aria-label="Décision"
      // Les marges négatives annulent le retrait intérieur de l'enveloppe
      // (`p-4` panneau, `p-5` tiroir) : le bandeau colle au bord, opaque.
      className={`sticky z-10 flex shrink-0 flex-col gap-2 border-b border-border bg-card py-3 ${
        isDesktopSplit ? '-top-4 -mx-4 px-4' : '-top-5 -mx-5 px-5'}`}
    >
      <div className="grid grid-cols-2 gap-2">
        <Champ libelle="Statut">
          <Select value={fields.statut} onValueChange={(v) => set('statut', v)} disabled={!peutGerer}>
            <SelectTrigger aria-label="Statut"><SelectValue /></SelectTrigger>
            <SelectContent>
              {statutsProposes.map((k) => <SelectItem key={k} value={k}>{statusLabel(k)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Champ>
        <Champ libelle="Priorité">
          <Select value={fields.priorite} onValueChange={(v) => set('priorite', v)}>
            <SelectTrigger aria-label="Priorité"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TICKET_PRIORITES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Champ>
        <Champ libelle="Technicien">
          <Select value={fields.technicien_responsable ? String(fields.technicien_responsable) : '__none'}
                  onValueChange={(v) => set('technicien_responsable', v === '__none' ? '' : v)}
                  disabled={!peutReassigner}>
            <SelectTrigger aria-label="Technicien responsable"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Non assigné —</SelectItem>
              {technicienOptions.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>{u.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Champ>
      </div>
      {peutGerer && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button data-aide="geste-traiter-ticket" type="button" loading={saving} onClick={save}>
            <Save /> Enregistrer
          </Button>
        </div>
      )}
      <Refus saving={saving} {...refus} />
    </section>
  )
}
