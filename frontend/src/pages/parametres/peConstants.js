// Constantes & styles partagés de la page Paramètres (D1).
// Extraits tels quels de ParametresEntreprise.jsx lors de l'éclatement par
// onglet : aucune valeur, aucun libellé, aucun style ne change.
import { originFrom } from '../../api/origin'

// Défauts métier — miroir des valeurs codées en dur côté serveur. Affichés
// quand le profil n'a encore rien d'enregistré ; sauver = valeurs identiques.
export const DEFAULT_PAYMENT_TERMS = {
  residentiel: { acompte: 30, materiel: 60, solde: 10 },
  agricole: { acompte: 30, materiel: 60, solde: 10 },
  industriel: { acompte: 50, materiel: 40, solde: 10 },
}
// CIQ225 — échéancier société à N jalons (`CompanyProfile.payment_terms[mode]`
// = liste `[{jalon, pct}]`, ou l'ancienne forme `{acompte, materiel, solde}`
// toujours lue). Clés = `company_settings.LIBELLES_JALONS`.
// (clés de `company_settings.LIBELLES_JALONS`, validées par le serveur)
export const JALONS_SOCIETE = [
  ['acompte', 'Acompte'],
  ['materiel', 'Livraison du matériel'],
  ['solde', 'Solde'],
  ['commande', 'Commande'],
  ['livraison_materiel', 'Livraison du matériel (commerce et industrie)'],
  ['mise_en_service', 'Mise en service'],
  ['reception_definitive', 'Réception définitive'],
]
const JALONS_ANCIENNE_FORME = ['acompte', 'materiel', 'solde']

/** Jalons éditables d'un mode : liste `[{jalon, pct}]` (pct en texte saisi). */
export function jalonsDuMode(termes) {
  if (Array.isArray(termes)) {
    return termes.map(j => ({ ...j, pct: String(j?.pct ?? '') }))
  }
  if (termes && typeof termes === 'object') {
    return JALONS_ANCIENNE_FORME.map(k => ({ jalon: k, pct: String(termes[k] ?? '') }))
  }
  return []
}

/** Somme des pourcentages saisis d'un mode (arrondie au centième). */
export function sommeJalons(termes) {
  const total = jalonsDuMode(termes)
    .reduce((s, j) => s + (parseFloat(String(j.pct).replace(',', '.')) || 0), 0)
  return Math.round(total * 100) / 100
}

/** Charge utile d'un mode : liste → `[{jalon, pct:nombre}]` ; ancienne forme
 *  intacte (trois nombres) tant que le mode n'est pas passé en liste. */
export function payloadTermes(termes) {
  if (Array.isArray(termes)) {
    return termes.map(j => ({
      jalon: j.jalon,
      ...(j.libelle ? { libelle: j.libelle } : {}),
      pct: Number(String(j.pct).replace(',', '.')) || 0,
    }))
  }
  return {
    acompte: Number(termes?.acompte) || 0,
    materiel: Number(termes?.materiel) || 0,
    solde: Number(termes?.solde) || 0,
  }
}

export const DEFAULT_PREFIXES = { devis: 'DEV', facture: 'FAC', avoir: 'AVO', bon_commande: 'BC' }
// Numérotation par type (D3) : largeur de remplissage + période de
// réinitialisation. Défauts = comportement historique (4 chiffres, mensuel).
export const DEFAULT_NUMBERING = {
  devis: { padding: 4, reset: 'monthly' },
  facture: { padding: 4, reset: 'monthly' },
  avoir: { padding: 4, reset: 'monthly' },
  bon_commande: { padding: 4, reset: 'monthly' },
}
export const DOC_TYPES = [['devis', 'Devis'], ['facture', 'Facture'], ['avoir', 'Avoir'], ['bon_commande', 'Bon de commande']]
export const MODE_LABELS = { residentiel: 'Résidentiel', agricole: 'Agricole', industriel: 'Industriel / Commercial' }

// ── Familles d'onglets (VX35) ──────────────────────────────────────────────────
// Architecture d'information ≤ 2 niveaux (façon Stripe/Linear) : la sidebar
// verticale regroupe les onglets par domaine via le champ `group` ci-dessous.
// L'ORDRE de cette liste = l'ordre des sections dans la sidebar. D-PP-37 : la
// liste reste visible à gauche et aucune famille fourre-tout (pas d'« Avancé »).
export const SETTINGS_GROUPS = [
  { key: 'societe',   label: 'Société' },
  { key: 'devis',     label: 'Devis et prix' },
  { key: 'clients',   label: 'Clients et relances' },
  { key: 'chantiers', label: 'Chantiers et stock' },
  { key: 'messages',  label: 'Messages aux clients' },
  { key: 'equipe',    label: 'Équipe et droits' },
  { key: 'connexions', label: 'Applications et connexions' },
]

