# TelJournee (Ma journée) — tour 1 : PROCHE (lot 2 : PROCHE)

Pile chl5, commit 3d90cf6e44, `rev_technicien`, 390×844 tactile, horloge figée au jeudi 24/12/2026 10:30 Africa/Casablanca. Captures : `preuve-1/TelJournee-*.png`.

## Conditions de l'essai, à lire avant le verdict
- **Accord GPS simulé.** Le serveur rend `a_accepter` : le premier écran réel de ce compte est la page des conditions (`-consentement.png`). L'accepter n'est pas dans les écritures permises. J'ai modifié cette seule réponse dans mon navigateur (et `gps_consentement` des arrêts). Rien n'a été enregistré ; tout le reste vient du serveur réel.
- **Écritures réelles** : le point « Coffret DC » du chantier 73 coché puis décoché, trois fois. État final relu : 6 cochés, 5 restants, comme au départ.
- **Hors réseau** : réseau coupé dans le navigateur, puis navigateur fermé sans reconnexion. Rien n'est parti.
- **Deux captures `-SIMULE-*`** : tournée modifiée dans le navigateur (Usine finie, ou Usine retirée). Elles prouvent la logique de l'écran, pas le serveur.

## Écarts
| n° | type | mesure (réel / maquette) | où |
|---|---|---|---|
| 1 | a | État « 3 à envoyer » joint en cochant 3 points sans réseau. Le bandeau « Hors ligne » (52 px, absent de la maquette) pousse tout vers le bas. « Il me manque du matériel » est à y 702–750 et le bouton doré commence à 716 : il est presque tout caché, il faut défiler (840 px pour 792). Le nom devient « Bonjour Ha… ». La pastille dit « 3 à envoyer · hors ligne » (maquette « 3 à envoyer »). | tout l'écran, `-geste-hors-reseau.png` |
| 2 | a | « Suivi actif · Pourquoi ? » ajouté à droite du titre. « Pourquoi ? » : jaune sur fond crème, contraste 1,71, 13 px. | Ensuite |
| 3 | a | « Demain vendredi 25 · Usine Atlas…, jour 3 » : nom coupé. Maquette « Usine Atlas, jour 3 », entier. | Ensuite |
| 4 | a | « Check-list · 6 cochés aujourd'hui » / « Check-list du jour ». Le 6 est écrit deux fois sur la même ligne. | carte |
| 5 | a | Le pied n'est pas collé en bas : barre à y 776–840 / 780–844, bande vide de 4 px dessous. Avec une carte plus courte (état simulé), la bande passe à environ 13 px. Bouton doré 712 / 716. | pied |
| 6 | a | Pastille d'envoi 48 px de haut / 44. Icône de « Il me manque » : boîte avec croix / avec point d'exclamation. | haut, bas |
| 7 | c | `demain.heure_depart_depot` = null : la ligne « Départ du dépôt à 07:30 » n'existe pas. | Ensuite |
| 8 | c | `demain.a_charger` = null : « à renseigner » / « 60 panneaux, 4 rails ». « Voir la liste » ouvre Matériel, qui dit aussi « liste à préparer ». | Ensuite |
| 9 | b | 6 photos, 96 sur 222, « Tout est envoyé » au repos, date, client de demain. | données |

Conformes (écart de 0 à 3 px) : en-tête, carte bleue (y 72, 213 px / 212), boutons 48 px, les trois lignes de 60 px, bloc « Ensuite » (101 px), « Il me manque » (48 px), bouton doré (56 px), barre (64 px), ordre des blocs. Au repos, tout tient sans défiler.

## Points demandés
| point | résultat |
|---|---|
| Heure d'arrivée | **ok.** Serveur `2026-12-24T08:12:00Z` ; « 08:12 » sur Ma journée, sur Sur le toit et dans la fiche (Trajet ; départ 07:30). Le fuseau du navigateur aurait donné 09:12. |
| Liste des arrêts du jour | **complète, mais cachée.** Le serveur sert 2 arrêts (Usine Atlas Plast « Sur site », Omar Tazi « À préparer »). Les deux sont dans Plus → « Carte et liste du jour ». Le premier écran ne dit pas qu'un second arrêt existe : « Ensuite » saute à demain. Voir G1. |
| Commencer / Continuer | **ok.** Réel : Usine sur site → « Maintenant » et « Continuer le chantier ». Simulé : Usine finie ou retirée → Omar Tazi, « Prochaine intervention » et « Commencer le chantier ». |
| Aucun montant | **ok** sur l'écran et sur les feuilles et pages ouvertes depuis lui (recherche DH, MAD, €). |

