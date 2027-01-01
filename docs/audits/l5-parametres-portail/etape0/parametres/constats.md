# Étape 0 — Paramètres et administration : constats à l'écran

Instrument `http://127.0.0.1:5261`, données de démonstration. Lecture du 01/01/2027. Bureau 1440×900 (les quatre rôles),
téléphone 390×844 (directeur et commercial). Scripts dans `scripts/`, mesures dans `json/`, captures dans `captures/`.
Un autre lecteur utilisait l'instrument en même temps (réinitialisations de mot de passe et compte
`essai-l5-etape0@…` visibles dans le journal : pas de moi).

## Ce que chaque rôle voit

| | Directeur | Responsable | Commercial | Technicien |
|---|---|---|---|---|
| Menu du compte | Mes préférences, Paramètres, Utilisateurs, Déconnexion | idem | idem | idem |
| `/parametres` (33 onglets, 6 familles) | ouvert | ouvert | **403** | **403** |
| Utilisateurs (`/admin/users`) | ouvert | ouvert, avec 2 messages d'erreur | **403** | **403** |
| Rôles (`/admin/roles`) | ouvert | ouvert | pas d'entrée | pas d'entrée |
| Menu de gauche de l'app Paramètres | 27 entrées + les 33 onglets | 17 entrées + les 33 onglets | — | — |
| Tuiles absentes de la grille | — | Tâches, ENTITÉS, ADMINISTRATION AVANCÉE | PARAMÈTRES, PUBLICITÉ, PORTAIL CLIENT, Tâches, ENTITÉS, ADMINISTRATION AVANCÉE, DONNÉES | idem commercial |
| `/parametres/notifications` (cloche) | ouvert | ouvert | ouvert | ouvert |
| `/mon-compte`, `/profil` | 404 (commercial et technicien vérifiés) | | 404 | 404 |

Aucune erreur de console ni de réseau sur les 33 onglets (directeur).

## Constats, du plus gênant au moins gênant

### Bloquants

