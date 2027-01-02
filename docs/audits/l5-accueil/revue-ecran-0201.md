# Revue d'écran du poste (`4ce630374`) : ce qui est fait (02/01/2027)

« Vu ici » = Chromium, ordinateur et iPhone 13 émulé, serveur local jetable, comptes de démonstration, les deux correctifs
appliqués. Ce n'est pas l'ERP d'essai. Les tests ajoutés ont été joués sur le code d'avant : ils y échouent.

## Appliqués par le poste (fichiers d'autres propriétaires), commit `c0d681fc08`
Vérifié : le contenu des deux correctifs est en place tel quel ; les fichiers de correctif sont retirés. Ne pas réappliquer.

| Correctif | Fichiers | Tests |
|---|---|---|
| Rôle exigé par une étape (G1) | `core/workflow.py` (sécurité), `reporting/approbations_droits.py`, `reporting/approbations.py` | `EtapeAuRoleRequisTests` dans `tests_wfl16_inbox_masse.py` |
| « Ma file » (G3, M4) | `records/views.py` (sécurité), `MesActivitesPage.jsx` (lead) | `test_ma_file_dit_qui_et_combien_comme_la_boite`, `MesActivitesPage.chargeEquipe.test.jsx` |

## Constats
| | Établi | Fait |
|---|---|---|
| G1 | **`main` a le même défaut** : le même test, joué sur `origin/main` (`fc02e14ae5`), échoue sur les mêmes 12 cas, par la route directe, le lot de la boîte et le lot du moteur. Le rôle demandé n'était lu nulle part au moment de décider | correctif : le rôle s'AJOUTE au niveau responsable, dans la boîte, la route directe et les deux lots ; le Directeur passe toujours ; un suppléant décide avec le rôle de l'absent. Vu ici : étape 1 approuvée, l'étape 2 (Administrateur) n'est ni vue ni proposée au responsable |
| G2 | le menu et la cloche lisaient chacun leur nombre toutes les 30 s | une décision enregistrée fait relire chaque compteur. « Annuler » pendant les 8 s n'a rien envoyé : le nombre n'a pas bougé. Vu ici : 2 puis 1, et 11 puis 2, sans recharger |
| G3 | « Ma file » compte les ACTIVITÉS à faire au nom du compte ; l'accueil compte les ÉTAPES DE RELANCE des leads (celles de l'équipe pour un responsable). Deux choses différentes. **La campagne n'a pas touché ce sous-titre** | correctif : « 130 activités en retard », « 2 approbations dont 1 en retard », « 1 autre ligne en retard » (chantier, devis, lead) |
| M1 | la demande du Directeur lui-même, et une étape au formulaire incomplet, étaient cochées puis refusées | case désactivée avec la raison, hors de « Tout cocher » et du total. Vu ici : 11 demandes, 9 cochées, 9 annoncées, 9 décidées |
| M2 | le texte était servi, l'écran ne le montrait pas | « 1.250 » se relit dans « Mes demandes » et « Décidées ». Vu ici |
| M3 | l'écran demandait la liste des comptes, réservée aux responsables | il ne la demande plus à un autre compte ; un seul message. Vu ici : aucun refus |
| M4 | « Ma file » ne servait ni demandeur ni montant | correctif : les deux, montant d'achat masqué comme dans la boîte, « 1.250 » en toutes lettres |
| m1 | un tiers était remplacé par soi-même sans le dire | au nom d'un autre : 403. Suppléant de soi-même : **409, pas 400**, car la maison répond 409 à deux champs qui se contredisent (même route, dates inversées) |
| m2 | texte d'une tuile : coupé. Cases et titre : la zone de toucher faisait déjà 43x44 et 121x44, la mesure portait sur le dessin | texte sur deux lignes ; « Fermer » 44 px (mesuré à l'écran, sans test). **Étoile et poignée : 34x44, pas 44x44** : plus large, elles prendraient la touche de l'icône qui ouvre l'application |

