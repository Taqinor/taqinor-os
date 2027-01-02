import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useEffect, useState } from 'react'
import useFormulaireReglages from './useFormulaireReglages'
import { Link } from 'react-router-dom'
import { CalendarCheck2, ShieldCheck } from 'lucide-react'
import stockApi from '../../api/stockApi'
import { Button, Card, CardContent, Input, Switch } from '../../ui'
import { toast } from '../../ui/confirm'
import ReglesApprobationAchatSection from './ReglesApprobationAchatSection'
import { PageChargement, PageReglages } from './EtatsSection'
import { useFormulaireReglage } from './useFormulaireReglage'
import { FormulairePage } from './FormulaireReglage'
import { Field } from './peComponents'

/* ============================================================================
   WIR26 — Paramètres → Achats (`stock.AchatsParametres`, singleton par
   société, `AchatsParametres.for_company`). Jusqu'ici sans écran : la RAS-TVA
   (XPUR2, LF 2024) était inactivable sans accès direct à la base, et les
   tolérances du rapprochement 3 voies (XPUR10) tout autant. Le blocage
   paiement sur conformité expirée (XPUR1) est exposé sur le même objet.
   Toute la logique serveur (retenue RAS-TVA au paiement, gate conformité,
   exceptions 3-voies) existe déjà et est testée — cet écran ne fait que
   piloter les interrupteurs.
   ========================================================================== */

const emptyForm = {
  bloquer_paiement_conformite_expiree: false,
  ras_tva_actif: false,
  tolerance_prix_pct: '0',
  tolerance_prix_absolu_mad: '0',
  tolerance_quantite_pct: '0',
  // Procure-to-Pay (NTP2P4 / NTP2P7 / NTP2P37) — tous OFF par défaut :
  // comportement historique strictement inchangé tant qu'ils ne sont pas
  // activés par la société.
  budget_departement_actif: false,
  onboarding_fournisseur_obligatoire: false,
  sod_stricte: false,
  // NTP2P31 — notification immédiate du valideur direction (NTP2P45) sur
  // une note de frais escaladée (NTP2P11). N'affecte jamais le calcul
  // d'escalade lui-même.
  plafond_notes_frais_actif: false,
  relance_bcf_actif: false,  // ACEL42 — relance proposée des BCF en retard (tâche de nuit)
}

const NOMS = {
  bloquer_paiement_conformite_expiree: 'Blocage sur conformité expirée',
  ras_tva_actif: 'RAS-TVA',
  tolerance_prix_pct: 'Écart de prix toléré (%)',
  tolerance_prix_absolu_mad: 'Écart de prix toléré (MAD)',
  tolerance_quantite_pct: 'Écart de quantité toléré (%)',
  budget_departement_actif: 'Contrôle budgétaire par département',
  onboarding_fournisseur_obligatoire: 'Dossier d’onboarding obligatoire',
  sod_stricte: 'Séparation des tâches',
  plafond_notes_frais_actif: 'Alerte note de frais escaladée',
  relance_bcf_actif: 'Relance des BCF en retard',
}

// Seuls les champs réellement changés sont jugés ; rien n'est arrondi ni corrigé.
function refusTolerances(changes) {
  const refus = {}
  for (const cle of ['tolerance_prix_pct', 'tolerance_quantite_pct']) {
    if (cle in changes && !(Number(changes[cle]) >= 0 && Number(changes[cle]) <= 100)) {
      refus[cle] = ['Le pourcentage doit être entre 0 et 100.']
    }
  }
  if (Number(changes.tolerance_prix_absolu_mad) < 0) {
    refus.tolerance_prix_absolu_mad = ['Le montant ne peut pas être négatif.']
  }
  return Object.keys(refus).length ? refus : null
}

const depuisServeur = (d = {}) => Object.fromEntries(Object.entries(emptyForm).map(
  ([cle, defaut]) => [cle, typeof defaut === 'boolean' ? !!d[cle] : d[cle] ?? defaut]))