// ── Onglets de la page Paramètres (D1) ─────────────────────────────────────────
// Chaque réglage existant reste présent, simplement regroupé par domaine. Les
// clés (`key`) sont INCHANGÉES (VX35 : aucune renommée) ; seul le champ `group`
// est ajouté pour ranger chaque onglet dans une famille de `SETTINGS_GROUPS`.
export const TABS = [
  { key: 'onboarding', label: 'Prise en main',            group: 'societe' },
  { key: 'societe',    label: 'Société & identité',       group: 'societe' },
  { key: 'leads',      label: 'Leads',                    group: 'clients' },
  { key: 'clients',    label: 'Clients',                  group: 'clients' },
  { key: 'devis',      label: 'Devis & Factures',         group: 'devis' },
  { key: 'documents',  label: 'Modèles de documents',     group: 'devis' },
  { key: 'tarification', label: 'Tarification & ROI',     group: 'devis' },
  { key: 'stock',      label: 'Stock',                    group: 'chantiers' },
  { key: 'donnees',    label: 'Données',                  group: 'connexions' },
  { key: 'statuts',    label: 'Statuts',                  group: 'chantiers' },
  { key: 'monitoring', label: 'Supervision',              group: 'chantiers' },
  { key: 'checklists', label: 'Checklists',               group: 'chantiers' },
  { key: 'etapes_chantier', label: 'Étapes chantier',     group: 'chantiers' },
  { key: 'kits',       label: "Kits d'outillage",         group: 'chantiers' },
  { key: 'shotlist',   label: 'Documentation terrain',    group: 'chantiers' },
  { key: 'automatisations', label: 'Automatisations',     group: 'connexions' },
  { key: 'notifications', label: 'Notifications',         group: 'equipe' },
  { key: 'securite',   label: 'Sécurité & terrain',       group: 'chantiers' },
  { key: 'equipe',     label: 'Équipe & rôles',           group: 'equipe' },
  { key: 'messages',   label: 'Messages & relances',      group: 'messages' },
  { key: 'envois',     label: 'Ce que vos clients reçoivent', group: 'messages' },
  { key: 'email',      label: 'Email',                    group: 'messages' },
  { key: 'api',        label: 'API & Webhooks',           group: 'connexions' },
  { key: 'avance',     label: 'Calculs, chantiers et champs', group: 'chantiers' },
]

