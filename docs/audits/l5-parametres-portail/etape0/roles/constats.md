# Étape 0 — Rôles et connexion : constats à l'écran

Instrument `http://127.0.0.1:5261`, données de démonstration. Lecture du 01/01/2027. Bureau 1440×900 (les quatre rôles),
téléphone 390×844 (connexion et commercial). Scripts dans `scripts/`, mesures dans `mesures/`, captures dans `captures/`.
Les gestes risqués (Désactiver sur un compte existant, parcours des applications) ont été joués avec les écritures
bloquées côté navigateur : rien n'est parti au serveur.

## Ce que chaque rôle voit

| | Directeur | Responsable | Commercial | Technicien |
|---|---|---|---|---|
| Applications sur la grille | 19 | 16 (sans Tâches, Entités, Administration avancée) | 12 | 12 (les mêmes) |
| Menu du compte | Mes préférences, Paramètres, Utilisateurs, Déconnexion | idem | idem | idem |
| `/parametres`, `?onglet=securite_compte` | ouvert | ouvert | 403 | 403 |
| `/admin/users` | ouvert | ouvert, avec 2 messages d'erreur (PP-11) | 403 | 403 |
| `/admin/roles` | ouvert | ouvert, « Nouveau rôle » et « Modifier » actifs | 403 | 403 |
| `/admin/securite-identite` | ouvert | 403 | 403 | 403 |
| `/admin/gouvernance-acces`, `/admin/tenants`, `/admin/impersonation`, `/admin/demo/nouveau` | non essayés | 403 | 403 | 403 |
| `/mot-de-passe` (à taper à la main) | non essayé | ouvert | ouvert | ouvert |

Les dix adresses : neuf refus et `/mot-de-passe` ouvert pour le commercial et le technicien ; le responsable en ouvre cinq.
Les 12 tuiles du commercial et du technicien s'ouvrent toutes sans 403. Le nom de la tuile ne dit pas toujours l'écran
d'arrivée (technicien : ANALYSE ouvre « Approbations », CRM ouvre le calendrier). Captures `bur-{tech,com}-tuile-0..11.png`,
`bur-{resp,com,tech}-adresse-1..10.png`.

## Constats, du plus gênant au moins gênant

### Graves

**RC-01 — « Désactiver » un compte part au premier clic, sans confirmation, sans message, y compris sur son propre compte.**
Gestes (rev_responsable) : `/admin/users` → survol ou ⋮ d'une ligne → Désactiver. La requête `PATCH` part aussitôt, sur
rev_technicien comme sur la ligne rev_responsable (soi-même) ; requêtes bloquées par le script, les deux comptes sont
restés actifs. Sur le compte d'essai (rev_directeur) : désactivé à l'instant, ni dialogue ni bandeau, seul le badge passe
à « Inactif ». Capture `bur-resp-users-confirm-Désactiver-rev_responsable.png`, `bur-resp-users-menu-rev_responsable.png`,
`bur-dir-essai-compte-desactive-5.png`. Attendu : une confirmation qui nomme la personne, un message après, et pas
d'action « me désactiver ». (« Supprimer », lui, confirme.)

**RC-02 — Un rôle à 2 permissions ouvre 10 applications.**
Gestes : Rôles → Nouveau rôle « essai-l5-etape0 » avec seulement Stock « Voir » et CRM « Voir » ; utilisateur d'essai avec
ce rôle ; connexion. La grille montre STOCK, APRÈS-VENTE, CRM, VENTES, CHANTIERS, INTELLIGENCE, TIERS, ANALYSE, TABLEAU
DE BORD, DOCUMENTS. Capture `bur-essai-arrivee-1.png` (formulaire : `bur-dir-essai-role-1.png`). Attendu : les
applications qui correspondent aux droits cochés, ou le formulaire qui annonce à l'avance ce que la personne verra.
Le formulaire coche d'office les 19 applications (« Aucune restriction »). Les données lisibles dans ces applications avec
ce rôle : à vérifier.

