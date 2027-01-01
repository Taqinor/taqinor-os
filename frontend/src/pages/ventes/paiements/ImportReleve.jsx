/* WIR265/FG42 — Assistant « Importer un relevé bancaire », en DEUX étapes : l'aperçu
   n'écrit RIEN et rend le mapping, le statut de chaque ligne et les totaux ; l'import
   n'est possible qu'APRÈS l'avoir vu. Les statuts viennent intégralement du serveur.
   Sorti tel quel de PaiementsPage.jsx. */
import { useState } from 'react'
import ventesApi from '../../../api/ventesApi'
import { formatMAD } from '../../../lib/format'
import {
  Badge, Button, Input,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '../../../ui'
import { AlerteErreur } from '../../../ui/AlertesServeur'
import { TableauLignes } from '../../../ui/TableauDefilant'

const dh = (v) => formatMAD(v, { decimals: 2 })

/* WIR265/FG42 — Statuts de ligne d'un relevé bancaire, tels que le SERVEUR les
   calcule (`paiement_import.dry_run`). Rien n'est recalculé ici : l'écran ne
   fait que nommer et colorer ce que le serveur a décidé. */
const STATUTS_RELEVE = {
  a_importer: { label: 'À importer', tone: 'success' },
  non_trouve: { label: 'Facture non trouvée', tone: 'neutral' },
  deja_regle: { label: 'Déjà réglée', tone: 'info' },
  surpaiement: { label: 'Sur-paiement', tone: 'warning' },
  montant_invalide: { label: 'Montant invalide', tone: 'danger' },
  // AFAC7 — les 4 statuts de revue/idempotence (contrat releve_import_dry_run.json).
  ambigu: { label: 'Plusieurs factures possibles', tone: 'warning' },
  client_non_identifie: { label: 'Donneur d’ordre inconnu', tone: 'warning' },
  doublon_import: { label: 'Déjà importée', tone: 'info' },
  date_invalide: { label: 'Date illisible', tone: 'danger' },
  mode_invalide: { label: 'Mode de paiement non reconnu', tone: 'warning' },
  // AARG6 — la porte d'encaissement refuse la ligne (J+7 de la loi 31-08…).
  non_encaissable: { label: 'Non encaissable', tone: 'warning' },
  // Statuts propres au bilan du commit (contrat releve_import_commit.json).
  non_selectionnee: { label: 'Non sélectionnée', tone: 'neutral' },
  created: { label: 'Créée', tone: 'success' },
  erreur: { label: 'Erreur', tone: 'danger' },
}
const LIGNES_PAR_PAGE = 50

export default function ImportReleve({ ouvert, onFermer, relire }) {
  const [fichier, setFichier] = useState(null)
  const [apercu, setApercu] = useState(null)
  const [bilan, setBilan] = useState(null)
  const [importBusy, setImportBusy] = useState(false)
  // AFAC7 — sélection des lignes (numéros cochés), candidat choisi par ligne
  // ambiguë ({ligne: facture_reference}) et page courante de l'aperçu.
  const [cochees, setCochees] = useState(() => new Set())
  const [choix, setChoix] = useState({})
  const [pageApercu, setPageApercu] = useState(1)
  const [importErreur, setImportErreur] = useState('')

  const fermerImport = () => {
    setFichier(null); setApercu(null); setBilan(null); setImportErreur('')
    setCochees(new Set()); setChoix({}); setPageApercu(1)
    onFermer()
  }

  const choisirFichier = (f) => {
    setFichier(f || null)
    setApercu(null)
    setBilan(null)
    setImportErreur('')
  }

  const lancerApercu = async () => {
    if (!fichier) return
    setImportBusy(true); setImportErreur(''); setBilan(null)
    try {
      const r = await ventesApi.importReleveDryRun(fichier)
      setApercu(r.data)
      // Seules les lignes que le serveur dit importables sont cochées d'office :
      // une ligne `doublon_import` (ou en revue) reste décochée.
      setCochees(new Set((r.data?.preview || [])
        .filter((l) => l.statut === 'a_importer').map((l) => l.ligne)))
      setChoix({}); setPageApercu(1)
    } catch (err) {
      // Le serveur nomme la cause (fichier trop gros, format illisible,
      // colonnes absentes) : on l'affiche TEL QUEL.
      setImportErreur(err?.response?.data?.detail || 'Lecture du relevé impossible.')
    } finally { setImportBusy(false) }
  }

  const lancerImport = async () => {
    // AUD121 — l'import rejoue les décisions de l'aperçu : sans jeton de
    // dry-run il n'y a rien à valider (le serveur refuserait en 400).
    if (!apercu?.token) return
    setImportBusy(true); setImportErreur('')
    try {
      // Les lignes cochées partent par numéro ; une ligne ambiguë résolue part
      // en `{ligne, facture_reference}` (contrat releve_import_commit.json).
      const lignes = (apercu.preview || [])
        .filter((l) => cochees.has(l.ligne))
        .map((l) => (choix[l.ligne]
          ? { ligne: l.ligne, facture_reference: choix[l.ligne] }
          : l.ligne))
      const r = await ventesApi.importReleveCommit(apercu.token, lignes)
      setBilan(r.data)
      // Les paiements créés doivent être VISIBLES sans recharger la page.
      await relire()
    } catch (err) {
      setImportErreur(err?.response?.data?.detail || "L'import a échoué.")
    } finally { setImportBusy(false) }
  }

  const basculerLigne = (ligne) => setCochees((prev) => {
    const n = new Set(prev)
    if (n.has(ligne)) n.delete(ligne); else n.add(ligne)
    return n
  })
  const choisirCandidat = (ligne, ref) => {
    setChoix((prev) => ({ ...prev, [ligne]: ref }))
    setCochees((prev) => {
      const n = new Set(prev)
      if (ref) n.add(ligne); else n.delete(ligne)
      return n
    })
  }

  return (
    <Dialog open={ouvert} onOpenChange={(o) => { if (!o) fermerImport() }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Importer un relevé bancaire</DialogTitle>
          <DialogDescription>
            Étape 1 — l’aperçu n’écrit RIEN : il montre les colonnes
            reconnues, le statut de chaque ligne et les totaux. Étape 2 —
            l’import crée les encaissements manquants. Fichier XLSX ou CSV,
            5 Mo maximum.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="imp-fichier" className="text-sm font-medium">
              Fichier du relevé
            </label>
            <Input id="imp-fichier" type="file"
                   accept=".xlsx,.csv,text/csv"
                   onChange={(e) => choisirFichier(e.target.files?.[0])} />
          </div>

          <AlerteErreur error={importErreur} />

          {/* ── Étape 1 : l'aperçu (aucune écriture) ─────────────────── */}
          {apercu && (
            <div className="grid gap-3">
              {apercu.deja_importe && (
                <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                  Ce fichier a déjà été importé : seules les lignes pas encore importées le seront.
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span><strong>{apercu.total_rows}</strong> ligne(s) lue(s)</span>
                <span><strong>{apercu.matched}</strong> rapprochée(s)</span>
                <span><strong>{apercu.already_paid}</strong> déjà réglée(s)</span>
              </div>
              <div className="text-sm">
                <p className="mb-1 font-medium">Colonnes reconnues</p>
                {Object.keys(apercu.columns || {}).length === 0 ? (
                  <p className="text-muted-foreground">
                    Aucune colonne reconnue — vérifiez les en-têtes du fichier.
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {Object.entries(apercu.columns).map(([entete, champ]) => (
                      <li key={entete}>
                        <Badge tone="info">{entete} → {champ}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {(apercu.unmapped || []).length > 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Ignorées : {apercu.unmapped.join(', ')}
                  </p>
                )}
              </div>
              {(apercu.preview || []).length > 0 && (
                <TableauLignes enveloppe="overflow-x-auto" className="w-full border-collapse text-sm"
                                 aria-label="Aperçu du relevé bancaire"
                                 avant={apercu.preview.length > LIGNES_PAR_PAGE && (
                    <div className="mt-2 flex items-center gap-2 text-sm">
                      <Button type="button" size="sm" variant="outline"
                              disabled={pageApercu <= 1}
                              onClick={() => setPageApercu((p) => p - 1)}>Précédent</Button>
                      <span>Page {pageApercu} / {Math.ceil(apercu.preview.length / LIGNES_PAR_PAGE)}</span>
                      <Button type="button" size="sm" variant="outline"
                              disabled={pageApercu >= Math.ceil(apercu.preview.length / LIGNES_PAR_PAGE)}
                              onClick={() => setPageApercu((p) => p + 1)}>Suivant</Button>
                    </div>
                  )}
                  tete={(
                    <thead>
                      <tr className="border-b border-border">
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Ligne</th>
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Date</th>
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Référence</th>
                        <th className="px-2 py-1 text-right text-xs uppercase text-muted-foreground">Montant</th>
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Facture</th>
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Importer</th>
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Imputer à</th>
                        <th className="px-2 py-1 text-left text-xs uppercase text-muted-foreground">Statut</th>
                      </tr>
                    </thead>
                  )}>
                  {apercu.preview
                    .slice((pageApercu - 1) * LIGNES_PAR_PAGE, pageApercu * LIGNES_PAR_PAGE)
                    .map((l) => (
                    <tr key={l.ligne} className="border-b border-border/60 last:border-b-0">
                      <td className="px-2 py-1 tabular-nums">{l.ligne}</td>
                      <td className="px-2 py-1">{l.date || '—'}</td>
                      <td className="px-2 py-1">{l.reference || '—'}</td>
                      <td className="px-2 py-1 text-right tabular-nums">
                        {l.montant != null ? dh(l.montant) : '—'}
                      </td>
                      <td className="px-2 py-1">{l.facture_reference || '—'}</td>
                      <td className="px-2 py-1">
                        <input type="checkbox"
                               aria-label={`Importer la ligne ${l.ligne}`}
                               checked={cochees.has(l.ligne)}
                               disabled={l.statut === 'ambigu' ? !choix[l.ligne] : l.statut !== 'a_importer'}
                               onChange={() => basculerLigne(l.ligne)} />
                      </td>
                      <td className="px-2 py-1">
                        {l.statut === 'ambigu' && (l.candidats || []).length > 0 ? (
                          <select aria-label={`Facture de la ligne ${l.ligne}`}
                                  className="rounded border border-border bg-background px-1 py-0.5 text-sm"
                                  value={choix[l.ligne] || ''}
                                  onChange={(e) => choisirCandidat(l.ligne, e.target.value)}>
                            <option value="">Choisir la facture…</option>
                            {l.candidats.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        ) : null}
                      </td>
                      <td className="px-2 py-1">
                        <Badge tone={STATUTS_RELEVE[l.statut]?.tone ?? 'neutral'}>
                          {STATUTS_RELEVE[l.statut]?.label ?? l.statut}
                        </Badge>
                        {l.mode_par_defaut && (
                          <span className="ml-2 text-xs text-muted-foreground">virement (supposé)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </TableauLignes>
              )}
            </div>
          )}

          {/* ── Étape 2 : le bilan de l'import ───────────────────────── */}
          {bilan && (
            <div className="rounded-lg border border-border p-3 text-sm">
              <p className="m-0">
                <strong>{bilan.created}</strong> encaissement(s) créé(s),{' '}
                <strong>{bilan.skipped}</strong> ignoré(s),{' '}
                <strong>{bilan.errors}</strong> en erreur.
              </p>
              <p className="m-0 mt-1 text-muted-foreground">
                La liste ci-dessous a été rechargée.
              </p>
              {(bilan.results || []).filter((x) => x.statut !== 'created').length > 0 && (
                <ul aria-label="Lignes ignorées" className="mt-2 list-disc pl-5">
                  {bilan.results.filter((x) => x.statut !== 'created').map((x) => (
                    <li key={x.ligne}>
                      Ligne {x.ligne} : {STATUTS_RELEVE[x.statut]?.label ?? x.statut}
                      {x.detail ? ` — ${x.detail}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={fermerImport}>
            {bilan ? 'Fermer' : 'Annuler'}
          </Button>
          {!bilan && (
            <Button type="button" variant="outline" disabled={!fichier}
                    loading={importBusy && !apercu}
                    onClick={lancerApercu}>
              Aperçu (sans écrire)
            </Button>
          )}
          {!bilan && (
            // L'import n'est possible qu'APRÈS l'aperçu : jamais d'écriture
            // à l'aveugle sur un fichier qu'on n'a pas regardé.
            <Button type="button" disabled={!apercu || cochees.size === 0} loading={importBusy && !!apercu}
                    onClick={lancerImport}>
              Importer
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
