# Preuves R3 (ACAL515, 520, 510, 511, 574, 728, 553, 554, 584, 551)

Pile : front 5251, API 8041, anon_admin, Chromium 1440 x 900 clair, mode Expert. Scripts, captures et `.out` : `C:/dev/taqinor-pile-revue/tmp/preuves/R3/` (chaque script cite a son `.out`).
Montage : lead d'essai « Preuve-L9 R3 A » + calepinage 404 = copie du 353 (3 pans, 15 / 0 / 30 modules, module 715 W) ; lead « R3 B » + calepinage 405 (vide, puis document ecrit par `mk2.mjs` : 2 pans de 12,4 x 4,3 m SANS pose, + un arbre pose a l'ecran). Ecritures : seulement dans 404 et 405.

## ACAL515 : DEFAUT (clause 1, a l'ecran ; clause 2 prouvee)
Cal. 405 (2 pans sans pose, 1 arbre), etape Toit, panneau de geometrie : champ `#rp9-site-rotation` 80 x 44 px, bouton `#rp9-site-pivoter` 116 x 44 px (a515d.out).
- (1) saisi 90, clic « Pivoter le site » : statut « Site pivote de 90° — les obstacles gardent leur orientation nord-sud. » ; API apres enregistrement : les deux pans tournes (sommets, azimut 0 -> 90 dans le tableau des pans), l'arbre passe de (33,573086 ; -7,589373) a (33,572803 ; -7,589798) = tourne autour du centre des pans (a515e.out). MAIS la capture a515_6_apres_pivot.png et a515_8_pivot_arbre.png : les pans sont tournes a l'ecran, la pastille verte de l'arbre reste AU MEME ENDROIT de la carte (800,600) ; elle n'apparait a sa vraie place (540,808) qu'apres rechargement (a515_9_rouvert.png). DEFAUT : l'objet d'environnement ne tourne pas a l'ecran. Reproduire : 405, « Poser un arbre », clic carte, saisir 90, « Pivoter le site ». Autre fait : apres le pivot, la Zone 1 passe de 0 a 15 modules (en-tete « 15 panneaux ») sans demande : une pose automatique est declenchee.
- (2) un clic sur ↶ (« Annuler la derniere action », statut « Action annulee. »), enregistre : sommets, azimuts et arbre identiques a l'etat d'avant (`annulerUnSeul: true`, a515d.out ; arbre relu a l'etat d'avant dans a515e `avant`) : PROUVEE.
- Bonus (calepinage 405 avant `mk2`, pans pavés) : statut « Zone 1 : des panneaux sont poses — retirez la pose avant de pivoter le site. », rien ne bouge (a515_4_apres_pivot.png). Le message est dans le statut/toast ; `#rp9-pan-geometry-erreur` reste vide (non vu sous le champ).

## ACAL520 : PROUVEE (nom : « Zone 1 », pas « Pan 1 »)
Cal. 405, Toit, Zone 1 (15 modules) active, carte zoomee une fois. Cadenas `[data-area-lock=area-2]` : « Verrouiller » 80 x 44 px, apres clic « Verrouille », `aria-pressed=true`, 75 x 44 px (a520a.out). Script `a520c.mjs`, sortie `a520c.out`.
- Glisse d'un sommet de la Zone 1 (souris, de (596,522) vers (700,600)) : statut et toast « Zone 1 verrouillé — déverrouillez-le d’abord. », cotes de la liste inchangees (a520_3_glisse_refuse.png).
- Suppression (× de la ligne Zone 1) : meme texte, la ligne reste (a520_4_suppr_refuse.png).
- 3e geste, « Pivoter le pan » (10°) : meme texte sous le champ, en rouge (`#rp9-pan-geometry-erreur`) et statut ; « Appliquer les cotes » : meme refus (a520_5_pivot_refuse.png, lue : texte rouge sous « Pivoter le site »).
- Zone 2 reste modifiable : « Zone 2 pivoté de 10° — ses obstacles ont suivi. » (a520_6_zone2_pivote.png). Deverrouiller (aria-pressed=false) : « Zone 1 pivoté de 10° — ses obstacles ont suivi. ».
- Ecart a la lettre de la clause : le texte porte le nom de l'ecran du pan (« Zone 1 »), pas « Pan 1 » ; apostrophe typographique. Je le tiens pour conforme (le nom cite est celui du pan).

## ACAL510 : PROUVEE (clause 2 vue sur le bouton, pas sur un glisse de module)
Cal. 404, Toit, Zone 1, bloc replie « Pan existant » (a510b.out, a510_1 a a510_4).
- Case cochee : liste et stats « Zone 1 · Existant (annee non saisie) ». Annees « abc », « 2.5 », « 0 » : erreur sous le champ « un nombre entier (ex. 2019) » ; « 3000 » : « au plus 2026 ». 2019 : « Zone 1 · Existant 2019 ».
- Apres enregistrement, l'API porte existant=true, annee 2019 ; reouverture : case cochee, annee 2019 (flag survit).
- Refus : a574b.out, a574_4/5 : sur l'etape Panneaux, `#rp9-layout-toggle` « Deplacer les panneaux » est desactive (disabled=true) ; son title (et le statut) : « Zone 1 : pan existant (deja pose) — ses modules ne se modifient pas ; decochez « Pan existant » pour le modifier ». Aucun glisse de module n'a pu etre tente (le mode glisse est ferme) : le refus est vu sur le bouton, pas sur un panneau.

