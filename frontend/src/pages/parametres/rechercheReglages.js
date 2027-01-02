// TP-18 / TP-26 — la recherche des réglages : chaque réglage, ses mots de tous
// les jours, et l'endroit exact où l'ouvrir.
//
// Une section : { tab, mots, reglages }.
//   `mots`     : ce qui ouvre la section sans viser un champ.
//   `reglages` : [endroit, nom à l'écran, autres mots (séparés par des virgules)].
//                `endroit` = un sélecteur, ou `bloc('Titre du bloc')`.
// Une page à adresse propre porte son adresse en `tab`, son nom en `nom`.
// Les gardes : `rechercheReglages.test.js` (40 recherches, et chaque endroit
// existe bien dans les écrans).
import { idBloc, sansAccents } from './ancres'
import { TOUS_LES_ONGLETS, PRESTATIONS_CI, DOC_TYPES } from './peConstants'

const bloc = (titre) => `#${idBloc(titre)}`
const libre = (aria) => `[aria-label="${aria}"]`

// TP-25 — les pages qu'on ne fait que LIRE (famille « État du système »).
export const PAGES_CONSULTATION = [
  { to: '/parametres/sauvegardes', label: 'Sauvegardes', mots: 'sauvegardes, restauration, backup, copie de sécurité' },
  { to: '/parametres/limites-usage', label: 'Limites et usage', mots: 'limites, usage, consommation, quota, stockage' },
  { to: '/parametres/etat-dependances', label: 'État des dépendances', mots: 'dépendances, services externes, panne' },
  { to: '/parametres/sla', label: 'Délais de service', mots: 'délais de service, sla, disponibilité' },
  { to: '/parametres/tiers-doublons', label: 'Doublons de tiers', mots: 'doublons, tiers en double, client en double, fusionner' },
  { to: '/parametres/pieces-jointes', label: 'Pièces jointes', mots: 'pièces jointes, fichiers joints' },
  { to: '/parametres/ia', label: 'Diagnostic IA', mots: 'diagnostic ia, intelligence artificielle, assistant' },
  { to: '/parametres/journal', label: 'Journal des changements', mots: 'journal des changements, qui a changé un réglage, historique, qui a modifié' },
]

