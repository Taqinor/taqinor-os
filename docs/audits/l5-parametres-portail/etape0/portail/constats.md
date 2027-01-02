# Étape 0, lecteur « Portail client » : constats (instrument 127.0.0.1:5261, 01/01/2027)

Captures dans `captures/`, scripts et mesures DOM/réseau dans `NN-*.mjs` / `NN-*.json`.
Les e-mails ne sont PAS délivrés sur cet instrument : le contenu des e-mails n'a pas été vu.

## 1. Ce que voit chaque rôle

| Rôle | Entrée de menu | /portail/administration |
|---|---|---|
| rev_directeur | tuile « Portail client » sur /apps, menu latéral à 1 entrée « Administration » | ouvert, 6 onglets : Comptes d'accès, Acceptations de devis, Paiements de facture, Documents client, Jalons de chantier, Demandes de ticket |
| rev_responsable | idem | ouvert, mêmes 6 onglets et mêmes boutons (liste relevée jusqu'à 25) |
| rev_commercial | aucune | /403 « Accès refusé (403) … Contactez un administrateur » (`bureau-commercial-admin-0.png`) |
| rev_technicien | aucune | /403 idem (`bureau-technicien-admin-0.png`) |

Conséquence : un commercial ne peut pas inviter son propre client (à confirmer par le fondateur : voulu ou non).

Rapport avec l'inventaire : les six onglets annoncés sont bien là.

## 2. Constats prouvés, du plus gênant au moins gênant

### PP-E0-01 (bloquant) : au téléphone, le portail client fait 1024 px de large et la moitié est hors d'atteinte
- Gestes : 390×844 tactile, se connecter comme client, faire glisser le doigt de droite à gauche sur la page puis sur la barre d'onglets (`08-largeur.mjs`, `11-vertical.mjs`, vrais événements tactiles).
- Captures : `tel-client-largeur-1.png`, `tel-client-premiere-2.png`, `tel-client-premiere-3.png`, `tel-client-glisser-1.png`, `tel-client-glisser-5-horizontal.png`.
- Ce qui se passe : en-tête, onglets et contenu mesurent 1024 px ; le glissé horizontal ne bouge rien (scrollX 0) alors que le glissé vertical marche. Hors écran : FR, AR, « Se déconnecter », le bouton Rechercher, les onglets Documents, SAV, Équipe, Contrats, Consommation, Mes données. La barre d'onglets ne défile que de 92 px. Le formulaire de mot de passe est coupé, son bouton en grande partie hors écran.
- Attendu : tout tient dans 390 px (ou défile), tous les onglets, la langue et la déconnexion sont atteignables.

### PP-E0-02 (majeur) : « Provisionner l'accès » annonce « Accès portail créé » alors que les identifiants ne sont pas partis, et l'écran n'offre ensuite aucun moyen de les renvoyer
- Gestes : rev_directeur, /portail/administration, « Créer un compte » pour un client avec e-mail, puis « Provisionner l'accès » ; recliquer.
- Captures : `bureau-directeur-inviter-4.png`, `-5.png`, `-7.png`.
- Ce qui se passe : toast avec coche de succès « Accès portail créé — e-mail non opérationnel : identifiants non envoyés. » ; la ligne est identique avant et après (ni identifiant, ni état « accès envoyé / non envoyé »), le bouton reste ; au second clic « Un accès portail existe déjà pour ce client. » (encore une coche de succès). Ni renvoi ni réinitialisation sur cet écran.
- Attendu : un échec d'envoi présenté comme tel, l'identifiant et l'adresse de connexion affichés, un « renvoyer / nouveau mot de passe » sur la ligne.
- Nuance : l'absence d'e-mail vient de l'instrument ; le cul-de-sac et l'absence d'identifiant à l'écran ne dépendent pas de lui.

### PP-E0-03 (majeur) : le seul dépannage passe par l'écran Utilisateurs de l'équipe, où le client est traité comme un employé
- Gestes : Paramètres > Utilisateurs, ligne du compte portail, « Modifier » (`06-user.mjs`).
- Captures : `bureau-directeur-users-1.png` à `-4.png`.
- Ce qui se passe : le compte client est mêlé à l'équipe, la fiche est intitulée « Employé — essai-l5-etape0@example.invalid », initiales « EL », et la liste des rôles propose tous les rôles internes, « Directeur » et « Administrateur » compris (choix NON essayé).
- Attendu : les comptes clients à part, sans rôle interne proposable.

### PP-E0-04 (majeur) : aucun « mot de passe oublié » sur la connexion, et le client lit « espace de gestion »
- Gestes : ouvrir l'adresse de connexion du portail sans session, au téléphone.
- Capture : `tel-client-premiere-1.png`.
- Ce qui se passe : « Connectez-vous à votre espace de gestion », « Nom d'utilisateur », « Mot de passe », « Se connecter », « Retour à l'accueil ». Aucun lien d'oubli ; rien ne dit que le nom d'utilisateur est l'e-mail.
- Attendu : une connexion qui parle au client et un moyen de retrouver l'accès seul.

### PP-E0-05 (gênant) : l'adresse de connexion copiée affirme que le client a reçu ses identifiants par e-mail
- Gestes : « Copier l'adresse de connexion ».
- Capture : `bureau-directeur-inviter-6.png` (mesure dans `05-inviter.json`).
- Ce qui se passe : « … le client s'y connecte avec l'identifiant et le mot de passe reçus par e-mail. » même juste après « identifiants non envoyés ».

### PP-E0-06 (gênant) : « Régénérer » le jeton agit au premier clic, sans confirmation, et rien ne dit à quoi sert ce jeton
- Gestes : onglet Comptes d'accès, « Régénérer » sur la ligne de NOTRE compte d'essai.
- Capture : `bureau-directeur-inviter-8.png`.
- Ce qui se passe : « Jeton régénéré — l'ancien jeton n'est plus valable » immédiatement ; colonne « Jeton d'accès » ••••xxxx sans explication.

### PP-E0-07 (gênant) : la page d'administration parle comme une note de développeur
- Captures : `bureau-directeur-admin-onglet1.png`, `-4.png`, `-5.png`, `-6.png`.
- Ce qui se passe : « le serveur ne crée jamais de ticket lui-même ; le lien affiché vient de la réponse du serveur, jamais d'un ticket fictif côté client » ; « le dépôt lui-même reste hors périmètre de cet écran (aucun formulaire de dépôt côté ERP) » ; colonnes « Jeton d'accès », « Ordre » (0, 99), « Origine : Hérité ».
- Attendu : des phrases qui disent quoi faire.

### PP-E0-08 (gênant) : la fiche client du CRM ne dit rien du portail
- Capture : `bureau-directeur-client-fiche-1.png`.
- Ce qui se passe : ni état d'accès, ni bouton d'invitation (onglets Documents et Plan de compte ; Export RGPD, Anonymiser, Voir dossier documentaire, Nouveau devis, Fermer). Il faut connaître la page Portail client et y retrouver le client.
- « Créer un compte » crée en plus une ligne « Actif » qui n'ouvre aucun accès : deux gestes distincts (`bureau-directeur-inviter-2.png`).

### PP-E0-09 (gênant) : première connexion, le même avertissement empilé plusieurs fois
- Gestes : première connexion du client (`07-premiere.mjs`).
- Capture : `tel-client-premiere-2.png`.
- Ce qui se passe : « Vous devez définir un nouveau mot de passe avant d'accéder à votre espace. » affiché 2 à 3 fois l'un sur l'autre, la navigation complète visible alors que tout est bloqué (403 réseau sur /portail/ma-preference/ et /core/theme/courant/ dans `07-premiere.json`).

### PP-E0-10 (gênant) : sur ordinateur, le portail est collé à gauche et le dernier onglet est coupé
- Capture : `bureau-client-accueil-1.png` (1440×900).
- Ce qui se passe : bloc de 1024 px, 416 px vides à droite, onglet « Mes données » tronqué en « Me ».

## 3. À vérifier (pas prouvé à l'écran)
- Contenu de l'e-mail d'accès (adresse de connexion présente ou non) : e-mails non délivrés ici.
- L'adresse copiée vaut `http://127.0.0.1:8051/portail/client` alors que l'équipe est sur 5261 : réglage probable de l'instrument ; à contrôler en production. Non visitée.
- Onglet Paiements : « Rapprocher » proposé sur un paiement « Carte (CMI) » alors que le texte de l'onglet parle de virement (`bureau-directeur-admin-onglet3.png`) ; non cliqué (donnée semée).
- Onglet Documents : le document semé « ZP document — test » n'a ni fichier ni GED, donc rien à ouvrir pour l'équipe ; peut venir du semis.
- Onglet Jalons : jalons atteints avec date « à renseigner » ; effet côté client non vu.

### PP-E0-11 (majeur, chiffre vu du client) : le portail annonce « Total TTC : 68 600,00 MAD » pour un devis à deux options (60 700 ou 68 600)
- Gestes : compte client, onglet Devis, puis « Voir le devis (PDF) » (`17-client-lire.mjs`, `19-devis-pdf.mjs`) ; devis de test DEV-202701-0001, envoyé depuis l'ERP.
- Capture : `tel-client-devis-10.png` ; texte du PDF téléchargé : p.1 « Option 1 Sans batterie 60 700,00 MAD », « Option 2 Avec batterie Recommandé 68 600,00 MAD ».
- Ce qui se passe : l'écran montre un seul montant, celui de l'option la plus chère, sans dire qu'il y a deux options. La liste ERP affiche bien « 60 700 / 68 600, 2 options ».
- Attendu : les deux montants (ou « à partir de ») et la mention des options.

### PP-E0-12 (majeur) : le client lit trois choses contradictoires sur la signature
- Gestes : tableau de bord, onglet Devis, PDF du même devis.
- Captures : `tel-client-accueil-10.png`, `tel-client-devis-10.png`.
- Ce qui se passe : la carte dit « Consulter vos propositions et les accepter en ligne » ; l'onglet Devis n'a aucun bouton d'acceptation et dit « La signature se fera sur le devis final, après la visite technique » ; le PDF dit « Validez votre devis en quelques clics, sans vous déplacer… Signez en ligne » (adresse et QR).
- Attendu : une seule règle. À vérifier : un bouton « Accepter » apparaît peut-être après la visite technique ou sur d'autres marchés.

Complément à PP-E0-01 : au téléphone les états (« Envoyé », « Signé »), la fin des phrases (« Le paiement en ligne… En ») et les messages des listes vides (centrés dans 1024 px, donc des cadres qui paraissent vides) sont hors écran (`tel-client-documents-10.png`, `tel-client-factures-20.png`).

### PP-E0-13 (majeur) : « Payer » ne donne pas les coordonnées bancaires qu'il promet, ni aucun contact
- Gestes : compte client, Commandes & Factures, « Payer » sur FAC-202701-0001 (`24-taches.mjs`).
- Capture : `tel-client-payer-1.png`.
- Ce qui se passe : le bandeau dit « « Payer » vous donne les coordonnées bancaires pour un virement » ; le clic affiche « Référence de votre intention : PF-… — 20 580,00 MAD » et « Contactez-nous pour recevoir les coordonnées bancaires. » : ni RIB, ni téléphone, ni e-mail, ni « j'ai effectué le virement ».
- Attendu : le RIB et la référence à rappeler, ou un numéro à appeler.
- Réserve : la société de démonstration n'a probablement pas de RIB saisi. Le bandeau qui contredit la réponse et l'absence de contact restent.

### PP-E0-14 (majeur) : la facture ne peut être ni ouverte ni téléchargée par le client
- Gestes : Commandes & Factures, puis Documents (`23-apres.mjs`).
- Captures : `tel-client-factures-20.png`, `bureau-client-factures-20.png`, `bureau-client-documents-20.png`.
- Ce qui se passe : la carte de facture n'a qu'un bouton « Payer » ; aucun « PDF » ; « Documents » reste « Aucun document » après un devis accepté et une facture émise (l'ERP, lui, a un bouton PDF).
- Attendu : « Voir la facture (PDF) ».

### PP-E0-15 (majeur) : « où en est mon projet » n'a pas de réponse
- Gestes : tableau de bord, puis Chantiers, « Voir le suivi », après acceptation du devis.
- Captures : `tel-client-accueil-20.png`, `tel-client-chantiers-20.png`, `tel-client-suivi-1.png`.
- Ce qui se passe : « Prochain jalon chantier : Aucun jalon à venir » ; le chantier dit « Signé » (hors écran au téléphone) ; « Voir le suivi » remplace le bouton par « Aucun jalon publié » et « Aucune photo ». Aucune étape, aucune date, rien sur la suite (visite technique annoncée ailleurs).
- Attendu : les étapes connues avec celle en cours, même sans jalon saisi.

### PP-E0-16 (gênant) : les cartes chiffrées du tableau de bord ne sont pas cliquables
- Gestes : toucher « Factures impayées : 1 ».
- Capture : `tel-client-accueil-20.png` (mesure `24-taches.json`, l'adresse ne change pas).
- Attendu : ouvrir la liste correspondante ; au lieu de quoi il faut descendre jusqu'aux tuiles du dessous.

Complément à PP-E0-01 : au téléphone, les libellés des grands boutons sont aussi hors écran : « Envoyer la demande » (SAV) n'est qu'une barre orange sans texte (`tel-client-sav-1.png`).

### PP-E0-17 (bloquant) : en arabe, au téléphone, le portail est une suite de cadres vides
- Gestes : choisir AR (bouton atteint sur ordinateur, choix mémorisé), rouvrir le tableau de bord et les factures à 390×844 (`25-ar-sav-equipe.mjs`).
- Captures : `tel-client-ar-accueil-1.png`, `tel-client-ar-factures-1.png`.
- Ce qui se passe : la page de 1024 px s'aligne à droite, tout le texte (titre, chiffres, cartes, onglet « لوحة التحكم » à x=917) tombe hors des 390 px ; il reste des rectangles vides, « Rechercher » et la barre de langue.
- Attendu : la même page, lisible, en arabe.
- Même cause que PP-E0-01.

### PP-E0-18 (majeur) : l'arabe ne traduit que l'enveloppe
- Gestes : AR, parcourir les 11 onglets et le mot de passe (ordinateur).
- Captures : `bureau-client-ar-accueil-1.png`, `bureau-client-ar-*-1.png`.
- Ce qui se passe : titre, déconnexion et 4 onglets sur 11 en arabe ; 7 onglets et tout le contenu restent en français, posés de droite à gauche, ponctuation déplacée (« .Bienvenue dans votre espace client », « …Rechercher un devis »).
- Attendu : tout en arabe, ou pas de bouton AR.

### PP-E0-19 (gênant) : « Révoquer » agit au premier clic, sans confirmation, côté équipe comme côté client
- Gestes : bascule « Actif » sur NOTRE compte (ERP), « Révoquer » sur NOTRE collègue invité (client) (`27-gestes-et-liens.mjs`).
- Captures : `bureau-directeur-revoquer-1.png`, `bureau-client-equipe-3.png`.
- Ce qui se passe : la bascule passe à inactif sans question ni message ; côté client « Accès révoqué. » immédiat. La page dit pourtant que cela ferme aussi une session ouverte.

### PP-E0-20 (gênant) : « Prendre en charge » demande de taper de mémoire le numéro d'un ticket créé ailleurs
- Gestes : Demandes de ticket, « Prendre en charge » sur NOTRE demande (non validé).
- Capture : `bureau-directeur-prise-1.png`.
- Ce qui se passe : un champ « N° ticket » vide ; il faut d'abord aller créer le ticket dans Après-vente, noter son numéro, revenir.
- Attendu : « Créer le ticket » depuis la demande, ou au moins une liste.

### PP-E0-21 (gênant) : la page « mot de passe » n'est reliée à rien et demande un « mot de passe temporaire »
- Gestes : parcourir la navigation ; ouvrir /portail/client/mot-de-passe.
- Capture : `bureau-client-mot-de-passe-10.png`.
- Ce qui se passe : 11 onglets, aucun n'y mène ; la page dit « Vous pouvez changer votre mot de passe à tout moment » et son premier champ s'appelle « Mot de passe temporaire ».

### PP-E0-22 (gênant) : la page d'invitation d'un collègue accepte la saisie d'un lien mort
- Gestes : ouvrir `/portail/invitation/accepter?token=<faux>`, saisir deux mots de passe, « Créer mon compte » (`28-`, `29-invitation-invalide.mjs`).
- Captures : `tel-anonyme-invitation-accepter-1.png`, `-2.png`.
- Ce qui se passe : formulaire normal, le refus (« Invitation introuvable, déjà utilisée, révoquée ou expirée. ») n'arrive qu'après la saisie ; aucune marque de la société, aucun choix de langue, aucun identifiant annoncé. La page, elle, tient bien au téléphone.

### Complément à PP-E0-13
Le seul clic sur « Payer » crée côté équipe une ligne « Virement — Initié » avec un bouton « Rapprocher » (`bureau-directeur-apres-paiements.png`), alors que le client n'a eu aucune coordonnée.

## 4. Ce qui est BON et à ne pas casser
- Refus clair quand le client n'a pas d'e-mail (« Ajoutez l'adresse e-mail du client… »).
- Changement de mot de passe imposé à la première connexion.
- Équipe (côté client) : « Invitation enregistrée, mais l'e-mail n'est pas parti : votre collègue ne l'a pas reçue. » dit la vérité (petite faute : « reçu »). C'est le modèle pour PP-E0-02.
- Demande SAV : deux champs, chantier proposé, message « Demande envoyée », ligne « Soumise » visible, reçue côté ERP avec client et date.
- Comptes d'accès : colonne « Dernière connexion » juste.
- La facture émise et le devis envoyé apparaissent tout de suite côté client ; dates JJ/MM/AAAA et montants au format français ; le tableau de bord donne l'échéance la plus proche.
- La recherche trouve une facture par son numéro.
- PDF du devis : un geste, téléchargé avec un nom clair ; il présente bien les deux options.
- Liens morts `/payer` et `/suivi` : message court et compréhensible, sans session.
- Beauté, une ligne par écran : client, sobre et cohérent, mais cartes collées entre elles sur le tableau de bord et états vides très grands ; administration, propre, mais chargée de prose.

## 5. Pages ouvertes par lien sur cet instrument
- `/proposition/<jeton>` : NON servie (404 habillée par l'ERP) ; le lien copié du devis pointe vers `site-public.invalid` (site public absent ici).
- `/suivi/<jeton>` (ticket SAV) et `/payer/<jeton>` : servies ; seul le cas « lien invalide » vu (aucun jeton valide essayé).
- Suivi de chantier en 5 étapes du site public : non servi / non vu. Aucun autre hôte visité (requêtes hors instrument bloquées depuis le script 15).

## 6. Non essayé, et pourquoi
- Contenu des e-mails (accès, invitation, devis) : non délivrés ici ; donc « identifiant absent de l'invitation » et « e-mail sans adresse de connexion » NON vérifiés.
- Page de succès d'invitation, connexion d'un collègue invité : jeton jamais montré à l'écran.
- Acceptation d'un devis depuis le portail : pas de bouton sur ce devis ; l'acceptation a été saisie dans l'ERP.
- Dépôt d'un justificatif, export de « Mes données », photos et jalons de chantier (aucun jalon sur le nouveau chantier), livraisons et contrats (listes vides : semis).
- Rapprocher, Marquer traité, Marquer atteint, Corriger, Supprimer, Refuser : modifieraient des données ; non cliqués.
- Rôles internes proposés pour un compte client (PP-E0-03) : non appliqués.
- Arabe au téléphone en partant du français : bouton hors écran (le choix a été fait sur ordinateur).

## 7. Vu en passant, hors module (à vérifier)
- Après acceptation du devis de test (68 600 MAD TTC, « Avec batterie »), la fenêtre « AFFAIRE SIGNÉE » annonce « 68 538,29 MAD » (`20-accepter.json`, texte de la fenêtre ; pas de capture).

## 8. Données créées sur l'instrument (à effacer au besoin)
- Client CRM « essai-l5-etape0 » (id 2644, e-mail essai-l5-etape0@example.invalid, sans téléphone), son compte portail et son utilisateur (rôle Portail client ; mot de passe aléatoire non conservé).
- Devis DEV-202701-0001 (envoyé puis accepté), facture FAC-202701-0001 (acompte 20 580 MAD, émise), chantier CHT-202701-0001, créés automatiquement ou par moi.
- Une intention de paiement PF-18122151c1f4da29, une demande SAV « essai-l5-etape0 : demande de test », une invitation essai-l5-etape0-collegue@example.invalid (révoquée), jeton d'accès régénéré une fois, compte désactivé puis réactivé.
- Aucun client, mot de passe ou réglage existant modifié. Une acceptation de devis a des effets sur le stock de démonstration (réservations éventuelles), non vérifiés.
