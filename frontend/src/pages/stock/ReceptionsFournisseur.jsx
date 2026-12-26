import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PackageCheck, Plus, ReceiptText, Tags,
} from 'lucide-react'
import stockApi from '../../api/stockApi'
import fetchAllPages from '../../utils/fetchAllPages'
import { formatMAD } from '../../lib/format'
import { openPdfInGesture } from '../../utils/pdfBlob'
import useStockFlags from '../../features/parametres/useStockFlags'
import { usePermissionAchats } from '../../features/stock/useVoitPrixAchat'
import {
  Button, StatusPill, DataTable,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
  Input, Textarea,
  // EZ10 — le sélecteur de bon de commande passe au Combobox (recherche).
  Combobox, useDirtyGuard, confirmLeaveIfDirty,
} from '../../ui'
import { TableauStock } from './ComposantsStock'

import { EnteteStock } from './EnteteStock'
// APX24 — en-tête UNIQUE de l'app (VX28) + accent de la famille inventaire :
// les 15 écrans Stock parlaient chacun leur propre idiome d'en-tête.
// ASTK231 — confirmations par l'AlertDialog commune (aucune boîte native).
import { useConfirmation } from '../../features/stock/useConfirmation'
import { todayLocalIso } from '../../lib/dateLocale.js'
import { frErrForm } from '../../lib/frErr'
import CellulesProduitQuantite, { EnteteProduitQuantite } from './CellulesProduitQuantite'
import { AlerteErreur } from '../../ui/AlertesServeur'
import { TableauLignes } from '../../ui/TableauDefilant'
import { erreurComptageSeries, parseSeries } from './numerosSerie.js'
import { messageSaisieNonEntiere } from './validationEntiers'

const frError = (err, fallback = 'Une erreur est survenue. Réessayez.') => frErrForm(err, fallback)

// G5 — Réceptions fournisseur (goods-in / entrée de marchandises).
// La confirmation d'une réception incrémente le stock (MouvementStock ENTREE)
// pour les quantités reçues et avance le statut du bon de commande fournisseur.
// Usage INTERNE : aucun prix client-facing n'apparaît ici.

const REC_STATUTS = {
  brouillon: 'Brouillon',
  confirme: 'Confirmé',
  annule: 'Annulé',
}
const statutLabel = (s) => REC_STATUTS[s] || s || ''

// Traduit une erreur serveur DRF en phrase FR lisible (jamais de JSON brut).
const fmtDateFR = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR')
}

// Quantité restante à recevoir d'une ligne de BCF (jamais négative).
const resteLigne = (l) => Math.max((Number(l.quantite) || 0) - (Number(l.quantite_recue) || 0), 0)