// Les autres pages de réglages, hors du menu de gauche : la recherche y mène
// avec les droits de leur entrée au menu de l'application (`etatSysteme.js`).
// `pourTous` : la page de la personne connectée, sans droit particulier.
export const PAGES_REGLAGES = [
  { to: '/parametres/achats', label: 'Achats', mots: 'achats, commandes fournisseur, paiement fournisseur, procure-to-pay', reglages: [
    ['#ap-ras-tva-actif', 'Retenue à la source sur la TVA (RAS-TVA)', 'ras tva, retenue à la source'],
    ['#ap-tol-prix-pct', 'Écart de prix toléré (%)', 'tolérance, rapprochement facture fournisseur'],
    ['#ap-tol-qte-pct', 'Écart de quantité toléré (%)', 'tolérance, quantité livrée'],
    ['#ap-bloquer-conformite', 'Bloquer le paiement si conformité expirée', 'conformité fournisseur'],
    ['#ap-budget-departement', 'Contrôle du budget par département', 'budget'],
    ['#ap-sod-stricte', 'Séparation des tâches', 'approuver sa propre demande'],
    ['#ap-plafond-notes-frais-actif', 'Alerte de la direction sur une note de frais', 'notes de frais, remboursement'],
  ] },
  { to: '/parametres/gammes', label: 'Gammes & marques', mots: 'gammes, marque préférée, onduleur, panneaux, batterie, structure, câble, accessoires, essentielle, premium', reglages: [
    ['#gm-deux-gammes', 'Offre à deux gammes', 'deux devis, essentielle, premium'],
  ] },
  { to: '/parametres/plans-commission', label: 'Plans de commission', mots: 'commission des commerciaux, prime, palier de commission, rémunération, objectif de vente' },
  { to: '/parametres/playbooks', label: 'Playbooks', mots: 'playbook, tâches par étape, méthode de vente' },
  { to: '/parametres/alertes-kpi', label: 'Alertes KPI', mots: 'alertes kpi, seuil d’alerte, indicateur, objectif' },
  { to: '/parametres/corbeille', label: 'Corbeille', mots: 'corbeille, supprimé, restaurer, récupérer, effacé' },
  { to: '/parametres/export', label: 'Export & sauvegarde', mots: 'export, import, exporter les clients, excel, csv, télécharger mes données, sauvegarde, importer' },
  { to: '/parametres/export-reversibilite', label: 'Export de réversibilité', mots: 'réversibilité, tout exporter, quitter le logiciel' },
  { to: '/parametres/messages-accueil', label: 'Messages d’accueil', mots: 'message d’accueil, bonjour, mot pour un employé' },
  { to: '/parametres/objets-personnalises', label: 'Objets personnalisés', mots: 'objets personnalisés, nouvel objet' },
  { to: '/parametres/vues', label: 'Vues sauvegardées', mots: 'vues sauvegardées, filtres enregistrés' },
  { to: '/parametres/ux', label: 'Affichage et vues', mots: 'affichage, ux, interface', reglages: [
    ['#ux-max-vues', 'Nombre maximum de vues par personne', 'vues personnelles'],
    ['#ux-max-favoris', 'Nombre maximum de favoris par personne', 'favoris'],
    ['#ux-undo', 'Durée du bandeau « annuler »', 'annuler une action'],
  ] },
  { to: '/parametres/fiabilite-reglages', label: 'Réglages fiabilité', mots: 'fiabilité, alerte de maintenance, alerte de quota' },
  { to: '/parametres/maintenance', label: 'Fenêtre de maintenance', mots: 'maintenance, arrêt prévu, interruption' },
  { to: '/parametres/historique-statut', label: 'Historique des statuts', mots: 'historique des statuts, pannes passées' },
  { to: '/parametres/notifications', label: 'Mes notifications', mots: 'mes notifications, mes alertes, ne plus recevoir, silence, son', pourTous: true },
  { to: '/mes-appareils', label: 'Mes appareils', mots: 'appareils, téléphone perdu, session, déconnexion, me déconnecter, déconnecter un appareil', pourTous: true },
  { to: '/admin/users', label: 'Utilisateurs', mots: 'utilisateurs, créer un compte, ajouter un utilisateur, nouvel employé, inviter, collaborateur, désactiver un compte, supprimer un utilisateur, réinitialiser le mot de passe' },
  { to: '/admin/roles', label: 'Rôles', mots: 'rôles, droits, permissions, accès, autorisations' },
  { to: '/admin/securite-identite', label: 'Sécurité & identité', mots: 'sécurité, identité, sso, connexion unique' },
  { to: '/admin/gouvernance-acces', label: 'Gouvernance des accès', mots: 'revue des accès, droits, qui a accès' },
]

const enPage = ({ to, label, mots, reglages }) => ({ tab: to, nom: label, mots, reglages })

