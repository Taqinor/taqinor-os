# Constats du relecteur F, lot 96

Fiche réécrite le 02/01/2027 après la perte du worktree ; mesures du 02/01 de 01:31 à 02:59 UTC

Paquet servi : `index-DzrAaki2.js` (tête `208fc2314`), le 02/01/2027 de 01:31 à 02:59 UTC. Captures dans `C:/dev/taqinor-pile-revue/preuves-0201/`.

| Id | Gravité | Gestes | Vu | Attendu |
|---|---|---|---|---|
| L96F-2 | Importante, chiffre client | Devis brouillon 1057 à deux options (8 panneaux sans batterie, 5 avec) ; relancer la simulation de son calepinage 1430 (par l'API), qui prend alors la batterie du devis ; régénérer le PDF ; rouvrir la tuile et le lead. | « Sans batterie » passe de 5 814 MAD/an et 7,4 ans à 5 538 et 7,8 au devis. Ensuite, PDF à 5 538, tuile et lead à 5 550. Panneaux, prix et production identiques. Même écart de 12 MAD sur 1021. `L96F-L-1057-tuile-a.png`. Avant et après, endroit par endroit : `L96F-ACAL2148.md`. | 5 814 et 7,4 partout, batterie simulée ou non (D-ACAL-416). |
| L96F-1 | Moyenne | Ouvrir un devis à deux tailles ; l'aperçu avec batterie répond 502 avant l'aperçu sans batterie (coupure faite dans mon navigateur). | La colonne batterie reste sur « calcul en cours… » jusqu'à la fin du relevé, sans Réessayer. `L96F-2148-1057-casse-d.png`. | La phrase d'échec et le bouton Réessayer, comme quand la panne arrive après. |
| L96F-3 | Moyenne | Calepinage 1391 câblé en 2 × 4, onduleur 1067, mode Guidé, étape Résultats. | La carte parle de la plage de travail, jamais du risque que l'onduleur ne démarre pas. Électrique, Documents, rapport d'étude et Expert le disent. `L96F-D420-1391-res-f.png`. | La même alerte en Guidé. |
| L96F-4 | Mineure | Calepinage 1391, onduleur Huawei de départ, Électrique, « Modifier une chaîne ». | « Vmp à chaud 141 V ≥ démarrage 90 V », alors que la fiche n'a pas de tension de démarrage (90 V est le bas de la plage de travail) et que la liste des contrôles dit « Non calculé ». `L96F-D420-1391-affect-e.png`. | « Non calculé », ou le vrai nom de la valeur comparée. |
| L96F-5 | Moyenne | Ouvrir l'éditeur du devis 1033 et comparer la carte « Tailles » à la tuile. | « Devis officiel » : 5 538 MAD et 7,8 ans ; tuile : 5 814 et 7,4, sur le même écran. `L96F-L-1033-tuile-a.png`. | Le même chiffre pour la même installation. |
| L96F-6 | Mineure | Calepinage 1392 lié au brouillon 1059, étape Documents. | En haut « Devis à jour » ; dans la page « Le calepinage et le devis en brouillon ne portent pas les mêmes éléments : batterie », et la resynchronisation attend un choix. `L96F-L-3-1392-a.png`. | Un seul état : à jour, ou un choix à faire. |

## Contre-vérification

| Correction | Verdict | Mesure |
|---|---|---|
| L93K-1 | partiel | La tuile se remplit en 45 à 67 s ; reste L96F-1. |
| L93K-4 | partiel | Bon sans batterie simulée ; reste L96F-2. |
| L93F-13 | ok | 1254/1027, envoyé : « Devis à jour » en haut et à Documents. Clic « Resynchroniser le devis » : « Rien à changer : le devis porte déjà cette conception. Rien n'a été écrit. » Version 18 avant et après. `L96F-L-13-1254-clic.png`. |
| L93K-2 | non jouée | 1361 non rejoué. Sur 1392, mes deux derniers essais n'ont pas fait apparaître « Rien à changer » avant la retouche : la page attendait le choix de la batterie. Sa disparition n'est donc pas prouvée. Vu en revanche : pose passée de 8 à 5 panneaux, « Devis à jour » disparaît et laisse « Resynchroniser » et « Modifications non enregistrées ». `L96F-L-3-1392-c.png`. |
| D-ACAL-420, 422, 423 | ok | Voir `L96F-D420-422.md`. |
| D-ACAL-403 | ok | Voir `L96F-ACAL2148.md`, clause (d). |

## À vérifier
- 1430, Documents : « Le devis retombera sur le standard de la ville », alors que devis et calepinage affichent 10 289 kWh. `L96F-L-13-1430-clic.png`.
- 1430 : résultat du clic « Resynchroniser le devis » non vu en 25 s.
- Mode Expert : « Électrique » dans le rail m'a laissé sur les outils du toit.
- Serveur d'essai : réponses 502 répétées entre 01:57 et 02:58 UTC, plusieurs relecteurs en même temps. Cause non cherchée.