// N96 — onglet « Sécurité du compte » (double authentification 2FA, opt-in).
// Ajouté localement (sans modifier la liste partagée peConstants.TABS) pour
// rester dans le périmètre de l'écran.
const SECURITE_COMPTE_TAB = { key: 'securite_compte', label: 'Sécurité du compte', group: 'equipe' }
// N94 — onglet « Traductions » (surcharges d'interface par langue, sans code).
// Ajouté localement, même logique que l'onglet N96 (hors peConstants.TABS).
const TRADUCTIONS_TAB = { key: 'traductions', label: 'Traductions', group: 'societe' }
// NTI18N28 — rapport de couverture i18n (lecture seule), à côté de « Traductions ».
const I18N_COUVERTURE_TAB = { key: 'i18n_couverture', label: 'Couverture des traductions', group: 'societe' }
// XPLT23 — onglet « Confidentialité » (registre CNDP + demandes de personnes
// concernées). Ajouté localement, même logique que N96/N94.
const CONFIDENTIALITE_TAB = { key: 'confidentialite', label: 'Confidentialité', group: 'equipe' }
// ODX5 — onglet « Applications » (catalogue de modules ODX3, admin-gated).
// Ajouté localement, même logique que N96/N94/XPLT23.
const APPLICATIONS_TAB = { key: 'applications', label: 'Applications', group: 'connexions' }
// WIR66 — onglet « Référentiels » (taux de TVA / conditions de paiement /
// unités de mesure). Ajouté localement, même logique que N96/N94/XPLT23/ODX5.
const REFERENTIELS_TAB = { key: 'referentiels', label: 'Référentiels', group: 'devis' }
// Catalogue « Réalisations » (08/09/2026) — installations réelles + page
// publique, source de la preuve envoyée par la touche J4 du suivi après devis.
// Rangé dans « Devis et prix » : c'est un argument commercial, pas un réglage
// technique. Ajouté localement, même logique que N96/N94/XPLT23/ODX5/WIR66.
const REALISATIONS_TAB = { key: 'realisations', label: 'Réalisations', group: 'devis' }
// WIR157 — l'onglet « Rétention (Discuter) » (politique de rétention chat +
// historique des purges) est retiré (SOLMVP42, 2026-09-21) : `chat` est sorti
// du MVP solaire (Groupe SOLMVP), `chat.RetentionPolicy` n'existe plus.
// PACT117 — onglet « Modèles brandés » (core.BrandedTemplate FG393 : modèles
// PDF/email/WhatsApp + aperçu serveur). Ajouté localement, même logique que
// N96/N94/XPLT23/ODX5/WIR159/WIR66.
const MODELES_BRANDES_TAB = { key: 'modeles_brandes', label: 'Modèles brandés', group: 'messages' }
// PACT123 — onglet « Exports planifiés » (core.ScheduledExport FG383 : livraison
// récurrente SFTP/S3, distincte de l'export manuel de l'onglet « Données »).
const EXPORTS_PLANIFIES_TAB = { key: 'exports_planifies', label: 'Exports planifiés', group: 'connexions' }
// NTDMO27 — onglet « Démo & Onboarding » (mode présentation NTDMO10, reset
// démo NTDMO7). Ajouté localement, même logique que N96/N94/etc.
const DEMO_ONBOARDING_TAB = { key: 'demo_onboarding', label: 'Démo & Onboarding', group: 'societe' }

// Liste complète des onglets (partagés + ajouts ci-dessus) : ce que l'écran
// propose, valide dans `?onglet=` (CCAT101) et ce que la recherche couvre.
export const TOUS_LES_ONGLETS = [
  ...TABS, SECURITE_COMPTE_TAB, TRADUCTIONS_TAB, I18N_COUVERTURE_TAB,
  CONFIDENTIALITE_TAB, APPLICATIONS_TAB, REFERENTIELS_TAB, REALISATIONS_TAB,
  MODELES_BRANDES_TAB, EXPORTS_PLANIFIES_TAB, DEMO_ONBOARDING_TAB,
]

// ── Modèle de sauvegarde par onglet (VX151) ────────────────────────────────────
// Le bouton « Enregistrer » partagé n'existe que sur 4/24 onglets (ceux qui
// portent des champs du profil) ; les autres onglets sont des sections
// autonomes qui gèrent leur propre persistance. Sans repère préalable,
// l'utilisateur cherche un bouton de sauvegarde qui n'est pas là. Ce map
// annonce, AVANT toute édition, la convention de chaque onglet.
//   'form'    → bouton « Enregistrer » partagé, en bas de page.
//   'section' → la section porte ses propres boutons d'enregistrement.
//   'guide'   → onglet d'assistance, rien à enregistrer.
// Un onglet absent de ce map est traité comme 'section' (défaut sûr : on
// n'affirme jamais un bouton partagé qui n'existe pas).
export const SAVE_MODEL_BY_TAB = {
  onboarding: 'guide',
  societe: 'form',
  leads: 'form',
  devis: 'form',
  avance: 'form',
  envois: 'tout_de_suite',
}
export const SAVE_MODEL_HINTS = {
  form:    'Le bouton « Enregistrer » apparaît en bas de l’écran dès que vous modifiez un réglage.',
  section: 'Chaque bloc de cet écran s’enregistre à part, avec son propre bouton.',
  tout_de_suite: 'Un interrupteur s’enregistre dès que vous le touchez.',
  guide:   'Onglet d’assistance — aucun réglage à enregistrer ici.',
}
export function saveModelForTab(tab) {
  return SAVE_MODEL_BY_TAB[tab] || 'section'
}

