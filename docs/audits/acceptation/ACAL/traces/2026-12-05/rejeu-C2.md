# Rejeu C2 — tâches « non cochables » des rapports lot17 g/h/i/j (2026-12-05)

Pile de revue (front 5251, API 8041), compte anon_admin, code servi main 555d628df. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/C2/`. Objets créés : leads 1736 et un second lead « Preuve-C2b », calepinages 463 (copie de 211) et 469 (copie de 407), photo 11 sur 463, photo sur 469. Aucune écriture catalogue ni réglage société. Aucun devis envoyé. Le GPS du lead 1736 a été déplacé de 0,01° (objet d'essai).

Tâches rejouées : 5 (ACAL628, 725, 529, 593, 466). Non rejouées : ACAL779 (simulation de ~2 min + lecture résultat, par manque d'appels), 692/693/883 (écritures catalogue ou décision fondateur), 549 (défaut produit non corrigé).

## ACAL628 — Contrôle rapide d'une chaîne
Calepinage 463, scripts `t628.mjs`, `t628b.mjs`, sorties `628.out`, `628b.out`.
| clause | verdict | geste / valeur lue / capture |
|---|---|---|
| Absent en mode Guidé | PROUVÉE | Guidé, étape Électrique : texte de la page sans « Contrôle rapide d'une chaîne », 0 onglet de ce nom (`628.out`: guide_ctrl 0) ; `628_01_guide_electrique.png` |
| Section non ouverte à l'arrivée (Expert) | PROUVÉE | Expert, étape Électrique : onglet « Contrôle rapide d'une chaîne » présent parmi 9, champs `#acal628-module_produit` non visibles (champsVisiblesAvantOuverture false) ; `628_02_expert_electrique_replie.png` |
| Champ vide désigné sous le champ | PROUVÉE | clic « Contrôler la chaîne » à vide : « Choisissez un module. », « Choisissez un onduleur. », « « Nombre de modules dans la chaîne » est à saisir. », « « Température la plus froide (°C) » est à saisir. » ; `628_04_champ_vide.png` |
| Un seul bloc rouge icône + texte, autres lignes vertes, « de N à M modules par chaîne » | PROUVÉE | 22 modules, -5 °C, module 710 W, onduleur 100 kW : « ✖ Trop haut : 1 142 V … » en rouge, 3 lignes « ✔ Conforme », « de 6 à 21 modules par chaîne » ; `628_05_verdict.png` |
| Libellé « Trop haut : X V pour Y V autorisés » (texte de la tâche) | DÉFAUT (écart de libellé) | lu : « Trop haut : 1 142 V — tension maximale absolue de l'onduleur (1 100 V) » ; la forme « pour … autorisés » n'existe pas ; aucune décision ne couvre. Reproduction : ci-dessus |
| Cibles >= 44 px, texte >= 12 px | PROUVÉE | hauteurs 44 sur les 4 champs et le bouton ; police 14 px (`628b.out` dims) |
| Dernier essai gardé (sessionStorage), retour sur l'onglet | PROUVÉE | essai saisi, clic sur l'onglet « Matériel électrique » puis retour : module, onduleur, 22, -5 re-remplis ; sessionStorage `cal-controle-chaine-dernier` lu ; le verdict n'est pas ré-affiché (« (aucun) ») ; `628_06_retour.png` |

## ACAL725 — drapeau optimiseur par module
Calepinage 463 (30 modules), `t725c.mjs`, `725c.out`.
| clause | verdict | geste / valeur |
|---|---|---|
| Marquer 3 modules « Oui », enregistrer, recharger | PROUVÉE | « Affectation manuelle enregistrée. » ; serveur : `"optimiseur":true` ; après rechargement : 3 oui / 30 |
| « Relancer l'affectation automatique » efface les drapeaux | PROUVÉE | clic, bouton devient « Confirmer : effacer l'affectation manuelle », 2e clic : « Affectation automatique rétablie. » ; écran 0 oui / 30 ; serveur `affectation_manuelle` = [] ; après rechargement 0 oui / 30 ; `725_02_apres_relance.png`, `725_03_reload2.png` |
| « Non » donne `false` | NON JOUÉE à l'écran, test | `frontend/src/features/calepinage/plan/AffectationChaines.test.jsx` (describe ACAL725, cas du « Non ») ; backend `test_cal234_affectation_manuelle.py::test_le_drapeau_optimiseur_par_module_est_conserve` |
| Simulation : l'étape `optimiseur` compte les modules marqués | NON JOUÉE (exige l'écriture catalogue d'ACAL723) ; test | `backend/django_core/apps/calepinage/tests/test_acal_etape_optimiseur.py::test_deux_modules_sur_dix_a_99_pour_cent_retirent_0_20` et `::test_marque_sans_produit_omis_en_nommant_le_rendement` |

