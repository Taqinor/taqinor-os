# Réponses du fondateur — 06/12/2026, seconde séance (question interactive)

Source : seconde séance de questions de la session « go L5 — calepinage, suite » du 06/12/2026. Les questions instruites sont
dans `questions-ouvertes-lot22.md` (numéros Q1 à Q14 de ce fichier rappelés entre parenthèses). À porter dans
`docs/audits/decisions.yml` à la suite de D-ACAL-218, dans l'ordre de ce tableau, et dans
`docs/claude-memory/calepinage-decisions-fondateur.md`.

| n° | Question | Réponse retenue | Tâches |
|---|---|---|---|
| 1 (Q1) | Le rapport d'étude dit « Production simulée de la pose », l'écran Résultats « Production la première année » : quel titre pour le rapport ? | **Aligner le rapport sur l'écran : « Production la première année »** (français et anglais). Aucun chiffre ne change. | tâche à écrire |
| 2 (Q3) | Coupures n° 4 et 7 (schéma électrique de l'annexe, ATS, « Compteur SRM ») : quelle date de retrait ? | **L'instant RÉEL du déploiement**, enregistré par l'ERP, jamais une date écrite d'avance. | branche `lot21/coupures-goldens` à reprendre |
| 3 (Q2) | Marque du lot 10 (migration 0164) qui fait garder l'ancienne mise en page du PDF à d'anciens devis : la garder ? | **Retirer la marque** : ces devis prennent la mise en page actuelle à la régénération ; les devis signés électroniquement restent intouchés. | tâche à écrire |
| 4 | Coupure n° 11 (inclinaison supposée 30° → 20°) : production et économies d'un devis envoyé sans production enregistrée baissent jusqu'à environ 2 %. La plier ? | **Oui, APRÈS une liste montrée** : d'abord la liste des devis envoyés dont un chiffre bouge (sans rien modifier), le fondateur la voit, puis la coupure est pliée. Signés électroniquement intouchés. | tâche à écrire (liste à blanc, puis pliage) |
| 5 (Q4) | Ligne « Un seul chiffre de production » d'un devis signé électroniquement resté aux anciennes règles : quelle phrase ? | **« Ce devis est signé : il garde la production standard de la ville, il ne sera pas modifié. »** Aucun geste proposé. | ACAL2056 |
| 6 (Q5) | Étape Résultats d'un calepinage lié à un devis envoyé : quelle phrase ? | **La phrase de l'écran livré** (« Production de la conception : … le devis envoyé porte le même chiffre ») ; le texte de la tâche est corrigé. | ACAL1956 |
| 7 (Q6) | Longueur des chaînes inconnue pour un contact sans onduleur choisi : « 16 par défaut » ? | **« Longueur des chaînes à confirmer », SANS chiffre**, avec un « ? » qui explique. | ACAL1648 |
| 8 (Q7) | Champs « Dimensions » de l'étape Toit : toit entier ou pan sélectionné ? | **Toit entier comme la maquette v2, cote du pan sélectionné en ligne secondaire.** | ACAL1827 |
| 9 (Q8) | Pan vide à côté d'un pan garni : alerte orange ou ligne grise ? | **Ligne grise d'information** (écran actuel) ; le texte de la tâche est corrigé. | ACAL864 |
| 10 (Q9) | Refus d'une plage horaire incohérente : code 409 ou 400 ? | Réponse libre, mot pour mot : **« oublie quand j'ai dis le code fait fois ! il faut toujours sortir le bon message et pas des chiffres »**. Confirmé ensuite par question : quand l'ERP refuse une saisie dans le calepinage, l'écran dit TOUJOURS en clair ce qui ne va pas et dans quel champ, JAMAIS un numéro d'erreur ni un nom technique ; le numéro interne (400 / 409) n'est plus une question de fondateur. **D-ACAL-211 (« le code fait foi ») est RETIRÉE dans cette formulation** et remplacée par cette règle. | ACAL790, ACAL800, ACAL828 ; tâche de balayage des refus + garde |
| 11 (Q11) | Tableau mensuel Expert : colonne dont les données ne sont pas servies. | **Colonne gardée avec « — » et sa raison** (écran actuel). | ACAL707 (texte), ACAL1633 |
| 12 (Q14) | Tâches SANS écran : un test automatique nommé, vu vert par la CI, suffit-il seul ? | **Oui**, seulement pour les tâches qui n'ont vraiment aucun écran. | ACAL2026, 2044, 1674, 1961 et suivantes |
| 13 (Q10) | Ordre des chaînes sur les documents de chantier. | **Par numéro** (en place). | aucune |
| 14 (Q12) | Import d'un dessin aux coordonnées absurdes : à partir de quelle taille refuser ? | **Au-delà d'un très grand site (ordre de grandeur : dix hectares)**, avec un message clair. | ACAL1749 (volet b) |
| 15 | Texte d'une tâche contre maquette v2 sur six écrans (tuile choisie, ombre de la barre d'outils, police des boutons, ordre de l'étape Électrique…). | **La maquette v2 fait foi PARTOUT**, sauf décision contraire déjà prise ; les textes sont corrigés, la question n'est plus reposée. | ACAL1300, 1802, 1804, 1941 (a) et tout écart du même genre |

## Choix pris par l'orchestrateur, à confirmer (non posés : purement techniques)
- (Q13) Nom du bloc de l'export DXF du plan de pose : `MODULE_POSE` gardé (le bloc `MODULE` reste celui du plan de câblage) ;
  le texte d'ACAL1721 est corrigé. Vu seulement par un dessinateur.
- ACAL2025 : le « fini quand » est réécrit (des lectures de `conception_retenue_du_devis` sont conservées volontairement).

## Amendements de texte déjà tranchés par une décision existante (voir `questions-ouvertes-lot22.md`, section du même nom)
ACAL441 (D-ACAL-193), ACAL1285 (D-ACAL-190), ACAL590 (D-ACAL-200 : + et − dessinés depuis ACAL1719), ACAL1336 (erreur de texte).

## Conséquence sur des tâches déjà cochées
ACAL790 et ACAL800 ont été cochées le 06/12 avec un amendement « le code fait foi ». La règle n° 10 ci-dessus change le
critère : ce qui compte est le MESSAGE vu à l'écran. Leur amendement est à réécrire, et leur coche ne tient que si le message
affiché est clair (à vérifier ; sinon retour à « preuve due » avec une tâche de correction).
