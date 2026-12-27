# L5 « Prise en main » (onboarding accordé par le Directeur) — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 26/12/2026 par la session cloud du tour 0 · poussé sur `claude/gallant-mendel-qn8nn0`.
**Prochaine action unique** : assembler les lanes de construction du lot 0 (branches `lane/pem-a` PEM1-3,
`lane/pem-b` PEM20, `lane/pem-c` PEM11) sur `claude/gallant-mendel-qn8nn0`, pousser, lire la CI de la PR
taqinor/taqinor-os#1752, puis lancer la vague suivante (PEM4-6, PEM9-15, PEM21-26, PEM27) selon les `@after` du plan.

## Demande et cadre
- Demande de Reda (26/12/2026), résumée sans la déformer : un L5 sur une nouvelle prise en main que le Directeur peut
  accorder ou non à un nouvel employé ; les meilleures fonctions, bien plus simple à utiliser, très belle ; plusieurs
  tours de recherche dans les forums, des milliers de preuves solides ; une première maquette, puis la suivre ; autant
  de lanes parallèles que possible ; commencer par Commercial et Technicien ; facile à changer quand les fonctions de
  ces rôles changeront, si possible « dynamique » (chaque nouvelle fonction apporte son petit morceau), mais très simple.
- Lecture faite et dite à Reda : « how people like the stock to be » = « comment les gens aiment que la prise en main
  soit » (pas contredit).
- Niveau L5 · régime **MIXTE** lu sur `origin/main@8b8099a44` (P = 5,5 / 14 = 39 % : 1 promesse servie, 9 partielles,
  4 absentes ; détail `inventaire.md`).
- Coût : non mesuré. Session cloud : quota hebdomadaire illisible, aucun instrument de revue → cette session = tour 0
  (recherche, conception, maquettes, contrat, plan). La construction et les tours de relecteurs se font dans des
  sessions neuves, méthode par écran de `.claude/skills/go-deep/L5.md`.
- Poste mesuré : 4 cœurs, 15 Go, 58 Go libres, Docker non démarré.

## Où sont les choses
- Tout vit dans `docs/audits/l5-onboarding/` :
  - `inventaire.md` — l'existant (cinq mécanismes d'accueil, 14 promesses, défauts lus dans le code).
  - `inventaire-gestes.md` — par rôle : droits, écrans, 11 gestes Commercial, 13 gestes Technicien, preuve en base et
    événement du bus pour chacun (existant ou à créer).
  - `recherche/BRIEF.md`, `recherche/R1/` (12 registres), `recherche/R2/`, `recherche/verif/` (contre-vérifications
    par relecteurs neufs), `recherche/SYNTHESE.md` (quand écrite).
  - `conception.md` — proposition v1 (rien n'y est une décision de Reda).
  - `maquettes/` — 14 écrans `.dc.html` + `canvas.json`, `BRIEF-MAQUETTES.md`, `CORRECTIONS-v1.1.md`.
- Maquette en ligne (privée, visible par Reda) : https://claude.ai/artifact/E9MVjETptgs86qRzKVQE9D
- Propriétaire des fichiers `apps/onboarding` : unité « parametres » (`docs/plans/PLAN_AUDIT_PARAMETRES.md`), à
  revérifier avec `scripts/check_ownership.py` avant d'inscrire les tâches.
- Environnement cloud « taqinor-os » : 18 hôtes de recherche ajoutés avec l'accord de Reda (liste dans
  `recherche/BRIEF.md`). `WebFetch` ne les résout pas ; `curl -sL -m 30 -A "Mozilla/5.0"` oui.

## Déroulé
1. Sonde de régime, inventaire de l'existant, inventaire des gestes par rôle.
2. Recherche tour 1 : 12 lanes, 1 839 preuves comptées par script.
3. Contre-vérification V1 (A, B, C, D, E, G) : 179 preuves relues à la source, 168 exactes, 11 proches, 0 introuvable,
   0 fausse ; 6 problèmes de fond et 24 phrases de résumé trop fortes, à corriger dans la synthèse.
4. Conception v1 et 14 écrans de maquette (4 lanes), posés sur le canevas et regardés rendus.
5. Recherche tour 2 : 7 lanes (4 rendues : 565 preuves), contre-vérification V2 (H à L).
6. Corrections v1.1 des maquettes (incohérences entre écrans).

