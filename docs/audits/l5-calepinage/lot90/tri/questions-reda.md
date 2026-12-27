# Lot 90 — questions de fond pour Reda (préparées le 27/12/2026, lecture seule)

Sources lues : lignes des tâches, fiches de rejeu du 26/12 (`preuves-2612/lot87` et `lot88`), `docs/audits/decisions.yml`, mémoire des décisions, code de origin/main. Rien n'a été rejoué à l'écran ici.

**Bilan : 6 questions à poser (sujets 2, 4, 5, 6, 8, 10), 1 à poser après un comptage (sujet 3), 4 sujets retirés (1, 7, 9, 10-bis).**

## À poser

### 2. ACAL1837 / ACAL1838 — mots de l'écran « Montrer au client »
- (a) Pas tranché pour cet écran. Voisines : D-ACAL-213 et D-ACAL-219 (« Production la première année » sur Résultats et rapport), D-ACAL-88 (« estimation » seulement avant un résultat complet), D-ACAL-233 (la maquette fait foi « sauf décision contraire déjà prise »).
- (b) Sur l'écran montré au client, garde-t-on les mots actuels (« première année », « de votre consommation ») ou ceux de la maquette (« par an », « de votre facture ») ?
- (c)
  1. « Garder les mots actuels » : la maquette est corrigée, les deux tâches se ferment sur ce point.
  2. « Mots de la maquette » : « de votre facture » désignerait un pourcentage qui porte sur la consommation.
  3. « Maquette, sauf « de votre consommation » » : « par an » laisse croire au même chiffre chaque année.
- (d) Réponse 1 : mêmes mots que le reste de l'ERP, et un pourcentage de consommation n'est pas un pourcentage de facture.

### 4. ACAL2152 — majuscules dans les réglages déjà enregistrés
- (a) Pas tranché (aucune entrée « majuscule » dans `decisions.yml`).
- (b) Les textes de réglages déjà enregistrés contiennent « SUPPOSÉE » et « CONCEPTION » en majuscules : faut-il les réécrire en minuscules ?
- (c)
  1. « Oui, seulement les textes jamais modifiés » : propre partout, aucune saisie de la société écrasée, aucun chiffre changé.
  2. « Non, seulement les nouveaux » : l'ancien texte reste lisible, la clause est retirée de la tâche.
- (d) Réponse 1 : l'utilisateur lit un écran propre et rien de ce qu'il a saisi n'est touché.

### 5. ACAL935 — « 5 points » au cadre, « 2 points » au résumé
- (a) Pas dans `decisions.yml`. Seul un commentaire de revue du lot 69 (`BoutonDevis.jsx`, « toutes les étapes ») fixe le choix actuel.
- (b) La carte du devis compte les points de toutes les étapes et le résumé électrique seulement les siens : garde-t-on ces deux comptes ?
- (c)
  1. « Deux comptes, chacun nommé » : le résumé ajoute « (électrique) », petit changement.
  2. « Le même total partout » : le résumé électrique annonce des points qu'il ne liste pas.
  3. « Électrique seul aux deux endroits » : la carte du devis contredit le menu des étapes.
- (d) Réponse 1 : chaque nombre correspond à ce que l'écran montre, et il dit ce qu'il compte.

### 6. Lignes de devis « Protection DC » et « Parafoudre DC » sans tension
- (a) Pas tranché. Je n'ai trouvé aucune demande écrite sur ce point dans `decisions.yml` ni dans les plans : la question est reconstituée depuis le code. Faits : les lignes du devis s'appellent « Protection DC par chaîne » et « Parafoudre DC par chaîne » sans volts, les deux articles professionnels créés d'office n'ont pas de tension, et depuis le 24/12 le schéma choisit la tension au-dessus de celle des panneaux (commit f7f9ee12dd). À confirmer par l'orchestrateur que c'est bien le sujet noté.
- (b) Le devis doit-il écrire la tension des protections côté panneaux ?
- (c)
  1. « Oui, celle de la fiche de l'article » : rien d'inventé ; vide tant que la fiche n'est pas remplie.
  2. « Oui, celle calculée par l'étude » : le devis peut annoncer mieux que l'article réellement vendu.
  3. « Non, laisser ainsi » : aucun changement, le client ne voit pas la tension.
- (d) Réponse 1 : le seul chiffre traçable à un produit réel ; vous remplissez la tension sur les fiches.