// L790 — index de recherche : { tab, libellés/mots-clés }. Une saisie qui
// correspond à un mot-clé propose de sauter à l'onglet concerné. Liste
// volontairement large mais simple à maintenir (un onglet par entrée).
// TP-25 — famille « État du système » : les pages qu'on ne fait que LIRE (aucun
// enregistrement dedans), à leur adresse propre. `sections` : celles de la page
// Paramètres rangées dans la même famille.
// Accueil des Paramètres : l'écran ouvert sans `?onglet`, hors familles.
export const ONGLET_ACCUEIL = { key: 'accueil', label: 'Accueil des réglages' }
export const ETAT_SYSTEME = { key: 'etat_systeme', label: 'État du système', sections: ['i18n_couverture'] }
export const PAGES_CONSULTATION = [
  { to: '/parametres/sauvegardes', label: 'Sauvegardes', terms: ['sauvegardes', 'restauration'] },
  { to: '/parametres/limites-usage', label: 'Limites et usage', terms: ['limites', 'usage', 'consommation'] },
  { to: '/parametres/etat-dependances', label: 'État des dépendances', terms: ['dépendances', 'services externes'] },
  { to: '/parametres/sla', label: 'Délais de service', terms: ['délais de service', 'sla'] },
  { to: '/parametres/tiers-doublons', label: 'Doublons de tiers', terms: ['doublons', 'tiers en double'] },
  { to: '/parametres/pieces-jointes', label: 'Pièces jointes', terms: ['pièces jointes', 'fichiers joints'] },
  { to: '/parametres/ia', label: 'Diagnostic IA', terms: ['diagnostic ia', 'intelligence artificielle'] },
  { to: '/parametres/journal', label: 'Journal des changements', terms: ['journal des changements', 'qui a changé un réglage'] },
]

