# Vérification indépendante des preuves P4 (lot 12, relecture i) — 2026-12-05

Objet : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P4.md`, captures et scripts `C:/dev/taqinor-pile-revue/tmp/preuves/P4/`.
Tête lue : `dev-lot12` = 7b1f76334 (la pile sert 2a28c75b2, ancêtre ; 74 commits d'écart).
`git diff --stat 2a28c75b2 HEAD` sur les fichiers en cause : seul `VerdictElectrique.jsx` bouge (badge ACAL1937, hors `TableauTensions`). Les verdicts B valent donc aussi pour la tête.
Aucun fichier produit modifié. Lectures faites : lignes entières du plan (`PLAN_AUDIT_CALEPINAGE.md` l. 1420, 1575, 1704, 1728, 1737, 1751, 1791, 1856), les 6 captures citées, j1/j2/j3b/j4_D/j5_D/j6_sans/j6_roof.json, scripts j1/j3b/j4/j5/j6/j7/lib, `api/a2_parametres_GET.json`, `api/a8.json`, `a_resultat_179.json`, et `docker logs l5t-django` (lecture seule) pour les 500.

## A. Tâches dites PROUVEE

### ACAL1938 — COCHABLE AVEC RÉSERVE
| clause | prouvée ? |
|---|---|
| Given « 1969 sans norme choisie » | NON reproduit : 176 est une copie, la société a la norme `nf_c_15_100` (`a2_parametres_GET.json` : `norme_electrique.norme`). Effet limité : sans cheminement, il n'y a pas de tronçon, donc pas l'omission de norme (`champ: section_mm2`, `contract_samples/calepinage_troncons.json`). Le code la libelle aussi (`CheminementCables.helpers.js::LIBELLES_CHAMP` : `section_mm2` donne « la section du câble ») |
| When onglet « Cheminement & câbles » | oui (`j1.mjs` : `?onglet=cheminement-cables`, capture `j1_cheminement.png` lue : étape 3, bloc visible) |
| Then « Ce que le serveur n'a pas pu calculer » dit « le cheminement des câbles » | oui (capture lue, et `j1.json::om_text`) |
| Then aucune clé pointée sur l'onglet | PARTIEL : seul le bloc `calx229-omissions` est lu. La capture coupe le haut de la section (« Aucun tronçon mesurable » est tronqué) et aucune recherche de clé pointée n'a été faite sur tout le texte de la section |
Geste à rejouer pour lever la réserve : même page, `innerText` de `[data-testid="cal-electrique-section-cheminement-cables"]` testé contre `/\b[a-z_]+\.[a-z_]+\b/` ; 0 résultat attendu.

### ACAL1743 — COCHABLE AVEC RÉSERVE
| clause | prouvée ? |
|---|---|
| Given module et onduleur désignés, aucun cheminement (2018 dans le plan) | équivalent : l'en-tête de 176 dit « 16 panneaux · 1 onduleur 10 kW », et `api_troncons.troncons = []` |
| When onglet ouvert, défilé en bas | oui (le bloc a été amené dans la fenêtre par scroll) |
| Then la ligne commence par l'intitulé de métier ou par le motif seul | oui : « le cheminement des câbles — aucun cheminement… » (capture lue) |
| Capture 1440 × 900 | oui |
| Persistance « relire / rouvrir ⇒ identique » | NON jouée : une seule ouverture de cet onglet (j2 et j3b rouvrent 176 sur d'autres onglets) |
Geste : rouvrir `/calepinage/176?onglet=cheminement-cables` (rechargement complet) et relire `calx229-omission-0` ; le texte doit être identique.

### ACAL1544 — COCHABLE
| clause | prouvée ? |
|---|---|
| Given 1969 | équivalent (176, mêmes valeurs que celles citées par la tâche) |
| Réglages avancés > Verdict > « Tension par temps froid » | oui (`j3b.json` : `avant:false`, `ra:1`, `vc:1`, `apres:true`) |
| une fiche par chaîne (Voc à froid / limite, température, Vmp à chaud / démarrage, Isc) | oui : `testids acal619-ligne-1/2`, texte des deux fiches dans `j3b.json`. Capture lue : la fiche « Chaîne 1 » est entière, la « Chaîne 2 » coupée en bas (son texte est dans le JSON) |
| colonne de 320 px | oui (`secw: 306`) |
| nombres à la française « 4,18 °C », « 18,59 A » | oui (capture et `nums.fr:true`, `nums.point:false`) |

## B. DEFAUT

### ACAL1662 — DÉFAUT CONFIRMÉ (clause 2) ; clause 1 non jouée
- Cause, `frontend/src/features/calepinage/plan/AffectationChaines.jsx::AffectationChaines` l. 614-645 : chaque avertissement servi est rendu déplié, AVANT la grille (commentaire « CALX53 — AVANT la grille »). Seule la phrase « Aucune norme électrique… » est repliée (l. 620-633, dédoublonnée par `new Set`). Sur 176, 7 autres phrases poussent la grille sous la ligne de flottaison (capture `j2_affectation.png` lue : le panneau s'arrête dans les avertissements ; la grille « Zone 1 13 14… » n'est que dans le texte de `j2.json`).
- Fichier inchangé depuis 2a28c75b2. Aucun chiffre vu par un client n'est en jeu.
- Correctif attendu : replier les autres avertissements dans un seul `<details>` (« N points sur les données ») ou les déplacer sous la grille. Test : à 1440 × 900, le haut de la grille est dans la fenêtre.
- Clause 1 : le code est là, mais elle ne peut être vue en direct que si la société n'a pas de norme. Il faudrait écrire aux réglages société, ce qui est interdit : la preuve reste le test unitaire.

### ACAL1648 — DÉFAUT PARTIEL : une part est juste, l'autre est fausse
- « par défaut, à confirmer » absent : FAUX comme défaut. `backend/django_core/apps/calepinage/services/suppositions.py::_libelle_longueur` n'ajoute « (N modules par défaut, à confirmer) » que si `valeur` existe. Pour un lead, `reference_de_longueur` rend `None` (ACAL2014 : jamais la constante d'appel d'offres). `a_resultat_179.json` : `longueur_chaine.longueur = null`, `suppose[0].valeur = null`. Écrire « 16 par défaut » inventerait un chiffre. Le « fini quand » de la tâche (16 modules) est périmé face à ACAL2014.
- Titre et « ? » absents : CONFIRMÉ, et le relecteur a regardé au mauvais endroit. Le libellé ne vit que dans `suppose[]`, rendu par `frontend/src/features/calepinage/production/BandeauProvenanceProduction.jsx` (« Ce qui est supposé »), section que la tâche déclare hors périmètre (ACAL1630). Or la cible de la tâche, « Pour un résultat complet », n'a AUCUNE ligne de longueur : `j4_D.json::pour` liste 7 lignes, aucune sur la longueur. Raison : `services/parcours_guide.py::regrouper_manque` classe « longueur de chaîne » à l'étape Électrique, et ces lignes sont remplacées par les contrôles électriques.
- L'ancienne phrase interne « longueur de dossier (%d modules par chaîne)… repli assumé, jamais présenté comme un calcul » existe encore : `suppositions.py::repli_longueur_dossier`, servie dans `longueur_chaine.detail` et `avertissements` (cas appel d'offres).
- Correctif attendu : recadrer la tâche (où vit la ligne, et pas de « par défaut » sans valeur), faire passer `repli_longueur_dossier.detail` par `_libelle_longueur`, et donner à la ligne de `suppose[]` un titre et un « ? ». Aucun chiffre client touché.
- Clause 1 (sans onduleur) : non jouée, et je n'ai pas vérifié qu'elle était inatteignable.

### ACAL1639 — DÉFAUT CONFIRMÉ, cause ailleurs que dans la tâche
- Les 500 lus dans `docker logs l5t-django`, request_id `d76690866f…` et `4abb205df5…`, `POST …/178/simuler/`, ont tous deux la même trace : `views/simulation.py::simuler` l. 298, puis `services/simulation.py::construire_contexte` l. 793, puis `services/consommation.py::document_avec_conso_de_la_conception` l. 1388, qui lève `TypeError: 'NoneType' object is not iterable`.
- Cause : `dict(document, consumption=…)` reçoit `document = None`. C'est le `roof_layout` vide d'un calepinage de lead (`electrique.py::conception_du_calepinage` l. 1356). La garde l. 1377-1380 protège `conso`, pas `document`. Le 500 part AVANT `verifier_simulable`, si bien que la correction ACAL1639 (`manquants_simulation.py::_cible_sans_module`, présente) n'est jamais atteinte.
- Le code est le même à la tête : `git diff --stat 2a28c75b2 HEAD` est vide sur `consommation.py` et `simulation.py`. Aucun commit récent ne corrige.
- Le test `tests/test_acal_refus_simulation.py::test_acal1639_le_refus_sans_module_mene_a_toit_ou_panneaux` appelle `manquants_de_simulation` sur un contexte synthétique. Il ne passe pas par la vue, c'est pourquoi il n'a pas vu le 500.
- Correctif attendu : dans `document_avec_conso_de_la_conception`, rendre `document` tel quel quand ce n'est pas un `dict` (ou partir de `dict(document or {}, …)`). Ajouter un test sur la vue : `POST simuler/` d'un calepinage de lead vide doit rendre 409 avec `manquants[].cible.etape == 'toit'`.
- Jumeau à corriger avec : `services/pose_pour_moteur.py::_manquants` appelle le même `construire_contexte` et n'attrape que `SimulationRefusee`, donc même plantage probable pour un lead sans toit. Je ne l'ai pas rejoué.
- Côté client : le 500 ne montre aucun chiffre. L'écran dit « Simulation refusée par le serveur. », texte trompeur pour une erreur 500.
- Cas « toit sans module » non atteint : le toit a été créé avec pose automatique. Geste : créer le toit, retirer tous les panneaux à l'étape Panneaux, enregistrer, puis Résultats > Lancer. Attendu après correction : bouton « Poser les panneaux ».

## C. NON-JOUÉE

### ACAL1509 — impossible sans écriture
La carte « N modules ombrés pourraient recevoir un optimiseur » dépend de `modules_sous_seuil(…, seuil_acces_optimiseur)` (`services/electrique.py` l. 2280-2282). Ce seuil est un réglage société, et la société de la pile ne l'a pas : `a2_parametres_GET.json::electrique_societe` ne contient que `seuil_bas_dc_ac` et les deux tolérances polystring. Sans seuil, la liste est vide (« vide ⇒ [] ») et la carte ne s'affiche jamais. Il faudrait écrire `seuil_acces_optimiseur = 0,7` aux réglages société, ce qui est interdit. Le reste (20 modules sur 3 orientations, calcul des ombres) se ferait sur un calepinage à soi.

### ACAL1251 — jouable sans écrire au catalogue
On n'écrit que sur son propre calepinage, 176, qui a un onduleur de 10 kW.
1. Ouvrir `/calepinage/176?onglet=cheminement-cables`. L'accordéon « Raccordement » y est visible (capture j1). Ne PAS cliquer « Réglages avancés » : `j7.mjs` le faisait, et `j7.json` n'a jamais été écrit. Mon hypothèse : ce clic referme le panneau.
2. Déplier « Raccordement » (`cal-electrique-section-raccordement`), saisir « Puissance souscrite » = 99999999, enregistrer.
3. Attendu sous le champ (`acal1251-avertissement-puissance_souscrite_kva`, `services/raccordement.py::_avertissements_saisie`) : « … (99 999 999 kVA) dépasse 9 999 999 fois la puissance des onduleurs (10 kW) : vérifiez la saisie. Elle est gardée. » Le code arrondit à l'entier inférieur, alors que la tâche écrit « 10 000 000 × » : à arbitrer, le chiffre du code est exact.
4. Recharger : la saisie et l'avertissement doivent rester.
5. Pour les kWh mesurés : onglet `?onglet=livre-prevu` d'un calepinage dont la simulation est terminée, saisir un mois > 10 × son P50, enregistrer. Attendu : `acal1251-avertissement-<mois>`, puis relecture après rechargement.

## OPTIONNEL (hors verdict)
- `j6_sans.png` : un calepinage à 0 panneau affiche « Production de la conception : 6744 kWh par an ». Je n'ai pas vérifié d'où vient ce chiffre (conception du lead ?). À vérifier que ce chiffre ne peut pas sortir vers un client sous cette forme.
- Chaque run a une erreur console « 403 » sans explication.