**RC-03 — On ne peut pas savoir, en mots simples, ce qu'un rôle permet.**
Gestes (rev_directeur) : Rôles → ⋮ Commercial → Modifier. La liste n'a que Nom, Type, un nombre (« 41 permissions »,
« 148 permissions ») et un nombre d'utilisateurs ; pas de description. Le seul moyen de lire un rôle est l'éditeur de
modification : environ 5 560 px (6 écrans), 167 à 170 cases, dont 59 libellées et 92 codes bruts sous « AUTRES » dans une
seule colonne étroite (`adsengine_manage`, `ged_gerer`, `veille_ao_voir`, `sav_repondre_client_externe`…). 20 des 41
droits du Commercial sont de ces codes bruts. Ni recherche, ni vue en lecture seule, ni comparaison ; « Annuler » et
« Mettre à jour » seulement tout en bas ; aucun message après l'enregistrement ; rien ne dit combien de personnes sont
touchées. Captures `bur-dir-roles-editeur-Commercial-1.png` à `-7.png`, `bur-dir-roles-editeur-pied.png`.
Attendu : une phrase « peut / ne peut pas » par rôle et des libellés pour chaque droit.

**RC-04 — Impossible de créer un rôle en copiant un autre.**
Gestes : Rôles → ⋮ d'un rôle système : « Modifier » seul ; rôle personnalisé : « Modifier », « Supprimer ». « Nouveau
rôle » part d'une grille vide, sans « copier depuis ». Captures `bur-dir-roles-menu-Commercial.png`,
`bur-dir-roles-nouveau-1.png`. Attendu : « Dupliquer ». Aujourd'hui, refaire un « Commercial sans les remises » demande de
recocher des dizaines de cases en allant relire le modèle dans un autre éditeur.

**RC-05 — Le responsable peut ouvrir le rôle Directeur, toutes cases actives, avec « Mettre à jour ».**
Gestes (rev_responsable) : `/admin/roles` → ⋮ Directeur → Modifier. 167 cases, 0 grisée, bouton actif, aucun
avertissement (idem Commercial). Capture `bur-resp-roles-editeur-Directeur.png`. Attendu : lecture seule pour un rôle
au-dessus du sien. **Rien n'a été enregistré : savoir si le serveur refuse est à vérifier en priorité** (risque
d'auto-élévation).

**RC-06 — « Sécurité du compte » est introuvable même pour ceux qui y ont droit.**
Gestes (rev_directeur) : aucune entrée dans le menu du compte ; menu → Paramètres : l'onglet « Sécurité du compte » est à
y = 998 px, sous l'écran de 900, dans une liste d'une quarantaine d'onglets ; la recherche « Rechercher un réglage » répond
« Aucun réglage correspondant. » pour « mot de passe », « double authentification » et « session ». Captures
`bur-dir-recherche-reglage-mot.png`, `-double.png`, `-session.png`. Attendu : « Mon compte / Sécurité » dans le menu du
compte, et une recherche qui le trouve. (Prolonge PP-01.)

**RC-07 — La page qui permet à tous de changer son mot de passe n'est reliée nulle part, et parle d'un mot de passe temporaire.**
Gestes (rev_commercial, rev_technicien, rev_responsable) : taper `/mot-de-passe` (aucune entrée de menu). Elle s'ouvre
pour tous : « Choisissez votre mot de passe », « Vous pouvez changer votre mot de passe à tout moment », mais le premier
champ s'appelle « Mot de passe temporaire » ; pas d'en-tête, pas de retour ni d'annulation, pas le nom du compte ; titre
collé aux bords au bureau comme au téléphone. Captures `bur-com-adresse-10.png`, `tel-com-mot-de-passe-4.png`. Jamais
validée. Attendu : « Mot de passe actuel », un lien dans le menu du compte, un retour. **Précise PP-01** : le commercial et
le technicien PEUVENT changer leur mot de passe, à condition de connaître l'adresse ; la double authentification et les
sessions leur restent fermées.

### Gênants

**RC-08 — Les sessions actives sont illisibles et ne se ferment qu'une à une.**
Gestes (rev_responsable) : Paramètres → Sécurité du compte. 22 sessions affichées en chaîne technique tronquée (« Mozilla/5.0
(Windows NT 10.0; Win64; x64) AppleWebKit/537.36 … »), IP, « vu », « Révoquer ». Pas de « fermer toutes les autres » ; la
liste, sans repli, repousse le bloc « Mot de passe » au bas d'une page de 2 313 px. Captures `bur-resp-securite-1.png`,
`bur-resp-securite-bas-2.png`. Attendu : appareil et navigateur en clair, « celle-ci », un bouton pour les autres. (Le
nombre vient en partie des lecteurs de cette pile.)

