import { FormField } from '../../../../ui'
import { getField } from '../draftCore'
import { jumpToField } from '../jumpToField'
import { libelleChamp } from '../fieldLabels'
import { NON_COMPTE_PLAQUE } from '../../relances/appelGuidance'
import { enumOptions } from './enumOptions'
import ChampDecimal from './ChampDecimalFiche'
import TriStateSelect from './TriStateSelect'
import { onTriStateChange } from './triState'
import { CHOIX_OCCUPATION_JOUR } from '../reglesEnergie'

// CAD157 — une valeur de grandeur réellement saisie (0 compris : c'est une
// réponse, pas un silence ; `''`/null = rien de saisi).
const saisi = (valeur) => valeur !== '' && valeur !== null && valeur !== undefined

// L-FRONT lot 4 (contrat L-BACK, 24/08) — créneaux horaires par équipement.
// source-choix: crm.Lead.equip_chauffe_eau_creneau
const CRENEAU_CHAUFFE_EAU = { matin: 'Matin', soir: 'Soir', nuit: 'Nuit', journee: 'Journée' }
// source-choix: crm.Lead.equip_ve_creneau
const CRENEAU_VE = { nuit: 'Nuit', jour: 'Jour', soir: 'Soir' }
// Véhicule électrique : déjà là (sa recharge est déjà dans la facture) ou prévu.
// source-choix: crm.Lead.equip_ve_statut
const STATUT_VE = { possede: 'Véhicule déjà là', prevu: 'Véhicule seulement prévu' }
// L-FRONT lot 5 (contrat L-BACK2, 24/08) — mêmes 4 créneaux pour clim/piscine.
// source-choix: crm.Lead.equip_clim_creneau / crm.Lead.equip_piscine_creneau
const CRENEAU_JOUR = { matin: 'Matin', apres_midi: 'Après-midi', soir: 'Soir', journee: 'Toute la journée' }

// L4 (+ extension fondateur) — « Questionnaire d'appel » : TOUTES les
// questions à poser au téléphone pour composer le profil de consommation
// (apps/ventes/courbes_journalieres.py `_occupation`/`_equipements`). Le
// label EST le script d'appel — la question exacte à poser, mot pour mot.
// Occupation + équipements sont des champs à part entière ici ; les
// questions déjà portées par d'AUTRES champs du lead (raccordement mono/tri,
// factures kWh saisonnières) ne sont PAS dupliquées — un lien d'ancrage les
// pointe vers leur bloc existant (zéro second état pour la même donnée). Les
// champs de grandeur (kW/pièces/km) n'ont AUCUNE valeur préremplie : pas de
// source fiable pour un défaut chiffré (règle « zéro chiffre inventé ») — le
// commercial saisit la valeur réelle, ou laisse vide.
const AUTRES_QUESTIONS_APPEL = [
  { label: 'Raccordement : monophasé ou triphasé ?', section: 'energie', field: 'lf-raccordement' },
  { label: 'Facture mensuelle (MAD/mois)', section: 'energie', field: 'lf-facture-hiver' }, // T4-U1-020 — l'unité du champ rempli
  { label: "L'été est différent de l'hiver ?", section: 'energie', field: 'lf-facture-hiver' },
]

