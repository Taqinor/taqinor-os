// Onglet « Devis & Factures » de la page Paramètres (échéancier, validité,
// pompage, numérotation, commission, TVA/Taxes). Restylé sur le système de
// design (@/ui) ; champs, libellés et comportement identiques.
import { useEffect, useState } from 'react'
import { useCanModifierParametres } from '../../features/parametres/useCanModifierParametres'
import {
  Button, Card, CardContent, Input, Label, Switch,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import useAccesMontant from '../../features/parametres/useAccesMontant'
import ventesApi from '../../api/ventesApi'
import { SectionTitle, Field, ChampMontant, ErreurChamp } from './peComponents'
import PrestationsCiTable from './PrestationsCiTable'
import Pli from './Pli'
import { aChange } from './plisDevis'
import PompageAgricole from './PompageAgricole'
import BandePrixCi from './BandePrixCi'
import NumerotationPieces from './NumerotationPieces'
import {
  JALONS_SOCIETE, jalonsDuMode, sommeJalons,
} from './peConstants'
import { useFormulaireReglage } from './useFormulaireReglage'
import { ChampsReglage } from './FormulaireReglage'
import { EtatEnregistrement } from './SectionEnregistrement'

/* WIR225/QG9 — Le « % de variation par défaut » des variantes de devis vivait
   sur `CompanyProfile.variante_pct` et n'était réglable NULLE PART : le seul
   moyen de le changer était l'override ponctuel de la modale « Créer des
   variantes », qui repart de la valeur société à chaque ouverture. Il se règle
   ici, via `get/setVarianteConfig` — un endpoint DISTINCT du profil société,
   d'où son état local et son bouton d'enregistrement propres.

   ADRG12 — l'ÉCRITURE suit le droit `parametres_modifier` (D-ADRG-5), jamais
   un nom de rôle : l'écran reflète la garde serveur plutôt que de laisser
   partir une requête vouée au refus. La LECTURE reste ouverte à tous. */

// CIQ225 — un échéancier à N jalons par marché (le serveur valide : jalons
// connus, somme = 100 %, refus affiché sous la liste).
const MODES_ECHEANCIER = [
  ['residentiel', 'Résidentiel'], ['agricole', 'Agricole'],
  ['industriel', 'Industriel'], ['commercial', 'Commercial'],
]
const NOMS_JALONS = {
  ...Object.fromEntries(JALONS_SOCIETE), livraison_materiel: 'Livraison du matériel',
}
const messageServeur = (erreur, champ) => {
  const m = erreur && typeof erreur === 'object' ? erreur[champ] : null
  return Array.isArray(m) ? m.join(' ') : (typeof m === 'string' ? m : '')
}

export default function DevisSection({
  echecs = {}, relire = {},
  form, set, setForm, setPrefix, setNumbering, numberingPreview,
  canManageSensitive = false, profileError = null,
  formLu = null,
}) {
  const peutReglerVariante = useCanModifierParametres()

  // AGR209 — repères énergie {cle: {valeur, source, releve_le}} (vide = '').
  const setRepere = (cle, cleChamp, valeur) => setForm(p => ({
    ...p,
    reperes_energie_agricole: {
      ...(p.reperes_energie_agricole || {}),
      [cle]: { ...((p.reperes_energie_agricole || {})[cle] || {}), [cleChamp]: valeur },
    },
  }))

  // CIQ106 — forfaits C&I et bande interne prix/kWc (CIQ105). Seul un champ
  // TOUCHÉ modifie le formulaire : enregistrer sans toucher n'envoie rien de neuf.
  const forfaitsCi = form.forfaits_ci || {}
  const bandeCi = form.bande_prix_kwc_ci || {}
  const setForfaitCi = (cle, champ, valeur) => setForm(p => ({
    ...p,
    forfaits_ci: {
      ...(p.forfaits_ci || {}),
      [cle]: { ...((p.forfaits_ci || {})[cle] || {}), [champ]: valeur },
    },
  }))
  const setBandeCi = (champ, valeur) => setForm(p => ({
    ...p,
    bande_prix_kwc_ci: { ...(p.bande_prix_kwc_ci || {}), [champ]: valeur },
  }))

  // CIQ225 — édition de la LISTE de jalons d'un marché (ajout, retrait, ordre).
  const jalonsDe = (mode) => jalonsDuMode(form.payment_terms?.[mode])
  const setJalons = (mode, fn) => setForm(p => ({
    ...p,
    payment_terms: { ...(p.payment_terms || {}),
                     [mode]: fn(jalonsDuMode(p.payment_terms?.[mode])) },
  }))
  const majJalon = (mode, i, champ, valeur) => setJalons(mode, liste => liste.map(
    (j, k) => {
      if (k !== i) return j
      if (champ !== 'jalon') return { ...j, [champ]: valeur }
      const { libelle: _ancien, ...reste } = j
      return { ...reste, jalon: valeur }
    }))
  const retirerJalon = (mode, i) => setJalons(mode, liste => liste.filter((_, k) => k !== i))
  const ajouterJalon = (mode) => setJalons(mode, liste => [
    ...liste, { jalon: 'mise_en_service', pct: '' }])
  const deplacerJalon = (mode, i, sens) => setJalons(mode, (liste) => {
    const k = i + sens
    if (k < 0 || k >= liste.length) return liste
    const copie = [...liste]
    ;[copie[i], copie[k]] = [copie[k], copie[i]]
    return copie
  })

  const erreurEcheancier = messageServeur(profileError, 'payment_terms')
  // Le serveur nomme le marché refusé (industriel et commercial partagent un
  // nom) ; sans nom reconnu, on ouvre ceux qui ont été modifiés.
  const modesNommes = MODES_ECHEANCIER.filter(([mode, libelle]) =>
    erreurEcheancier.includes(libelle)
    || (mode === 'commercial' && erreurEcheancier.includes('Industriel / Commercial'))
  ).map(([mode]) => mode)
  const modeRefuse = (mode) => Boolean(erreurEcheancier) && (modesNommes.length
    ? modesNommes.includes(mode)
    : aChange(jalonsDuMode(formLu?.payment_terms?.[mode]), jalonsDe(mode)))
  const accesMontant = useAccesMontant()
  const [variantePct, setVariantePct] = useState('')
  const lireVariante = () => ventesApi.getVarianteConfig().then((r) => {
    // Le serveur renvoie une chaîne décimale (« 17.50 ») : affichée telle
    // quelle, sans arrondi (AERR74) — « 20.00 » reste « 20 ».
    const n = parseFloat(r?.data?.variante_pct)
    return { variante_pct: Number.isFinite(n) ? String(n) : '' }
  })
  const variante = useFormulaireReglage({ variante_pct: variantePct }, {
    lire: lireVariante, poser: (v) => setVariantePct(v.variante_pct),
    noms: { variante_pct: '% de variation par défaut des variantes' },
  })
  const { recaler: recalerVariante } = variante

  // CCAT101 — lien profond `#prestations-ci` (depuis le catalogue stock) :
  // amène le bloc « Prestations C&I » à l'écran au montage.
  useEffect(() => {
    if (window.location.hash !== '#prestations-ci') return
    document.getElementById('prestations-ci')?.scrollIntoView?.()
  }, [])

  useEffect(() => {
    if (accesMontant !== 'visible') return undefined
    let vivant = true
    lireVariante()
      .then((lu) => {
        if (!vivant) return
        setVariantePct(lu.variante_pct)
        recalerVariante()
      })
      .catch(() => { /* silencieux : le champ reste vide, rien n'est cassé */ })
    return () => { vivant = false }
  }, [accesMontant, recalerVariante])

  const enregistrerVariantePct = () => variante.enregistrer(
    () => ventesApi.setVarianteConfig(variantePct))

  return (
    <>
      {/* Devis — échéancier, validité, pompage, numérotation */}
      <Card>
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="Devis" icon={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-muted-foreground">
            Conditions de paiement par marché : une liste de jalons (commande,
            livraison du matériel, mise en service, réception définitive…) dont
            les pourcentages totalisent 100 %. Les factures d'acompte suivent
            ces valeurs.
          </p>
          {MODES_ECHEANCIER.map(([mode, libelleMode]) => {
            const jalons = jalonsDe(mode)
            const somme = sommeJalons(jalons)
            return (
              <div key={mode} className="border-t border-border" data-testid={`echeancier-${mode}`}>
                {/* Un refus du serveur ouvre le marché qu'il nomme. */}
                <Pli titre={libelleMode} niveau="h4" signal={profileError}
                     ouvre={modeRefuse(mode)}
                     aEnregistrer={Boolean(formLu) && aChange(
                       jalonsDuMode(formLu.payment_terms?.[mode]), jalons)}
                     valeurs={jalons.map(j => `${NOMS_JALONS[j.jalon] ?? j.jalon} ${j.pct} %`).join(', ')}>
                <div className="grid grid-cols-1 gap-3 pb-3 sm:gap-1.5">
                {jalons.map((j, i) => (
                  <div key={i} className="sm:flex sm:items-end sm:gap-2">
                    <div className="flex min-w-0 max-w-full flex-col gap-1">
                      <Label className="text-[10.5px] font-normal text-muted-foreground">Jalon</Label>
                      <select aria-label={`Jalon ${i + 1} — ${libelleMode}`}
                              className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm"
                              value={j.jalon}
                              onChange={e => majJalon(mode, i, 'jalon', e.target.value)}>
                        {JALONS_SOCIETE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </div>
                    {/* Sur téléphone, le pourcentage et ses boutons tiennent sur une ligne. */}
                    <div className="mt-1 flex items-center gap-1 sm:mt-0">
                      <Input type="number" step="any" className="w-24"
                             aria-label={`Pourcentage ${i + 1} — ${libelleMode}`}
                             value={j.pct}
                             onChange={e => majJalon(mode, i, 'pct', e.target.value)} />
                      <span className="mr-1 text-sm text-muted-foreground" aria-hidden="true">%</span>
                    <Button type="button" variant="ghost" size="sm"
                            aria-label={`Monter le jalon ${i + 1} — ${libelleMode}`}
                            disabled={i === 0} onClick={() => deplacerJalon(mode, i, -1)}>↑</Button>
                    <Button type="button" variant="ghost" size="sm"
                            aria-label={`Descendre le jalon ${i + 1} — ${libelleMode}`}
                            disabled={i === jalons.length - 1}
                            onClick={() => deplacerJalon(mode, i, 1)}>↓</Button>
                    <Button type="button" variant="ghost" size="sm"
                            aria-label={`Retirer le jalon ${i + 1} — ${libelleMode}`}
                            disabled={jalons.length <= 1}
                            onClick={() => retirerJalon(mode, i)}>×</Button>
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="outline" size="sm"
                          aria-label={`Ajouter un jalon, ${libelleMode}`}
                          onClick={() => ajouterJalon(mode)}>
                    Ajouter un jalon
                  </Button>
                  <span className="text-xs text-muted-foreground"
                        data-testid={`echeancier-${mode}-somme`}>Total : {somme} %</span>
                </div>
                </div>
                </Pli>
                {jalons.length > 0 && somme !== 100 && (
                  <p role="alert" className="pb-3 text-xs text-destructive">
                    Les jalons de « {libelleMode} » doivent totaliser 100 % (total {somme} %).
                  </p>
                )}
              </div>
            )
          })}
          {erreurEcheancier && (
            <p role="alert" data-testid="echeancier-erreur-serveur"
               className="mb-2 text-xs text-destructive">{erreurEcheancier}</p>
          )}
          {/* WIR225/QG9 — % de variation par défaut des variantes de devis. */}
          <div className="pe-grid-2 mt-2.5">
            <ChampMontant label="% de variation par défaut des variantes"
                   champ="variante_pct" htmlFor="pe-variante-pct">
              <div className="flex items-center gap-2">
                <Input id="pe-variante-pct" type="number" step="any" min="0" max="100"
                       value={variantePct}
                       readOnly={!peutReglerVariante}
                       aria-readonly={!peutReglerVariante}
                       onChange={e => setVariantePct(e.target.value)} />
                {peutReglerVariante && variante.modifie && (
                  <Button type="button" size="sm" variant="outline"
                          loading={variante.enCours}
                          onClick={enregistrerVariantePct}>
                    Enregistrer
                  </Button>
                )}
                <EtatEnregistrement resultat={variante.resultat} />
              </div>
              <ChampsReglage formulaire={variante}><ErreurChamp champ="variante_pct" /></ChampsReglage>
              <p className="text-[11px] text-muted-foreground">
                Les trois variantes générées sont réduite (−p %), standard et
                augmentée (+p %). La modale de création part de cette valeur.
                {!peutReglerVariante
                  && ' Réservé au droit « Modifier les paramètres ».'}
              </p>
            </ChampMontant>
          </div>
          <div className="pe-grid-2 mt-2.5">
            <Field label="Validité du devis (jours)" htmlFor="pe-validity">
              <Input id="pe-validity" type="number" step="any" name="quote_validity_days"
                     value={form.quote_validity_days} onChange={set} />
            </Field>
          </div>
          <PompageAgricole form={form} set={set} setRepere={setRepere}
                           lu={formLu} profileError={profileError} />
          {accesMontant === 'reserve' && (
            <div id="prestations-ci" tabIndex={-1} className="mt-4 grid gap-2.5">
              <ChampMontant label="Prestations commerce et industrie" />
              <ChampMontant label="Contrôle interne du prix au kWc (commerce et industrie)" />
            </div>
          )}
          {accesMontant === 'visible' && (<>
          {/* CIQ106 — « Prestations C&I » : une ligne par prestation (fixe,
              par kWc, par panneau, source, date). Champ vide = « prix à
              renseigner », aucune valeur suggérée ; saisie libre step="any". */}
          <div id="prestations-ci" tabIndex={-1} className="mb-1 mt-4 text-xs font-semibold text-foreground">
            Prestations commerce et industrie
          </div>
          <p className="mb-2 text-[11px] text-muted-foreground">
            Prix d&apos;une prestation = fixe + par kWc × puissance + par panneau ×
            nombre de panneaux. Sur le devis du client, les 8 prestations forment
            une seule ligne « Installation clé en main » ; le détail reste sur le
            devis interne.
          </p>
          <p className="mb-2 text-[11px] text-muted-foreground">
            Forfaits HT des prestations commerciales et industrielles. Une
            prestation sans montant reste « prix à renseigner » sur le devis commerce et industrie
            (jamais le barème résidentiel) ; tout montant exige sa source.
          </p>
          <PrestationsCiTable forfaits={forfaitsCi} onChange={setForfaitCi}
                              lus={formLu ? formLu.forfaits_ci ?? {} : undefined}
                              profileError={profileError} />
          <BandePrixCi bande={bandeCi} lu={formLu} onChange={setBandeCi}
                       profileError={profileError} />
          </>)}
          {/* Q5 (fondateur, 20/08/2026) — délais commerciaux INDICATIFS.
              Ils étaient codés en dur dans les renderers PDF et rendus dans la
              boîte « Conditions », où ils se lisaient comme contractuels. Ils
              sont désormais édités ici, affichés hors des Conditions et suivis
              de « (indicatif) ». Champ VIDÉ ⇒ le délai n'apparaît sur aucun
              document — jamais un forfait déguisé en donnée société. */}
          <div className="pe-grid-2 mt-2.5">
            <Field label="Délai de visite technique" aide="Indicatif. Vide : non affiché."
                   htmlFor="pe-delai-visite">
              <Input id="pe-delai-visite" name="delai_visite_technique"
                     placeholder="48-72 h"
                     value={form.delai_visite_technique} onChange={set} />
            </Field>
            <Field label="Délai d’installation" aide="Indicatif. Vide : non affiché."
                   htmlFor="pe-delai-installation">
              <Input id="pe-delai-installation" name="delai_installation"
                     placeholder="7-14 jours ouvrés"
                     value={form.delai_installation} onChange={set} />
            </Field>
          </div>
          <NumerotationPieces form={form} lu={formLu} setPrefix={setPrefix}
                              setNumbering={setNumbering} numberingPreview={numberingPreview}
                              echec={echecs.numerotation} relire={relire.numerotation}
                              profileError={profileError} />
          <div className="mb-1 mt-4 text-xs font-semibold text-foreground">
            Commission commerciale
          </div>
          <p className="mb-2.5 text-[11.5px] text-muted-foreground">
            Désactivée par défaut. Calculée sur les devis signés, par
            commercial (responsable du lead, sinon créateur). Visible des
            seuls admins dans Rapports → Commissions commerciales.
          </p>
          {/* WR12/N99 — réglage sensible : édition réservée à l'admin. */}
          {!canManageSensitive ? (
            <p id="pe-commission-mode"
               className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11.5px] text-muted-foreground">
              Réservé à l'administrateur. Contactez un administrateur pour
              configurer la commission commerciale.
            </p>
          ) : (
          <div className="pe-grid-2">
            <Field label="Mode" htmlFor="pe-commission-mode">
              <Select value={form.commission_mode}
                      onValueChange={v => set({ target: { name: 'commission_mode', value: v } })}>
                <SelectTrigger id="pe-commission-mode"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="off">Désactivée</SelectItem>
                  <SelectItem value="pct_devis">% du HT des devis signés</SelectItem>
                  <SelectItem value="par_kwc">MAD par kWc installé</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label={form.commission_mode === 'par_kwc'
              ? 'Valeur (MAD/kWc)' : 'Valeur (%)'} htmlFor="pe-commission-val">
              <Input id="pe-commission-val" type="number" step="any"
                     name="commission_valeur" value={form.commission_valeur}
                     onChange={set}
                     aria-required={form.commission_mode !== 'off'}
                     aria-invalid={form.commission_mode !== 'off'
                       && (form.commission_valeur === '' || form.commission_valeur == null)}
                     disabled={form.commission_mode === 'off'} />
              {/* L788 — la valeur est obligatoire dès qu'un mode actif est choisi. */}
              {form.commission_mode !== 'off'
                && (form.commission_valeur === '' || form.commission_valeur == null) && (
                <p className="text-[11px] text-destructive">
                  La valeur de commission est obligatoire quand un mode est actif.
                </p>
              )}
            </Field>
          </div>
          )}

          {/* WR12/N105 — interrupteur maître DGI (export UBL local). Sensible :
              édition réservée à l'admin. OFF par défaut → capacité invisible. */}
          {canManageSensitive && (
            <>
              <div className="mb-1 mt-4 text-xs font-semibold text-foreground">
                Export DGI (facturation électronique)
              </div>
              <p className="mb-2 text-[11.5px] text-muted-foreground">
                Ajoute, sur vos factures, l’export au format électronique demandé par
                les impôts (UBL 2.1), avec un contrôle du fichier. Rien n’est transmis
                aux impôts. Désactivé : aucun bouton n’apparaît.
              </p>
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Switch name="dgi_export_actif"
                        checked={!!form.dgi_export_actif}
                        onCheckedChange={v => setForm(f => ({ ...f, dgi_export_actif: v }))} />
                Activer l'export DGI
              </label>
            </>
          )}
        </CardContent>
      </Card>

      {/* TVA / Taxes (réglage légal/comptable) */}
      <Card className="border-warning/40">
        <CardContent className="pt-4 sm:pt-5">
          <SectionTitle label="TVA / Taxes" icon={<><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/></>}/>
          <p className="mb-3.5 text-[11.5px] text-warning-text">
            ⚠ Réglage légal/comptable. Les valeurs par défaut (10 % panneaux,
            20 % standard) correspondent à la réforme marocaine. À vérifier
            avec votre comptable avant toute modification.
          </p>
          <div className="pe-grid-2">
            <Field label="Taux standard (%)" htmlFor="pe-tva-standard">
              <Input id="pe-tva-standard" type="number" step="any"
                     name="tva_standard" value={form.tva_standard} onChange={set} />
            </Field>
            <Field label="Taux panneaux PV (%)" htmlFor="pe-tva-panneaux">
              <Input id="pe-tva-panneaux" type="number" step="any"
                     name="tva_panneaux" value={form.tva_panneaux} onChange={set} />
            </Field>
          </div>
        </CardContent>
      </Card>
    </>
  )
}