export const SETTINGS_SEARCH_INDEX = [
  ...PAGES_CONSULTATION.map(({ to, terms }) => ({ tab: to, terms })),
  { tab: 'onboarding', terms: ['prise en main', 'onboarding', 'guide', 'démarrage', 'checklist de configuration'] },
  { tab: 'societe', terms: ['nom', 'entreprise', 'adresse', 'email', 'téléphone', 'logo', 'signature', 'couleur', 'ice', 'if', 'identifiant fiscal', 'rc', 'registre de commerce', 'patente', 'cnss', 'rib', 'iban', 'banque', 'siret', 'tva intracommunautaire', 'instructions de paiement', 'conditions générales'],
    champs: {
      nom: '#pe-nom', adresse: '#pe-adresse', email: '#pe-email', 'téléphone': '#pe-telephone',
      couleur: '#pe-couleur-hex', ice: '#pe-ice', if: '#pe-if', 'identifiant fiscal': '#pe-if',
      rc: '#pe-rc', 'registre de commerce': '#pe-rc', patente: '#pe-patente', cnss: '#pe-cnss',
      rib: '#pe-rib', iban: '#pe-rib', banque: '#pe-banque', siret: '#pe-siret',
      'tva intracommunautaire': '#pe-tva-intra', 'instructions de paiement': '#pe-instructions-paiement',
      'conditions générales': '#pe-conditions-generales',
    } },
  { tab: 'leads', terms: ['responsable par défaut', 'installateur par défaut', 'parrainage', 'récompense', 'étiquettes', 'tags', 'motifs de perte', 'canaux', 'sources', 'couleur étiquette', "heure d'appel", "début des appels", "fin des appels", 'horaires', 'vendredi', 'ramadan', 'délai de premier contact'],
    champs: {
      'responsable par défaut': '#pe-resp-leads', 'installateur par défaut': '#pe-default-installer',
      parrainage: '#pe-referral-reward', 'récompense': '#pe-referral-reward',
      "heure d'appel": '#pe-appel-heure-debut', 'début des appels': '#pe-appel-heure-debut',
      'fin des appels': '#pe-appel-heure-fin', horaires: '#pe-appel-heure-debut',
      vendredi: '#pe-vendredi-pause-debut', ramadan: '#pe-ramadan-debut',
      'délai de premier contact': '#pe-lead-sla-hours',
    } },
  { tab: 'clients', terms: ['clients', 'champs personnalisés client'] },
  { tab: 'devis', terms: ['échéancier', 'acompte', 'matériel', 'solde', 'validité du devis', 'pompage', 'numérotation', 'préfixe', 'prochain numéro', 'commission', 'tva', 'taux standard', 'taux panneaux', 'taxes', 'délai de visite technique', "délai d'installation"],
    champs: {
      'validité du devis': '#pe-validity', pompage: '#pe-pump-hours', commission: '#pe-commission-mode',
      tva: '#pe-tva-standard', 'taux standard': '#pe-tva-standard', 'taux panneaux': '#pe-tva-panneaux',
      taxes: '#pe-tva-standard', 'délai de visite technique': '#pe-delai-visite',
      "délai d'installation": '#pe-delai-installation',
    } },
  { tab: 'documents', terms: ['modèles de documents', 'textes du devis'] },
  { tab: 'tarification', terms: ['barème onee', 'paliers', 'force motrice', 'agricole', 'surplus injecté', 'autoconsommation', 'pertes système', 'productible', 'pvgis', 'irradiation', 'roi', 'rentabilité'] },
  { tab: 'stock', terms: ['stock', 'catégories', 'fournisseurs', 'marques', 'seuil'] },
  { tab: 'realisations', terms: ['réalisations', 'installations réelles', 'chantier comparable', 'preuve', 'références clients', 'page publique', 'suivi de production'] },
  { tab: 'modeles_brandes', terms: ['modèles brandés', 'modèles pdf', 'modèles email', 'modèles whatsapp'] },
  { tab: 'statuts', terms: ['statuts', 'libellé', 'ordre'] },
  { tab: 'monitoring', terms: ['supervision', 'sous-performance', 'auto-ticket', 'sav'] },
  { tab: 'checklists', terms: ['checklist', 'modèles de checklist', 'étapes', 'capture série'] },
  { tab: 'etapes_chantier', terms: ['étapes chantier', 'étapes de chantier', 'avancement du chantier'] },
  { tab: 'kits', terms: ["kits d'outillage", 'outils'] },
  { tab: 'shotlist', terms: ['documentation terrain', 'shot list', 'photos', 'créneaux'] },
  { tab: 'donnees', terms: ['données', 'export', 'sauvegarde', "sessions d'inventaire", 'explosion de kit', 'nomenclature', 'fiches techniques'] },
  { tab: 'automatisations', terms: ['automatisations', 'approbations'] },
  { tab: 'notifications', terms: ['notifications', 'jours fériés', 'calendrier ouvré', 'annonces', 'règles de routage', 'alertes', 'gabarits whatsapp'],
    champs: { 'jours fériés': '[aria-label="Date du jour férié"]', 'calendrier ouvré': '[aria-label="Date du jour férié"]' } },
  { tab: 'securite', terms: ['sécurité', 'consignes', 'dépassement', 'services swappables', 'ocr', 'transcription'] },
  { tab: 'securite_compte', terms: ['mot de passe', 'double authentification', '2FA', 'sécurité du compte', 'connexion'],
    champs: { 'mot de passe': '[aria-label="Mot de passe actuel"]' } },
  { tab: 'equipe', terms: ['équipe', 'rôles', 'utilisateurs', 'départements', 'fonctions', 'organisation'] },
  { tab: 'confidentialite', terms: ['confidentialité', 'CNDP', 'données personnelles', 'registre des traitements', 'consentement', 'demandes de personnes'] },
  { tab: 'messages', terms: ['relances des impayés', 'niveaux de relance', 'message', 'whatsapp', 'darija', 'rappel'],
    champs: { 'niveaux de relance': '[id^="pe-niv-jours-"]' } },
  { tab: 'envois', terms: ['ce que vos clients reçoivent', 'envois automatiques', "relance d'une facture impayée", "rappel avant la date limite", 'rappel de rendez-vous', 'messages automatiques aux clients'] },
  { tab: 'email', terms: ['email', 'texte des relances de facture', "compte d'envoi", 'capture entrante'] },
  { tab: 'api', terms: ['api', 'webhooks', "clés d'api"] },
  { tab: 'referentiels', terms: ['cadences de relance commerciale', 'relances des leads', 'référentiels', 'taux de tva', 'conditions de paiement', 'unités de mesure'],
    champs: { 'cadences de relance commerciale': '[id^="cre-lib-"]', 'relances des leads': '[id^="cre-lib-"]' } },
  { tab: 'traductions', terms: ['traductions', 'libellés par langue', 'textes des écrans', 'arabe', 'anglais'],
    champs: { traductions: '[aria-label="Rechercher une traduction"]' } },
  { tab: 'i18n_couverture', terms: ['couverture i18n', 'couverture des traductions', 'textes non traduits'] },
  { tab: 'applications', terms: ['applications', 'modules', 'activer un module'],
    champs: { applications: '[aria-label="Rechercher une application"]' } },
  { tab: 'exports_planifies', terms: ['exports planifiés', 'export automatique', 'SFTP', 'S3'] },
  { tab: 'demo_onboarding', terms: ['démo', 'mode présentation', 'réinitialiser la démo', 'onboarding'] },
  { tab: 'avance', terms: ['avancé', 'hypothèses roi', 'tarif onee', 'rendement', 'logique de devis', 'prix cible', 'remise', "types d'intervention", 'champs personnalisés', 'journal des modifications', "journal d'audit", 'seuil régime', '82-21', 'longueur du mot de passe', 'mot de passe : règles de sécurité', 'verrouillage', 'heure de départ du dépôt'],
    champs: {
      'tarif onee': '#pe-onee', rendement: '#pe-productible', 'prix cible': '#pe-prix-cible',
      remise: '#pe-remise-max', 'longueur du mot de passe': '#pe-pw-min',
      'mot de passe : règles de sécurité': '#pe-pw-min', "journal d'audit": '#pe-audit-retention',
      verrouillage: '#pe-lockout-n', 'heure de départ du dépôt': '#pe-heure-depart-depot',
    } },
]