**RC-09 — Le refus de suppression est écrit pour un développeur.**
Gestes : Utilisateurs → ⋮ d'un compte qui s'est connecté → Supprimer → confirmer. « Ce compte a laissé des traces (lié à
3 événements d'usage, … lié à 4 métriques web vitals, lié à 2 outstanding tokens) : désactivez-le au lieu de le
supprimer. » Rejoué deux fois. Captures `bur-dir-essai-suppr-1-2500.png`, `bur-dir-essai-suppr-2-2500.png`. Attendu :
« Cette personne a déjà utilisé le logiciel : désactivez son compte. » Conséquence : tout compte qui s'est connecté une
fois ne se supprime plus (le bouton « Désactiver le compte » proposé est bien).

**RC-10 — Admin Ventes se voit proposer Modifier, Désactiver, Supprimer, puis est refusé.**
Gestes (rev_adminventes) : `/admin/users` : pas de « Nouvel utilisateur » (bien), mais les actions de ligne sont là ;
Désactiver sur le compte d'essai → « Droit « Gérer les utilisateurs » manquant. » (403), plus 403 sur les licences.
Captures `bur-adminventes-users-menu-2.png`, `bur-adminventes-users-desactiver-refus-4.png`. Attendu : pas d'action
qu'on ne peut pas faire. (Corrige l'inventaire : la création est bien masquée.)

**RC-11 — La liste des utilisateurs ne dit pas qui est qui, et « Modifier » ne permet pas de corriger le nom.**
Gestes : Utilisateurs : colonnes identifiant, Poste (« — » partout dans ce semis), Email, Rôle, Actif ; ni prénom et nom,
ni dernière connexion, ni double authentification, ni superviseur. « Nouvel utilisateur » demande Prénom, Nom,
Superviseur direct ; la fenêtre « Modifier » (intitulée « Employé — … ») n'a aucun des trois. Les noms complets
apparaissent pourtant dans la liste des superviseurs et dans « Équipe & rôles ». Captures `bur-dir-menu-admin-users.png`,
`bur-resp-users-nouveau-1.png`, `bur-resp-users-modifier-1.png`. Attendu : le nom de la personne dans la liste, les mêmes
champs à la création et à la modification.

**RC-12 — Créer un compte oblige à inventer un mot de passe à l'aveugle.**
Gestes : « Nouvel utilisateur » : un seul champ « Mot de passe », sans confirmation, sans « afficher », sans générateur,
règle annoncée seulement après le refus (« au minimum 8 caractères ») ; « changement à la première connexion » est
décoché par défaut. Capture `bur-dir-essai-compte-mdp-faible-1.png`. Attendu : un mot de passe temporaire proposé et le
changement demandé d'office, ou une invitation.

**RC-13 — Le message de mot de passe faux parle de compte inactif.**
Gestes : `/login`, identifiant inventé, mauvais mot de passe : « Aucun compte actif n'a été trouvé avec les identifiants
fournis » (0,9 s). Une faute de frappe se lit comme « mon compte est désactivé ». Et l'écran ne propose rien si le mot de
passe est oublié (déjà noté dans PP-01). Capture `bur-anonyme-connexion-erreur-3.png` (bureau ; au téléphone ma capture est prise avant la réponse).
Attendu : « Identifiant ou mot de passe incorrect », et « Mot de passe oublié ? Demandez à votre administrateur ».

**RC-14 — Cliquer sur « 11 utilisateurs » ne montre rien, et le nombre compte les comptes désactivés.**
Gestes : Rôles → « 11 utilisateurs » (Technicien) : la liste s'ajoute sous le tableau à y = 955 px, hors de l'écran ;
seul le chevron change. Avec le compte d'essai désactivé, le rôle affiche toujours 12. Capture
`bur-dir-roles-porteurs-apres-clic.png`. Attendu : la liste visible à l'endroit du clic, et les actifs seuls (ou les
inactifs signalés).

**RC-15 — Une personne se gère à deux endroits, qui ne disent pas la même chose.**
Gestes : Paramètres → Équipe & rôles : fonctions, départements, équipes, « À compléter (18) » (fonction manquante), et en
pied « La gestion des employés se fait dans Administration → Utilisateurs (menu latéral) » alors que le menu s'appelle
Paramètres. Utilisateurs, lui, a un « Poste » en texte libre et aucune « Fonction ». Après création, le bandeau renvoie
vers « Paramètres → Équipe » pour le responsable direct, que le formulaire demandait déjà. Capture `bur-dir-equipe-1.png`.