## M5, lu dans le code, aucun nombre de production relu
« 388 relances à faire » (et l'accueil) : étapes en retard dont l'échéance tombe dans les **62 derniers jours**. « En retard
maintenant 579 » : étapes en retard **sans limite d'ancienneté**, plus les **rappels posés à la main** sur les fiches. Le second
contient donc le premier. À vérifier sur l'ERP d'essai : l'écart (191) = étapes de plus de 62 jours + rappels à la main. Rien changé.

## À savoir ou à décider
1. **Après G1, une étape au rôle « Commercial », « Magasinier », « Technicien », « Bureau d'études »… ne sera décidable que par le
   Directeur** : approuver demande aujourd'hui le niveau responsable, que ces rôles n'ont pas. Dans les modèles livrés : 14 étapes
   sur 20, nommées dans `decisions-a-poser.md` § E. Avant le correctif, n'importe quel responsable les décidait. À poser à Reda : ces rôles doivent-ils décider
   eux-mêmes leur étape ? (Lire d'abord si la production a de tels circuits.)
2. « Administrateur » et « Responsable » désignent un niveau ; tout autre libellé, le nom exact d'un rôle (accents, majuscules et
   ordre des mots sans importance). Une étape sans rôle reste ouverte à tout responsable.
3. Un lot qui mélange deux sortes de circuits est toujours refusé par le serveur (règle existante, testée) : l'annonce peut alors
   dépasser ce qui sera décidé. Pas changé.

## Contrôles
`core`, `records`, `reporting`, `automation`, `notifications`, avec les deux correctifs : 5 844 tests, seuls les cinq échecs connus
de `ETAT.md` et un dû à un fichier laissé par un test précédent (vert une fois retiré). Un premier passage avait sorti 9 autres
erreurs (droits par ligne, transactions) ; elles ne sont pas revenues, ni seules ni au second passage. Cause non établie.
Écrans approbations, accueil, notifications, coque : 545 sur 545. Gardes, frontières d'apps, schéma d'API strict : sans erreur. Pas de CI.

## Pas joué
Un circuit lancé depuis l'écran, documents, achats, accords de remise, la plupart des tuiles des responsables ; WebKit.

# Rejeu du poste sur `325fbf18f` : trois points
Vu ici = Chromium, 1366 et 390 px, serveur local jetable, comptes de démonstration.

| Point | État |
|---|---|
| G3, « Ma file » | `ma-file-retards-nommes.patch`, **à appliquer par le poste** (`MesActivitesPage.jsx` et son test, propriétaire : lead). Chaque retard porte le nom de ce qui est compté. Vu ici : « 1 activité en retard · 4 approbations · 2 leads dont la date de relance est passée · 1 chantier à la pose en retard ». L'accueil compte des étapes de relance : les deux nombres restent différents, c'est normal. Test rouge avant |
| N1, total d'un lot | corrigé dans `ConfirmationApprobation.jsx`, test rouge avant. Vu ici : « 450,00 MAD au total pour 2 demandes, dont 1 sans montant lisible, demandées par … (2) ». Si AUCUNE demande du lot n'a de montant, aucun total ne s'affiche, comme avant |
| N2, ≡ couvert à 390 px | **défaut de la coque, déjà sur `main`, pas corrigé ici**. `main` (`ef56b63f1e`) et la branche, construits tous les deux et mesurés côte à côte : mêmes positions au pixel dans chaque cas |

N2, en détail (`/approbations`, compte `demo_admin`) : ≡ occupe de 20 à 62 px ; `.header-right` déborde vers la gauche quand l'en-tête a plus de boutons.
| En-tête | Copilote (gauche, droite) | Toucher le centre de ≡ ouvre |
|---|---|---|
| ordinaire | 192, 225 | le menu |
| + sélecteur de société | 52, 85 | le menu, le bord est couvert |
| + sélecteur d'entité | 40, 73 | **le Copilote** |
| + société et entité | 38, 71 | **le Copilote** |
| + « ? Aide », société et entité | 68, 101 | **l'Aide** |

Les sélecteurs et l'Aide ont été allumés par des réponses simulées. Le compte du poste n'est pas connu d'ici : à rapprocher de cette liste.
Fichiers : `components/layout/Header.jsx`, `styles/deploy/02-coquille.css` (propriétaire : deploy). Aucune tâche écrite : au poste de décider.