## Sort des écarts du lot 2
| écart | sort |
|---|---|
| 1 débordement, « Il me manque » sous le doré, pli « Carte et liste » | **partiel** : réglé au repos ; revient hors réseau (écart 1). Le pli a quitté le premier écran. |
| 2 libellé de la carte sur 2 lignes | **réglé** (une ligne ; texte encore différent, écart 4) |
| 3 ligne « Check-list » sur 2 lignes | **réglé** |
| 4 « Demain » sur 2 lignes | **réglé** (une ligne, au prix du nom coupé, écart 3) |
| 5 « Continuer » sur une journée finie | **réglé en simulé** : l'arrêt suivant prend la place, avec « Usine Atlas Plast : journée terminée ». Réel non vérifié : je ne devais pas terminer la journée. |
| 6 « À charger » sans lien, pas de 07:30 | **partiel** : lien présent ; les deux clés restent nulles |
| 7 pas de « Appeler le client » | **réglé** (lien `tel:` présent, non composé) |

## Défauts de geste
- **G1 (moyen). Le second arrêt du jour est invisible.** Le technicien voit Usine Atlas, puis demain. Rien n'annonce Omar Tazi à Casablanca aujourd'hui, ni nombre ni ligne. Attendu : une mention sur le premier écran. La maquette n'en montre pas : à trancher avec Reda. `-reel.png`, `-geste-liste-du-jour-bas.png`.
- **G2 (important). Sans réseau, la check-list ne s'ouvre pas.** « Checklist indisponible — réessayer », sous la phrase « c'est gardé sur le téléphone, même sans réseau ». Vu deux fois, y compris après l'avoir ouverte avec réseau juste avant. Le technicien ne peut plus revoir ni cocher ses points. `-geste-hors-reseau-rouverte.png`.
- **G3 (moyen). Sans réseau, les compteurs ne bougent pas.** Trois points cochés, « 3 à envoyer », mais l'écran dit toujours « 6 / 11 » et « 5 points restants ». Vu deux fois. Avec réseau, le compteur passe bien à 7 / 11 et 4 restants. `-geste-hors-reseau.png`.
- **G4 (moyen). « Photos du jour : 6 prises », et la feuille n'en montre aucune.** Les emplacements disent « Aucune photo. » Le serveur rend les 6 photos dans `sans_creneau`, que la feuille n'affiche pas ; elle propose seulement « Voir aussi les photos du chantier ». L'absence d'emplacement vient du semis ; ne pas les montrer vient de l'écran. `-geste-photos.png`.
- **G5 (mineur).** Toucher « Tout est envoyé » ne produit rien de visible. `-geste-envoi.png`.

0 réponse 4xx/5xx sur tous les gestes. Les seules erreurs de console viennent de mes blocages (fond de carte externe) et de la coupure du réseau.

## À vérifier
- Itinéraire de l'Usine : Google Maps reçoit seulement « Mohammedia » (pas de coordonnées dans le semis). Le chauffeur n'a que la ville.
- Départ des points gardés au retour du réseau : non joué.
- Une photo prise par « Photo rapide » tombe-t-elle aussi hors emplacement (G4) ? Non joué.
- Envoi réel de « Il me manque du matériel » : feuille ouverte (chantier et intervention préremplis), non envoyée.

## Captures à ne pas prendre pour des preuves
`-geste-ECHEC-usine-*.png` : échecs de mon script, pas de l'écran. La fiche Omar Tazi, laissée ouverte, se rouvre au rechargement et couvrait « Plus ». Dans une page neuve, « Plus » et la fiche Usine marchent.
