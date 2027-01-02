// Onglet « Avancé » de la page Paramètres (hypothèses ROI, logique de devis,
// types d'intervention, checklist d'exécution, champs personnalisés). Restylé
// sur le système de design (@/ui) ; champs, libellés et comportement identiques.
import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus, Trash2, Pencil, Check, X, ChevronUp, ChevronDown, BarChart3, Download,
} from 'lucide-react'
import { formatMAD } from '../../lib/format'
import { PRODUCTIBLE_NET_FACTOR } from '../../features/ventes/solar'
import {
  Input, Button, IconButton, Badge,
  Checkbox, Switch, EmptyState,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  CarteContenu,
} from '../../ui'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import reportingApi from '../../api/reportingApi'
import { downloadBlobInGesture } from '../../utils/downloadBlob'
import { SectionTitle, Field, ChampMontant, CarteSection, ErreurChamp, SelectTypeChamp } from './peComponents'
import ChampLigne from './ChampLigne'
import { BoutonActifInactif, BoutonSupprimerLigne } from './EtatsSection'
import { CHAMP_ECART_RECETTE, erreurDuChamp } from './peConstants'
import { ErreursChamps } from './valeursAvant'
import {
  CHAMPS_SEUILS_8221, REGLAGES_CI_NOMBRES, REGLAGES_CI_BOOLEENS,
  CHAMP_GARANTIE_VALIDATION, versTexte, erreurGarantieLocale,
} from './reglagesCi'
// VX233 — feed d'audit extrait, paramétrable par section (filtre dynamique ici).
import { useHasPermission, useCanLireInterventions } from '../../hooks/useHasPermission'
// WIR112 — équipes terrain canoniques (DC40), à côté des Types d'intervention.
import EquipeTerrainSection from './EquipeTerrainSection'
// WIR114 (ZFSM3) — modèles de fiche d'intervention (champs de compte-rendu).
import FicheInterventionModelesSection from './FicheInterventionModelesSection'
import EchecLecture from './EchecLecture'
import Pli from './Pli'
import { ancre } from './ancres'

// WIR67 — modules « customfieldables » (miroir de
// `customfields.registry` : 8 clés natives + pilotes ARC31 contrat/vehicule
// + WIR67 kb_article). Remplace le sélecteur figé lead/client/produit : un
// champ personnalisé peut cibler n'importe quel module enregistré, et le
// widget s'affiche là où `<CustomFieldsInput>` est monté (lead/client/produit
// aujourd'hui, article KB via ArticleEditor).
const CUSTOMFIELD_MODULES = [
  { key: 'lead', label: 'Leads' },
  { key: 'client', label: 'Clients' },
  { key: 'produit', label: 'Produits' },
  { key: 'devis', label: 'Devis' },
  { key: 'installation', label: 'Chantiers' },
  { key: 'ticket', label: 'Tickets SAV' },
  { key: 'document', label: 'Documents GED' },
  { key: 'fournisseur', label: 'Fournisseurs' },
  { key: 'employe', label: 'Employés' },
  { key: 'contrat', label: 'Contrats' },
  { key: 'vehicule', label: 'Véhicules' },
  { key: 'kb_article', label: 'Articles KB' },
  // ACAL294 — le calepinage est une cible du registre (`platform.py`) : son
  // champ se saisit dans la fiche du calepinage.
  { key: 'calepinage', label: 'Calepinages' },
]

/* AGR607 (Groupe AGR, 02/10/2026) — écart de recette pompage toléré (%),
   réglage société SANS défaut (AGR606), à côté des seuils 82-21. Vide = aide
   « non saisi : l'écart sera affiché sans verdict » ; une valeur tapée part
   telle quelle (step="any", jamais arrondie) ; le refus 400 du serveur
   s'affiche SOUS le champ. */
export function EcartRecettePompageField({ form, set, erreur }) {
  const message = useRefusLocal(erreur)(CHAMP_ECART_RECETTE)
  const valeur = form?.[CHAMP_ECART_RECETTE] ?? ''
  const vide = String(valeur).trim() === ''
  return (
    <Field label="Écart de recette pompage toléré (%)" htmlFor="pe-ecart-recette"
           aide={vide && !message ? "Non saisi : l'écart sera affiché sans verdict." : undefined}>
      <Input id="pe-ecart-recette" type="number" step="any"
             name={CHAMP_ECART_RECETTE} value={valeur} onChange={set}
             invalid={Boolean(message)}
             aria-describedby={message ? 'pe-ecart-recette-erreur' : undefined} />
      {message && (
        <p id="pe-ecart-recette-erreur" role="alert"
           className="text-[11.5px] font-medium text-destructive">
          {message}
        </p>
      )}
    </Field>
  )
}

