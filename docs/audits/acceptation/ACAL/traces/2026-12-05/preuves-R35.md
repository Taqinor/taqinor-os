# Preuves R35 (pièces dans C:/dev/taqinor-pile-revue/tmp/preuves/R35/)

Sans montant ni nom de client. Non committé.
Code servi par la pile : dossier `code-555d628df` (nommé par le fichier `code-courant` ; pas de .git dans ce dossier, donc pas de `git log -1` possible).
Aucun devis envoyé, aucune simulation lancée, aucun réglage société écrit.

## ACAL527 — PROUVÉE
- Cas « non relevé » : calepinage 512 (visite sans pente) -> 527_512_tableau.png, 527.out : ligne « Pente — 15° non relevé » ; API releve-visite : `{"mesure":"pente","visite":null,"ecart":null,"motif":"non relevé"}`.
- Cas « aucun écart » : 512 et 511 -> 527_512_bandeau.png, 527_511_bandeau.png, 527_511_tableau.png : bandeau « Aucun écart mesurable avec la visite », role=status, hauteur 44 px ; 511 : pente 15° / 15° / écart 0°, longueur 10 m / 10 m / 0 m, largeur 6 m / 6 m / 0 m.
- Observation (non prouvée comme défaut) : sur 512 le bandeau dit « Aucun écart mesurable » alors que la pente est « non relevé » ; le message peut laisser croire que la pente a été comparée. À juger.

## ACAL578 — PROUVÉE
- Cas 12 tables : calepinage 518, surface sol « Champ au sol 1 — 12 modules », `tables: 12` -> 578_10_surface_sol_12.png, 578.out.
- Nomenclature : Pieux 48 u (12 x 4) -> 578_11_onglet_fixation_12.png (écran, panneau Fixation) = 578_bom_12.json (API bom-fixation) : écran = API.
- Observation : en-têtes de la nomenclature coupés en milieu de mot (« COMP OSANTE », « QUAN TITÉ ») dans le panneau étroit, comme en R34.

## ACAL901 — cas batterie PROUVÉ
- Calepinage 518, onduleur hybride Deye 5 kW mono, batterie déclarée par `POST entree-electrique/` {batterie:{produit, packs:1}} (même chemin que le panneau Batterie de l'atelier).
- Avant batterie : ligne `compatibilite_equipements` = « Compatible » (h4.out).
- Batterie haute tension 16 kWh (produit 1161, fiche sans tension nominale) : API etat `info`, « Non vérifiable », cause « tension nominale inconnue (fiche technique sans « tension nominale (V) ») — complétez la fiche pour trancher » (h4.out). Écran Guidé › Documents › « Prêt à envoyer ? » : ligne « Compatibilité du matériel — Non vérifiable » avec bulle « ? » portant la même cause -> 901_hv_raison.png, 901_hv_ligne_deplie.png, 901b.out.
- Batterie 5 kWh (produit 1072) : « Compatible » (h4.out ; écran 901_ok_ligne.png capturé, ligne repliée donc texte non relu).
- Observations : (1) la ligne « Non vérifiable » est dans le repli « Autres contrôles — 4 bons · 2 pour information », donc invisible par défaut ; (2) la cause ne dit pas si la fiche à compléter est celle de la batterie ou de l'onduleur ; (3) cas « incompatible » NON JOUÉ (il aurait fallu modifier une fiche technique batterie, champ non identifié dans le temps imparti).
- Restauration : batterie remise à null sur 518 (h7.out : `batterie null`).

## ACAL495 — NON JOUÉ
- Le PUT réel de `calepinage/parametres/` écrit la section `zones_types`, c'est-à-dire un réglage société ; la consigne interdisait d'écrire les réglages société (un autre agent peut en tenir). Je ne l'ai pas rejoué. État relevé en lecture seule : `zones_types` = `{}` (h7.out).
- Lu dans le code servi : ReglagesGabaritsObstacle.jsx, ligne polygone en texte seul « contour tracé dans l’atelier », Supprimer présent (`acal495-supprimer-<clé>`), Modifier seulement pour la bande. Rien de vu à l'écran.
- À rejouer avec autorisation d'écrire `zones_types` (sauvegarde `{}` avant, restauration après).

## Objets de test créés
- Leads 1784, 1785, 1786, 1787, 1790, 1792 ; visites 4, 5, 6 ; calepinages 510, 511, 512, 513, 516, 518 ; système de fixation 21.
- 513 et 516 portent des surfaces parasites (l'écran n'a pas de suppression de surface) : abandonnés.

## Restauration
- Système de fixation 21 : DELETE 204 ; liste `{"systemes":[]}` ensuite (h8.out).
- Aucune fiche technique ni réglage société modifié dans R35 (R34 avait déjà restauré les fiches 262/270).
- Batterie 518 : null (h7.out).

## Observations transverses
- Erreurs console 403 (« Failed to load resource ») sur les pages, comme en R34, non analysées.
