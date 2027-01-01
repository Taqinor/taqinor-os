// Fiche ticket — les deux sections de pièces.
import {
  AlertTriangle,
  Plus, Trash2, Wrench,
} from 'lucide-react'
import {
  Button,
  Badge,
  Input,
  Checkbox,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  SelectGroup, SelectLabel,
  FormField,
} from '../../ui'
import {
  formatDateFR,
} from '../../pages/sav/ticketsLogique'
import { SectionRepliee } from './SectionRepliee'

/** Pièces consommées (N46) — L313 repliable. */
export function SectionPiecesConsommees({
  pieces, peutGerer, peutStock, retraitEnCours, removePiece, pieceForm, setPieceForm,
  piecesCompatiblesOpts, piecesAutresOpts, pieceBusy, addPiece,
}) {
  return (
    <SectionRepliee icon={Wrench} title="Pièces consommées" resume={pieces.length || null}>
      {pieces.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune pièce enregistrée.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {pieces.map((p) => (
            <li key={p.id} className="flex items-center gap-2 p-2.5 text-sm">
              <span className="flex-1">
                {p.produit_nom}{p.produit_marque ? ` — ${p.produit_marque}` : ''} × {p.quantite}
                {p.stock_decremente && <Badge tone="info" className="ml-2">stock −</Badge>}
              </span>
              {peutGerer && <Button type="button" variant="ghost" size="sm" loading={retraitEnCours === p.id} onClick={() => removePiece(p)}>
                <Trash2 /> Retirer
              </Button>}
            </li>
          ))}
        </ul>
      )}
      <div className="grid items-end gap-3 sm:grid-cols-[2fr_auto_auto]">
        <FormField label="Produit">
          <Select value={pieceForm.produit ? String(pieceForm.produit) : '__none'}
                  onValueChange={(v) => setPieceForm((s) => ({ ...s, produit: v === '__none' ? '' : v }))}>
            <SelectTrigger aria-label="Produit de la pièce"><SelectValue placeholder="— Produit —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Produit —</SelectItem>
              {piecesCompatiblesOpts.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Compatibles avec l'équipement</SelectLabel>
                  {piecesCompatiblesOpts.map((c) => (
                    <SelectItem key={`compat-${c.piece_id}`} value={String(c.piece_id)}>
                      ★ {c.nom}{c.sku ? ` (${c.sku})` : ''}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
              <SelectGroup>
                {piecesCompatiblesOpts.length > 0 && (
                  <SelectLabel>Autres pièces du catalogue</SelectLabel>
                )}
                {piecesAutresOpts.map((pr) => (
                  <SelectItem key={pr.id} value={String(pr.id)}>
                    {pr.nom}{pr.sku ? ` (${pr.sku})` : ''}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Qté" className="w-24">
          <Input type="number" min="0" step="any" value={pieceForm.quantite}
                 onChange={(e) => setPieceForm((s) => ({ ...s, quantite: e.target.value }))} />
        </FormField>
        {peutStock && (
          <label className="flex h-[var(--control-h)] items-center gap-2 text-sm">
            <Checkbox checked={pieceForm.decrement}
                      onCheckedChange={(v) => setPieceForm((s) => ({ ...s, decrement: !!v }))} />
            Décrémenter le stock
          </label>
        )}
      </div>
      {peutGerer && <div>
        <Button type="button" variant="outline" size="sm"
                loading={pieceBusy} disabled={!pieceForm.produit} onClick={addPiece}>
          <Plus /> Ajouter la pièce
        </Button>
      </div>}
    </SectionRepliee>
  )
}

/** Vue unifiée Ajout/Retrait/Recyclage (WIR232/ZMFG8) et retrait traçable. */
export function SectionPiecesUnifiees({
  piecesUnifiees, produits, retirerForm, setRetirerForm, serieNeuveError, peutGerer,
  retirerBusy, retirerPiece, equipementNeuf, retirerError,
}) {
  return (
    <SectionRepliee icon={Wrench} title="Pièces du ticket (Ajout / Retrait / Recyclage)"
                    resume={piecesUnifiees?.lignes.length || null}>
      {!piecesUnifiees || piecesUnifiees.lignes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune pièce enregistrée.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border"
            data-testid="pieces-unifiees-liste">
          {piecesUnifiees.lignes.map((l) => (
            <li key={`${l.operation}-${l.id}`} className="flex items-center gap-2 p-2.5 text-sm">
              <Badge tone={l.operation === 'ajout' ? 'info' : l.operation === 'recyclage' ? 'success' : 'warning'}>
                {l.operation === 'ajout' ? 'Ajout' : l.operation === 'recyclage' ? 'Recyclage' : 'Retrait'}
              </Badge>
              <span className="flex-1">
                {l.produit_nom ?? `Produit #${l.produit_id}`} × {l.quantite}
                {l.destination && <span className="text-muted-foreground"> — {l.destination}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid items-end gap-3 sm:grid-cols-[2fr_auto_1fr_1fr_1fr]">
        <FormField label="Produit">
          {/* aria-label distinct du sélecteur « Produit » de la section
              « Pièces consommées » ci-dessus (même libellé visuel, deux
              contrôles). */}
          <Select value={retirerForm.produit ? String(retirerForm.produit) : '__none'}
                  onValueChange={(v) => setRetirerForm((s) => ({ ...s, produit: v === '__none' ? '' : v }))}>
            <SelectTrigger aria-label="Produit à retirer"><SelectValue placeholder="— Produit —" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">— Produit —</SelectItem>
              {produits.map((pr) => (
                <SelectItem key={pr.id} value={String(pr.id)}>
                  {pr.nom}{pr.sku ? ` (${pr.sku})` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Qté" className="w-24">
          <Input type="number" min="0" step="any" value={retirerForm.quantite}
                 onChange={(e) => setRetirerForm((s) => ({ ...s, quantite: e.target.value }))} />
        </FormField>
        <FormField label="Destination">
          <Select value={retirerForm.destination}
                  onValueChange={(v) => setRetirerForm((s) => ({ ...s, destination: v }))}>
            <SelectTrigger aria-label="Destination"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="rebut">Rebut</SelectItem>
              <SelectItem value="retour_fournisseur">Retour fournisseur</SelectItem>
              <SelectItem value="stock_occasion">Stock occasion</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Opération">
          <Select value={retirerForm.operation}
                  onValueChange={(v) => setRetirerForm((s) => ({ ...s, operation: v }))}>
            <SelectTrigger aria-label="Opération"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="retrait">Retrait</SelectItem>
              <SelectItem value="recyclage">Recyclage</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="N° de série" hint="optionnel">
          <Input value={retirerForm.numero_serie}
                 onChange={(e) => setRetirerForm((s) => ({ ...s, numero_serie: e.target.value }))} />
        </FormField>
        <FormField label="N° de série du neuf" hint="optionnel" error={serieNeuveError}>
          <Input aria-label="N° de série du neuf" value={retirerForm.serie_neuve}
                 onChange={(e) => setRetirerForm((s) => ({ ...s, serie_neuve: e.target.value }))} />
        </FormField>
        {peutGerer && <div className="sm:col-span-full">
          <Button type="button" variant="outline" size="sm"
                  loading={retirerBusy} disabled={!retirerForm.produit} onClick={retirerPiece}>
            <Trash2 /> Retirer une pièce
          </Button>
        </div>}
      </div>
      {equipementNeuf && (
        <p className="mt-2 text-sm" data-testid="equipement-neuf">
          Équipement neuf : {equipementNeuf.numero_serie}
          {equipementNeuf.statut ? ` (${equipementNeuf.statut})` : ''}
          {equipementNeuf.fin_garantie ? ` — garantie jusqu'au ${formatDateFR(equipementNeuf.fin_garantie)}` : ''}
        </p>
      )}
      {retirerError && (
        <div role="alert"
             className="mt-2 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          {retirerError}
        </div>
      )}
    </SectionRepliee>
  )
}
