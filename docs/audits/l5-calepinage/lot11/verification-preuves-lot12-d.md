# Vérification des preuves lot 12 (d) — reprise T4 : ACAL1645, ACAL1667, ACAL1980, défauts ACAL1644 et ACAL1937

Vérificateur en lecture seule, 2026-12-04. Sources : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-T4.md` (section « Reprise »), captures et JSON de `C:/dev/taqinor-pile-revue/tmp/preuves/T4/` (ouverts : `n1_clim_ajoutee.png`, `n1_clim_relue.png`, `n1.json`, `n1.mjs`, `r5_avert_visible.png`, `r5_apres_reload.png`, `r5.json`, `j3_groupe_40_30.png`, `j3.json`, `p1_filtre.png`, `p1_filtre_scroll.png`, `p1_filtre.json`, `r1_refus_2e_fenetre.png`, `r1.json`, `q1_verdict.png`), lignes entières de `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l. 1733, 1734, 1756, 1855, 1883), code de la branche `dev-lot12` (HEAD 36a3f9ddb). Pile non utilisée.

## A. Les trois PROUVEE de la reprise

### ACAL1645 — NON COCHABLE (la clause « 6 h/j » n'est pas postée)

| clause (plan l. 1734) | couverte ? | pièce |
|---|---|---|
| la liste des charges à venir propose « Climatisation » | oui | `n1_clim_ajoutee.png` (sélecteur « Climatisation », champs BTU/h, EER, heures de marche) |
| une clim 12 000 BTU, EER 10, **6 h/j** est postée | **NON** | `n1.json` : corps POST `layout/` = `charges:[{type:"clim",btu:12000,eer:10,heures_fonctionnement:[6],puissance_kw:1.2}]`. Le champ s'appelle « Heures de marche (ex. 10-15) » : c'est une FENÊTRE, pas une durée. `apps/web/src/scripts/roofPro11/chargesAvenir.ts::fenetreDepuisTexte` : « 7 » → `[7]` (une heure). `backend/django_core/apps/calepinage/services/courbe_charge.py::_fenetre_appareil` lit la liste des heures du jour. Le corps posté = 1 h/j à 06 h, pas 6 h/j (6 h/j se saisit « 10-15 » → `[10..15]`). La trace se trompe sur ce qu'elle a posté. |
| … enregistrée | partiel | `n1_clim_relue.png` montre « Enregistré à 22:40 » ; le statut HTTP du POST `layout/` n'est pas relevé (`n1.mjs` ne garde pas `r.response()`) |
| relue au rechargement (Persistance : `consumption.charges` relu) | à l'écran oui ; côté serveur non | `n1_clim_relue.png` : « Climatisation 12000 BTU/h · EER 10 · 6 h » après rechargement. `n1.json` `charges_relues: null`, `idx_clim: []` : le script lit `GET calepinages/105/`, dont `CalepinageSerializer.Meta.fields` (`serializers.py` l. 444) ne contient pas `roof_layout` ; la relecture serveur n'a donc pas été faite (pas une preuve d'échec non plus) |
| Then : le corps porte `charges.climatisation` aux paramètres de `courbe_climatisation` | écart à trancher | le corps porte `type:"clim"` avec `puissance_kw` + `heures_fonctionnement` (forme de `courbe_charge.py::_bloc_de_charge`, `TYPES_DE_CHARGE` contient `clim`), pas `climatisation` / `courbe_climatisation`. Le choix est expliqué en tête de `chargesAvenir.ts` ; le texte de la tâche n'est pas suivi à la lettre |
| capture 1440 × 900 de la charge relue | oui | `n1_clim_relue.png` |

Pour la rendre cochable : rejouer en saisissant « 10-15 » (6 heures), relever le statut du POST `layout/` et relire `consumption.charges` par l'endpoint du layout.

### ACAL1667 — NON COCHABLE : DÉFAUT de la clause de persistance

| clause (plan l. 1756) | couverte ? | pièce |
|---|---|---|
| 20 % / veille 30 % fait dire « le groupe démarre sous le seuil de veille : il ne tournera jamais » | oui | `r5_avert_visible.png` (texte orange sous « Déclaration enregistrée. ») ; `r5.json` `av` |
| un avertissement, pas un refus | oui | `r5.json` : POST statut 200, corps `soc_demarrage_pct:20`, `veille_pct:30` ; « Déclaration enregistrée. » visible |
| démarrage ≥ veille : rien | DOM seulement | `j3.json` `avert40: False`, `msg_40: "Déclaration enregistrée."` ; `j3_groupe_40_30.png` coupe juste sous le bouton « Enregistrer », la zone du message n'est pas sur la capture |
| Persistance : rouvrir ⇒ déclaration telle quelle | oui | `r5.json` `v1: "20"` ; `r5_apres_reload.png` (20, 90, 5, veille 30 en haut) |
| Persistance : rouvrir ⇒ **l'avertissement servi** | **NON — DÉFAUT** | `r5.json` `av1: null` ; `r5_apres_reload.png` : rien sous « Enregistrer » |
| Given calepinage 1997 | substitué par le 105 | réserve de forme seulement |

**Est-ce un défaut de clause ?** Oui : le plan écrit « Persistance : relire / rouvrir ⇒ identique : la déclaration est enregistrée telle quelle, l'avertissement servi ».

**Cause** (lue dans le code) :
- `frontend/src/features/calepinage/atelier/PanneauBatterie.jsx::DeclarationBatterie` : `avertissements` démarre à `[]`, et seul `enregistrer` le remplit, à partir de la réponse du POST (`avertissementsDeclaration(reponse)`). `lire` (montage et rechargement) n'y touche jamais.
- La lecture du montage est `GET entree-electrique/` → `backend/django_core/apps/calepinage/services/electrique.py::entree_electrique_servie`, qui ne sert aucun avertissement. L'avertissement calculé sur la déclaration STOCKÉE existe (`electrique.py::_avertissements_hors_reseau`, ajouté à `resultat_calepinage` l. 1830), mais seul le POST renvoie `resultat_calepinage`. Je n'ai pas vérifié si un autre écran affiche `resultat.avertissements` après réouverture : la clause vise le bloc Hors réseau.

**Plus petite correction** : servir `avertissements: _avertissements_hors_reseau(stockee.get('hors_reseau'))` dans `entree_electrique_servie` (et dans le contrat `calepinage_entree_electrique.json`), puis dans `DeclarationBatterie::lire` faire `setAvertissements(avertissementsDeclaration(res))`. Environ 4 lignes. Une seule source pour la règle, aucun jumeau côté front. Test rouge : `PanneauBatterie.test.jsx`, avec un GET qui porte l'avertissement ⇒ texte affiché au montage.

### ACAL1980 — NON COCHABLE tel qu'écrit (la clause « dans le panneau de l'étape Électrique » n'est pas vue)

| clause (plan l. 1883) | couverte ? | pièce |
|---|---|---|
| message « Zone 1 : le module … ne figure plus dans le catalogue de la société » | oui (nomme le module par son libellé, pas « produit-… » ; c'est mieux) | `p1_filtre.png` |
| affiché **dans le panneau de l'étape Électrique** | **NON** | `p1_filtre.png` / `p1_filtre_scroll.png` : le message est dans la bande globale de la coque, au-dessus de la scène ; le panneau de droite (« Équipements électriques ») ne le porte pas. `p1_filtre.json` `panel_alert_count: 0`. Code : `frontend/src/features/calepinage/atelier/coque/BandeauxCoque.jsx::useMotifARegler` / `LigneModule` (bande de la coque, affichée à toutes les étapes sauf Panneaux) |
| ton « À régler » + lien de réparation | oui | « À régler … Choisir un module » visible (`p1_filtre.png`) |
| « non seulement dans la pilule grise » | oui (la pilule reste en plus) | `p1_filtre.png`, en bas à droite de la carte |
| Given : pan dont le module n'est plus au catalogue | simulé | route `modules-disponibles` interceptée dans le navigateur ; le serveur garde le module. Réserve |

La réserve du relecteur est fondée. La ligne « Emplacement » du plan nomme `BandeauxCoque.jsx`, ce qui va dans le sens de la lecture « bande » ; mais le « fini quand » et le Then disent « le panneau de l'étape ». Le lot doit trancher par une décision écrite, sinon la tâche n'est pas cochable.

## B. Défauts déclarés

### B1. ACAL1644 — refus de la 2e fenêtre de charge : CONFIRMÉ (la description du lieu est à préciser)

Vu : `r1_refus_2e_fenetre.png` et `r1.json` `refus_2e` : bandeau « … à corriger — La 2e fenêtre de charge. » (en mots), puis le texte rouge « Les heures « fenetres.charge[1].heures » sont obligatoires pour la stratégie de décalage… ». Le chemin technique est visible : la clause « en mots, aucun chemin technique » n'est pas tenue.

Où s'affiche le texte : sous la LIGNE de la 2e fenêtre (après son bouton « Retirer », avant « Ajouter une fenêtre »), et non sous le champ fautif « À ». `FenetresBatterie.jsx::FenetreLigne` rend `refus` en bas de la ligne entière (`refusDeFenetre` regroupe toutes les clés `batterie.fenetres.charge[1]…`).

Chaîne des causes :
1. `frontend/src/features/calepinage/atelier/PanneauBatterie.helpers.js::heuresDeFenetre` : `fin <= debut` → `[]`. La saisie 14 → 10 part donc avec des heures vides.
2. `backend/django_core/apps/calepinage/services/batterie.py::_heures` refuse en écrivant le champ DANS la phrase (`Les heures « {champ} » sont obligatoires…`). Le message est aussi trompeur : l'utilisateur a bien saisi deux heures.
3. `PanneauBatterie.helpers.js::refusEnMots` ne retire que le préfixe de tête (`PREFIXE_TECHNIQUE` ancré par `^`). Si rien n'est retiré, `reste === texte` et le texte brut est rendu (l. 214).
4. Le test le masque : `PanneauBatterie.test.jsx` (l. 948-960) simule un message au préfixe de tête (`'Batterie.fenetres.charge[1] : recouvre…'`), pas la forme réelle avec le chemin entre « ».

Plus petite correction : dans `heuresDeFenetre` / `corpsDeclaration`, refuser côté front `fin <= debut` avec la clé `batterie.fenetres.charge[N].fin` et le texte « La 2e fenêtre de charge : l'heure de fin doit suivre l'heure de début » (le serveur n'est plus atteint pour ce cas). Faire rendre ce refus sous le champ « À » par `FenetreLigne`. Ajouter un test avec la vraie forme du message serveur. Une autre voie existe : dans `refusEnMots`, remplacer `« <chemin> »` par le libellé ; elle corrige le texte mais pas le lieu.

Effet sur un chiffre vu par un client : aucun. Le refus bloque l'enregistrement et rien n'est rangé.

### B2. ACAL1937 — « Bloquant : 3 » sans unité : CONFIRMÉ. L'hypothèse « la pile sert un code ancien » est FAUSSE

- `git merge-base --is-ancestor` : cf8b8daef (R6-N3, libellé « Bloquant : N points du dossier »), f40ca8d4d, 8910163c2 et e7877121e (ACAL1937) sont tous **dans** 2a28c75b2. `git show 2a28c75b2:frontend/src/features/calepinage/electrique/etatVerdict.js` l. 43 porte déjà `Bloquant : ${n} point… du dossier`. `git diff --stat 2a28c75b2 HEAD` sur `VerdictElectrique.jsx`, `etatVerdict.js` et `synthese_publication.py` : vide.
- Cause réelle, présente à HEAD : `frontend/src/features/calepinage/electrique/VerdictElectrique.jsx` (badge `calx249-publiable`, l. 398-406) affiche `publication.titre`, le titre du SERVEUR, dès qu'il existe. Le libellé R6-N3 calculé dans `etatServi = libelleEtat(...)` (l. 339) ne sert qu'au ton. Le serveur écrit `titre = 'Bloquant : %d' % points` (`backend/django_core/apps/calepinage/services/synthese_publication.py::synthese_de_publication`, l. 44), sans unité.
- Plus petite correction : dans le badge, afficher `etatServi.libelle` quand `publication.etat === 'bloquant'`, ou bien partout puisque `points` vaut déjà le compte du rail en `a_completer`. Autre voie, côté serveur : `titre = 'Bloquant : %s du dossier' % _points(points)` (1 ligne ; `PretAEnvoyer.helpers.js::nombreDePointsDuDossier` lit le chiffre par `\d+` et reste compatible). Test rouge : `VerdictElectrique.test.jsx`, publication bloquante avec `titre` servi ⇒ « points du dossier ».
- Le Given d'ACAL1937 est l'état « À compléter » (1969). L'état bloquant, avec 3 dans le Verdict contre 4 au rail, sort de son Given. Le 3 et le 4 comptent deux unités différentes (R6-N3), d'où l'importance de l'unité manquante. L'état « À compléter » reste NON-JOUEE.
- Effet sur un chiffre vu par un client : aucun. Le Verdict électrique est un écran interne de l'atelier.

## Décompte
- A : 0 cochable sur 3 (ACAL1645 : clause « 6 h/j » non postée ; ACAL1667 : DÉFAUT de persistance de l'avertissement ; ACAL1980 : clause « panneau de l'étape » non vue, à trancher par une décision).
- B : 2 défauts confirmés. Pour B2, l'hypothèse « code ancien servi » est infirmée.

## Non couvert
- Rien n'a été rejoué sur une pile : verdicts tirés des captures, des JSON et du code.
- Pas d'affichage de `resultat.avertissements` ailleurs que dans le bloc Hors réseau après réouverture (ACAL1667).
- Pas de lecture serveur de `consumption.charges` pour ACAL1645.

## Optionnel
- `chargesAvenir.ts` : le résumé d'une charge `· 6 h` pour `heures_fonctionnement:[6]` se lit comme une durée (le relecteur s'y est trompé). Écrire « de 6 h à 7 h (1 h/jour) ». Une erreur de saisie de ce type change la courbe de consommation, donc la simulation proposée au client.
- `batterie.py::_heures` : message sans accent ailleurs (« decharge », déjà noté par le 1er relecteur) et chemin technique dans les phrases de refus serveur en général.