export const SETTINGS_SEARCH_INDEX = [
  { tab: 'onboarding', mots: 'prise en main, onboarding, guide, démarrage, checklist de configuration' },
  { tab: 'societe', mots: 'entreprise, société, informations légales, mentions légales, en-tête, pied de page', reglages: [
    ['#pe-nom', 'Nom de l’entreprise', 'nom de la société, raison sociale'],
    ['#pe-adresse', 'Adresse', 'siège, ville, adresse postale'],
    ['#pe-email', 'Email', 'e-mail, mail, courriel'],
    ['#pe-telephone', 'Téléphone', 'numéro de téléphone, gsm, portable'],
    ['#pe-logo', 'Logo de l’entreprise', 'logo, image'],
    [bloc('Signature électronique'), 'Signature électronique', 'signature, cachet, tampon'],
    ['#pe-couleur-hex', 'Couleur principale', 'couleur, charte, apparence pdf'],
    ['#pe-rib', 'RIB / IBAN', 'rib, iban, compte bancaire, virement, coordonnées bancaires'],
    ['#pe-banque', 'Banque', 'nom de la banque'],
    ['#pe-ice', 'ICE', 'identifiant commun de l’entreprise, mentions légales'],
    ['#pe-if', 'IF (Identifiant Fiscal)', 'if, identifiant fiscal'],
    ['#pe-rc', 'RC (Registre de Commerce)', 'rc, registre de commerce'],
    ['#pe-patente', 'Patente / Taxe professionnelle', 'tp'],
    ['#pe-cnss', 'CNSS', 'sécurité sociale'],
    ['#pe-capital_social', 'Capital social', 'capital'],
    ['#pe-forme_juridique', 'Forme juridique', 'sarl, sa, statut juridique'],
    ['#pe-siret', 'SIRET', ''],
    ['#pe-tva-intra', 'N° TVA intracommunautaire', 'numéro de tva'],
    ['#pe-instructions-paiement', 'Instructions de paiement', 'comment payer, mode de paiement'],
    ['#pe-conditions-generales', 'Conditions générales', 'cgv, conditions de vente, mentions'],
  ] },
  { tab: 'leads', mots: 'leads, prospects', reglages: [
    ['#pe-resp-leads', 'Responsable des nouveaux leads', 'responsable par défaut, commercial par défaut, attribution'],
    ['#pe-resp-leads-pro', 'Responsable des leads commerciaux et industriels', 'attribution'],
    ['#pe-default-installer', 'Installateur des nouveaux chantiers', 'installateur par défaut, technicien par défaut'],
    ['#pe-referral-reward', 'Récompense de parrainage (DH)', 'parrainage, récompense, apporteur'],
    ['#pe-lead-sla-hours', 'Délai de premier contact', 'délai de premier contact, temps de réponse, sla'],
    ['#pe-premier-contact-objectif', 'Objectif de premier contact', 'objectif, minutes'],
    ['#pe-message-heure-debut', 'Début des messages', 'heure des messages, heure d’envoi whatsapp'],
    ['#pe-appel-heure-debut', 'Début des appels', 'heure d’appel, horaires, heures de contact'],
    ['#pe-appel-heure-fin', 'Fin des appels', 'heure d’appel, horaires'],
    ['#pe-vendredi-pause-debut', 'Vendredi : début de pause', 'vendredi, prière, pause, horaires'],
    ['#pe-vendredi-pause-fin', 'Vendredi : fin de pause', 'vendredi, pause'],
    ['#pe-ramadan-debut', 'Ramadan : début', 'ramadan, horaires du ramadan'],
    ['#pe-ramadan-fin', 'Ramadan : fin', 'ramadan'],
    ['#pe-ramadan-appel-debut', 'Ramadan : début des appels', 'heures d’appel du ramadan'],
    ['#pe-ramadan-appel-fin', 'Ramadan : fin des appels', 'heures d’appel du ramadan'],
    ['#pe-round-robin-plafond', 'Plafond de leads par commercial', 'plafond de leads ouverts, répartition automatique, affectation, round-robin, nombre maximum de leads'],
    [bloc('CRM — Étiquettes & motifs'), 'Étiquettes et motifs de perte', 'étiquettes, tags, motif de perte, lead perdu, couleur d’étiquette'],
    [bloc('CRM — Canaux / sources'), 'Canaux et sources', 'canaux, sources, origine des leads, provenance, facebook, instagram, google'],
  ] },
  { tab: 'clients', mots: 'clients, fiche client', reglages: [
    [bloc('Champs personnalisés des fiches clients'), 'Champs des fiches clients', 'champs personnalisés client, ajouter un champ client'],
  ] },
  { tab: 'devis', mots: 'devis, factures, export dgi', reglages: [
    [bloc('Devis'), 'Échéancier de paiement', 'échéancier, acompte, avance, solde, jalons, conditions de paiement du devis, pourcentage à la commande'],
    ['#pe-validity', 'Validité du devis', 'validité, durée du devis, expiration du devis, date limite'],
    ['#pe-variante-pct', 'Variation des variantes', 'variantes de devis'],
    [bloc('Numérotation des pièces'), 'Numérotation des pièces', 'numérotation, préfixe, numéro de devis, numéro de facture, prochain numéro, référence'],
    ['#pe-tva-standard', 'Taux standard de TVA', 'tva, taxes, taux de tva, 20 %'],
    ['#pe-tva-panneaux', 'Taux de TVA des panneaux', 'tva panneaux, taux panneaux pv, 10 %'],
    ['#pe-delai-visite', 'Délai de visite technique', 'visite technique'],
    ['#pe-delai-installation', 'Délai d’installation', 'délai de pose, délai de livraison'],
    ['#pe-commission-mode', 'Commission commerciale', 'commission, prime du commercial, mode de commission'],
    ['#pe-pump-hours', 'Heures de pompage par défaut', 'pompage, ensoleillement inconnu, heures de repli par jour, irradiation du site indisponible, agricole'],
    ['#pe-agricole_part_debit_forage_pct', 'Part du débit du forage', 'forage, débit, pompage'],
    ['#pe-agricole_marge_cable_descente_m', 'Marge du câble de descente', 'câble de pompe, pompage'],
    ['#pe-agricole_salissure_supp_pct', 'Supplément de salissure', 'poussière, pompage'],
    ['#pe-repere-butane_12kg_detail-valeur', 'Prix de la bouteille de butane', 'butane, gaz'],
    ['#pe-repere-gasoil_litre-valeur', 'Prix du litre de gasoil', 'gasoil, diesel, carburant'],
    ['#prestations-ci', 'Prestations commerce et industrie', 'études et ingénierie, pose, raccordement, transport, prix au kwc, industriel'],
    ['#pe-bande-ci-min_ht', 'Bande de prix au kWc (commerce et industrie)', 'contrôle du prix, prix au kwc, source et date de la bande de prix'],
    // Un bloc replié par prestation et par pièce : la recherche l'ouvre.
    ...PRESTATIONS_CI.map(([cle, libelle]) => [
      `#pe-ci-${cle}-fixe_ht`, `Forfait : ${libelle}`, 'forfait commerce et industrie']),
    ...DOC_TYPES.map(([cle, libelle]) => [
      `#pe-prefixe-${cle}`, `Préfixe : ${libelle}`, 'largeur du numéro, réinitialisation']),
  ] },
  { tab: 'documents', mots: 'modèles de documents, textes du devis', reglages: [
    [bloc('Conditions générales du devis'), 'Conditions générales du devis', 'cgv, conditions de vente, texte du devis'],
    [bloc('Garanties'), 'Garanties (texte du devis)', 'garantie'],
    [bloc('Validité de l’offre'), 'Validité de l’offre (texte)', 'texte de validité'],
    [bloc('Signature & acceptation'), 'Signature et acceptation (texte)', 'bon pour accord, lu et approuvé, tampon d’acceptation'],
  ] },
  { tab: 'tarification', mots: 'tarification, roi, rentabilité, retour sur investissement', reglages: [
    [bloc('Barème ONEE résidentiel (TTC)'), 'Barème ONEE résidentiel', 'onee, tarif électricité, prix du kwh, paliers, tranches, lydec, redal'],
    [bloc('Force motrice / agricole'), 'Tarif force motrice et agricole', 'agricole, force motrice'],
    [bloc('Surplus injecté'), 'Surplus injecté', 'injection, revente, rachat, net-metering'],
    [bloc('Hypothèses de rentabilité'), 'Autoconsommation et pertes', 'autoconsommation, pertes système, rendement d’onduleur'],
    [bloc('Productible & irradiation (PVGIS)'), 'Productible et irradiation (PVGIS)', 'productible, pvgis, ensoleillement, inclinaison, azimut, orientation'],
    [bloc('Tranches horaires et leurs tarifs'), 'Tranches horaires', 'heures de pointe, heures creuses, moyenne tension'],
    ['#tarif-redevance_compteur_mad_mois', 'Redevance du compteur', 'compteur, abonnement'],
    ['#tarif-indexation_tarif_pct_an', 'Hausse annuelle du tarif', 'indexation, augmentation de l’électricité, inflation'],
    ['#tarif-taux_imposition_pct', 'Fiscalité et amortissement', 'impôt, amortissement, is'],
    ['#tarif-fda-taux_pct', 'Aide agricole (FDA)', 'fda, subvention, aide, pompage'],
  ] },
  { tab: 'stock', mots: 'stock, entrepôt', reglages: [
    [bloc('Stock — Capacités'), 'Capacités du stock', 'lots, numéros de série, colisage, scan'],
    [bloc('Stock — Marques'), 'Marques', 'marque'],
    [bloc('Stock — Nomenclatures de code-barres'), 'Codes-barres', 'code-barres, étiquette, gs1'],
  ] },
  { tab: 'realisations', mots: 'réalisations, installations réelles, chantier comparable, preuve, références clients, page publique, photos de chantier' },
  { tab: 'modeles_brandes', mots: 'modèles brandés, modèles pdf, modèles email, modèles whatsapp' },
  { tab: 'statuts', mots: 'statuts, libellé d’un statut, renommer un statut, statut du chantier, statut sav' },
  { tab: 'monitoring', mots: 'supervision, monitoring, sav', reglages: [
    ['#underperf-threshold', 'Seuil de sous-performance', 'sous-performance, production faible, ticket automatique'],
  ] },
  { tab: 'checklists', mots: 'checklist, modèles de checklist, étapes à cocher, liste de contrôle' },
  { tab: 'etapes_chantier', mots: 'étapes de chantier, avancement du chantier' },
  { tab: 'kits', mots: 'kits d’outillage, outils, outillage, matériel du technicien' },
  { tab: 'shotlist', mots: 'documentation terrain, shot list, photos à prendre, photo de chantier' },
  { tab: 'donnees', mots: 'données', reglages: [
    [bloc('Sessions d’inventaire'), 'Sessions d’inventaire', 'inventaire, comptage'],
    [bloc('Contenu d’un kit'), 'Contenu d’un kit', 'kit, nomenclature, explosion de kit, versions du kit'],
    [bloc('Fiches techniques'), 'Fiches techniques', 'fiche technique, datasheet'],
    [bloc('Remplacer un produit dans les kits'), 'Remplacer un produit dans les kits', 'remplacement de composant, nomenclature'],
    [bloc('Export & sauvegarde'), 'Export et sauvegarde', 'export, sauvegarde'],
  ] },
  { tab: 'automatisations', mots: 'automatisations, règles automatiques', reglages: [
    [bloc('Approbations en attente'), 'Approbations en attente', 'approbations, valider'],
    [bloc('Webhooks entrants'), 'Webhooks entrants', 'webhook'],
  ] },
  { tab: 'notifications', mots: 'notifications, alertes, réglages de départ par rôle', reglages: [
    [bloc('Qui reçoit quoi'), 'Qui reçoit quoi', 'notifications, alertes, destinataires, règles de routage, qui est prévenu'],
    [libre('Date du jour férié'), 'Jours fériés', 'jours fériés, calendrier ouvré, aïd, jour chômé, congés, vacances'],
    [libre('Heures par jour'), 'Heures de travail par jour', 'horaires de travail, jours ouvrés, semaine, samedi, dimanche, week-end'],
    ['#annonce-titre', 'Annonces internes', 'annonce, message à l’équipe'],
    [bloc('Modèles de messages WhatsApp'), 'Modèles WhatsApp des notifications', 'gabarits whatsapp'],
  ] },
  { tab: 'securite', mots: 'sécurité du chantier, terrain', reglages: [
    [bloc('Consignes de sécurité'), 'Consignes de sécurité', 'consignes, epi, casque'],
    [bloc('Services optionnels'), 'Services optionnels (lecture de photo, mémos vocaux)', 'ocr, transcription, ia, lecture automatique'],
  ] },
  { tab: 'securite_compte', mots: 'sécurité du compte, connexion', reglages: [
    ['#mdp-actuel', 'Mot de passe', 'changer mon mot de passe, mdp'],
    [bloc('Double vérification'), 'Double vérification', '2fa, double authentification, double facteur, code à 6 chiffres'],
    [bloc('Mes appareils'), 'Mes appareils', 'appareils connectés, sessions ouvertes'],
  ] },
  { tab: 'equipe', mots: 'équipe, rôles, utilisateurs, employés, départements, fonctions, organisation, organigramme, équipe terrain, équipe commerciale, techniciens' },
  { tab: 'confidentialite', mots: 'confidentialité, données personnelles, vie privée', reglages: [
    [bloc('Registre des traitements (CNDP)'), 'Registre des traitements (CNDP)', 'cndp, 09-08, rgpd'],
    [bloc('Demandes de personnes concernées'), 'Demandes de personnes', 'droit d’accès, effacer un client, supprimer un client, anonymiser'],
    [bloc('Registre de consentement'), 'Consentements', 'consentement, stop'],
  ] },
  { tab: 'messages', mots: 'messages, rappel', reglages: [
    ['[id^="pe-niv-jours-"]', 'Niveaux de relance des impayés', 'niveaux de relance, relances des impayés, facture impayée, facture en retard, jours de retard'],
    [bloc('Messages WhatsApp'), 'Messages WhatsApp', 'whatsapp, message whatsapp, darija, texte du message, sms'],
    ['#pe-msg-fr-devis_unique', 'Message WhatsApp d’un devis', 'envoyer un devis'],
    ['#pe-msg-fr-facture', 'Message WhatsApp d’une facture', 'envoyer une facture'],
    ['#pe-msg-fr-rappel_rdv', 'Message de rappel de rendez-vous', 'rappel, rendez-vous'],
  ] },
  { tab: 'envois', mots: 'ce que vos clients reçoivent, envois automatiques, messages automatiques aux clients, arrêter les messages, bloquer les emails clients', reglages: [
    [libre('Envoyer : Relance d\'une facture impayée'), 'Relance automatique des factures impayées', 'couper les relances'],
    [libre('Envoyer : Rappel d\'un rendez-vous'), 'Rappel de rendez-vous au client', 'rappel, rendez-vous'],
    ['#pe-envois-delai', 'Rappel avant la date limite d’une facture', 'rappel, échéance, avant la date limite'],
  ] },
  { tab: 'email', mots: 'email', reglages: [
    ['#pe-email-sujet-relance', 'Texte des relances de facture', 'facture impayée, email de relance'],
    ['#pe-email-sujet-devis', 'Email d’envoi d’un devis', 'texte de l’email du devis'],
    ['#pe-email-sujet-facture', 'Email d’envoi d’une facture', 'texte de l’email de la facture'],
    [bloc('Compte d\'envoi email'), 'Compte d’envoi', 'smtp, expéditeur, adresse d’envoi, sendgrid'],
    [bloc('Capture des emails entrants'), 'Emails reçus', 'capture entrante, boîte de réception, imap'],
  ] },
  { tab: 'api', mots: 'api, intégrations, connexion à un autre logiciel', reglages: [
    [bloc('Clés d\'API'), 'Clés d’API', 'clé api, jeton'],
    [bloc('Webhooks'), 'Webhooks', 'webhook'],
  ] },
  { tab: 'referentiels', mots: 'référentiels', reglages: [
    ['[id^="cre-lib-"]', 'Cadences de relance commerciale', 'cadences de relance commerciale, relances des leads, relancer un client, relancer un prospect, suivi commercial, étapes de relance'],
    [bloc('Taux de TVA'), 'Liste des taux de TVA', 'tva, taux de tva'],
    [bloc('Conditions de paiement'), 'Conditions de paiement', 'délai de paiement, 30 jours, échéance'],
    [bloc('Unités de mesure'), 'Unités de mesure', 'unité, mètre, pièce'],
  ] },
  { tab: 'traductions', mots: 'langue, arabe, anglais, français', reglages: [
    [libre('Rechercher une traduction'), 'Traductions', 'traduction, libellés par langue, textes des écrans, changer un mot'],
  ] },
  { tab: 'i18n_couverture', mots: 'couverture i18n, couverture des traductions, textes non traduits' },
  { tab: 'applications', mots: 'modules, activer un module, fonctions', reglages: [
    [libre('Rechercher une application'), 'Applications', 'application, activer, désactiver un module'],
  ] },
  { tab: 'exports_planifies', mots: 'exports planifiés, export automatique, sftp, s3, export chaque nuit' },
  { tab: 'demo_onboarding', mots: 'démo, mode présentation, réinitialiser la démo, onboarding' },
  { tab: 'avance', mots: 'avancé, calculs', reglages: [
    ['#pe-remise-max', 'Limite de remise conseillée (%)', 'remise maximum, réduction, rabais'],
    ['#pe-discount-thr', 'Seuil d’approbation de remise (%)', 'remise, approbation du directeur'],
    ['#pe-prix-cible', 'Prix cible par kWc (MAD)', 'prix au kwc, prix kwc, prix'],
    ['#pe-onee', 'Tarif ONEE moyen (MAD/kWh)', 'onee, tarif électricité, hypothèses roi'],
    ['#pe-productible', 'Productible (kWh/kWc)', 'rendement, production'],
    ['#pe-seuil_regime_declaration_kwc', 'Seuils de la loi 82-21', '82-21, déclaration, autorisation, anre, seuil régime'],
    ['#pe-recette_ecart_pmax_pct', 'Recette des chantiers', 'recette, réception, performance ratio, isolement'],
    ['#pe-ecart-recette', 'Écart toléré à la recette d’un pompage (%)', 'recette, pompage, débit mesuré'],
    ['#pe-delai_intervention_suivi_heures', 'Délai d’intervention du suivi', 'sav, dépannage'],
    ['#pe-delai_reception_definitive_mois', 'Délai de réception définitive', 'réception définitive, retenue de garantie'],
    ['#pe-garantie-validation', 'Garantie de production', 'garantie, validation de la garantie'],
    ['#pe-pw-min', 'Longueur minimale du mot de passe', 'mot de passe : règles de sécurité, complexité'],
    ['#pe-pw-expiry', 'Expiration du mot de passe', 'mot de passe, renouveler'],
    ['#pe-lockout-n', 'Échecs avant verrouillage', 'verrouillage, compte bloqué, tentatives'],
    ['#pe-lockout-min', 'Durée du verrouillage', 'compte bloqué'],
    ['#pe-audit-retention', 'Conservation du journal (jours)', 'journal d’audit, journal des modifications'],
    ['#pe-heure-depart-depot', 'Heure de départ du dépôt', 'chantiers, dépôt, planning, départ des équipes'],
    [bloc('Chantiers — Types d\'intervention'), 'Types d’intervention', 'intervention, pose, maintenance'],
    [bloc('Champs personnalisés'), 'Champs personnalisés', 'ajouter un champ'],
  ] },
  ...PAGES_CONSULTATION.map(enPage),
  ...PAGES_REGLAGES.map(enPage),
]

