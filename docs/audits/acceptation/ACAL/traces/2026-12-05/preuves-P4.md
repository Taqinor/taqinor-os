# Preuves en direct, lot P4 (2026-12-05)

Pile de revue privée, compte anon_admin, 1440 x 900. Captures et JSON : `C:/dev/taqinor-pile-revue/tmp/preuves/P4/` (réponses API citées : `.../P4/api/`).
Les ids 1969..2029 de la mission n'existent pas sur la pile : des équivalents ont été obtenus en dupliquant d'autres calepinages sur mes propres leads.

| id | verdict | clauses vues (texte lu) | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1938 | PROUVEE | Section « Cheminement & câbles » lue : aucune clé `electrical.cheminements` affichée | j1_cheminement.png (+ j1.json) | |
| ACAL1743 | PROUVEE | Aucune clé brute avant les omissions (bloc calx229-omissions) | j1_cheminement.png | |
| ACAL1544 | PROUVEE | « Tension par temps froid » : une carte par chaîne, « 4,18 °C » et « 18,59 A » au format français | j3b_froid.png (+ j3b.json) | |
| ACAL1662 | DEFAUT | Clause 1 (avertissement « aucune norme » dit une fois) NON-JOUEE : la norme société est nf_c_15_100, l'avertissement n'apparaît jamais. Clause 2 : la grille de modules n'est PAS visible sans défiler à 1440x900 | j2_affectation.png (+ j2.json) | Ouvrir calepinage « Preuve-P4 » B, étape Électrique, section affectation des chaînes, 1440x900, sans défiler : la grille n'est pas dans la fenêtre |
| ACAL1648 | DEFAUT | Clause 1 (1978 sans onduleur) NON-JOUEE : le moteur choisit toujours un onduleur (provenance « moteur »). Clause 2 (fiche module incomplète) : « Ce qui est supposé » n'affiche ni « par défaut, à confirmer » ni « ? » pour la longueur de chaîne | j5_D_supp.png (+ j5_D.json) | Calepinage D, Résultats, onglet production (?onglet=production), bas de page « Ce qui est supposé » |
| ACAL1639 | DEFAUT | Calepinage vide : POST simuler/ répond HTTP 500 (rejoué une fois, 500 de nouveau) ; l'écran affiche « Simulation refusée par le serveur. » sans bouton « Tracer le toit » ni « Poser les panneaux ». Cas toit sans module non atteint (la pose auto a posé 6 panneaux, simulation acceptée 202) | j6_sans.png (+ j6_sans.json), j6_roof.png, api/a8.json | Calepinage vide sur lead d'essai, étape Résultats, lancer la simulation |
| ACAL1509 | NON-JOUEE | Il fallait un calepinage de 20 modules dont 6 ombrés avec accès solaire, montage 2008 : introuvable sans écriture au catalogue | | |
| ACAL1251 | NON-JOUEE | Section raccordement du calepinage 176 non atteinte : le script (j7.mjs) n'a pas trouvé `cal-electrique-section-raccordement` (null). Ni 99 999 999 kVA, ni la règle kWh mesurés > 10 x P50 n'ont été saisis | | Il faudrait ouvrir la section raccordement dans Réglages avancés puis saisir la puissance souscrite |

## Autres observations
- Les cas « sans onduleur » et « norme absente » sont inatteignables sans écrire au catalogue ou aux réglages société (interdit).
- Un balayage de lecture (scan3) a écrasé un temps le module_produit du calepinage 179 (mon objet) ; remis à 1040.

## Objets créés
Leads « Preuve-P4 … » et calepinages dupliqués A/B/C/D (voir `C:/dev/taqinor-pile-revue/tmp/preuves/P4/objets.json`) ; calepinage 176, 177, 178, 179 de mes leads (178 : toit + 6 panneaux posés pendant l'essai ; job de simulation 174). Aucun devis envoyé, catalogue et réglages société non touchés.