### 8. ACAL890 — limite de 2 000 modules
- (a) Pas d'identifiant dans `decisions.yml`. Le code dit « plafond de la maison, décision du 23/10 » (`limiteModules.ts`), mais la tâche n'a jamais été amendée.
- (b) Confirmez-vous 2 000 panneaux comme limite fixe de l'atelier, au lieu d'une limite calculée automatiquement à partir d'une mesure ?
- (c)
  1. « Oui, 2 000 fixe » : la tâche est réécrite ; mesure à 2 000 faite sans carte graphique, sous le seuil.
  2. « Non, limite lue d'une mesure » : travail en plus, mesure automatique des trois tailles à produire.
- (d) Réponse 1 : déjà en service, simple à comprendre, et 2 000 couvre la mesure existante (400 ms pour un seuil de 500).

### 10. ACAL2147 / ACAL2148 / ACAL2149 — listes des devis touchés
- (a) Le principe est tranché : D-ACAL-310 et D-ACAL-311 (21/12), « la liste est montrée avant de construire ». Reste le go après lecture.
- Ce que disent les listes (copie d'essai anonymisée, pas la vraie base) :
  - `liste-2149-deux-productions.txt` : 9 lignes, soit 8 devis, tous brouillons, **aucun chiffre futur calculé** (colonne vide 8 fois sur 8).
  - `liste-2149-batterie.txt` : 224 lignes, dont 218 devis brouillons avec batterie, écart affiché 0. Ce zéro ne prouve rien : la liste dit que le calepinage ne sert aucun bilan de batterie (215 lignes), l'étude garde donc le calcul du devis.
- (b) Les listes d'essai ne montrent pas encore ce qui changerait : attend-on une vraie liste chiffrée avant de construire ?
- (c)
  1. « Attendre une vraie liste chiffrée » : simulations à lancer d'abord ; les deux chantiers restent en attente.
  2. « Construire sans attendre » : des chiffres de devis changeront sans que vous les ayez vus.
- (d) Réponse 1 : c'est votre condition du 21/12, et la liste actuelle ne la remplit pas. ACAL2149 ne devrait pas être cochée sur ces listes seules.

## À poser après un comptage

### 3. ACAL2060 — date de retrait
- (a) En partie tranché : D-ACAL-220 (instant réel du déploiement pour les coupures 4 et 7), et le code l'enregistre (`instant_retrait_coupures_schema`). La tâche demande en plus une réponse sur l'autre date, `RETRAIT_COUPURES_LE` (06/12 à 00:00), qui n'a pas d'entrée dans `decisions.yml`.
- Avant de demander : lancer en lecture seule `acal_dryrun_coupures_signature` sur la vraie société (nombre de signatures électroniques autour de cette date).
- (b) Pour l'autre série de corrections, garde-t-on le 6 décembre à minuit comme limite entre anciennes et nouvelles signatures ?
- (c)
  1. « Garder le 6 décembre » : rien ne change ; risque seulement pour une signature entre cette date et la mise en ligne réelle.
  2. « Heure réelle de mise en ligne » : des devis signés entre les deux dates reprendraient l'ancien rendu.
- (d) Réponse 1, à condition que le comptage ne montre aucune signature entre le 6 décembre et la mise en ligne : un devis signé ne change jamais. Sinon, traiter ces devis un par un.

## Retirés (déjà tranché, ne pas demander)

- **1. ACAL1307 / ACAL1726** : D-ACAL-233 (la maquette fait foi) et D-ACAL-281 (appliquée à la maquette Documents ; compte des contrôles). Il n'y a rien à arbitrer : il faut corriger. Le pied collé qui cache la liste (dossiers avec devis lié) est un vrai défaut ; les 5 cartes entières sont à tenir comme sur la maquette.
- **7. ACAL2035 clause 2** : D-ACAL-96 (le devis envoyé n'est pas touché ; d'ici la révision, c'est le rapport qui dit les deux chiffres). La clause qui exige la proposition PDF est à retirer du « fini quand ». D-ACAL-310 (un seul chiffre, celui du rapport) la rendra sans objet quand ACAL2147 sera construite. Restent hors question : l'enregistrement d'acceptation, le cas « sans devis » non joué, et le faux message d'échec de « Réviser le devis ».
- **9. ACAL1951** : D-ACAL-255 (remplacée par ACAL2012 et ACAL2025). La cible qui ne suit pas le devis est le comportement voulu par la remplaçante (ACAL2012, cochée). ACAL2025 reste ouverte pour une autre clause.
- **10-bis. ACAL927 clause 6** : le niveau 15 est en service (`REGLES_COURANTES` = 15), ACAL1001 est cochée (elle exigeait la lecture des écarts), D-ACAL-263 a fixé les devis montés. Pas de question. **Une action** pour Reda : mettre un prix à l'article « Kit de fixation toiture inclinée » ; sur la pile d'essai il est à 0, et le devis d'essai sort sans aucun système de pose (le prix sur la vraie base n'a pas été vérifié).