// ── Comparaison ──────────────────────────────────────────────────────────────
// Mots de liaison et verbes d'usage : « changer le logo » cherche « logo ».
const SANS_SENS = new Set(('a au aux avec ce ces comment dans de des d du en est et il je l la le les ma mes mettre mon'
  + ' modifier ou par pour quel quelle regler reglage reglages si est changer sur un une s n').split(' '))
// Même mot, plusieurs façons de l'écrire.
const ECRITURES = [
  [/\be[ -]mail/g, 'email'], [/\bwhats app/g, 'whatsapp'], [/\bwat?s?app?\b/g, 'whatsapp'],
  [/\bcheck[ -]list/g, 'checklist'], [/\bmails?\b/g, 'email'], [/\bn°/g, 'numero '], [/\bentetes?\b/g, 'en-tete'],
]
const singulier = (mot) => (mot.length > 3 ? mot.replace(/s$|(?<=[ae]u)x$/, '') : mot)
const decouper = (texte) => ECRITURES
  .reduce((t, [motif, mot]) => t.replace(motif, mot), sansAccents(texte))
  .split(/[^a-z0-9]+/).filter(Boolean).map(singulier)
const enMots = (texte) => {
  const tous = decouper(texte)
  const utiles = tous.filter(m => !SANS_SENS.has(m))
  return utiles.length ? utiles : tous
}