/* CIQ639 (Groupe CIQ) — seuils 82-21 SOURCÉS (CIQ614) : la référence vient
   des textes (11 kW, 5 MW, servie par `seuils_sources` avec son article) ;
   la société ne saisit qu'une SURCHARGE, vide par défaut (fin du 1 000
   prérempli). Réglages C&I de CIQ622, tous SANS défaut : vide = « écart
   affiché sans verdict » / « non engagé ». Valeurs tapées envoyées telles
   quelles (step="any"), refus 400 du serveur sous le champ fautif. */

// Dans la page, `Field` dit déjà le refus sous le champ : ne pas le répéter.
function useRefusLocal(erreur) {
  const dits = useContext(ErreursChamps)
  return champ => (dits?.[champ] ? '' : erreurDuChamp(erreur, champ))
}

function ErreurSous({ id, message }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-[11.5px] font-medium text-destructive">
      {message}
    </p>
  )
}

// La ligne grise d'un bloc fermé : seulement les valeurs réellement posées.
const dit = (v) => String(v ?? '').trim()
const enLigne = (parties) => {
  const t = parties.filter(Boolean).join(' · ')
  return t && t[0].toUpperCase() + t.slice(1)
}
const RESUMES_CI = {
  recette_ecart_pmax_pct: v => `écart de puissance ${v} %`,
  recette_echantillon_iv_pct: v => `courbes I-V ${v} %`,
  recette_pr_seuil_interne: v => `alerte PR ${v} %`,
  recette_isolement_min_mohm: v => `isolement ${v} MΩ`,
  delai_intervention_suivi_heures: v => `intervention sous ${v} h`,
  delai_reception_definitive_mois: v => `réception définitive ${v} mois`,
  securite_obligatoire_avant_demarrage: () => 'sécurité obligatoire avant démarrage',
  garantie_production_autorisee: () => 'garantie de production autorisée',
}

// Un champ refusé (par le serveur ou avant l'envoi) ouvre son bloc.
function useRefuse(erreur) {
  const dits = useContext(ErreursChamps)
  return (...champs) => champs.some(c => dits?.[c] || erreurDuChamp(erreur, c))
}

export function SeuilsEtReglagesCiFields({ form, set, erreur, seuilsSources }) {
  const f = form || {}
  const garantieLocale = erreurGarantieLocale(f)
  const refus = useRefusLocal(erreur)
  const refuse = useRefuse(erreur)
  const seuils = CHAMPS_SEUILS_8221.map(({ champ, cle }) => dit(f[champ])
    && `${cle === 'declaration' ? 'Déclaration' : 'Autorisation'} ${dit(f[champ])} kW`)
  const recette = [
    ...REGLAGES_CI_NOMBRES.map(({ champ }) => dit(f[champ]) && RESUMES_CI[champ]?.(dit(f[champ]))),
    ...REGLAGES_CI_BOOLEENS.map(({ champ }) => f[champ] && RESUMES_CI[champ]?.()),
  ]
  const garantieMessage = refus(CHAMP_GARANTIE_VALIDATION) || garantieLocale
  return (
    <>
      <Pli titre="Seuils de la loi 82-21" niveau="h4" className="border-t border-border"
           valeurs={enLigne(seuils) || 'Rien de réglé : les seuils de la loi s’appliquent'}
           ouvre={refuse(...CHAMPS_SEUILS_8221.map(c => c.champ))} signal={erreur}>
      <div className="pe-grid-2">
      <p className="sm:col-span-2 text-[11px] text-muted-foreground">
        À la création d&apos;un chantier, un régime est proposé selon la
        puissance, et reste modifiable. Sous le 1er seuil : Déclaration. Entre
        les deux : Accord de raccordement. Au-dessus du 2nd : Autorisation.
      </p>
      {CHAMPS_SEUILS_8221.map(({ champ, cle, label }) => {
        const source = seuilsSources?.[cle]
        const message = refus(champ)
        const id = `pe-${champ}`
        return (
          <Field key={champ} label={label} htmlFor={id}
                 aide={source
                   ? `Vide : seuil de la loi, ${source.valeur_kw} kW (${source.source}).`
                   : 'Vide : seuil de la loi.'}>
            <Input id={id} type="number" step="any" name={champ}
                   value={versTexte(f[champ])} onChange={set}
                   invalid={Boolean(message)}
                   aria-describedby={message ? `${id}-erreur` : undefined} />
            <ErreurSous id={`${id}-erreur`} message={message} />
          </Field>
        )
      })}
      </div>
      </Pli>
      <Pli titre="Recette et suivi des chantiers" niveau="h4" className="border-t border-border"
           valeurs={enLigne(recette)} signal={erreur}
           ouvre={Boolean(garantieLocale) || refuse(CHAMP_GARANTIE_VALIDATION,
             ...REGLAGES_CI_NOMBRES.map(c => c.champ), ...REGLAGES_CI_BOOLEENS.map(c => c.champ))}>
      <div className="pe-grid-2">
      {REGLAGES_CI_NOMBRES.map(({ champ, label, aide }) => {
        const message = refus(champ)
        const id = `pe-${champ}`
        const vide = versTexte(f[champ]).trim() === ''
        return (
          <Field key={champ} label={label} htmlFor={id}
                 aide={vide && !message ? aide : undefined}>
            <Input id={id} type="number" step="any" name={champ}
                   value={versTexte(f[champ])} onChange={set}
                   invalid={Boolean(message)}
                   aria-describedby={message ? `${id}-erreur` : undefined} />
            <ErreurSous id={`${id}-erreur`} message={message} />
          </Field>
        )
      })}
      {REGLAGES_CI_BOOLEENS.map(({ champ, label }) => (
        <label key={champ} className="flex min-h-11 items-center gap-2 text-[12.5px]">
          <input type="checkbox" name={champ} checked={!!f[champ]} onChange={set} />
          {label}
        </label>
      ))}
      <Field label="Validation de la garantie de production (qui, quand)"
             htmlFor="pe-garantie-validation">
        <Input id="pe-garantie-validation" type="text"
               name={CHAMP_GARANTIE_VALIDATION}
               value={versTexte(f[CHAMP_GARANTIE_VALIDATION])} onChange={set}
               invalid={Boolean(garantieMessage)}
               aria-describedby={garantieMessage ? 'pe-garantie-validation-erreur' : undefined} />
        {!f.garantie_production_autorisee && (
          <p className="text-[11px] text-muted-foreground">
            Non autorisée : aucune garantie de production n&apos;est imprimée.
          </p>
        )}
        <ErreurSous id="pe-garantie-validation-erreur" message={garantieMessage} />
      </Field>
      </div>
      </Pli>
    </>
  )
}