// VX35 — regroupe une liste d'onglets par famille, dans l'ordre de
// SETTINGS_GROUPS. Un onglet sans `group` (ou avec un group inconnu) tombe dans
// « Société » — ainsi aucun onglet ne disparaît jamais de la sidebar. Renvoie
// uniquement les familles non vides, chacune avec ses onglets.
export function groupTabs(tabs) {
  const fallback = 'societe'
  const known = new Set(SETTINGS_GROUPS.map(g => g.key))
  return SETTINGS_GROUPS
    .map(g => ({
      ...g,
      tabs: tabs.filter(t => (known.has(t.group) ? t.group : fallback) === g.key),
    }))
    .filter(g => g.tabs.length > 0)
}

// TP-18 — minuscules, sans accents ni ponctuation, précédé d'une espace : un
// mot se cherche depuis son début (« ICE » ne trouve pas « services »).
const motsNus = (texte) => ` ${String(texte || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim()}`

// Cherche les onglets dont au moins un mot-clé correspond (≥ 2 car). `champ` :
// sélecteur du champ à viser, quand le mot trouvé en désigne un.
export function searchSettings(query) {
  const requete = motsNus(query)
  const q = requete.trim()
  if (q.length < 2) return []
  return SETTINGS_SEARCH_INDEX
    .map(({ tab, terms, champs }) => {
      const hits = terms.filter(t => motsNus(t).includes(requete))
      if (!hits.length) return null
      const vises = [...new Set(hits.map(h => champs?.[h]).filter(Boolean))]
      return { tab, hits, champs: vises, champ: vises[0] }
    })
    .filter(Boolean)
}

