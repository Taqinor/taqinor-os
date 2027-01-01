import { useState } from 'react'
import { FormField, Input } from '../../../../ui'
import { factureAuMois, getField } from '../draftCore'
import { jumpToField } from '../jumpToField'
import fieldLabels from '../fieldLabels'
// CAD157 — les mentions « ce que le chiffre ne compte pas » : UNE source de
// texte (le script d'appel guidé), partagée par la fiche et le panneau.
import { NON_COMPTE_TRANCHE_ONEE } from '../../relances/appelGuidance'
import { ChampSite } from './SectionDivers'
import { enumOptions } from './enumOptions'
import SelectEnum from './SelectEnum'
import ChampDecimal from '../ChampDecimal'

// L5F-203 — équipements et pompage vivent dans leurs fichiers ; `SectionsPane`
// et les tests continuent de les importer d'ici.
export { default as SectionEquipements } from './SectionEquipements'
export { default as SectionPompage } from './SectionPompage'

// CAD150 — distributeur d'électricité (capté par le site, désormais éditable).
// Sans lui la courbe de consommation disparaît de la proposition (règle M10).
// Les libellés historiques restent choisissables pour relire une fiche ancienne.
// source-choix: crm.Lead.distributeur
const DISTRIBUTEURS = {
  srm_tanger: 'SRM Tanger-Tétouan-Al Hoceïma',
  srm_oriental: 'SRM de l’Oriental',
  srm_fes: 'SRM Fès-Meknès',
  srm_rabat: 'SRM Rabat-Salé-Kénitra',
  srm_beni_mellal: 'SRM Béni Mellal-Khénifra',
  srm_casablanca: 'SRM Casablanca-Settat',
  srm_marrakech: 'SRM Marrakech-Safi',
  srm_draa: 'SRM Drâa-Tafilalet',
  srm_souss: 'SRM Souss-Massa',
  srm_guelmim: 'SRM Guelmim-Oued Noun',
  srm_laayoune: 'SRM Laâyoune-Sakia El Hamra',
  srm_dakhla: 'SRM Dakhla-Oued Ed-Dahab',
  onee: 'ONEE (historique)',
  lydec: 'Lydec (historique)',
  redal: 'Redal (historique)',
  amendis: 'Amendis (historique)',
  autre: 'Autre (historique)',
}

// OFFGRID (ajout produit onduleur hors réseau, backend crm.Lead.Raccordement.
// AUCUN = 'aucun') — site jamais raccordé au réseau ONEE : dérive le devis en
// composition hors réseau (voir DevisGenerator.jsx, contrôle « Raccordement »).
const RACCORDEMENTS = {
  monophase: 'Monophasé', triphase: 'Triphasé', inconnu: 'Je ne sais pas',
  aucun: 'Non raccordé (site isolé)',
}

