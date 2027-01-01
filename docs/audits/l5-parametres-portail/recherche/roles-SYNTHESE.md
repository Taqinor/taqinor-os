# Rôles et connexion — SYNTHÈSE de la recherche (L5, 01/01/2027)

Module : connexion, comptes, rôles et droits (`apps/roles`, `authentication`, écrans `pages/Login.jsx` et `pages/admin/`).
Surface de sécurité. Méthode : `.claude/skills/go-deep/L5.md` § 3 bis et `../brief-recherche.md`. Rien n'est construit ici :
ce document fonde les maquettes et les tâches du lot suivant.

## En dix lignes
1. Sept tours de recherche (le plafond du brief), 21 lanes `sonnet`, environ 640 recherches, environ 720 pages LUES,
   environ 120 captures d'écran regardées, 810 points de donnée. Arrêt au plafond, pas à 5 % : le dernier tour apportait
   encore 9 thèmes neufs sur 48, mais des détails ou des anecdotes (journal en fin de fichier).
2. Recontrôle par des agents neufs : 416 affirmations qui changent l'écran rouvertes, 386 tenues (92,8 %), 22 déformées et
   corrigées ici, aucune inventée, 8 non rouvertes (`roles-recontrole.md`).
3. Le fait le plus solide du côté des produits : **peu de rôles, nommés par métier, chacun décrit par une phrase « peut / ne
   peut pas », créés par copie** ; l'écart d'une seule personne se règle sur sa fiche chez certains (Jobber), jamais chez
   d'autres (Toast). 33 rôles pour 9 comptes va à l'opposé de toutes les références lues ; aucune voix d'une équipe de
   moins de dix personnes dans ce cas n'a été trouvée en sept tours (un seul récit : 80 personnes, de 171 à 32 rôles).
4. Ce que les gens disent le plus : on redemande trop souvent la connexion et le code (plus de 45 auteurs, très concentrés
   sur un éditeur) ; un droit trop gros oblige à montrer l'argent, la paie ou les prix pour permettre une tâche (plus de 20
   auteurs) ; « supprimer » devrait être séparé de « modifier » (environ 25) ; après un départ les accès restent ouverts
   (environ 14) ; le seul administrateur ou le seul téléphone enferme tout le monde dehors (environ 15).
5. Les recommandations publiées se contredisent sur quatre points : longueur du mot de passe, expiration, durée de session,
   dire ou non qu'un compte est verrouillé. Ce sont des décisions à poser au fondateur, pas des faits.