## ACAL511 : PROUVEE (maquette non comparee)
- Liste des pans : « Zone 1 · Existant 2019 » (a574b.out).
- Etape Panneaux > bouton « Vue 2D — plan » (c'est un bouton, pas un `role=tab`) : plan orthographique, 15 modules du pan existant hachures, texte « Modules deja en place » (a511b.out, a511_2_vue2d.png, lue). La legende est du texte sans pastille de hachure.
- Comparaison a la maquette v2 : NON FAITE (non lue faute de budget) ; la tache 728 note que Panneaux.dc.html n'a pas de plan 2D.

## ACAL574 : DEFAUT (affichage) + a verifier
Cal. 404, Zone 1 existant 2019, 15 modules / 10,73 kWc (a574.out, a574_1 a 3, a574b.out, a574c.out).
- Pivoter le pan (10) : refus nomme, texte rouge « Zone 1 : pan existant (deja pose) — ses modules ne se modifient pas… », liste inchangee (15, 10,73 kWc). PROUVEE.
- Appliquer les cotes (9 x 12,4) : meme refus, liste inchangee. PROUVEE.
- Changer le module (« Module du pan » : 715 -> 710) : meme refus rouge et pose inchangee (45 panneaux au total), MAIS le selecteur affiche « Panneau Canadien Solar 710W » alors que la ligne sous lui dit « Canadien Solar 715W — module de depart » et que rien n'a ete applique (a574_3_repaver.png, lue) : DEFAUT. Reproduction : cal. 404, Toit, Zone 1 existant active, `#rp9-pan-module-select`, choisir un autre module.
- Inclinaison / azimut (re-pavage) : sur l'etape Panneaux, `#rp9-pitch-range` 22 -> 30 et `#rp9-facing-range` 180 -> 150 sont acceptes (valeurs 30 / 150 relues, bouton Enregistrer reapparait) ; le compte reste 45 panneaux ; AUCUN refus propre a ce geste n'a ete vu (la note existante etait deja a l'ecran) : A VERIFIER, ecart probable avec la clause « refuse en nommant le pan » (a574c.out, a574_6_repave.png).
- Deplacer les panneaux : desactive (voir ACAL510). Apparence grise (fond rgb(238,241,248)), motif en title seulement, aucune phrase sous le bouton (c'est l'objet d'ACAL1524, a574b.out).

## ACAL728 : PROUVEE en partie (le classement n'a pas ete discrimine)
- Cal. 404 (aucun acces calcule) : bouton « Trier par ensoleillement », aria-pressed false -> true ; les trois pans portent « · non calculé » (ordre inchange, tous en dernier) ; deuxieme clic : retour a l'etat d'origine (a728.out, a728_1/2).
- Cal. 390 (lecture seule, non enregistre) : apres tri, Zone 1 « · accès solaire 97 % » en tete, Zone 2 « · non calculé » en dernier (a728b.out, a728_3_390.png) : l'acces est en clair et le non-calcule range en dernier. Un seul pan calcule : l'ordre decroissant entre deux pans calcules n'a pas ete vu (aurait demande une simulation). Observation : sur la 404 Zone 2 la ligne dit « — panneaux · non calculé · non calculé » (doublon apres tri).

## ACAL554 : NON JOUEE
Le bouton « Appliquer ces réglages à… » est present sur chaque ligne (3 pans, a728.out) ; le module 550 Wc n'est pas au catalogue (options : 715, 710, 710, defaut 720), pas d'ecriture catalogue permise. Pas clique (ecrase la pose de mon 404 sans pouvoir prouver la clause 550 Wc).

## ACAL584, ACAL553, ACAL551 : NON JOUEES
Placement libre active (`#rp9-layout-mode-free`, a584_6_libre.png) sur la Zone 3 de la 404, mais `#rp9-alignement-select` reste invisible (`isVisible=false`, a584e.out, a553.out) et « Aucun panneau sélectionné » ; je n'ai pas trouve le geste qui l'affiche. Copier/coller entre pans et silhouette rouge de glisse exigent des panneaux libres selectionnes et des glisses au canevas : non tentes (budget). A reprendre avec un pan pose en libre.

## Autres observations
- Un calepinage rouvert sur l'etape Panneaux affiche « Modifications non enregistrees » sans geste de ma part (a584_3.png).
- Statut persistant « Mode pente : pose affleurante… » sur un champ au sol (a584_3.png).
- Erreurs console : deux 403 par chargement (Failed to load resource), sans effet visible.
- Selecteur « Module du pan » desynchronise (voir 574).

## Objets crees
Leads d'essai « Preuve-L9 R3 A » et « R3 B » ; calepinages 404 (copie de 353 ; Zone 1 marquee existant 2019 et enregistree) et 405 (2 pans sans pose + 1 arbre). Aucun autre objet ecrit ; 390 et 273 ouverts en lecture seule.
