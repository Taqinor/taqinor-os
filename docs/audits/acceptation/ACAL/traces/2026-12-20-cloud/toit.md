# Preuves en direct — étape Toit et coque (lot 62, session cloud, 20/12/2026)

- Pile : front `vite preview` :4370 (build `VITE_E2E=1`), API Django :8000, base de démonstration locale (données inventées seulement, jamais la copie anonymisée). Code : `origin/lot62/assemblage` (408270a6a3… puis la branche `lot62/preuves-toit`).
- Navigateur : Chromium sans tête (`/opt/pw-browsers/chromium`), un seul à la fois. Pas d'imagerie satellite ni de PVGIS (proxy) : fond neutre ; clé MapTiler factice posée dans le navigateur de test seulement (méthode des specs e2e du dépôt).
- Deux passes indépendantes : passe 1 et passe 2 par deux relecteurs distincts, chacun sur ses propres calepinages ; la passe 2 n'a lu la passe 1 qu'après ses verdicts.
- Données fabriquées pour débloquer la simulation et le devis (passe 2) : société de démonstration en `simulation.mode_meteo = pluriannuel`, fenêtre 2015-2024 ; produits inventés « Panneau solaire P2 Orion 650W » et « Onduleur réseau P2 Vega 8kW » ; fichiers météo synthétiques déposés (PVGIS injoignable) ; worker Celery lancé puis arrêté.
- Limite des tailles de texte : 7 (D-ACAL-306).
- Captures légères dans `captures/` (réduites à 900 px). Mesures brutes et scripts : conservés hors dépôt par la session.

