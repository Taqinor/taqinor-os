# L92P-ACAL700 — PARTIEL, non cochable (ERP d'essai, code e642a4f88, 2026-12-27 23:58)

| Clause | Verdict | Mesure |
|---|---|---|
| 1. Phrase au singulier | TENUE | 984 : « 12 856 kWh », « au plus », « C'est un plafond : 1 perte n'est pas encore comptée. Le chiffre réel sera plus bas. », « 9 étapes sur 22 » (`L92P-5-984-p1.png`). 907 : même phrase, 8 570 kWh. |
| 2. Phrase au pluriel | NON JOUÉE | Aucun dossier avec deux pertes obligatoires trouvé parmi ceux lus. |
| 3. Blocs de la maquette | TENUE | « Pour un résultat complet », « Démarrage rapide », « Ce qui est déjà sûr », deux passages. |
| 4. Résultat complet : rien de tout cela | TENUE | 992 : « 14 877 kWh », ni « au plus », ni plafond, ni liste (`L92P-7-992-resultats.png`). |
| 5. « Renseigner » ouvre le bon champ, curseur dedans | NON TENUE | Dossier 984 : le bouton mène à l'article 1273, qui n'est plus au catalogue. Le message le dit (« L'article demandé n'est plus au catalogue : il est archivé ou supprimé »), mais aucun champ ne s'ouvre. Adresse du même bouton rejouée sur un article présent (1165) : la fiche s'ouvre, mais le curseur est dans « Nom » 3 fois sur 4 (`L92P-5-lien-temp_coeff_pmax_pct_c-p1.png`) et une seule fois dans « Coefficient de température Pmax » (`…-p2.png`). |
| 6. Chaque ligne a son « Renseigner » | NON TENUE sur 907 | « 1 à renseigner », mais la ligne « Chaleur des panneaux » n'a que « Voir les étapes ». « Choisir le panneau » mène à l'étape Panneaux sans curseur. |

Défaut croisé : le commit 1d89cc79fd (« le curseur reste sur le champ demandé ») vise le défaut de la clause 5 et n'est pas dans le code servi : à rejouer après livraison.
