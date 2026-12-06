# L5 visites — tour 11 : preuves en direct (06/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061) servant `dev-visites-l5-t11@0d42fc3d4b` (écran reconstruit).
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
