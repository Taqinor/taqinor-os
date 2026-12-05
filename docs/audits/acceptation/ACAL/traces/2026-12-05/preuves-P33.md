# Preuves P33 (calepinage L5) — pile de revue, compte anon_admin, code servi c5ea98c4e

Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P33/` (scripts `a.mjs` … `r2.mjs`, captures `*.png`, mesures `*.json`).
Montage : le calepinage 2004 demandé n'existe pas sur la pile (404). Les tâches 1811/1810/1809 ont été jouées sur un
DUPLICATA du calepinage 1 (id 343, lead 1612). Selon la règle stricte c'est un montage différent : voir la colonne verdict.

| id | verdict | clauses vues | capture | reproduction / réserve |
|---|---|---|---|---|
| ACAL1811 | PROUVEE sur montage de substitution (NON-JOUEE au sens strict : 2004 absent) | bouton « Relevé » (44 px de haut) dans la barre du haut au téléphone, mène à `/calepinage/343/releve` | a1_releve, e_tel_atelier, e_tel_apres | calepinage 343 / lead 1612 |
| ACAL1810 | idem | « Montrer au client » présent au bureau (`/calepinage/343/client`), remplacé par « Relevé » en tablette/téléphone | e_bur_atelier, e_bur_apres, e_tab_atelier | idem |
| ACAL1809 | idem, réserve | nombre de contrôles au premier écran : 21 (tél), 29 (tab), 31 (bureau), sous la base 36 | g_tel/tab/bur_panneaux | comptage fait à ma méthode, pas celle de la base |
| ACAL1348 | PROUVEE (réserve de lettre) | « Enregistrer » avant « Générer » sur la même rangée | o_barres | Enregistrer est à gauche ; l'ordre tient |
| ACAL1314 | DEFAUT | « Envoyer le lien » est TOUJOURS désactivé (`disabled` en dur dans `PiedClient`, `data-testid=client-envoyer-lien`) ; clause d'envoi du lien fausse ; moins de 3 tuiles, aucun % de la facture | a3_client, a4_Hiver, a4_Été, a5_envoyer, c_webkit_1client, d_241_client | ouvrir `/calepinage/343/client`, taper « Envoyer le lien » : rien ne se passe |
| ACAL969 | PROUVEE | retraits alignés ; état « Paysage » choisi cohérent en clair et en sombre | l_light_*, l_dark_*, m_toit_expert | |
| ACAL837 | PROUVEE | grille « Mes factures (1 à 12 mois) » : 12 barres, 3 pleines et 9 pointillées ; POST vers `proposer/` constaté | n_cons, n_cons_ouvert | |
| ACAL847 | NON-JOUEE (clause 1) / clause 2 vue | clause 2 : le commercial voit « Réservé aux porteurs du droit calepinage_approuver. » sans requête ; clause 1 (12 mois, écart, eau) : non prouvée, le calepinage 362 n'était pas simulé et la simulation lancée (`r2.mjs`) n'a rien produit (aucune sortie, processus absent) | r_anon_commercial_onglet, r_anon_admin_onglet, r_anon_admin_ecarts | à rejouer sur un calepinage déjà simulé ; un échec de simulation n'est pas un verdict |
| ACAL1312 | PERIMEE / DEFAUT | au lieu d'un tiroir bas à 640–1279 px, un panneau latéral avec rail d'icônes (ACAL1835 l'a remplacé) | h_maq_tablette | promesse « tiroir bas » non tenue en tablette |

## Autres observations
- « Générer le devis » est en 2e rangée au téléphone sur le calepinage 343 (visible sur e_tel_apres/capture atelier).
- Écran Relevé au téléphone : « Toit plat » et orientation « à relever » affichés ; lisible (e_tel_apres).

## Objets créés
Leads 1612, 1634, 1635 ; calepinages 343, 362, 363 ; relevé 10 sur 343. Une simulation lancée sur 362 (résultat non constaté).
Aucune écriture au catalogue ni aux réglages société.