export default function AchatsParametresPage() {
  const { id, setId, form, setForm, loading, setLoading, setField } = useFormulaireReglages(emptyForm)
  const peutModifier = useCanModifierParametres() // TP-42
  const [echecLecture, setEchecLecture] = useState(false)
  const [essai, setEssai] = useState(0)
  const reessayer = () => { setLoading(true); setEssai((n) => n + 1) }  // AERR124 — fini le « Enregistrer » muet
  const formulaire = useFormulaireReglage(form, {
    lire: () => stockApi.getAchatsParametres().then((r) => depuisServeur(r.data ?? {})),
    poser: setForm,
    noms: NOMS,
  })
  const { recaler } = formulaire

  useEffect(() => {
    let active = true
    stockApi.getAchatsParametres()
      .then((r) => {
        if (!active) return
        const data = r.data ?? {}
        setId(data.id ?? null)
        setForm(depuisServeur(data))
        setEchecLecture(false)
        recaler()
      })
      .catch(() => { if (active) setEchecLecture(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [setId, setForm, setLoading, essai, recaler])

  const enregistrer = () => {
    if (!id || !formulaire.modifie) return
    formulaire.enregistrer((changes) => {
      const refus = refusTolerances(changes)
      if (refus) {
        // La phrase près du bouton reprend le libellé d'écran, pas le nom interne.
        const [cle, [message]] = Object.entries(refus)[0]
        const data = { detail: `${NOMS[cle]} : ${message}`, ...refus }
        return Promise.reject({ response: { status: 400, data } })
      }
      return stockApi.updateAchatsParametres(id, changes)
        .then((r) => {
          setForm((f) => depuisServeur({ ...f, ...(r.data ?? {}) }))
          toast.success('Paramètres achats enregistrés.')
        })
    })
  }

  if (loading) return <PageChargement />

  return (
    <PageReglages titre="Achats"
      sousTitre={
        <>
          Réglages achats/fournisseurs de la société — conformité, RAS-TVA et
          tolérances de rapprochement.
        </>
      }
      actions={(
        <>
        {/* NTP2P30 — wizard de clôture de fin de mois (agrégateur lecture
            seule : factures en exception, demandes anciennes, documents
            expirés). */}
        <Button asChild variant="outline">
          <Link to="/parametres/achats/cloture">
            <CalendarCheck2 /> Clôture de fin de mois
          </Link>
        </Button>
        </>
      )}>

      {echecLecture && (
        <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-destructive">
          Réglages illisibles — paramètres achats non lus, l’enregistrement est bloqué.
          <Button type="button" size="sm" variant="outline" onClick={reessayer}>Réessayer</Button>
        </p>)}
      <FormulairePage formulaire={formulaire} save={enregistrer} peutModifier={peutModifier} desactive={!id || echecLecture}>
        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
              Conformité fournisseur
            </h2>
            <Field champ="bloquer_paiement_conformite_expiree">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch
                  id="ap-bloquer-conformite"
                  aria-label="Bloquer le paiement si conformité expirée"
                  checked={form.bloquer_paiement_conformite_expiree}
                  onCheckedChange={(v) => setField('bloquer_paiement_conformite_expiree', v)}
                />
                Bloquer le paiement si un document de conformité obligatoire est
                manquant ou expiré
              </label>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
              Procure-to-Pay
            </h2>
            <Field champ="budget_departement_actif">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch
                  id="ap-budget-departement"
                  aria-label="Activer le contrôle budgétaire par département"
                  checked={form.budget_departement_actif}
                  onCheckedChange={(v) => setField('budget_departement_actif', v)}
                />
                Refuser une demande d&apos;achat qui dépasse le budget restant du
                département
              </label>
            </Field>
            <Field champ="onboarding_fournisseur_obligatoire">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch
                  id="ap-onboarding-obligatoire"
                  aria-label="Exiger un dossier d’onboarding fournisseur validé"
                  checked={form.onboarding_fournisseur_obligatoire}
                  onCheckedChange={(v) => setField('onboarding_fournisseur_obligatoire', v)}
                />
                Exiger un dossier d&apos;onboarding VALIDÉ avant tout bon de
                commande fournisseur
              </label>
            </Field>
            <Field champ="sod_stricte">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch
                  id="ap-sod-stricte"
                  aria-label="Activer la séparation des tâches stricte"
                  checked={form.sod_stricte}
                  onCheckedChange={(v) => setField('sod_stricte', v)}
                />
                Séparation des tâches : interdire au créateur d&apos;approuver sa
                propre demande ou note de frais escaladée
              </label>
            </Field>
            <Field champ="plafond_notes_frais_actif">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch
                  id="ap-plafond-notes-frais-actif"
                  aria-label="Notifier immédiatement la direction sur une note de frais escaladée"
                  checked={form.plafond_notes_frais_actif}
                  onCheckedChange={(v) => setField('plafond_notes_frais_actif', v)}
                />
                Notifier immédiatement le valideur direction quand une note de
                frais dépasse le seuil d&apos;escalade
              </label>
            </Field>
            <p className="text-xs text-muted-foreground">
              Les quatre sont désactivés par défaut : tant qu&apos;ils le sont,
              le cycle achats reste exactement celui d&apos;avant.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="text-sm font-semibold">RAS-TVA (loi de finances 2024)</h2>
            <Field champ="ras_tva_actif">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch
                  id="ap-ras-tva-actif"
                  aria-label="Activer la RAS-TVA"
                  checked={form.ras_tva_actif}
                  onCheckedChange={(v) => setField('ras_tva_actif', v)}
                />
                Calculer et retenir la RAS-TVA à chaque paiement fournisseur
              </label>
            </Field>
            <p className="text-xs text-muted-foreground">
              Désactivé par défaut (comportement historique — paiement
              intégral, aucune retenue).
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <Field champ="relance_bcf_actif">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch id="ap-relance-bcf" aria-label="Proposer la relance des BCF en retard"
                  checked={form.relance_bcf_actif} onCheckedChange={(v) => setField('relance_bcf_actif', v)} />
                Chaque nuit, proposer aux acheteurs la relance des bons de commande fournisseur en retard
              </label>
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 pt-4 sm:pt-5">
            <h2 className="text-sm font-semibold">
              Tolérances du rapprochement 3 voies
            </h2>
            <p className="text-xs text-muted-foreground">
              0 = comportement historique (aucune tolérance, tout écart passe
              la facture en exception).
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Écart de prix toléré (%)" htmlFor="ap-tol-prix-pct" champ="tolerance_prix_pct">
                <Input id="ap-tol-prix-pct" type="number" step="any" noValidate
                       value={form.tolerance_prix_pct}
                       onChange={(e) => setField('tolerance_prix_pct', e.target.value)} />
              </Field>
              <Field label="Écart de prix toléré (MAD)" htmlFor="ap-tol-prix-abs" champ="tolerance_prix_absolu_mad">
                <Input id="ap-tol-prix-abs" type="number" step="any" noValidate
                       value={form.tolerance_prix_absolu_mad}
                       onChange={(e) => setField('tolerance_prix_absolu_mad', e.target.value)} />
              </Field>
              <Field label="Écart de quantité toléré (%)" htmlFor="ap-tol-qte-pct" champ="tolerance_quantite_pct">
                <Input id="ap-tol-qte-pct" type="number" step="any" noValidate
                       value={form.tolerance_quantite_pct}
                       onChange={(e) => setField('tolerance_quantite_pct', e.target.value)} />
              </Field>
            </div>
          </CardContent>
        </Card>
      </FormulairePage>

      {/* NTP2P32 — CRUD des règles d'approbation d'achat (seuil/chantier/nb
          approbateurs), écran autonome (ses propres appels API, jamais
          rattaché au formulaire AchatsParametres ci-dessus). */}
      <ReglesApprobationAchatSection />
    </PageReglages>
  )
}
