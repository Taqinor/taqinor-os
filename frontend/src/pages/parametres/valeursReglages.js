import { nomPersonne } from './nomPersonne'

// TP-26 — le libellé court et la valeur actuelle des réglages que la recherche
// désigne par leur champ. La valeur vient de ce que la page a DÉJÀ chargé
// (formulaire, responsables, niveaux) : aucune lecture de plus. Un champ absent
// d'ici (mot de passe, zones de recherche…) n'affiche jamais de valeur.
const COMMISSIONS = { off: 'Désactivée', pct_devis: '% du HT des devis signés', par_kwc: 'MAD par kWc installé' }

const vide = (v) => v === null || v === undefined || String(v).trim() === ''
const texte = (cle) => ({ form }) => form[cle]
const avec = (cle, unite) => ({ form }) => (vide(form[cle]) ? '' : `${form[cle]} ${unite}`)
const date = (cle) => ({ form }) => String(form[cle] || '').split('-').reverse().join('/')
// Une personne choisie dont la liste n'est pas là : on ne dit rien (`null`).
const personne = (cle) => ({ form, assignables }) => {
  if (vide(form[cle])) return ''
  return nomPersonne(assignables.find((u) => String(u.id) === String(form[cle]))) || null
}

// [libellé, lecture, droit] — `droit` : 'montant' ou 'admin' (réglage d'argent).
const REGLAGES = {
  '#pe-nom': ['Nom de l’entreprise', texte('nom')],
  '#pe-adresse': ['Adresse', texte('adresse')],
  '#pe-email': ['Email', texte('email')],
  '#pe-telephone': ['Téléphone', texte('telephone')],
  '#pe-couleur-hex': ['Couleur principale', texte('couleur_principale')],
  '#pe-ice': ['ICE', texte('ice')],
  '#pe-if': ['IF (Identifiant Fiscal)', texte('identifiant_fiscal')],
  '#pe-rc': ['RC (Registre de Commerce)', texte('rc')],
  '#pe-patente': ['Patente / Taxe professionnelle', texte('patente')],
  '#pe-cnss': ['CNSS', texte('cnss')],
  '#pe-rib': ['RIB / IBAN', texte('rib')],
  '#pe-banque': ['Banque', texte('banque')],
  '#pe-siret': ['SIRET', texte('siret')],
  '#pe-tva-intra': ['N° TVA intracommunautaire', texte('tva_intra')],
  '#pe-instructions-paiement': ['Instructions de paiement', texte('instructions_paiement')],
  '#pe-conditions-generales': ['Conditions générales', texte('conditions_generales')],
  '#pe-resp-leads': ['Responsable des nouveaux leads', personne('responsable_defaut_leads')],
  '#pe-default-installer': ['Installateur des nouveaux chantiers', personne('default_installer')],
  '#pe-referral-reward': ['Récompense de parrainage (DH)', texte('referral_reward'), 'admin'],
  '#pe-appel-heure-debut': ['Début des appels', texte('appel_heure_debut')],
  '#pe-appel-heure-fin': ['Fin des appels', texte('appel_heure_fin')],
  '#pe-vendredi-pause-debut': ['Vendredi : début de pause', texte('vendredi_pause_debut')],
  '#pe-ramadan-debut': ['Ramadan : début', date('ramadan_debut')],
  '#pe-lead-sla-hours': ['Délai de premier contact', avec('lead_sla_hours', 'h')],
  '#pe-validity': ['Validité du devis', avec('quote_validity_days', 'jours')],
  '#pe-pump-hours': ['Heures de pompage par défaut', avec('agricole_pump_hours', 'h par jour')],
  '#pe-commission-mode': ['Commission commerciale', ({ form }) => COMMISSIONS[form.commission_mode], 'admin'],
  '#pe-tva-standard': ['Taux standard (%)', avec('tva_standard', '%')],
  '#pe-tva-panneaux': ['Taux panneaux PV (%)', avec('tva_panneaux', '%')],
  '#pe-delai-visite': ['Délai de visite technique', texte('delai_visite_technique')],
  '#pe-delai-installation': ['Délai d’installation', texte('delai_installation')],
  '#pe-onee': ['Tarif ONEE moyen (MAD/kWh)', texte('onee_tarif_kwh')],
  '#pe-productible': ['Productible (kWh/kWc)', texte('productible_kwh_kwc')],
  '#pe-prix-cible': ['Prix cible par kWc (MAD)', texte('prix_cible_kwc_defaut'), 'admin'],
  '#pe-remise-max': ['Limite de remise conseillée (%)', avec('remise_max_pct', '%'), 'montant'],
  '#pe-pw-min': ['Longueur minimale du mot de passe', texte('password_min_length')],
  '#pe-audit-retention': ['Conservation du journal (jours)', texte('audit_retention_days')],
  '#pe-lockout-n': ['Échecs avant verrouillage', texte('lockout_max_attempts')],
  '#pe-heure-depart-depot': ['Heure de départ du dépôt', texte('heure_depart_depot')],
  '[id^="pe-niv-jours-"]': ['Niveaux de relance des impayés',
    // Aucun niveau chargé (vide ou lecture en échec) : on ne dit rien.
    ({ niveaux }) => (niveaux.length ? niveaux.map((n) => `${n.delai_jours} j`).join(', ') : null)],
}

export const estUnReglage = (champ) => Boolean(REGLAGES[champ])

/** `{ libelle, valeur }` — `valeur` : le texte à montrer, ou `null` (se taire).
 *  `acces` : `{ montant, admin }`, chacun 'visible' | 'reserve' | 'absent'. */
export function lireReglage(champ, donnees, acces) {
  const [libelle, lire, droit] = REGLAGES[champ]
  if (droit && acces[droit] !== 'visible') {
    return { libelle, valeur: acces[droit] === 'reserve' ? 'réservé' : null }
  }
  const brut = lire(donnees)
  if (brut === null) return { libelle, valeur: null }
  // Une heure se lit sans ses secondes (« 09:00 »).
  const lisible = String(brut).replace(/^(\d\d:\d\d):00$/, '$1')
  return { libelle, valeur: vide(brut) ? 'non renseigné' : lisible }
}
