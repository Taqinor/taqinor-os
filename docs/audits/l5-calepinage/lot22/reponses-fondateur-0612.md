# Réponses du fondateur — 06/12/2026 (question interactive, option recommandée retenue à chaque fois)

Source : séance de questions de la session « go L5 — calepinage, suite » du 06/12/2026. Dix questions, dix réponses.
La dixième (plafond du poids du module) est déjà au fichier : D-ACAL-209. Les neuf autres restent à porter dans
`docs/audits/decisions.yml` (D-ACAL-210 et suivantes, dans cet ordre) et dans
`docs/claude-memory/calepinage-decisions-fondateur.md`.

| n° | Question | Réponse retenue | Options écartées | Tâches |
|---|---|---|---|---|
| 1 | Niveau de règles 15 (production de la pose réelle au PDF) : quand basculer, après l'essai à blanc de `lot20/essai-a-blanc-niveau-15.md` ? | **Basculer après deux contrôles** : (a) la cause des 4 devis instables de l'essai est établie ; (b) un vrai PDF avant / après est relu sur un échantillon. Ensuite la migration part À PART, au lot suivant. | basculer tout de suite ; ne pas basculer | tâche de migration à écrire après le rapport `lot22/niveau15-deux-controles.md` |
| 2 | ACAL790 / ACAL800 : le texte demande un code 400, le code sert 409 pour l'ordre entre deux seuils. Qui a raison ? | **Le code fait foi** : 409 pour un ordre faux entre deux seuils, 400 pour une faute de forme. Le texte des deux tâches est amendé sur ce seul point, puis elles se cochent si le reste est prouvé. | changer le code pour 400 partout | ACAL790, ACAL800 |
| 3 | ACAL497, ACAL692, ACAL883 : une clause ne se rejoue pas à l'écran. La preuve « partie vue à l'écran + test automatique nommé » suffit-elle ? | **Oui, pour les trois** (même règle que D-ACAL-183). | exiger un rejeu complet ; au cas par cas | ACAL497, ACAL692, ACAL883 |
| 4 | Écran Résultats : quel titre pour la production affichée ? | **« Production la première année »**. | garder « Production simulée » ; « Production annuelle » | ACAL700 |
| 5 | Alerte d'ombre de l'étape Panneaux : la phrase dit que retirer les panneaux à l'ombre « coûte peu » sans chiffre. Que dire ? | **Calculer la perte réelle de production si les panneaux à l'ombre sont retirés (avec la saison et l'heure de l'ombre), puis écrire la phrase avec ce chiffre.** D'ici là le texte actuel reste, SANS « coûte peu ». | garder la phrase ; retirer l'alerte | tâche à écrire |
| 6 | Place du sélecteur Batterie et du geste « Retirer un panneau » : la maquette les met ailleurs. | **Garder les places actuelles.** | suivre la maquette | aucune (clôt le point ouvert) |
| 7 | Légende des chaînes sur la carte : quelle forme ? | **Carte blanche avec une pastille de couleur par chaîne (maquette v2).** | légende actuelle | tâche à écrire si aucune ne la porte déjà |
| 8 | Onduleur choisi À LA MAIN sur l'original puis calepinage copié : le devis de la copie le reprend-il sans contrôle ? | **Même contrôle « convient » que pour un onduleur repris** (D-ACAL-205 étendue : on ne reprend que s'il convient à la pose de la copie, sinon on le dit). | reprendre toujours ; ne jamais reprendre | tâche à écrire si le code ne le fait pas déjà |
| 9 | Onduleur hybride repris sur un lead « sans batterie » : le devis passe « avec batterie ». | **Garder la bascule vers « avec batterie », mais l'ANNONCER AVANT la génération du devis.** | refuser la reprise ; basculer en silence | à vérifier contre `ventes/devis_apercu._ecarts_repris` (lot 22, lane onduleur-copie-3) |
| 10 | Poids du module calepinage : 201,70 Ko pour un plafond gelé à 201. | **Regeler à 202 Ko** (déjà au fichier : D-ACAL-209). | alléger d'abord | ACAL1352 |

## Constats du lot 22 qui attendent une tâche (pas des décisions)
- « Resynchroniser le devis » ne relève pas `Devis.regles_calcul` (seul `ventes/conception/moteur.py` pose le niveau, sur un
  devis neuf) : après le geste proposé par ACAL1709, la ligne « Un seul chiffre de production » reste orange. Propriétaire :
  `apps/ventes` (plan du propriétaire des fichiers).
- ACAL1709 pose la date du niveau 15 en constante locale `NIVEAU_POSE_REELLE_DECLARE_LE` dans
  `calepinage/services/pret_a_envoyer.py` : elle devrait être servie par `ventes/domain/regles_calcul.py` (selector).
- ACAL1709 : un devis signé électroniquement reçoit aussi le geste « Resynchroniser » (le statut de signature n'est pas lu).
- ACAL457 : sans objet depuis D-ACAL-34 ; ACAL1756 : sans objet depuis D-ACAL-87.