## Décisions de Reda (26/12/2026, recopiées dans `docs/claude-memory/prise-en-main-decisions-l5.md`)
1. Les cinq mécanismes existants sont remplacés par la seule « Prise en main ».
2. Fiche d'exemple d'abord pour le commercial.
3. Le référent valide « Prêt » (le Directeur garde « Valider moi-même »).
4. Texte et image d'abord ; emplacement vidéo caché tant qu'il est vide.
Maquette v1.2 : `maquettes/CORRECTIONS-v1.2.md`.

## Construction (ajouté le 26/12/2026)
- Reda, 26/12 au soir : « stop asking me », « keep always all lanes full, I want this to finish asap ». Plus aucune
  question ; les choix par défaut sont écrits au contrat (§ 3 « À CONFIRMER ») et ci-dessous.
- Pris par défaut sans lui redemander : les deux migrations de schéma additives (PEM3 tables de l'app `onboarding`,
  PEM20 colonne « exemple » sur lead et client) sont construites — elles ne s'appliquent en production qu'à son
  déploiement ; PEM52 (sixième mécanisme, l'aide de terrain du téléphone) suit la décision n° 1 : retiré en dernier,
  après le remplaçant vérifié ; le téléphone de la fiche d'exemple est celui de l'employé ; aucun envoi réel n'est
  possible depuis la fiche d'exemple (recherche R3/S).
- Plan : groupe PEM, 52 tâches dans 12 plans (`grep -rn "PEM[0-9]* —" docs/plans`). Brief des lanes :
  `BRIEF-CONSTRUCTION.md`. PR en brouillon : taqinor/taqinor-os#1752 (suivie par la session).
- Claims : `plan_claims.py claim app:onboarding` a échoué depuis la session cloud (aucune clé gardée) — à reprendre
  depuis un poste si une autre session travaille sur les mêmes plans.
- Outils dans le conteneur cloud : dépendances backend et frontend installées ; Postgres 16 local présent ;
  `dockerd` démarre (essai de 20 s) — une pile de revue est donc possible ici, pas encore montée.
- Recherche : 3 tours, synthèse `recherche/SYNTHESE.md` (3 137 lignes de preuve recomptées pour les tours 1 et 2,
  tour 3 en plus) ; contre-vérifications V1, V2, V3 (0 citation introuvable ; 3 à 9 % de preuves mal employées,
  corrigées dans la synthèse).

## Restes connus
- Aucune voix marocaine ou arabophone solide au tour 1 (lane dédiée au tour 2).
- Aucune mesure du délai jusqu'à la première vente solaire.
- Chiffres primaires RH des petites entreprises : sites fermés à la lecture automatique.
- Rien n'est construit ; rien n'est en ligne.

## Point du 26/12/2026, 03 h 30 UTC (construction, vague 1)
- Fusionné sur la branche et poussé : PEM1, PEM2, PEM3 (cochées), PEM27 (carte) et PEM29 (carte montée dans
  « Ma journée ») livrées, preuve en direct due ; recherche tour 3 complète (W : 311 preuves).
- `main` fusionné dans la branche (conflits de plans avec la campagne L5 Stock : les deux groupes gardés).
- Garde rouge CONNUE tant que l'acceptation du lot 1 (PEM30) n'est pas jouée : `check_test_placement` veut le test de
  la carte cité sur une tâche COCHÉE, `check_acceptation` veut un enregistrement PASS avant de cocher PEM27. On ne
  contourne ni l'une ni l'autre : jouer PEM30 sur la pile de revue, enregistrer, cocher.
- Lanes en cours : D (PEM4-6, serveur), E (PEM9, PEM16), F (PEM10, PEM18, PEM12), G (PEM13, PEM19, PEM14, PEM15),
  B (PEM20), C (PEM11 + chemin `generer-pdf`), pile de revue légère sans Docker (`scratchpad/pile/`).
- Ensuite : PEM7-8 (gardes) et PEM21-26 (fiche d'exemple) dès que B et D rendent ; PEM28 (écran Main) ; lots 2 à 6.
- Choix pris sans demander (Reda dort, « stop asking ») : la croix de la carte la replie pour la session seulement
  (la maquette disait « fermer pour de bon » : à trancher par un relecteur, défaut = session) ; heures affichées en
  GMT (règle P94-08 du dépôt), l'échantillon du contrat sera aligné.
- À faire au moment de cocher PEM21/PEM23 (après preuve en direct) : `check_forme_code` veut une tâche COCHÉE qui cite `apps/crm/views.py` (+14 lignes, PEM21), or ce fichier appartient à l'unité « crm » et PEM21 vit dans le plan « lead » : déposer une tâche PEM54 dans le plan propriétaire de `crm/views.py` (ou le transverse) qui porte ces lignes, la cocher avec PEM21.

## Point du 26/12/2026, 05:30 UTC

- Branche d'intégration `claude/gallant-mendel-qn8nn0` @ 497ff41f02 (main fusionné à 05:05 UTC). PR brouillon #1752.
- Fusionné depuis le point précédent : Technicien au téléphone (PEM36-38), Référent (PEM40, PEM42), accord à la création du compte et interrupteur (PEM44, PEM45), fiche d'exemple (PEM21-23), gestes du chantier, du SAV et du stock (PEM13, 14, 15, 19), gardes de couverture et d'ancres (PEM7, PEM8). `check_ancres_aide` : 24 gestes, 0 défaut.
- Cochées : PEM1-7, 8-16, 18-20, 22. Livrées, preuve en direct due : PEM21, 23, 27-29, 31-34, 36-38, 40, 42, 44-46.
- Lanes en cours : S (fiche d'exemple à l'écran, `lane/pem-s`), T (PEM24-26, `lane/pem-t`), U (PEM48, `lane/pem-u`), V (retrait des cinq anciens mécanismes PEM49-51, `lane/pem-v` — à ne fusionner qu'après K5 vert, K18), relecture adverse du serveur (rapport `scratchpad/revue-serveur.md`), pile de revue sans Docker (`scratchpad/pile/`, migration de la base en cours).
- Chemin critique : la pile de revue → rejeux en direct (PEM30, 35, 39, 41, 43, 47) par des relecteurs neufs → enregistrements PASS → cocher les tâches d'écran → `check_test_placement` vert → la CI joue enfin les tests.
- PEM52 (sixième mécanisme, aide de terrain du téléphone) : PAS construit, la question reste à Reda ; la lane V n'y touche pas.

## Point du 26/12/2026, 20:40 UTC (après trois tours de relecteurs neufs sur le produit réel)

- Branche `claude/gallant-mendel-qn8nn0`, PR brouillon #1752, `main` fusionné à 20:10 UTC (4b9b38b6d5). Tout est construit
  sauf PEM52 ; rien n'est coché au-delà du point précédent, rien n'est en ligne, la fonction `prise_en_main` reste éteinte.
- Pile de revue : `scratchpad/pile/` (fiche `FICHE.md`), servie en **build de production** (`vite build` puis `vite preview`)
  depuis le tour 2 — en mode développement la liste « CRM > Leads » est vide (défaut du dépôt, hors périmètre, voir « À déposer »).
- **Tour 1** (3 relecteurs) → 68 constats corrigés. **Tour 2** → Directeur 20/23, Technicien 11/14, Commerciale 24/31 ;
  lanes Z8 à Z13 et Z15 fusionnées. **Tour 3** (sur 07c454c074) :
  - Directeur et référent : **utilisable seul**, aucun écart de droits (API et écran), 16 corrigés, 0 régression ;
    restes D3-01 (corrigé depuis), C-12 (titre « Mes a… » du bandeau à 390 px : coquille de l'ERP, hors périmètre).
  - Technicien : 12 corrigés, 0 régression, TelBienvenue et TelJournee FIDÈLES ; **4 nouveaux** (B3-01 fiche sans modèle,
    B3-02 consommation jamais cochée, B3-03 bouton de fin vers un 403, B3-04 « ? Aide » hors ligne) → lane Z16, fusionnée.
  - Commerciale : 14 sur 20 rejouables corrigés (70 %, sous le seuil K3) ; **2 bloquants** : « Envoyer le devis » et
    « Enregistrer une visite sur place » impossibles sur la seule fiche d'exemple (A3-04, A3-08) → lane Z17 ;
    guidage hors écran ou vers le mauvais endroit (A3-01, 02, 07, 09, 10) et restes du tour 2 → lane Z18.
- **Choix pris sans demander (à dire à Reda)** : sur la fiche d'exemple, chaque geste se fait EN ENTIER et À BLANC
  (mêmes écrans, le bouton dit « exemple, rien ne part », rien n'atteint un client ni un chiffre) — il remplace le choix
  précédent « le devis d'exemple n'est jamais envoyable », qui rendait la prise en main infinissable. Un geste que le
  produit ne peut pas offrir (aucun modèle de fiche) n'est ni proposé ni compté. La preuve d'un geste est toujours un
  acte que le rôle peut faire lui-même (consommation : la ligne notée, pas la validation du bureau).
- **Questions ouvertes pour Reda, non bloquantes** : (1) relance d'un geste et « sait déjà » ouverts à tout porteur de
  `users_gerer`, même non référent ; (2) un responsable d'un métier peut accorder ou valider pour un employé d'un autre
  métier ; (3) un rôle sur mesure avec `users_gerer` sans `roles_gerer` n'écrit un mot que s'il est référent ; (4) PEM52 ;
  (5) Paramètres garde un onglet plus ancien nommé lui aussi « Prise en main » (mise en route de la société).
- **Reste avant la fusion** : recevoir Z17 et Z18 ; rafraîchir la pile ; rejouer les cinq parcours K5 ×3 et le contrôle
  d'accessibilité ; contre-vérifier sur le produit les corrections du tour 3 (dont la bulle de Z15) ; écrire les
  enregistrements PASS `docs/audits/acceptation/PEM/` (PEM30, 35, 39, 41, 43, 47, 53) ; cocher les tâches d'écran avec
  « Nouveau fichier car : » pour les 18 fichiers de test neufs et la tâche PEM54 (lignes de `crm/views.py`) ;
  une passe critique finale ; fusion par la file. Gardes rouges CONNUES jusqu'au cochage : `check_test_placement`,
  `check_ancres_taches` (PEM50).
- **À déposer à part (hors périmètre, non touché)** : liste des leads vide en mode développement (double montage +
  promesse partagée annulée) ; course sur `interventions/<id>/safety/` (500 IntegrityError à deux lectures simultanées).
- **Limites à dire** : schéma de la pile tiré des modèles (les deux migrations neuves ne sont jouées que par la CI) ;
  Chromium seulement, aucun vrai téléphone ; les tests serveur complets ne tournent que dans la file de fusion.

## Point du 27/12/2026, 02:45 UTC (après les tours 4, 5 et 6 de relecteurs neufs)

Branche `claude/gallant-mendel-qn8nn0`, tête poussée `b268659036`, PR #1752 (brouillon). Rien de fusionné, rien de déployé.

**Technicien** : tour 6 = « donnable demain à un technicien seul : OUI », aucun constat S1 ni S2. Les dix gestes, la clôture, la validation du référent et l'écran de fin sont atteints au téléphone (390×844) en suivant le produit. Corrigé depuis le tour 4 : signature du client atteignable, un relevé sans numéro de série ne coche plus le geste, « Signer la sécurité » après un refus, pourcentage de préparation hors ligne, heure après minuit, signaux « À valider » pour le référent (mention, ligne en tête, compte, pastille, une cloche).

**Commerciale** : tour 6 = les neuf gestes se cochent seuls sans contournement, « Prête » et écran de fin atteints ; un S1 trouvé puis corrigé : un repère pouvait désigner un VRAI client pour s'exercer (onglet « 7 prochains jours », puis cinq autres écrans). Règle depuis : tant que la personne n'est pas « prête », seul un écran d'exemple porte un repère (`useRepere.js`, et `sExerce` dans `RelancesSuiviPage.jsx`). Tour 7 de confirmation en cours sur `b268659036`.

**Modes à blanc sur la fiche d'exemple** (rien ne part, rien n'entre dans un chiffre) : envoi du devis, planification de la visite, visite sur place. Les gestes sans répétition possible disent « Ce geste se fera sur votre premier vrai client. »

**Plans** : PEM21, 23, 24, 27, 28, 29, 31-34, 36-38, 40, 42, 44-46, 49, 50 cochées (vérifiées contre le code). Restent : PEM48 (parcours rejoués trois fois + accessibilité, à cocher après le rejeu final), les acceptations PEM30, 35, 39, 41, 43, 47, 53 (enregistrement `docs/audits/acceptation/PEM/`), PEM52 (gated, non construite).

**Choisi sans demander, à relire par Reda** : deux migrations additives ; interrupteur dans Paramètres → Applications ; Directeur = droit `users_gerer` ; « À aider » = bloqué depuis 3 jours ; téléphone facultatif à la création du compte (avec avertissement) ; modes à blanc ; gestes non proposables ni comptés ni proposés ; `envoyer_exemple` exige `ventes_creer` ; libellé « Validé directement » ; le bouton du référent dit « Je l'ai vu faire » puis une confirmation (pas le libellé exact de la maquette) ; hors ligne, la phrase dit « Presque tout marche sans réseau ».

**Décisions ouvertes (non bloquantes)** : un référent Responsable qui gère les comptes garde « Valider moi-même » ; rappels et « sait déjà » ouverts à tout `users_gerer` ; un responsable peut accorder ou valider pour un autre métier ; PEM52 ; collision de nom avec l'ancien onglet « Prise en main » de Paramètres ; le Commercial terrain n'a pas de visite d'exemple à lui.

**Restes connus après fusion** : rien n'est désigné à l'intérieur de la visite d'exemple (A5-07) ; gênes S3/S4 des tours 5 et 6 (`scratchpad` : `revue5/`, `revue6/`) ; ce qui n'a jamais été vu : un vrai téléphone, WebKit, les deux migrations jouées sur une base réelle (la file de fusion les joue), les tâches planifiées.

**Hors périmètre, à déposer à part** : liste des leads vide en mode développement (StrictMode + dédoublonnage) ; course sur `interventions/<id>/safety/` (500 IntegrityError) ; rejeu hors ligne du lendemain dans `field_sync.py`.

## Point du 27/12/2026, 04:00 UTC (tour 7 et première passe de fidélité sur le code final)

**Tour 7, commerciale au bureau (tête b268659036)** : « donnable demain à une commerciale seule : OUI ». Elle va jusqu'à son dernier geste, le référent valide, l'écran de fin s'ouvre ; aucun repère vu sur un vrai client avant « Prête » (« 7 prochains jours », « Ma journée », fenêtre de planification compris). 0 S1, 0 S2. Les deux rôles tiennent donc la barre « finit seul ».

**Cloche du référent « vide »** (vue par deux relecteurs) : tranchée, pas un défaut. Une notification émise hors de la fenêtre de travail de la société est différée (`notifications/views.py`, filtre `programmee_pour__isnull=True`) ; les relecteurs jouaient vers 3 h du matin au Maroc. La mention « À valider », le compte et la pastille étaient bien là.

**Fidélité aux maquettes, première passe par deux relecteurs neufs** (16 écrans) : 0 FIDÈLE, 10 PROCHE, 4 ÉLOIGNÉ (`Geste`, `DirNouvelEmploye`, `TelGeste`, `TelCommercial`), 2 non établis (`Nouveaute`, `TelReferent`). K4 non tenu à cette passe. Retrait des cinq anciens accueils : 0 réapparition (compte ancien au stockage vidé, compte neuf non accordé, compte accordé ; bureau et téléphone).

**Corrections lancées** : Z30 (téléphone + `Bienvenue`), Z31 (bureau + le PDF du devis d'exemple refusé depuis la liste des devis, 409). Une seconde passe de fidélité par des relecteurs neufs suit, avec les états que la première n'a pas pu produire, posés dans la base de revue : un technicien vieilli de trois jours (alerte « bloqué », « à aider »), une ligne de geste retirée chez une commerciale validée (nouveauté).

**Défauts assumés par défaut, à confirmer par Reda** : la phrase hors ligne reste « Presque tout marche sans réseau » (la maquette dit « Tout marche sans réseau », ce qui serait faux : certains gestes exigent le réseau) ; l'onglet de Paramètres « Démo & Onboarding » appartient à une autre fonction et n'est pas renommé ici (K14 vise les écrans de la prise en main) ; la barre d'onglets du bas dessinée sur `TelCommercial` n'est posée que sur cet accueil.

**Limites** : WebKit absent de cet environnement, les écrans de téléphone sont joués en Chromium à 390×844.

**Hors périmètre, à déposer à part (ajout)** : sur un vrai client, « Planifier une visite » crée en un clic une visite sans date (comportement de l'écran existant).

## Point du 27/12/2026, 07:15 UTC (clôture : fidélité, parcours, WebKit, enregistrement)

- **Fidélité, passe de clôture (relecteurs neufs, tête `f8710b49e`)** : 16 écrans, **14 FIDÈLE, 2 PROCHE (Nouveaute, TelReferent), 0 ÉLOIGNÉ, 0 ABSENT** ; `Main` et `TelJournee` FIDÈLES. La première passe de la nuit donnait 0 FIDÈLE et 4 ÉLOIGNÉ.
- **Parcours (tête `ecd2c22e3`)** : cinq parcours verts trois passes de suite, accessibilité 18/18, 0 erreur serveur. Le parcours (a) lisait les comptes sur une seule page de 200 : spec corrigée.
- **Rejeu d'acceptation clause par clause (tête `ecd2c22e3`)** : 21 clauses, 21 PASS (fonction éteinte sans trace, coches sans clic, scan hors ligne coché au retour du réseau, « Rouvrir », les quatre clauses du référent, le lot Directeur, le retrait des cinq anciens accueils et leurs routes à 404).
- **WebKit** : un vrai WebKit (WebKitGTK 2.52.6, paquet `webkit2gtk-driver`, piloté en WebDriver) a été installé sur la machine de la session ; six écrans de téléphone à 390×844 : 0 débordement, 0 erreur JavaScript, 0 cible sous 44 px, un geste coché. Ce n'est ni Safari iOS ni un vrai téléphone.
- **K16 (deux juges à l'aveugle, 32 paires)** : contre l'accueil d'aujourd'hui, 16 sur 16 pour chaque juge. Contre la maquette, 3 sur 16 pour chaque juge : **seuil de 12 NON atteint**. Raison presque unique des juges : la maquette ne dessine ni le menu, ni la barre de l'ERP, ni les tableaux de l'écran hôte, et la pile de revue porte des dizaines de comptes d'essai. Dit tel quel dans l'enregistrement, pas rejoué sur des images recadrées.
- **Enregistrement** : `docs/audits/acceptation/PEM/2026-12-27-ecd2c22e3.md` (+ `.results.json`, pièces dans `captures-2026-12-27/`). PEM48 et les sept tâches d'acceptation (PEM30, 35, 39, 41, 43, 47, 53) cochées, écarts écrits sur chaque ligne. `check_acceptation` et `check_test_placement` verts.
- **`origin/main` fusionné** (95 commits) : deux vrais conflits (`authentication/serializers.py`, `UsersManagement.jsx`, les deux côtés gardés), un import en double né de la fusion retiré, CODEMAP et instantané OpenAPI régénérés.
- **Dernières finitions (lanes Z35, Z36)** : bulles du technicien entières dans la fenêtre, « Votre référent : <Prénom> » en texte quand il n'a pas de téléphone, « n à valider » entier à 390 px, bulle retirée une fois le geste fait, bienvenue du Commercial resserrée au téléphone. Le tiroir du matériel ouvert déjà défilé (S3) reste : sa correction changeait l’écran d’intervention pour tous les techniciens, elle est sur la branche locale `lane/pem-z36` (commit 73e704eb35), non fusionnée.
- **Reste ouvert, pour Reda** : PEM52 (le bandeau d'astuces des accueils de téléphone, sixième mécanisme : part-il avec les cinq autres ?) ; K16 contre la maquette ; les défauts à confirmer listés au point de 04:00.
- **Hors périmètre, ajoutés** : sur la liste du matériel d'une intervention, des appuis rapprochés sont perdus pendant la réponse du serveur (8 appuis, 3 retenus) ; sur un vrai lead, la case « Visite effectuée » se laisse cocher alors que le serveur refuse le changement ; « Sans prochaine action » affiché malgré une relance posée ; l'alerte « La fiche client diffère du lead » sur une fiche neuve.
- **Limites inchangées** : migrations jouées seulement par la file de fusion ; rien en ligne avant `scripts/deploy-prod.ps1` puis l'allumage de la fonction.
