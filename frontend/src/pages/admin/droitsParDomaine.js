// Grille module × action (Feature D/RBAC). La SOURCE des codes est l'endpoint
// /roles/permissions-disponibles (models.ALL_PERMISSIONS) ; cette table ne sert
// qu'à GROUPER et ÉTIQUETER les codes connus. Tout code renvoyé par le backend
// mais absent d'ici est quand même rendu (groupe « Autres », libellé = code) —
// l'éditeur reste donc synchronisé avec le backend sans tableau en dur.
export const PERMISSION_GROUPS = [
  {
    label: 'Stock',
    codes: [
      { code: 'stock_voir',      label: 'Voir' },
      { code: 'stock_creer',     label: 'Créer' },
      { code: 'stock_modifier',  label: 'Modifier' },
      { code: 'stock_supprimer', label: 'Supprimer' },
      { code: 'stock_mouvement', label: 'Mouvements' },
      { code: 'stock_magasin',   label: 'Gérer le magasin' },
      { code: 'stock_export',    label: 'Exporter' },
    ],
  },
  {
    label: 'CRM (leads & clients)',
    codes: [
      { code: 'crm_voir',      label: 'Voir' },
      { code: 'crm_creer',     label: 'Créer' },
      { code: 'crm_modifier',  label: 'Modifier' },
      { code: 'crm_supprimer', label: 'Supprimer' },
      { code: 'crm_export',    label: 'Exporter' },
      { code: 'crm_reassign',  label: 'Réassigner' },
    ],
  },
  {
    label: 'Ventes (devis/factures/avoirs)',
    codes: [
      { code: 'ventes_voir',      label: 'Voir' },
      { code: 'ventes_creer',     label: 'Créer' },
      { code: 'ventes_modifier',  label: 'Modifier' },
      { code: 'ventes_supprimer', label: 'Supprimer' },
      { code: 'ventes_valider',   label: 'Valider' },
      { code: 'ventes_pdf',       label: 'Générer PDF' },
      { code: 'ventes_export',    label: 'Exporter' },
      { code: 'ventes_reassign',  label: 'Réassigner' },
      // ASEC9 / D-ASEC-1 — gestes d'argent (jamais Commercial terrain,
      // Technicien(s) ni Admin RH : refus serveur).
      { code: 'encaisser',        label: 'Encaisser (paiements, avoirs, abandon de solde)' },
    ],
  },
  {
    label: 'Chantiers / Installations',
    codes: [
      { code: 'installation_voir',    label: 'Voir' },
      { code: 'installation_gerer',   label: 'Gérer' },
      { code: 'intervention_gerer',   label: 'Interventions' },
      { code: 'installation_export',  label: 'Exporter' },
      { code: 'technicien_assign',    label: 'Assigner techniciens' },
    ],
  },
  {
    label: 'Après-vente (SAV)',
    codes: [
      { code: 'equipement_voir',  label: 'Voir équipements' },
      { code: 'equipement_gerer', label: 'Gérer équipements' },
      { code: 'sav_voir',         label: 'Voir tickets' },
      { code: 'sav_gerer',        label: 'Gérer tickets' },
      { code: 'sav_export',       label: 'Exporter' },
      { code: 'sav_reassign',     label: 'Réassigner' },
    ],
  },
  {
    label: 'Reporting',
    codes: [
      { code: 'reporting_voir',   label: 'Voir' },
      { code: 'reporting_export', label: 'Exporter' },
    ],
  },
  {
    label: 'Paramètres',
    codes: [
      { code: 'parametres_voir',     label: 'Voir' },
      { code: 'parametres_modifier', label: 'Modifier' },
      { code: 'modules_gerer', label: 'Activer ou couper un module' },
      { code: 'integrations_gerer', label: "Gérer les clés d'API et webhooks" },
      { code: 'dsr_traiter', label: 'Traiter les demandes loi 09-08' },
      { code: 'peut_reinitialiser_demo', label: 'Réinitialiser la démo' },
    ],
  },
  {
    label: 'Utilisateurs',
    codes: [
      { code: 'users_voir',  label: 'Voir' },
      { code: 'users_gerer', label: 'Gérer' },
    ],
  },
  {
    label: 'Rôles',
    codes: [
      { code: 'roles_gerer', label: 'Gérer les rôles' },
    ],
  },
  {
    label: 'Données sensibles',
    codes: [
      { code: 'prix_achat_voir', label: 'Voir prix d\'achat & marges' },
      // FG20 — groupe « Données sensibles » curé : PII client + marge calculée.
      { code: 'client_pii_voir', label: 'Voir les coordonnées client (tél/email/adresse/GPS)' },
      { code: 'marge_voir', label: 'Voir l\'indicateur de marge' },
      // D-ACAL-152 — tous les rôles sauf Technicien / Technicien responsable.
      { code: 'prix_vente_voir', label: 'Voir les prix de vente' },
    ],
  },
  {
    label: 'Journal d\'activité',
    codes: [
      { code: 'journal_activite_voir', label: 'Voir le journal' },
    ],
  },
  {
    // APOD1 — le serveur refuse (400) tout autre compte qu'un Directeur.
    label: 'Direction',
    codes: [
      { code: 'passe_outre_directeur', label: 'Passer outre un gel (octroyé par le Directeur seul)' },
    ],
  },
  {
    label: 'Visibilité des données',
    codes: [
      { code: 'records_scope_soi', label: 'Limiter à mes enregistrements (pas ceux de mes coéquipiers)' },
      { code: 'records_scope_equipe', label: 'Limiter à mon équipe' },
      { code: 'records_scope_sous_arbre', label: 'Limiter à mon sous-arbre' },
    ],
  },
  {
    // NTUX31 — permissions fines sur les vues sauvegardées et la corbeille
    // transverse (NTUX1/2/7), en plus du palier grossier hérité déjà en place.
    label: 'UX — vues & corbeille',
    codes: [
      { code: 'ux_vue_partager_equipe', label: "Partager une vue à l'équipe" },
      { code: 'ux_vue_definir_defaut_role', label: 'Définir une vue par défaut de rôle' },
      { code: 'ux_corbeille_consulter', label: 'Consulter la corbeille' },
      { code: 'ux_corbeille_restaurer', label: 'Restaurer depuis la corbeille' },
      { code: 'ux_edition_masse_executer', label: 'Exécuter une édition en masse' },
    ],
  },
  {
    // TCH130 — module personnel `taches` : la case que nomme l'aide d'activation
    // (« dans l'éditeur des rôles, coche « Tâches » », reference/textes.md §2.21).
    label: 'Tâches',
    codes: [
      { code: 'taches_voir', label: 'Tâches' },
    ],
  },
]

