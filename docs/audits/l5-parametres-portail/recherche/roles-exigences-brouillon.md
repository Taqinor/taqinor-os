# Rôles et connexion — brouillon des exigences (à recontrôler)

Brouillon tiré des douze fichiers des lanes (fonctions, facilité-beauté, voix ; tours 1 à 4). Aucune page n'a été
rouverte pour l'écrire : chaque identifiant renvoie au point de donnée du fichier de lane. « Écart probable, à vérifier à
l'écran » : l'existant (connexion avec TOTP facultatif, écran des utilisateurs, éditeur de rôles, page « sécurité et
identité », gouvernance des accès, assistant d'usurpation avec consentement, registre d'environ 750 lignes) n'a pas été
étudié à l'écran. Les pages d'éditeur décrivent une offre, pas un usage ; les enquêtes de vendeurs sont à peser.
Réserve : pour T4S-44, la lane note la page lue mais la date (2017) vue en résumé.

## Par axe

### FONCTIONS

**Ce que font les meilleurs**
- Quelques rôles prêts, nommés par métier et décrits en « peut / ne peut pas », puis un ajustement : par personne (T1F-11, T1F-12, T1F-33, T4F-11) ou par nouveau rôle (T1F-24, T2F-42, T4F-37). Écart entre produits : les droits vont au poste et pas à la personne chez Toast (T3F-14), un seul rôle par employé chez Salla (T3F-22), plusieurs rôles cumulés chez Shopify (T1S-40).
- On part d'une copie ou d'un modèle (T3F-1, T3F-5, T3F-7, T1S-44, T3S-12) ; un droit qui s'écarte du préréglage s'affiche « Custom » (T1F-12, T1F-13).
- Invitation par lien, la personne choisit son mot de passe ; elle expire, reste visible et se renvoie (T1F-6, T1F-17, T2F-20, T2F-21, T2F-22, T2F-23, T3S-9, T4S-26). Aucune durée commune (7 jours, 30 jours, 6 semaines).
- Désactiver plutôt que supprimer, réaffecter les dossiers, couper les sessions (T1F-10, T1F-18, T1F-27, T2F-6, T2F-11, T4F-24, T3S-32).
- Appareils et sessions visibles et révocables par la personne et, parfois, par l'administrateur (T1F-7, T1F-38, T2F-2, T2F-3, T2F-15, T3F-50).
- Répondre à « que voit cette personne, et pourquoi » : Jira (T2F-29), ERPNext (T2F-32), SmartSuite et Quickbase (T2S-40, T2S-41), Reonic (T4F-15, T4F-16).
- Journal des changements de droits : HubSpot (T2F-28), Pipedrive (T2F-4) ; deux produits seulement, à la limite.
- Comparer des rôles : NetSuite, Microsoft 365 (T4F-39, T4S-10). Accès à date de fin : SimplyPrint, Entra, SharePoint (T4F-1, T4F-9, T4F-10).

**Ce que disent les utilisateurs**
- Droits trop gros (permettre une tâche montre argent, paie, prix) : environ 22 auteurs au tour 1, dont 19 sur une seule boîte à idées (T1V-27, T1V-28, T1V-5) ; masquer coût ou marge : 6 auteurs (T3V-18, T3V-19, T3V-20, T3V-22, T3V-23).
- Historique des droits réclamé : environ 10 auteurs, un seul fil (T4V-24, T4V-25).
- Date de fin d'accès : 3 auteurs (T4V-24, T4V-26, T4V-27). Comptes restés ouverts sans revue : environ 3 (T4V-22, T4V-23).
- Après un départ, accès et mots de passe restent valables : 14 auteurs et 2 sondages (T2V-2, T2V-3, T2V-13, T2V-15, T2V-29, T2V-30).
- « Qui a accès à quoi » : 2 auteurs au tour 1, 2 au tour 2, au-dessus de l'anecdote une fois cumulés selon la lane (T1V-19, T1V-2, T2V-1).
- Un rôle à choisir plutôt que des cases (aimé) : 6 à 7 auteurs, sous des annonces d'éditeur (T3V-15, T3V-17).
- Trop de rôles dans une très petite équipe : aucun témoignage en quatre tours. Un seul récit (80 personnes, de 171 à 32 rôles) : anecdote (T3F-27).

**Désaccords entre sources**
- Administrateur unique protégé (T1F-23, T1F-25, T3F-24) contre au moins deux (T2F-43, T2F-44, T3V-34).
- Exception par personne (T1F-12, T4F-49) contre droits par lot seulement (T3F-14) ; exception écrasée par le jeu (T3F-8), la plus précise gagne (T3S-13), union des droits (T1F-42).
- Écart probable, à vérifier à l'écran : 33 rôles pour 9 comptes va à l'opposé de toutes les références ; la cause n'est pas établie (T1S-55).

### FACILITÉ et sécurité

**Ce que font les meilleurs et ce que disent les recommandations**
- Laisser coller et le gestionnaire de mots de passe (T1S-03, T1S-20, T1S-33) ; afficher le mot de passe (T1S-04, T1S-27, T1S-34) ; ni composition ni expiration imposées (T1S-02, T1S-26).
- Message unique qui ne révèle pas si le compte existe (T1S-10, T1S-12, T3S-27, T3S-31).
- Blocage temporaire, 5 à 10 essais, 5 à 30 minutes (T1S-26, T3S-28, T2S-15).
- Second facteur : obligatoire pour les comptes sensibles (T1F-36, T1S-26), appareil retenu (T2S-24, T4F-33), codes de secours (T1S-15), secours par un collègue habilité (T1F-8, T2F-45, T4F-23).
- Session : prévenir avant la coupure, revenir à la même page sans perdre la saisie (T1S-08, T2S-17, T4S-34, T4S-35).
- Téléphone : code en un seul champ proposé par le clavier (T2S-32) ; inviter et désactiver sur le téléphone (T3S-8, T4S-18), droits fins sur le web (T4S-16, T4S-17 : anecdote).