## Groupe 1 — ACAL496, ACAL780, ACAL913, ACAL729, ACAL434

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL496 | sans date / source / heure : tracer pied + bout ne crée rien et la barre d'état dit le champ manquant | PASS — « Renseignez la date de la photo… », puis « …la source de la date… », puis « …l'heure solaire de prise de vue… » ; 0 ombre | PASS — mêmes trois messages ; 0 ombre | — |
| ACAL496 | date + heure : ombre 10 m → hauteur = 10 × tan(élévation), ligne « soleil à X° le JJ/MM à H h solaire » | PASS — « ~9,8 m … soleil à 44,6° le 21/03 à 9,87 h solaire » ; 10,5 h → 49,9° → ~11,8 m | PASS — 12 h → 56,0° → « ~14,8 m » | ACAL496_c2_p2.png |
| ACAL496 | soleil 45,0° et ombre 10 m → 10,0 m | PASS — 45,1° (9,92 h) → ~10,0 m | PASS — 45,0° (14,09 h) → ~10,0 m | ACAL496_c2b_soleil45_h9_92_p1.png |
| ACAL496 | heure illisible ou hors 0-24 refusée sous le champ ; « 10,5 » = « 10.5 » = 10 h 30 | PASS — abc / 25 / -1 : « Heure solaire illisible : un nombre entre 0 et 24. » ; 10,5 et 10.5 → 10 h 30 | PASS — abc / 25 / -3 / 9h30 refusés ; 24 accepté ; 10,5 → 10 h 30 | — |
| ACAL496 | sans élévation déclarée, le recalcul de l'ombrage ne touche aucune hauteur d'ombre relue | PASS — hauteurs 7,5 et 4,2 inchangées après heure 14 h, « Été », arbre posé | PASS limité — « ~9,8 m » inchangé après heure vidée et bâtiment changé (sans réouverture) | — |
| ACAL496 | texte de la clause : un seul message de refus | REMPLACÉE — la source de la date est exigée en plus (ACAL509) et chaque refus nomme son champ (règle des refus clairs, D-ACAL-228) ; amendement proposé : « le refus nomme le premier champ manquant parmi date, source de la date, heure solaire » | idem | — |
| ACAL780 | formulaire « charge à venir » : champ vide reste vide, refus nommé | PASS — « Kilomètres par jour : à saisir (aucune valeur n'est supposée). » | PASS — idem ; PAC kW / COP / heures ; clim BTU / EER / heures | — |
| ACAL780 | voiture 30 km/j, 16 kWh/100 km, 22-24 h ajoutée et écrite au document | PASS — ligne « Voiture électrique 30 km/jour · 16 kWh/100 km · de 22 h à 24 h · 2 h par jour » ; document `fenetre_recharge:[22,23]` | PASS — idem | — |
| ACAL780 | enregistrer + recharger : la liste se réaffiche | **FAIL** — liste vide tant que « Affiner ma consommation » n'est pas ouvert, le document porte la charge | **FAIL** — 0 ligne après 6 s, aller-retour d'étape et second rechargement ; listée seulement après « Affiner » | ACAL780_c5_p2.png (vide), ACAL780_c5c_p2.png (après « Affiner ») — **corrigé** : commit « ACAL780 — les charges à venir d'un document rouvert sont listées… » (test `userJourneyPro11.suite.test.ts` « ACAL780 (lot 62) », rouge puis vert, mutant joué) ; **rejeu en direct PASS** (front reconstruit, page rechargée en Expert, « Affiner » non ouvert : la liste montre les charges du document) |
| ACAL780 | charges relues non modifiées ré-émises telles quelles ; suppression | PASS — 3 charges identiques ; suppression de la PAC visible au document | — (non rejoué) | — |
| ACAL780 | « déjà dans mes factures » : charge ignorée et avertissement qui la nomme (ACAL779) | NON JOUABLE (simulation 409, réglages météo absents) | PASS — « La charge n°1 (vehicule) est déjà comprise dans les factures : elle est ignorée… », ligne « Charges ajoutées » absente ; décochée → ligne présente | — |
| ACAL780 | le calcul publie l'énergie des charges (« Charges ajoutées : X kWh/an », ACAL781) | NON JOUABLE (409) | **FAIL** — « Charges ajoutées : 878 kWh/an » pour 30 × 16 / 100 × 365 = 1 752 attendus ; P50 lui aussi divisé par 2. Cause relevée : le résultat liste une année fantôme (2021 : 13 020 kWh ; 2022 : 0 kWh) et `chaine_pertes.py` divise par `len(annuel)` = 2. Vu sur un fichier météo SYNTHÉTIQUE d'une année (PVGIS bloqué) : la dernière heure passe au 1er janvier suivant. À confirmer sur une vraie série ; non corrigé ici (moteur serveur) | ACAL780_c4_p2.png |
| ACAL913 | catalogue vide : le module par défaut de l'atelier est nommé | PASS — « Module par défaut de l'atelier (2,384 × 1,303 m, 720 Wc) » | NON JOUABLE (catalogue partagé par la passe 1 : il faudrait tout archiver) | — |
| ACAL913 | catalogue avec module : chaque pan porte le premier module choisissable, « module de départ, à confirmer » | PASS — « P1 Module Alpha 600W — module de départ, à confirmer » | PASS — idem ; avec panneau par défaut de la société : « Panneau solaire P2 Orion 650W — module de départ, à confirmer », 16 × 650 W = 10,4 kWc | ACAL913_c5_p2.png |
| ACAL913 | document : `geometry.moduleId` et `modules[]` avec `produitId`, sans `moduleChoisi` tant que rien n'est choisi | PASS | PASS | — |
| ACAL913 | un choix explicite n'est jamais remplacé (rechargement) | PASS — Beta « Module posé » gardé | PASS — « Module posé : … 650W », 18 × 650 W = 11,7 kWc, `moduleChoisi:true` | ACAL913_c3_p2.png |
| ACAL913 | une fiche incomplète n'est jamais posée au départ | PASS — grisée, motif « Fiche incomplète… » | — (non rejoué) | — |
| ACAL913 | la simulation n'a plus le motif « module » ; le devis chiffre le module et le kWc de l'écran | PASS partiel (motif levé) ; devis NON JOUABLE (409 réglages) | PASS — devis DEV-202612-0001 : 18 × produit 39, 11,70 kWc = écran ; DEV-202612-0002 identique à l'écran | — |
| ACAL729 | info-bulle d'un module ombré : chaîne · accès solaire NN % (année entière) · ombrage N h sur 288, dès <mois> | PASS — « chaîne 2 · Accès solaire 81 % (année entière) · Ombrage : 56,6 heure(s) sur 288 masquée(s) par une obstruction, dès janvier. » (table d'affectation injectée : aucune simulation possible à ce moment) | PASS — « chaîne 2 · Accès solaire 78 % (année entière) · Ombrage : 59,5 heure(s) sur 288 masquée(s) par une obstruction, dès janvier. » (simulation réelle, 25 textes distincts, accès 78 à 98 %) | ACAL729_c1_ombre81_chaine2_p1.png, ACAL729_c1_p2.png |
| ACAL729 | ordre « accès · chaîne » de la clause | REMPLACÉE par ACAL1641 (la chaîne ouvre la bulle) ; amendement proposé dans ce sens | — | — |
| ACAL729 | sans table servie la chaîne est omise ; sans source d'ombrage « non renseigné » seul ; hors plan rien | PASS (3 cas) | PASS pour « non renseigné » sans chiffre et « hors plan rien » ; « chaîne omise » non jouable (le serveur sert toujours une table : « non raccordé » s'affiche, comportement de l'amendement ACAL1641) | — |
| ACAL729 | module ombré puis dégagé : textes différents ; table périmée → « câblage à refaire » | PASS — dégagé « chaîne 1 · Accès solaire 100 % … aucune heure masquée » ; périmé « câblage à refaire · … » | PASS (dégagé) — « chaîne 1 · Accès solaire 100 % (année entière) · Ombrage : aucune heure masquée pour ce module. » ; « table périmée » non rejouée | ACAL729_c5_degage_p1.png, ACAL729_c6_perimee_p1.png |
| ACAL434 | barre du soleil montée : heure, saison Hiver / Été, date, Lecture jour / année | PASS | PASS (présence lue dans la page) | ACAL434_c1_p1.png |
| ACAL434 | curseur « 6-18 h » | REMPLACÉE par ACAL2100 / D-ACAL-280 (18/12/2026) : du lever au coucher réels — vu 8-16 h le 21/12, 5-19 h le 21/06 | — | — |
| ACAL434 | heure 12 → 16 h : l'éclairage change, l'heure s'affiche | PASS — « 16 h solaire (16 h 29 heure légale) », image différente | PASS — étiquette « 16 h », ombres déplacées sur le toit (vue plan, étape Panneaux ; la 3D n'a pas été jouée) | — |
| ACAL434 | ombre portée d'un obstacle qui se déplace | NON JOUABLE — aucune ombre portée rendue (ACAL1820 encore bloquée) | NON JOUÉE | — |
| ACAL434 | « Été » : date au solstice, Lecture jour avance puis s'arrête, instant gardé après enregistrement et réouverture | PASS — `scene = {"sunDay":172,"sunHour":15}`, réouverture 15 h / 21 juin / Été | Été et Lecture jour PASS (5 h → 19 h, une étape par seconde, puis arrêt) ; instant gardé : **PASS** après une vraie modification du dessin (rouvert 16 h, 21/06, Été), **FAIL** quand seul le soleil a changé (« Enregistré à 17:12 » inchangé, rouvert 12 h le 21/12) — même constat que le mineur ci-dessous | ACAL434_c5_reouvert_p1.png, ACAL434_c8_p2.png |

