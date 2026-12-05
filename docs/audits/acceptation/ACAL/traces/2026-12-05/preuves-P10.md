# Preuves P10 — relevé de visite mobile (pile 5251/8041, WebKit iPhone 13)
Captures et scripts : C:/dev/taqinor-pile-revue/tmp/preuves/P10/ (s*.mjs, s*_*.png)

| id | verdict | clauses vues / texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1812 | PROUVEE (avec réserve) | (1) longueur -5 : élément actif = releve-longueur (y 383-405), message « cote Longueur doit être > 0 (reçu : -5) » ; (2) succès : « Relevé enregistré… » dans releve-message y 520-580, barre à y 580, entièrement visible ; (3) pente « 22° · saisie à la main » avant et après. Réserve : le refus a dû être provoqué par une longueur négative (le cas « sans boussole » ne refuse pas) | s7_releve-longueur.png | - |
| ACAL1817 | PROUVEE | 1180x820 tactile : deux colonnes (carte+photos / mesures), barre basse pleine largeur ; 390 inchangé | s8_tablette.png | - |
| ACAL1319 | PROUVEE partielle | 3 vignettes (drone, oblique, sol) -> catégories de photos existantes côté API ; « Terminer » reste sur /calepinage/234/releve (vérifié à 3 s). NON VU : six vignettes (seules trois existent) ; retour à la fiche | s9_photos.png | écart à signaler : la clause « six vignettes » / « revient à la fiche » n'est pas observée |
| ACAL1974 | DEFAUT partiel | (1) 502 et 401 : photo reste en file, part au retour normal : vu. (2) 400 réel : entrée retirée et dite : vu. Défaut : la vignette « Drone en attente d'envoi » reste affichée après le 400 | s10_0..2, s12_0..2 (s10_2_400.png) | cal « P10-photo » : couper en 400 l'envoi d'une photo, relire la vignette |
| ACAL1949 | PROUVEE (logout : comportemental) | (1) A/B : B n'a rien envoyé, le relevé de A parti une fois, B voit un brouillon local de A (11 m) ; (2) réponse coupée après le serveur : 1 seul relevé en base, en-tête Idempotency-Key présent ; (3) après déconnexion/reconnexion rien n'est rejoué. La file IndexedDB est opaque : purge non lue directement | s13_*, s15_*, s16_* | - |
| ACAL1816 | NON-JOUEE | État avant : en-tête « Enregistré à 02:18 ». Onglet « Horizon lointain » introuvable par les clics (feuille Avancé en Expert : pas d'entrée ; seul un lien masqué « Réglages simulation > Site & imagerie » vers /calepinage/reglages#site). `?onglet=horizon` (écart signalé) ouvre l'atelier en mode Guidé sans champ d'horizon visible. Geste manquant : atteindre Expert > Horizon lointain, saisir 10 visées, Enregistrer le profil | s18_0_horizon.png | - |
| ACAL1836 | NON-JOUEE | Rendu de la maquette Telephone.dc.html et toit 12,4x8,6 non joués ; aucune photo aérienne sur la pile. Manquent : construire le toit par l'interface et comparer v1/v2/réel | - | - |

## Autres observations
- Bannière d'installation PWA : au premier passage sur iPhone elle recouvre la barre basse et intercepte les clics sur « Terminer le relevé » (✕ ne la ferme pas ; contournée par la clé localStorage taqinor-pwa-install-dismissed).
- Refus : le toast « Chaines[0] : … » est du jargon technique et apparaît deux fois.
- Le message de succès dit « non envoyées comme mesures » : formulation obscure.
- Atelier mobile Guidé : écran « Site non localisé » + imagerie indisponible (pile sans fond satellite).

## Objets créés (mes leads, aucun devis envoyé, catalogue et société intacts)
- Lead 1504 / calepinage 234 (relevé longueur 9999 de test, pente et azimut manuels, 3 photos : pollué).
- Lead 1517 / cal 247 (1 photo, 2 relevés) ; lead 1518 / cal 248 (1 relevé) ; lead 1521 / cal 251 (1 relevé).