export const ACCEPTED   = ['image/png', 'image/jpeg', 'image/webp']
export const MAX_MB     = 2
// Var d'env VIDE = même origine (prod derrière nginx) — surtout ne jamais
// construire new URL('') : c'est ce qui tuait toute la page en production.
export const MEDIA_BASE = originFrom(import.meta.env.VITE_API_URL)
export const mediaUrl   = (url) => {
  if (!url) return null
  if (MEDIA_BASE) {
    // Dev local : les URLs présignées MinIO utilisent l'hôte Docker interne
    return url
      .replace(/^https?:\/\/minio(:\d+)?/, `${MEDIA_BASE.replace(/:\d+$/, '')}:9000`)
      .replace(/^\//, `${MEDIA_BASE}/`)
  }
  // Sans VITE_API_URL : jamais d'hôte Docker interne (la CSP img-src ne connaît
  // que l'origine publique MinIO, http://localhost:9000 par défaut). On réécrit
  // l'hôte `minio` vers l'hôte de la page, port 9000 ; chemin et query présignée
  // restent intacts. Les chemins relatifs sont gardés tels quels.
  if (typeof window !== 'undefined' && window.location) {
    return url.replace(
      /^https?:\/\/minio(:\d+)?/,
      `${window.location.protocol}//${window.location.hostname}:9000`,
    )
  }
  return url
}

// ── AGR108 (Groupe AGR, 02/10/2026) — réglages société du POMPAGE ──────────
// Trois champs nullable SANS défaut (AGR107) : un champ vide reste vide à
// l'écran et part `null` au serveur — jamais un chiffre de repli. L'indication
// sourcée est AFFICHÉE à côté du champ, jamais pré-remplie.
export const REGLAGES_POMPAGE = [
  {
    champ: 'agricole_part_debit_forage_pct',
    libelle: 'Part du débit déclaré du forage utilisable (%)',
    indication: 'Indication : 80 à 90 % du débit de l’essai (Water Mission, 2021). Jamais appliquée si le champ est vide.',
  },
  {
    champ: 'agricole_marge_cable_descente_m',
    libelle: 'Marge du câble de descente (m)',
    indication: 'Longueur ajoutée à la profondeur de calage de la pompe.',
  },
  {
    champ: 'agricole_salissure_supp_pct',
    libelle: 'Supplément de salissure (%)',
    indication: 'Indication : 5 % ou 10 % selon le site (COMPASS). Optionnel.',
  },
]

/** Valeur numérique saisie → chaîne envoyée telle quelle (virgule → point),
 *  ou `null` quand le champ est vide. Jamais arrondie, jamais remplacée. */
export function nombreOuNull(valeur) {
  if (valeur === null || valeur === undefined) return null
  const texte = String(valeur).trim().replace(',', '.')
  return texte === '' ? null : texte
}

/** Profil serveur → état du formulaire (vide = '' ; aucun défaut). */
export function formReglagesPompage(profile = {}) {
  return Object.fromEntries(REGLAGES_POMPAGE.map(({ champ }) => [
    champ, profile?.[champ] ?? '',
  ]))
}

/** État du formulaire → corps du PATCH (vide = null). */
export function payloadReglagesPompage(form = {}) {
  return Object.fromEntries(REGLAGES_POMPAGE.map(({ champ }) => [
    champ, nombreOuNull(form?.[champ]),
  ]))
}

// ── AGR209 (Groupe AGR, 02/10/2026) — REPÈRES énergie agricole ─────────────
// `CompanyProfile.reperes_energie_agricole` (AGR208, contrat partagé
// `ventes/contract_samples/economie_pompage.json`) : chaque repère porte
// {valeur, source, releve_le}. Une INDICATION datée montrée à côté du champ du
// générateur — seulement si elle a une source ; le prix retenu est celui
// DÉCLARÉ par le client (Q17, D-AGR-5). Aucun défaut, aucun repli numérique.
export const REPERES_ENERGIE = [
  { cle: 'butane_12kg_detail', libelle: 'Bouteille butane 12 kg — prix de détail (DH)', interne: false },
  { cle: 'butane_12kg_non_subventionne', libelle: 'Bouteille butane 12 kg — coût non subventionné (DH)', interne: true },
  { cle: 'gasoil_litre', libelle: 'Gasoil — prix du litre (DH)', interne: false },
]

/** Profil serveur → état éditable des repères (vide = '' ; aucun défaut). */
export function formReperes(profile = {}) {
  const reperes = profile?.reperes_energie_agricole || {}
  return Object.fromEntries(REPERES_ENERGIE.map(({ cle }) => {
    const r = reperes[cle] || {}
    return [cle, {
      valeur: r.valeur ?? '',
      source: r.source ?? '',
      releve_le: r.releve_le ?? '',
    }]
  }))
}

/** Valeur d'un repère → nombre (jamais arrondi), `null` si vide ; un texte
 *  illisible part tel quel pour que le serveur le refuse en le NOMMANT. */
function valeurRepere(valeur) {
  const texte = nombreOuNull(valeur)
  if (texte === null) return null
  const n = Number(texte)
  return Number.isFinite(n) ? n : texte
}

/** État éditable → corps `reperes_energie_agricole` du PATCH. */
export function payloadReperes(reperes = {}) {
  return Object.fromEntries(REPERES_ENERGIE.map(({ cle }) => {
    const r = reperes?.[cle] || {}
    return [cle, {
      valeur: valeurRepere(r.valeur),
      source: String(r.source ?? '').trim(),
      releve_le: r.releve_le ? r.releve_le : null,
    }]
  }))
}

// ── AGR607 (Groupe AGR, 02/10/2026) — écart de recette pompage toléré (%) ──
// Réglage société SANS défaut (AGR606) : vide = « écart affiché sans
// verdict » ; une valeur tapée part telle quelle (jamais arrondie).
export const CHAMP_ECART_RECETTE = 'recette_pompage_ecart_max_pct'

/** Message d'erreur serveur (400 DRF `{champ: [msg]}`) d'UN champ, ou ''. */
export function erreurDuChamp(erreur, champ) {
  if (!erreur || typeof erreur !== 'object' || Array.isArray(erreur)) return ''
  const valeur = erreur[champ]
  if (valeur == null) return ''
  return (Array.isArray(valeur) ? valeur : [valeur])
    .map(m => (typeof m === 'string' ? m : JSON.stringify(m))).join(' ')
}

/** Ancienneté d'un relevé en jours entiers (aucun seuil), ou `null`. */
export function joursDepuisReleve(releveLe, aujourdhui = new Date()) {
  if (!releveLe) return null
  const t = Date.parse(`${releveLe}T00:00:00`)
  if (!Number.isFinite(t)) return null
  const debut = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(),
    aujourdhui.getDate()).getTime()
  return Math.max(0, Math.round((debut - t) / 86400000))
}