6. Deux décisions ASEC sont touchées sans être rouvertes : ASEC4 (verrou par compte + IP) s'écarte d'OWASP, qui rattache
   le compteur au compte ; ASEC14 (même réponse qu'un mauvais mot de passe) suit OWASP et l'ASVS et s'écarte d'un conseil
   d'ergonomie de NIST. Détail plus bas.
7. Beauté : les écrans jugés les plus soignés sont sobres (une colonne, un seul bouton plein, trois tailles de texte, le
   sensible dit en mots). C'est un jugement à l'œil sur captures ; aucune étude ne compare des éditeurs de rôles.
8. Tableau final : 112 exigences candidates (67 retenues, 32 différenciantes, 13 rejetées), chacune avec sa preuve lue et recontrôlée, son critère « fait quand » et son
   statut. Les lignes où les sources s'opposent sont listées sous « Décisions à poser au fondateur ».
9. Non couvert : aucune voix vécue du Maroc ou du Maghreb, presque rien en arabe, presque rien d'employés non
   administrateurs, rien d'installateurs solaires ; Reddit et plusieurs centres d'aide refusent les lecteurs automatiques.
10. L'existant n'a PAS été lu à l'écran (étape 0 du lot suivant) : tout « écart » ci-dessous est « probable, à vérifier ».

## Notre usage aujourd'hui (ce qui est connu sans l'écran)
- Production, lecture du 01/01/2027 (`../usage-prod.md`) : 33 rôles pour 9 comptes (6 actifs, 2 jamais connectés) ; 66 des
  133 changements de réglages jamais faits dans l'ERP portent sur les rôles, 12 sur les utilisateurs, par 4 personnes.
- Code (repéré le 01/01/2027, non étudié) : une page de connexion avec second facteur TOTP facultatif par personne ; un écran
  des utilisateurs et un éditeur de rôles (environ 900 lignes chacun) ; une page « sécurité et identité » ; une page
  « gouvernance des accès » ; un assistant « se connecter à la place » avec consentement ; un registre de droits d'environ
  750 lignes. Les rôles système sont réappliqués à chaque déploiement (décision du 19/11/2026).
- Non fait, dû au lot suivant (§ 3 bis, étape 0) : lecture de chaque écran avec chaque rôle, et coût d'interaction des trois
  tâches principales (se connecter le matin ; créer un compte pour un nouveau ; corriger « il ne voit pas X »).

## Axe FONCTIONS

**Ce que font les meilleurs** (produits lus en profondeur : Odoo, Jobber, Zoho Books, ServiceM8, Pipedrive, HubSpot, Google
Workspace, Microsoft 365, Shopify, Linear, Reonic, Kimai, Help Scout, Business Central ; une cinquantaine survolés)
- Rôles : un petit nombre de rôles prêts, nommés par métier, décrits en mots ; nouveau rôle par copie ; rôles système non
  modifiables mais duplicables ; nombre de personnes par rôle ; un rôle porté ne se supprime pas sans réaffecter (ou se
  désactive) ; prix d'achat, coût et marge en droit séparé ; « supprimer » séparé de « modifier ».
- Comptes : invitation par lien, la personne choisit son mot de passe ; invitation « en attente » ou « expirée » visible,
  qu'on renvoie ou annule (durées lues : 7 jours, 30 jours, 6 semaines — pas de norme) ; suspendre est réversible et distinct
  de supprimer ; au départ, réaffecter les dossiers puis couper sessions et jetons ; un successeur reçoit un compte neuf.
- Connexion et sessions : second facteur avec codes de secours et réinitialisation par un collègue habilité ; appareil
  mémorisé pour une durée dite ; liste de ses appareils avec déconnexion ; déconnexion de quelqu'un par l'administrateur ;
  identité redemandée pour les gestes lourds (GitHub, ServiceM8 et deux autres).
- Comprendre et surveiller : « que peut cette personne et pourquoi » (Jira, ERPNext, Reonic) ; « voir comme » avec bandeau
  (SmartSuite, Quickbase) ; journal des changements de droits (HubSpot ; Pipedrive en formule supérieure) ; écran de
  constats chiffrés (comptes sans second facteur, jamais connectés, inactifs) ; au moins deux administrateurs (Google,
  Microsoft) ; on n'attribue pas un droit qu'on n'a pas.
- Quand le logiciel gagne un droit : trois comportements lus (activé tout seul, jamais donné aux rôles créés, livré éteint
  avec sa liste) et des plaintes de surprise ; aucun produit lu ne l'annonce dans l'écran des rôles.

**Écart probable, à vérifier à l'écran** : 33 rôles pour 9 comptes ; 2 comptes jamais connectés sans état visible ;
un registre de 750 lignes présenté en cases ; pas de réponse directe à « pourquoi ne voit-il pas X ».

**Proposition** : ramener les rôles à quelques rôles métier décrits en une phrase (R-43, R-44, R-50, R-51), outiller le
nettoyage des 33 (R-45, R-46, R-47, R-89), rendre lisible « qui peut quoi et pourquoi » (R-34, R-35, R-65), suivre les
changements (R-62, R-69, R-85 à R-87), et traiter le départ d'une personne comme un parcours (R-36 à R-40).

## Axe FACILITÉ et sécurité

**Ce que disent les recommandations publiées (ouvertes et citées dans les fichiers de lane, recontrôlées mot à mot)**
- D'accord entre elles : laisser coller et le gestionnaire de mots de passe (NIST SP 800-63B-4, WCAG 2.2 3.3.8) ; pouvoir
  afficher le mot de passe ; un message unique qui ne dit pas si le compte existe, à la connexion comme à la récupération
  (OWASP, ASVS 5.0 6.3.8) ; lien de récupération à usage unique qui expire ; codes de secours ; couper les sessions à la
  désactivation (ASVS 7.4.2) ; comptes nominatifs et revue au moins annuelle des droits (CNIL, DNSSI 2023 du Maroc, NCSC).
- En désaccord : voir « Désaccords entre sources publiées » ci-dessous.

**Ce que mesurent les études lues** : mémoriser l'appareil 30 jours supprime environ 70 % des demandes de second facteur
(Reynolds et al., USENIX) ; l'enrôlement et la récupération sont les points de casse ; les jauges de mot de passe courantes
n'augmentent pas la résistance de façon significative ; montrer le RÉSULTAT des droits (qui peut quoi) plutôt que la liste
des règles réussit mieux sur cinq tâches et moins bien sur une sixième (étudiants, ligne de commande) ; voir les accès près
de l'objet aide à repérer les erreurs. Aucune étude ne porte sur l'éditeur de rôles d'un logiciel de gestion.

**Ce que disent les utilisateurs** (auteurs distincts, ordre de grandeur ; détail et langues dans les fichiers `voix`)
| thème | auteurs | remarque |
|---|---|---|
| Reconnexion et code redemandés trop souvent | 45 et plus | très concentré sur la boîte à idées d'un éditeur (Xero) |
| Droits trop gros : permettre une tâche montre argent, paie, prix | 20 et plus | anglais et français |
| « Supprimer » à séparer de « modifier » | environ 25 | anglais et espagnol |
| Accès et mots de passe restés valables après un départ | environ 14, plus 2 sondages de vendeurs | anglais et arabe |
| Enfermé dehors (seul administrateur, téléphone perdu ou changé, courriel jamais reçu) | environ 15 | |
| Comptes ou mots de passe partagés | environ 10, plus des sondages | un praticien le défend |
| « Admin pour tout le monde » | 12 et plus | surtout des droits sur des ordinateurs |
| Historique « qui a changé quel droit » réclamé | environ 10 | un seul fil |
| Masquer coût, marge, salaire | 6 | anglais et arabe |
| La coupure de session détruit la saisie | environ 5 | |
| Un rôle à choisir plutôt que des cases (aimé) | 6 à 7 | sous des annonces d'éditeur : auditoire acquis |
| Trop de rôles dans une très petite équipe | 0 | un seul récit, 80 personnes : anecdote |

**Écart probable, à vérifier à l'écran** : second facteur facultatif alors que des comptes portent des droits sensibles ;
pas d'écran « mes appareils » connu ; rien d'établi sur la durée de session ni sur le retour à la page après reconnexion.

**Proposition** : une connexion qui ne gêne pas le matin (R-02, R-03, R-20, R-29, R-30), une reprise qui ne dépend pas d'une
seule personne ni d'un seul canal (R-11 à R-14, R-22, R-23, R-73, R-74), le second facteur là où est le risque (R-21, R-24),
des refus qui disent quoi faire (R-09, R-66, R-67), et la revue annuelle en une page (R-70, R-71).

## Axe BEAUTÉ

Tout ce qui suit est un jugement à l'œil sur des captures regardées par les lanes (environ 120), recontrôlé sur image pour le
tour 7 ; aucune mesure d'utilisateurs. Les écrans de TAQINOR OS n'ont pas été regardés.

**Écrans de référence nommés** (adresses des images et des pages : sections « Écrans de référence vus » de
`roles-T3-`, `roles-T4-`, `roles-T5-`, `roles-T6-` et `roles-T7-facilite-beaute.md`)
- Connexion : Login.gov, Evervault, Dust, Cloudflare (nouvelle page), AWS (nouvelle page) ; au téléphone et en français :
  CIBTP & Moi (guide PDF). Contre-exemples décoratifs et sombres : Huly, Unkey.
- Membres, rôles, droits : Mercury, Langdock, Rize (panneau de rôle), Cloudflare Members, Pipedrive et Strapi (liste des
  rôles), Linear (page sécurité et sessions), HubSpot (constats de sécurité chiffrés), PostHog (une ligne par module avec un
  niveau en mots), Microsoft 365 (comparaison de rôles), Jobber (effet d'un droit montré avant / après).
  Contre-exemple : HighLevel (grille complète, icône de corbeille sur chaque ligne).

**Ce qui revient sur les écrans jugés les plus soignés** (corrigé par le recontrôle des images)
- Connexion : une colonne étroite ; logo, titre court, au plus une phrase ; un seul bouton plein en pleine largeur, les
  autres à contour ; environ trois tailles de texte et deux graisses ; ni photo ni illustration. « Une seule couleur
  d'accent » vaut pour la plupart, pas pour AWS (bouton et liens noirs). Aucun état d'erreur n'a été vu en image.
- Listes de personnes et de rôles : filets horizontaux seuls, rôle en texte, état en pastille discrète, une action
  principale ; rangées à deux niveaux de texte chez Mercury, Netlify et Dust (une seule ligne chez Cloudflare Members) ;
  le sensible dit en mots (« Always has every permission », « No access to bank accounts »).
- Chiffres de systèmes de design (Carbon, Cloudscape, Atlassian) : corps 14 px, en-têtes 14 px en graisse 600, 12 px pour
  l'accessoire ; hauteurs de rangée de 24 à 64 px selon le nombre de lignes ; la densité compacte ne réduit pas les messages.

**Mots d'ambiance proposés** : calme, net, rassurant, rangé — et « chaleureux » à doser (CIBTP). Le cinématographique
(sombre, décor) convient mal à un outil utilisé toute la journée.

**Écart probable** : inconnu tant que les écrans ne sont pas regardés à côté des références (étape suivante, par paires).

**Proposition** : R-01, R-82, R-83, R-90, R-93, R-103 à R-106 ; les références ci-dessus servent de paires pour les juges.

## Désaccords entre sources publiées (à décider, jamais à trancher par la recherche)
| sujet | positions lues |
|---|---|
| Longueur minimale du mot de passe | NIST : 15 seul, 8 avec second facteur · NCSC / GOV.UK : 8 · ANSSI : 9 à 11, 12 à 14, 15 et plus selon la sensibilité · CNIL : entropie, ou 8 avec blocage |
| Expiration et composition | NIST, NCSC : ni l'une ni l'autre · ANSSI, CNIL : expiration gardée pour les comptes d'administration (1 à 3 ans chez l'ANSSI), composition encore recommandée par l'ANSSI · DNSSI 2023 (Maroc) : « changement périodique » à définir ; elle vise l'État et les infrastructures d'importance vitale, pas d'office une PME |
| Durée de session | OWASP : inactivité 15 à 30 min pour les applications sensibles · NIST (AAL2) : 1 h d'inactivité · Google Workspace : 14 jours par défaut · Microsoft : trop redemander nuit à la sécurité · les utilisateurs : plainte n° 1 |
| Dire qu'un compte est verrouillé | OWASP, ASVS 6.3.8, Keycloak : même réponse · NIST (section informative), Microsoft Entra, PatternFly : dire l'attente |
| Seuil de verrouillage | NCSC, WSTG : 5 à 10 essais, 5 à 30 min · Centre canadien (organisations à bénévoles) : 3 à 5 essais, déblocage par l'administration · NIST : 100 au plus |
| Double saisie du nouveau mot de passe | OWASP : oui · GOV.UK, NNG : non, un bouton « Afficher » |
| SMS comme second facteur | OWASP, ANSSI : déconseillé · plusieurs produits métier l'utilisent ; un fil rapporte des codes non livrés en Afrique de l'Ouest (anecdote) |

## Décisions ASEC : où la recherche s'accorde, où elle s'écarte
Les décisions de `docs/claude-memory/asec-decisions-fondateur.md` ne sont PAS rouvertes. Ce tableau dit seulement ce que les
sources lues en disent.

| décision | ce que disent les sources | accord ou écart |
|---|---|---|
| **ASEC4** — verrou (compte, IP), 10 échecs, 15 min, superuser compris | OWASP : rattacher le compteur au COMPTE et non à l'adresse (T1S-11) ; NIST : plafond par compte (T1S-06) ; NCSC et WSTG : 5 à 10 essais, 5 à 30 min (T1S-26, T3S-28) ; Centre canadien : 3 à 5 essais et déblocage par l'administration (T6S-10) ; Keycloak signale qu'un verrou par compte permet de bloquer quelqu'un exprès (T4S-29) ; Tryton limite aussi par adresse (T5F-17) | **Écart** sur la clé du compteur : des essais répartis sur plusieurs adresses ne sont pas bornés par le plancher (sauf verrou société activé). Le choix du fondateur répond au risque de blocage volontaire que les mêmes sources nomment. **Accord** sur 10 essais et 15 min avec NCSC et WSTG ; **écart** avec le Centre canadien. |
| **ASEC14** — compte verrouillé : même réponse qu'un mauvais mot de passe | Pour : OWASP, WSTG, ASVS 6.3.8, Keycloak (T1S-10, T3S-27, T3S-31, T4S-28). Contre : conseil d'ergonomie de NIST, en section informative (T1S-05), Microsoft Entra et PatternFly (T2S-20, T2S-19) | **Accord** avec OWASP et l'ASVS ; **écart** avec un conseil non obligatoire de NIST et deux produits. Les exigences R-09 (le message générique dit toujours quoi faire) et R-10 (l'administrateur voit et lève le blocage) compensent sans rien révéler. |
| **ASEC10** — Admin Ventes lit les comptes sans les écrire | Délégation bornée : on n'attribue pas plus que ce qu'on a (HubSpot, Google, CompanyCam, Kimai : T3F-9, T3F-11, T3F-13, T5F-12) ; Stripe n'appuie que « pas de rôle supérieur au sien » | **Accord**. À vérifier à l'écran : les trois rôles qui gardent `users_gerer` ne peuvent pas agir sur un compte plus puissant (R-76). |
| **ASEC11** — replanifier l'agenda sous une garde de lecture | Aucune source ne traite une lecture qui autorise une écriture ; un éditeur a des droits « indirects » (T5F-22) | Pas de contradiction. L'éditeur de rôles devra le dire en clair (R-55, R-57). |
| **D-ASEC-50** — exports et suppression au Responsable | Suppression séparée de la modification, très demandée (environ 25 auteurs) ; un éditeur annonce le second facteur imposé aux droits à risque (ServiceTitan, annonce) | **Accord** ; les sources ajoutent une protection possible (R-21, R-96). |
| **Portée du « Commercial responsable »** (19/11/2026) et rôles système réappliqués | Rôles système non modifiables et duplicables chez Zoho, Pipedrive, Strapi ; plaintes quand une mise à jour change des droits sans le dire (T6F-35, T7F-8, T7F-9) | **Accord**. Conséquence d'écran : un rôle système se montre en lecture seule (R-50) et un changement fait par le code s'annonce (R-85, R-87). |
| **ASEC48** — CORS et adresse d'administration | Aucune source lue | Non touchée. |