/* Ni un métier ni une page : la portée des données et le droit du Directeur. */
const HORS_DOMAINES = new Set(['Direction', 'Visibilité des données', 'Données sensibles'])

/* Domaines sans carte propre dans l'éditeur de rôles (rangés sous « Autres »),
   lus au premier mot du code. */
const AUTRES_DOMAINES = {
  achats: 'Achats', adminops: 'Administration', adsengine: 'Publicité', ao: "Appels d'offres",
  approuver: 'Approbations', assurances: 'Assurances', btp: 'Chantiers BTP', calepinage: 'Calepinage',
  catalogue: 'Catalogue', compta: 'Comptabilité', contrat: 'Contrats', cout: 'Qualité et sécurité',
  cpq: 'Règles de prix', datarooms: 'Espaces de documents', douane: 'Douane', emettre: 'Achats',
  fiabilite: 'Fiabilité', fpa: 'Budget', ged: 'Documents', juridique: 'Juridique', kb: "Base d'aide",
  litige: 'Litiges', localisation: 'Localisation', paie: 'Paie', projet: 'Projets',
  qhse: 'Qualité et sécurité', rh: 'Ressources humaines', salaires: 'Salaires', sav: 'SAV',
  scm: 'Approvisionnement', transport: 'Transport', valider: 'Achats', veille: "Appels d'offres",
  visites: 'Visites',
}
const LECTURE = /_(voir|view|consulter_tout)$/
const enListe = (noms) => (noms.length > 1
  ? `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms[0])

/** TR-23 — ce qu'ouvre un rôle, en une phrase tirée de ses droits réels. */
export function phraseDuRole(role) {
  const droits = new Set(role?.permissions ?? [])
  const domaines = new Map() // nom → vrai si le rôle n'y fait que lire
  const noter = (nom, code) => domaines.set(nom, LECTURE.test(code) && domaines.get(nom) !== false)
  for (const { label, codes } of PERMISSION_GROUPS) {
    for (const { code } of codes) {
      if (!droits.delete(code) || HORS_DOMAINES.has(label)) continue
      noter(label.replace(/ \(.*\)$/, ''), code)
    }
  }
  for (const code of droits) {
    const nom = AUTRES_DOMAINES[code.split('_')[0]]
    if (nom) noter(nom, code)
  }
  const agit = [...domaines].filter(([, lecture]) => !lecture).map(([nom]) => nom)
  const lit = [...domaines].filter(([, lecture]) => lecture).map(([nom]) => nom)
  const phrases = []
  if (agit.length) phrases.push(`Travaille dans : ${enListe(agit)}.`)
  if (lit.length) phrases.push(`Lit seulement : ${enListe(lit)}.`)
  return phrases.join(' ') || "N'ouvre aucune application pour le moment."
}

/** Le rôle proposé d'office : le moins de droits, mais au moins un. Jamais un
 *  rôle de portail (il sert aux personnes extérieures). */
export const rolePlusLimite = (roles) => roles
  .filter((r) => r.permissions?.length > 0 && !r.nom.startsWith('Portail'))
  .reduce((a, b) => (a && a.permissions.length <= b.permissions.length ? a : b), null)
