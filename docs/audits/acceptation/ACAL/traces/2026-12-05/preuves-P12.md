# Preuves P12 (pile de revue, tête servie 2a28c75b2, compte anon_admin)

Captures sous `C:/dev/taqinor-pile-revue/tmp/preuves/P12/`, scripts au même endroit.
Objets de la mission absents de la pile : équivalents créés (cf. « Objets créés »).

| id | verdict | clauses vues (texte lu) | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL2015 | DEFAUT (clause 1) ; clause 2 NON-JOUEE | (1) Cal 240, sans devis, simulation fraîche : Résultats affiche « Production de la conception : 6 744 kWh par an » ET « Production simulée de la pose 7 580 kWh » : deux chiffres, pas un. En brouillon (cal 241) un seul chiffre est affiché, mais parce que la simulation est périmée. (2) devis envoyé : jamais atteint (interdit d'en envoyer un) : « devis … envoyé : … kWh » et « Réviser le devis » non vus. (3) dans les états joués, les deux chiffres sont nommés. | f_240.png ; r_resultats_brouillon.png | Lead/cal d'essai sans devis (cal 240), « Lancer la simulation », attendre la fin, onglet Résultats : deux productions (6 744 et 7 580). |
| ACAL2023 | PROUVEE | (1) /calepinage/240/client : tuile 6 744 kWh/an, « Estimation », ligne « Estimation : pertes par défaut ». (2) cal 249 sans conception : « calcul en cours », aucun chiffre. Réserve : le libellé « calcul en cours » est rogné au bord de la tuile. | g_240_client.png ; j_C_client.png | (ouvert par URL /client, bouton non trouvé en mode Expert) |
| ACAL2024 | NON-JOUEE (partielle) | Vu : Résultats 49 % de la consommation (API : 2 984,66 / 6 123,717), bloc conception de la fiche = 6 744 kWh et 6 panneaux 4,29 kWc, concordants. Non vu : la fiche lead n'affiche ni autoconsommation ni couverture, donc l'égalité Résultats = fiche n'est pas constatable ; « aucun appel à bilan_autoconsommation » = test seul. Écart noté : étape Panneaux « ≈ 77 % de la consommation » contre 49 % en Résultats. | k/l captures, f_240.png | — |
| ACAL2016 | DEFAUT (clause 1) ; clause 2 PROUVEE | (2) cal 249 : « Non calculé : conception non calculée » dans Contrôles. (1) cal 240 avec conception (ratio 0,858 dans le payload) : la ligne ratio affiche « Non calculé : Conception électrique calculée pour l'autre option seulement (onduleur différent) » ; capacité hybride et longueur de chaîne non vérifiées ; aucune alerte 1,50 vue. | i_C_controles.png ; h_240_controles.png | Cal 240, étape Électrique, déplier « Contrôles » : ligne rapport panneaux/onduleur « Non calculé » malgré une conception présente. |
| ACAL1439 | NON-JOUEE (partielle) | Vu : refus « verdict bloquant » dit une seule fois dans l'encadré, sans toast visible sur la carte (cal 241, « Générer le devis »). Non joués : 409 `module_substitue`, 409 `confirmation_taille` (introuvables sans modifier le catalogue/choix), toast d'erreur réseau (non provoqué). | q_after.png | — |
| ACAL1930 | PROUVEE | (1) Cal 240 sans devis, Toit Expert, colonne droite : « Estimation rapide de l'atelier — avant la simulation … aucun devis lié à ce calepinage : 6 744 kWh/an — production standard de la ville » (pas « Le devis annonce »). (2) Cal 241 avec devis brouillon lié : « Le devis DEV-202612-0021 annonce : 6 744 kWh/an — production standard de la ville » (capture relue). | h_240_phrase.png ; s_toit_expert.png | — |
| ACAL1755 | NON-JOUEE | Rapport d'étude PDF non obtenu (le téléchargement depuis Documents n'a produit que la liste GET) ; côté devis, `/proposal` du devis 685 ne porte que « 6 744 kWh/an ». Paire à comparer non constituée, pas de dossier 1945 sur la pile. Manquait : un rapport PDF téléchargeable pour comparer. | t2.mjs, prop685.txt | — |

## Autres observations (sans verdict)
- Ouvrir les calepinages 240/241 affiche un toast « Le GPS du lead a été corrigé (≈ 204 km) » : le GPS du lead est réécrit à l'ouverture.
- Générer le devis rend la simulation périmée (« Calcul à refaire … Relancer (réglages modifiés) »).
- L'aperçu de génération annonce un onduleur réseau 5 kW monophasé d'un autre fabricant, l'atelier montre un hybride 5 kW.
- Les productions 6 744 et 7 580 coexistent dans la vue client, le Toit et les Résultats.
- Libellé « calcul en cours » rogné dans la tuile client.
- Phrase Toit Expert : « aucun devis lié à ce calepinage : … » (et non « le futur devis annoncerait »).
- Le 403 maptiler (clé factice) est sans effet, seule erreur console relevée.

## Objets créés
- Leads 1510, 1511, 1519 ; calepinages 240 (sans devis, simulé), 241 (devis brouillon lié), 249 (sans conception).
- Devis brouillon id 685 (DEV-202612-0021), NON envoyé, généré via « Passer outre et générer » avec motif « Preuve P12 - brouillon de revue ».
- Un lead orphelin possible d'une exécution échouée (id non vérifié, probablement 1509).