Recontrôle des points cités dans ce tableau ASEC : 16 sur 22 ont été rouverts par les agents de recontrôle et tiennent. T1S-11 (OWASP : compteur rattaché au compte et non à l'adresse) a été rouvert par l'orchestrateur le 01/01/2027 et tient mot pour mot (« associated with the account itself, rather than the source IP address »). T1S-06, T2S-20, T3S-28, T4S-28 et T4S-29 ont été lus par leur lane mais PAS rouverts au recontrôle : à rouvrir avant de s'en servir pour une décision.

## Tableau des exigences

Après recontrôle (`roles-recontrole.md`). Axe : F fonctions, S facilité et sécurité, B beauté. Preuves : 8 identifiants au plus ; † = page rouverte, point jugé déformé, gardé dans sa formulation corrigée ; ° = identifiant non recontrôlé (preuve secondaire). « Anecdote » : moins de trois sources distinctes.

| id | axe | preuve (n° de points) | référence nommée | exigence observable | « fait quand » | retenue, différenciante ou rejetée et pourquoi |
|---|---|---|---|---|---|---|
| R-01 | B | T1S-36, T2S-16, T2S-18, T7S-2, T7S-4, T7S-10, T7S-12, T7S-13 | PatternFly, IBM Carbon, Login.gov | L’écran de connexion tient en une colonne étroite (carte ou non), logo, titre court, une méthode mise en avant avec le seul bouton plein, les autres à contour ; erreurs sous le champ, sans saut. | À 360 px, champs et bouton visibles sans défilement horizontal, un seul bouton plein, rien ne bouge à l’erreur. | **retenue** : Écran quotidien, sur téléphone. La couleur d’accent sur bouton et liens n’est pas un trait commun (AWS : noirs). Contre-exemples à deux boutons ou gris : T7S-14, T7S-15. |
| R-02 | S | T1S-03, T1S-20, T1S-33, T6S-17, T6S-16 | NIST 800-63B-4, WCAG 2.2 (3.3.8) | Mot de passe et code se collent et se remplissent par le gestionnaire de mots de passe. | Coller fonctionne sur chaque champ ; attributs username, current-password, new-password, one-time-code présents. | **retenue** : Accessibilité AA et sécurité (chez NIST, le collage est un « SHOULD »). |
| R-03 | S | T1S-04, T1S-34, T1S-27, T7S-10 | GOV.UK « Password input » | Un bouton « Afficher » est à côté de chaque champ de mot de passe, masqué par défaut. | Le bouton bascule l’affichage et porte un libellé lu par le lecteur d’écran. | **retenue** : La frappe sur téléphone est lente. Le passage NIST est en section informative. |
| R-04 | S | T2S-18 | PatternFly | Une alerte dit que les majuscules sont verrouillées dans le champ de mot de passe. | Verr. maj activé et champ actif : le message apparaît. | **rejetée** : Une seule source, confort mineur ; à prendre si gratuit. |
| R-05 | S | T1S-01, T1S-02, T1S-09, T5S-12 | NIST 800-63B-4 | Le choix du mot de passe affiche une seule règle de longueur, sans composition, et dit pourquoi un mot de passe est refusé ; pas de jauge en couleur seule. | Mot de passe trop court ou connu pour avoir fuité : refusé avec sa raison ; aucune exigence de majuscule ou symbole. | **retenue** : Le nombre (8 à 15) reste à fixer ; ANSSI recommande encore la composition ; composition en usage chez Skello (T5F-18). |
| R-06 | S | T1S-02, T1S-26 | NIST, NCSC | Aucun changement périodique de mot de passe n’est imposé aux comptes ordinaires. | Aucun écran d’expiration après N mois pour un compte non administrateur. | **retenue** : ANSSI et CNIL gardent l’expiration pour les comptes sensibles ; GLPI l’offre encore (T5F-37) : à trancher pour les administrateurs. |
| R-07 | S | T1S-27, T2S-33, T2S-34° | GOV.UK Accounts | Le nouveau mot de passe se saisit une seule fois, avec « Afficher ». | Pas de champ « confirmer ». | **rejetée** : Sources contraires (OWASP : double saisie, T1S-13°) et gain faible à cette taille. |
| R-08 | S | T1S-10, T3S-27, T3S-31 | OWASP WSTG, ASVS 6.3.8 | Identifiant inconnu, mauvais mot de passe et compte verrouillé donnent le même message. | Les trois cas montrent un texte et une réponse identiques. | **retenue** : Conforme à ASEC14. Le conseil contraire de NIST (dire l’attente et les essais restants) est en section informative, pas une obligation. |
| R-09 | S | T3S-29, T2S-19, T2S-38 | PatternFly, DfE (GOV.UK) | Le message générique d’échec dit toujours, à tous, quoi faire : réessayer plus tard, mot de passe oublié, qui contacter. | Le même texte d’aide figure sous toute erreur de connexion, sans révéler l’état du compte. | **retenue** : Compense l’absence de message de verrouillage voulue par ASEC14. |
| R-10 | S | T3S-29, T2S-21, T5F-28, T6S-10, T5F-6 | OWASP WSTG, Microsoft Entra | L’administrateur voit sur la ligne de la personne qu’un compte est bloqué et peut le débloquer. | La liste marque le compte bloqué ; un geste le débloque, tracé. | **retenue** : Renforcée au tour 5-6 ; écran administrateur seulement, sans effet sur la réponse de connexion. |
| R-11 | S | T1S-12, T4S-24, T5F-18, T6S-15, T1V-35 | OWASP Forgot Password | « Mot de passe oublié » répond pareil que le compte existe ou non, envoie un lien à usage unique qui expire ; les renvois sont limités et la limite est dite. | Même écran dans les deux cas ; le lien ne sert qu’une fois ; pas de connexion automatique après. | **retenue** : Base de la reprise. |
| R-12 | S | T4S-27, T4S-24, T4S-23, T5S-24, T5S-25, T5F-19 | Jobber, Todoist, GOV.UK | Un lien ou code expiré le dit, propose d’en renvoyer un sur le même écran avec l’adresse visée et la durée ; seul le dernier envoi vaut, et le message le dit. | Ouvrir un ancien lien montre la raison et le bouton de renvoi. | **retenue** : Six sources. |
| R-13 | S | T3S-30, T1F-19, T1F-9, T5F-7, T6F-6, T6F-33 | OWASP ASVS 6.4.6, Jobber | L’administrateur envoie un lien de réinitialisation depuis la fiche, sans choisir ni voir le mot de passe. | La fiche a « Envoyer un lien » et aucun champ pour fixer le mot de passe d’autrui. | **retenue** : Simple et traçable. L’usage diverge : T5F-28, T6F-32 (premier mot de passe fixé par l’admin), T5S-14. |
| R-14 | S | T3S-29, T4S-31, T5F-8, T6F-6, T6F-11 | Smashing Magazine, Help Scout | Si le courriel n’arrive pas, une autre voie de reprise existe (administrateur, codes de secours). | L’écran de confirmation dit quoi faire sans courriel. | **retenue** : Preuves publiées et produits ; les témoignages du forum Odoo n’ont pas été rouverts. Voir R-101 ; T6F-12 restreint. (non rouverte : T2V-24, T2V-25) |
| R-15 | F | T1F-6, T1F-17, T2F-39, T5F-7, T6F-16, T6F-33, T5F-18 | Odoo, Jobber, Wafeq | On crée un compte avec une adresse et un rôle ; la personne reçoit un lien et choisit son mot de passe. | Aucun mot de passe n’est saisi ou transmis par l’administrateur. | **retenue** : Contraire : T6F-32, T5F-28. |
| R-16 | F | T2F-20, T2F-23, T4S-26, T4S-43, T5F-6, T6F-3, T6F-5, T7F-29 | Slack, GitHub, Odoo, Pennylane | Une invitation non acceptée apparaît « en attente » ou « expirée » dans la liste, avec renvoyer et annuler. | Chaque compte jamais connecté porte un état et un bouton « Renvoyer ». | **retenue** : Fortement renforcée ; 2 comptes de production jamais connectés. |
| R-17 | F | T1S-18, T1F-16, T3S-2, T6F-2, T5S-23 | Jobber, OWASP Authorization | Le rôle proposé à une nouvelle personne est le plus limité, et un compte sans rôle n’a aucun droit. | Le menu d’invitation est prérempli sur le rôle le plus faible. | **retenue** : Évite le sur-droit ; Mautic fait l’inverse (T5S-25). |
| R-18 | F | T3S-36, T3F-31, T4F-18, T6S-8, T7V-23, T7V-6, T7V-7, T5F-30 | Reonic, DNSSI 2023, CNIL | L’invitation avertit si l’adresse ressemble à une boîte commune : un compte par personne. | Saisir contact@ ou info@ affiche l’avertissement. | **différenciante** : Peu coûteuse ; l’avertissement n’est vu que chez Reonic. Un seul praticien défend l’identifiant commun (T5V-20). « Voir le travail d’un absent » se règle par un droit. |
| R-19 | S | T2S-25, T3S-29, T6S-17, T6S-16, T6S-15 | web.dev, étude Reynolds et al. | L’activation du second facteur tient sur un écran (QR, clé de repli, code) ; le code a un seul champ, clavier numérique, saisie jamais effacée. | Activation complète au téléphone ; la saisie reste après une erreur. | **retenue** : L’enrôlement est le point de casse. La proposition automatique du code par le clavier n’est pas établie pour une application TOTP (T2S-32 retiré : SMS seulement). |
| R-20 | S | T2S-24, T1F-29, T4F-33, T6F-31, T1V-34 | Lexware, Zoho, étude Reynolds | « Ne plus demander sur cet appareil » pour une durée dite, avec la liste des appareils retenus et leur révocation. | La case existe, la durée est écrite, un appareil retenu se retire. | **retenue** : Plaintes massives sur les redemandes. |
| R-21 | S | T1S-26, T2S-13, T1F-32, T5F-15, T6F-7, T5F-36, T1F-36† | NCSC, ServiceM8, Zammad | Les comptes portant des droits sensibles (comptes, exports, finances) doivent avoir le second facteur. | Attribuer un droit sensible à un compte sans 2FA impose son activation à la prochaine connexion. | **retenue** : ServiceTitan (T1F-36) n’est qu’une annonce (« upcoming releases »). Crisp n’impose qu’une fois tous enrôlés (T5F-31) ; CNIL déconseille le systématique. |
| R-22 | S | T1S-15, T1F-40, T2F-45, T5F-8, T5F-15, T5F-39 | OWASP MFA, GitHub | À l’activation, des codes de secours à usage unique sont donnés une fois, régénérables. | L’écran affiche les codes et demande de confirmer qu’ils sont notés. | **retenue** : Téléphone perdu ; renforcée. |
| R-23 | S | T3S-29, T4F-23, T1F-8, T5F-36, T5F-39, T6F-31, T4V-20, T5V-22 | noCRM, Odoo, MyCase | Téléphone perdu : un administrateur habilité réinitialise le second facteur d’un collègue après vérification que le demandeur est bien le titulaire (consigne affichée), avec trace et courriel. | Geste sur la fiche, journalisé ; la personne réenrôle à la connexion suivante. | **retenue** : Environ 8 auteurs enfermés dehors. |
| R-24 | S | T3S-16, T5F-31, T7S-18, T4V-21 | HubSpot (capture), Crisp | La liste des utilisateurs montre qui a activé le second facteur. | Une colonne ou pastille « 2FA » par compte. | **retenue** : Indispensable avec R-21. |
| R-25 | S | T1S-16°, T2S-04°, T4V-13°, T4V-15° | OWASP, ANSSI | Le second facteur marche sans téléphone personnel et ne dépend pas du SMS. | Une activation réussit sans SMS ni second appareil. | **rejetée** : À neuf comptes, TOTP et codes de secours suffisent (R-19, R-22). **Preuve non recontrôlée.** |
| R-26 | S | T3S-33†, T1F-7, T2F-2, T3F-50, T5F-7, T7S-5, T5F-13 | ASVS 7.5.2, GitHub, Linear | Chacun voit ses appareils connectés, « cette session » marquée, en déconnecte un ou tous ; changer son mot de passe coupe les autres sessions. | La page liste appareil, lieu ou IP, dernière activité ; la révocation coupe l’appareil. | **retenue** : Téléphone perdu, équipe terrain. ASVS 7.5.2 demande une ré-authentification avant de couper ses sessions : à décider. |
| R-27 | S | T3S-33†, T2F-3, T2F-11, T5F-7, T5F-38, T4V-28 | ASVS 7.4.5, Pipedrive, Microsoft 365 | L’administrateur déconnecte tous les appareils d’une personne depuis sa fiche. | Un geste coupe toutes les sessions, tracé. | **retenue** : Départ ou vol (sections Pipedrive : formule Ultimate). |
| R-28 | S | T2F-16, T4F-29, T4F-30 | Notion, Ramp | Un courriel signale une connexion depuis un nouvel appareil, avec « Ce n’était pas moi ». | Nouvel appareil : courriel reçu ; le lien coupe la session et propose un nouveau mot de passe. | **différenciante** : Détection sans travail d’administrateur ; deux sources. |
| R-29 | S | T4S-35, T1S-08, T4S-34, T2S-17, T7F-25 | WCAG 2.2.5, DWP, PatternFly | Avant une coupure on est prévenu ; après reconnexion on revient à la même page sans perdre la saisie. | Une saisie en cours survit à une reconnexion. | **retenue** : Environ 5 auteurs ont perdu leur travail ; NIST (T1S-08) est en section informative. |
| R-30 | S | T2S-22, T2F-1, T5V-1, T5V-2, T4V-1, T1V-33 | Pipedrive, Microsoft Entra | La session reste ouverte la journée (plus avec « se souvenir de moi » sur appareil personnel), sans redemander en cours de journée, y compris sur mobile. | Un utilisateur actif n’est pas reconnecté pendant une journée de travail, web et application. | **retenue** : Plainte la plus fréquente ; OWASP, NIST et NCA demandent des durées courtes : durée à décider. |
| R-31 | S | T1F-39, T1F-32, T6F-9, T5F-38 | GitHub, ServiceM8, DoorLoop, Salla (et ASVS 7.5.2 pour les sessions) | Les gestes à fort impact (rôles, comptes, export) redemandent l’identité. | Changer un droit après un long moment demande le mot de passe ou le code. | **retenue** : Passe de différenciante à retenue : quatre produits et ASVS ; permet une session longue sans risque. |
| R-32 | F | T2S-31, T2S-30, T6S-19, T4V-38, T4S-32 | FIDO | Une clé d’accès peut remplacer mot de passe et code, seulement si elle marche aussi sur l’application mobile ; le mot de passe reste en secours. | Connexion complète par clé d’accès réussie sur web et mobile. | **différenciante** : Affaiblie : Retool mobile sans FIDO2 (T6F-7), guide FIDO pour le grand public (T6S-20), T5V-6 ; mesures d’une alliance intéressée. |
| R-33 | F | T3F-46, T3F-16, T1V-24° | Connecteam, Toast, Square | Sur un appareil partagé, chacun entre avec un code personnel court. | Changer de personne prend un code, les actes restent attribués. | **rejetée** : Aucun appareil partagé établi chez TAQINOR. |
| R-34 | F | T4F-38, T4F-36, T4F-3, T3F-35, T5F-6, T6F-16, T7S-26, T7S-18 | Holded, Lexware, Trello | La liste montre nom, rôle en clair, dernière connexion et état (actif, invité, suspendu, jamais connecté). | Les comptes jamais connectés se repèrent sans ouvrir de fiche. | **retenue** : Renforcée (T4F-3 : offres SimplyPrint School/Enterprise). |
| R-35 | F | T4F-16, T2F-41, T7S-19 | Reonic, SolarPlus, Netlify | La liste se filtre par rôle ou par droit, filtres écrits en clair. | Filtrer « voit les prix d’achat » donne les noms. | **différenciante** : À neuf comptes un filtre suffit. |
| R-36 | F | T2F-6, T4F-24, T4S-42, T1F-18, T5F-33, T2V-10 | Pipedrive, noCRM, Jobber | Au départ d’une personne, l’écran montre ce qu’elle possède et propose de réaffecter avant de couper. | Désactiver un compte avec des leads ouverts affiche le nombre de dossiers et le choix du successeur. | **retenue** : Dossiers orphelins ; T5F-9 restreint. |
| R-37 | S | T3S-32, T3S-10, T4F-17, T2F-11, T5F-27, T5F-33 | OWASP ASVS 7.4.2, Linear | Désactiver un compte coupe immédiatement ses sessions, jetons et liens. | Un appareil connecté est refusé dès la requête suivante. | **retenue** : Exigence de base ; couper aussi les jetons (un changement de mot de passe ne les révoque pas chez Kimai, T5F-13). |
| R-38 | S | T4F-25, T4F-26, T4F-27†, T5F-13 | CircleCI, Linear | La désactivation dit quels jetons ou intégrations de la personne sont révoqués. | L’écran de départ liste les jetons et leur sort. | **différenciante** : Dépend de l’existence de jetons personnels (à vérifier à l’écran). T4F-27 : rôle de l’auteur non dit. |
| R-39 | F | T1F-27, T2F-24, T1F-10, T4S-41, T5F-17, T5F-27, T5F-33, T7S-26 | Zoho, Pennylane, Shopify | Suspendre est réversible et distinct de supprimer ; l’historique garde le nom ; les personnes retirées restent listées, estompées. | Réactiver rend le compte sans recréation ; les anciens documents gardent l’auteur. | **retenue** : Renforcée. |
| R-40 | F | T4F-20, T4F-21, T4F-19, T5F-20, T6F-32† | SolarNexus, noCRM, Reonic | Un successeur a un nouveau compte : renommer un compte existant pour une autre personne est découragé par l’écran. | Changer nom et adresse d’un compte ayant un historique affiche un avertissement. | **différenciante** : Protège la trace ; peu coûteux. |
| R-41 | F | T4F-9, T4F-1, T4F-2, T6S-11, T7F-13†, T4V-26, T4V-27 | Microsoft Entra, SimplyPrint | Un compte (stagiaire, prestataire) peut avoir une date de fin, visible dans la liste, qui suspend tout seul. | La date passée, la connexion est refusée et la liste l’affiche. | **différenciante** : Besoin réel mais rare. Offre supérieure seulement (SimplyPrint School/Enterprise ; Datadog en préversion). |
| R-42 | F | T4F-14, T4F-34, T4F-35 | Reonic, Lexware | Un intervenant externe a un accès marqué « externe », limité et journalisé. | La liste porte la mention et le rôle externe ne voit que ce qui lui est ouvert. | **différenciante** : Deux produits ; à confirmer selon qu’un externe existe. |
| R-43 | F | T1F-11, T1F-30, T3F-12, T2F-39, T5F-29, T7S-25, T7V-18, T7V-23 | CompanyCam, ServiceM8, Wafeq | La liste des rôles propose peu de rôles métier, chacun avec une phrase « pour qui, peut, ne peut pas », qui dit aussi ce qu’il ne donne pas. | Chaque rôle a sa phrase ; le menu d’attribution l’affiche sous le nom. | **retenue** : Remplace la lecture de cases. |
| R-44 | F | T3S-11, T4S-39, T6F-2, T7S-25 | Pipedrive, Strapi, Fleetio, Langdock | Chaque rôle affiche son nombre de personnes (zéro compris), cliquable, et sa date de dernière modification. | Un clic sur le nombre liste les personnes. | **retenue** : Repère les rôles morts. Ne repose pas sur les pourcentages GitLab. (non rouverte : T3S-22, T3S-21) |
| R-45 | F | T4F-6, T3F-27, T3F-36, T3F-29, T6F-2, T5S-21 | SimplyPrint, Clew, Fleetio, Zammad | Un rôle sans personne ni usage se repère et se désactive (réversible) ou se supprime, avec aperçu des effets. | Un filtre « sans personne » donne la liste ; supprimer montre où le rôle est référencé. | **différenciante** : Réduit les 33 rôles ; aucun indicateur dédié vu. |
| R-46 | F | T4S-10, T4F-39, T3F-28, T7V-19 | Microsoft 365, NetSuite | Deux ou trois rôles se comparent côte à côte, différences seules. | La comparaison liste uniquement les droits qui diffèrent. | **différenciante** : Outil de nettoyage ; rare chez les petits outils. |
| R-47 | S | T3F-28, T4S-04, T6F-24, T7V-22, T7V-13† | N-able, Smetters et Good, Rippling | Fusionner des rôles montre avant validation les droits gagnés et perdus par chaque personne. | L’aperçu nomme chaque personne et ses écarts. | **différenciante** : Renforcée. T7V-13 : l’auteur ignore si les partenaires ont vu le retrait. |
| R-48 | S | T4S-09, T3F-20, T3F-22, T1F-24, T6F-2, T3F-25† | Square, Salla, Fleetio | Un rôle occupé ne se supprime pas sans réaffecter ses porteurs. | Suppression refusée avec la liste des porteurs et le choix du rôle de remplacement. | **retenue** : Désactiver est l’autre voie ; OpenProject laisse supprimer après avertissement (T5S-3). GLPI (T3F-25) : retirer son seul profil empêche un compte de se connecter. |
| R-49 | S | T4S-08, T2F-8, T5S-3, T6F-24, T3F-25† | Square, OpenProject, Rippling | Avant d’enregistrer un rôle modifié, l’écran dit combien de personnes sont touchées et lesquelles. | Message avec noms avant validation. | **retenue** : Renforcée. GLPI ne demande de vérifier l’onglet Utilisateurs qu’avant de changer l’interface d’un profil. |
| R-50 | S | T3S-11, T3S-12, T1F-24, T2F-42, T7S-25, T5F-10, T5F-24 | Zoho, Pipedrive, Strapi, Solargraf | Les rôles système sont marqués non modifiables, disent « ce rôle a toujours tous les droits » quand c’est le cas, et se dupliquent. | Cases en lecture seule avec « Dupliquer ». | **retenue** : Les rôles système sont réappliqués à chaque déploiement (19/11/2026). |
| R-51 | F | T3F-1, T3F-5, T3F-7, T3S-12, T6F-2, T5F-21, T7S-21 | Fergus, Procore, HubSpot | Un nouveau rôle part d’une copie d’un rôle existant, jamais d’une page vide. | « Dupliquer » sur chaque ligne ; nom à saisir. | **retenue** : T1S-44 retiré (base GitHub facultative, pas une copie). HubSpot : offre supérieure seulement (Enterprise). |
| R-52 | S | T1S-43, T1F-31 | Google Admin, ServiceM8 | Créer un rôle signale les rôles proches existants avant de valider. | Un rôle identique ou à un droit près est nommé à la création. | **différenciante** : Freine la prolifération ; aucun produit lu ne le calcule. T1S-19 retiré (argument de performance). |
| R-53 | F | T1F-12, T1F-13, T3S-1, T3S-5, T7S-23, T7V-20, T5F-5 | Jobber, Help Scout, Rize | Un petit écart pour une personne se règle sur sa fiche, marquée « Personnalisé », chaque réglage disant « inclus dans le rôle ». | La fiche affiche le rôle, la mention et la liste des écarts, réinitialisables. | **différenciante** : À trancher par le fondateur : sources contraires (T3F-14, T3F-8, T5S-10). |
| R-54 | F | T4F-4, T4F-5 | SimplyPrint | Des compléments datés s’ajoutent à un rôle unique. | Sans objet tant que rejetée. | **rejetée** : Une seule source (offres School/Enterprise) ; aussi T5F-34°. |
| R-55 | S | T1F-2, T1F-44, T6F-1, T5F-21, T5S-18, T6S-3, T5S-22†, T1V-1 | Odoo, Fleetio, Bitrix24 | L’éditeur montre une ligne par module avec un niveau en mot (aucun, lecture, ses dossiers, tout, gestion), jamais seulement couleur, icône ou cran, sans héritage caché. | Un rôle se lit en une page, sans identifiant technique. | **retenue** : Ne repose pas sur les pourcentages GitLab. Matrice contre liste non tranché : la grille gagne sur certaines tâches (T6S-4) ; la vue du résultat gagne sur cinq tâches et perd sur la sixième (T6S-5 ; étudiants, ligne de commande). Kommo : quatre crans, deux pour créer. (non rouverte : T3S-19) |
| R-56 | S | T1S-23, T4S-05, T2S-43, T5S-1, T5S-4, T7S-21 | WAI-ARIA, Genesys, uiXpress | Les droits détaillés sont repliés par module, avec compteur, « tout cocher » à trois états et recherche. | Rechercher « export » trouve tous les droits d’export. | **retenue** : Renforcée (voir R-90). |
| R-57 | S | T1F-14, T3S-3, T4F-15, T4F-50, T4S-07, T5F-22 | Jobber, Reonic, weclapp | Les dépendances entre droits sont appliquées et dites : un droit bloqué affiche pourquoi. | Cocher « créer un devis » sans « voir les prix » l’active ou explique. | **retenue** : Évite des combinaisons qui ne marchent pas. |
| R-58 | S | T3S-4, T1F-30, T6S-1 | Jobber (capture) | L’effet d’un droit sensible est montré par l’écran obtenu. | Une vignette avant/après à côté du droit. | **rejetée** : Une seule source (anecdote) ; « voir comme » couvre le besoin. |
| R-59 | S | T3F-3, T3F-18, T4F-37†, T5F-3, T5F-41, T7F-30, T3V-22, T7V-9 | Fergus, Holded, Loyverse, Toggl | Prix d’achat, coût et marge sont un droit séparé, nommé en clair et décrit pour chaque rôle. | Chaque rôle dit « voit / ne voit pas les prix d’achat et la marge ». | **retenue** : Règle produit prix_achat. Chez Holded, seules les descriptions commercial et magasin disent ce qu’elles ne voient pas. (non rouverte : T3V-19) |
| R-60 | S | T3F-10, T7F-30, T1V-6 | Kubernetes, BoxHero, forum Frappe | Un droit masqué à l’écran est aussi refusé à l’export, aux rapports et à l’API ; ce qui ne peut pas être restreint est écrit. | Un compte sans le droit n’obtient la valeur par aucun export. | **retenue** : Exigence de sûreté ; trois sources après retrait. (non rouverte : T3V-21) |
| R-61 | S | T3S-14, T2S-44, T5F-11, T5S-15, T7S-25, T7S-23, T7S-26, T1F-36† | Microsoft Entra, Kimai, Langdock | Les droits sensibles (comptes, rôles, export, prix, suppression) portent une marque visible et une phrase qui dit le risque. | Chacun a une étiquette, une phrase et figure en tête de la relecture. | **retenue** : Renforcée. T1F-36 : annonce pour l’obligation de second facteur ; la colonne « Privileged » existe. |
| R-62 | S | T1S-53, T3S-23, T3S-24, T2S-44, T6F-24, T6F-9 | NNG, GitLab Pajamas, Atlassian | Avant d’enregistrer un changement de droits, un résumé dit ce qui est ajouté et retiré, et permet d’annuler. | Le bouton final nomme l’action ; le résumé liste les droits gagnés ou perdus. | **retenue** : Renforcée ; 133 changements dont 66 sur les rôles. |
| R-63 | F | T4S-12, T4S-13, T4S-14, T4S-15 | NNG, Fluent 2, Apple | Libellés courts qui disent le résultat ; interrupteur seulement si l’effet est immédiat, sinon case et « Enregistrer ». | Aucun libellé en question, négation ou « activer » ; pas d’interrupteur avec Enregistrer. | **retenue** : Guides concordants ; pratique contraire chez trois éditeurs (T6S-24, T7S-21, T7S-23) : à trancher sur la maquette. |
| R-64 | B | T2S-40, T2S-41, T2F-30, T2S-42, T3F-38, T6F-17, T6V-24 | SmartSuite, Softr, HubSpot | « Voir comme » un rôle ou une personne montre son écran en lecture seule, avec bandeau et sortie. | En aperçu, aucune écriture possible ; bandeau permanent. | **différenciante** : Répond à « que voit-il ». Chez Quickbase et SmartSuite l’aperçu n’est pas toujours sans écriture. T3F-38 : offre supérieure seulement (HubSpot Enterprise). |
| R-65 | F | T2F-29, T2F-32, T2S-39, T4F-15, T6F-6, T6F-17, T6S-4, T6S-5† | Jira Permission Helper, ERPNext | Depuis la fiche d’une personne, on lit ce qu’elle peut faire et pourquoi un droit manque. | Choisir un droit donne oui ou non et sa cause (rôle, exception, portée). | **retenue** : Renforcée, avec nuance : la vue du résultat gagne sur cinq tâches et perd sur la sixième (T6S-5 ; étudiants, ligne de commande). Aussi T5S-11. |
| R-66 | S | T2S-38, T4S-38, T2S-36, T4S-37†, T6F-22, T7F-14 | DfE, PatternFly, Carbon | Un écran refusé dit quel droit manque et qui contacter, par son nom ; titre positif, une action, pas d’impasse. | La page de refus nomme le droit, un administrateur et un retour. | **retenue** : « Nomme le droit manquant » repose sur T6F-22 et T7F-14 seulement. T6S-7 retiré (journaux pour administrateurs système). |
| R-67 | S | T2S-36, T2S-35, T2S-37, T2S-48†, T5S-20 | GitLab Pajamas, Smashing, Cloudscape | Ce qui n’est pas permis est caché ; ce qui est conditionnel montre un message à la place du bouton, ou sa raison au toucher ; jamais une explication au seul survol ni un verrou sans phrase. | Sur téléphone, la raison se lit sans survol ; aucun verrou sans phrase. | **retenue** : Reformulée (T2S-36, T2S-48). Aussi T5S-19, T6F-8. |
| R-68 | F | T4F-44, T2S-19 | Attio | Tout utilisateur voit qui sont les administrateurs. | La page « mon compte » les nomme. | **différenciante** : Trivial, sert R-66. |
| R-69 | F | T2F-28, T2F-4, T5S-9, T7F-8, T4V-24, T4V-25† | HubSpot, Pipedrive | Un journal dit qui a changé quel droit ou rôle, pour qui, quand, filtrable par personne et par rôle. | Chaque changement apparaît avec auteur, avant et après. | **retenue** : Renforcée ; 66 changements de rôles en prod. Pipedrive : journal détaillé en formule Ultimate (offre supérieure seulement). T4V-25 : un compte retrouvé bien plus haut que réglé, paiements de salaires vus ; journal réclamé. |
| R-70 | S | T3F-30, T3S-35, T3F-33, T1S-18, T6S-11, T6S-12, T7F-6 | CNIL, DNSSI 2023, NCSC | Une revue datée des comptes et droits (qui, rôle, sensibles, dernière connexion) se valide au moins une fois par an, avec rappel. | Bouton « Revu le … par … » et rappel à échéance. | **retenue** : Renforcée ; neuf comptes, quelques minutes. |
| R-71 | S | T3S-16, T2F-5, T3S-15, T5F-6 | HubSpot (capture), Pipedrive | Un écran de constats chiffrés (comptes sans 2FA, jamais connectés, inactifs, nombre d’administrateurs, rôles vides), chacun avec « Gérer ». | Chaque constat mène à l’écran de correction. | **différenciante** : Meilleure forme vue ; à rapprocher de la gouvernance des accès. |
| R-72 | F | T3F-35, T4F-22, T5F-37, T4V-22, T4V-23† | Trello, GLPI | Les comptes inactifs depuis 90 jours sont signalés, sans suppression automatique. | Étiquette « inactif » dans la liste. | **retenue** : T4V-23 ne vise que les utilisateurs finaux et agents légers Zendesk. |
| R-73 | S | T2F-43, T2F-44, T3V-34, T6F-31, T6V-21, T6F-29, T5V-22, T1V-35 | Google, Microsoft, MyCase | Au moins deux comptes administrateur sont maintenus ; l’écran avertit tant qu’il n’y en a qu’un. | Un seul administrateur : avertissement visible. | **retenue** : Renforcée ; ne pas dépasser « 1 à 2 » sans raison (T7V-11). Contraire : administrateur unique protégé (Zoho). |
| R-74 | S | T1F-4, T2S-44, T1S-47, T3S-29, T6F-25, T6F-19, T6S-23, T5F-12 | Odoo, Zoho, Relay | Impossible de retirer le dernier administrateur ou de se couper soi-même la gestion des droits. | La tentative est refusée avec la raison. | **retenue** : Renforcée ; aussi T6F-32, T5F-1. |
| R-75 | S | T2F-27, T1F-25, T5F-12 | Pennylane, Zoho | Personne ne modifie son propre rôle ni son périmètre. | Son propre rôle est en lecture seule sur sa fiche. | **différenciante** : Était retenue : le fil Odoo n’a pas été rouvert, il reste deux sources sur son propre rôle (Kimai, T5F-12, ne traite que la désactivation de soi et la hiérarchie). À concilier avec R-73. (non rouverte : T2V-27) |
| R-76 | S | T3F-9, T3F-11, T3F-13, T3F-19, T5F-12, T6F-4, T1S-41 | HubSpot, Google, CompanyCam | On ne peut ni attribuer un droit qu’on n’a pas, ni toucher un compte plus puissant que soi. | Les rôles supérieurs sont grisés avec la raison ; refus côté serveur. | **retenue** : Concorde avec ASEC10. Stripe (T1S-41) n’appuie que « pas de rôle supérieur au sien ». Retrait sans détenir (Grafana, T6F-40) : un seul éditeur. |
| R-77 | S | T3F-37, T3F-38, T3F-40, T3F-39 | HubSpot, forums Nextcloud et GitLab | « Se connecter à la place » est bornée dans le temps, avec motif, bandeau, courriel à la personne, journal, sans modification de droits. | La session expire, la personne est prévenue, trace des deux côtés. | **retenue** : HubSpot : offre supérieure seulement (Enterprise). Un assistant avec consentement existe : à vérifier à l’écran. |
| R-78 | B | T3S-8, T4S-18, T4S-16, T4S-17, T6S-23, T6S-24, T6S-21 | Jobber, Square, Relay | Au téléphone on invite, suspend, déconnecte une personne et change son rôle ; la composition des rôles peut rester au bureau. | Ces gestes se font à 360 px. | **différenciante** : Renforcée et reformulée : urgence hors bureau. |
| R-79 | S | T1S-21, T1S-22, T1S-51, T4S-39, T7S-14, T7S-16, T7S-9 | WCAG 2.2, WAI tableaux | Cibles d’au moins 24 px, en-têtes de tableau balisés et figés, tout utilisable au clavier, aucun texte utile en gris très pâle. | Contrôle d’accessibilité AA sans erreur sur les écrans du module. | **retenue** : Exigence AA. |
| R-80 | S | T4S-36, T4S-37†, T3S-25, T3S-26, T7S-35, T7S-36 | NNG, Carbon, Atlassian, GOV.UK | Chaque écran a des états vide, chargement et erreur distincts ; erreur courte, une seule raison, sans vider les champs ; un envoi de code ou courriel en échec est signalé. | « Aucun » n’apparaît pas pendant le chargement ; un échec garde la saisie. | **retenue** : Renforcée. Carbon : titre d’état vide formulé positivement de préférence. |
| R-81 | B | T4S-44, T4S-45, T4S-46, T4S-47, T7S-31 | Guide français Microsoft, Wikimedia, Apple | Vocabulaire constant (se connecter, se déconnecter, vouvoiement) ; adresses, identifiants et chiffres restent de gauche à droite en arabe. | Aucun libellé anglais ni double terme. | **retenue** : Retenue pour le français ; l’arabe n’est pas demandé pour ce module. |
| R-82 | B | T3F-51, T3S-39, T7S-5 | Linear (capture), Google passkeys | La page « Sécurité » de chacun est sobre : cette session en tête, une ligne par appareil, « Tout révoquer », peu de couleur. | Une colonne, la couleur réservée à la session courante. | **différenciante** : Référence de beauté vue. |
| R-83 | B | T3S-11, T4S-39, T7S-25, T7S-26, T7S-18 | Pipedrive, Strapi, Langdock, Mercury | La liste des rôles est calme : nom, phrase, nombre de personnes, une action principale. | Une ligne par rôle, un seul bouton plein à l’écran. | **différenciante** : Renforcée (voir R-103) ; contre-exemple HighLevel (T7S-20). |
| R-84 | B | T4S-21, T2F-19°, T4S-22° | Slack, WorkOS | Connexion sans mot de passe par code courriel ou QR. | Sans objet tant que rejetée. | **rejetée** : Dépendance au courriel ; un lien permanent connecte quiconque le détient (T6F-14°). |
| R-85 | F | T6F-35, T6F-36, T6F-37, T6F-38, T7F-1, T7F-6, T7F-8, T6F-39† | Sage Intacct | Quand le logiciel gagne un droit, l’éditeur de rôles le signale et dit quels rôles le reçoivent ; un rôle créé par la société ne le reçoit pas tout seul. | La liste « nouveaux droits » montre chacun avec ses rôles (zéro compris) ; aucun rôle personnalisé n’a changé. | **retenue** : Deux sens d’échec lus ; forme à dessiner. T6F-39 ne vaut que pour une fonction NetSuite. |
| R-86 | F | T7F-2, T7F-3, T7F-5, T7F-4 | Asana, Xero, GLPI | Quand un droit est découpé ou des rôles renommés, chacun garde exactement son accès, et l’écran le dit. | Droits effectifs avant et après identiques pour chaque compte. | **retenue** : Trois éditeurs. |
| R-87 | F | T7F-4, T7F-27, T7V-22, T7S-6 | Xero, Float | Une réorganisation des rôles (dont la réduction des 33) est annoncée : « votre accès est inchangé » ou la liste de ce qui change. | Chaque compte touché voit le message à la connexion suivante. | **retenue** : Annonces d’éditeurs et une plainte de surprise. |
| R-88 | F | T7F-9, T6F-35 | Odoo (forum) | Une mise à jour ne remet jamais un droit retiré par l’administrateur d’un rôle à lui. | Après déploiement, le droit reste retiré. | **différenciante** : Un seul auteur pour la réécriture ; les rôles système restent réappliqués (voir R-50). |
| R-89 | F | T7V-19, T7V-20 | Confluence | Un écran de regroupement part des combinaisons de droits réellement utilisées, classées par nombre de personnes, propose le rôle le plus proche et marque « sur mesure » le reste. | Les 33 rôles apparaissent groupés avec porteurs ; rien ne change sans validation. | **différenciante** : Un seul produit (anecdote), mais touche directement les 33 rôles. |
| R-90 | B | T5S-1, T5S-4, T7S-21, T7S-25 | OpenProject, Mautic, HighLevel | Chaque domaine de droits affiche « accordés / total » sur son en-tête replié. | Cocher un droit met le compteur à jour ; un domaine à zéro se voit sans l’ouvrir. | **retenue** : Trois produits comptent par domaine. |
| R-91 | S | T5S-2 | OpenProject | Chacun voit ses propres droits, en mots, depuis « mon compte ». | Un compte sans droit d’administration ouvre la liste de ce qu’il peut faire. | **différenciante** : Une source (anecdote) ; réutilise R-65 en lecture seule. |
| R-92 | S | T5S-5, T5F-5 | Help Scout | « Revenir aux droits d’origine » n’apparaît que si le rôle diffère de son modèle. | Rôle intact : pas de lien ; un droit changé : le lien liste les écarts. | **différenciante** : Un seul produit. |
| R-93 | B | T5S-6, T7S-21, T7S-23 | Help Scout, HighLevel, Rize | « Enregistrer » et « Annuler » restent en pied de l’éditeur, inactifs tant que rien n’a changé ; l’action destructrice est à l’écart. | Sur un long rôle, les boutons sont atteignables sans remonter. | **retenue** : Trois captures ; le caractère collant n’est dit que pour Help Scout. |
| R-94 | S | T5S-7, T7S-15 | USWDS | Le bouton de connexion n’est jamais désactivé ; un envoi incomplet dit ce qui manque. | Formulaire vide, clic : message sous le champ. | **différenciante** : Une seule recommandation (anecdote) ; coût nul. |
| R-95 | S | T6S-13, T6S-15, T6S-16, T6S-14†, T6S-18† | GOV.UK, Visa | À l’activation, la destination du code est affichée et modifiable ; à la connexion, seuls les derniers caractères sont montrés et rien ne se change ; renvoi avec délai, durée de validité écrite. | Écrans conformes aux deux moments ; lien de renvoi et durée présents. | **retenue** : Reformulée. Ne vise pas le code d’une application d’authentification. GOV.UK : à la connexion, ne pas révéler le numéro. |
| R-96 | F | T6V-1, T6V-5, T6V-6, T6V-8, T7V-10 | Forums Asana, Sage 200, Trello | Le droit de supprimer est distinct de celui de modifier et n’est donné par aucun niveau « modification ». | Un rôle qui crée et modifie devis, leads ou factures ne peut rien supprimer sans la case de suppression. | **retenue** : Environ 25 auteurs, 4 fils ; cohérent avec D-ASEC-50 ; l’erreur remonte alors à l’administrateur (T6V-7). |
| R-97 | F | T6F-34, T6F-5, T7F-12, T7F-14, T7F-11†, T7F-13†, T6S-6 | Google Play Console, Datadog | Depuis l’écran de refus, on peut demander le droit avec un motif à une personne désignée ; désactivable ; pas d’approbation automatique. | La demande arrive à une personne, qui accorde ou refuse ; tracée ; interrupteur. | **différenciante** : Play Console : droits d’application seulement ; Datadog temporaire : préversion. Nuisance : T7F-15 à 19 (T7F-18 : demandeurs externes seulement). R-66 suffit au socle. |
| R-98 | S | T6F-28, T6F-29, T6S-9, T7F-23, T7F-25, T6F-26°, T6F-27°, T7F-21° | Pipedrive, Atlassian, PracticePanther | Connexion limitée à des adresses IP ou à des heures. | Sans objet tant que rejetée. | **rejetée** : Équipe au téléphone et sur chantier ; risques de s’enfermer ou de perdre la saisie. |
| R-99 | F | T5S-8 | Bauer et al. (2009) | Un changement de droits accepte un motif court, visible au journal. | Champ facultatif ; le motif apparaît dans le journal de R-69. | **différenciante** : Proposition d’une seule étude. |
| R-100 | F | T7F-26, T5S-9, T6F-35 | SafetyCulture | La personne dont l’accès change est prévenue, ainsi que l’autre administrateur. | Changer un rôle envoie une notification qui dit ce qui change. | **différenciante** : Un éditeur (anecdote) et une étude. |
| R-101 | F | T6F-11, T6F-12, T6F-6, T5F-30 | Salla | Le lien d’invitation peut être copié (WhatsApp), reste à usage unique et limité, et l’entrée attend l’accord de l’administrateur. | « Copier le lien » sur une invitation en attente ; après usage, compte « à approuver ». | **différenciante** : Répond au courriel qui n’arrive pas ; l’accord avant entrée n’est vu que chez Salla. |
| R-102 | F | T6F-3, T6F-16, T5F-6 | Fleetio, Softr, Help Scout | On peut créer le compte maintenant et envoyer l’invitation plus tard. | Un compte « non invité » existe avec son rôle et un bouton « Inviter ». | **différenciante** : Confort, non demandé par les utilisateurs lus. |
| R-103 | B | T7S-26, T7S-19, T7S-28, T7S-18, T7S-20 | Mercury, Netlify, Dust | Listes de personnes et de rôles : filets horizontaux seuls, rôle en texte, état en pastille discrète, une seule action principale ; rangées à deux niveaux de texte ; pas de corbeille par ligne. | Capture comparée à la référence : ces points sont vérifiables. | **retenue** : Deux niveaux de texte : Mercury, Netlify, Dust, pas Cloudflare Members. Titre + phrase + un bouton n’est pas un trait commun. |
| R-104 | B | T7S-32, T7S-33, T7S-34 | Carbon, Cloudscape, Atlassian | Échelle courte : corps 14 px, en-têtes 14 px en 600, deux graisses ; hauteur de rangée selon le nombre de lignes ; une densité compacte ne réduit pas les messages d’erreur. | Aucune taille hors échelle ; 12 px réservé à l’accessoire. | **retenue** : Trois systèmes de design ; les jetons du produit priment s’ils sont conformes. |
| R-105 | B | T7S-26, T7S-29, T7S-25, T5S-1, T6S-1, T6S-2 | Mercury, OpenProject | Là où l’on choisit ou lit un rôle (invitation, fiche, liste), on voit à côté ce qu’il permet et ne permet pas. | Choisir un rôle affiche sa phrase sans changer d’écran. | **retenue** : Quatre produits et une étude ; complète R-43. |
| R-106 | B | T7S-2 | Cloudflare Access | L’écran de connexion porte en tête le nom et le logo de la société. | Logo et nom visibles au-dessus du formulaire. | **différenciante** : Une référence (anecdote). |
| R-107 | S | T5F-38, T5F-11 | Salla, Kimai | Changer l’adresse de connexion d’un compte demande une confirmation renforcée et se signale comme droit sensible. | Le changement redemande l’identité ou un code sur un autre canal, journalisé. | **différenciante** : Deux éditeurs ; ferme une voie de prise de compte. |
| R-108 | F | T5F-2 | Loyverse | Un collègue habilité débloque un geste une fois avec son code. | Sans objet tant que rejetée. | **rejetée** : Une source, suppose un appareil partagé. |
| R-109 | F | T5F-25, T5F-23° | Business Central | Rôle écrit en enregistrant ses gestes ; exclusions qui l’emportent. | Sans objet tant que rejetée. | **rejetée** : Trop lourd pour moins de dix personnes. |
| R-110 | S | T6F-13°, T6F-15° | Salla, Softr | Suppression automatique d’un compte sans rôle ; déconnexion au changement de pays. | Sans objet tant que rejetée. | **rejetée** : Une source chacune ; destructif ou gênant en mobilité. **Preuve non recontrôlée.** |
| R-111 | F | T7V-21 | Confluence | Plafond du nombre de rôles personnalisés. | Sans objet tant que rejetée. | **rejetée** : Un produit, contesté. |
| R-112 | S | T6V-10°, T6V-11°, T6V-12°, T6V-13° | Figma, ClickUp | Restreindre qui invite parce qu’une invitation coûte un siège. | Sans objet. | **rejetée** : Pas de sièges payants ; l’écriture des comptes est réglée par ASEC10. **Preuve non recontrôlée.** |

## Compte

- Total : 112 lignes. Retenues : 67. Différenciantes : 32. Rejetées : 13.
- Statut changé par le recontrôle :
  - R-31 : différenciante → retenue (quatre produits et ASVS 7.5.2).
  - R-75 : retenue → différenciante (le fil du forum Odoo n’a pas été rouvert ; deux sources restent sur son propre rôle).
- Aucune ligne rejetée pour « preuve non tenue ».
- Lignes dont le statut ne change pas mais la portée ou la formulation change après le recontrôle : R-01, R-08, R-18, R-19, R-21, R-26, R-47, R-44, R-48, R-49, R-51, R-52, R-55, R-59, R-65, R-66, R-67, R-69, R-72, R-76, R-80, R-85, R-95, R-97, R-103.
- Lignes « preuve non recontrôlée » (aucun identifiant recontrôlé et tenu) : R-25 (rejetée), R-110 (rejetée), R-112 (rejetée).

## Décisions à poser au fondateur

- Longueur du mot de passe (R-05) : 15 seul ou 8 avec second facteur (NIST, T1S-01) ; 8 (GOV.UK, T1S-33) ; 9 à 15 selon la sensibilité (ANSSI, T2S-01) ; composition ou non.
- Expiration pour les administrateurs (R-06) : aucune (T1S-02, T1S-26) ou périodique pour les comptes sensibles (T1S-24°, T2S-03°, T3S-37).
- Durée de session (R-30) : journée ou « se souvenir de moi » de 30 jours (T2F-1) ; 15 à 30 min d’inactivité, 4 à 8 h au bureau (OWASP, T1S-14) ; 15 min au plus (T2S-13).
- Ré-authentification (R-31, R-26) : gestes à fort impact seuls, ou aussi avant de couper ses propres sessions (ASVS 7.5.2, T3S-33).
- Second facteur pour les droits sensibles (R-21) : obligatoire (T1S-26, T2S-13) ou facultatif (CNIL, T1S-25°) ; bloquer tout de suite (T5F-15) ou à la prochaine connexion.
- Écart par personne (R-53) : l’autoriser avec mention « Personnalisé » (T1F-12) ou droits par rôle seulement (T3F-14, T3F-8, T5S-10).
- Interrupteur ou « Enregistrer » (R-63) : règle des guides (T4S-12) ou interrupteurs suivis d’« Enregistrer » comme T6S-24, T7S-21, T7S-23.
- Nombre d’administrateurs (R-73, R-75) : au moins deux (T2F-43, T2F-44 ; « 1 à 2 », T7V-11) ou un seul administrateur protégé (T1F-25) ; qui change alors le rôle d’un administrateur.
- Verrouillage (R-08, R-10 ; ASEC4 non rouvert) : à noter, 3 à 5 essais et déblocage par l’administration (T6S-10) contre 5 à 10 essais, 5 à 30 minutes (T1S-26, T3S-28°).
- Forme de l’éditeur (R-55) : liste à niveaux ou grille (T6S-3, T6S-4) ; à trancher sur maquette.

## Journal des tours (cherché / sorti de neuf)

Trois lanes `sonnet` par tour (fonctions, facilité-beauté, voix), toutes neuves à chaque tour. Plafond de 40 recherches par
lane. « Thèmes neufs » : aux tours 2 à 4 chaque lane se comparait aux tours précédents de SON axe ; aux tours 5 à 7, à TOUS
les thèmes de tous les axes (mesure plus stricte).

| tour | ce qui a été cherché | recherches | pages lues | captures vues | thèmes neufs (fonctions · facilité-beauté · voix) | part |
|---|---|---|---|---|---|---|
| 1 | Passe large : 4 produits en profondeur, OWASP, NIST, WCAG, systèmes de design, forums d'éditeurs | 60 | 112 | 0 | premier relevé (environ 30 thèmes) | — |
| 2 | Zones minces : sessions et invitations, départ d'un salarié, ANSSI et Maroc, désaccords entre normes, voix d'employés | 103 | 104 | 0 | 6 sur 13 · 9 sur 17 · 6 sur 12 | 50 % |
| 3 | Autres produits (chantier, caisse, terrain), tenir peu de rôles, délégation, captures regardées, WSTG et ASVS, DNSSI 2023 | 79 | environ 112 | 31 | 12 sur 19 · 13 sur 20 · 5 sur 10 | 61 % |
| 4 | Suites françaises et européennes, outils solaires et arabes, écrans de connexion, libellés des droits, portails d'idées | 119 | 124 | 25 | 8 sur 21 · 17 sur 26 · 6 sur 18 | 48 % |
| 5 | Saturation : produits et forums jamais ouverts, avis de magasins d'applications | 103 | 98 | 24 | 9 sur 28 · 10 sur 30 · 3 sur 13 | 31 % |
| 6 | Saturation : paie, caisse, autres langues (espagnol, allemand), autres organismes (Canada, Australie, FIDO), études CHI / SOUPS | 88 | 98 | 13 | 11 sur 30 · 2 sur 19 · 3 sur 13 | 26 % |
| 7 | Dernier : sort des rôles quand un droit s'ajoute, restrictions IP et horaires, beauté à l'œil, éloges et enquêtes d'État | 88 | environ 74 | 29 | 3 sur 18 · 3 sur 14 · 3 sur 16 | 19 % |
| total | | environ 640 | environ 720 | environ 120 | | |

- **Règle d'arrêt** : le brief demande deux tours de suite à 5 % de thèmes neufs au plus, ou le septième tour. Les 5 % n'ont
  jamais été atteints ; la recherche s'arrête au **plafond de sept tours**. La part baisse à chaque tour depuis le troisième
  et les neuf thèmes du dernier sont des détails ou des anecdotes (une seule source) ; les trois lanes du tour 7 écrivent
  « saturation atteinte sur le fond ». Aucun thème neuf du tour 7 n'a donné une exigence « retenue » à lui seul.
- Écarts aux consignes, dits par les lanes : la lane voix du tour 4 a fait 51 recherches au lieu de 40 ; cinq pages déjà
  ouvertes ont été rouvertes par erreur (aucun point n'en est tiré) ; deux lanes ont tenté un second article d'un site qui
  venait de refuser (même refus) ; une lane a enchaîné plusieurs ouvertures dans une même commande.
- Comment les pages ont été ouvertes : une à une, par le relais réseau de la session (l'outil de lecture de pages ne
  marchait pas dans cette session), sans navigateur automatisé ni moisson ; un refus n'a jamais été contourné.
- Le réseau de la session était fermé au départ : un fichier `roles-BLOQUE.md` a été poussé puis retiré quand le fondateur
  l'a ouvert (historique de la branche).

## Recontrôle (résumé ; détail dans `roles-recontrole.md`)
| | rouvertes | tenues | citation approximative | déformées | introuvables | non rouvertes |
|---|---|---|---|---|---|---|
| Affirmations qui changent l'écran | 416 | 383 | 3 | 22 | 0 | 8 |
| Échantillon de 20 % du reste | 81 | 78 | 0 | 1 | 0 | 2 |
| Reste entier des deux lanes de l'échec d'échantillon (lot E) | 39 | 38 | 0 | 1 | 0 | 0 |

Les 24 affirmations déformées portaient sur la portée (une fonction annoncée et pas encore livrée, réservée à une formule,
valable pour un seul cas), jamais sur une citation inventée. Effets principaux sur le tableau : le second facteur imposé
par les droits à risque (ServiceTitan) est une annonce ; changer la destination d'un code ne vaut qu'à l'activation, pas à
la connexion ; les pourcentages de l'étude GitLab sur les listes dépliables n'ont pas pu être rouverts et ne fondent rien ;
« les refus informatifs réduisent les corrections risquées » porte sur des journaux d'administrateurs système, pas sur un
message à l'écran ; le « bombardement » de demandes d'accès ne vaut que pour des demandeurs externes.

## Sources refusées (jamais contournées)
Domaines qui ont refusé au moins une fois (403, 429, page vide ou mur de connexion), par nombre de refus ; la liste exacte
des adresses est dans la section « Sources refusées » de chaque fichier de lane.
- Forums et voix : reddit.com (page vide, jamais ouvert), community.getjobber.com, community.monday.com,
  community.hubspot.com, community.oracle.com, community.atlassian.com (certains fils), community.squareup.com,
  community.pennylane.com, community.servicetitan.com, hvac-talk.com, lawnsite.com, ukbusinessforums.co.uk,
  workplace.stackexchange.com, security.stackexchange.com, news.ycombinator.com, khamsat.com, dolibarr.fr, le forum
  www.odoo.com (ouvert aux premiers tours, refusé au recontrôle), g2.com.
- Centres d'aide d'éditeurs : quickbooks.intuit.com (12), help.zoho.com (12), support.zendesk.com, support.discord.com,
  intercom.help, central.xero.com, help.pennylane.com, help.sellsy.com, support-de.qonto.com, help.agicap.com,
  help.factorialhr.com, support.personio.de, support.gusto.com, help.deputy.com, support.opensolar.com,
  help.aurorasolar.com, jobtread.com, buildertrend.com, help.housecallpro.com, help.servicetitan.com (certaines pages),
  help.aroflo.com, helpguide.simprogroup.com, help.tradifyhq.com, help.fieldwire.com, v2.support.procore.com,
  support.synchroteam.com, lightspeedhq.com, help.shopify.com (certaines pages), help.salesforce.com, servicenow.com,
  help.sap.com, docs.frappe.io et discuss.frappe.io, qoyod.com (une page), helpdesk.bitrix24.com.
- Organismes et guides : cyber.gov.au (4), bsi.bund.de (2), cybermalveillance.gouv.fr (2), cyber.gouv.fr (la page de
  présentation ; le guide ANSSI complet a été lu sur messervices.cyber.gouv.fr), cndp.ma, systeme-de-design.gouv.fr,
  partenaires.franceconnect.gouv.fr, patternfly.org (une page), m2.material.io, gitlab.com (429 au recontrôle),
  github.com (certaines pages), users.ece.cmu.edu.

## Non couvert
- **Maroc et Maghreb** : aucune voix vécue (administrateur ou employé) en sept tours et sept jeux de requêtes ; du côté des
  textes, seule la DNSSI 2023 a été lue, et elle vise l'État et les infrastructures d'importance vitale. Rien de la CNDP sur
  les mots de passe en entreprise. Aucun logiciel marocain lu (une fiche EBP, des pages Odoo en arabe, Daftra, Qoyod, Wafeq,
  Salla pour le marché arabe).
- **Arabe** : quelques pages d'éditeurs et deux cahiers des charges ; presque aucun fil de discussion.
- **Employés non administrateurs** : quelques avis de magasins d'applications (trois par page, donc aucune fréquence) et un
  site de conseils ; presque toutes les voix sont celles de gérants, d'administrateurs ou de comptables.
- **Installateurs solaires et artisans** : les forums et centres d'aide du métier refusent (Jobber, OpenSolar, Aurora,
  HVAC-Talk) ; lus : Reonic, SolarNexus, SolarPlus, Solargraf, côté éditeur seulement.
- **Trop de rôles dans une très petite équipe** (notre cas : 33 pour 9) : aucun témoignage ; un récit à 80 personnes et une
  fonction de regroupement chez un seul éditeur (Confluence). La cause chez nous n'est pas établie : à lire dans le journal
  des 66 changements et à demander aux personnes.
- **« Passé administrateur pour débloquer »** dans un logiciel de gestion : établi surtout pour des droits sur des
  ordinateurs, très peu pour un ERP.
- **Mesures** : aucune étude ne compare matrice, liste et niveau par module pour un éditeur de rôles ; aucune sur un éditeur
  de rôles au téléphone ; aucun sondage indépendant sur les comptes partagés dans les entreprises de moins de dix personnes
  (les chiffres lus viennent de vendeurs ou d'une banque, bases plus grandes).
- **Écrans** : aucun état d'erreur de connexion vu en image ; aucun écran de connexion en français sur ordinateur ; aucun
  éditeur de rôles vu sur téléphone (deux produits le renvoient au web, deux règlent des droits par personne au téléphone).
- **Reddit** et les réseaux sociaux : jamais lus (refus). C'est la plus grosse source de voix manquante.
- **Notre propre usage** : l'étape 0 du § 3 bis (chaque écran avec chaque rôle, coût d'interaction des trois tâches, lecture
  du journal des 66 changements de rôles) reste à faire avant toute maquette ; ce qu'on fait vraiment prime sur ce document.
- **Après la maquette** : un agent autre que son auteur donnera à chaque exigence retenue un verdict avec capture.

## Fichiers de cette recherche
`roles-brief-lanes.md` (consigne commune des lanes) · `roles-T<1 à 7>-fonctions.md`, `-facilite-beaute.md`, `-voix.md`
(21 fichiers : sources ouvertes, sources refusées, points de donnée, thèmes, contre-argument) · `roles-recontrole.md` ·
`roles-exigences-brouillon.md` et `roles-exigences-complement.md` (états intermédiaires, AVANT recontrôle : remplacés par
le tableau ci-dessus, gardés pour la trace) · ce fichier.