// ── Modal : nouvelle réception depuis un BCF non entièrement reçu ────────────
export function NouvelleReception({ bonsRecevables, bonInitial = '', onClose, onSaved }) {
  const [bonId, setBonId] = useState(bonInitial)
  const [bon, setBon] = useState(null)
  // EZ10 — la date valait '' : il fallait la saisir alors que la reception
  // se fait, dans la quasi-totalite des cas, LE JOUR MEME. Defaut = aujourd'hui
  // (valider bat retaper — Fiori/Zuko) ; le champ reste librement modifiable.
  const [dateReception, setDateReception] = useState(() => todayLocalIso())
  const [note, setNote] = useState('')
  const [saisies, setSaisies] = useState({})   // { ligneCmdId: quantité }
  // N° de série / lot par ligne (optionnels, repliés par défaut).
  const [series, setSeries] = useState({})      // { ligneCmdId: texte }
  const [lots, setLots] = useState({})          // { ligneCmdId: texte }
  const [peremptions, setPeremptions] = useState({})  // AAPV39 { ligneCmdId: AAAA-MM-JJ }
  const [ouvertes, setOuvertes] = useState({})  // { ligneCmdId: bool }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // AERR37 — un BCF choisi ou une note saisie : clic extérieur / Échap demandent avant de fermer.
  const dirty = Boolean(bonId || note.trim())
  useDirtyGuard(dirty)

  // Charge le détail (lignes à jour) du BCF choisi.
  useEffect(() => {
    // Réinitialise l'aperçu quand aucun BCF n'est choisi (reset volontaire).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- remise à zéro volontaire quand aucun BCF n'est choisi (D-ENF22)
    if (!bonId) { setBon(null); setSaisies({}); setSeries({}); setLots({}); setOuvertes({}); return }
    let active = true
    stockApi.getBonCommandeFournisseur(bonId)
      .then((r) => {
        if (!active) return
        setBon(r.data)
        // EZ10 — la quantite recue n'etait PAS pre-remplie : le magasinier
        // retapait la commande ligne par ligne alors que la reception est
        // conforme dans l'immense majorite des cas. Defaut = le RESTE
        // commande ; il ne reste qu'a corriger les ecarts (1 saisie par
        // ligne qui differe, zero sinon).
        const prefill = {}
        for (const l of (r.data?.lignes ?? [])) {
          const reste = resteLigne(l)
          if (reste > 0) prefill[l.id] = String(reste)
        }
        setSaisies(prefill)
      })
      .catch(() => { if (active) setBon(null) })
    return () => { active = false }
  }, [bonId])

  const lignes = bon?.lignes ?? []

  const toutRecevoir = () => {
    const next = {}
    for (const l of lignes) {
      const reste = resteLigne(l)
      if (reste > 0) next[l.id] = String(reste)
    }
    setSaisies(next)
  }

  // Erreur de comptage des séries d'une ligne (jamais d'ajustement silencieux).
  const erreurSeries = (l) => {
    const qte = Math.min(Math.floor(Number(saisies[l.id])), resteLigne(l))
    return erreurComptageSeries(series[l.id], qte)
  }

  const submit = async (confirmer) => {
    setError(null)
    const nonEntiere = messageSaisieNonEntiere(lignes, (l) => saisies[l.id])  // AERR87 — jamais tronquée
    if (nonEntiere) { setError(nonEntiere); return }
    const lignesEnErreur = lignes.filter((l) => erreurSeries(l))
    if (lignesEnErreur.length > 0) {
      setOuvertes((o) => ({ ...o, ...Object.fromEntries(lignesEnErreur.map((l) => [l.id, true])) }))
      setError('Corrigez le nombre de n° de série (plus de séries que de quantités reçues).')
      return
    }
    const payloadLignes = lignes
      .map((l) => {
        const reste = resteLigne(l)
        const qte = Math.min(Math.floor(Number(saisies[l.id])), reste)
        if (!(Number.isFinite(qte) && qte > 0)) return null
        const ligne = { ligne_commande: l.id, quantite: qte }
        const nums = parseSeries(series[l.id])
        if (nums.length > 0) ligne.numeros_serie = nums
        const lot = (lots[l.id] ?? '').trim()
        if (lot) ligne.numero_lot = lot
        if (lot && peremptions[l.id]) ligne.date_peremption = peremptions[l.id]
        return ligne
      })
      .filter(Boolean)
    if (!bonId) { setError('Choisissez un bon de commande.'); return }
    if (payloadLignes.length === 0) {
      setError('Saisissez au moins une quantité à réceptionner.'); return
    }
    setBusy(true)
    try {
      const r = await stockApi.createReceptionFournisseur({
        bon_commande: Number(bonId),
        date_reception: dateReception || null,
        note: note || null,
        lignes: payloadLignes,
      })
      if (confirmer) await stockApi.confirmerReceptionFournisseur(r.data.id)
      onSaved?.(confirmer
        ? 'Réception confirmée — le stock a été incrémenté.'
        : 'Réception enregistrée en brouillon.')
      onClose()
    } catch (err) {
      setError(frError(err, "L'enregistrement de la réception a échoué."))
    } finally { setBusy(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) confirmLeaveIfDirty(dirty).then((ok) => ok && onClose()) }}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nouvelle réception fournisseur</DialogTitle>
          <DialogDescription>
            Saisissez les quantités effectivement reçues. À la confirmation,
            le stock est incrémenté et le bon de commande avance vers reçu /
            partiellement reçu. Donnée interne.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="rec-bon">Bon de commande</label>
            {/* EZ10 — c'etait le Select sans recherche : sur un catalogue de
                bons de commande, retrouver le bon exigeait de derouler toute la
                liste. Le kit renvoie explicitement vers le Combobox EXISTANT
                pour ce cas — zero composant nouveau. */}
            <Combobox
              id="rec-bon"
              options={bonsRecevables.map((b) => ({
                value: String(b.id),
                label: `${b.reference}${b.fournisseur_nom ? ` · ${b.fournisseur_nom}` : ''}`,
              }))}
              value={bonId ? String(bonId) : null}
              onChange={(v) => setBonId(v || '')}
              placeholder="— Choisir un bon de commande —"
              searchPlaceholder="Référence ou fournisseur…"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium" htmlFor="rec-date">Date de réception</label>
            <Input id="rec-date" type="date" value={dateReception}
                   onChange={(e) => setDateReception(e.target.value)} />
          </div>
        </div>

        {bon && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Lignes à réceptionner</span>
              <Button type="button" variant="outline" size="sm" onClick={toutRecevoir}>
                Tout recevoir
              </Button>
            </div>
            <TableauLignes enveloppe="overflow-x-auto rounded-lg border border-border" className="w-full min-w-[34rem] text-sm"
              tete={(
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Article</th>
                    <th className="px-3 py-2 text-left font-semibold">Commandé</th>
                    <th className="px-3 py-2 text-left font-semibold">Déjà reçu</th>
                    <th className="px-3 py-2 text-left font-semibold">Reste</th>
                    <th className="px-3 py-2 text-left font-semibold">À recevoir</th>
                  </tr>
                </thead>
              )}>
              {lignes.map((l) => {
                const reste = resteLigne(l)
                return (
                  <tr key={l.id} className="border-t border-border">
                    <CellulesProduitQuantite l={l} />
                    <td className="px-3 py-2 tabular-nums">{l.quantite_recue ?? 0}</td>
                    <td className="px-3 py-2 tabular-nums">{reste}</td>
                    <td className="px-3 py-2">
                      {reste > 0 ? (
                        <Input type="number" min="0" max={reste} inputMode="numeric" className="h-9 w-24"
                               placeholder={`/${reste}`}
                               value={saisies[l.id] ?? ''}
                               onChange={(e) => setSaisies((s) => ({ ...s, [l.id]: e.target.value }))} />
                      ) : <span className="text-xs text-muted-foreground">soldée</span>}
                    </td>
                  </tr>
                )
              })}
            </TableauLignes>
            {lignes.filter((l) => resteLigne(l) > 0).map((l) => {
              const qte = Math.min(Math.floor(Number(saisies[l.id])), resteLigne(l))
              const attendus = Number.isFinite(qte) && qte > 0 ? qte : 0
              const err = erreurSeries(l)
              return (
                <div key={`ser-${l.id}`} className="text-sm">
                  <button type="button" className="text-xs text-primary underline"
                          aria-expanded={!!ouvertes[l.id]}
                          onClick={() => setOuvertes((o) => ({ ...o, [l.id]: !o[l.id] }))}>
                    N° de série / lot — {l.produit_nom ?? l.designation ?? 'ligne'}
                  </button>
                  {ouvertes[l.id] && (
                    <div className="mt-1 grid gap-2 sm:grid-cols-[2fr_1fr]">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-medium" htmlFor={`rec-series-${l.id}`}>
                          {`N° de série (un par ligne, ${attendus} attendus)`}
                        </label>
                        <Textarea id={`rec-series-${l.id}`} rows={3}
                                  aria-invalid={err ? 'true' : undefined}
                                  value={series[l.id] ?? ''}
                                  onChange={(e) => setSeries((x) => ({ ...x, [l.id]: e.target.value }))} />
                        {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-medium" htmlFor={`rec-lot-${l.id}`}>N° de lot (optionnel)</label>
                        <Input id={`rec-lot-${l.id}`} className="h-9" value={lots[l.id] ?? ''}
                               onChange={(e) => setLots((x) => ({ ...x, [l.id]: e.target.value }))} />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-medium" htmlFor={`rec-per-${l.id}`}>Péremption du lot (optionnel)</label>
                        <Input id={`rec-per-${l.id}`} type="date" className="h-9" value={peremptions[l.id] ?? ''}
                               onChange={(e) => setPeremptions((x) => ({ ...x, [l.id]: e.target.value }))} />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium" htmlFor="rec-note">Note</label>
          <Textarea id="rec-note" rows={2} value={note}
                    onChange={(e) => setNote(e.target.value)} />
        </div>

        <AlerteErreur error={error} />

        <DialogFooter className="flex-wrap">
          <Button type="button" variant="ghost" onClick={() => confirmLeaveIfDirty(dirty).then((ok) => ok && onClose())}>Annuler</Button>
          <Button type="button" variant="outline" loading={busy} onClick={() => submit(false)}>
            {busy ? '…' : 'Enregistrer en brouillon'}
          </Button>
          <Button type="button" variant="success" loading={busy} onClick={() => submit(true)}>
            {busy ? '…' : 'Confirmer la réception'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Modal : consultation d'une réception + confirmation d'un brouillon ───────
// Export nommé : testé directement (WR4 — « facturer cette réception »).
// ASTK21 (D-ASTK-3) — `peutReceptionner` / `peutPayer` sont des PROPS
// (calculées par la page, qui a le store) : les tests montent ce détail sans
// Provider. Un geste que le serveur refuserait n'est jamais affiché.
export function ReceptionDetail({ reception, onClose, onSaved, peutReceptionner = true, peutPayer = true }) {
  const [demanderConfirmation, dialogueConfirmation] = useConfirmation()
  const { stock_lots_series_actif: lotsSeriesActif } = useStockFlags()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [factureInfo, setFactureInfo] = useState(null)
  const [labelsBusy, setLabelsBusy] = useState(false)
  const lignes = reception?.lignes ?? []
  const isBrouillon = reception?.statut === 'brouillon'
  const isConfirme = reception?.statut === 'confirme'
  // AAPV24 — contrôle qualité à réception (plan d'échantillonnage NTWMS34) :
  // verdict saisi ici, « Confirmer » bloqué tant qu'il manque.
  const [qualite, setQualite] = useState(null)
  useEffect(() => {
    if (!reception?.id || reception?.statut !== 'brouillon') return undefined
    let actif = true
    // Lecture best-effort : sans plan (ou sans droit), l'écran reste inchangé.
    Promise.resolve()
      .then(() => stockApi.getEchantillonnageReception(reception.id))
      .then((r) => { if (actif) setQualite(r?.data ?? null) })
      .catch(() => {})
    return () => { actif = false }
  }, [reception?.id, reception?.statut])
  const controleManquant = Boolean(qualite?.echantillon_requis && !qualite?.controle)
  const saisirVerdict = async (resultat) => {
    setBusy(true); setError(null)
    try {
      const r = await stockApi.saisirControleQualiteReception(reception.id, {
        resultat, unites_controlees: qualite?.unites_attendues ?? 0 })
      setQualite((q) => ({ ...q, controle: r.data }))
    } catch (err) {
      setError(frError(err, "L'enregistrement du contrôle qualité a échoué."))
    } finally { setBusy(false) }
  }

  const confirmer = async () => {
    setBusy(true); setError(null)
    try {
      await stockApi.confirmerReceptionFournisseur(reception.id)
      onSaved?.('Réception confirmée — le stock a été incrémenté.')
      onClose()
    } catch (err) {
      setError(frError(err, 'La confirmation a échoué.'))
    } finally { setBusy(false) }
  }

  const annuler = async () => {
    // AAPV13 — une réception CONFIRMÉE s'annule par contre-passation.
    if (!(await demanderConfirmation({
      title: 'Annuler cette réception ?',
      description: isConfirme
        ? 'La réception est confirmée : son entrée de stock sera contre-passée.' : undefined,
      confirmLabel: 'Annuler la réception',
    }))) return
    setBusy(true); setError(null)
    try {
      await stockApi.annulerReceptionFournisseur(reception.id, reception.statut)
      onSaved?.(isConfirme ? 'Réception annulée (contre-passation).' : 'Réception annulée.')
      onClose()
    } catch (err) {
      setError(frError(err, "L'annulation a échoué."))
    } finally { setBusy(false) }
  }

  // WR4 / FG56 — « facturer cette réception » : crée une facture fournisseur
  // à partir de la réception confirmée (montants dérivés des lignes du BCF).
  const facturer = async () => {
    setBusy(true); setError(null); setFactureInfo(null)
    try {
      const r = await stockApi.facturerReception(reception.id)
      const ff = r.data ?? {}
      setFactureInfo(`Facture fournisseur ${ff.reference ?? ''} créée (${
        formatMAD(ff.montant_ttc ?? 0)} TTC).`)
      onSaved?.()
    } catch (err) {
      setError(frError(err, 'La facturation de la réception a échoué.'))
    } finally { setBusy(false) }
  }

  // ZSTK6 — planche d'étiquettes lot/série imprimable : une étiquette par
  // numéro de série reçu + une par lot renseigné sur cette réception.
  const aSerieOuLot = lignes.some(
    (l) => (l.numeros_serie ?? []).length > 0 || l.numero_lot)
  // VX48 — onglet pré-ouvert SYNCHRONE avant l'await (Safari iOS bloque
  // silencieusement un window.open() post-await).
  const imprimerEtiquettes = async () => {
    const pending = openPdfInGesture()
    setLabelsBusy(true); setError(null)
    try {
      const res = await stockApi.receptionEtiquettes(reception.id)
      const blob = new Blob([res.data], { type: 'application/pdf' })
      if (!pending.deliver(blob, `etiquettes-reception-${reception.id}.pdf`)) {
        setError('Ouverture bloquée par le navigateur.')
      }
    } catch (err) {
      setError(frError(err, "L'impression des étiquettes a échoué."))
    } finally { setLabelsBusy(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Réception — {reception.reference}
            <StatusPill status={reception.statut} label={statutLabel(reception.statut)} />
          </DialogTitle>
          <DialogDescription>
            BCF {reception.bon_commande_reference ?? '—'}
            {reception.fournisseur_nom ? ` · ${reception.fournisseur_nom}` : ''}
            {' · '}{fmtDateFR(reception.date_reception || reception.date_creation)}
          </DialogDescription>
        </DialogHeader>

        {reception.note && (
          <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <span className="font-medium">Note : </span>{reception.note}
          </p>
        )}

        <TableauLignes enveloppe="overflow-x-auto rounded-lg border border-border" className="w-full min-w-[24rem] text-sm"
          tete={<EnteteProduitQuantite quantite="Quantité reçue" troisieme="Séries / Lot" />}>
          {lignes.length === 0 && (
            <tr><td colSpan={3} className="px-3 py-3 text-muted-foreground">Aucune ligne.</td></tr>
          )}
          {lignes.map((l) => (
            <tr key={l.id} className="border-t border-border">
              {/* AAPV40 — confirmée : la quantité ENTRÉE, la saisie en second. */}
              <CellulesProduitQuantite l={isConfirme && l.quantite_appliquee != null
                && Number(l.quantite_appliquee) !== Number(l.quantite)
                ? { ...l, quantite: `${l.quantite_appliquee} entré(s) (saisi ${l.quantite})` } : l} />
              <td className="px-3 py-2">
                {[(l.numeros_serie ?? []).join(', '), l.numero_lot ? `Lot ${l.numero_lot}` : '']
                  .filter(Boolean).join(' · ') || '—'}
              </td>
            </tr>
          ))}
        </TableauLignes>

        {isBrouillon && qualite?.echantillon_requis && (
          <div role="region" aria-label="Contrôle qualité"
               className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm">
            <span className="font-medium">Contrôle qualité</span>
            <span className="text-muted-foreground">
              {qualite.unites_attendues} unité(s) à contrôler
              {qualite.controle ? ` — verdict : ${qualite.controle.resultat === 'conforme' ? 'conforme' : 'non conforme'}` : ''}
            </span>
            {!qualite.controle && peutReceptionner && (
              <>
                <Button type="button" size="sm" variant="success" loading={busy}
                        onClick={() => saisirVerdict('conforme')}>Conforme</Button>
                <Button type="button" size="sm" variant="destructive" loading={busy}
                        onClick={() => saisirVerdict('non_conforme')}>Non conforme</Button>
              </>
            )}
          </div>
        )}
        <AlerteErreur error={error} />
        {factureInfo && (
          <div role="status" className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success">
            {factureInfo}
          </div>
        )}

        <DialogFooter className="flex-wrap">
          {peutReceptionner && (isBrouillon || isConfirme) && (
            <Button type="button" variant="destructive" loading={busy} onClick={annuler}>
              Annuler la réception
            </Button>
          )}
          {peutPayer && isConfirme && (
            <Button type="button" variant="outline" loading={busy} onClick={facturer}
                    title="Créer une facture fournisseur à partir de cette réception (interne)">
              <ReceiptText /> Facturer cette réception
            </Button>
          )}
          {/* ZSTK6 — étiquettes lot/série imprimables (uniquement si des
              numéros de série/lot ont été saisis sur cette réception).
              ZSTK13 — masquées si la société a désactivé lots/séries. */}
          {aSerieOuLot && lotsSeriesActif && (
            <Button type="button" variant="outline" loading={labelsBusy} onClick={imprimerEtiquettes}
                    title="Imprimer les étiquettes lot/série de cette réception">
              <Tags /> Étiquettes lot/série
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>Fermer</Button>
          {peutReceptionner && isBrouillon && (
            <Button type="button" variant="success" loading={busy} onClick={confirmer}
                    disabled={controleManquant}
                    title={controleManquant ? 'Saisissez d\'abord le contrôle qualité' : undefined}>
              {busy ? '…' : 'Confirmer (incrémente le stock)'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
      {dialogueConfirmation}
    </Dialog>
  )
}

export default function ReceptionsFournisseur() {
  // ASTK21 — réceptionner (créer/confirmer/annuler) et facturer (payer).
  const peutReceptionner = usePermissionAchats('achats_receptionner')
  const peutPayer = usePermissionAchats('achats_payer')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [info, setInfo] = useState(null)
  const [bons, setBons] = useState([])
  const [selected, setSelected] = useState(null)
  const [creating, setCreating] = useState(false)
  // Stock L5 — « Recevoir » d'un écran du module : `?commande=<id>` ouvre la réception de cette commande.
  const [parametres, setParametres] = useSearchParams()
  const commande = parametres.get('commande')
  const [bonsLus, setBonsLus] = useState(false)

  const reload = () => {
    fetchAllPages((page) => stockApi.getReceptionsFournisseur({ ordering: '-date_creation', page }).then((r) => r.data), { concurrency: 3 })
      .then((rows) => setItems(Array.isArray(rows) ? rows : (rows?.results ?? [])))
      .catch(() => setError('Chargement des réceptions impossible.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    reload()
    fetchAllPages((page) => stockApi.getBonsCommandeFournisseur({ page }).then((r) => r.data), { concurrency: 3 })
      .then((rows) => { setBons(Array.isArray(rows) ? rows : (rows?.results ?? [])); setBonsLus(true) })
      .catch(() => {})
  }, [])

  // Bons recevables : envoyés et pas encore entièrement reçus.
  const bonsRecevables = useMemo(
    () => bons.filter((b) => b.statut === 'envoye' && !b.est_entierement_recu),
    [bons])

  const demandee = commande ? bonsRecevables.find((b) => String(b.id) === commande) : null
  const fermer = () => { setCreating(false); if (commande) setParametres({}, { replace: true }) }

  const openReception = async (r) => {
    try {
      const resp = await stockApi.getReceptionFournisseur(r.id)
      setSelected(resp.data)
    } catch { setSelected(r) }
  }

  const onSaved = (msg) => { reload(); if (msg) setInfo(msg) }

  const columns = useMemo(() => [
    { id: 'reference', header: 'Référence', minWidth: 140,
      accessor: (r) => r.reference ?? '' },
    { id: 'bon_commande_reference', header: 'BCF', width: 140,
      accessor: (r) => r.bon_commande_reference ?? '',
      cell: (v) => v || <span className="text-muted-foreground">—</span> },
    { id: 'fournisseur_nom', header: 'Fournisseur', minWidth: 160,
      accessor: (r) => r.fournisseur_nom ?? '',
      cell: (v) => v || <span className="text-muted-foreground">—</span> },
    { id: 'statut', header: 'Statut', width: 120, searchable: false,
      accessor: (r) => r.statut,
      cell: (v) => <StatusPill status={v} label={statutLabel(v)} /> },
    { id: 'date', header: 'Date', width: 120, searchable: false,
      accessor: (r) => r.date_reception || r.date_creation,
      cell: (v) => fmtDateFR(v) },
    { id: 'total_recu', header: 'Articles reçus', align: 'right', width: 120, searchable: false,
      accessor: (r) => r.total_recu ?? 0 },
  ], [])

  return (
    <div className="ui-root flex flex-col gap-4 px-4 py-5 sm:px-5">
      <EnteteStock
        icon={PackageCheck}
        title="Réceptions fournisseur"
        subtitle={`${items.length} réception(s)`}
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            {peutReceptionner && (
              <Button onClick={() => setCreating(true)} disabled={bonsRecevables.length === 0}
                      title={bonsRecevables.length === 0
                        ? 'Aucun bon de commande envoyé à réceptionner'
                        : undefined}>
                <Plus /> Nouvelle réception
              </Button>
            )}
          </div>
        )}
      />

      <AlerteErreur error={error} />
      {info && (
        <div
          role="status"
          data-testid="reception-succes"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success"
        >
          <span>{info}</span>
        </div>
      )}

      <TableauStock items={items} columns={columns} loading={loading}
        searchPlaceholder="Rechercher (référence, BCF, fournisseur)…"
        globalColumns={['reference', 'bon_commande_reference', 'fournisseur_nom']}
        onRowClick={openReception}
        emptyTitle="Aucune réception fournisseur"
        emptyDescription="Créez-en une depuis un bon de commande fournisseur envoyé."
        emptyAction={peutReceptionner && bonsRecevables.length > 0
          ? <Button size="sm" onClick={() => setCreating(true)}><Plus className="size-4" /> Nouvelle réception</Button>
          : undefined}
        aria-label="Réceptions fournisseur"
      />

      {commande && bonsLus && !demandee && <p role="status" className="text-sm">Cette commande n’a rien à recevoir pour l’instant.</p>}
      {(creating || (demandee && peutReceptionner)) && (
        <NouvelleReception bonsRecevables={bonsRecevables} bonInitial={demandee ? String(demandee.id) : ''}
                           onClose={fermer} onSaved={onSaved} />
      )}
      {selected && (
        <ReceptionDetail reception={selected}
                         peutReceptionner={peutReceptionner} peutPayer={peutPayer}
                         onClose={() => setSelected(null)} onSaved={onSaved} />
      )}
    </div>
  )
}