**Ce que disent les utilisateurs**
- Reconnexions et second facteur trop fréquents : 18 auteurs au tour 1, 30 ou plus au tour 4, très concentrés sur Xero (T1V-32, T1V-33, T4V-1, T4V-8, T4V-9).
- La coupure détruit la saisie : environ 5 auteurs (T4V-3, T4V-6, T4V-7).
- Enfermé dehors, personne sur place pour débloquer : 7 auteurs au tour 2, environ 8 au tour 4 (T1V-35, T2V-22, T2V-23, T4V-19, T4V-20).
- Second facteur qui suppose un téléphone : 3 auteurs (T4V-13, T4V-15, T4V-16). Code SMS qui n'arrive pas en Afrique de l'Ouest (T3V-25).
- Identifiants ou mots de passe partagés : environ 10 auteurs et des sondages (T2V-9, T2V-11, T1V-23, T1V-40, T3F-31).
- Admin donné à tout le monde : 12 auteurs ou plus, surtout pour des droits sur des ordinateurs (T3V-2, T3V-5, T3V-6, T2S-45).

**Désaccords entre sources**
- Longueur : 15 seul ou 8 avec MFA (T1S-01) ; 8 (T1S-33) ; 9 à 11, 12 à 14, 15 et plus selon sensibilité (T2S-01) ; entropie, ou 8 avec blocage (T1S-24, T2S-15).
- Expiration et composition : contre (T1S-02, T1S-26) ; pour au moins les comptes sensibles (T1S-24, T2S-02, T2S-03) ; DNSSI 2023 demande de définir un changement périodique (T3S-37, ne vise pas d'office une PME privée).
- Verrouillage : dire l'attente et les essais restants (T1S-05, T2S-20, T2S-19) contre même réponse qu'un mauvais mot de passe (T4S-28, T3S-31).
- Compteur d'échecs : rattaché au compte et non à l'IP (T1S-11) ; voir plus bas ASEC4.
- Double saisie : pour (T1S-13) contre (T1S-27, T2S-33, T2S-34).
- Inactivité : 15 à 30 min (T1S-14), 1 h (T1S-07), 15 min (T2S-13), aucun chiffre (T2S-06), 14 jours chez Google (T2F-9) ; trop redemander nuit (T2S-22).
- SMS : déconseillé (T1S-16, T2S-04) mais utilisé par des produits métier (T1F-21, T1F-32, T2F-26).
- Écart probable, à vérifier à l'écran : second facteur facultatif alors que des comptes portent des droits sensibles.

### BEAUTÉ

**Ce que font les meilleurs (captures vues)**
- Liste des rôles calme : nom, phrase, nombre de personnes (T3S-11, T4S-39) ; la page sécurité de Linear ne colore que la session courante (T3F-51).
- Sécurité sobre : session courante en tête, une ligne par appareil (T3F-51, T3S-39).
- L'effet d'un droit montré par l'écran obtenu (T3S-4, Jobber seul : anecdote).
- Constats de sécurité chiffrés avec un bouton par constat (T3S-16) ; étiquette sur les droits sensibles (T3S-14).
- Connexion : carte étroite, un bouton pleine largeur, pas de saut quand un champ apparaît (T1S-36, T2S-16, T2S-18).
- Français : « se connecter / se déconnecter », vouvoiement (T4S-44) ; en arabe, identifiants, adresses et chiffres restent de gauche à droite (T4S-45, T4S-46, T4S-47).

**Ce que disent les utilisateurs** : rien de lu sur la beauté de ces écrans. Les seuls jugements portent sur la clarté (T3V-15, T3V-32 synthèse d'avis sollicités).

**Désaccords** : interrupteur à effet immédiat (T4S-12) contre interrupteurs suivis d'« Enregistrer » chez Jobber (capture, voie facilité tour 4) ; masquer par défaut (T1S-27) contre démasquer (T1S-28).

**Limites** : aucune étude ne compare matrice, liste et niveau par module ; aucun éditeur de rôles vu sur téléphone ; 5 produits seulement pour les écrans de connexion ; aucun écran de connexion arabe. Écart probable, à vérifier à l'écran.

## Exigences candidates

Axe : F fonctions, S facilité et sécurité, B beauté. « Anecdote » : moins de trois sources distinctes.

| id | axe | preuve | référence nommée | exigence observable | « fait quand » | proposition et raison |
|---|---|---|---|---|---|---|
| R-01 | B | T1S-36, T2S-16, T2S-18 | PatternFly, IBM Carbon | L'écran de connexion tient en une carte étroite avec un seul bouton principal pleine largeur, erreurs sous le champ, sans saut de mise en page. | À 360 px, champs et bouton visibles sans défilement horizontal, un seul bouton plein, le formulaire ne bouge pas à l'erreur. | retenue : tous les jours, sur téléphone. |
| R-02 | S | T1S-03, T1S-20, T1S-33 | NIST 800-63B-4, WCAG 2.2 (3.3.8) | Mot de passe et code se collent et se remplissent par le gestionnaire de mots de passe. | Coller fonctionne sur chaque champ ; attributs username, current-password, new-password, one-time-code présents. | retenue : accessibilité AA et sécurité. |
| R-03 | S | T1S-04, T1S-34, T1S-27 | GOV.UK « Password input » | Un bouton « Afficher » est à côté de chaque champ de mot de passe, masqué par défaut. | Le bouton bascule l'affichage et porte un libellé lu par le lecteur d'écran. | retenue : la frappe sur téléphone est lente. |
| R-04 | S | T2S-18 | PatternFly | Une alerte dit que les majuscules sont verrouillées dans le champ de mot de passe. | Verr. maj activé et champ actif : le message apparaît. | rejetée : une seule source, confort mineur ; à prendre si gratuit. |
| R-05 | S | T1S-01, T1S-02, T1S-09 | NIST 800-63B-4 | Le choix du mot de passe affiche une seule règle de longueur, sans règle de composition, et dit pourquoi un mot de passe est refusé. | Un mot de passe trop court ou connu pour avoir fuité est refusé avec sa raison ; aucune exigence de majuscule ou symbole. | retenue : les sources divergent sur le nombre (8 à 15), à fixer selon le second facteur ; ANSSI recommande encore la composition (T2S-02). |
| R-06 | S | T1S-02, T1S-26 | NIST, NCSC | Aucun changement périodique de mot de passe n'est imposé aux comptes ordinaires. | Aucun écran d'expiration après N mois pour un compte non administrateur. | retenue : ANSSI et CNIL gardent l'expiration pour les comptes sensibles (T2S-03, T1S-24) ; à trancher pour les administrateurs. |
| R-07 | S | T1S-27, T2S-34, T2S-33 | GOV.UK Accounts | Le nouveau mot de passe se saisit une seule fois, avec « Afficher ». | Pas de champ « confirmer ». | rejetée : OWASP demande la double saisie (T1S-13) ; sources contraires et gain faible à cette taille. |
| R-08 | S | T1S-10, T3S-27, T3S-31 | OWASP WSTG / ASVS 6.3.8 | Identifiant inconnu, mauvais mot de passe et compte verrouillé donnent le même message. | Les trois cas montrent un texte et une réponse identiques. | retenue : conforme à la décision ASEC14. |
| R-09 | S | T2S-19, T2S-38, T3S-29 | PatternFly, DfE (GOV.UK) | Le message générique d'échec indique toujours, à tous, quoi faire : réessayer plus tard, mot de passe oublié, qui contacter. | Le même texte d'aide figure sous toute erreur de connexion, sans révéler l'état du compte. | retenue : compense l'absence de message de verrouillage imposée par ASEC14. |
| R-10 | S | T3S-29, T2S-21 | OWASP WSTG, Microsoft Entra | L'administrateur voit qu'un compte est temporairement bloqué et peut le débloquer. | La liste des utilisateurs marque le compte bloqué et un geste le débloque, tracé. | retenue : écran côté administrateur seulement, sans effet sur la réponse de connexion ; à vérifier avec le verrou compte+IP. |
| R-11 | S | T1S-12, T4S-24, T1V-35 | OWASP Forgot Password | « Mot de passe oublié » répond pareil que le compte existe ou non et envoie un lien à usage unique qui expire. | Même écran dans les deux cas ; le lien ne sert qu'une fois ; pas de connexion automatique après. | retenue : base de la reprise. |
| R-12 | S | T4S-24, T4S-23, T4S-27 | Jobber, Todoist, GOV.UK | Un lien ou code expiré dit « reprenez le dernier courriel » et propose d'en renvoyer un sur le même écran, avec l'adresse visée et la durée. | Ouvrir un ancien lien montre la raison et le bouton de renvoi. | retenue : cinq sources sur le thème. |
| R-13 | S | T1F-19, T3S-30, T1F-9 | Jobber, OWASP ASVS 6.4.6 | L'administrateur envoie un lien de réinitialisation depuis la fiche, sans choisir ni voir le mot de passe. | La fiche a « Envoyer un lien » et aucun champ pour fixer le mot de passe d'autrui. | retenue : simple et traçable. |
| R-14 | S | T2V-24, T2V-25, T4S-31, T3S-29 | Smashing Magazine | Si le courriel n'arrive pas, une autre voie de reprise existe (administrateur, codes de secours). | L'écran de confirmation dit quoi faire sans courriel. | retenue : blocage vécu par plusieurs auteurs. |
| R-15 | F | T1F-6, T1F-17, T2F-39 | Odoo, Jobber, Wafeq | On crée un compte en saisissant une adresse et un rôle ; la personne reçoit un lien et choisit son mot de passe. | Aucun mot de passe n'est saisi ou transmis par l'administrateur. | retenue. |
| R-16 | F | T2F-20, T4S-26, T4S-43, T2F-23 | Slack, GitHub, Odoo, Pennylane | Une invitation non acceptée apparaît « en attente » ou « expirée » dans la liste, avec renvoyer et annuler. | Chaque compte jamais connecté porte un état et un bouton « Renvoyer ». | retenue : 2 comptes de production jamais connectés. |
| R-17 | F | T1F-16, T3S-2, T1S-18 | Jobber, OWASP Authorization | Le rôle proposé à une nouvelle personne est le plus limité, et un compte sans rôle n'a aucun droit. | Le menu d'invitation est prérempli sur le rôle le plus faible. | retenue : évite le sur-droit par défaut. |
| R-18 | F | T4F-18, T3S-36, T3F-31 | Reonic, DNSSI 2023, CNIL | L'invitation avertit si l'adresse ressemble à une boîte commune : un compte par personne. | Saisir contact@ ou info@ affiche l'avertissement. | différenciante : peu coûteuse, sert la traçabilité ; l'avertissement lui-même n'est vu que chez Reonic. |
| R-19 | S | T2S-25, T2S-32, T3S-29 | web.dev, étude Reynolds et al. | L'activation du second facteur tient sur un écran : QR, clé de repli, code ; l'écran du code a un seul champ numérique. | Activation complète au téléphone, le clavier propose le code. | retenue : l'enrôlement est le point de casse. |
| R-20 | S | T2S-24, T1F-29, T1V-34, T4F-33 | Lexware, Zoho, étude Reynolds | « Ne plus demander sur cet appareil » pour une durée dite, avec la liste des appareils retenus et leur révocation. | La case existe, la durée est écrite, un appareil retenu se retire. | retenue : plaintes massives sur les redemandes. |
| R-21 | S | T1F-36, T1S-26, T2S-13, T1F-32 | ServiceTitan, NCSC | Les comptes qui portent des droits sensibles (comptes, exports, finances) doivent avoir le second facteur. | Attribuer un droit sensible à un compte sans 2FA impose son activation à la prochaine connexion. | retenue : cible le risque sans l'imposer à tous (la CNIL déconseille le MFA systématique, T1S-25). |
| R-22 | S | T1S-15, T1F-40, T2F-45 | OWASP MFA, GitHub | À l'activation, des codes de secours à usage unique sont donnés une fois, avec un moyen de les régénérer. | L'écran affiche les codes et demande de confirmer qu'ils sont notés. | retenue : téléphone perdu. |
| R-23 | S | T4F-23, T1F-8, T4V-20, T3S-29 | noCRM, Odoo | Téléphone perdu : un administrateur habilité réinitialise le second facteur d'un collègue depuis sa fiche, après vérification, avec trace et courriel à la personne. | Geste présent sur la fiche, journalisé ; la personne réenrôle à la connexion suivante. | retenue : environ 8 auteurs enfermés dehors ; l'administrateur lui-même garde ses codes de secours. |
| R-24 | S | T4V-21, T3S-16, T1F-36 | HubSpot (capture), Xero (demande) | La liste des utilisateurs montre qui a activé le second facteur. | Une colonne ou pastille « 2FA » par compte. | retenue : indispensable avec R-21. |
| R-25 | S | T4V-13, T4V-15, T1S-16, T2S-04 | OWASP, ANSSI | Le second facteur marche sans téléphone personnel (application sur ordinateur, clé d'accès ou codes) et ne dépend pas du SMS. | Une activation réussit sans SMS ni second appareil. | rejetée comme exigence à part : à neuf comptes, TOTP et codes de secours suffisent (R-19, R-22) ; à revoir si un compte partagé ou sans téléphone existe. |
| R-26 | S | T1F-7, T2F-2, T3S-33, T3F-50 | GitHub, Linear, ASVS 7.5.2 | Chacun voit ses appareils connectés, « cette session » marquée, et en déconnecte un ou tous les autres. | La page liste appareil, lieu ou IP, dernière activité ; la révocation coupe l'appareil. | retenue : téléphone perdu, équipe terrain. |
| R-27 | S | T2F-3, T3S-33, T2F-11, T4V-28 | Pipedrive, Microsoft 365, ASVS 7.4.5 | L'administrateur déconnecte tous les appareils d'une personne depuis sa fiche. | Un geste coupe toutes les sessions, tracé. | retenue : départ ou vol. |
| R-28 | S | T2F-16, T4F-29, T4F-30 | Notion, Ramp | Un courriel signale une connexion depuis un nouvel appareil, avec « Ce n'était pas moi ». | Nouvel appareil : courriel reçu ; le lien coupe la session et propose un nouveau mot de passe. | différenciante : détection sans travail d'administrateur ; deux sources. |
| R-29 | S | T1S-08, T4S-34, T4S-35, T2S-17 | DWP, WCAG 2.2.5, PatternFly | Avant une coupure on est prévenu ; après reconnexion on revient à la même page sans perdre la saisie. | Une saisie en cours survit à une reconnexion. | retenue : environ 5 auteurs ont perdu leur travail. |
| R-30 | S | T2F-1, T2S-22, T4V-1, T1V-33 | Pipedrive, Microsoft Entra | La session reste ouverte la journée (et plus longtemps avec « se souvenir de moi » sur un appareil personnel), sans redemander en cours de journée. | Un utilisateur actif n'est pas reconnecté pendant une journée de travail. | retenue : plainte la plus fréquente ; OWASP, NIST et NCA demandent des durées courtes (T1S-14, T1S-07), la durée reste à décider. |
| R-31 | S | T1F-39, T1F-32 | GitHub, ServiceM8 | Les gestes à fort impact (rôles, comptes, export) redemandent l'identité. | Changer un droit après un long moment demande le mot de passe ou le code. | différenciante : permet une session longue sans risque ; deux produits. |
| R-32 | F | T2S-31, T2S-30, T4V-38, T4S-32 | FIDO, Xero (demande) | Une clé d'accès (empreinte, visage) peut remplacer mot de passe et code sur le téléphone. | Une connexion complète par clé d'accès aboutit et le mot de passe reste en secours. | différenciante : confort réel au téléphone ; mesures venant en partie d'une alliance intéressée, pas requis pour le socle. |
| R-33 | F | T3F-46, T3F-16, T1V-24 | Connecteam, Toast, Square | Sur un appareil partagé, chacun entre avec un code personnel court. | Changer de personne prend un code, les actes restent attribués. | rejetée : aucun appareil partagé établi chez TAQINOR ; à rouvrir si le terrain en a un. |
| R-34 | F | T4F-38, T4F-36, T4F-3, T3F-35 | Holded, Lexware, SimplyPrint, Trello | La liste des utilisateurs montre nom, rôle en clair, dernière connexion et état (actif, invité, suspendu, jamais connecté). | Les comptes jamais connectés se repèrent sans ouvrir de fiche. | retenue : neuf comptes, une page. |
| R-35 | F | T4F-16, T2F-41 | Reonic, SolarPlus | La liste se filtre par rôle ou par droit pour trouver qui le détient. | Filtrer « voit les prix d'achat » donne les noms. | différenciante : répond à « qui peut quoi » ; à neuf comptes un filtre suffit. |
| R-36 | F | T2F-6, T4F-24, T4S-42, T1F-18, T2V-10 | Pipedrive, noCRM, Jobber | Au départ d'une personne, l'écran montre ce qu'elle possède et propose de réaffecter avant de couper. | Désactiver un compte avec des leads ouverts affiche le compte de dossiers et le choix du successeur. | retenue : dossiers orphelins. |
| R-37 | S | T3S-32, T3S-10, T4F-17, T2F-11 | OWASP ASVS 7.4.2, Linear | Désactiver un compte coupe immédiatement ses sessions, jetons et liens. | Un appareil connecté est refusé dès la requête suivante. | retenue : exigence de base. |
| R-38 | S | T4F-25, T4F-27, T4F-26 | CircleCI, Linear | La désactivation dit quels jetons ou intégrations de la personne sont révoqués. | L'écran de départ liste les jetons et leur sort. | différenciante : à ajuster selon qu'il existe des jetons personnels (à vérifier à l'écran). |
| R-39 | F | T1F-27, T2F-24, T1F-10, T4S-41 | Zoho, Pennylane, Shopify | Suspendre est réversible et distinct de supprimer ; l'historique garde le nom. | Réactiver rend le compte sans recréation ; les anciens documents gardent l'auteur. | retenue. |
| R-40 | F | T4F-20, T4F-21, T4F-19 | SolarNexus, noCRM, Reonic | Un successeur a un nouveau compte : renommer un compte existant pour une autre personne est découragé par l'écran. | Changer nom et adresse d'un compte ayant un historique affiche un avertissement. | différenciante : protège la trace ; peu coûteux. |
| R-41 | F | T4F-1, T4F-2, T4F-9, T4V-26, T4V-27 | SimplyPrint, Microsoft Entra | Un compte (stagiaire, prestataire) peut avoir une date de fin, visible dans la liste, qui suspend tout seul. | La date passée, la connexion est refusée et la liste l'affiche. | différenciante : trois auteurs, besoin réel mais rare. |
| R-42 | F | T4F-14, T4F-34, T4F-35 | Reonic, Lexware | Un intervenant externe (comptable, sous-traitant) a un accès marqué « externe », limité et journalisé. | La liste porte la mention et le rôle externe ne voit que ce qui lui est ouvert. | différenciante : deux produits ; à confirmer selon qu'un externe existe. |
| R-43 | F | T1F-11, T1F-30, T3F-12, T2F-39 | CompanyCam, ServiceM8, Wafeq | La liste des rôles propose un petit nombre de rôles métier, chacun avec une phrase « pour qui, peut, ne peut pas ». | Chaque rôle a sa phrase ; le menu d'attribution l'affiche sous le nom. | retenue : remplace la lecture de cases. |
| R-44 | F | T3S-11, T4S-39, T3S-22, T3S-21 | Pipedrive, Strapi, GitLab | Chaque rôle affiche son nombre de personnes (zéro compris), cliquable pour voir qui. | Un clic sur le nombre liste les personnes. | retenue : repère les rôles morts parmi les 33. |
| R-45 | F | T4F-6, T3F-27, T3F-36, T3F-29 | SimplyPrint, Clew | Un rôle sans personne ni usage se repère et se désactive ou supprime, avec aperçu des effets. | Un filtre « sans personne » donne la liste ; supprimer montre où le rôle est référencé. | différenciante : réduit 33 rôles ; aucun produit lu n'offre un indicateur dédié. |
| R-46 | F | T3F-28, T4S-10, T4F-39 | Microsoft 365, NetSuite | Deux ou trois rôles se comparent côte à côte, différences seules. | La comparaison liste uniquement les droits qui diffèrent. | différenciante : outil de nettoyage des 33 rôles ; rare chez les petits outils. |
| R-47 | S | T3F-28, T4S-04 | N-able, Smetters et Good | Fusionner des rôles montre avant validation les droits gagnés et perdus par chaque personne. | L'aperçu nomme chaque personne et ses écarts. | différenciante : la fusion par union élargit les droits ; l'écran d'aperçu est une déduction à valider. |
| R-48 | S | T3F-20, T3F-25, T4S-09, T1F-24, T3F-22 | Square, GLPI, Salla | Un rôle occupé ne se supprime pas sans réaffecter ses porteurs. | Suppression refusée avec la liste des porteurs et le choix du rôle de remplacement. | retenue : évite des comptes sans droits. |
| R-49 | S | T4S-08, T3F-25, T2F-8 | Square, GLPI | Avant d'enregistrer un rôle modifié, l'écran dit combien de personnes sont touchées et lesquelles. | Message avec noms avant validation. | retenue : trois produits voient le même risque (voir aussi R-48). |
| R-50 | S | T1F-24, T3S-11, T3S-12, T2F-42 | Zoho, Pipedrive, Strapi, Solargraf | Les rôles système sont marqués non modifiables et se dupliquent pour être ajustés. | Les cases d'un rôle système sont en lecture seule avec « Dupliquer ». | retenue : les rôles système sont réappliqués à chaque déploiement (décision du 19/11/2026). |
| R-51 | F | T3F-1, T3F-5, T1S-44, T3F-7 | Fergus, Procore, HubSpot | Un nouveau rôle part d'une copie d'un rôle existant, jamais d'une page vide. | « Dupliquer » sur chaque ligne ; nom à saisir. | retenue. |
| R-52 | S | T1S-43, T1F-31, T1S-19 | Google Admin, OWASP | Créer un rôle signale les rôles proches déjà existants avant de valider. | Un rôle identique ou à un droit près est nommé à la création. | différenciante : freine la prolifération ; Google le dit en consigne, aucun produit lu ne le calcule. |
| R-53 | F | T1F-12, T1F-13, T3S-1, T3S-5 | Jobber | Un petit écart pour une seule personne se règle sur sa fiche, marquée « Personnalisé », sans créer de rôle. | La fiche affiche le rôle, la mention et la liste des écarts, réinitialisables. | différenciante : évite un rôle par cas ; les produits divergent (T3F-14, T3F-8), à trancher avec le fondateur. |
| R-54 | F | T4F-4, T4F-5 | SimplyPrint | Des compléments datés s'ajoutent à un rôle unique au lieu de créer un rôle par combinaison. | Sans objet tant que rejetée : un rôle par personne, aucun complément. | rejetée : une seule source, mécanisme de plus à comprendre. |
| R-55 | S | T1F-2, T3S-19, T1F-44, T1V-1 | Odoo, GitLab (étude) | L'éditeur de rôle montre une ligne par module avec un niveau en mots (aucun, lecture, ses dossiers, tout, gestion), sans héritage caché. | Un rôle se lit en une page, sans identifiant technique. | retenue : registre d'environ 750 lignes illisible en cases ; aucune étude ne tranche matrice contre liste. |
| R-56 | S | T4S-05, T2S-43, T1S-23 | Genesys, uiXpress, WAI-ARIA | Les droits détaillés sont repliés par module, avec compteur, « tout cocher » à trois états et recherche. | Rechercher « export » trouve tous les droits d'export. | retenue : complément de la ligne par module. |
| R-57 | S | T1F-14, T3S-3, T4F-15, T4F-50, T4S-07 | Jobber, Reonic, weclapp | Les dépendances entre droits sont appliquées et dites : un droit bloqué affiche pourquoi. | Cocher « créer un devis » sans « voir les prix » l'active ou explique. | retenue : évite des combinaisons qui ne marchent pas. |
| R-58 | S | T3S-4, T1F-30 | Jobber (capture) | L'effet d'un droit sensible (voir les prix d'achat) est montré par l'écran obtenu. | Une vignette avant/après à côté du droit. | rejetée comme socle : une seule source (anecdote) ; « voir comme » couvre le besoin. |
| R-59 | S | T3F-3, T3F-18, T3V-19, T3V-22, T4F-37 | Fergus, Holded | Prix d'achat, coût et marge sont un droit séparé, nommé en clair et décrit pour chaque rôle. | Chaque rôle dit « voit / ne voit pas les prix d'achat et la marge ». | retenue : six auteurs, et règle produit existante (prix_achat). |
| R-60 | S | T3V-21, T1V-6, T3F-10 | Odoo et ERPNext (forums), Kubernetes | Un droit masqué à l'écran est aussi refusé à l'export, aux rapports et à l'API. | Un compte sans le droit n'obtient la valeur par aucun export. | retenue : exigence de sûreté (aussi refus côté serveur, T3F-10). |
| R-61 | S | T1F-36, T3S-14, T2S-44 | ServiceTitan, Microsoft Entra | Les droits sensibles (comptes, rôles, export, prix, suppression) portent une marque visible. | Chacun a une étiquette et figure en tête de la relecture. | retenue. |
| R-62 | S | T1S-53, T3S-24, T3S-23, T2S-44 | NNG, GitLab Pajamas, Atlassian | Avant d'enregistrer un changement de droits, un résumé dit ce qui est ajouté et retiré, et permet d'annuler. | Le bouton final nomme l'action ; le résumé liste les droits gagnés ou perdus. | retenue : 133 changements dont 66 sur les rôles. |
| R-63 | F | T4S-12, T4S-13, T4S-15, T4S-14 | NNG, Fluent 2, Apple | Libellés courts qui disent le résultat ; interrupteur seulement si l'effet est immédiat, sinon case et « Enregistrer ». | Aucun libellé en question, négation ou « activer » ; pas d'interrupteur avec Enregistrer. | retenue : trois guides concordants. |
| R-64 | B | T2S-40, T2S-41, T2F-30, T2S-42, T3F-38 | SmartSuite, View Admin As, HubSpot | « Voir comme » un rôle ou une personne montre son écran en lecture seule, avec bandeau et sortie. | En mode aperçu, aucune écriture possible ; bandeau permanent. | différenciante : répond à « que voit-il » sans compte d'essai (T2F-31). |
| R-65 | F | T2F-29, T2S-39, T2F-32, T4F-15 | Jira Permission Helper, ERPNext | Depuis la fiche d'une personne, on lit ce qu'elle peut faire et pourquoi un droit manque. | Choisir un droit donne oui ou non et sa cause (rôle, exception, portée). | retenue : deux couches qui se masquent (T2F-34, T2F-36). |
| R-66 | S | T2S-38, T4S-38, T4S-37, T2S-36 | DfE, PatternFly, Carbon | Un écran refusé dit qu'il faut un droit et qui contacter, par son nom. | La page de refus nomme un administrateur et un retour. | retenue : cinq sources. |
| R-67 | S | T2S-35, T2S-37, T2S-48 | GitLab Pajamas, Smashing | Ce qui n'est pas permis est caché ; ce qui est conditionnel est grisé avec l'explication visible sans survol. | Sur téléphone, la raison se lit sans survol. | retenue. |
| R-68 | F | T4F-44, T2S-19 | Attio | Tout utilisateur voit qui sont les administrateurs. | La page « mon compte » les nomme. | différenciante : trivial, sert R-66. |
| R-69 | F | T2F-28, T2F-4, T4V-24, T4V-25 | HubSpot, Pipedrive | Un journal dit qui a changé quel droit ou rôle, pour qui, quand, filtrable par personne et par rôle. | Chaque changement apparaît avec auteur, avant et après. | retenue : environ 10 auteurs et deux produits ; 66 changements de rôles en prod. |
| R-70 | S | T3F-30, T3S-35, T3F-33, T1S-18 | CNIL, DNSSI 2023, NCSC | Une revue datée des comptes et droits (une page : qui, rôle, sensibles, dernière connexion) se valide au moins une fois par an, avec rappel. | Bouton « Revu le … par … » et rappel à échéance. | retenue : neuf comptes, quelques minutes. |
| R-71 | S | T3S-16, T2F-5, T3S-15 | HubSpot (capture), Pipedrive | Un écran de constats chiffrés : comptes sans 2FA, jamais connectés, inactifs, nombre d'administrateurs, rôles vides, chacun avec « Gérer ». | Chaque constat mène à l'écran de correction. | différenciante : la meilleure forme vue ; remplace une page de réglages (à rapprocher de la gouvernance des accès). |
| R-72 | F | T4F-22, T4V-22, T3F-35, T4V-23 | Trello, Xero (demande) | Les comptes inactifs depuis 90 jours sont signalés, sans suppression automatique. | Étiquette « inactif » dans la liste. | retenue : inclus dans la liste et les constats. |
| R-73 | S | T2F-43, T2F-44, T3V-34, T1V-35, T1V-13 | Google, Microsoft | Au moins deux comptes administrateur sont maintenus ; l'écran avertit tant qu'il n'y en a qu'un. | Un seul administrateur : avertissement visible. | retenue : enfermement de l'unique administrateur vécu. |
| R-74 | S | T1F-4, T2S-44, T1S-47, T3S-29 | Odoo, uiXpress, Linear | Impossible de retirer le dernier administrateur ou de se couper soi-même l'accès à la gestion des droits. | La tentative est refusée avec la raison. | retenue. |
| R-75 | S | T2F-27, T1F-25, T2V-27 | Pennylane, Zoho | Personne ne modifie son propre rôle ni son périmètre. | Son propre rôle est en lecture seule sur sa fiche. | retenue : deux produits et un fil de forum ; à concilier avec les deux administrateurs (R-73). |
| R-76 | S | T3F-9, T3F-11, T3F-13, T3F-19, T1S-41 | HubSpot, Google, CompanyCam | On ne peut ni attribuer un droit qu'on n'a pas, ni toucher un compte plus puissant que soi. | Les rôles supérieurs sont grisés avec la raison ; refus côté serveur. | retenue : concorde avec la décision ASEC10. |
| R-77 | S | T3F-37, T3F-38, T3F-40, T3F-39 | HubSpot, forums Nextcloud et GitLab | « Se connecter à la place » est bornée dans le temps, avec motif, bandeau, courriel à la personne, journal, sans modification de droits. | Session expire, personne prévenue, trace des deux côtés. | retenue : un assistant avec consentement existe ; à vérifier à l'écran. |
| R-78 | B | T3S-8, T4S-18, T4S-16, T4S-17 | Jobber, Square | Au téléphone on invite, suspend et déconnecte une personne ; l'éditeur de droits peut rester au bureau. | Ces trois gestes se font à 360 px. | différenciante : urgence hors bureau, mais deux produits seulement (anecdote). |
| R-79 | S | T1S-21, T1S-22, T1S-51, T4S-39 | WCAG 2.2, WAI tableaux | Cibles d'au moins 24 px, en-têtes de tableau balisés et figés, tout utilisable au clavier. | Contrôle d'accessibilité AA sans erreur sur les écrans du module. | retenue : exigence AA. |
| R-80 | S | T4S-36, T4S-37, T3S-25, T3S-26 | NNG, Carbon, Atlassian, GOV.UK | Chaque écran a un état vide, chargement et erreur distincts, erreur courte qui dit quoi faire sans vider les champs. | « Aucun » n'apparaît pas pendant le chargement ; échec d'enregistrement garde la saisie. | retenue. |
| R-81 | B | T4S-44, T4S-45, T4S-46, T4S-47 | Guide français Microsoft, Wikimedia, Apple | Vocabulaire constant (se connecter, se déconnecter, vouvoiement) ; adresses, identifiants et chiffres restent de gauche à droite en arabe. | Aucun libellé anglais ni double terme pour la même chose. | retenue pour le français ; l'arabe n'est pas demandé pour ce module (équipe en français). |
| R-82 | B | T3F-51, T3S-39 | Linear (capture), Google passkeys | La page « Sécurité » de chacun est sobre : cette session en tête, une ligne par appareil, « Tout révoquer », peu de couleur. | Une colonne, un seul élément coloré pour la session courante. | différenciante : référence de beauté vue. |
| R-83 | B | T3S-11, T4S-39 | Pipedrive, Strapi (captures) | La liste des rôles est calme : nom, phrase, nombre de personnes, une action principale. | Une ligne par rôle, un seul bouton plein à l'écran. | différenciante : beauté par sobriété ; deux captures seulement. |
| R-84 | B | T2F-19, T4S-21, T4S-22 | Slack, WorkOS | Connexion sans mot de passe par code courriel ou QR depuis l'ordinateur. | Sans objet tant que rejetée : on entre avec mot de passe ou clé d'accès. | rejetée : ajoute une dépendance au courriel ; clé d'accès et gestionnaire couvrent le confort. |

## Contradictions avec les décisions ASEC

Les décisions ne sont pas rouvertes ; seul l'accord ou l'écart avec les sources est noté.

| décision | ce qu'elle dit | ce que disent les sources | verdict |
|---|---|---|---|
| ASEC4, verrou compte+IP | 10 échecs consécutifs, 15 minutes, couple (compte, IP), superuser compris ; verrou société opt-in sur le compte entier | OWASP : rattacher le compteur au compte et non à l'IP, et éviter le déni de service (T1S-11) ; NIST : plafond par compte, 100 au plus (T1S-06) ; NCSC et WSTG : 5 à 10 essais, 5 à 30 minutes (T1S-26, T3S-28) ; Keycloak signale le risque de blocage volontaire (T4S-29) ; WSTG : l'administrateur doit garder un moyen de reprise (T3S-29) | **Écart** avec OWASP et la lettre de NIST sur la clé du compteur (des essais répartis sur plusieurs IP ne sont pas bornés par le plancher, si le verrou société n'est pas activé) ; le choix répond au risque de déni de service que OWASP nomme aussi. **Accord** sur le seuil et la durée. |
| ASEC14, même réponse que faux | compte verrouillé : mot de passe non vérifié, 401 générique, tentative comptée | Accord : OWASP, WSTG, ASVS 6.3.8, Keycloak (T1S-10, T3S-27, T3S-31, T4S-28), ANSSI sur le facteur en MFA (T2S-05). Contraire : NIST demande de dire l'attente et les essais restants (T1S-05) ; Microsoft Entra et PatternFly disent le verrouillage (T2S-20, T2S-19) | **Écart avec NIST** (et deux produits), **accord avec OWASP** : les publications se contredisent entre elles. R-09 et R-10 compensent sans rien révéler. |
| ASEC11, droits par module et agenda | Commercial et Technicien replanifient (garde en lecture du module reporting) ; rapports sauvegardés, config et alertes réservés ; devis vers chantier par `ventes_creer` | Refus par défaut et revue (T1S-18), application côté serveur (T3F-10) ; une lecture qui autorise une écriture n'est traitée par aucune source lue | Pas de contradiction lue. Pour l'éditeur de rôles : un niveau « lecture » qui permet de replanifier devra le dire (R-55). |
| ASEC10, comptes et Admin Ventes | Admin Ventes lit les comptes sans les écrire ; Commercial responsable, Technicien responsable et Responsable gardent `users_gerer` | Accord avec le moindre privilège et la délégation bornée (T1S-41, T3F-11, T3F-19). Microsoft conseille peu d'administrateurs (T1S-38), Sage et Jira au moins deux (T1V-13, T3V-34) | Pas de contradiction. À vérifier : que ces trois rôles ne puissent pas agir sur un compte plus puissant (T3F-19). |
| ASEC48, CORS et adresse d'administration | origines par défaut, URL admin Django personnalisée | Aucune source lue sur ce point | Non touchée. |
| D-ASEC-50, exports et suppression au rôle Responsable | `sav_export`, `installation_export`, `ventes_supprimer` | ServiceTitan impose le second facteur aux droits d'export et de finance (T1F-36) ; ServiceM8 le redemande aux exports (T1F-32) | Pas de contradiction ; les sources ajoutent une protection (R-21). |
| Portée du « Commercial responsable » (19/11/2026) | voit tous les enregistrements ; prix d'achat masqués par leurs codes ; rôles système réappliqués à chaque déploiement, donc à changer dans le code | « Voir » séparé de « faire » (T2F-8), portée posée à part de la capacité (T1F-26), prix masqués selon le métier (T2F-41, T4F-37), rôles système non modifiables (T1F-24, T3S-11) | Accord. Conséquence d'écran : les rôles système doivent apparaître en lecture seule, sinon une modification est écrasée au déploiement. |

## Affirmations qui changent l'écran

240 points de donnée cités comme preuve dans une ligne « retenue » ou « différenciante », à rouvrir par un vérificateur indépendant.

T1F-2, T1F-4, T1F-6, T1F-7, T1F-8, T1F-9, T1F-10, T1F-11, T1F-12, T1F-13, T1F-14, T1F-16, T1F-17, T1F-18, T1F-19, T1F-24, T1F-25, T1F-27, T1F-29, T1F-30, T1F-31, T1F-32, T1F-36, T1F-39, T1F-40, T1F-44, T1S-01, T1S-02, T1S-03, T1S-04, T1S-08, T1S-09, T1S-10, T1S-12, T1S-15, T1S-18, T1S-19, T1S-20, T1S-21, T1S-22, T1S-23, T1S-26, T1S-27, T1S-33, T1S-34, T1S-36, T1S-41, T1S-43, T1S-44, T1S-47, T1S-51, T1S-53, T1V-1, T1V-6, T1V-13, T1V-33, T1V-34, T1V-35, T2F-1, T2F-2, T2F-3, T2F-4, T2F-5, T2F-6, T2F-8, T2F-11, T2F-16, T2F-20, T2F-23, T2F-24, T2F-27, T2F-28, T2F-29, T2F-30, T2F-32, T2F-39, T2F-41, T2F-42, T2F-43, T2F-44, T2F-45, T2S-13, T2S-16, T2S-17, T2S-18, T2S-19, T2S-21, T2S-22, T2S-24, T2S-25, T2S-30, T2S-31, T2S-32, T2S-35, T2S-36, T2S-37, T2S-38, T2S-39, T2S-40, T2S-41, T2S-42, T2S-43, T2S-44, T2S-48, T2V-10, T2V-24, T2V-25, T2V-27, T3F-1, T3F-3, T3F-5, T3F-7, T3F-9, T3F-10, T3F-11, T3F-12, T3F-13, T3F-18, T3F-19, T3F-20, T3F-22, T3F-25, T3F-27, T3F-28, T3F-29, T3F-30, T3F-31, T3F-33, T3F-35, T3F-36, T3F-37, T3F-38, T3F-39, T3F-40, T3F-50, T3F-51, T3S-1, T3S-2, T3S-3, T3S-5, T3S-8, T3S-10, T3S-11, T3S-12, T3S-14, T3S-15, T3S-16, T3S-19, T3S-21, T3S-22, T3S-23, T3S-24, T3S-25, T3S-26, T3S-27, T3S-29, T3S-30, T3S-31, T3S-32, T3S-33, T3S-35, T3S-36, T3S-39, T3V-19, T3V-21, T3V-22, T3V-34, T4F-1, T4F-2, T4F-3, T4F-6, T4F-9, T4F-14, T4F-15, T4F-16, T4F-17, T4F-18, T4F-19, T4F-20, T4F-21, T4F-22, T4F-23, T4F-24, T4F-25, T4F-26, T4F-27, T4F-29, T4F-30, T4F-33, T4F-34, T4F-35, T4F-36, T4F-37, T4F-38, T4F-39, T4F-44, T4F-50, T4S-04, T4S-05, T4S-07, T4S-08, T4S-09, T4S-10, T4S-12, T4S-13, T4S-14, T4S-15, T4S-16, T4S-17, T4S-18, T4S-23, T4S-24, T4S-26, T4S-27, T4S-31, T4S-32, T4S-34, T4S-35, T4S-36, T4S-37, T4S-38, T4S-39, T4S-41, T4S-42, T4S-43, T4S-44, T4S-45, T4S-46, T4S-47, T4V-1, T4V-20, T4V-21, T4V-22, T4V-23, T4V-24, T4V-25, T4V-26, T4V-27, T4V-28, T4V-38

## Reste

296 autres points de donnée des douze fichiers.

**roles-T1-facilite-beaute.md** : T1S-05, T1S-06, T1S-07, T1S-11, T1S-13, T1S-14, T1S-16, T1S-17, T1S-24, T1S-25, T1S-28, T1S-29, T1S-30, T1S-31, T1S-32, T1S-35, T1S-37, T1S-38, T1S-39, T1S-40, T1S-42, T1S-45, T1S-46, T1S-48, T1S-49, T1S-50, T1S-52, T1S-54, T1S-55, T1S-56

**roles-T1-fonctions.md** : T1F-1, T1F-3, T1F-5, T1F-15, T1F-20, T1F-21, T1F-22, T1F-23, T1F-26, T1F-28, T1F-33, T1F-34, T1F-35, T1F-37, T1F-38, T1F-41, T1F-42, T1F-43, T1F-45

**roles-T1-voix.md** : T1V-2, T1V-3, T1V-4, T1V-5, T1V-7, T1V-8, T1V-9, T1V-10, T1V-11, T1V-12, T1V-14, T1V-15, T1V-16, T1V-17, T1V-18, T1V-19, T1V-20, T1V-21, T1V-22, T1V-23, T1V-24, T1V-25, T1V-26, T1V-27, T1V-28, T1V-29, T1V-30, T1V-31, T1V-32, T1V-36, T1V-37, T1V-38, T1V-39, T1V-40, T1V-41

**roles-T2-facilite-beaute.md** : T2S-01, T2S-02, T2S-03, T2S-04, T2S-05, T2S-06, T2S-07, T2S-08, T2S-09, T2S-10, T2S-11, T2S-12, T2S-14, T2S-15, T2S-20, T2S-23, T2S-26, T2S-27, T2S-28, T2S-29, T2S-33, T2S-34, T2S-45, T2S-46, T2S-47

**roles-T2-fonctions.md** : T2F-7, T2F-9, T2F-10, T2F-12, T2F-13, T2F-14, T2F-15, T2F-17, T2F-18, T2F-19, T2F-21, T2F-22, T2F-25, T2F-26, T2F-31, T2F-33, T2F-34, T2F-35, T2F-36, T2F-37, T2F-38, T2F-40

**roles-T2-voix.md** : T2V-1, T2V-2, T2V-3, T2V-4, T2V-5, T2V-6, T2V-7, T2V-8, T2V-9, T2V-11, T2V-12, T2V-13, T2V-14, T2V-15, T2V-16, T2V-17, T2V-18, T2V-19, T2V-20, T2V-21, T2V-22, T2V-23, T2V-26, T2V-28, T2V-29, T2V-30, T2V-31, T2V-32, T2V-33

**roles-T3-facilite-beaute.md** : T3S-4, T3S-6, T3S-7, T3S-9, T3S-13, T3S-17, T3S-18, T3S-20, T3S-28, T3S-34, T3S-37, T3S-38, T3S-40

**roles-T3-fonctions.md** : T3F-2, T3F-4, T3F-6, T3F-8, T3F-14, T3F-15, T3F-16, T3F-17, T3F-21, T3F-23, T3F-24, T3F-26, T3F-32, T3F-34, T3F-41, T3F-42, T3F-43, T3F-44, T3F-45, T3F-46, T3F-47, T3F-48, T3F-49, T3F-52, T3F-53, T3F-54

**roles-T3-voix.md** : T3V-1, T3V-2, T3V-3, T3V-4, T3V-5, T3V-6, T3V-7, T3V-8, T3V-9, T3V-10, T3V-11, T3V-12, T3V-13, T3V-14, T3V-15, T3V-16, T3V-17, T3V-18, T3V-20, T3V-23, T3V-24, T3V-25, T3V-26, T3V-27, T3V-28, T3V-29, T3V-30, T3V-31, T3V-32, T3V-33

**roles-T4-facilite-beaute.md** : T4S-01, T4S-02, T4S-03, T4S-06, T4S-11, T4S-19, T4S-20, T4S-21, T4S-22, T4S-25, T4S-28, T4S-29, T4S-30, T4S-33, T4S-40

**roles-T4-fonctions.md** : T4F-4, T4F-5, T4F-7, T4F-8, T4F-10, T4F-11, T4F-12, T4F-13, T4F-28, T4F-31, T4F-32, T4F-40, T4F-41, T4F-42, T4F-43, T4F-45, T4F-46, T4F-47, T4F-48, T4F-49, T4F-51, T4F-52, T4F-53

**roles-T4-voix.md** : T4V-2, T4V-3, T4V-4, T4V-5, T4V-6, T4V-7, T4V-8, T4V-9, T4V-10, T4V-11, T4V-12, T4V-13, T4V-14, T4V-15, T4V-16, T4V-17, T4V-18, T4V-19, T4V-29, T4V-30, T4V-31, T4V-32, T4V-33, T4V-34, T4V-35, T4V-36, T4V-37, T4V-39, T4V-40