### Défauts relevés (groupe 1)
- ACAL780 D1 (corrigé, rejeu en direct PASS) : liste des charges vide à la réouverture tant que « Affiner ma consommation » n'est pas ouvert.
- ACAL780 D-P2-1 (moteur serveur, NON corrigé, à confirmer sur une vraie série) : une heure isolée d'une année suivante compte pour une année ; énergie des charges et P50 divisés par le nombre d'années ainsi gonflé.
- Mineurs (à trancher) : changer seulement l'heure / la saison du soleil ne marque pas le calepinage modifié (ACAL434) ; la case « déjà dans mes factures » seule ne marque pas le calepinage modifié (ACAL780, une fois sur deux) ; à la réouverture d'un calepinage enregistré catalogue vide, la puissance passe en silence de 72,72 à 60,6 kWc, en-tête « Enregistré » (ACAL913) ; entre le choix d'un module et l'enregistrement, l'en-tête garde l'ancien kWc (ACAL913) ; après « Lecture jour », ni « Hiver » ni « Été » n'est coché (ACAL434).
- À trancher (produit) : sur un calepinage jamais calculé, la table servie est VIDE et la bulle dit « non raccordé » sur tous les modules (ACAL729).
- ACAL780 (à clarifier) : dans « Affiner ma consommation », « Aucun appareil ajouté — votre courbe suit le type calé sur la facture. » s'affiche alors que deux charges à venir sont listées juste au-dessus (les appareils et les charges sont deux listes distinctes ; le texte peut tromper).
- ACAL434 : enregistrer quand SEUL l'instant du soleil a changé n'écrit rien, donc la réouverture revient à 12 h le 21/12 (passes 1 et 2). C'est la règle H1 (le soleil est une vue, jamais une modification) : à trancher, pas corrigé.

