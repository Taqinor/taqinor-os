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