## ACAL529 — modules sur la photo calée
Calepinage 469 (copie de 407, 16 modules), `p6.mjs`, `p7.mjs`, `p1.mjs`.
| clause | verdict | geste / valeur / capture |
|---|---|---|
| Photo sans calage : message | PROUVÉE | « Calez d'abord la photo sur la carte. » (`529a.out`, `529_01_page.png`) |
| Calage posé par les 4 poignées puis « Enregistrer le calage » | PROUVÉE | 4 poignées tirées à la souris, message « Calage enregistré. », calage relu au rechargement (« Effacer le calage » apparaît, plus de message « non calée ») ; `529c_02_apres_poignees.png` |
| « Voir sur la photo » montre les modules | PROUVÉE | canvas 500 x 300 avec la grille de modules ; `529c_03_vue.png` |
| « Image pour le client » + « Télécharger l'image » | PROUVÉE | boutons présents, fichier `calepinage-469-sur-photo.png` (5141 octets) ; `529c_telecharge.png` |
| Calé mais sans module : « Aucun module posé à projeter. » | NON JOUÉE franchement ; test | `frontend/src/features/calepinage/__tests__/photo_site_calage.test.jsx` (cas « calée mais sans module », l.320). Voir observation 1 |
| 4 coins reviennent sur leurs pixels à moins d'un pixel | NON JOUÉE à l'écran | clause numérique (`529_pixels.out` de R5 ; aucun nouveau rejeu) |

## ACAL593 — recentrage sur le GPS du lead
Calepinage 463 (épingle sans provenance), lead 1736 déplacé de 1,1 km. `r2.mjs`, `593.out`.
| clause | verdict | valeur |
|---|---|---|
| Bandeau « Le GPS du lead a été corrigé (≈ 1,1 km) … » avec « Recentrer sur le GPS du lead » / « Garder ce repère » | PROUVÉE | lu dans le DOM ; `593_01_bandeau.png` |
| Le clic recentre | PROUVÉE | épingle avant {lat 33.5731} ; après le clic {lat 33.5831, lng -7.5898}, `pinSource` = lead (lue par API) |
| Réouverture : bandeau disparu | PROUVÉE | 0 bouton après rechargement ; `593_02_apres.png` |
(Les clauses ancre/rayon refusé/réouverture étaient déjà vues par R5.)

## ACAL466 — lire la pente du relief (champ au sol)
Calepinage 469, `t466.mjs`, `t466d.mjs`, `466.out`.
| clause | verdict | valeur |
|---|---|---|
| Saisir largeur, profondeur, module, calculer, « Enregistrer le champ » | PROUVÉE | « Champ au sol enregistré dans la conception. » |
| « Lire la pente du relief » rend pente, azimut, source, attribution | PROUVÉE | « 8.1 ° de pente, vers 302.3 ° (0 = nord, sens horaire) », « Copernicus GLO-30 (modèle numérique de surface, 30 m) … », attribution « Copernicus Digital Elevation Model (DEM) was accessed on 2026-12-05 … » ; `466_01_lecture.png` |
| « Utiliser cette pente » remplit le champ saisi | PROUVÉE | champ pente du terrain vide avant, « 8.1 » après (`t466d.mjs`) |
| Refus « La lecture du relief a échoué » | NON JOUÉE (le service répond) ; test | `frontend/src/features/calepinage/ModeTerrain.test.jsx` : « relief illisible : le motif est dit, aucune pente n'est proposée ni écrite » (l.116) |

## Autres observations (sans verdict)
1. Calepinage 463 (copie de copie de 211) : le document a 30 modules posés mais `modules[]` vide (moduleId `produit-1165` introuvable au catalogue du document) ; l'écran Photos du site, calage posé, dit « Aucun module posé à projeter. » alors que 30 modules sont posés (`529_03b_reouvert.png`). Cause : `modulesDuDocument` renvoie un quad vide avec un motif (« module introuvable ») que l'écran n'affiche pas. À instruire.
2. Après avoir tiré les 4 poignées et avant « Enregistrer le calage », « Calez d'abord la photo sur la carte. » reste affiché (normal, non enregistré).
3. Libellé de la température la plus chaude (628) : deux lignes serrées « facultative — 70 °C par défaut » ; lisible.