## Groupe 2 (part de cette session) — ACAL1032

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1032 | carte « Obstacle sélectionné » visible seulement avec une sélection | PASS | PASS | ACAL1032_c0_obstacle_selectionne_p2.png |
| ACAL1032 | « Dupliquer » : une copie à l'est, sélectionnée ; Ctrl + D idem | PASS (1 → 2, ≈ 3,6 m à l'est) | PASS (1 → 2) | ACAL1032_c2_p2.png |
| ACAL1032 | « Poser en série » 3 m, 3 × 2 : 6 obstacles, l'original prend le premier point | PASS | PASS | ACAL1032_c1_serie_p2.png |
| ACAL1032 | UN seul Annuler rend l'état d'avant la trame | PASS (6 → 1) | PASS (12 → 7) | ACAL1032_c4_p2.png |
| ACAL1032 | pas vide / ≤ 0, colonnes ou lignes < 1 : rien posé, champ fautif marqué et focalisé | PASS | PASS | ACAL1032_c3_invalide_p2.png |
| ACAL1032 | copies enregistrées puis relues à la réouverture | PASS (6 relus) | PASS (7 relus, 0 erreur console) | ACAL1032_c6_p2.png |
| ACAL1032 | après Dupliquer puis Annuler, la carte se replie (aucune sélection fantôme) | **FAIL** — carte ouverte, Dupliquer et Poser en série répondent « Sélectionnez d'abord… » | **FAIL** (rejoué 2 fois) | **corrigé** : commit « ACAL1032 — après Dupliquer puis Annuler, la carte de l'obstacle se replie » (test `obstacleCommitClampW81.test.ts` « après Dupliquer puis Annuler… », rouge `expected 'obs-2' to be null`, mutant sans repli rouge) ; **rejeu en direct PASS** : Annuler → 7 objets, carte repliée, « Action annulée. » ; nouveau clic sur l'obstacle → carte ouverte, Dupliquer → 8 — ACAL1032_fix_annule.png, ACAL1032_fix_reselection.png |

## Groupe 3 — ACAL384, ACAL385, ACAL1804, ACAL1827, ACAL2042

