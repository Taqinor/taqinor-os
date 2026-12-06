# Questions ouvertes — lot 22 (séance de questions au fondateur)

Éclaireur en lecture seule, 06/12/2026, branche `dev-lot22`. Rien d'exécuté (aucun test, aucune pile). Chaque sujet a été
cherché dans `docs/audits/decisions.yml` (identifiant ET sujet) avant d'être gardé. Aucun montant, aucun nom de client.
Classement : ce qui change un texte ou un chiffre vu par un client d'abord, puis l'écran, puis le reste.
Les « Source » portent les noms de fichiers ; les questions et options n'en portent aucun.

14 questions ouvertes (Q1 à Q14). Sorties de la liste : voir les deux sections finales.

---

### Q1 — Titre de la production dans le rapport d'étude
**Contexte** Le rapport d'étude remis au client dit encore « Production simulée de la pose, le chiffre le plus réaliste ». L'écran Résultats dit « Production la première année » depuis la décision du 06/12.
**Options**
1. (recommandé) Aligner le rapport sur l'écran : « Production la première année » — le client lit le même mot partout.
2. Garder le titre actuel du rapport — l'écran et le PDF n'ont plus le même nom.
3. Réécrire les deux avec un troisième titre — nouvelle décision, plus de travail.
**Pourquoi cette recommandation** Un même chiffre sous deux noms fait croire à deux chiffres différents.
**Source** `services/documents/libelles_document.py::prod_simulee` (fr et en, l.270) ; `services/rapport/production.py` ; D-ACAL-213 (ne cite que la tâche ACAL700, donc ne couvre pas le rapport).
**Tâches débloquées** une tâche neuve « libellé du rapport » (à écrire) ; clôt le dernier reste de D-ACAL-213.

### Q2 — Anciens devis : garder leur PDF d'origine ou non
**Contexte** Une marque posée par la migration 0164 fait que certains anciens devis gardent l'ancienne mise en page de leur PDF. Le 05/12 vous avez dit que les devis envoyés suivent désormais les règles du jour.
**Options**
1. (recommandé) Retirer la marque : les anciens devis prennent les règles actuelles à la régénération ; les devis signés électroniquement restent intouchés.
2. Garder la marque — ces anciens devis gardent l'ancien PDF, au prix d'un code à entretenir.
3. Retirer la marque seulement pour les devis non envoyés — demi-mesure, deux règles à expliquer.
**Pourquoi cette recommandation** C'est la suite directe de « partout, à partir de maintenant » (D-ACAL-181) et du retrait de toutes les coupures (D-ACAL-194).
**Source** `ventes/migrations/0164_acal1217_pdf_historique_lot10.py` ; drapeau `regles_pdf_historique_lot10` dans `ventes/domain/etudes.py:620`, `etude_schema.py:275`, `quote_engine/ci/onepage.py:20`, `quote_engine/agricole/pages.py:545` ; `lot21/HISTORIQUE-UTILE.md` § 1 (« posée plusieurs fois, jamais répondue »). `decisions.yml` : aucun résultat pour 0164 ni pour le drapeau.
**Tâches débloquées** retrait du drapeau et de ses lecteurs (tâche à écrire) ; solde du chantier « anciennes coupures ».

### Q3 — Coupures n° 4 et 7 (schéma électrique de l'annexe, ATS, « Compteur SRM ») : quelle date de retrait
**Contexte** La branche prête porte une date de retrait écrite d'avance (08/12 à minuit), que son propre auteur dit provisoire. Un devis signé électroniquement entre cette date et la vraie mise en ligne verrait son dessin changer après signature, ou garderait l'ancien alors que le client a signé le neuf.
**Options**
1. (recommandé) Enregistrer l'instant RÉEL de la mise en ligne, le jour où vous déployez — aucun devis signé ne bouge.
2. Garder la date provisoire du 08/12 — plus simple, mais un risque de décalage si le déploiement glisse.
3. Choisir vous-même une autre date fixe — à re-vérifier si le déploiement glisse encore.
**Pourquoi cette recommandation** D-ACAL-194 dit « signés électroniquement intouchés » ; seul l'instant réel le garantit.
**Source** `lot22/avis-coupures-non-pliees.md` § 2 (constats B1, B2, B3) et § 5 ; `regles_calcul::RETRAIT_COUPURES_LOT21_LE` (commit `4ccda274f`, branche `lot21/coupures-goldens`) ; `lot21/HISTORIQUE-UTILE.md` § 5 ; D-ACAL-194.
**Tâches débloquées** pliage de `lot21/coupures-goldens` (après correction du test rouge B3 et passage en CI).

