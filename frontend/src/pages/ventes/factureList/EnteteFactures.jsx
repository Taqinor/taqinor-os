// En-tête de la liste des factures : combien, combien il reste à recevoir, et les
// gestes de la page. Les réglages rares vivent sous « Filtres » et « Exporter ».
import { BookText, Download, Files, ListChecks, Plus, Printer } from 'lucide-react'
import {
  Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  FormField, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, toast,
} from '../../../ui'
import importApi from '../../../api/importApi'
import { formatMAD } from '../../../lib/format'
import { useServerSavedViews } from '../../../features/uxviews/useServerSavedViews'
import ViewsManagerPopover from '../../../features/uxviews/ViewsManagerPopover'
import { downloadBlobInGesture } from '../../../utils/downloadBlob'
import EnteteVentes from '../../../features/ventes/EnteteVentes'
import { BasculeAffichage, LangueWhatsApp } from '../ElementsListeVentes'
import { BoutonFiltres, ENTETE_UNE_LIGNE } from '../gabaritListe'
import ComptaDialogs from './ComptaDialogs.jsx'
import { ETATS_FACTURE } from './vueFactures.js'

// WIR21 — vues sauvegardées côté serveur (apps.uxviews.SavedView, NTUX1/2).
const FL_ECRAN = 'ventes.factures'

// Filtre par type de facture d'échéancier (champ type_facture du modèle).
const TYPES_FACTURE = [
  { value: '', label: 'Tous les types' },
  { value: 'complete', label: 'Facture entière' },
  { value: 'acompte', label: 'Acompte' },
  { value: 'intermediaire', label: 'Acompte intermédiaire' },
  { value: 'solde', label: 'Solde' },
]

function MenuExporter({ factures, compta, gestes, isAdmin }) {
  const { auditBusy, xlsxBusy, setXlsxBusy, setJournalOpen, setExportComptableOpen, handleAuditNumerotation } = compta
  const exporterExcel = () => {
    const pending = downloadBlobInGesture()
    setXlsxBusy(true)
    importApi.exportList('factures', factures.map((f) => f.id))
      .then((r) => pending.deliver(r.data, 'factures.xlsx'))
      .catch(() => toast.error('Export Excel impossible. Réessayez.'))
      .finally(() => setXlsxBusy(false))
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label="Exporter"><Download /> <span className="hidden md:inline">Exporter</span></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {gestes.peutExporter && (
          <DropdownMenuItem disabled={xlsxBusy} onSelect={exporterExcel}><Download /> Exporter Excel</DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setJournalOpen(true)}><BookText /> Journal comptable…</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setExportComptableOpen(true)}><Download /> Export comptable…</DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem disabled={auditBusy} onSelect={handleAuditNumerotation}><ListChecks /> Audit numérotation</DropdownMenuItem>
        )}
        {/* VX80 — impression navigateur (feuille print.css), distincte des PDF. */}
        <DropdownMenuItem onSelect={() => window.print()}><Printer /> Imprimer</DropdownMenuItem>
        {/* WIR183/XFAC11 — UNE facture à partir de plusieurs DEVIS acceptés d'un même
            client : le geste part des devis, pas de la sélection de factures. */}
        {gestes.canManage && (
          <DropdownMenuItem onSelect={gestes.openConsolider}><Files /> Consolider des devis</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default function EnteteFactures({ factures, liste, compta, gestes, isAdmin, onNouvelle, ficheOuverte }) {
  const n = liste.visibles.length
  return (
    <EnteteVentes
      className={ENTETE_UNE_LIGNE}
      title="Factures"
      subtitle={factures.length > 0 ? (
        <span data-testid="factures-total">
          {n} facture{n > 1 ? 's' : ''}, reste à payer{' '}
          <strong className="font-semibold tabular-nums text-foreground">{formatMAD(liste.total, { decimals: liste.decimals })}</strong>
          {liste.retenues > 0 && <>, et {formatMAD(liste.retenues, { decimals: liste.decimals })} de retenues de garantie</>}
        </span>
      ) : undefined}
      // Une fiche ouverte porte le geste principal : l'en-tête n'en montre pas un second.
      actions={ficheOuverte ? undefined : (
        <>
          <MenuExporter factures={factures} compta={compta} gestes={gestes} isAdmin={isAdmin} />
          <Button aria-label="Nouvelle facture" onClick={onNouvelle}><Plus /> <span>Nouvelle<span className="max-md:hidden"> facture</span></span></Button>
        </>
      )}
    >
      <ComptaDialogs compta={compta} />
    </EnteteVentes>
  )
}

function Choix({ id, libelle, options, valeur, onChange }) {
  return (
    <FormField label={libelle} htmlFor={id}>
      <Select value={valeur || 'all'} onValueChange={(v) => onChange(v === 'all' ? '' : v)}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value || 'all'} value={o.value || 'all'}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </FormField>
  )
}

export function FiltresFactures({ liste, docs, choixMultiple, setChoixMultiple, telephone }) {
  const { createView } = useServerSavedViews(FL_ECRAN)
  const enregistrerVue = () => {
    const nom = (window.prompt('Nom de la vue enregistrée :') || '').trim()
    if (!nom) return
    createView({ nom, configuration: liste.configuration, visibilite: 'PERSONNELLE' })
      .catch(() => toast.error('Enregistrement de la vue impossible.'))
  }
  return (
    <BoutonFiltres actifs={liste.filtresActifs} onEffacer={() => liste.filtrer({ type: '', etat: '' })}>
      <Choix id="filtre-type-facture" libelle="Type de facture" options={TYPES_FACTURE} valeur={liste.type} onChange={(type) => liste.filtrer({ type })} />
      <Choix id="filtre-etat-facture" libelle="État" options={ETATS_FACTURE} valeur={liste.etat} onChange={(etat) => liste.filtrer({ etat })} />
      <div className="grid gap-1 text-sm">
        <span className="font-medium">Langue des messages WhatsApp</span>
        {/* L851 — français par défaut. */}
        <LangueWhatsApp waLangue={docs.waLangue} setWaLangue={docs.setWaLangue}
          ariaLabel="Langue des messages WhatsApp" className="inline-flex items-center gap-1" />
      </div>
      <div className="flex text-sm">
        {/* ZFAC9 — même liste filtrée, en colonnes par état. */}
        <BasculeAffichage viewMode={liste.kanban ? 'kanban' : 'liste'} setViewMode={liste.afficher}
          autreMode="kanban" autreLabel="Kanban" />
      </div>
      {telephone && (
        <Button type="button" variant="outline" aria-pressed={choixMultiple} onClick={() => setChoixMultiple(!choixMultiple)}>
          {choixMultiple ? 'Terminer la sélection' : 'Choisir plusieurs factures'}
        </Button>
      )}
      <div className="flex flex-wrap items-center gap-1 border-t border-border pt-3">
        <Button type="button" variant="link" size="sm" onClick={enregistrerVue}>Enregistrer cette vue</Button>
        <ViewsManagerPopover ecran={FL_ECRAN} onApply={liste.appliquer} />
      </div>
    </BoutonFiltres>
  )
}