Specs du dépôt rejouées sans le toucher (config Playwright hors dépôt, bases et sorties redirigées). Planches : maquette v2 à gauche, écran réel à droite, 1440 × 900, jugées par un relecteur neuf (sans les mesures des passes).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL384 | spec `@visual` du module : liste, atelier, production, documents, clair et sombre | PASS — 8 captures produites, 0 saut | PASS — 9/9 vert sur des bases jetables, 46 s, déterministe | — |
| ACAL384 | chaque écran a sa capture de référence | **FAIL** — `frontend/e2e/calepinage-visuel.spec.js-snapshots/` n'existe pas dans le dépôt : sur un dépôt vierge le premier test échoue (« A snapshot doesn't exist »), les autres ne tournent pas | **FAIL** — idem | à générer par le workflow `calepinage-visuel-images.yml` (rien généré ni committé ici) |
| ACAL384 | saut nommé quand la carte n'est pas servie | NON JOUÉ | NON JOUÉ | — |
| ACAL385 | quatre mesures égales à la base (contrôles 34, tailles de texte 7 — limite D-ACAL-306 —, cibles < 44 px 7, gestes 7) | PASS | PASS | `calepinage-mesures-ecran.baseline.json` non réécrite |
| ACAL385 | la spec entière passe | **FAIL** — 42/44 | **FAIL** — 42/44 : « ACAL2139 » (nom coupé, scrollWidth 382 > 212, cause produit) et « Rejeu 20, Expert à 820 » (Expert rangé dans « Plus », le test ne l'ouvrait pas) | ACAL385_c6_rouge_acal2139_p2.png, ACAL385_c5_rouge_rejeu20_p2.png — **corrigé** : commit « ACAL2139 — le nom du calepinage n'est plus coupé en « … » dans le bandeau » (cause : R26-6 avait remplacé le retour à la ligne d'ACAL2131 par une coupure) ; test `BarreProjet.test.jsx` « ACAL2139 : un nom qui ne tient pas sur deux lignes… » rouge puis vert, mutant joué ; **rejeu : 44/44** |
| ACAL1804 | barre d'outils 56 px rayon 18, boutons 44 × 44 ; pile de zoom rayon 14 ; pilule rayon 16 à 16 px du rail et du bandeau, fond blanc 90 % / bleu nuit 82 % flouté | PASS (pilule à 16 px du bandeau ; distance au rail à relire) | PASS (pilule à 16 px du rail et du bandeau) | ACAL1804_planche_clair_p1.png |
| ACAL1804 | ombre `--cal-ombre-flottante` sur les quatre pièces ; bulle fond `--cal-actif` | FAIL (barre : `--cal-ombre-outils`) ; partiel (bulle sombre `rgba(26,35,80,.94)`) | barre `0 16px 40px` .24 = valeur de la maquette ; bulle sombre = maquette (le jeton `--cal-actif` vaut l'or en sombre) | REMPLACÉES : la maquette v2 fait foi (D-ACAL-233) — amendement proposé : « barre d'outils : ombre de la maquette (`0 16px 40px` .24) ; bulle : fond bleu nuit de la maquette (`rgba(12,19,53,.9)` clair, `rgba(26,35,80,.94)` sombre) » |
| ACAL1804 | fidélité (relecteur neuf) | — | — | **PROCHE** (Toit et Panneaux fidèles ; Électrique : boutons de la barre sans icône, hors des mesures de la clause) |
| ACAL1827 | « Obstacles · 2 », lignes « Cheminée 0,6 × 0,6 m · 1,2 m » ; carte pente `#fbf6e6` / `#efdfae`, cadran à gauche, pastille « À confirmer », « Confirmer » et « Je ne la connais pas » 1:1 sur une ligne ; champs 44 px rayon 10 suffixe « m » | PASS | PASS | ACAL1827_planche_clair_p1.png |
| ACAL1827 | bloc « Pan sélectionné » | — | REMPLACÉ par D-ACAL-226 (06/12) | — |
| ACAL1827 | fidélité (relecteur neuf) | — | — | **FIDÈLE** ; écarts chiffrés restants : champs 44 → 46 px, carte pente 98 → 92 px (−3 px au-dessus du titre, −3 px entre titre et description) |
| ACAL2042 | contour du toit choisi or 2 px plein, quatre poignées rondes (fond de surface, filet or), clair et sombre | PASS — `#e2b54a` 2 px, 4 poignées rayon 6, filet 2,5 px | PASS — idem ; glisser un coin ne déplace que ce sommet (≈ 1,4 / 1,0 m), relu après enregistrement | ACAL2042_planche_clair_p1.png, ACAL2042_planche_sombre_p1.png |
| ACAL2042 | aucun sommet ne bouge sans geste | PASS (4 sommets identiques serveur / document) | PASS (API avant / après, deux thèmes) | — |
| ACAL2042 | fidélité (relecteur neuf) | — | — | **FIDÈLE** clair et sombre |

### Défauts et points relevés (groupe 3)
- ACAL384 : la base visuelle du module n'existe pas dans le dépôt ; la tâche n'est pas finie tant que le workflow `calepinage-visuel-images.yml` ne l'a pas produite et committée.
- ACAL385 : la spec des mesures ne tourne pas dans la CI par fusion (`ci.yml` ne la cite pas) : c'est pourquoi la régression d'ACAL2139 venue de R26-6 n'a pas été vue.
- ACAL385 (fixture) : le calepinage d'exemple du contrat donne ses sommets en mètres lus en degrés, d'où des cotes de pan de l'ordre de 1 110 138 m sur les captures ; l'écran n'alerte pas sur une cote pareille.
- ACAL1827 : à 1440 × 900, la ligne « cote du pan » (D-ACAL-226) pousse « Confirmer » et « Obstacles » sous le pli (la maquette montre tout sans défiler) ; cote « 4,0 m » sur la carte contre « 4,05 » dans le panneau (même valeur, deux arrondis) ; libellé « Climatiseur / groupe de clim » coupé ; le type « Chauffe-eau solaire » n'existe pas.
- ACAL2042 : pendant le glissement d'un coin, la dalle grise garde l'ancien rectangle jusqu'au relâchement ; sur un toit à deux pans, seul le pan choisi est contouré (la maquette contoure tout le toit).