// CAD157 — sous chaque champ de PUISSANCE d'un équipement déclaré : « pas
// compté tant que la puissance manque ». La condition suit la règle de
// composition du serveur (`apps/ventes/courbes_journalieres.py::_equipements`
// — piscine : puissance de pompe ; clim : puissance OU nombre de pièces ;
// chauffe-eau : puissance), sans rien calculer ici ; le panneau d'appel, lui,
// lit le drapeau SERVI (`panneau_appel.equipements[].compte_dans_etude`).
// L5F-225 — `sansBloc` : les cinq questions principales sont dans la carte
// « Énergie » ; la section ne garde que les précisions qu'elles ouvrent.
export default function SectionEquipements({ state, setField, errors = {}, sansBloc = false }) {
  const v = (k) => getField(state, k) ?? ''
  const piscine = getField(state, 'equip_piscine')
  const ve = getField(state, 'equip_voiture_electrique')
  const clim = getField(state, 'equip_clim')
  return (
    <>
      {!sansBloc && (
        <div className="form-row">
          <FormField
            label="Y a-t-il quelqu'un à la maison en journée ?"
            htmlFor="lf-occupation-jour"
            error={errors.occupation_jour}
          >
            <select
              id="lf-occupation-jour"
              className={errors.occupation_jour ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.occupation_jour ? true : undefined}
              value={v('occupation_jour')}
              onChange={(e) => setField('occupation_jour', e.target.value)}
            >
              {enumOptions(CHOIX_OCCUPATION_JOUR)}
            </select>
          </FormField>
        </div>
      )}
      <div className="form-row">
        {!sansBloc && (
          <FormField label="Avez-vous une piscine ?" htmlFor="lf-equip-piscine" error={errors.equip_piscine}>
            <TriStateSelect
              id="lf-equip-piscine" value={piscine} invalid={!!errors.equip_piscine}
              onChange={onTriStateChange(setField, 'equip_piscine')}
            />
          </FormField>
        )}
        {piscine === true && (
          <FormField
            label="Puissance de la pompe de filtration (kW)"
            htmlFor="lf-equip-piscine-kw"
            error={errors.equip_piscine_pompe_kw}
            hint={saisi(v('equip_piscine_pompe_kw')) ? undefined : NON_COMPTE_PLAQUE}
          >
            <ChampDecimal
              id="lf-equip-piscine-kw" invalid={!!errors.equip_piscine_pompe_kw}
              placeholder="plaque signalétique du moteur"
              value={v('equip_piscine_pompe_kw')}
              onValue={(x) => setField('equip_piscine_pompe_kw', x)}
            />
          </FormField>
        )}
      </div>
      {/* L-FRONT lot 4 (contrat L-BACK, 24/08) — grandeur complémentaire pour
          estimation_conso : la puissance de pompe reste `equip_piscine_pompe_kw`
          (question script d'appel ci-dessus, seule kW retenue par le moteur —
          aucune clé « kw estimation » séparée n'existe côté serveur). */}
      {piscine === true && (
        <div className="form-row">
          <FormField
            label="Heures de filtration par jour" htmlFor="lf-equip-piscine-heures"
            error={errors.equip_piscine_heures_jour}
          >
            <ChampDecimal
              id="lf-equip-piscine-heures" placeholder="ex: 6"
              invalid={!!errors.equip_piscine_heures_jour}
              value={v('equip_piscine_heures_jour')}
              onValue={(x) => setField('equip_piscine_heures_jour', x)}
            />
          </FormField>
          <FormField
            label="Quand la pompe tourne-t-elle le plus ?" htmlFor="lf-equip-piscine-creneau"
            error={errors.equip_piscine_creneau}
          >
            <select
              id="lf-equip-piscine-creneau"
              className={errors.equip_piscine_creneau ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.equip_piscine_creneau ? true : undefined}
              value={v('equip_piscine_creneau')}
              onChange={(e) => setField('equip_piscine_creneau', e.target.value)}
            >
              {enumOptions(CRENEAU_JOUR)}
            </select>
          </FormField>
        </div>
      )}
      <div className="form-row">
        {!sansBloc && (
          <FormField
            label="Avez-vous ou prévoyez-vous un véhicule électrique ?"
            htmlFor="lf-equip-ve"
            error={errors.equip_voiture_electrique}
          >
            <TriStateSelect
              id="lf-equip-ve" value={ve} invalid={!!errors.equip_voiture_electrique}
              onChange={onTriStateChange(setField, 'equip_voiture_electrique')}
            />
          </FormField>
        )}
        {ve === true && (
          <FormField
            label={<>Combien de km par semaine avec ce véhicule ?<span className="req-auto"> *</span></>}
            htmlFor="lf-equip-ve-km"
            error={errors.equip_ve_km_semaine}
          >
            <ChampDecimal
              entier id="lf-equip-ve-km" placeholder="ex: 150" invalid={!!errors.equip_ve_km_semaine}
              value={v('equip_ve_km_semaine')}
              onValue={(x) => setField('equip_ve_km_semaine', x)}
            />
          </FormField>
        )}
      </div>
      {ve === true && (
        <div className="form-row">
          <FormField
            label="Puissance du chargeur/borne (kW)" htmlFor="lf-equip-ve-chargeur-kw"
            error={errors.equip_ve_chargeur_kw}
          >
            <ChampDecimal
              id="lf-equip-ve-chargeur-kw" placeholder="ex: 7.4"
              invalid={!!errors.equip_ve_chargeur_kw}
              value={v('equip_ve_chargeur_kw')}
              onValue={(x) => setField('equip_ve_chargeur_kw', x)}
            />
          </FormField>
          <FormField
            label="Quand rechargez-vous le plus souvent ?" htmlFor="lf-equip-ve-creneau"
            error={errors.equip_ve_creneau}
          >
            <select
              id="lf-equip-ve-creneau"
              className={errors.equip_ve_creneau ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.equip_ve_creneau ? true : undefined}
              value={v('equip_ve_creneau')}
              onChange={(e) => setField('equip_ve_creneau', e.target.value)}
            >
              {enumOptions(CRENEAU_VE)}
            </select>
          </FormField>
          <FormField
            label="Véhicule électrique — déjà là ou prévu ?" htmlFor="lf-equip-ve-statut"
            error={errors.equip_ve_statut}
          >
            <select
              id="lf-equip-ve-statut"
              className={errors.equip_ve_statut ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.equip_ve_statut ? true : undefined}
              value={v('equip_ve_statut')}
              onChange={(e) => setField('equip_ve_statut', e.target.value)}
            >
              <option value="">— (pas encore demandé)</option>
              {Object.entries(STATUT_VE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </FormField>
        </div>
      )}
      <div className="form-row">
        {!sansBloc && (
          <FormField label="Avez-vous la climatisation ?" htmlFor="lf-equip-clim" error={errors.equip_clim}>
            <TriStateSelect
              id="lf-equip-clim" value={clim} invalid={!!errors.equip_clim}
              onChange={onTriStateChange(setField, 'equip_clim')}
            />
          </FormField>
        )}
        {clim === true && (
          <FormField
            label="Combien de pièces/unités climatisées ?" htmlFor="lf-equip-clim-pieces"
            error={errors.equip_clim_pieces}
          >
            <ChampDecimal
              entier id="lf-equip-clim-pieces" placeholder="ex: 2"
              invalid={!!errors.equip_clim_pieces}
              value={v('equip_clim_pieces')}
              onValue={(x) => setField('equip_clim_pieces', x)}
            />
          </FormField>
        )}
      </div>
      {clim === true && (
        <div className="form-row">
          <FormField
            label="Puissance totale climatisation (kW)" htmlFor="lf-equip-clim-kw"
            error={errors.equip_clim_kw}
            hint={saisi(v('equip_clim_kw')) || saisi(v('equip_clim_pieces'))
              ? undefined : NON_COMPTE_PLAQUE}
          >
            <ChampDecimal
              id="lf-equip-clim-kw" placeholder="ex: 2.8" invalid={!!errors.equip_clim_kw}
              value={v('equip_clim_kw')}
              onValue={(x) => setField('equip_clim_kw', x)}
            />
          </FormField>
          <FormField
            label="Quand la clim tourne-t-elle le plus ?" htmlFor="lf-equip-clim-creneau"
            error={errors.equip_clim_creneau}
          >
            <select
              id="lf-equip-clim-creneau"
              className={errors.equip_clim_creneau ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.equip_clim_creneau ? true : undefined}
              value={v('equip_clim_creneau')}
              onChange={(e) => setField('equip_clim_creneau', e.target.value)}
            >
              {enumOptions(CRENEAU_JOUR)}
            </select>
          </FormField>
        </div>
      )}
      <div className="form-row">
        {!sansBloc && (
          <FormField
            label="Votre chauffe-eau est-il électrique ?" htmlFor="lf-equip-chauffe-eau"
            error={errors.equip_chauffe_eau_electrique}
          >
            <TriStateSelect
              id="lf-equip-chauffe-eau" value={getField(state, 'equip_chauffe_eau_electrique')}
              invalid={!!errors.equip_chauffe_eau_electrique}
              onChange={onTriStateChange(setField, 'equip_chauffe_eau_electrique')}
            />
          </FormField>
        )}
      </div>
      {getField(state, 'equip_chauffe_eau_electrique') === true && (
        <div className="form-row">
          <FormField
            label="Puissance chauffe-eau (kW)" htmlFor="lf-equip-chauffe-eau-kw"
            error={errors.equip_chauffe_eau_kw}
            hint={saisi(v('equip_chauffe_eau_kw')) ? undefined : NON_COMPTE_PLAQUE}
          >
            <ChampDecimal
              id="lf-equip-chauffe-eau-kw" placeholder="ex: 2.4"
              invalid={!!errors.equip_chauffe_eau_kw}
              value={v('equip_chauffe_eau_kw')}
              onValue={(x) => setField('equip_chauffe_eau_kw', x)}
            />
          </FormField>
          <FormField
            label="Créneau de chauffe principal" htmlFor="lf-equip-chauffe-eau-creneau"
            error={errors.equip_chauffe_eau_creneau}
          >
            <select
              id="lf-equip-chauffe-eau-creneau"
              className={errors.equip_chauffe_eau_creneau ? 'form-select is-invalid' : 'form-select'}
              aria-invalid={errors.equip_chauffe_eau_creneau ? true : undefined}
              value={v('equip_chauffe_eau_creneau')}
              onChange={(e) => setField('equip_chauffe_eau_creneau', e.target.value)}
            >
              {enumOptions(CRENEAU_CHAUFFE_EAU)}
            </select>
          </FormField>
        </div>
      )}
      <p className="gen-hint">
        <span className="req-auto">*</span> Km/semaine obligatoire pour chiffrer la recharge
        (aucun défaut : conversion ADEME 19,8 kWh/100 km). Sans grandeur réelle saisie, l&apos;
        équipement n&apos;ajuste pas la courbe de consommation.
      </p>
      {/* Autres questions du même appel, déjà portées par d'autres champs du
          lead — un lien saute au bloc existant plutôt que de le dupliquer
          (zéro second état pour la même donnée). */}
      <div className="lw-todo" role="group" aria-label="Autres questions du script d'appel">
        <span className="lw-todo-label">Aussi à demander (déjà ailleurs sur la fiche)</span>
        {AUTRES_QUESTIONS_APPEL.map((q) => (
          <button
            key={q.label}
            type="button"
            className="lw-todo-chip"
            onClick={() => jumpToField({ section: q.section, field: q.field })}
          >
            {q.field === 'lf-facture-hiver' && q.label.startsWith('Facture')
              ? libelleChamp('facture_hiver', getField(state, 'ete_differente')) : q.label}
          </button>
        ))}
      </div>
    </>
  )
}
