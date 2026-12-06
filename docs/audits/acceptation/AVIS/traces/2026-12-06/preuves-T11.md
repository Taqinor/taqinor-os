# L5 visites — tour 11 : preuves en direct (06/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061) servant `dev-visites-l5-t11@0d42fc3d4b` puis `@de0aeabee` (écran reconstruit ; AVIS340, 342 et 343 rejoués sur les deux).
Rejeu Playwright par l'orchestrateur, téléphone 390×844, compte technicien de revue `rv_t1s` (visites 52 à 55) et `rv_t1b`
(visites 56 à 59). Scripts : `frontend/e2e/l5-k12/*.cjs` de la branche `lane/finale-C`, adaptés dans le scratchpad de la session.

## AVIS340 — appli rouverte sans réseau (Chromium, service worker actif)
- Session connue : appli fermée puis rouverte hors ligne ⇒ `/visites` et `/visites/53` s'ouvrent (Ma journée, visite de
  Fatima Tazi), bandeau « Hors ligne — les changements seront synchronisés au retour de la connexion. », ligne « Sans
  réseau : visite affichée telle que gardée sur ce téléphone. ». Plus d'écran bloquant.
- Appareil sans session connue, hors ligne ⇒ l'écran « Hors ligne — Impossible de joindre le serveur » reste. PASS.

## AVIS342 — un seul message par fait
- Visite rouverte hors ligne : « Hors ligne » 1 fois, « Connexion perdue » 1 fois, « pas à jour » 0 fois.
- Retour terrain tapé hors ligne puis écran Vérifier : « Retour terrain : Enregistré sur l’appareil » 1 fois. PASS.

## AVIS343 — photo prise réseau coupé, moteur WebKit (Playwright 1.61, build Windows)
- Constat d'instrument : avec `context.setOffline(true)`, ce WebKit ne lit plus AUCUN fichier ni blob, même
  `new Blob(['abcd']).arrayBuffer()` (« NotReadableError », mesuré par une sonde sur `/login`, en ligne : 4 octets lus).
  Le « Échec » mesuré à la finale (C1) venait de là : aucune page ne peut lire une photo dans cet état. Ce n'est pas le
  comportement d'un iPhone.
- Coupure rejouée autrement : toutes les requêtes vers le serveur avortées (`internetdisconnected`), `navigator.onLine`
  resté vrai (le cas iOS). Visite 53 : photo choisie ⇒ « Photo 1 : Enregistré sur l’appareil », 0 photo au serveur
  pendant la coupure ; réseau rendu ⇒ « Photo 1 : Envoyé », 1 photo au serveur. Toast « Connexion perdue » 1 fois. PASS.
- Reste dû : le geste sur un vrai iPhone (AVPH1).

## Rejeu sur la dernière version (`de0aeabee`)
- AVIS340 (Chromium) : `/visites` et `/visites/53` rouverts hors ligne, non bloquants ; appareil sans session : écran bloquant gardé. PASS.
- AVIS342 : « Hors ligne » 1, « Connexion perdue » 1, « pas à jour » 0 ; écran Vérifier : « Retour terrain : Enregistré sur l’appareil »
  0 fois à ce rejeu (le retour était déjà parti au serveur), jamais 2. PASS.
- AVIS343 (WebKit, requêtes avortées) : photos au serveur 1 avant, 1 pendant la coupure, 2 après le retour. PASS. Vrai iPhone : non fait (AVPH1).

## AVIS341 — beauté (K8) : NON ATTEINT au seuil demandé (5/6)
Six relecteurs neufs et aveugles (sonnet) sur les captures 390×844 de la pile, en trois passages, contre `recherche.md`.
| Passage | Version jugée | Relecteur A | Relecteur B | Paires en dessous |
|---|---|---|---|---|
| 1 | `0d42fc3d4b` | 5/6 | 4/6 | 3 (viseur) pour les deux, 6 (Vérifier) pour B |
| 2 | viseur plein écran, Vérifier ouvert en haut | 4/6 | 4/6 | 2 (haut de la fiche) et 5 (mesures) pour les deux — libellés des paires 4 et 5 inversés dans la consigne |
| 2 bis | + relevé avant la pré-visite, bouton des mesures en pleine largeur | 5/6 | 4/6 | 2 pour les deux, 5 pour B |
| 3 | `de0aeabee` (liens en pastilles, adresse en ligne) | 4/6 | 4/6 | 2 pour les deux ; 3 pour A ; 4 pour B |
- Seuil du contrat (≥ 4/6 par relecteur) : atteint à chaque passage. Seuil demandé pour ce tour (≥ 5/6) : atteint par 2 relecteurs sur 8 jugements.
- Accord au dernier passage : 4 verdicts sur 6 identiques (paires 1, 5, 6 au niveau ; paire 2 en dessous). Les paires 3 et 4 changent de camp d'un
  relecteur à l'autre : le jugement n'est pas stable à une paire près.
- Constant chez tous : le haut de la fiche de visite (trois compteurs — photos, section, pourcentage —, onglets coupés, deux boutons bas qui
  disent presque la même chose). Autres remarques répétées : pas de nom d'emplacement ni de compteur dans le viseur ; « Supprimer » petit près
  des vignettes ; « Terminer sans qualification » grisé sans motif près du bouton ; pas de « Non applicable » dans les mesures.
- Livré dans ce tour : viseur plein écran (consigne en haut, déclencheur en bas, « Suivante : … » après la prise), mesures en segments avec
  unités, Vérifier ouvert sur son titre avec une seule boîte des manques, relevé avant la pré-visite, état « Il manque des éléments » lisible.
- AVIS341 reste ouverte.