export default function AvanceSection({
  form, set,
  profile = null,
  profileError = null,
  assignables = [], echecs = {}, relire = {},
  typesItv, newType, setNewType, addType, nomType, delType,
  checklistEtapes,
  cfModule, setCfModule, cfDefs, newCf, setNewCf, addCf, delCf, loadCfDefs,
  cfEditId, cfEdit, cfModifie = false, setCfEdit, openCfEdit, cancelCfEdit, saveCfEdit,
  toggleCfActif, moveCf,
}) {
  // ALEC28 (D-ALEC-3) — le journal des réglages exige `journal_activite_voir`.
  const voitJournal = useHasPermission('journal_activite_voir')
  const accesMontant = useAccesMontant()
  const accesAdmin = useAccesMontant({ administrateur: true })
  const refuse = useRefuse(profileError)
  const lireChantiers = useCanLireInterventions()
  // L787 — impact inline de l'économie : production annuelle d'1 kWc valorisée
  // au tarif ONEE, recalculée en direct à l'édition (repère pédagogique ;
  // autoconsommation/payback restent sur l'écran devis). AMOT64 (D-AMOT-3 = a)
  // — production NETTE comme le moteur (productible × pertes système) ; le
  // « rendement global » n'est plus à l'écran. Productible vide = PVGIS de la
  // ville du client : pas de chiffre société à valoriser ici.
  const productibleSaisi = String(form.productible_kwh_kwc ?? '').trim() !== ''
  const prodParKwc = Math.round(
    (Number(form.productible_kwh_kwc) || 0) * PRODUCTIBLE_NET_FACTOR)
  const ecoParKwc = Math.round(prodParKwc * (Number(form.onee_tarif_kwh) || 0))
  const fmtMad = (n) => formatMAD(n, { decimals: 0, withSymbol: false })

  // WIR101 — répartition d'un champ personnalisé listable (group-by FG94) :
  // ouvre un panneau table + export xlsx sans quitter l'écran d'administration.
  const [cfDist, setCfDist] = useState(null)
  const [cfDistBusy, setCfDistBusy] = useState(false)
  const openCfDist = (d) => {
    setCfDist({ code: d.code, libelle: d.libelle, rows: null, total: 0, error: false })
    reportingApi.cfGroupBy(cfModule, d.code)
      .then(r => setCfDist({
        code: d.code, libelle: d.libelle,
        rows: r.data?.rows || [], total: r.data?.total || 0, error: false,
      }))
      .catch(() => setCfDist({
        code: d.code, libelle: d.libelle, rows: [], total: 0, error: true,
      }))
  }
  const closeCfDist = () => setCfDist(null)
  const exportCfDist = () => {
    if (!cfDist) return
    const pending = downloadBlobInGesture()
    setCfDistBusy(true)
    reportingApi.cfGroupByXlsx(cfModule, cfDist.code)
      .then(r => pending.deliver(r.data, `repartition-${cfDist.code}.xlsx`))
      .catch(() => {})
      .finally(() => setCfDistBusy(false))
  }

  const onee = dit(form.onee_tarif_kwh)
  const productible = dit(form.productible_kwh_kwc)
  const resumeTarif = enLigne([
    onee && `tarif ONEE ${onee} MAD/kWh`,
    productible ? `productible ${productible} kWh/kWc` : onee && 'productible lu sur PVGIS',
  ])
  const seuilRemise = dit(form.discount_approval_threshold)
  const ecartPompage = dit(form[CHAMP_ECART_RECETTE])
  const echecsMax = dit(form.lockout_max_attempts)
  const dureeBlocage = dit(form.lockout_duration_minutes)
  const expiration = dit(form.password_expiry_days)
  const retention = dit(form.audit_retention_days)
  const longueur = dit(form.password_min_length)
  const resumeSecurite = enLigne([
    longueur && `mot de passe de ${longueur} caractères au moins`,
    form.password_require_complexity && 'mélange de caractères exigé',
    echecsMax && (Number(echecsMax) === 0 ? 'sans verrouillage'
      : `verrouillage après ${echecsMax} échecs${dureeBlocage && ` (${dureeBlocage} min)`}`),
    expiration && (Number(expiration) === 0 ? 'sans expiration' : `expire après ${expiration} jours`),
    retention && (Number(retention) === 0 ? 'journal sans limite' : `journal gardé ${retention} jours`),
  ])
  const prixCible = dit(form.prix_cible_kwc_defaut)
  const remiseMax = dit(form.remise_max_pct)
  const resumeDevis = enLigne([
    accesAdmin === 'visible' && prixCible && `prix cible ${prixCible} MAD/kWc`,
    accesMontant === 'visible' && remiseMax && `remise conseillée ${remiseMax} % au plus`,
  ])
  const moduleChamps = CUSTOMFIELD_MODULES.find(m => m.key === cfModule)?.label

  return (
    <>
      {/* ROI — hypothèses (tarif ONEE, productible) */}
      <CarteContenu contenu="pt-4 sm:pt-5">
        <SectionTitle label="Hypothèses ROI" icon={<><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></>}/>
        <Pli titre="Tarif et production" niveau="h4" className="border-t border-border"
             valeurs={resumeTarif} signal={profileError}
             ouvre={refuse('onee_tarif_kwh', 'productible_kwh_kwc')}>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Ces valeurs servent à estimer les économies et la rentabilité. Rien
          ne change tant que vous n'y touchez pas.
        </p>
        <div className="pe-grid-2">
          <Field label="Tarif ONEE moyen (MAD/kWh)" aide="Utilisé quand le distributeur n’est pas connu." htmlFor="pe-onee">
            <Input id="pe-onee" type="number" step="any"
                   name="onee_tarif_kwh" value={form.onee_tarif_kwh} onChange={set} />
          </Field>
          <Field label="Productible (kWh/kWc/an)" htmlFor="pe-productible">
            <Input id="pe-productible" type="number" step="any"
                   name="productible_kwh_kwc" placeholder="vide = PVGIS de la ville du client"
                   value={form.productible_kwh_kwc} onChange={set} />
          </Field>
          {/* L787 — impact recalculé en direct sous tarif ONEE / productible. */}
          <div className="sm:col-span-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-[12px] text-foreground">
            {productibleSaisi ? (
              <>
                ≈ <strong>{fmtMad(ecoParKwc)} MAD/an</strong> économisés pour
                {' '}<strong>1 kWc</strong> installé (production nette
                {' '}{fmtMad(prodParKwc)} kWh ×
                {' '}{Number(form.onee_tarif_kwh) || 0} MAD/kWh).
              </>
            ) : (
              <>
                Productible vide : chaque devis lit le productible PVGIS de la
                ville du client. Toute valeur saisie est appliquée telle quelle.
              </>
            )}
          </div>
          <p className="sm:col-span-2 text-[11px] text-muted-foreground">
            Le tarif ONEE ne sert que de repli quand le client n'a pas de
            distributeur connu (sinon la grille du distributeur s'applique).
          </p>
        </div>
        </Pli>
        {accesMontant !== 'absent' && (
        <Pli titre="Remise" niveau="h4" className="border-t border-border" signal={profileError}
             ouvre={refuse('discount_approval_threshold')}
             valeurs={accesMontant === 'visible'
               ? seuilRemise && `Approbation au-delà de ${seuilRemise} %` : 'Réservé'}>
        <div className="pe-grid-2">
          <ChampMontant label="Seuil d'approbation de remise (%)" htmlFor="pe-discount-thr"
                        aide="Au-delà, un administrateur approuve le devis avant l'envoi. Vide : désactivé.">
            <Input id="pe-discount-thr" type="number" step="any"
                   name="discount_approval_threshold" placeholder="vide = désactivé"
                   value={form.discount_approval_threshold} onChange={set} />
          </ChampMontant>
        </div>
        </Pli>
        )}
        <SeuilsEtReglagesCiFields form={form} set={set} erreur={profileError}
                                  seuilsSources={profile?.seuils_sources} />
        <Pli titre="Pompage" niveau="h4" className="border-t border-border" signal={profileError}
             ouvre={refuse(CHAMP_ECART_RECETTE)}
             valeurs={ecartPompage && `Écart toléré à la recette : ${ecartPompage} %`}>
          <div className="pe-grid-2">
            <EcartRecettePompageField form={form} set={set} erreur={profileError} />
          </div>
        </Pli>
      </CarteContenu>

      {/* FG22 — Politique de sécurité (mot de passe & verrouillage), par
          société. Tous les défauts sont inertes : rien ne change tant que
          vous ne durcissez pas la politique. */}
      <CarteSection className="py-2 sm:py-2">
        <Pli titre="Sécurité — mots de passe & verrouillage" valeurs={resumeSecurite} signal={profileError}
             ouvre={refuse('password_min_length', 'lockout_max_attempts', 'lockout_duration_minutes',
               'password_expiry_days', 'audit_retention_days', 'password_require_complexity')}>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Règles appliquées aux mots de passe et aux connexions de votre
            société. Valeurs par défaut sans effet (longueur 8, complexité non
            exigée, verrouillage désactivé, expiration jamais) — la connexion
            reste identique tant que vous ne modifiez rien.
          </p>
          <div className="pe-grid-2">
            <Field label="Longueur minimale du mot de passe" htmlFor="pe-pw-min">
              <Input id="pe-pw-min" type="number" step="1" min="1"
                     name="password_min_length"
                     value={form.password_min_length} onChange={set} />
            </Field>
            <Field label="Échecs avant verrouillage" aide="0 : jamais de verrouillage." htmlFor="pe-lockout-n">
              <Input id="pe-lockout-n" type="number" step="1" min="0"
                     name="lockout_max_attempts"
                     value={form.lockout_max_attempts} onChange={set} />
            </Field>
            <Field label="Durée du verrouillage (minutes)" htmlFor="pe-lockout-min">
              <Input id="pe-lockout-min" type="number" step="1" min="1"
                     name="lockout_duration_minutes"
                     value={form.lockout_duration_minutes} onChange={set} />
            </Field>
            <Field label="Expiration du mot de passe (jours)" aide="0 : jamais." htmlFor="pe-pw-expiry">
              <Input id="pe-pw-expiry" type="number" step="1" min="0"
                     name="password_expiry_days"
                     value={form.password_expiry_days} onChange={set} />
            </Field>
            {/* FG26 — rétention RGPD du journal d'audit (0 = illimité). */}
            <Field label="Conservation du journal (jours)" aide="0 : sans limite." htmlFor="pe-audit-retention">
              <Input id="pe-audit-retention" type="number" step="1" min="0"
                     name="audit_retention_days"
                     value={form.audit_retention_days} onChange={set} />
            </Field>
            <label className="sm:col-span-2 flex min-h-11 items-center gap-2.5 text-sm text-foreground">
              <input type="checkbox" name="password_require_complexity"
                     checked={!!form.password_require_complexity} onChange={set} />
              Exiger un mélange majuscule / minuscule / chiffre / caractère spécial
            </label>
          </div>
        </Pli>
      </CarteSection>

      {/* Logique de devis (avancé) — paramètres implicites du générateur (D5) */}
      <CarteSection className="py-2 sm:py-2">
        <Pli titre="Logique de devis (avancé)" valeurs={resumeDevis} signal={profileError}
             ouvre={refuse('prix_cible_kwc_defaut', 'remise_max_pct')}>
          <div className="pe-grid-2">
            <ChampMontant administrateur label="Prix cible /kWc par défaut (MAD)" htmlFor="pe-prix-cible">
              <Input id="pe-prix-cible" type="number" step="any"
                     name="prix_cible_kwc_defaut" placeholder="vide = aucun"
                     value={form.prix_cible_kwc_defaut} onChange={set} />
            </ChampMontant>
            <ChampMontant label="Limite de remise conseillée (%)" htmlFor="pe-remise-max">
              <Input id="pe-remise-max" type="number" step="any"
                     name="remise_max_pct" placeholder="vide = aucune"
                     value={form.remise_max_pct} onChange={set} />
            </ChampMontant>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Le prix cible pré-remplit le devis. La limite de remise affiche un
            repère, sans bloquer la saisie. Chaque changement est noté dans le
            journal.
          </p>
        </Pli>
      </CarteSection>

      {/* ACHT1951 — une heure pour toute la société ; vide = ligne absente. */}
      <CarteContenu contenu="py-2 sm:py-2">
        <Pli titre="Départ du dépôt" valeurs={dit(form.heure_depart_depot)} signal={profileError}
             ouvre={refuse('heure_depart_depot')}>
        <Field label="Chantiers — Heure de départ du dépôt" htmlFor="pe-heure-depart-depot">
          <Input id="pe-heure-depart-depot" type="time" name="heure_depart_depot"
                 value={form.heure_depart_depot ?? ''} onChange={set} />
          <p className="text-[11px] text-muted-foreground">
            Affichée aux techniciens dans « Ma journée », pour le lendemain.
            Vide : aucune heure n&apos;est affichée.
          </p>
        </Field>
        </Pli>
      </CarteContenu>

      {/* Chantiers — Types d'intervention */}
      <CarteContenu contenu="py-2 sm:py-2">
        <EchecLecture erreur={echecs.typesItv} onRetry={relire.typesItv} />
        <Pli titre="Chantiers — Types d'intervention" ancrage={ancre("Chantiers — Types d'intervention")} aEnregistrer={Boolean(dit(newType))}
             valeurs={echecs.typesItv ? 'Non chargé' : typesItv.map(t => t.libelle).join(', ')}>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Types d'intervention proposés sur les chantiers. Les types système
          sont protégés ; un type déjà utilisé ne peut pas être supprimé.
        </p>
        {typesItv.map(t => (
          <div key={t.id} role="group" aria-label={t.libelle} className="mb-1.5 flex items-center gap-1.5">
            <ChampLigne {...nomType(t)} aria-label="Nom du type" classeBoite="flex-1" />
            {t.protege
              ? <Badge tone="info">système</Badge>
              : (
                <IconButton size="md" variant="outline" label="Supprimer le type"
                            className="text-destructive hover:text-destructive disabled:text-muted-foreground"
                            disabled={t.en_usage > 0}
                            onClick={() => delType(t)}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </IconButton>
              )}
          </div>
        ))}
        <div className="flex gap-1.5">
          <Input className="flex-1" placeholder="Nouveau type" value={newType}
                 onChange={e => setNewType(e.target.value)}
                 onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addType() } }} />
          <Button type="button" onClick={addType} aria-label="Ajouter le type"><Plus className="size-4" aria-hidden="true" /></Button>
        </div>
        </Pli>
      </CarteContenu>

      {/* WIR112 — Chantiers — Équipes terrain canoniques (DC40), à côté des types. */}
      {/* ALEC49 — ces deux lectures exigent la lecture du module chantiers. */}
      <EchecLecture erreur={echecs.assignables} onRetry={relire.assignables} />
      {lireChantiers && <EquipeTerrainSection assignables={assignables} />}

      {/* WIR114 — Modèles de fiche d'intervention (ZFSM3), à côté des types. */}
      {lireChantiers && <FicheInterventionModelesSection />}

      {/* Chantiers — Checklist d'exécution. Les étapes se changent dans
          l'onglet « Checklists ». */}
      <CarteContenu contenu="pt-4 sm:pt-5">
        <SectionTitle label="Chantiers — Checklist d'exécution" icon={<><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>}/>
        <EchecLecture erreur={echecs.checklist} onRetry={relire.checklist} />
        {checklistEtapes.length > 0 && (
          <p className="mb-1.5 text-[12px] text-muted-foreground">
            Étapes actives, tous modèles confondus : {checklistEtapes.filter(et => et.actif).length}
          </p>
        )}
        <Link className="text-[12px] font-medium text-primary-text underline" to="/parametres?onglet=checklists">
          Modifier dans Checklists
        </Link>
      </CarteContenu>

      {/* TP-45 — le journal a sa page : un seul journal, ici son lien. */}
      {voitJournal && <CarteContenu contenu="pt-4 sm:pt-5">
        <SectionTitle label="Journal des changements" icon={<><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></>}/>
        <p className="mb-3 text-[11.5px] text-muted-foreground">
          Qui a changé quoi, et quand.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link to="/parametres/journal">Ouvrir le journal</Link>
        </Button>
      </CarteContenu>}

      {/* Champs personnalisés */}
      <CarteContenu contenu="py-2 sm:py-2">
        <EchecLecture erreur={echecs.cf} onRetry={relire.cf} />
        <Pli titre="Champs personnalisés" ancrage={ancre("Champs personnalisés")} signal={profileError}
             ouvre={refuse('cf-libelle', 'cf-type', 'cf-options')}
             aEnregistrer={Boolean(cfModifie || dit(newCf.libelle))}
             valeurs={echecs.cf ? 'Non chargé' : moduleChamps && (cfDefs.length
               ? `${moduleChamps} : ${cfDefs.length} champ${cfDefs.length > 1 ? 's' : ''}`
               : `${moduleChamps} : rien de réglé`)}>
        <p className="mb-3.5 text-[11.5px] text-muted-foreground">
          Ajoutez vos propres champs aux fiches (leads, clients, produits).
          Ils apparaissent dans le formulaire ; rien n'est perdu si vous en
          retirez un.
        </p>
        <div className="mb-2 flex items-center gap-1.5">
          <div className="w-[140px]">
            <Select value={cfModule}
                    onValueChange={v => { setCfModule(v); loadCfDefs(v); closeCfDist() }}>
              <SelectTrigger aria-label="Fiches qui portent les champs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {/* WIR67 — tous les modules enregistrés (plus seulement
                    lead/client/produit). */}
                {CUSTOMFIELD_MODULES.map(m => (
                  <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {/* L817 — compte des champs définis pour le module courant. */}
          <span className="text-[11px] text-muted-foreground">
            {!echecs.cf && `${cfDefs.length} champ${cfDefs.length > 1 ? 's' : ''}`}
          </span>
        </div>
        {/* L817 — état vide explicite quand le module n'a aucun champ. */}
        {!echecs.cf && cfDefs.length === 0 ? (
          <div className="mb-2">
            <EmptyState
              title="Aucun champ pour ce module"
              description="Ajoutez un champ ci-dessous pour l'afficher sur les fiches." />
          </div>
        ) : cfDefs.map((d, idx) => (
          cfEditId === d.id ? (
            // L809 — éditeur inline (libellé/type/options/obligatoire/visible).
            <div key={d.id} role="group" aria-label={d.libelle} className="mb-2 rounded-md border border-border p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Input className="min-w-[8.75rem] flex-[1_1_8.75rem]"
                       placeholder="Libellé du champ" value={cfEdit?.libelle ?? ''}
                       onChange={e => setCfEdit(c => ({ ...c, libelle: e.target.value }))} />
                <SelectTypeChamp value={cfEdit?.type}
                                 onValueChange={v => setCfEdit(c => ({ ...c, type: v }))} />
                {cfEdit?.type === 'choice' && (
                  <Input className="min-w-[10rem] flex-[1_1_10rem]"
                         placeholder="Options (a, b, c)" value={cfEdit?.options ?? ''}
                         onChange={e => setCfEdit(c => ({ ...c, options: e.target.value }))} />
                )}
                {cfModifie && (
                  <IconButton size="md" variant="outline" label="Enregistrer"
                              onClick={() => saveCfEdit(d)}>
                    <Check className="size-4" aria-hidden="true" />
                  </IconButton>
                )}
                <IconButton size="md" variant="outline" label="Annuler"
                            onClick={cancelCfEdit}>
                  <X className="size-4" aria-hidden="true" />
                </IconButton>
              </div>
              {['libelle', 'type', 'options'].map(c => <ErreurChamp key={c} champ={`cf-${c}`} />)}
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-muted-foreground">
                {/* Code non modifiable : protégé serveur dès qu'une donnée existe (L814). */}
                <span>Code : <code>{d.code}</code></span>
                <label className="flex min-h-11 items-center gap-1.5">
                  <Checkbox checked={!!cfEdit?.obligatoire}
                            onCheckedChange={v => setCfEdit(c => ({ ...c, obligatoire: !!v }))} />
                  Obligatoire
                </label>
                <label className="flex min-h-11 items-center gap-1.5">
                  <Checkbox checked={!!cfEdit?.visible_liste}
                            onCheckedChange={v => setCfEdit(c => ({ ...c, visible_liste: !!v }))} />
                  Visible en liste
                </label>
              </div>
            </div>
          ) : (
            <div key={d.id} role="group" aria-label={d.libelle}
                 className={`mb-1.5 flex flex-wrap items-center gap-1.5 ${d.actif ? '' : 'opacity-50'}`}>
              {/* L813 — réordonner (haut/bas). */}
              <div className="flex flex-col">
                <IconButton size="sm" variant="ghost" label="Monter"
                            disabled={idx === 0} onClick={() => moveCf(d, -1)}>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                </IconButton>
                <IconButton size="sm" variant="ghost" label="Descendre"
                            disabled={idx === cfDefs.length - 1} onClick={() => moveCf(d, 1)}>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </IconButton>
              </div>
              <span className="min-w-[8rem] flex-1 text-sm text-foreground">
                {d.libelle}{d.obligatoire ? ' *' : ''}
              </span>
              {d.visible_liste && <Badge tone="outline">Liste</Badge>}
              <span className="text-[11px] text-muted-foreground">{d.type}</span>
              {/* L810 — toggle actif/inactif (soft-disable, custom_data conservé). */}
              <Switch checked={!!d.actif} onCheckedChange={() => toggleCfActif(d)}
                      aria-label={d.actif ? 'Désactiver le champ' : 'Réactiver le champ'} />
              {/* WIR101 — répartition (group-by) pour les champs listables. */}
              {d.visible_liste && (
                <IconButton size="md" variant="outline" label="Voir la répartition"
                            onClick={() => openCfDist(d)}>
                  <BarChart3 className="size-4" aria-hidden="true" />
                </IconButton>
              )}
              <IconButton size="md" variant="outline" label="Modifier le champ"
                          onClick={() => openCfEdit(d)}>
                <Pencil className="size-4" aria-hidden="true" />
              </IconButton>
              <BoutonSupprimerLigne size="md" label="Supprimer le champ"
                                    onClick={() => delCf(d)} />
            </div>
          )
        ))}
        <div className="flex flex-wrap items-center gap-1.5">
          <Input className="min-w-[8.75rem] flex-[1_1_8.75rem]" placeholder="Libellé du champ"
                 value={newCf.libelle} onChange={e => setNewCf(c => ({ ...c, libelle: e.target.value }))} />
          <SelectTypeChamp value={newCf.type}
                           onValueChange={v => setNewCf(c => ({ ...c, type: v }))} />
          {newCf.type === 'choice' && (
            <Input className="min-w-[10rem] flex-[1_1_10rem]" placeholder="Options (a, b, c)"
                   value={newCf.options} onChange={e => setNewCf(c => ({ ...c, options: e.target.value }))} />
          )}
          {/* L811 — obligatoire à la création ; L812 — visible en liste. */}
          <label className="flex min-h-11 items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <Checkbox checked={!!newCf.obligatoire}
                      onCheckedChange={v => setNewCf(c => ({ ...c, obligatoire: !!v }))} />
            Obligatoire
          </label>
          <label className="flex min-h-11 items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <Checkbox checked={!!newCf.visible_liste}
                      onCheckedChange={v => setNewCf(c => ({ ...c, visible_liste: !!v }))} />
            Visible en liste
          </label>
          <Button type="button" onClick={addCf} aria-label="Ajouter le champ"><Plus className="size-4" aria-hidden="true" /></Button>
        </div>

        {/* WIR101 — panneau de répartition d'un champ listable (group-by FG94). */}
        {cfDist && (
          <div className="mt-4 rounded-md border border-border p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">
                Répartition — {cfDist.libelle}
              </span>
              <div className="flex items-center gap-1.5">
                <Button type="button" variant="outline" size="sm"
                        disabled={cfDistBusy || !cfDist.rows || cfDist.rows.length === 0}
                        onClick={exportCfDist}>
                  <Download className="size-3.5" aria-hidden="true" /> Excel
                </Button>
                <IconButton size="md" variant="ghost" label="Fermer" onClick={closeCfDist}>
                  <X className="size-4" aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            {cfDist.error ? (
              <p className="text-sm text-muted-foreground">Répartition indisponible.</p>
            ) : cfDist.rows === null ? (
              <p className="text-sm text-muted-foreground">Chargement…</p>
            ) : cfDist.rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune valeur pour ce champ.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase text-muted-foreground">
                    <th className="py-1">Valeur</th>
                    <th className="py-1 text-right">Nombre</th>
                  </tr>
                </thead>
                <tbody>
                  {cfDist.rows.map((r) => (
                    <tr key={r.valeur} className="border-t border-border/60">
                      <td className="py-1.5">{r.valeur}</td>
                      <td className="py-1.5 text-right tabular-nums">{r.count}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-medium">
                    <td className="py-1.5">Total</td>
                    <td className="py-1.5 text-right tabular-nums">{cfDist.total}</td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        )}
        </Pli>
      </CarteContenu>
    </>
  )
}
