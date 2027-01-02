// Onglet « Tarification & ROI » de la page Paramètres (N64/N65).
// Édite le barème ONEE résidentiel (paliers TTC), le modèle de facturation
// (progressif ≤150 kWh / sélectif au-delà, tolérance 10 kWh), la classe « force
// motrice / agricole » (moins chère), la valorisation du surplus injecté (par
// défaut DÉSACTIVÉE — pas de net-metering au Maroc) et les hypothèses
// ROI/productible (autoconsommation, pertes, PVGIS + repli manuel conservateur).
//
// Tout est SEEDÉ sur les défauts courants côté serveur : rien n'est codé en dur
// ici, on lit/écrit les réglages versionnés. Section autonome (comme
// DocumentsSection / StatutsSection) : charge ses réglages, édite en local,
// enregistre via parametresApi.updateTariffSettings.
//
// CALX72 — les réglages SAISIS du lot 5 (tranches horaires par saison et leurs
// tarifs, mécanisme de compensation, structure de tarif, taxes et charge
// minimale, indexation, fiscalité et amortissement) ont chacun leur bloc.
// AUCUNE valeur n'y est préremplie : un champ vide reste vide, et chaque bloc
// porte ses champs source/date. Un refus (avant envoi ou 400 du serveur, clé =
// nom du champ) s'affiche SOUS le champ fautif, et un bandeau le nomme.
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import { useCallback, useState } from 'react'
import { Save, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { useLectureReglage } from './useFormulaireReglages'
import parametresApi from '../../api/parametresApi'
import {
  Card, CardContent, Input, Button, IconButton, Spinner, Switch,
} from '../../ui'
import { SectionTitle } from './peComponents'
import Pli from './Pli'
import { ancre } from './ancres'
import { BoutonEnregistrer, ChargementSection, LectureEchouee } from './SectionEnregistrement'
import { toast } from '../../ui/confirm'
// VX233 — feed d'audit extrait, verrouillé sur la section « tarification ».
import SettingsAuditFeed from './SettingsAuditFeed'
import { LIMITES_TARIF, PLAGES_TARIF } from './limites'
import { useHasPermission } from '../../hooks/useHasPermission'
import { useBrouillon } from './useBrouillonGarde'
import { useResultatEnregistrement } from './enregistrement'
import { listerChangements, useEcritureSure } from './ecrituresConcurrentes'

export default function TarificationSection() {
  const [form, setForm] = useState(null) // null = chargement
  const [tiers, setTiers] = useState([])
  const [version, setVersion] = useState(1)
  const [saving, setSaving] = useState(false)
  const peutModifier = useCanModifierParametres() // TP-42
  // VX233 — historique de la tarification, révélé à la demande.
  const [showHistory, setShowHistory] = useState(false)
  // ALEC28 (D-ALEC-3) — l'historique lit le journal : `journal_activite_voir`.
  const voitJournal = useHasPermission('journal_activite_voir')
  // CALX72 — réglages du lot 5 (null = non chargés : ils ne sont alors
  // jamais renvoyés, pour ne rien écraser côté serveur) + refus par champ.
  const [lot5, setLot5] = useState(null)
  const [erreurs, setErreurs] = useState({})
  // AGR210 — pompage agricole (barème des charges + règle FDA datée, calcul
  // INTERNE). null = non servis : jamais renvoyés, rien n'est écrasé.
  const [pompage, setPompage] = useState(null)
  // CIQ227 — études commerciales et industrielles (scénarios de sensibilité
  // sourcés + autorisation « crédit-bail »). null = non servis : jamais renvoyés.
  const [ci, setCi] = useState(null)
  const { resultat, reussir, echouer, effacer } =
    useResultatEnregistrement([form, tiers, lot5, pompage, ci])
  const { recaler, modifie, lu } = useBrouillon([form, tiers, lot5, pompage, ci])
  // On compare ce qui partirait au serveur, pas la frappe.
  const verifier = useEcritureSure()
  const changements = modifie && lu && form
    ? listerChangements(corpsEnvoye(lu), corpsEnvoye([form, tiers, lot5, pompage, ci]), LIBELLES_CHAMPS)
    : []

  const modifies = new Set()
  if (changements.length) {
    const avant = corpsEnvoye(lu)
    const apres = corpsEnvoye([form, tiers, lot5, pompage, ci])
    for (const champ of Object.keys(apres)) {
      if (JSON.stringify(apres[champ]) !== JSON.stringify(avant[champ])) modifies.add(champ)
    }
  }
  // Un bloc replié s'ouvre sur un champ refusé et signale une saisie à envoyer.
  const etatPli = (...champs) => ({
    ouvre: champs.some(c => erreurs[c]),
    signal: erreurs,
    aEnregistrer: champs.some(c => modifies.has(c)),
  })

  const poser = useCallback(([f, t, l, p, c]) => {
    setForm(f)
    setTiers(t)
    setLot5(l)
    setPompage(p)
    setCi(c)
  }, [])

  const recevoir = useCallback((d) => {
    poser(etatDepuisServeur(d))
    setVersion(d.version || 1)
    recaler()
  }, [recaler, poser])
  // AERR56 — lecture rejetée : jamais de formulaire de repli enregistrable.
  const { lectureEchouee, charger } = useLectureReglage(parametresApi.getTariffSettings, recevoir)

  const set = (key, val) => {
    setForm(f => ({ ...f, [key]: val }))
    oublierErreur(key)
  }
  const setTier = (i, key, val) =>
    setTiers(ts => ts.map((t, j) => (j === i ? { ...t, [key]: val } : t)))
  const addTier = () => setTiers(ts => [...ts, { max_kwh: '', prix_kwh_ttc: '' }])
  const removeTier = (i) => setTiers(ts => ts.filter((_, j) => j !== i))

  // CALX72 — éditer un réglage du lot 5 efface le refus affiché sous lui.
  const oublierErreur = (champ) => setErreurs(e => {
    if (!(champ in e)) return e
    const reste = { ...e }
    delete reste[champ]
    return reste
  })
  const setL5 = (champ, valeur) => {
    setLot5(l => ({ ...l, [champ]: valeur }))
    oublierErreur(champ)
  }
  const setCellule = (saison, heure, valeur) => {
    setLot5(l => ({
      ...l,
      tou_grilles: {
        ...l.tou_grilles,
        [saison]: l.tou_grilles[saison].map((c, h) => (h === heure ? valeur : c)),
      },
    }))
    oublierErreur('tou_heures')
  }
  const setTarifTranche = (tranche, valeur) => {
    setLot5(l => ({ ...l, tou_tarifs: { ...l.tou_tarifs, [tranche]: valeur } }))
    oublierErreur('tou_tarifs')
  }
  const setTaxe = (i, cle, valeur) => {
    setLot5(l => ({
      ...l, taxes: l.taxes.map((t, j) => (j === i ? { ...t, [cle]: valeur } : t)),
    }))
    oublierErreur('taxes')
  }
  const addTaxe = () => setLot5(l => ({
    ...l, taxes: [...l.taxes, { libelle: '', taux_pct: '', assiette: '', source: '' }],
  }))
  const removeTaxe = (i) => {
    setLot5(l => ({ ...l, taxes: l.taxes.filter((_, j) => j !== i) }))
    oublierErreur('taxes')
  }
  // AGR210 — barème des charges solaires de pompage + règle FDA datée.
  const setCharge = (i, cle, valeur) => {
    setPompage(p => ({
      ...p, charges: p.charges.map((c, j) => (j === i ? { ...c, [cle]: valeur } : c)),
    }))
    oublierErreur('charges_pompage_solaire')
  }
  const addCharge = () => setPompage(p => ({
    ...p, charges: [...p.charges, { libelle: '', montant_mad_an: '', source: '' }],
  }))
  const removeCharge = (i) => {
    setPompage(p => ({ ...p, charges: p.charges.filter((_, j) => j !== i) }))
    oublierErreur('charges_pompage_solaire')
  }
  const setFda = (cle, valeur) => {
    setPompage(p => ({ ...p, fda: { ...p.fda, [cle]: valeur } }))
    oublierErreur('regle_fda_pompage')
  }
  // Geste EXPLICITE : remplit la règle depuis le Guide FDA 2024 (p.20-23),
  // en local seulement — rien n'est enregistré sans « Enregistrer ».
  const preremplirFda = () => {
    setPompage(p => ({ ...p, fda: regleFdaGuide2024(new Date()) }))
    oublierErreur('regle_fda_pompage')
  }
  // CIQ227 — scénarios de sensibilité C&I et mention « crédit-bail ».
  const setScenario = (i, cle, valeur) => {
    setCi(c => ({
      ...c, scenarios: c.scenarios.map((x, j) => (j === i ? { ...x, [cle]: valeur } : x)),
    }))
    oublierErreur('sensibilites_ci')
  }
  const addScenario = () => setCi(c => (c.scenarios.length >= SENSIBILITES_CI_MAX ? c : {
    ...c, scenarios: [...c.scenarios, { cle: SENSIBILITES_CI_CLES[0][0], variation_pct: '', source: '' }],
  }))
  const removeScenario = (i) => {
    setCi(c => ({ ...c, scenarios: c.scenarios.filter((_, j) => j !== i) }))
    oublierErreur('sensibilites_ci')
  }
  const setCreditBail = (cle, valeur) => {
    setCi(c => ({ ...c, [cle]: valeur }))
    oublierErreur('mention_credit_bail_source')
  }
  const allerAuChamp = (champ) => {
    const cible = document.getElementById(`tarif-${champ}`)
    const pli = cible?.closest('details')
    if (pli) pli.open = true
    cible?.scrollIntoView?.({ block: 'center' })
    cible?.focus?.()
  }

  const save = async () => {
    if (!form || lectureEchouee) return
    // CALX72 — refus AVANT envoi : une valeur sourcée sans sa source n'est
    // jamais envoyée (le serveur reste l'arbitre de tout le reste).
    const refus = {
      ...(lot5 ? erreursAvantEnvoi(lot5) : {}),
      ...(pompage ? erreursPompageAvantEnvoi(pompage) : {}),
      ...(ci ? erreursCiAvantEnvoi(ci) : {}),
      ...erreursPlages({ ...form, ...lot5 }),
      ...erreursRedevance(form.redevance_compteur_mad_mois),
    }
    if (Object.keys(refus).length) {
      setErreurs(refus)
      toast.error(`Non enregistré : ${nChamps(refus)} à corriger.`)
      return
    }
    setSaving(true)
    try {
      const payload = await verifier({
        lire: () => parametresApi.getTariffSettings()
          .then(r => corpsEnvoye(etatDepuisServeur(r.data || {}))),
        lu: corpsEnvoye(lu),
        saisi: corpsEnvoye([form, tiers, lot5, pompage, ci]),
        noms: LIBELLES_CHAMPS,
      })
      if (!payload) return
      const res = await parametresApi.updateTariffSettings(payload)
      setVersion(res.data?.version || version)
      if (lot5 && res.data) setLot5(lot5DepuisServeur(res.data))
      if (pompage && res.data) setPompage(pompageDepuisServeur(res.data))
      if (ci && res.data) setCi(ciDepuisServeur(res.data))
      setErreurs({})
      recaler()
      reussir()
    } catch (e) {
      // CALX72 — un 400 (champ vers message) atterrit SOUS le champ nommé.
      const parChamp = e?.response?.status === 400
        ? erreursDuServeur(e.response.data) : {}
      if (Object.keys(parChamp).length) {
        effacer()
        setErreurs(parChamp)
        toast.error(`Non enregistré : ${nChamps(parChamp)} à corriger.`)
      } else {
        echouer(e)
      }
    } finally {
      setSaving(false)
    }
  }

  if (form === null) {
    return lectureEchouee ? <LectureEchouee onRetry={charger} /> : <ChargementSection />
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground">
        Réglez le <strong>barème ONEE</strong> et les hypothèses de
        <strong> rentabilité</strong> utilisées pour estimer les économies d’un
        projet. Les prix du barème sont déjà <strong>TTC</strong> (jamais de TVA
        ajoutée). Facturation <strong>progressive</strong> jusqu’au seuil,
        <strong> sélective</strong> au-delà (mois entier au tarif de la tranche
        atteinte). <span className="whitespace-nowrap">Révision : v{version}.</span>
      </div>

      {/* Barème ONEE résidentiel */}
      <Card>
        <CardContent className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Barème ONEE résidentiel (TTC)"
            icon={<><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></>} />
          <p className="text-[11px] text-muted-foreground">
            Paliers mensuels (kWh → prix MAD/kWh TTC). Laissez la borne vide pour
            le palier supérieur ouvert. Défaut = barème ONEE 2026 (TVA 20 %) —
            change chaque année où la TVA change, réglable ici.
          </p>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
              <span className="flex-1">Jusqu’à (kWh/mois)</span>
              <span className="flex-1">Prix MAD/kWh TTC</span>
              <span className="w-8" />
            </div>
            {tiers.map((t, i) => (
              <div key={i} role="group" aria-label={`Ligne ${i + 1}`} className="flex items-center gap-2">
                <Input className="flex-1" type="number" step="any"
                  placeholder="∞ (palier ouvert)"
                  aria-label={`Borne palier ${i + 1}`}
                  value={t.max_kwh} onChange={e => setTier(i, 'max_kwh', e.target.value)} />
                <Input className="flex-1" type="number" step="any"
                  aria-label={`Prix palier ${i + 1}`}
                  value={t.prix_kwh_ttc}
                  onChange={e => setTier(i, 'prix_kwh_ttc', e.target.value)} />
                <IconButton size="sm" variant="ghost" label="Supprimer ce palier"
                  onClick={() => removeTier(i)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </IconButton>
              </div>
            ))}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={addTier}>
            <Plus className="size-4" aria-hidden="true" /> Ajouter un palier
          </Button>
        </CardContent>
      </Card>

      {/* Modèle de facturation */}
      <Card>
        <CardContent className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Modèle de facturation"
            icon={<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18" /></>} />
          <div className="grid gap-3 sm:grid-cols-2">
            <ChampLot5 champ="selective_threshold_kwh" erreurs={erreurs} label="Seuil progressif → sélectif"
              value={form.selective_threshold_kwh}
              onChange={v => set('selective_threshold_kwh', v)} suffix="kWh/mois"
              hint="≤ seuil : progressif (chaque tranche à son prix). > seuil : sélectif." />
            <ChampLot5 champ="tolerance_kwh" erreurs={erreurs} label="Tolérance" value={form.tolerance_kwh}
              onChange={v => set('tolerance_kwh', v)} suffix="kWh"
              hint="Décale les bornes opératoires (200/300/500 → 210/310/510)." />
            <ChampLot5 champ="redevance_compteur_mad_mois"
              label="Redevance compteur (MAD/mois)" suffix="MAD TTC/mois"
              erreurs={erreurs} min="0"
              value={form.redevance_compteur_mad_mois}
              onChange={v => set('redevance_compteur_mad_mois', v)}
              hint="Charges fixes TTC de la facture (location du compteur + entretien du branchement), retirées avant de convertir un montant en kWh. Vide = conversion refusée ; saisir 0 si votre facture n'en porte pas." />
          </div>
        </CardContent>
      </Card>

      {/* Force motrice / agricole */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Force motrice / agricole" ancrage={ancre('Force motrice / agricole')}
               {...etatPli('force_motrice_prix_kwh_ttc')}
               valeurs={resumeForceMotrice(form)}>
          <div className="space-y-3">
            <ChampLot5 champ="force_motrice_prix_kwh_ttc" erreurs={erreurs} label="Tarif unique force motrice / agricole"
              value={form.force_motrice_prix_kwh_ttc}
              onChange={v => set('force_motrice_prix_kwh_ttc', v)} suffix="MAD/kWh TTC"
              hint="Classe séparée, moins chère que le haut barème résidentiel (~0,90–0,95)." />
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* Surplus injecté */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Surplus injecté" ancrage={ancre('Surplus injecté')}
               {...etatPli('surplus_injecte_compense', 'surplus_prix_kwh_ttc')}
               valeurs={resumeSurplus(form)}>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <Switch checked={!!form.surplus_injecte_compense}
                onCheckedChange={v => set('surplus_injecte_compense', v)} />
              Compenser / valoriser le surplus injecté
            </label>
            <p className="text-[11px] text-muted-foreground">
              Par défaut désactivé : pas de net-metering au Maroc, le surplus vaut
              zéro et on dimensionne sur l’autoconsommation.
            </p>
            {form.surplus_injecte_compense && (
              <ChampLot5 champ="surplus_prix_kwh_ttc" erreurs={erreurs} label="Tarif de rachat du surplus"
                value={form.surplus_prix_kwh_ttc}
                onChange={v => set('surplus_prix_kwh_ttc', v)} suffix="MAD/kWh TTC" />
            )}
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* Hypothèses ROI */}
      <Card>
        <CardContent className="space-y-3 pt-4 sm:pt-5">
          <SectionTitle label="Hypothèses de rentabilité"
            icon={<><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>} />
          <div className="grid gap-3 sm:grid-cols-2">
            <ChampLot5 champ="autoconsommation_pct_defaut" erreurs={erreurs} label="Autoconsommation par défaut"
              value={form.autoconsommation_pct_defaut}
              onChange={v => set('autoconsommation_pct_defaut', v)} suffix="%"
              hint="Part de la production réellement consommée sur site (conservateur)." />
            <ChampLot5 champ="pertes_systeme_pct" erreurs={erreurs} label="Pertes système" value={form.pertes_systeme_pct}
              onChange={v => set('pertes_systeme_pct', v)} suffix="%"
              hint="Onduleur, câblage, salissure, température." />
          </div>
        </CardContent>
      </Card>

      {/* Productible / PVGIS */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Productible & irradiation (PVGIS)" ancrage={ancre('Productible & irradiation (PVGIS)')}
               {...etatPli('pvgis_actif', 'productible_manuel_kwh_kwc', 'inclinaison_defaut_deg', 'azimut_defaut_deg')}
               valeurs={resumeProductible(form)}>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <Switch checked={!!form.pvgis_actif}
                onCheckedChange={v => set('pvgis_actif', v)} />
              Interroger PVGIS au point GPS exact du site
            </label>
            <p className="text-[11px] text-muted-foreground">
              Si PVGIS est indisponible (réseau bloqué), on retombe automatiquement
              sur le productible manuel conservateur ci-dessous.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <ChampLot5 champ="productible_manuel_kwh_kwc" erreurs={erreurs} label="Productible manuel (repli)"
                value={form.productible_manuel_kwh_kwc}
                onChange={v => set('productible_manuel_kwh_kwc', v)}
                suffix="kWh/kWc/an" />
              <ChampLot5 champ="inclinaison_defaut_deg" erreurs={erreurs} label="Inclinaison par défaut"
                value={form.inclinaison_defaut_deg}
                onChange={v => set('inclinaison_defaut_deg', v)} suffix="°" />
              <ChampLot5 champ="azimut_defaut_deg" erreurs={erreurs} label="Azimut par défaut" value={form.azimut_defaut_deg}
                onChange={v => set('azimut_defaut_deg', v)} suffix="°"
                hint="Sud 0 · Est −90 · Ouest +90 · Nord +180." />
            </div>
          </div>
          </Pli>
        </CardContent>
      </Card>

      {lot5 ? (
        <ReglagesLot5 lot5={lot5} erreurs={erreurs} setL5={setL5} etatPli={etatPli}
          setCellule={setCellule} setTarifTranche={setTarifTranche}
          setTaxe={setTaxe} addTaxe={addTaxe} removeTaxe={removeTaxe} />
      ) : (
        <p className="text-[12px] text-muted-foreground">
          Les réglages horaires, de compensation, de structure, de taxes,
          d’indexation et de fiscalité n’ont pas pu être chargés : ils ne seront
          pas modifiés par cet enregistrement.
        </p>
      )}

      {pompage && (
        <ReglagesPompage pompage={pompage} erreurs={erreurs} etatPli={etatPli}
          setCharge={setCharge} addCharge={addCharge} removeCharge={removeCharge}
          setFda={setFda} preremplirFda={preremplirFda} />
      )}

      {ci && (
        <ReglagesCi ci={ci} erreurs={erreurs} etatPli={etatPli} setScenario={setScenario}
          addScenario={addScenario} removeScenario={removeScenario}
          setCreditBail={setCreditBail} />
      )}

      {Object.keys(erreurs).length > 0 && (
        <div role="alert" data-testid="tarif-erreurs"
          className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-[12.5px] text-destructive">
          <p className="font-medium">
            Non enregistré — {nChamps(erreurs)} à corriger :
          </p>
          <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {Object.keys(erreurs).map(champ => (
              <li key={champ}>
                <button type="button" className="underline underline-offset-2"
                  onClick={() => allerAuChamp(champ)}>
                  {LIBELLES_CHAMPS[champ] || champ}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {peutModifier && <BoutonEnregistrer save={save} saving={saving} resultat={resultat} modifie={changements.length > 0} changements={changements}
        onAnnuler={() => { poser(lu); setErreurs({}) }}
        desactive={lectureEchouee} portee="tarification" />}

      {/* VX233 — historique des changements de la TARIFICATION (section
          « tarification » seule) : qui a changé le barème/ROI, quand,
          ancien→nouveau. Révélé à la demande. */}
      {voitJournal && <Card>
        <CardContent className="space-y-3 pt-4 sm:pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle label="Historique de la tarification"
              icon={<><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>} />
            <Button type="button" size="sm" variant="ghost"
              aria-expanded={showHistory}
              onClick={() => setShowHistory(v => !v)}>
              {showHistory ? 'Masquer l’historique' : 'Voir l’historique'}
            </Button>
          </div>
          {showHistory && <SettingsAuditFeed section="tarification" />}
        </CardContent>
      </Card>}
    </>
  )
}

// Miroir des défauts ONEE TTC côté serveur (DEFAULT_RESIDENTIAL_TIERS).
// ORDRE FONDATEUR (19/08/2026) — TVA 20 % depuis le 01/01/2026 : valeurs 2026
// (HT × 1,20, voir apps/ventes/quote_engine/pricing.py ONEE_TRANCHES pour la
// dérivation). Affichés quand rien n'est encore enregistré ; enregistrer =
// mêmes valeurs.
// DÉCISION FONDATEUR D5 (29/08/2026) : la tranche 311-510 vaut 1,381704 —
// PROUVÉE par la facture SRM du 08/05/2026 (1,15142 HT × 1,20), et non
// l'extrapolation « HT constant ». Ce tableau doit rester le miroir EXACT de
// DEFAULT_RESIDENTIAL_TIERS (models_tariff.py) : un écart ici afficherait à la
// société un barème que le serveur n'applique pas.
const DEFAULT_TIERS = [
  { max_kwh: '100', prix_kwh_ttc: '0.916272' },
  { max_kwh: '150', prix_kwh_ttc: '1.091388' },
  { max_kwh: '210', prix_kwh_ttc: '1.091388' },
  { max_kwh: '310', prix_kwh_ttc: '1.187388' },
  { max_kwh: '510', prix_kwh_ttc: '1.381704' },
  { max_kwh: '', prix_kwh_ttc: '1.622856' },
]

// ═══════════════════════════════════════════════════════════════════════════
// CALX72 — les réglages SAISIS du lot 5 (CALX274 → CALX284)
// ═══════════════════════════════════════════════════════════════════════════
// Chaque champ porte l'id `tarif-<nom du champ serveur>` : le bandeau des
// refus y mène, et le test vérifie que chaque champ SERVI par
// `serializers_tariff.CHAMPS_LOT5` a sa porte de saisie à l'écran.

// source-choix: parametres.TariffSettings.mecanisme_compensation
const MECANISMES = [
  { value: 'injection_totale', label: 'Injection totale (toute la production vendue)' },
  { value: 'surplus', label: 'Surplus (autoconsommation + vente du surplus)' },
  { value: 'net_metering_report', label: 'Net-metering avec report de crédit' },
]

// source-choix: parametres.TariffSettings.structure_tarif
const STRUCTURES = [
  { value: 'tranches', label: 'Tranches de consommation (barème à paliers)' },
  { value: 'prix_unique', label: 'Prix unique du kWh' },
  { value: 'deux_postes', label: 'Deux postes horaires (heures hautes / basses)' },
]

// source-choix: parametres.TariffSettings.amortissement_mode
const MODES_AMORTISSEMENT = [
  { value: 'aucun', label: 'Aucun amortissement' },
  { value: 'lineaire', label: 'Linéaire' },
  { value: 'degressif', label: 'Dégressif' },
]

// source-choix: parametres.tariff.ASSIETTES_TAXE
const ASSIETTES = [
  { value: 'energie', label: 'Énergie facturée' },
  { value: 'total', label: 'Total hors taxes' },
]

// source-choix: parametres.tariff.SAISONS_TOU
const SAISONS = [
  { value: 'annuel', label: 'Toute l’année' },
  { value: 'hiver', label: 'Hiver (déc. – févr.)' },
  { value: 'printemps', label: 'Printemps (mars – mai)' },
  { value: 'ete', label: 'Été (juin – août)' },
  { value: 'automne', label: 'Automne (sept. – nov.)' },
]

const LIBELLES_CHAMPS = {
  residential_tiers: 'Barème résidentiel',
  tou_heures: 'Tranche de chaque heure',
  tou_tarifs: 'Tarif de chaque tranche',
  tou_source: 'Source des tarifs horaires',
  tou_date_source: 'Date de la source des tarifs horaires',
  mecanisme_compensation: 'Mécanisme de compensation',
  report_periode: 'Période de report du crédit',
  plafond_annuel_kwh: 'Plafond annuel compensé',
  ratio_compensation: 'Ratio de compensation',
  structure_tarif: 'Structure du tarif',
  pays_tarif: 'Pays du tarif',
  prix_unique_kwh: 'Prix unique du kWh',
  poste_haut: 'Prix en heures hautes',
  poste_bas: 'Prix en heures basses',
  prix_incluent_taxes: 'Prix taxes incluses',
  taxes: 'Taxes de la facture',
  charge_minimale_mad_jour: 'Charge minimale par jour',
  indexation_tarif_pct_an: 'Indexation annuelle du tarif',
  indexation_source: 'Source de l’indexation',
  taux_imposition_pct: 'Taux d’imposition',
  amortissement_mode: 'Mode d’amortissement',
  amortissement_duree_ans: 'Durée d’amortissement',
  amortissement_coefficient: 'Coefficient dégressif',
  fiscalite_source: 'Source de la fiscalité',
  // AGR210 — pompage agricole (calcul interne).
  charges_pompage_solaire: 'Charges solaires de pompage',
  regle_fda_pompage: 'Règle FDA pompage',
  // CIQ227 — études commerciales et industrielles.
  sensibilites_ci: 'Scénarios de sensibilité commerce et industrie',
  mention_credit_bail_source: 'Avis juridique (crédit-bail)',
  mention_credit_bail_autorisee: 'Mention « crédit-bail »',
  tolerance_kwh: 'Tolérance (kWh)',
  selective_threshold_kwh: 'Seuil de facturation sélective',
  force_motrice_prix_kwh_ttc: 'Prix force motrice',
  surplus_injecte_compense: 'Surplus injecté compensé',
  surplus_prix_kwh_ttc: 'Prix du surplus',
  autoconsommation_pct_defaut: 'Autoconsommation par défaut',
  pertes_systeme_pct: 'Pertes système',
  pvgis_actif: 'PVGIS',
  productible_manuel_kwh_kwc: 'Productible manuel',
  inclinaison_defaut_deg: 'Inclinaison par défaut',
  azimut_defaut_deg: 'Azimut par défaut',
  redevance_compteur_mad_mois: 'Redevance compteur',
}

// La ligne grise d'un bloc fermé : seulement les valeurs réellement posées
// (« 0.9500 » servi par le serveur se lit « 0,95 »).
const nb = (v) => String(v ?? '').trim()
  .replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',')
const dire = (v, phrase) => (rempli(v) ? phrase(nb(v)) : '')
const enLigne = (parties) => {
  const t = parties.filter(Boolean).join(' · ')
  return t && t[0].toUpperCase() + t.slice(1)
}
const libelleDe = (liste, valeur) => liste.find(x => x.value === valeur)?.label ?? ''
const compte = (n, mot) => (n ? `${n} ${mot}${n > 1 ? 's' : ''}` : '')

const resumeForceMotrice = (f) => dire(f.force_motrice_prix_kwh_ttc, v => `${v} MAD/kWh TTC`)
const resumeSurplus = (f) => (f.surplus_injecte_compense
  ? enLigne(['valorisé', dire(f.surplus_prix_kwh_ttc, v => `racheté ${v} MAD/kWh TTC`)])
  : 'Non valorisé')
const resumeProductible = (f) => enLigne([
  f.pvgis_actif ? 'PVGIS interrogé' : 'PVGIS éteint',
  dire(f.productible_manuel_kwh_kwc, v => `repli ${v} kWh/kWc/an`),
  dire(f.inclinaison_defaut_deg, v => `inclinaison ${v}°`),
  dire(f.azimut_defaut_deg, v => `azimut ${v}°`),
])
const resumeHoraire = (l) => enLigne([
  ...tranchesNommees(l).map(t => (rempli(l.tou_tarifs[t])
    ? `${t} ${nb(l.tou_tarifs[t])} MAD/kWh` : `${t} sans tarif`)),
  dire(l.tou_source, () => `source : ${l.tou_source.trim()}`),
])
const resumeCompensation = (l) => enLigne([
  libelleDe(MECANISMES, l.mecanisme_compensation),
  dire(l.report_periode, v => `report ${v} mois`),
  dire(l.plafond_annuel_kwh, v => `plafond ${v} kWh/an`),
  dire(l.ratio_compensation, v => `ratio ${v}`),
])
const resumeStructure = (l) => enLigne([
  libelleDe(STRUCTURES, l.structure_tarif),
  dire(l.pays_tarif, () => `pays ${l.pays_tarif}`),
  dire(l.prix_unique_kwh, v => `prix unique ${v} MAD/kWh`),
  dire(l.poste_haut, v => `heures hautes ${v} MAD/kWh`),
  dire(l.poste_bas, v => `heures basses ${v} MAD/kWh`),
])
const resumeTaxes = (l) => enLigne([
  typeof l.prix_incluent_taxes === 'boolean'
    && (l.prix_incluent_taxes ? 'prix TTC' : 'prix hors taxes'),
  compte(l.taxes.length, 'taxe'),
  dire(l.charge_minimale_mad_jour, v => `charge minimale ${v} MAD/jour`),
])
const resumeIndexation = (l) => enLigne([
  dire(l.indexation_tarif_pct_an, v => `${v} % par an`),
  dire(l.indexation_source, () => `source : ${l.indexation_source.trim()}`),
])
const resumeFiscalite = (l) => enLigne([
  dire(l.taux_imposition_pct, v => `impôt ${v} %`),
  libelleDe(MODES_AMORTISSEMENT, l.amortissement_mode),
  dire(l.amortissement_duree_ans, v => `sur ${v} ans`),
])
const resumePompage = (p) => enLigne([
  compte(p.charges.length, 'charge'),
  dire(p.fda.taux_pct, v => `aide FDA ${v} %`),
])
const resumeCi = (c) => enLigne([
  compte(c.scenarios.length, 'scénario'),
  c.autorisee && 'crédit-bail nommé au client',
])

/** L'écran tel que le serveur l'a servi : [form, tiers, lot5, pompage, ci]. */
function etatDepuisServeur(d) {
  return [
    {
      tolerance_kwh: d.tolerance_kwh ?? 10,
      selective_threshold_kwh: d.selective_threshold_kwh ?? 150,
      force_motrice_prix_kwh_ttc: d.force_motrice_prix_kwh_ttc ?? '0.9500',
      surplus_injecte_compense: !!d.surplus_injecte_compense,
      surplus_prix_kwh_ttc: d.surplus_prix_kwh_ttc ?? '0.0000',
      autoconsommation_pct_defaut: d.autoconsommation_pct_defaut ?? '70.00',
      pertes_systeme_pct: d.pertes_systeme_pct ?? '20.00',
      pvgis_actif: d.pvgis_actif ?? true,
      productible_manuel_kwh_kwc: d.productible_manuel_kwh_kwc ?? '1500.0',
      inclinaison_defaut_deg: d.inclinaison_defaut_deg ?? 20, // fondateur 03/12/2026 : 20° (défaut du modèle)
      azimut_defaut_deg: d.azimut_defaut_deg ?? 0,
      // Charges fixes d'abonnement : vide = non déclarées (jamais 0 inventé).
      redevance_compteur_mad_mois: d.redevance_compteur_mad_mois ?? '',
    },
    // Paliers : on travaille sur des chaînes éditables. La liste renvoyée
    // par le serveur (ou vide) sera celle des défauts ONEE.
    Array.isArray(d.residential_tiers) && d.residential_tiers.length
      ? d.residential_tiers.map(t => ({
        max_kwh: t.max_kwh == null ? '' : String(t.max_kwh),
        prix_kwh_ttc: String(t.prix_kwh_ttc),
      }))
      : DEFAULT_TIERS.map(t => ({ ...t })),
    lot5DepuisServeur(d),
    pompageDepuisServeur(d),
    ciDepuisServeur(d),
  ]
}

/** Le corps complet tel qu'il partirait ; seuls les champs changés sont envoyés. */
function corpsEnvoye([form, tiers, lot5, pompage, ci]) {
  // Paliers : max_kwh vide → null (palier ouvert) ; prix en chaîne.
  const cleanedTiers = tiers
    .filter(t => String(t.prix_kwh_ttc).trim() !== '')
    .map(t => ({
      max_kwh: String(t.max_kwh).trim() === '' ? null : Number(t.max_kwh),
      prix_kwh_ttc: String(t.prix_kwh_ttc).trim(),
    }))
  return {
    ...form,
    ...(lot5 ? payloadLot5(lot5) : {}),
    ...(pompage ? payloadPompage(pompage) : {}),
    ...(ci ? payloadCi(ci) : {}),
    tolerance_kwh: Number(form.tolerance_kwh) || 0,
    selective_threshold_kwh: Number(form.selective_threshold_kwh) || 150,
    inclinaison_defaut_deg: Number(form.inclinaison_defaut_deg) || 0,
    azimut_defaut_deg: Number(form.azimut_defaut_deg) || 0,
    redevance_compteur_mad_mois:
      String(form.redevance_compteur_mad_mois ?? '').trim() === ''
        ? null : String(form.redevance_compteur_mad_mois).trim(),
    residential_tiers: cleanedTiers.length ? cleanedTiers : null,
  }
}

const HEURES = Array.from({ length: 24 }, (_, h) => h)
const grilleVide = () => HEURES.map(() => '')
const hh = (h) => `${String(h).padStart(2, '0')} h`
const texte = (v) => (v == null ? '' : String(v))
const libelleTranche = (v) => texte(v).trim().toLowerCase()
const rempli = (v) => texte(v).trim() !== ''
const nombreOuNull = (v) => (rempli(v) ? texte(v).trim() : null)

const selectCls =
  'h-[var(--control-h)] w-full rounded-md border border-input bg-card '
  + 'px-[var(--control-px)] text-base text-foreground shadow-ui-xs sm:text-sm '
  + 'transition-colors focus-visible:border-ring focus-visible:outline-none '
  + 'focus-visible:ring-2 focus-visible:ring-ring '
  + 'aria-[invalid=true]:border-destructive'

/** L'état d'édition du lot 5 tel que le serveur l'a servi — rien d'inventé. */
function lot5DepuisServeur(d) {
  const grilles = Object.fromEntries(SAISONS.map(s => [s.value, grilleVide()]))
  let parSaison = false
  if (Array.isArray(d.tou_heures)) {
    grilles.annuel = HEURES.map(h => texte(d.tou_heures[h]))
  } else if (d.tou_heures && typeof d.tou_heures === 'object') {
    parSaison = true
    for (const [saison, liste] of Object.entries(d.tou_heures)) {
      if (Array.isArray(liste) && grilles[saison]) {
        grilles[saison] = HEURES.map(h => texte(liste[h]))
      }
    }
  }
  const tarifs = {}
  if (d.tou_tarifs && typeof d.tou_tarifs === 'object') {
    for (const [tranche, prix] of Object.entries(d.tou_tarifs)) {
      tarifs[libelleTranche(tranche)] = texte(prix)
    }
  }
  const champs = [
    'tou_source', 'tou_date_source', 'mecanisme_compensation', 'report_periode',
    'plafond_annuel_kwh', 'ratio_compensation', 'structure_tarif', 'pays_tarif',
    'prix_unique_kwh', 'poste_haut', 'poste_bas', 'charge_minimale_mad_jour',
    'indexation_tarif_pct_an', 'indexation_source', 'taux_imposition_pct',
    'amortissement_mode', 'amortissement_duree_ans', 'amortissement_coefficient',
    'fiscalite_source',
  ]
  return {
    ...Object.fromEntries(champs.map(c => [c, texte(d[c])])),
    tou_par_saison: parSaison,
    tou_grilles: grilles,
    tou_tarifs: tarifs,
    // Déclaration servie telle quelle ; absente = jamais renvoyée.
    prix_incluent_taxes: typeof d.prix_incluent_taxes === 'boolean'
      ? d.prix_incluent_taxes : null,
    taxes: Array.isArray(d.taxes)
      ? d.taxes.map(t => ({
        libelle: texte(t?.libelle), taux_pct: texte(t?.taux_pct),
        assiette: texte(t?.assiette), source: texte(t?.source),
      }))
      : [],
  }
}

const saisonsEnUsage = (l) => (l.tou_par_saison ? SAISONS : SAISONS.slice(0, 1))

/** Les tranches nommées dans la (les) grille(s) affichée(s), sans doublon. */
function tranchesNommees(l) {
  const vues = []
  for (const { value } of saisonsEnUsage(l)) {
    for (const cellule of l.tou_grilles[value]) {
      const tranche = libelleTranche(cellule)
      if (tranche && !vues.includes(tranche)) vues.push(tranche)
    }
  }
  return vues
}

/** Les champs du lot 5 envoyés au serveur (vide → null, jamais un défaut). */
function payloadLot5(l) {
  let heures = null
  if (l.tou_par_saison) {
    const parSaison = {}
    for (const { value } of SAISONS) {
      const grille = l.tou_grilles[value]
      if (grille.some(rempli)) parSaison[value] = grille.map(c => c.trim())
    }
    heures = Object.keys(parSaison).length ? parSaison : null
  } else if (l.tou_grilles.annuel.some(rempli)) {
    heures = l.tou_grilles.annuel.map(c => c.trim())
  }
  const tarifs = {}
  for (const tranche of tranchesNommees(l)) {
    if (rempli(l.tou_tarifs[tranche])) tarifs[tranche] = texte(l.tou_tarifs[tranche]).trim()
  }
  const payload = {
    tou_heures: heures,
    tou_tarifs: Object.keys(tarifs).length ? tarifs : null,
    tou_source: l.tou_source.trim(),
    tou_date_source: nombreOuNull(l.tou_date_source),
    mecanisme_compensation: l.mecanisme_compensation,
    report_periode: nombreOuNull(l.report_periode),
    plafond_annuel_kwh: nombreOuNull(l.plafond_annuel_kwh),
    ratio_compensation: nombreOuNull(l.ratio_compensation),
    // Normaliser plutôt que refuser : « ma » → « MA ».
    pays_tarif: l.pays_tarif.trim().toUpperCase(),
    prix_unique_kwh: nombreOuNull(l.prix_unique_kwh),
    poste_haut: nombreOuNull(l.poste_haut),
    poste_bas: nombreOuNull(l.poste_bas),
    taxes: l.taxes.length
      ? l.taxes.map(t => ({
        libelle: t.libelle.trim(), taux_pct: t.taux_pct.trim(),
        assiette: t.assiette, source: t.source.trim(),
      }))
      : null,
    charge_minimale_mad_jour: nombreOuNull(l.charge_minimale_mad_jour),
    indexation_tarif_pct_an: nombreOuNull(l.indexation_tarif_pct_an),
    indexation_source: l.indexation_source.trim(),
    taux_imposition_pct: nombreOuNull(l.taux_imposition_pct),
    amortissement_duree_ans: nombreOuNull(l.amortissement_duree_ans),
    amortissement_coefficient: nombreOuNull(l.amortissement_coefficient),
    fiscalite_source: l.fiscalite_source.trim(),
  }
  // Deux choix sans « vide » côté serveur : envoyés seulement s'ils sont servis.
  if (l.structure_tarif) payload.structure_tarif = l.structure_tarif
  if (l.amortissement_mode) payload.amortissement_mode = l.amortissement_mode
  if (typeof l.prix_incluent_taxes === 'boolean') {
    payload.prix_incluent_taxes = l.prix_incluent_taxes
  }
  return payload
}

/** Refus AVANT envoi : une valeur sourcée saisie sans sa source (ou sa date). */
function erreursAvantEnvoi(l) {
  const refus = {}
  const touSaisi = saisonsEnUsage(l).some(({ value }) => l.tou_grilles[value].some(rempli))
    || tranchesNommees(l).some(t => rempli(l.tou_tarifs[t]))
  if (touSaisi && !rempli(l.tou_source)) {
    refus.tou_source = 'tou_source : la source des tarifs horaires est obligatoire '
      + '(facture, contrat ou barème officiel d’où viennent ces valeurs).'
  }
  if (touSaisi && !rempli(l.tou_date_source)) {
    refus.tou_date_source = 'tou_date_source : la date de la source des tarifs '
      + 'horaires est obligatoire.'
  }
  if (rempli(l.indexation_tarif_pct_an) && !rempli(l.indexation_source)) {
    refus.indexation_source = 'indexation_source : la source de l’indexation '
      + 'annuelle est obligatoire (historique des tarifs publiés, contrat, étude).'
  }
  const amorti = l.amortissement_mode === 'lineaire' || l.amortissement_mode === 'degressif'
  if ((rempli(l.taux_imposition_pct) || amorti) && !rempli(l.fiscalite_source)) {
    refus.fiscalite_source = 'fiscalite_source : la source du taux d’imposition '
      + 'et de l’amortissement est obligatoire (texte de loi, avis fiscal).'
  }
  return refus
}

/** Charges fixes d'abonnement : vide (non déclarées) ou nombre >= 0. */
function erreursRedevance(valeur) {
  const brut = String(valeur ?? '').trim()
  if (brut === '') return {}
  const n = Number(brut)
  if (!Number.isFinite(n) || n < 0) {
    return { redevance_compteur_mad_mois:
      'Redevance compteur : saisissez un montant supérieur ou égal à 0.' }
  }
  return {}
}

/** Nombre hors de la plage du serveur : dit la limite, sous le champ. */
function erreursPlages(valeurs) {
  const refus = {}
  for (const [champ, [mini, maxi]] of Object.entries(PLAGES_TARIF)) {
    const brut = String(valeurs[champ] ?? '').trim()
    const n = Number(brut)
    if (brut === '' || !Number.isFinite(n)) continue
    if ((mini === null || n >= mini) && n <= maxi) continue
    // « 0 ou plus. » ne dit pas le maximum : on le nomme.
    const limite = n > maxi && !/ à |au plus/.test(LIMITES_TARIF[champ] || '')
      ? `Maximum : ${maxi.toLocaleString('fr-FR')}.` : LIMITES_TARIF[champ]
    refus[champ] = `Valeur refusée. ${limite}`
  }
  return refus
}

/** Le refus tel qu'une personne le lit : sans le nom technique du champ
 *  (« taxes[0].taux_pct : … » devient « Ligne 1 : … »). */
function refusLisible(champ, message) {
  const reste = message.startsWith(champ) ? message.slice(champ.length) : null
  const coupe = reste?.match(/^(?:\[(\d+)\])?(?:\.\w+)? : ([\s\S]+)$/)
  if (!coupe) return message
  const phrase = coupe[2].charAt(0).toUpperCase() + coupe[2].slice(1)
  return coupe[1] === undefined ? phrase : `Ligne ${Number(coupe[1]) + 1} : ${coupe[2]}`
}

const nChamps = (refus) => {
  const n = Object.keys(refus).length
  return `${n} ${n > 1 ? 'champs' : 'champ'}`
}

/** 400 DRF `{champ: [message]}` → `{champ: message}` (clé = nom du champ). */
function erreursDuServeur(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
  const parChamp = {}
  for (const [champ, valeur] of Object.entries(data)) {
    // `error` = l'enveloppe commune des refus, pas un champ.
    if (champ === 'detail' || champ === 'error') continue
    const messages = Array.isArray(valeur) ? valeur : [valeur]
    parChamp[champ] = messages
      .map(m => (typeof m === 'string' ? m : JSON.stringify(m)))
      .join(' ')
  }
  return parChamp
}

function ErreurChamp({ champ, erreurs }) {
  if (!erreurs[champ]) return null
  return (
    <span id={`tarif-${champ}-erreur`} role="alert" data-testid={`erreur-${champ}`}
      className="mt-1 block text-[11.5px] font-medium text-destructive">
      {refusLisible(champ, erreurs[champ])}
    </span>
  )
}

// Un champ de la tarification : sa limite et son aide se lisent avant tout refus.
function ChampLot5({ champ, label, hint, suffix, erreurs, value, onChange, type = 'number', ...rest }) {
  const invalide = Boolean(erreurs[champ])
  const aide = [LIMITES_TARIF[champ], hint].filter(Boolean).join(' ')
  const decrit = [invalide && `tarif-${champ}-erreur`, aide && `tarif-${champ}-aide`].filter(Boolean).join(' ')
  return (
    <div>
      <label className="mb-1 block text-[12.5px] font-medium text-foreground" htmlFor={`tarif-${champ}`}>{label}</label>
      <div className="flex items-center gap-2">
        <Input id={`tarif-${champ}`} type={type}
          step={type === 'number' ? 'any' : undefined}
          value={value} invalid={invalide}
          aria-describedby={decrit || undefined}
          onChange={e => onChange(e.target.value)} {...rest} />
        {suffix && <span className="shrink-0 text-[12px] text-muted-foreground">{suffix}</span>}
      </div>
      <ErreurChamp champ={champ} erreurs={erreurs} />
      {aide && <span id={`tarif-${champ}-aide`} className="mt-1 block text-[11px] text-muted-foreground">{aide}</span>}
    </div>
  )
}

function ChoixLot5({ champ, label, hint, erreurs, value, onChange, children }) {
  const invalide = Boolean(erreurs[champ])
  return (
    <label className="block" htmlFor={`tarif-${champ}`}>
      <span className="mb-1 block text-[12.5px] font-medium text-foreground">{label}</span>
      <select id={`tarif-${champ}`} className={selectCls} value={value}
        aria-invalid={invalide || undefined}
        aria-describedby={invalide ? `tarif-${champ}-erreur` : undefined}
        onChange={e => onChange(e.target.value)}>
        {children}
      </select>
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
      <ErreurChamp champ={champ} erreurs={erreurs} />
    </label>
  )
}

function GrilleHoraire({ saison, onChange }) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-[12px] font-medium text-foreground">{saison.label}</legend>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">
        {HEURES.map(h => (
          <label key={h} className="block">
            <span className="block text-[10.5px] text-muted-foreground">{hh(h)}</span>
            <Input sanitize="off" className="px-1.5" value={saison.cellules[h]}
              aria-label={`Tranche ${saison.label} ${hh(h)}`}
              onChange={e => onChange(h, e.target.value)} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function ReglagesLot5({
  lot5, erreurs, etatPli, setL5, setCellule, setTarifTranche, setTaxe, addTaxe, removeTaxe,
}) {
  const tranches = tranchesNommees(lot5)
  const champ = (nom, props) => (
    <ChampLot5 champ={nom} erreurs={erreurs} value={lot5[nom]}
      onChange={v => setL5(nom, v)} label={LIBELLES_CHAMPS[nom]} {...props} />
  )
  return (
    <>
      {/* CALX274/275 — tranches horaires (par saison) et leurs tarifs */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Tranches horaires et leurs tarifs" ancrage={ancre('Tranches horaires et leurs tarifs')}
               {...etatPli('tou_heures', 'tou_tarifs', 'tou_source', 'tou_date_source')}
               valeurs={resumeHoraire(lot5)}>
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">
              Nommez la tranche de chaque heure telle que votre facture ou votre
              contrat la nomme : un champ de tarif apparaît pour chaque tranche
              nommée. Laissez tout vide si votre tarif n’est pas horaire — l’économie
              horaire sera alors omise, jamais estimée.
            </p>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <Switch id="tarif-tou_par_saison" checked={!!lot5.tou_par_saison}
                onCheckedChange={v => setL5('tou_par_saison', v)} />
              Découpage différent selon la saison
            </label>
            <div id="tarif-tou_heures" tabIndex={-1} className="space-y-3">
              {saisonsEnUsage(lot5).map(s => (
                <GrilleHoraire key={s.value}
                  saison={{ ...s, cellules: lot5.tou_grilles[s.value] }}
                  onChange={(h, v) => setCellule(s.value, h, v)} />
              ))}
            </div>
            <ErreurChamp champ="tou_heures" erreurs={erreurs} />
            <div id="tarif-tou_tarifs" tabIndex={-1} className="space-y-1.5">
              <span className="block text-[12.5px] font-medium text-foreground">
                {LIBELLES_CHAMPS.tou_tarifs}
              </span>
              {tranches.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  Aucune tranche nommée dans le découpage horaire.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  {tranches.map(t => (
                    <ChampLot5 key={t} champ={`tou_tarifs-${t}`} erreurs={erreurs}
                      label={`« ${t} »`} suffix="MAD/kWh"
                      aria-label={`Tarif de la tranche ${t}`}
                      value={texte(lot5.tou_tarifs[t])}
                      onChange={v => setTarifTranche(t, v)} />
                  ))}
                </div>
              )}
            </div>
            <ErreurChamp champ="tou_tarifs" erreurs={erreurs} />
            <div className="grid gap-3 sm:grid-cols-2">
              {champ('tou_source', {
                type: 'text',
                hint: 'Facture, contrat ou barème officiel d’où viennent ces valeurs.',
              })}
              {champ('tou_date_source', { type: 'date' })}
            </div>
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* CALX276 — mécanisme de compensation du surplus */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Mécanisme de compensation du surplus" ancrage={ancre('Mécanisme de compensation du surplus')}
               {...etatPli('mecanisme_compensation', 'report_periode', 'plafond_annuel_kwh', 'ratio_compensation')}
               valeurs={resumeCompensation(lot5)}>
          <div className="space-y-3">
            <ChoixLot5 champ="mecanisme_compensation" erreurs={erreurs}
              label={LIBELLES_CHAMPS.mecanisme_compensation}
              value={lot5.mecanisme_compensation}
              onChange={v => setL5('mecanisme_compensation', v)}
              hint="À choisir selon votre contrat de raccordement. Le tarif de rachat est celui du bloc « Surplus injecté ».">
              <option value="">Aucun — le surplus n’est pas valorisé</option>
              {MECANISMES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </ChoixLot5>
            <div className="grid gap-3 sm:grid-cols-3">
              {champ('report_periode', { suffix: 'mois' })}
              {champ('plafond_annuel_kwh', { suffix: 'kWh/an' })}
              {champ('ratio_compensation', {
                hint: '1 : un kWh injecté compense un kWh soutiré.',
              })}
            </div>
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* CALX277 — structure de la grille */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Structure du tarif" ancrage={ancre('Structure du tarif')}
               {...etatPli('structure_tarif', 'pays_tarif', 'prix_unique_kwh', 'poste_haut', 'poste_bas')}
               valeurs={resumeStructure(lot5)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <ChoixLot5 champ="structure_tarif" erreurs={erreurs}
                label={LIBELLES_CHAMPS.structure_tarif} value={lot5.structure_tarif}
                onChange={v => setL5('structure_tarif', v)}
                hint="« Tranches » = le barème résidentiel ci-dessus.">
                {!lot5.structure_tarif && <option value="" disabled>—</option>}
                {STRUCTURES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </ChoixLot5>
              {champ('pays_tarif', {
                type: 'text', sanitize: 'code', maxLength: 2,
                hint: 'Code ISO à deux lettres.',
              })}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {champ('prix_unique_kwh', { suffix: 'MAD/kWh', hint: 'Structure « prix unique ».' })}
              {champ('poste_haut', { suffix: 'MAD/kWh', hint: 'Structure « deux postes ».' })}
              {champ('poste_bas', { suffix: 'MAD/kWh', hint: 'Structure « deux postes ».' })}
            </div>
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* CALX278 — taxes et charge minimale */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Taxes et charge minimale" ancrage={ancre('Taxes et charge minimale')}
               {...etatPli('prix_incluent_taxes', 'taxes', 'charge_minimale_mad_jour')}
               valeurs={resumeTaxes(lot5)}>
          <div className="space-y-3">
            {typeof lot5.prix_incluent_taxes === 'boolean' && (
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch id="tarif-prix_incluent_taxes" checked={lot5.prix_incluent_taxes}
                  onCheckedChange={v => setL5('prix_incluent_taxes', v)} />
                Les prix saisis incluent les taxes (TTC)
              </label>
            )}
            <ErreurChamp champ="prix_incluent_taxes" erreurs={erreurs} />
            <p className="text-[11px] text-muted-foreground">
              Prix hors taxes : les taxes ci-dessous s’appliquent, chacune avec sa
              source.
            </p>
            <div id="tarif-taxes" tabIndex={-1} className="flex flex-col gap-2">
              {lot5.taxes.map((t, i) => (
                <div key={i} role="group" aria-label={`Ligne ${i + 1}`} className="grid items-center gap-2 sm:grid-cols-[1fr_7rem_10rem_1.5fr_auto]">
                  <Input sanitize="off" aria-label={`Libellé de la taxe ${i + 1}`}
                    value={t.libelle} onChange={e => setTaxe(i, 'libelle', e.target.value)} />
                  <Input type="number" step="any" aria-label={`Taux de la taxe ${i + 1} (%)`}
                    value={t.taux_pct} onChange={e => setTaxe(i, 'taux_pct', e.target.value)} />
                  <select className={selectCls} aria-label={`Assiette de la taxe ${i + 1}`}
                    value={t.assiette} onChange={e => setTaxe(i, 'assiette', e.target.value)}>
                    <option value="">Assiette…</option>
                    {ASSIETTES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                  <Input sanitize="off" aria-label={`Source de la taxe ${i + 1}`}
                    value={t.source} onChange={e => setTaxe(i, 'source', e.target.value)} />
                  <IconButton size="sm" variant="ghost" label={`Supprimer la taxe ${i + 1}`}
                    onClick={() => removeTaxe(i)}>
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </IconButton>
                </div>
              ))}
            </div>
            <ErreurChamp champ="taxes" erreurs={erreurs} />
            <Button type="button" size="sm" variant="outline" onClick={addTaxe}>
              <Plus className="size-4" aria-hidden="true" /> Ajouter une taxe
            </Button>
            <div className="grid gap-3 sm:grid-cols-2">
              {champ('charge_minimale_mad_jour', {
                suffix: 'MAD/jour', hint: 'Même base que les prix (TTC ou HT).',
              })}
            </div>
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* CALX279 — indexation annuelle */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Indexation annuelle du tarif" ancrage={ancre('Indexation annuelle du tarif')}
               {...etatPli('indexation_tarif_pct_an', 'indexation_source')}
               valeurs={resumeIndexation(lot5)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {champ('indexation_tarif_pct_an', {
                suffix: '%/an',
                hint: 'Vide = projection à tarif constant, avec la mention « aucune indexation saisie ».',
              })}
              {champ('indexation_source', {
                type: 'text', hint: 'Historique des tarifs publiés, contrat, étude.',
              })}
            </div>
          </div>
          </Pli>
        </CardContent>
      </Card>

      {/* CALX284 — fiscalité et amortissement */}
      <Card>
        <CardContent className="py-2 sm:py-2">
          <Pli titre="Fiscalité et amortissement" ancrage={ancre('Fiscalité et amortissement')}
               {...etatPli('taux_imposition_pct', 'amortissement_mode', 'amortissement_duree_ans',
             'amortissement_coefficient', 'fiscalite_source')}
               valeurs={resumeFiscalite(lot5)}>
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">
              Vide = aucun impôt porté : le flux après impôt reprend le flux avant
              impôt et ses indicateurs ne sont pas publiés.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {champ('taux_imposition_pct', { suffix: '%' })}
              <ChoixLot5 champ="amortissement_mode" erreurs={erreurs}
                label={LIBELLES_CHAMPS.amortissement_mode} value={lot5.amortissement_mode}
                onChange={v => setL5('amortissement_mode', v)}>
                {!lot5.amortissement_mode && <option value="" disabled>—</option>}
                {MODES_AMORTISSEMENT.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </ChoixLot5>
              {champ('amortissement_duree_ans', { suffix: 'ans' })}
              {champ('amortissement_coefficient', {
                hint: 'Mode dégressif : taux dégressif = coefficient ÷ durée.',
              })}
            </div>
            {champ('fiscalite_source', {
              type: 'text', hint: 'Texte de loi ou avis fiscal d’où viennent ces valeurs.',
            })}
          </div>
          </Pli>
        </CardContent>
      </Card>
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// AGR210 (Groupe AGR, 02/10/2026) — pompage agricole, calcul INTERNE
// ═══════════════════════════════════════════════════════════════════════════
// `TariffSettings.charges_pompage_solaire` = [{libelle, montant_mad_an,
// source}] (barème de la SOCIÉTÉ) et `regle_fda_pompage` = {taux_pct,
// plafond_mad_par_ha, plafond_mad_par_kwc, plafond_mad_par_projet, base,
// source, releve_le} (AGR207 ; contrat `ventes/contract_samples/
// economie_pompage.json`). Vides par défaut ; aucun montant d'aide n'est
// imprimé pour un client (D-AGR-6).

// source-choix: parametres.tariff.REGLE_FDA_BASES
const BASES_FDA = [
  { value: 'ht', label: 'HT' },
  { value: 'ttc', label: 'TTC' },
  { value: 'a_confirmer', label: 'À confirmer (DPA)' },
]
const CHAMPS_FDA = [
  'taux_pct', 'plafond_mad_par_ha', 'plafond_mad_par_kwc',
  'plafond_mad_par_projet', 'base', 'source', 'releve_le',
]
const NOMBRES_FDA = [
  'taux_pct', 'plafond_mad_par_ha', 'plafond_mad_par_kwc', 'plafond_mad_par_projet',
]

/** Règle FDA du Guide FDA édition 2024 (p.20-23) — posée SEULEMENT sur le
 *  geste explicite « Pré-remplir », jamais enregistrée sans « Enregistrer ». */
function regleFdaGuide2024(aujourdhui) {
  const iso = [
    aujourdhui.getFullYear(),
    String(aujourdhui.getMonth() + 1).padStart(2, '0'),
    String(aujourdhui.getDate()).padStart(2, '0'),
  ].join('-')
  return {
    taux_pct: '30', plafond_mad_par_ha: '3000', plafond_mad_par_kwc: '3000',
    plafond_mad_par_projet: '30000', base: 'a_confirmer',
    source: 'Guide FDA édition 2024, p.20-23 (casainvest.ma)', releve_le: iso,
  }
}

/** État d'édition servi par le serveur — `null` si les clés sont absentes. */
function pompageDepuisServeur(d) {
  if (!('charges_pompage_solaire' in d) && !('regle_fda_pompage' in d)) return null
  const charges = Array.isArray(d.charges_pompage_solaire)
    ? d.charges_pompage_solaire.map(c => ({
      libelle: texte(c?.libelle), montant_mad_an: texte(c?.montant_mad_an),
      source: texte(c?.source),
    }))
    : []
  const regle = d.regle_fda_pompage && typeof d.regle_fda_pompage === 'object'
    ? d.regle_fda_pompage : {}
  return {
    charges,
    fda: Object.fromEntries(CHAMPS_FDA.map(c => [c, texte(regle[c])])),
  }
}

/** Nombre JSON (jamais arrondi) ; un texte illisible part tel quel pour que
 *  le serveur le refuse en NOMMANT le champ. */
const nombreJson = (v) => {
  if (!rempli(v)) return null
  const t = texte(v).trim().replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : t
}

/** Les deux JSON envoyés au serveur : lignes vides retirées, règle vide = {}. */
function payloadPompage(p) {
  const charges = p.charges
    .filter(c => rempli(c.libelle) || rempli(c.montant_mad_an) || rempli(c.source))
    .map(c => ({
      libelle: c.libelle.trim(), montant_mad_an: nombreJson(c.montant_mad_an),
      source: c.source.trim(),
    }))
  const regle = {}
  if (CHAMPS_FDA.some(c => rempli(p.fda[c]))) {
    for (const c of CHAMPS_FDA) {
      if (NOMBRES_FDA.includes(c)) regle[c] = nombreJson(p.fda[c])
      else if (c === 'releve_le') regle[c] = rempli(p.fda[c]) ? p.fda[c] : null
      else regle[c] = texte(p.fda[c]).trim()
    }
  }
  return { charges_pompage_solaire: charges, regle_fda_pompage: regle }
}

/** Refus AVANT envoi : une charge ou une règle saisie sans sa source. */
function erreursPompageAvantEnvoi(p) {
  const refus = {}
  const sansSource = p.charges.findIndex(c =>
    (rempli(c.libelle) || rempli(c.montant_mad_an)) && !rempli(c.source))
  if (sansSource >= 0) {
    refus.charges_pompage_solaire = `charges_pompage_solaire : ligne ${sansSource + 1}, `
      + 'la source est obligatoire (barème de la société, contrat, devis fournisseur).'
  }
  const fdaSaisie = CHAMPS_FDA.some(c => c !== 'source' && rempli(p.fda[c]))
  if (fdaSaisie && !rempli(p.fda.source)) {
    refus.regle_fda_pompage = 'regle_fda_pompage : la source de la règle FDA est '
      + 'obligatoire (édition et pages du Guide FDA).'
  }
  return refus
}

function ReglagesPompage({
  pompage, erreurs, etatPli, setCharge, addCharge, removeCharge, setFda, preremplirFda,
}) {
  const fda = pompage.fda
  const num = (cle, label, suffix) => (
    <label className="block" htmlFor={`tarif-fda-${cle}`}>
      <span className="mb-1 block text-[12.5px] font-medium text-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <Input id={`tarif-fda-${cle}`} type="number" step="any" value={fda[cle]}
          onChange={e => setFda(cle, e.target.value)} />
        {suffix && <span className="shrink-0 text-[12px] text-muted-foreground">{suffix}</span>}
      </div>
    </label>
  )
  return (
    <Card>
      <CardContent className="py-2 sm:py-2" data-testid="tarif-pompage">
        <Pli titre="Pompage agricole" ancrage={ancre('Pompage agricole')}
             {...etatPli('charges_pompage_solaire', 'regle_fda_pompage')}
             valeurs={resumePompage(pompage)}>
        <div className="space-y-3">
          <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-[12px] text-muted-foreground">
            Usage interne : aucun montant d’aide n’est imprimé pour un client.
          </p>

          <p className="text-[12.5px] font-medium text-foreground">
            Charges solaires de pompage (barème de la société)
          </p>
          <div id="tarif-charges_pompage_solaire" tabIndex={-1} className="flex flex-col gap-2">
            {pompage.charges.map((c, i) => (
              <div key={i} role="group" aria-label={`Ligne ${i + 1}`} className="grid items-center gap-2 sm:grid-cols-[1.5fr_8rem_1.5fr_auto]">
                <Input sanitize="off" aria-label={`Libellé de la charge ${i + 1}`}
                  value={c.libelle} onChange={e => setCharge(i, 'libelle', e.target.value)} />
                <Input type="number" step="any" aria-label={`Montant de la charge ${i + 1} (MAD/an)`}
                  value={c.montant_mad_an}
                  onChange={e => setCharge(i, 'montant_mad_an', e.target.value)} />
                <Input sanitize="off" aria-label={`Source de la charge ${i + 1}`}
                  value={c.source} onChange={e => setCharge(i, 'source', e.target.value)} />
                <IconButton size="sm" variant="ghost" label={`Supprimer la charge ${i + 1}`}
                  onClick={() => removeCharge(i)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </IconButton>
              </div>
            ))}
          </div>
          <ErreurChamp champ="charges_pompage_solaire" erreurs={erreurs} />
          <Button type="button" size="sm" variant="outline" onClick={addCharge}>
            <Plus className="size-4" aria-hidden="true" /> Ajouter une charge
          </Button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <p className="text-[12.5px] font-medium text-foreground">Règle FDA (datée)</p>
            <Button type="button" size="sm" variant="outline" onClick={preremplirFda}>
              Pré-remplir depuis le Guide FDA 2024 (p.20-23)
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {num('taux_pct', 'Taux de l’aide', '%')}
            {num('plafond_mad_par_ha', 'Plafond par hectare', 'MAD/ha')}
            {num('plafond_mad_par_kwc', 'Plafond par kWc', 'MAD/kWc')}
            {num('plafond_mad_par_projet', 'Plafond par projet', 'MAD')}
            <label className="block" htmlFor="tarif-fda-base">
              <span className="mb-1 block text-[12.5px] font-medium text-foreground">Base</span>
              <select id="tarif-fda-base" className={selectCls} value={fda.base}
                onChange={e => setFda('base', e.target.value)}>
                <option value="">—</option>
                {BASES_FDA.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </label>
            <label className="block" htmlFor="tarif-fda-releve_le">
              <span className="mb-1 block text-[12.5px] font-medium text-foreground">Relevé le</span>
              <Input id="tarif-fda-releve_le" type="date" value={fda.releve_le}
                onChange={e => setFda('releve_le', e.target.value)} />
            </label>
          </div>
          <label className="block" htmlFor="tarif-regle_fda_pompage">
            <span className="mb-1 block text-[12.5px] font-medium text-foreground">
              Source de la règle FDA
            </span>
            <Input id="tarif-regle_fda_pompage" sanitize="off" value={fda.source}
              invalid={Boolean(erreurs.regle_fda_pompage)}
              aria-describedby={erreurs.regle_fda_pompage ? 'tarif-regle_fda_pompage-erreur' : undefined}
              onChange={e => setFda('source', e.target.value)} />
            <ErreurChamp champ="regle_fda_pompage" erreurs={erreurs} />
          </label>
        </div>
        </Pli>
      </CardContent>
    </Card>
  )
}


// ═══════════════════════════════════════════════════════════════════════════
// CIQ227 (Groupe CIQ, 03/10/2026) — études commerciales et industrielles
// ═══════════════════════════════════════════════════════════════════════════
// `TariffSettings.sensibilites_ci` = [{cle, variation_pct, source}] (au plus 4,
// VIDE par défaut : aucune sensibilité n'existe tant qu'elle n'est pas saisie)
// et `mention_credit_bail_autorisee` + `mention_credit_bail_source` (CIQ211 ;
// la référence de l'avis juridique est obligatoire pour autoriser le mot
// « crédit-bail » au client, D-CIQ-15).

const SENSIBILITES_CI_MAX = 4
// source-choix: parametres.tariff.SENSIBILITE_CI_CLES
const SENSIBILITES_CI_CLES = [
  ['indexation_tarif', 'Indexation du tarif'],
  ['degradation', 'Dégradation'],
  ['tarif_kwh', 'Tarif du kWh'],
  ['production', 'Production'],
]

/** État d'édition servi par le serveur — `null` si les clés sont absentes. */
function ciDepuisServeur(d) {
  if (!('sensibilites_ci' in d) && !('mention_credit_bail_autorisee' in d)) return null
  return {
    scenarios: Array.isArray(d.sensibilites_ci)
      ? d.sensibilites_ci.map(x => ({
        cle: texte(x?.cle), variation_pct: texte(x?.variation_pct), source: texte(x?.source),
      }))
      : [],
    autorisee: Boolean(d.mention_credit_bail_autorisee),
    avis: texte(d.mention_credit_bail_source),
  }
}

/** Les trois champs envoyés ; une ligne entièrement vide est retirée. */
function payloadCi(c) {
  return {
    sensibilites_ci: c.scenarios
      .filter(x => rempli(x.variation_pct) || rempli(x.source))
      .map(x => ({
        cle: x.cle, variation_pct: nombreJson(x.variation_pct), source: x.source.trim(),
      })),
    mention_credit_bail_autorisee: c.autorisee,
    mention_credit_bail_source: c.avis.trim(),
  }
}

/** Refus AVANT envoi : un scénario sans source, ou l'autorisation sans avis. */
function erreursCiAvantEnvoi(c) {
  const refus = {}
  const sansSource = c.scenarios.findIndex(x =>
    (rempli(x.variation_pct) || rempli(x.source)) && !rempli(x.source))
  if (sansSource >= 0) {
    refus.sensibilites_ci = `sensibilites_ci[${sansSource}].source : la source du `
      + 'scénario est obligatoire (étude, historique publié, garantie fabricant).'
  }
  if (c.autorisee && !rempli(c.avis)) {
    refus.mention_credit_bail_source = 'mention_credit_bail_source : la référence de '
      + 'l’avis juridique est obligatoire pour autoriser la mention « crédit-bail ».'
  }
  return refus
}

function ReglagesCi({
  ci, erreurs, etatPli, setScenario, addScenario, removeScenario, setCreditBail,
}) {
  return (
    <Card>
      <CardContent className="py-2 sm:py-2" data-testid="tarif-ci">
        <Pli titre="Études commerciales et industrielles" ancrage={ancre('Études commerciales et industrielles')}
             {...etatPli('sensibilites_ci', 'mention_credit_bail_source', 'mention_credit_bail_autorisee')}
             valeurs={resumeCi(ci)}>
        <div className="space-y-3">
          <p className="text-[12.5px] font-medium text-foreground">
            Scénarios de sensibilité (au plus {SENSIBILITES_CI_MAX})
          </p>
          {ci.scenarios.length === 0 && (
            <p className="text-[12px] text-muted-foreground" data-testid="tarif-ci-vide">
              Aucun scénario : le document n’affiche aucune sensibilité.
            </p>
          )}
          <div id="tarif-sensibilites_ci" tabIndex={-1} className="flex flex-col gap-2">
            {ci.scenarios.map((x, i) => (
              <div key={i} role="group" aria-label={`Ligne ${i + 1}`} className="grid items-center gap-2 sm:grid-cols-[1.2fr_8rem_1.5fr_auto]">
                <select aria-label={`Paramètre du scénario ${i + 1}`} className={selectCls}
                  value={x.cle} onChange={e => setScenario(i, 'cle', e.target.value)}>
                  {SENSIBILITES_CI_CLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <Input type="number" step="any" aria-label={`Variation du scénario ${i + 1} (%)`}
                  value={x.variation_pct}
                  onChange={e => setScenario(i, 'variation_pct', e.target.value)} />
                <Input sanitize="off" aria-label={`Source du scénario ${i + 1}`}
                  value={x.source} onChange={e => setScenario(i, 'source', e.target.value)} />
                <IconButton size="sm" variant="ghost" label={`Supprimer le scénario ${i + 1}`}
                  onClick={() => removeScenario(i)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </IconButton>
              </div>
            ))}
          </div>
          <ErreurChamp champ="sensibilites_ci" erreurs={erreurs} />
          <Button type="button" size="sm" variant="outline" onClick={addScenario}
            disabled={ci.scenarios.length >= SENSIBILITES_CI_MAX}>
            <Plus className="size-4" aria-hidden="true" /> Ajouter un scénario
          </Button>

          <p className="pt-2 text-[12.5px] font-medium text-foreground">Crédit-bail</p>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Switch id="tarif-mention_credit_bail_autorisee" checked={ci.autorisee}
              aria-label="Nommer le crédit-bail au client"
              onCheckedChange={v => setCreditBail('autorisee', Boolean(v))} />
            Nommer le crédit-bail au client
          </label>
          <label className="block" htmlFor="tarif-mention_credit_bail_source">
            <span className="mb-1 block text-[12.5px] font-medium text-foreground">
              Avis juridique (référence)
            </span>
            <Input id="tarif-mention_credit_bail_source" sanitize="off" value={ci.avis}
              invalid={Boolean(erreurs.mention_credit_bail_source)}
              aria-describedby={erreurs.mention_credit_bail_source
                ? 'tarif-mention_credit_bail_source-erreur' : undefined}
              onChange={e => setCreditBail('avis', e.target.value)} />
            <ErreurChamp champ="mention_credit_bail_source" erreurs={erreurs} />
          </label>
        </div>
        </Pli>
      </CardContent>
    </Card>
  )
}