// LW11 — Profil énergétique : facture hiver/été (la saisie facture inline
// devient le champ normal — l'autosauvegarde rend le raccourci redondant,
// blueprint D3), ete_differente, conso, tranche, raccordement, 82-21.
// Le placeholder « ex: 650 » sur #lf-facture-hiver est un contrat e2e.
export default function SectionEnergie({ state, setField, errors = {} }) {
  const v = (k) => getField(state, k) ?? ''
  const eteDifferente = !!getField(state, 'ete_differente')
  const regularisation = !!getField(state, 'regularisation_8221')
  // ALEA53 — lead commercial / industriel : pas de blocs résidentiels ici.
  const pro = ['commercial', 'industriel'].includes(getField(state, 'type_installation'))
  // T4-U3-001 — l'étoile « requis devis auto » du Raccordement : la règle
  // SERVIE (`devis_auto.requis`), jamais une liste recopiée ici.
  const requisAuto = new Set((state?.server?.devis_auto?.requis ?? []).flat())
  // T4-U3-023 — la phase lue sur la plaque de la pompe conservée (`pompe_actuelle_phases` mono/tri), proposée pour
  // le Raccordement tant que la phase du site n'est pas dite.
  const phasePlaque = { mono: { valeur: 'monophase', libelle: 'Monophasé' }, tri: { valeur: 'triphase', libelle: 'Triphasé' } }[
    getField(state, 'pompe_actuelle_phases')] ?? null
  const phaseSiteDite = ['monophase', 'triphase', 'aucun'].includes(getField(state, 'raccordement'))
  // CAD158 — « elle couvre un mois ou deux mois ? » : sur deux mois, la
  // commerciale tape le montant de la FACTURE et c'est le montant MENSUEL
  // (÷ 2) qui part au serveur — et qui s'affiche, pour qu'elle voie ce qui
  // est enregistré. Rien n'est stocké sur la période (décision Q24).
  // Le choix vaut pour CE lead seulement : naviguer vers un autre lead le
  // remet à « 1 mois » (état keyé par `leadId`, sans effet de bord).
  const [saisiePeriode, setSaisiePeriode] = useState({ leadId: state.leadId, periodicite: 'mensuelle', montants: {} })
  const memeLead = saisiePeriode.leadId === state.leadId
  const periodicite = memeLead ? saisiePeriode.periodicite : 'mensuelle'
  const montantsFacture = memeLead ? saisiePeriode.montants : {}
  const setPeriodicite = (p) => setSaisiePeriode({ leadId: state.leadId, periodicite: p, montants: {} })
  const setMontantsFacture = (maj) => setSaisiePeriode((s) => ({
    leadId: state.leadId,
    periodicite: s.leadId === state.leadId ? s.periodicite : 'mensuelle',
    montants: maj(s.leadId === state.leadId ? s.montants : {}),
  }))
  const bimestrielle = periodicite === 'bimestrielle'
  const valeurFacture = (champ) => (bimestrielle ? (montantsFacture[champ] ?? '') : v(champ))
  const saisirFacture = (champ, brut) => {
    if (!bimestrielle) { setField(champ, brut); return }
    setMontantsFacture((m) => ({ ...m, [champ]: brut }))
    setField(champ, factureAuMois(brut, periodicite))
  }
  const indiceMensuel = (champ) => (bimestrielle && v(champ) !== ''
    ? `Enregistré au mois : ${v(champ)} MAD/mois`
    : undefined)
  return (
    <>
      <div className="form-row">
        <FormField
          label={bimestrielle
            ? `${eteDifferente ? 'Facture Hiver' : 'Facture'} — montant pour 2 mois (MAD)`
            : (eteDifferente ? 'Facture Hiver (MAD/mois)' : 'Facture mensuelle (MAD/mois)')}
          htmlFor="lf-facture-hiver"
          error={errors.facture_hiver}
          hint={indiceMensuel('facture_hiver')}
        >
          <ChampDecimal
            id="lf-facture-hiver" placeholder="ex: 650" invalid={!!errors.facture_hiver}
            value={valeurFacture('facture_hiver')} onValue={(x) => saisirFacture('facture_hiver', x)}
          />
        </FormField>
        <FormField label="La facture couvre" htmlFor="lf-facture-periode" error={errors.facture_periodicite}>
          <select
            id="lf-facture-periode" className="form-select" value={periodicite}
            onChange={(e) => setPeriodicite(e.target.value)}
          >
            <option value="mensuelle">1 mois</option>
            <option value="bimestrielle">2 mois (montant ramené au mois)</option>
          </select>
        </FormField>
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <label className="pdf-toggle">
            <input
              type="checkbox" checked={eteDifferente}
              onChange={(e) => setField('ete_differente', e.target.checked)}
            />
            <span>L&apos;été est différent de l&apos;hiver ?</span>
          </label>
        </div>
        {/* T4-U1-022 — l'hiver déclaré en kWh (sans facture) : le lead n'a AUCUN champ « conso d'été (kWh) » ; la fiche
            le dit au lieu d'offrir en silence un seul montant en MAD (décision fondateur : ajouter le champ ou non). */}
        {eteDifferente && v('facture_hiver') === '' && v('conso_mensuelle_kwh') !== '' && (
          <p className="gen-hint" data-testid="energie-ete-kwh-absent">
            La consommation d’été en kWh ne peut pas encore être saisie : seule une facture d’été en MAD peut l’être ici.
          </p>
        )}
        {eteDifferente && (
          <FormField
            label={bimestrielle ? 'Facture Été — montant pour 2 mois (MAD)' : 'Facture Été (MAD/mois)'}
            htmlFor="lf-facture-ete" error={errors.facture_ete} hint={indiceMensuel('facture_ete')}
          >
            <ChampDecimal
              id="lf-facture-ete" placeholder="ex: 420" invalid={!!errors.facture_ete}
              value={valeurFacture('facture_ete')} onValue={(x) => saisirFacture('facture_ete', x)}
            />
          </FormField>
        )}
      </div>
      <div className="form-row">
        <FormField label="Conso mensuelle (kWh)" htmlFor="lf-conso-mensuelle" error={errors.conso_mensuelle_kwh}>
          <ChampDecimal
            id="lf-conso-mensuelle" invalid={!!errors.conso_mensuelle_kwh}
            value={v('conso_mensuelle_kwh')} onValue={(x) => setField('conso_mensuelle_kwh', x)}
          />
        </FormField>
        {/* ALEA53 — un lead C&I n'a ni « tranche ONEE » (résidentiel : texte libre
            qu'aucun calcul ne lit) ni second « Raccordement » : la phase du site
            vit dans « Professionnel », ici un simple renvoi. */}
        {!pro && (
          <>
            {/* CAD157 — texte libre qu'AUCUN calcul ne lit : la fiche le dit. */}
            <FormField
              label="Tarif / tranche ONEE" htmlFor="lf-tranche-onee" error={errors.tranche_onee}
              hint={NON_COMPTE_TRANCHE_ONEE}
            >
              <Input
                id="lf-tranche-onee" invalid={!!errors.tranche_onee}
                value={v('tranche_onee')} onChange={(e) => setField('tranche_onee', e.target.value)}
              />
            </FormField>
            <FormField
              label={<>Raccordement{requisAuto.has('raccordement') && <span className="req-auto"> *</span>}</>}
              htmlFor="lf-raccordement" error={errors.raccordement}
            >
              <select
                id="lf-raccordement"
                className={errors.raccordement ? 'form-select is-invalid' : 'form-select'}
                aria-invalid={errors.raccordement ? true : undefined}
                value={v('raccordement')} onChange={(e) => setField('raccordement', e.target.value)}
              >
                {enumOptions(RACCORDEMENTS)}
              </select>
            </FormField>
            {/* T4-U3-023 — trois champs proches (Raccordement, Électricité sur place, Plaque : phases) : celui que
                le devis automatique COMPTE (groupe servi ['raccordement']) le dit ; la phase déjà lue sur la plaque
                de la pompe s'y reporte en un geste (le serveur, lui, ne lit que ce champ). */}
            {requisAuto.has('raccordement') && (
              <p className="gen-hint" data-testid="lf-raccordement-compte">
                Ce champ est la « Phase du site » que demande le devis automatique.
                {phasePlaque && !phaseSiteDite && (
                  <>
                    {' '}
                    <button type="button" className="link-button"
                      onClick={() => setField('raccordement', phasePlaque.valeur)}>
                      {`Reprendre « ${phasePlaque.libelle} » de la plaque de la pompe`}
                    </button>
                  </>
                )}
              </p>
            )}
          </>
        )}
        {pro && (
          <p className="gen-hint" data-renvois>
            Saisi ailleurs :{' '}
            <button
              type="button" className="link-button" data-renvoi="raccordement"
              onClick={() => jumpToField({ section: 'pro', field: fieldLabels.raccordement.inputId })}
            >
              Phase du site (monophasé / triphasé) — section « Professionnel »
            </button>
          </p>
        )}
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <label className="pdf-toggle">
            <input
              id="lf-regularisation-8221" data-field-anchor="lf-regularisation-8221"
              type="checkbox" checked={regularisation}
              onChange={(e) => setField('regularisation_8221', e.target.checked)}
            />
            <span>Installation existante à régulariser ? (82-21)</span>
          </label>
        </div>
      </div>
      {/* CAD150 — captés par le site, TOUJOURS éditables : « à confirmer »
          tant qu'une valeur du site n'a pas été reprise explicitement. */}
      <div className="form-row">
        <ChampSite
          state={state} champ="distributeur" label="Distributeur d'électricité" htmlFor="lf-distributeur"
          error={errors.distributeur}
          renderControl={() => (
            <select
              id="lf-distributeur"
              className={errors.distributeur ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.distributeur ? true : undefined}
              value={v('distributeur')} onChange={(e) => setField('distributeur', e.target.value)}
            >
              {enumOptions(DISTRIBUTEURS)}
            </select>
          )}
        />
        <ChampSite
          state={state} champ="bill_kwh" label="Consommation déclarée sur le site (kWh)" htmlFor="lf-bill-kwh"
          error={errors.bill_kwh}
          renderControl={() => (
            <ChampDecimal
              id="lf-bill-kwh" invalid={!!errors.bill_kwh}
              value={v('bill_kwh')} onValue={(x) => setField('bill_kwh', x)}
            />
          )}
        />
      </div>
    </>
  )
}
