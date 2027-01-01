// Fiche ticket — les sections du formulaire principal (bouton « Mettre à jour »).
import {
  AlertTriangle,
  ExternalLink, ScanLine,
} from 'lucide-react'
import { Link } from 'react-router-dom'
// EZ15 — dictée INLINE navigateur, surface BUREAU.
import {
  DictationButton, DICTATION_PRIVACY_FR,
} from '../../ui/DictationButton'
import { formatMAD } from '../../lib/format'
import { telHref } from '../../lib/contactLinks'
import {
  TICKET_PRIORITES,
  SOUS_GARANTIE_OPTIONS,
  statusLabel,
} from '../../features/sav/ticketStatuses'
import {
  Button,
  HelpTip,
  Input,
  Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  FormSection, FormField,
} from '../../ui'
import {
  formatDateFR,
} from '../../pages/sav/ticketsLogique'
import { AvisMontantReserve, ChampTypeTicket, OptionsEquipement, ScannerQrPleinEcran } from '../../pages/sav/SavCommun'
import { GarantieIndicator } from './TicketBadges'

/** Infos du ticket. */
export function SectionTicket({
  current, fields, set, resolvingIntervention, statutsProposes, peutGerer, enregistree,
}) {
  return (
    <FormSection title="Ticket">
      <FormField label="Client">
        <div className="flex items-center gap-2">
          <Input value={current.client_nom ?? '—'} readOnly />
          {telHref(current.client_telephone) && (
            <a href={telHref(current.client_telephone)} title="Appeler"
               className="link-blue whitespace-nowrap">☎ {current.client_telephone}</a>
          )}
        </div>
      </FormField>
      <FormField label="Chantier">
        <div className="flex items-center gap-2">
          <Input value={current.installation_reference ?? '—'} readOnly />
          {current.installation && (
            // VX216(b) — L312 pointait vers la page générique des
            // chantiers ; deep-link réel vers CE chantier (même patron
            // `?id=` que VX79/InstallationsPage.jsx).
            <Button asChild variant="ghost" size="sm" title="Ouvrir ce chantier">
              <Link to={`/chantiers?id=${current.installation}`}><ExternalLink /></Link>
            </Button>
          )}
        </div>
      </FormField>
      {/* VX216(b) — YSERV2 avance automatiquement un ticket vers RESOLU
          quand son intervention liée se termine, mais jusqu'ici le
          ticket ne montrait jamais QUELLE intervention l'a résolu.
          `current.interventions` (TicketInterventionSerializer) porte
          déjà date_realisee/technicien_nom — la plus récente réalisée
          est la résolvante. */}
      {resolvingIntervention && (
        <FormField label="Résolu par">
          <div className="flex items-center gap-2">
            <Input
              value={
                `Intervention #${resolvingIntervention.id} du `
                + `${formatDateFR(resolvingIntervention.date_realisee)} par `
                + `${resolvingIntervention.technicien_nom ?? '—'}`
              }
              readOnly
            />
            {current.installation && (
              <Button asChild variant="ghost" size="sm" title="Ouvrir le chantier de cette intervention">
                <Link to={`/chantiers?id=${current.installation}`}><ExternalLink /></Link>
              </Button>
            )}
          </div>
        </FormField>
      )}
      <FormField label="Ouvert le">
        <Input value={formatDateFR(current.date_ouverture)} readOnly />
      </FormField>
      <FormField label="Statut">
        <Select value={fields.statut} onValueChange={(v) => set('statut', v)} disabled={!peutGerer}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {statutsProposes.map((k) => (
              <SelectItem key={k} value={k}>{statusLabel(k)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <ChampTypeTicket value={fields.type} onValueChange={(v) => set('type', v)} />
      <FormField label="Priorité">
        <Select value={fields.priorite} onValueChange={(v) => set('priorite', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {TICKET_PRIORITES.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Description" fullWidth>
        {/* EZ15 — dictée inline au BUREAU (le TERRAIN appartient à
            NTMOB30 : jamais deux boutons micro sur un même champ). Le
            bouton n'existe pas sur un navigateur sans Web Speech — le
            champ est alors strictement celui d'avant. */}
        <div className="flex items-start gap-2">
          <Textarea rows={2} className="flex-1" value={fields.description ?? ''}
                    onChange={(e) => set('description', e.target.value)} />
          <DictationButton
            label="Dicter la description du ticket"
            onText={(txt) => set('description', fields.description
              ? `${fields.description} ${txt}` : txt)}
          />
          <HelpTip label="Confidentialité de la dictée">{DICTATION_PRIVACY_FR}</HelpTip>
        </div>
        <AvisMontantReserve reponse={enregistree} champ="description" />
      </FormField>
    </FormSection>
  )
}

/** Équipement concerné et garantie. */
export function SectionEquipement({
  current, fields, set, equipements, equipScannerOpen, setEquipScannerOpen, handleEquipScanned,
  garantieCalculee, linkedEquip, finGarantie,
}) {
  return (
    <FormSection title="Équipement concerné"
                 description="La garantie effective est calculée automatiquement à partir de l'équipement lié.">
      <FormField label="Équipement (du chantier)" fullWidth>
        <div className="flex items-center gap-2">
          <Select value={fields.equipement ? String(fields.equipement) : '__none'}
                  onValueChange={(v) => set('equipement', v === '__none' ? '' : v)}>
            <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Aucun (garantie manuelle) —</SelectItem>
              <OptionsEquipement equipements={equipements} />
            </SelectContent>
          </Select>
          {/* NTMOB15 — scan QR/n° de série au lieu d'une recherche manuelle. */}
          <Button type="button" variant="outline" size="sm"
                  onClick={() => setEquipScannerOpen(true)}>
            <ScanLine /> Scanner
          </Button>
        </div>
      </FormField>
      {equipScannerOpen && (
        <ScannerQrPleinEcran onDetected={handleEquipScanned} onClose={() => setEquipScannerOpen(false)} />
      )}
      <FormField
        label={fields.equipement
          ? 'Sous garantie (calculée — verrouillée)'
          : 'Sous garantie (si aucun équipement)'}
        fullWidth
      >
        <Select
          value={fields.equipement ? (garantieCalculee || fields.sous_garantie) : fields.sous_garantie}
          onValueChange={(v) => set('sous_garantie', v)}
          disabled={!!fields.equipement}
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {SOUS_GARANTIE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
        <GarantieIndicator value={current.sous_garantie_effectif} display={current.sous_garantie_effectif_display} />
        {linkedEquip && (
          <span className="text-xs text-muted-foreground">
            {finGarantie
              ? `Fin de garantie de l'équipement : ${formatDateFR(finGarantie)} — calculée automatiquement.`
              : "Garantie de l'équipement non renseignée."}
          </span>
        )}
        {current.equipement && (
          // L312 — lien vers la page des équipements (parc).
          <Button asChild variant="ghost" size="sm" title="Ouvrir le parc d'équipements">
            <Link to="/equipements"><ExternalLink /> Équipement</Link>
          </Button>
        )}
      </div>
    </FormSection>
  )
}

/** Suivi : technicien, cause, remède, refus d'enregistrement. */
export function SectionSuivi({
  current, fields, set, technicienOptions, causes, remedes, peutReassigner, peutTaguer,
  saveError, forcerSansFacture, motifSansFacture, setMotifSansFacture, saving,
  cloturerSansFacture,
}) {
  return (
    <FormSection title="Suivi">
      <FormField label="Technicien responsable">
        <Select value={fields.technicien_responsable ? String(fields.technicien_responsable) : '__none'}
                onValueChange={(v) => set('technicien_responsable', v === '__none' ? '' : v)} disabled={!peutReassigner}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">— Non assigné —</SelectItem>
            {technicienOptions.map((u) => (
              <SelectItem key={u.id} value={String(u.id)}>{u.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Cause">
        <Select value={fields.cause || '__none'}
                onValueChange={(v) => set('cause', v === '__none' ? '' : v)}>
          <SelectTrigger aria-label="Cause (fiche)"><SelectValue placeholder="— Cause —" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">— Cause —</SelectItem>
            {causes.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Remède">
        <Select value={fields.remede || '__none'}
                onValueChange={(v) => set('remede', v === '__none' ? '' : v)}>
          <SelectTrigger aria-label="Remède (fiche)"><SelectValue placeholder="— Remède —" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">— Remède —</SelectItem>
            {remedes.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.nom}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Date de résolution">
        <Input value={formatDateFR(current.date_resolution)} readOnly />
      </FormField>
      {/* ASAV41 — `cout` est en lecture seule côté serveur (ASEC34) :
          affiché, jamais saisi ; réservé responsable/admin. */}
      {peutTaguer && current.cout != null && current.cout !== '' && (
        <p className="text-sm text-muted-foreground" data-testid="cout-interne">
          Coût interne : {formatMAD(current.cout)}
        </p>
      )}
      {saveError && (
        <div role="alert" className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span className="break-all">{saveError}</span>
        </div>
      )}
      {forcerSansFacture && peutTaguer && (
        <div className="sm:col-span-2 flex flex-col gap-2 rounded-lg border p-3 text-sm" data-testid="cloture-sans-facture">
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
    </FormSection>
  )
}
