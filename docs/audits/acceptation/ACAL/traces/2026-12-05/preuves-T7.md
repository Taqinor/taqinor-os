# Preuves T7 — relecteur (pile de revue, compte anon_admin, 2026-12-04)

Captures et JSON : `C:/dev/taqinor-pile-revue/tmp/preuves/T7/` (noms ci-dessous relatifs à ce dossier).
Réponses d'API citées : `x3.json`, `a4.json` (jalons), `y2.json` (layout copié), `x9.txt` (liste des calepinages).

| id | verdict | clauses vues (texte lu) | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1217 | PROUVEE | Devis brouillon SANS ligne et brouillon avec lignes : ville une seule fois dans l'adresse, téléphone formaté. Devis déjà envoyés anciens (flag historique) : texte brut conservé. Limite : pas de comparaison avant/après sur un même devis envoyé. | c1217_brouillon_sans_ligne.png, c1217_brouillon_lignes.png, c1217_envoye_ancien_540.png, c1217_envoye_recent_666.png | — |
| ACAL1233 | DEFAUT (mineur, S3) | « il y a 1 min » avec l'heure réelle : vu sur lead 1410, fuseaux Africa/Casablanca et Asia/Tokyo, ordre correct. Sans activité : date seule, pas d'heure inventée (vu). MAIS la date seule dépend du fuseau du navigateur. | b3_1410_Africa-Casablanca.png, b3_1410_Asia-Tokyo.png, b3_1137_America-Los_Angeles.png | Lead 1137 (jalon sans activité, `created_at` = date nue en x3.json) : navigateur Africa/Casablanca affiche 30/10/2026, navigateur America/Los_Angeles affiche 29/10/2026 (date nue lue comme minuit UTC). Invisible au Maroc. |
| ACAL1235 | PROUVEE | Jalon devis signé : « par <auteur> » ; jalon auto-envoyé : « automatique », sans avatar « ? » (espace vide). | b3_1243_Africa-Casablanca.png, b3_1410_Africa-Casablanca.png, b2_1243_Africa-Casablanca_histo.png | — |
| ACAL1243 | PROUVEE | 6 chargements/rafraîchissements de la fiche lead : aucun toast « La connexion a expiré ». | b3_1243_*.png (6 passes dans a4.json) | — |
| ACAL1269 | PROUVEE | Lead pompage (gasoil) : ni « Toit non épinglé » ni « Facture manquante », « Prêt à deviser » présent (lead 1260). Lead C&I (1415) et résidentiel (1243) gardent les deux badges. | d1_agri.png, d1_agri390.png, d1_agriexist.png, d1_ci.png | — |
| ACAL1716 | DEFAUT (partiel) | Rapport d'étude de calepinage 129 (non simulé, 16 p.) : p.3 « Donnée manquante : production annuelle P50 (kWh) », p.4 « base d'irradiance de la production », p.8 « production annuelle P50 (kWh), production mois par mois » : traduits. Aucune occurrence de `production.total.p50_kwh`, `production.base`, `production.mensuel[]`, ni de la liste salissure/lid/ohmique_dc (grep sur les 16 pages). MAIS « aucun nom de clé ni de chemin ne reste » est faux : voir reproduction. | c1716_p3.png, c1716_p15.png, c1716_p4.png, c1716_p8.png, c1716_p13.png ; textes rap129.pdf.p*.txt | GET `calepinage/calepinages/129/rapport-etude.pdf` (idem 3 et 8) : p.15, colonne Source du tableau « Coefficients de la norme électrique » imprime « (core.electrique) » 6 fois ; p.13, Avertissements du moteur : « (electrical.equipements[] type « coffret_dc ») ». Liste de postes : non rencontrée sous forme brute (pas de cascade de pertes sur ce calepinage). |
| ACAL1719 | PROUVEE | Calepinage 145 (le mien, chaîne de 3 modules), plans de câblage ET de pose en PDF : flèche noire avec liseré blanc, pointe pleine, « + » au départ et « − » à l'arrivée (10,2 pt) ; légende « sens de numérotation » à 9,1 pt (fitz). Rejoué aussi sur chaîne de 5 (129). | c1719_cab145_p1.png, c1719_cab145_p1_zoom.png, c1719_pose145_p2.png | — |

## Autres observations
- 1716 : l'API répond 409 « Aucun résultat de moteur enregistré » pour un calepinage sans calcul (141, 135, 86, 145 vide) ; le rapport ne se rend donc que pour un calepinage avec résultat moteur. Le 129 affiche à la fois une production en liste et « simulation périmée » / production non calculée dans le PDF.
- 1719 : le « − » est collé à la pointe de la flèche et la chevauche en partie ; la pointe est petite. Les sous-lignes de légende de chaîne (« onduleur 1 · entrée MPPT 1 », « Voc … Isc … ») sont à 7,9 pt, sous les 9 pt (hors clause « sens de numérotation »). Le plan de pose ne numérote que « 1 » et « 2 » sur 3 modules.
- 1217 : un devis créé par l'API avec seulement `lead` est rattaché à un client par défaut (chemin API, pas l'écran).
- Les filtres `type_client` / `type_installation` de la liste des leads sont ignorés par l'API.
- La machine est lente : plusieurs appels ont dépassé 30 s.

## Objets créés
- Leads « Preuve-T7 … » (dont 1409, 1410, 1414, 1415) et devis brouillons associés ; aucun devis envoyé.
- Calepinage 145 sur le lead 1409 : layout remplacé par un exemple de 3 modules (copie de la conception du 139 amputée d'un module) pour le cas 1719. Aucun produit, catalogue ni réglage société modifié.