**RC-16 — Sans être connecté, « Créer votre société » est ouvert à tous.**
Gestes : déconnecté, `/register` : formulaire complet, exemple d'identifiant « Ex. r.kasri », carte collée au tiers gauche
d'un écran large. Capture `bur-anonyme-adresse--register.png`. Non envoyé : savoir si l'inscription est fermée côté
serveur est à vérifier. Attendu : pas de page d'inscription sur l'ERP d'une seule entreprise.

### Mineurs

- **RC-17** — Déconnecté, une adresse inconnue (`/mot-de-passe-oublie`) affiche l'habillage complet de l'application
  (« UTILISATEUR », « Déconnexion », recherche, cloche) autour du 404, avec des 401 en rafale.
  `bur-anonyme-adresse--mot-de-passe-oublie.png`.
- **RC-18** — Connexion : le curseur n'est dans aucun champ à l'ouverture, les libellés ne sont pas liés aux champs
  (un clic sur le libellé ne fait rien, à vérifier à la main), pas d'`autocomplete` (remplissage par le gestionnaire de
  mots de passe à vérifier), l'œil n'est pas atteint au clavier. `bur-anonyme-connexion-1.png`.
- **RC-19** — Sécurité du compte : les trois champs de mot de passe sont vides mais affichent « •••••••• » : ils semblent
  déjà remplis, et le bouton grisé ne s'explique pas. `bur-resp-securite-bas-2.png`.
- **RC-20** — Au-dessus de l'onglet Sécurité du compte, le sous-titre annonce « Ces informations apparaissent dans
  l'en-tête de vos devis et factures PDF ». `bur-resp-securite-1.png`.

## Déjà connus, revus ici
- PP-01 : confirmé, avec la précision de RC-07.
- PP-10 : confirmé, aussi au téléphone (entrées de 32 px), puis page 403. `tel-com-menu-compte-2.png`, `tel-com-parametres-403-3.png`.
- PP-11 : confirmé (2 bandeaux, 403 sur `/api/django/adminops/licences/`). `bur-resp-adresse-3.png`.

## Une ligne de beauté par écran
Connexion : sobre et centrée. Rôles : tableau propre, éditeur en mur de cases. Utilisateurs : tableau propre mais pauvre.
Sécurité du compte : page très longue dominée par les sessions. `/mot-de-passe` : nue, sans marge.

## Ce qui est bien et ne doit pas être cassé
- La page 403 : claire, sans jargon, avec « Retour à l'accueil ».
- Une adresse protégée sans session renvoie à `/login?next=…` ; après déconnexion, « Précédent » ne rentre pas.
- Nombre d'utilisateurs par rôle dans la liste ; noms des rôles système verrouillés.
- « Propriétaire protégé » et absence d'action destructrice sur les lignes Directeur et demo_admin vues par le responsable.
- « Directeur — donné par un Directeur seulement ».
- Les suppressions (compte, rôle) nomment la cible ; le refus propose « Désactiver le compte ».
- Technicien dans Stock : les blocs sans droit le disent sur place, sans erreur.
- « À compléter » dans Équipe & rôles.

## Pas essayé, et pourquoi
- **Délai avant que l'écran d'un utilisateur change après un changement de droits ou de rôle : NON MESURÉ.** Ma mesure
  était mauvaise (le compte voyait déjà les applications guettées), le script a ensuite échoué, et le mot de passe d'essai
  n'existait qu'en mémoire ; le changer ou créer un second compte était hors limites.
- Activer la double authentification et s'en servir, révoquer une session, changer un mot de passe, changement forcé à la
  première connexion : interdits ou risqués sur cette pile.
- Enregistrer un rôle système ; refus serveur pour RC-05 et pour l'auto-désactivation (RC-01).
- Actions groupées des utilisateurs, suppression d'un rôle porté, connexion au portail, `/landing`, envoi de `/register`,
  majuscule automatique de l'identifiant sur un vrai téléphone, troisième mot de passe faux (verrouillage).

## Ce qui reste sur la pile
- Le compte `essai-l5-etape0` : **inactif**, rôle « Technicien (Système) », non supprimable (traces). Le rôle Technicien
  affiche donc 12 utilisateurs au lieu de 11.
- Le rôle d'essai `essai-l5-etape0` est supprimé (16 rôles).
- Mes sessions de connexion et 2 échecs de connexion sur l'identifiant inventé `essai-l5-inconnu`.
- Le compte portail `essai-l5-etape0@example.invalid` n'est pas de moi : non touché.
