// Fiche ticket — le contexte (client, chantier, équipement) puis les sections
// du formulaire principal (bouton « Mettre à jour », dans l'en-tête de décision :
// TicketDetailDecision.jsx).
import {
  ClipboardList, ExternalLink, ScanLine,
} from 'lucide-react'
import { Link } from 'react-router-dom'
// EZ15 — dictée INLINE navigateur, surface BUREAU.
import {
  DictationButton, DICTATION_PRIVACY_FR,
} from '../../ui/DictationButton'
import { formatMAD } from '../../lib/format'
import { telHref } from '../../lib/contactLinks'
import {
  SOUS_GARANTIE_OPTIONS,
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
import { formatDate } from '../../lib/format'
import { AvisMontantReserve, ChampTypeTicket, OptionsEquipement, ScannerQrPleinEcran } from '../../pages/sav/SavCommun'
import { GarantieIndicator } from './TicketBadges'
import { FicheEquipement } from './FicheEquipement'
import { CAUSE_ET_REMEDE } from './TicketDetailCadre'
import { SectionRepliee } from './SectionRepliee'

/**
 * XS-F4 — le chantier du ticket, borné aux chantiers de son client. Sans liste
 * (droit absent, lecture refusée), la valeur reste en lecture seule.
 */
function ChampChantier({ current, fields, set, chantiers }) {
  const actuel = current.installation
  const options = !chantiers || !actuel || chantiers.some((c) => c.id === actuel)
    ? chantiers
    : [{ id: actuel, reference: current.installation_reference }, ...chantiers]
  const choisir = (v) => {
    const choisi = v === '__none' ? '' : Number(v)
    set('installation', choisi)
    // L'équipement appartient à un chantier : il ne suit pas un changement.
    set('equipement', String(choisi) === String(actuel ?? '') ? (current.equipement ?? '') : '')
  }
  return (
    <FormField label="Chantier">
      <div className="flex items-center gap-2">
        {options?.length ? (
          <Select value={fields.installation ? String(fields.installation) : '__none'} onValueChange={choisir}>
            <SelectTrigger className="flex-1" aria-label="Chantier"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Aucun chantier —</SelectItem>
              {options.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {[c.reference, c.site_ville].filter(Boolean).join(' — ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : <Input value={current.installation_reference ?? '—'} readOnly />}
        {actuel && (
          // VX216(b) — deep-link réel vers CE chantier (même patron `?id=`
          // que VX79/InstallationsPage.jsx).
          <Button asChild variant="ghost" size="sm" title="Ouvrir ce chantier">
            <Link to={`/chantiers?id=${actuel}`}><ExternalLink /></Link>
          </Button>
        )}
      </div>
      {!fields.installation && (
        <p className="text-xs text-muted-foreground">
          Sans chantier, aucune intervention ne peut être planifiée.
          {options && !options.length && ' Ce client n’a pas encore de chantier.'}
        </p>
      )}
    </FormField>
  )
}

/** Infos du ticket. */
export function SectionTicket({
  current, fields, set, resolvingIntervention, enregistree,
}) {
  return (
    <FormSection title="Ticket">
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
        <Input value={formatDate(current.date_ouverture || current.date_creation)} readOnly />
      </FormField>
      <ChampTypeTicket value={fields.type} onValueChange={(v) => set('type', v)} />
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

// L'appareil déjà lié se lit tout de suite, même si la liste du chantier tarde
// ou échoue : jamais un champ vide sur un ticket qui a un équipement.
function avecAppareilLie(equipements, current, choisi) {
  const lie = current.equipement
  if (!lie || String(choisi) !== String(lie) || equipements.some((e) => String(e.id) === String(lie))) {
    return equipements
  }
  return [{ id: lie, produit_nom: current.equipement_produit, numero_serie: current.equipement_serie }, ...equipements]
}

/** XS-B4 — client, chantier, équipement et garantie, juste sous la décision. */
export function SectionContexte({
  current, fields, set, chantiers, equipements, equipScannerOpen, setEquipScannerOpen,
  handleEquipScanned, garantieCalculee, linkedEquip, finGarantie,
}) {
  const tel = telHref(current.client_telephone)
  return (
    <section aria-label="Client et équipement" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-display text-base font-semibold">{current.client_nom ?? '—'}</span>
        {tel && (
          <a href={tel} title="Appeler" className="link-blue whitespace-nowrap text-sm">
            ☎ {current.client_telephone}
          </a>
        )}
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <ChampChantier current={current} fields={fields} set={set} chantiers={chantiers} />
        <FormField label="Équipement (du chantier)">
          <div className="flex items-center gap-2">
            <Select value={fields.equipement ? String(fields.equipement) : '__none'}
                    onValueChange={(v) => set('equipement', v === '__none' ? '' : v)}>
              <SelectTrigger className="min-w-0 flex-1" aria-label="Équipement (du chantier)">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">— Aucun —</SelectItem>
                <OptionsEquipement equipements={avecAppareilLie(equipements, current, fields.equipement)} />
              </SelectContent>
            </Select>
            {/* NTMOB15 — scan QR/n° de série au lieu d'une recherche manuelle. */}
            <Button type="button" variant="outline" size="sm" title="Scanner" aria-label="Scanner"
                    onClick={() => setEquipScannerOpen(true)}>
              <ScanLine />
            </Button>
          </div>
        </FormField>
      </div>
      {equipScannerOpen && (
        <ScannerQrPleinEcran onDetected={handleEquipScanned} onClose={() => setEquipScannerOpen(false)} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <GarantieIndicator value={current.sous_garantie_effectif} display={current.sous_garantie_effectif_display} />
        {linkedEquip && !finGarantie && (
          <span className="text-xs text-muted-foreground">Garantie de l&apos;équipement non renseignée.</span>
        )}
        {current.equipement && <FicheEquipement key={current.equipement} id={current.equipement} />}
      </div>
      <FormField label={fields.equipement
        ? 'Sous garantie (calculée — verrouillée)'
        : 'Sous garantie (si aucun équipement)'}>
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
    </section>
  )
}

/** Suivi : cause, remède, résolution. */
export function SectionSuivi({
  current, fields, set, causes, remedes, peutTaguer,
}) {
  return (
    <SectionRepliee icon={ClipboardList} title="Cause et remède" id={CAUSE_ET_REMEDE}
                    resume={fields.cause && fields.remede ? null : 'à remplir'}>
    <FormSection>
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
    </FormSection>
    </SectionRepliee>
  )
}