// APAR16 — n'envoie que les clés dont la valeur (déjà coercée) diffère de
// l'état chargé, plus l'horodatage du verrou optimiste. Comparaison par
// valeur JSON (objets imbriqués : jalons, numérotation, repères…).
export function diffProfilePayload(base, next, updatedAt) {
  const diff = {}
  for (const k of Object.keys(next)) {
    if (JSON.stringify(next[k]) !== JSON.stringify(base?.[k])) diff[k] = next[k]
  }
  if (updatedAt !== undefined) diff.updated_at = updatedAt
  return diff
}

/* CIQ106 — prestations C&I réglables (CIQ105, `CompanyProfile.forfaits_ci`).
   Chaque ligne : fixe HT, par kWc HT, par panneau HT, source (obligatoire dès
   qu'un montant est saisi), date. Vide = « prix à renseigner » : AUCUNE valeur
   suggérée ni pré-remplie, jamais le barème résidentiel. */
// source-choix: parametres.serializers_company.FORFAITS_CI_PRESTATIONS
export const PRESTATIONS_CI = [
  ['etudes_ingenierie', 'Études et ingénierie'],
  ['pose_structure', 'Pose de la structure'],
  ['pose_modules', 'Pose des modules'],
  ['raccordement_ac', 'Raccordement AC'],
  ['mise_en_service', 'Mise en service'],
  ['dossier_raccordement', 'Dossier de raccordement'],
  ['levage_acces', 'Levage et accès'],
  ['transport_ci', 'Transport commerce et industrie'],
]
export const MONTANTS_FORFAIT_CI = [
  ['fixe_ht', 'Fixe HT'],
  ['par_kwc_ht', 'Par kWc HT'],
  ['par_panneau_ht', 'Par panneau HT'],
]

export const _rempli = (v) => v !== null && v !== undefined && String(v).trim() !== ''
/** Un montant saisi sans source : l'erreur s'affiche sous le champ Source. */
export const sourceManquante = (entree, montants) => !!entree
  && montants.some(([k]) => _rempli(entree[k])) && !_rempli(entree.source)
export const MSG_SOURCE = 'Source obligatoire (devis fournisseur, offre écrite…) : jamais un montant sans source.'

/** CCAT102 — résumé de l'état ENREGISTRÉ des prestations C&I, lu sur
 *  `GET stock/produits/pret-devis-ci/` (postes `forfait:*`). `null` tant que
 *  la réponse manque. `absents` = forfait pas réglé ; `sansArticle` = forfait
 *  réglé mais aucun article Stock du même rôle (donc absent du devis). */
export function resumePrestationsCi(postes) {
  if (!Array.isArray(postes)) return null
  const forfaits = postes.filter((p) => p?.groupe === 'prestation')
  if (forfaits.length === 0) return null
  const absents = forfaits.filter((p) => p.statut === 'absent').length
  const sansArticle = forfaits.filter((p) => p.statut === 'a_completer').length
  const parties = []
  if (absents > 0) {
    parties.push(`${absents} prestation${absents > 1 ? 's' : ''} sur ${forfaits.length} à régler`)
  }
  if (sansArticle > 0) parties.push(`${sansArticle} sans article au catalogue`)
  return {
    sansArticle: new Set(forfaits.filter((p) => p.statut === 'a_completer').map((p) => p.cle)),
    texte: parties.length ? parties.join(' · ') : `${forfaits.length} prestations réglées`,
  }
}