### Q4 — Phrase de la ligne « Un seul chiffre de production » pour un devis signé électroniquement
**Contexte** Pour un devis signé électroniquement resté aux anciennes règles, la ligne ne proposera plus « Resynchroniser le devis » (cela changerait ce que le client a signé). Il faut dire quoi à la place.
**Options**
1. (recommandé) « Ce devis est signé : il garde la production standard de la ville, il ne sera pas modifié » — dit pourquoi, sans geste.
2. Reprendre la phrase actuelle « Ce devis garde la production standard de la ville (règles d'avant le 21/11) » — déjà en place, mais ne parle pas de signature.
3. Aucune phrase : ligne grise vide — le vendeur ne sait pas pourquoi.
**Pourquoi cette recommandation** Le vendeur doit savoir que le blocage vient de la signature, pas d'un oubli.
**Source** plan, ACAL2056 (« la phrase exacte à garder est à confirmer par le fondateur ») ; `calepinage/services/pret_a_envoyer.py::controle_un_seul_chiffre` l.1071-1074 (phrase actuelle) ; `lot22/reponses-fondateur-0612.md` § constats.
**Tâches débloquées** ACAL2056.

### Q5 — Étape Résultats d'un calepinage lié à un devis envoyé : quelle phrase
**Contexte** Le texte de la tâche veut « Production retenue par le devis : N kWh par an ». Le code, depuis une tâche plus récente, dit « Production de la conception : N kWh par an… le devis envoyé porte le même chiffre » dès qu'une conception existe.
**Options**
1. (recommandé) Garder la phrase du code (conception, avec le devis nommé) — déjà livrée et lue en direct ; on réécrit le texte de la tâche.
2. Revenir à « Production retenue par le devis » — il faudrait retoucher l'écran livré.
3. Afficher les deux phrases l'une sous l'autre — plus chargé, deux chiffres à lire.
**Pourquoi cette recommandation** Elle montre la conception et nomme le devis, ce que D-ACAL-86/96 demandaient ; la phrase du devis sert encore quand il n'y a pas de conception.
**Source** `lot22/tri-corriger-dabord-a.md` (ligne ACAL1956) ; `etapes/EtapeResultats.jsx::ProductionDuDevis` l.115 et `ProductionDeLaConception` l.216-236 ; D-ACAL-90 (prise par l'orchestrateur, « à confirmer »), D-ACAL-86/96, tâche ACAL2015.
**Tâches débloquées** ACAL1956 (puis ACAL2035 pour le rejeu du rapport PDF).

### Q6 — Longueur de chaîne « 16 par défaut » face à « à confirmer »
**Contexte** Le texte de ACAL1648 écrit « 16 modules par défaut ». Pour un contact sans onduleur choisi, aucune valeur n'est servie : écrire 16 serait un chiffre sans origine.
**Options**
1. (recommandé) Écrire « longueur des chaînes à confirmer » sans chiffre, avec un « ? » qui explique — jamais un nombre inventé.
2. Maintenir « 16 modules par défaut » — chiffre non traçable pour ce contact.
3. Ne rien écrire tant que l'onduleur n'est pas choisi — le vendeur ne voit pas ce qui manque.
**Pourquoi cette recommandation** ACAL2014 interdit d'afficher une valeur non servie ; c'est aussi le seul des trois sans chiffre inventé.
**Source** `lot22/tri-corriger-dabord-b.md` (ligne ACAL1648, classée RÉEL partiel) ; `production/BandeauProvenanceProduction.jsx::Suppose` l.218-241 ; `services/suppositions.py::_libelle_longueur`, `::repli_longueur_dossier` ; plan ACAL2014 (aucune décision dans `decisions.yml`).
**Tâches débloquées** ACAL1648 (correctif : titre et « ? » sur la ligne).

### Q7 — Champs « Dimensions » de l'étape Toit : toit entier ou pan choisi
**Contexte** La maquette v2 montre la cote du toit entier. Le code montre celle du pan sélectionné avec une ligne « le toit en compte N », pour qu'on ne lise pas « 4 » sur un toit de 8.
**Options**
1. (recommandé) Cote du toit entier comme la maquette, avec la cote du pan en ligne secondaire — fidèle à la maquette.
2. Garder la cote du pan avec sa note — choix actuel, écart à la maquette.
3. Montrer les deux au même niveau — plus lourd, plus de champs.
**Pourquoi cette recommandation** La maquette v2 fait foi (D-ACAL-179) et la ligne secondaire garde l'avantage du pan.
**Source** `lot22/tri-corriger-dabord-b.md` (ligne ACAL1827) ; `etapes/EtapeToit.jsx` l.81-83 (R5B-N7, commit `9412ad8e6`) ; `lot12-j.md` l.102-122 ; D-ACAL-179 (parle du texte contre la maquette, pas du code contre la maquette : d'où la question).
**Tâches débloquées** ACAL1827.

### Q8 — Pan resté vide à côté d'un pan garni
**Contexte** Le texte de ACAL864 veut une alerte orange. Le code (et ACAL1734) affiche une simple ligne d'information grise quand un autre pan est garni, et l'orange seulement si aucun pan ne l'est (cas déjà tranché par D-ACAL-184).
**Options**
1. (recommandé) Ligne grise d'information nommant le pan — un pan laissé libre est souvent voulu.
2. Alerte orange à régler — le devis n'est « prêt » qu'après avoir rempli ou supprimé le pan.
3. Alerte orange seulement si le pan vide est plus grand qu'un seuil — règle de plus à expliquer.
**Pourquoi cette recommandation** C'est ce que le code fait et ce que ACAL1734 garde ; on évite de bloquer des devis voulus.
**Source** `lot22/tri-corriger-dabord-a.md` (ligne ACAL864) ; `services/pret_a_envoyer.py::controle_pans_vides` (commit `7da632889`) ; `tests/test_pret_a_envoyer.py::PansVidesTest` ; D-ACAL-184 (ne couvre que « aucun panneau du tout »).
**Tâches débloquées** ACAL864 (texte à réécrire sur la règle T4-X5-006).

### Q9 — Plage horaire du plafond d'injection : fin avant le début, ou chevauchement
**Contexte** Le texte d'ACAL828 demande une erreur 400 ; le code répond 409. Le 06/12 vous avez tranché le même genre de cas pour ACAL790 et ACAL800 (« le code fait foi : 409 pour une règle qui lie deux valeurs, 400 pour une faute de forme »).
**Options**
1. (recommandé) Étendre cette décision à ACAL828 : garder 409, amender le texte — même principe, aucun code à changer.
2. Passer à 400 pour ce seul cas — incohérent avec les autres règles qui lient deux valeurs.
3. Passer à 400 partout — déjà écarté par vous le 06/12.
**Pourquoi cette recommandation** La plage liant deux heures est exactement « une règle qui lie plusieurs valeurs » ; la décision écrite ne cite toutefois que 790 et 800, d'où cette confirmation.
**Source** `lot22/tri-corriger-dabord-a.md` (ligne ACAL828) ; `limites_livraison.py::PlageInvalide(etat=True)` l.92-96 et l.159-160 ; D-ACAL-211 (`taches: [ACAL790, ACAL800]`) ; aucun test HTTP du statut trouvé.
**Tâches débloquées** ACAL828 (après amendement du texte et un test du statut).

### Q10 — Ordre des chaînes sur les documents de chantier
**Contexte** Les chaînes de panneaux peuvent être listées par numéro (Chaîne 1, 2, 3…) ou dans l'ordre où elles sont dessinées sur le toit. La session précédente a pris « par numéro » seule, sans votre avis.
**Options**
1. (recommandé) Par numéro — un monteur retrouve « Chaîne 7 » à coup sûr, ordre stable d'un document à l'autre.
2. Dans l'ordre du dessin — suit le toit, mais l'ordre change si on redessine.
3. Par numéro dans la liste, ordre du dessin sur le plan — deux ordres à expliquer.
**Pourquoi cette recommandation** Le numéro est celui imprimé sur tous les documents ; l'ordre du dessin n'est pas stable.
**Source** `lot21/HISTORIQUE-UTILE.md` § 1 (rapport L29125) et § 5 ; aucune décision dans `decisions.yml` ni dans `docs/claude-memory/calepinage-decisions-fondateur.md` (grep).
**Tâches débloquées** confirme le choix déjà codé ; aucune tâche à écrire si vous répondez « par numéro ».

### Q11 — Tableau mensuel Expert : colonne dont les données ne sont pas servies
**Contexte** Le texte d'ACAL707 dit que la colonne disparaît si ses données manquent. Le texte d'ACAL1633, plus récent, dit de la garder avec « — » une fois et son motif ; c'est ce que le code fait.
**Options**
1. (recommandé) Colonne gardée avec « — » et son motif — on voit ce qui manque et pourquoi.
2. Colonne absente — tableau plus court, mais l'absence reste muette.
**Pourquoi cette recommandation** ACAL1633 est la plus récente, reprend 707 et correspond au code livré (test « un bloc entier absent : la colonne reste »).
**Source** `production/PanneauProduction.jsx::TableauMensuelComplet` (commentaire ACAL1633) ; `PanneauProduction.test.jsx` l.1227 ; plan ACAL707 et ACAL1633 ; aucune décision. Attention : `lot22/tri-a-construire-b.md` ligne 1633 dit encore « un bloc absent masque la colonne » : à corriger, le code actuel garde la colonne.
**Tâches débloquées** ACAL707 (texte à amender), ACAL1633.

### Q12 — Seuil de coordonnées absurdes à l'import d'un dessin (ACAL1749 b)
**Contexte** Un fichier dont les points donnent un toit de plusieurs milliards de mètres carrés est accepté, puis l'écran du toit plante. La tâche dit « refusé avec un motif » sans dire à partir de quelle taille.
**Options**
1. (recommandé) Refuser un toit plus grand qu'un très grand site industriel (ordre de grandeur : dizaine d'hectares), avec un motif écrit — protège sans gêner un vrai projet.
2. Refuser seulement les valeurs impossibles (non finies ou au-delà de la planète) — laisse passer un toit absurde mais plausible.
3. Ne pas refuser, afficher un avertissement — l'écran reste cassé pour les cas extrêmes.
**Pourquoi cette recommandation** Le seuil doit être physique et simple à expliquer ; la valeur exacte reste à fixer à l'écriture de la tâche.
**Source** plan ACAL1749 (« la surface du toit d'un document à coordonnées absurdes est refusée avec un motif ») ; `traces/2026-12-05/preuves-P1.md` ligne ACAL1749 (calepinage 170 : import accepté, 4 erreurs à l'écran) ; `lot21/HISTORIQUE-UTILE.md` § 1. Aucune décision.
**Tâches débloquées** ACAL1749 (volet b).

### Q13 — Nom du bloc dans l'export DXF des panneaux
**Contexte** Le texte d'ACAL1721 dit « chaque module est un bloc MODULE avec numéro, pan, chaîne ». Le code a créé un bloc distinct nommé MODULE_POSE, pour ne pas toucher au bloc MODULE du plan de câblage.
**Options**
1. (recommandé) Garder MODULE_POSE et amender le texte — deux plans, deux noms, pas de mélange pour un logiciel de dessin.
2. Renommer en MODULE — le bloc du plan de câblage devrait changer aussi.
3. Un seul bloc MODULE avec tous les attributs — refonte des deux exports.
**Pourquoi cette recommandation** Le code est livré et ne casse rien ; le nom n'est vu que par un dessinateur.
**Source** `services/export_dxf.py` l.269-274 (`BLOC_MODULE`, `BLOC_MODULE_POSE`) et l.321-339 ; plan ACAL1721 ; `lot21/HISTORIQUE-UTILE.md` § 1 ; aucune décision.
**Tâches débloquées** ACAL1721 (preuve due : plan de pose du calepinage de référence).

### Q14 — Tâches sans écran (ACAL2026, 2044, 1674, 1961) : qu'est-ce qui suffit pour les cocher
**Contexte** La règle du 05/12 demande « une partie vue à l'écran + un test automatique nommé ». Ces quatre tâches n'ont aucun écran. Le 06/12 vous avez répondu « oui » pour trois autres (497, 692, 883) seulement.
**Options**
1. (recommandé) Un test automatique nommé, vu vert en CI, plus le geste en ligne de commande écrit dans la tâche — suffit seul.
2. Exiger quand même une preuve à l'écran — impossible, ces tâches n'en ont pas.
3. Décider tâche par tâche — plus lent, mêmes quatre questions.
**Pourquoi cette recommandation** Même esprit que D-ACAL-212 ; sans écran, une preuve à l'écran n'existe pas.
**Source** `lot22/verification-preuves-lot22-g.md` § « Lecture de D-ACAL-183 (à trancher par le fondateur) » ; D-ACAL-183, D-ACAL-212 (`taches: [ACAL497, ACAL692, ACAL883]`).
**Tâches débloquées** ACAL2026, ACAL2044, ACAL1674, ACAL1961 (ACAL982 reste cochable dans tous les cas).

---

## Tranché par une décision existante : amender le texte (ne PAS poser)

Vérifié dans `docs/audits/decisions.yml` (D-ACAL-179 l.6692, D-ACAL-190 l.6816, D-ACAL-193 l.6849).

| Tâche | Décision | Phrase d'amendement proposée |
|---|---|---|
| ACAL441 | D-ACAL-193 (`bleu_or`, 05/12) | « La rampe de la légende d'ensoleillement est bleu vers or ; bornes « à l'ombre 0 % » et « plein soleil 100 % » ; elle disparaît à l'extinction. » |
| ACAL1285 | D-ACAL-190 (étend D-ACAL-179 à 1282-1285) | « Même cadre aux étapes 1 à 3 seulement ; aux étapes 4 et 5 l'en-tête d'étape reste lu par les lecteurs d'écran, sans tête visible (maquettes v2). » |
| ACAL1300 | D-ACAL-179 (portée générale « la maquette v2 fait foi ») ; **non citée dans ses `taches`** | « Ordre de l'étape Électrique selon la maquette v2 : « Prêt à envoyer ? » en tête, puis la carte Onduleur, puis le Schéma. » |
| ACAL1802, ACAL1804, ACAL1941 (a) | D-ACAL-179 par principe ; **non citées dans ses `taches`**, aucune autre décision | « Là où le texte et la maquette v2 diffèrent, la maquette v2 fait foi (D-ACAL-179). » Non vérifié : les traces P17 montrent des défauts de CODE (tuile « Plat » en guidé pas bleu nuit, ombre de la barre d'outils, police des boutons), pas un écart de texte démontré contre la maquette ; je n'ai pas ouvert la maquette. |
| ACAL1336 | aucune décision ; classée FAUX au tri (mauvais montage) | Pas un écart de maquette : corriger le texte (« un calepinage SANS image affiche ses pans ; le 9 a une image servie »). |

Réserve : pour 1300, 1802, 1804, 1941 la couverture par D-ACAL-179 est une lecture de sa portée générale ; `lot21/HISTORIQUE-UTILE.md` § 3 note que le classifieur refuse que l'on étende une décision du fondateur sans lui : si vous voulez l'écrire noir sur blanc, une confirmation d'une ligne suffit.

## Sortis de la liste (déjà tranchés ou pas des questions)

- **ACAL590 / ACAL1719 : signes « + » et « − »** : tranché par D-ACAL-200 (`ecran_fait_foi`, 05/12), source « flèche noire avec + et − depuis ACAL1719 ». Le texte d'ACAL590 (« jamais de signe + ou − ») est à amender : « les extrémités de chaîne portent + et − (ACAL1719) ».
- **Coupure n° 11 (inclinaison supposée 30° vers 20°)** : tranché par D-ACAL-194 (« retirer toutes les anciennes coupures, directement ; signés électroniquement intouchés ») et D-ACAL-181 (vos mots : « j'ai pas du tout de problème que les devis envoyés changent »). Les 13 coupures de `lot20/inventaire-coupures.md` incluent la n° 11 ; seule la n° 13 a eu un traitement à part (D-ACAL-207). Reste une tâche d'exécution : le retrait n'est ni commité ni testé (9 fichiers sous stash, `avis-coupures-non-pliees.md` § 0). Réserve : la décision ne chiffre pas l'effet (baisse de production d'environ 1,6 à 2 % selon `docs/claude-memory/decisions-reponse-client-0212.md`) ; si vous voulez une confirmation explicite, en faire une question de plus, sinon exécuter.
- **ACAL1720 « Retirer un panneau »** : le texte du plan sous ce numéro parle de la numérotation des modules après un repavage, pas du geste ; il porte déjà « Choix tranché (§3 du lot) » ; son blocage est un risque technique (affectation manuelle de chaînes), pas une décision. Le geste « Retirer un panneau » est tranché par D-ACAL-119 (`un_bouton`, même geste que « Un de moins ») et sa place par D-ACAL-215 (`garder_les_places_actuelles`, 06/12). La question « retire un panneau ou re-pave » de l'historique n'a plus d'objet.
- **ACAL1293 (36 contrôles pour un plafond de 33)** : D-ACAL-180 a déjà retiré « Enregistrer » ; `lot22/tri-a-construire-a.md` dit « la base dit encore 34/36, base à relever » et qu'aucune mesure sur pile n'a été refaite. Question à poser seulement après mesure du nombre réel de contrôles ; non instruit.
- **ACAL1235** : aucune tâche de ce numéro dans le plan (0 occurrence) ; seule D-ACAL-174 (nom complet dans l'historique du contact) la cite. Rien à poser.
- **ACAL2025** : choix technique, pas une question de fondateur : le plan note lui-même que des lectures de `conception_retenue_du_devis` sont CONSERVÉES volontairement ; le « fini quand » est à réécrire en ce sens. Aucune décision ne le couvre ; à amender par l'orchestrateur.
- **Question « lot20 »** Q1 à Q10 (`lot20/questions-ouvertes.md`) : toutes répondues (D-ACAL-204 à 217).

## Point 15 : autres points « à trancher » dans `lot22/`
`grep -i "à trancher|à confirmer par le fondateur|question|décision ouverte"` sur `docs/audits/l5-calepinage/lot22/*.md` : seules occurrences utiles, ACAL2056 (Q4), D-ACAL-183 (Q14), ACAL828 / 864 / 1956 (Q9, Q8, Q5), ACAL1827 (Q7), ACAL1648 (Q6) ; ACAL1283 « sous réserve de D-ACAL-179 » (déjà couverte par D-ACAL-190). Aucun autre point trouvé.

## Non couvert
- Aucun test ni aucune pile : les faits de code viennent de lectures (`sed`, `grep`) faites ce jour sur la branche `dev-lot22`.
- Les maquettes v2 n'ont pas été ouvertes (écart de 1802, 1804, 1941 non démontré).
- Texte exact de « Production la première année » à l'écran vérifié seulement par la présence de la chaîne dans `EtapeResultats.jsx` (grep de fichier), pas son rendu.
- Seuil de Q12 : ordre de grandeur proposé par moi, non issu d'une source du dépôt.
