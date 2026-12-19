# Lot E — carte des rejeux (écrans v2, téléphone, tablette) — ACAL1841

Compte : le compte de revue de la société d'essai (celui des calepinages 2004, 2013 et 2030 de la ligne 1915 du plan) ;
il se passe par les variables `COMPTE` et `MOT_DE_PASSE` du socle, jamais écrit ici. Aucune pile n'a été disponible à
l'écriture : AUCUN script n'a été exécuté, seulement `node --check` et `eslint`. Les repères marqués « repère incertain » sont à
confirmer au premier passage.

## Scripts, dans l'ordre de lancement conseillé

| # | script | navigateur | taille | dossiers (variable, défaut) | durée | écrit ? |
|---|--------|-----------|--------|------------------------------|-------|---------|
| 1 | `lotE-cible-estimee.mjs` | chromium | bureau 1440×900 | `CALEPINAGE_CIBLE_ESTIMEE` 2042 ; `CALEPINAGE_REFUS_INDUSTRIEL` 1997 | 1 min | non |
| 2 | `lotE-resultats-lent.mjs` | chromium | bureau | `CALEPINAGE_COMPLET` 2013 | 1 min | non (réseau retardé côté page) |
| 3 | `lotE-liste-reglages-client.mjs` | chromium | bureau | `CALEPINAGE_COMPLET` 2013 ; `CALEPINAGE_INCOMPLET` 2004 | 3 min | non |
| 4 | `lotE-atelier-bureau.mjs` | chromium | bureau | `CALEPINAGE_ATELIER` 2004 ; `CALEPINAGE_COMPLET` 2013 ; `CALEPINAGE_INCOMPLET` 2004 | 5 min | non (mode Expert et carte d'accès solaire locaux, remis ensuite) |
| 5 | `lotE-atelier-themes.mjs` | chromium | bureau, thème clair puis sombre | `CALEPINAGE_ATELIER` 2004 | 4 min | non (thème remis à clair en fin de script) |
| 6 | `lotE-tablette.mjs` | webkit | 1180×820 tactile | `CALEPINAGE_TABLETTE` 2004 | 1 min | non |
| 7 | `lotE-telephone.mjs` | webkit | 390×844 et 390×664 tactile | `CALEPINAGE_RELEVE` 2004 | 4 min | OUI, en dernier : ACAL1814 (relevé et orientation 160° du pan) et ACAL1816 (profil d'horizon plat). `SANS_ECRITURE=1` les saute. |

`lotE-outils.mjs` n'est pas un script : mesures de boîtes, débordement, thème, planche (utilitaires locaux, car le socle n'en a pas).
Durée d'un passage complet : environ 20 minutes (7 scripts, 65 appels de preuve dont 14 planches de 2 preuves chacune, 14 captures de planches).

Gestes manuels entre les lancements :
- Aucun réglage de société n'est modifié ni lu comme condition (le socle coupe les écritures vers les paramètres).
- Avant le script 7, ne rien faire ; il vaut mieux le lancer d'abord avec `SANS_ECRITURE=1` (lectures et refus), puis une seconde fois sans
  pour les deux gestes qui enregistrent.
- Après le script 7 : il déclare deux brouillons sur le calepinage 2004 (relevé, profil d'horizon). À retirer à la main ou à
  laisser tels quels pour l'état de revue ; l'orientation 160° du pan est restée écrite (`saisie`).
- 2013 et 2030 : les rôles ne sont pas écrits dans le plan. 2013 est pris pour « calepinage simulé complet » : à confirmer, sinon
  passer `CALEPINAGE_COMPLET` ou `CALEPINAGE_ATELIER`.
- Le thème sombre, le mode Expert et la carte d'accès solaire sont des états du navigateur : le script les remet, un contexte neuf suffit au besoin.

## Tâches rejouées

Statut : « automatisée » (verdict lu et écrit par le script, avec le texte ou la mesure lus), « capture à juger » (le script
prend la capture, un relecteur juge), « écartée (rejouée deux fois : <enregistrement>) », « non automatisable : <raison> ».

| tâche | script | clause rejouée | dossier (défaut ou forme) | statut |
|-------|--------|----------------|---------------------------|--------|
| ACAL1800 | atelier-bureau, atelier-themes | jetons `--cal-*` lus (clair puis sombre) | 2004 | automatisée (jetons sombres : lus, à comparer par le relecteur) |
| ACAL1801 | atelier-bureau | bandeau, rail, panneau, carte, opacité, papier des Résultats et Documents | 2004, 2013 | automatisée (repère incertain : élément porteur du papier) |
| ACAL1802 | atelier-bureau, atelier-themes | tuile active, bouton devis, un seul aplat or ; sombre : au plus un aplat | 2004 | automatisée |
| ACAL1803 | atelier-bureau | cinq traits, « Étape n sur 5 », titre, bouton du pied, en-tête masqué sur Résultats | 2004 | automatisée |
| ACAL1805 | cible-estimee | pastille « Besoin d'après la facture … kWc » ; refus industriel (phrase et lien) | 2042 ; 1997 | automatisée (gain de 52 px de la carte non mesuré) |
| ACAL1808 | — | — | — | écartée (rejouée deux fois : 2026-12-19-f7ada9ab0) |
| ACAL1811 | telephone | « Voir en 3D » vers la vue client, « Retour au relevé » revient | 2004 | automatisée |
| ACAL1812 | telephone | refus de la précision de boussole, message en entier au-dessus du pied, focus, pente 22° gardée | 2004 | automatisée pour le refus (boussole simulée par événements ; repère incertain) ; branche « Relevé enregistré » : non automatisable : le message disparaît avec la navigation dans le même rendu |
| ACAL1814 | telephone | orientation 160° tapée, « Terminer » sans précision, relue « Sud-sud-est · saisie à la main » | 2004 (un pan dessiné) | automatisée (écrit : dernier geste, `SANS_ECRITURE=1` le saute) |
| ACAL1816 | telephone | Horizon lointain : profil enregistré, « Enregistré à hh:mm », aucun brouillon proposé | 2004 | automatisée par substitution (10 points tapés, le capteur n'existe pas hors téléphone ; repère incertain : panneau et proposition de brouillon) ; la saisie par visées au capteur : non automatisable : pas de capteur |
| ACAL1817 | tablette, telephone | deux colonnes à 1180 ; barre du bas pleine largeur ; colonne unique à 390 | 2004 | automatisée |
| ACAL1818 | telephone | zone de toucher du curseur d'heure ≥ 44 px (vue client et étape Panneaux) | 2004 | automatisée |
| ACAL1819 | telephone | liste à 390×664 : première carte au-dessus du pli, « + » 44×44, recherche et « Filtres » sur une rangée, puces repliées | liste de plusieurs dizaines de calepinages | automatisée (repère incertain : puces d'état) |
| ACAL1821 | atelier-bureau | carte d'accès solaire : année puis décembre, note sans vert/rouge, deux bornes | 2004 | automatisée (repère incertain : onglet hôte en Expert) |
| ACAL1822 | resultats-lent | squelette `role=status` puis résultat, mêmes boîtes à 24 px près, réseau retardé de 5 s côté page | 2013 | automatisée |
| ACAL1823 | atelier-themes | champs des onglets Relevé, Pertes, Pose réelle, Course du soleil, Horizon, Pente et réglages Allées, clair et sombre | 2004 | automatisée (repère incertain : noms d'onglets) |
| ACAL1825 | liste-reglages-client | page Liste : papier, carte, bouton, puces ≥ 44 px, pas de « Ctrl K », clair et sombre | 2013 | automatisée |
| ACAL1826 | liste-reglages-client | Démarrage rapide : carte, pied, bouton, en-tête, fil d'Ariane, pastille publiée non mesurée | aucune (page de réglages, lecture) | automatisée |
| ACAL1832 | atelier-bureau | Résultats : héros, chiffre 58 px, 12 mini-barres, trois cartes, « Mois par mois » | 2013 | automatisée (repère incertain : boîte du chiffre du héros) |
| ACAL1840 | liste-reglages-client | chiffres de kWh distincts sur la vue client d'un résultat incomplet ; libellé de la tuile | 2004 (résultat incomplet) | capture à juger (la réponse D-ACAL-88 n'est pas connue) |
| ACAL1841 | atelier-bureau, atelier-themes, liste-reglages-client, telephone, tablette | 14 planches : Main, Panneaux, Electrique, Schema, Resultats, ResultatsIncomplet, Documents, ToitSombre, Liste, DemarrageRapide, Presentation, Tablette, Telephone, TelephoneClient (capture `planche-<nom>` ; débordement horizontal mesuré en plus) | 2004, 2013 | capture à juger |

## Repères incertains (à confirmer au premier passage)

- Élément qui porte le fond papier sur Résultats et Documents (ACAL1801) ; boîte du chiffre du héros et de la carte « Mois par mois » (ACAL1832).
- Onglet qui héberge la carte d'accès solaire en mode Expert (ACAL1821) ; noms d'onglets « Avancé › Pose réelle » et réglage Allées (ACAL1823).
- Boussole simulée dans WebKit (ACAL1812, ACAL1814) : le script crée `DeviceOrientationEvent` s'il manque et émet des événements ; en cas d'échec le verdict est NON_PROUVE avec la note, jamais PASS.
- Panneau Horizon à 390 px et proposition de brouillon (ACAL1816) ; « pointer: coarse » : le socle ne pose que `hasTouch`, pas `isMobile`.
- `.cliste-action` : 44 px lus, le plan dit 46 px sur la liste de bureau (le script écrit la valeur lue).

## Ce que le socle `_commun.mjs` n'offre pas (contourné dans `lotE-outils.mjs`)

Pas de thème sombre (`colorScheme`) ni de `isMobile`, pas de mesure de boîte, de style calculé ni de débordement ; `dossier` arrête le
processus quand la variable manque et qu'il n'y a pas de défaut ; pas d'option par script pour la langue ou les médias.