// Une seule faute de frappe (lettre en trop, oubliée, changée, ou deux voisines
// inversées) sur un mot d'au moins cinq lettres.
function presque(a, b) {
  if (a === b) return true
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i += 1
  return [[1, 1], [1, 0], [0, 1]].some(([da, db]) => a.slice(i + da) === b.slice(i + db))
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

const expressions = (mots) => String(mots || '').split(',').map(e => e.trim()).filter(Boolean)
const fiche = (noms) => noms.map(nom => ({ nom, mots: enMots(nom) }))
const INDEX = SETTINGS_SEARCH_INDEX.map(({ tab, nom, mots, reglages = [] }) => ({
  tab,
  section: fiche([nom ?? TOUS_LES_ONGLETS.find(t => t.key === tab).label, ...expressions(mots)]),
  reglages: reglages.map(([champ, libelle, autres]) => ({
    champ, libelle, noms: fiche([libelle, ...expressions(autres)]),
  })),
}))

// 2 : l'expression entière ; 1 : chaque mot cherché commence un mot du réglage ; 0 : rien.
function accord(cherches, noms, pareil) {
  const entier = cherches.join(' ')
  if (noms.some(n => n.mots.join(' ') === entier)) return 2
  const tous = noms.flatMap(n => n.mots)
  return cherches.every(c => tous.some(m => pareil(c, m))) ? 1 : 0
}

function chercher(cherches, pareil) {
  return INDEX.map(({ tab, section, reglages }) => {
    const vises = reglages
      .map(r => ({ ...r, note: accord(cherches, r.noms, pareil) }))
      .filter(r => r.note).sort((a, b) => b.note - a.note)
    const note = accord(cherches, section, pareil)
    if (!vises.length && !note) return null
    const hits = note ? section.filter(n => cherches.some(c => accord([c], [n], pareil))).map(n => n.nom) : []
    return {
      tab, hits,
      champs: vises.map(r => r.champ), champ: vises[0]?.champ,
      libelles: Object.fromEntries(vises.map(r => [r.champ, r.libelle])),
      note: Math.max(vises[0]?.note ?? 0, note),
    }
  }).filter(Boolean).sort((a, b) => b.note - a.note)
}

// Une phrase (« tva de mon devis ») : rien ne porte tous ses mots, alors ce qui en
// porte le plus. Un mot resté seul doit être le nom entier d'un réglage, sinon
// « mode sombre » ouvrirait « mode de paiement ».
function chercherEnPartie(cherches, pareil) {
  for (let n = cherches.length - 1; n > 0; n -= 1) {
    const trouves = cherches.flatMap((_, i) => (
      chercher([...cherches, ...cherches].slice(i, i + n), pareil).filter(t => n > 1 || t.note === 2)))
    if (trouves.length) return trouves.filter((t, i) => trouves.findIndex(x => x.tab === t.tab) === i)
  }
  return []
}

/** Les sections où ce qu'on a tapé désigne un réglage, la plus juste d'abord
 *  (≥ 2 caractères). `champs` : où placer le curseur, le premier étant `champ`. */
export function searchSettings(query) {
  const cherches = enMots(query)
  if (cherches.join('').length < 2) return []
  const justes = chercher(cherches, (c, m) => m.startsWith(c))
  if (justes.length) return justes
  const proches = chercher(cherches, presque)
  return proches.length ? proches : chercherEnPartie(cherches, (c, m) => m.startsWith(c))
}