**PP-01 — Un commercial ou un technicien ne peut ni changer son mot de passe ni activer la double authentification.**
Gestes (rev_commercial, rev_technicien) : menu du compte → Paramètres (403) ; → Utilisateurs (403) ; « Mes
préférences » lu en entier (numéro, thème, densité, module d'accueil : rien sur le mot de passe) ; `/parametres?onglet=securite_compte`
(403) ; `/mon-compte`, `/profil` (404) ; recherche Ctrl+K « mot de passe » (aucun résultat) ; page de connexion sans « Mot de passe oublié ».
Captures : `bur-tech-compte-3.png`, `bur-com-tour-5.png`, `bur-com-prefs-1.png`, `bur-com-connexion-1.png`, `tel-com-menu-2.png`.
Attendu : chaque compte atteint « mon mot de passe / ma double authentification / mes sessions ».

**PP-02 — Au téléphone, toucher un onglet des Paramètres semble ne rien faire.**
Gestes (directeur, 390×844) : Paramètres → toucher « Leads », puis « Sécurité du compte ». L'onglet se colore, l'écran
ne bouge pas : la liste des 33 onglets est empilée au-dessus du contenu. « Instructions de paiement » (Société) est à
3857 px, le champ « mot de passe actuel » à 4973 px (environ 6 écrans) ; la consigne de Référentiels à 512 px.
Captures : `tel-dir-tap-4.png`, `tel-dir-tap-6.png`, `tel-planche-1.png`.
Attendu : le contenu de l'onglet apparaît tout de suite.

### Majeurs

**PP-03 — Les aperçus des messages WhatsApp affichent des accolades au lieu des valeurs.**
Gestes : Paramètres → Messages & relances → cadre « Aperçu (exemple) ». On lit « voici votre devis {marque}
(DEV-2026-0001) » (devis, facture, rappel) et « Bonjour M. {prenom}, je suis {conseiller} de {marque} », {mois_dossier}.
Le nom, la référence et le lien sont remplis, pas ceux-là. Captures : `bur-dir-msg-3.png`, `bur-dir-gabarit-2.png`.
Attendu : un aperçu tel que le client le lira. Ce que reçoit réellement le client n'a PAS été vérifié (voir « à vérifier ») ;
s'il reçoit la même chose, ce constat devient bloquant.

**PP-04 — Au bureau, cliquer un onglet du bas de la liste fait arriver au milieu de sa page.**
La liste des onglets mesure 1597 px. Après clic sur « Référentiels » (à y=1475), la page reste défilée : titre à -332 px,
consigne d'enregistrement à -839 px. Même chose : Avancé (-703), Exports planifiés (-521), Sécurité du compte (-362).
Capture : `bur-dir-t2-5.png`. Attendu : le haut de l'onglet choisi, la liste restant en place.

**PP-05 — La recherche de réglages ne trouve pas des réglages courants, et « relance » mène au mauvais endroit.**
Gestes : champ « Rechercher un réglage ». « Aucun réglage correspondant » pour : cadence, mot de passe, 2FA,
notification, référentiel, application, heure d'appel, jours fériés. « relance » ne propose que « Messages & relances »
(factures impayées), jamais les cadences de relance des leads (Référentiels). La recherche Ctrl+K ne trouve rien non
plus pour mot de passe, paramètres, notifications, 2FA. Trouvés : TVA, logo, RIB, ICE (avec de faux positifs « force
motrice », « services swappables »), validité, utilisateur, couleur, devis, whatsapp.
Capture : `bur-planche-recherche.png` (`bur-dir-t7-12.png`, `-13.png`).

**PP-06 — Changer les niveaux de relance des impayés ne laisse aucune trace.**
Gestes : Messages & relances → consigne du niveau 1 → « Enregistrer les niveaux » (remise ensuite). Le « Journal des
modifications » est identique avant et après ; le journal d'activité ne montre que des connexions.
Capture : `bur-dir-niveaux-1.png` ; mesure `json/10-journal.json`. Attendu : qui, quand, ancienne et nouvelle valeur.

**PP-07 — « Qui a changé quoi » : enterré et illisible.**
Paramètres → Avancé → « Journal des modifications », à 3683 px (environ 4 écrans). Lignes avec des mots internes
(« referentiels », « profil », « libelle=… → libelle=… », aussi dans le filtre), « Étape de cadence de relance
modifié » ; « Mot de passe réinitialisé · utilisateurs · rev_directeur — → réinitialisé » ne dit pas le mot de passe de
qui. Captures : `bur-dir-journal-2.png`, `bur-dir-plein-28.png`.

**PP-08 — Référentiels envoie au mauvais endroit pour la TVA par défaut.**
Texte de l'onglet : « Le taux par défaut des nouveaux documents se règle dans Société (« TVA standard ») ». Société n'a
aucun champ TVA ; il est dans Devis & Factures (« Taux standard (%) » 20.00, « Taux panneaux PV » 10.00, tout en bas).
Captures : `bur-dir-t2-9.png`, `bur-dir-plein-6.png`.

**PP-09 — Les notifications « Push sur cet appareil » sont affichées activées alors qu'aucun push n'est possible.**
Navigateur avec permission « denied » et sans abonnement : tous les interrupteurs Push sont allumés, sans avertissement.
Capture : `bur-dir-push-3.png` (navigateur automatisé ; à revoir sur un vrai appareil). Attendu : « push non activé sur
cet appareil » avec le moyen de l'activer.

**PP-10 — Commercial et technicien se voient proposer « Paramètres » et « Utilisateurs », qui répondent 403.**
Menu du compte, bureau et téléphone. Captures : `bur-com-tour-5.png`, `tel-com-menu-2.png`.

**PP-11 — Le responsable reçoit deux erreurs de permission en ouvrant Utilisateurs.**
Menu du compte → Utilisateurs : deux messages « Vous n'avez pas la permission d'effectuer cette action. » (403 sur
`/api/django/adminops/licences/`), alors qu'il n'a rien demandé. Directeur : rien. Capture : `bur-resp-users-1.png`.

**PP-12 — Éditeur de cadence : valeurs tronquées et onglet coupé.**
Référentiels → cadences : « Délai (min) » 150 s'affiche « 15( », les libellés sont coupés (« 2e appel — laisser ur »),
la bande d'onglets dépasse (« Générique — historique, ne plus assigner » finit à 1468 px sur 1440).
Captures : `bur-dir-cad-4.png`, `bur-dir-plein-32.png`. Risque : lire ou corriger un mauvais délai.

**PP-13 — Rendu téléphone abîmé.**
Notifications : interrupteurs étirés en ovales 36×44 (36×20 au bureau), colonne Push coupée (bord à 425 px pour un écran
de 390), page qui glisse de côté ; même interrupteur étiré sur « Nouvel utilisateur ». Référentiels : champs d'ajout
réduits à « Lib », « Dél », « Esc », libellés de cadence tronqués. Utilisateurs : grand cadre vide à côté du crayon.
Titres coupés (« Administ… / Para… »). Captures : `tel-dir-notif-11.png`, `tel-com-notif-5.png`, `tel-dir-nouvel-10.png`,
`tel-dir-cadence-7.png`, `tel-dir-users-9.png`, `tel-planche-2.png`.

**PP-14 — On ne sait pas comment chaque section s'enregistre.**
Société : un bouton en bas, hors écran (champ à 1522 px, bouton à 1722), « Enregistré ! ». Cadence : enregistré en
quittant le champ, AUCUNE confirmation (1,35 s). Niveaux de relance : bouton propre, « Niveaux enregistrés ».
Notifications : immédiat à la bascule. Et 18 onglets annoncent « Cet onglet dispose de ses propres boutons
d'enregistrement dans la section » sans aucun bouton « Enregistrer » : Démo & Onboarding, Clients, Réalisations, Modèles
brandés, Checklists, Étapes chantier, Kits d'outillage, Documentation terrain, Sécurité & terrain, Équipe & rôles,
Sécurité du compte, Automatisations, Données, API & Webhooks, Couverture i18n, Applications, Référentiels, Exports
planifiés. Captures : `bur-dir-t1-4.png`, `bur-dir-cad-5.png`.

**PP-15 — Pages très longues où l'essentiel est enterré.**
Messages & relances : 25882 px (environ 29 écrans), 158 champs, 75 boutons « Enregistrer ». Traductions 21001 px
(530 champs), Applications 6258, Avancé 6082 (13 cadres sans rapport : ROI, règles de mot de passe, devis, heure de
départ, équipes, journal…). Sécurité du compte : le formulaire de mot de passe est SOUS toute la liste des sessions
(y=2289 px), sessions décrites par la chaîne brute « Mozilla/5.0 (Windows NT 10.0…) AppleWebKit… » (liste gonflée par
les connexions automatisées). Captures : `bur-dir-plein-20.png`, `bur-dir-plein-28.png`.

**PP-16 — L'adresse ne suit pas l'onglet.**
`?onglet=messages` puis clic sur Avancé : adresse inchangée, F5 revient à Messages. Depuis `/parametres`, Sécurité du
compte puis F5 : retour à Société. « Précédent » quitte les Paramètres au lieu de revenir à l'onglet d'avant. On ne peut
ni envoyer ni mettre en favori ce qu'on regarde. `?onglet=nimporte` montre Société sans rien dire.
Captures : `bur-dir-t8-15.png`, `bur-dir-t8-16.png`.

### Mineurs

- **PP-17** — F5 ou fermeture avec une saisie non enregistrée : aucun avertissement, saisie perdue (`json/13-retour.json`).
- **PP-18** — « Module d'atterrissage au login » propose au commercial et au technicien des apps qu'ils n'ont pas
  (PARAMÈTRES, ENTITÉS, DONNÉES…) : `bur-com-prefs-1.png`, `bur-tech-prefs-1.png`.
- **PP-19** — Nouvel utilisateur : rôle présélectionné « Utilisateur (Système) », rôles « Portail client / fournisseur /
  partenaire » mêlés au personnel, tous suffixés « (Système) » sans description : `bur-dir-nouvel-8.png`.
- **PP-20** — Le sous-titre « Ces informations apparaissent dans l'en-tête de vos devis et factures PDF » reste sur tous
  les onglets, y compris Sécurité du compte : `bur-dir-plein-20.png`.
- **PP-21** — Champ de recherche : texte d'aide coupé (« Rechercher un réglage (ex. ») et deux croix d'effacement côte à
  côte : `bur-planche-recherche.png`, `tel-dir-cherche-8.png`.
- **PP-22** — Les trois champs de mot de passe vides montrent « •••••••• » : on les croit préremplis (`bur-dir-plein-20.png`).
- **PP-23** — Codes internes « PA1, PA3 … PA6 » visibles dans Avancé : `bur-dir-plein-28.png`.

### Beauté (une ligne par écran)
- Société, Devis, Notifications (bureau) : propres et aérés. Avancé, Messages, Traductions : empilements sans hiérarchie.
- Liste des 33 onglets + menu de gauche de 27 entrées : deux menus côte à côte, la zone utile commence à mi-écran.

## À vérifier (pas vu jusqu'au bout)
- PP-03 : les envois WhatsApp réels remplacent-ils {prenom}, {conseiller}, {marque} ?
- PP-18 : ce qui arrive quand on choisit comme accueil une app interdite.
- Les liens « Activer » / « Ouvrir Applications » mènent-ils à Société (dit par l'inventaire, non joué).
- Listes vides dans Référentiels (TVA, conditions, unités) et « 18 fonctions à compléter » (Équipe) : semis probable, pas un constat.

## Vérification de l'inventaire
Confirmé à l'écran : adresse non synchronisée avec l'onglet ; texte TVA faux ; « relance » mène aux impayés ; onglets
ignorés par la recherche (testés : notifications, mot de passe, référentiels, applications) ; sécurité du compte
réservée à responsable/admin.

## Ce qui est BIEN et ne doit pas être cassé
- Garde « Modifications non enregistrées » (menu et retour dans l'application, se réarme) : `bur-dir-garde-1.png`.
- Saisies conservées quand on passe d'un onglet à l'autre ; `?onglet=` direct fonctionne.
- Retour du bouton (« Enregistré ! », « Niveaux enregistrés ») ; consigne d'enregistrement en tête d'onglet là où elle est juste (Société, Leads, Devis, Avancé).
- Société : aperçu d'en-tête, « Aperçu PDF », avertissement légal sur l'ICE.
- Cadence : il est dit que les changements ne touchent que les futures relances.
- Notifications simples, atteignables par tous les rôles depuis la cloche.
- Page 403 claire avec « Retour à l'accueil » ; le responsable voit que « Directeur » est « donné par un Directeur seulement ».
- Filtre du journal ; pastille « cet appareil » dans les sessions.

## Non essayé, et pourquoi
- Créer un utilisateur, changer un rôle, un mot de passe, la double authentification, le thème de société : interdit (formulaires menés jusqu'au dernier pas).
- Révoquer une session, réinitialiser la démo, exports : destructif ou hors mission.
- Envoi réel WhatsApp / e-mail ; vrai téléphone et vraie permission push ; Firefox / Safari.
- Téléphone pour responsable et technicien (non demandé). Les écrans annexes du menu directeur (Playbooks, SLA, Corbeille…) : entrées recensées, non parcourus.

## État laissé
Deux valeurs d'essai écrites puis remises (instructions de paiement vide, libellé de l'étape 1 « Message d'identité »),
consigne de relance et préférence « Nouveau lead assigné » remises. Les lignes d'essai (« Essai L5 étape 0 », « Essai
journal L5 ») restent dans le journal des modifications.
