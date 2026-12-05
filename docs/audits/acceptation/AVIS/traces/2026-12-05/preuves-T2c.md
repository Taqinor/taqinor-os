# Preuves en direct — tour 2 du L5 visites, rejeu final (05/12/2026)

Pile locale privée, code `dev-visites-l5-t1@1c71deff1`, comptes `rv_t1acc` et `rv_b1acc` remis à neuf. Captures : `logs/nightly-qa/playwright/t2c-*.png` (hors dépôt).

- **AVIS326** — PASS. visite agricole 106 terminée : écran de fin AVANT rechargement — 0 `input[type=file]`, 0 « Choisir une photo », 0 champ actif ; statut « Terminée — à revoir ».
- **AVIS327** — PASS. valeur tapée sans sortir du champ puis lien « Ma journée » : dialogue « Mesures non enregistrées — Rester / Quitter quand même », l'URL reste `/visites/105` ; (10 / 6 / 20 relus après rechargement : rejeu T2b).
- **AVIS328** — PASS. 5 CV tapé puis « Non » : champs de pompe retirés ; PATCH `{pompe_presente:false, pompe_actuelle_cv:null,…}` une fois ; Vérifier sans « 5 CV », avec « Une pompe est-elle déjà installée ? : Non » ; Oui/Non n'envoie rien tant que le focus reste dans le groupe.
- **AVIS329** — PASS. PDF de la visite 106 lu par pymupdf : 1 page, 6 images 159×119 pt sur 2 rangées de 3 (y 201 et 335), légendes « Tête de forage — 05/12/2026 17:05 ».
- **AVIS331** — PASS. liste refondue : « lundi 7 décembre · 15:00–16:00 · Youssef Technicien », « 0/20 points », « Complète » une fois terminée, recherche « Rabat » / « Leila » = 4 lignes ; annulées repliées : mesuré au 1er passage (« Annulées (3) »).
- **AVIS333** — PASS. colonne mesurée 640 px ; Type et Technicien même contrôle 606×48 ; durée pré-remplie 60 ; « Leila » et « Rabat » trouvent ; visite 110 créée (09/12 10:30–11:30) et retrouvée dans la liste.
- **AVIS334** — PASS. fiche lead 2459, section Visite technique : la ligne est un lien `<a>` vers `/visites/110`, 64 px ; avertissement en `text-warning-text` (5,04:1 au 1er passage).
- **AVIS335** — PASS. modale « Benali » depuis `/crm` : 0 élément débordant ; « Ouvrir » 48 px dans la modale, mène à `/visites/68`.
- **AVIS338** — PASS. pastille ambre « Terminée — à revoir » : texte rgb(133,90,10) sur fond composé ≈ rgb(247,237,219) = 5,22:1 (4,95:1 sur fond de page) ; recherche sombre, avatar, fil d'Ariane, `/carte` : mesurés au 1er passage.

Re-prouvés : AVIS56 (« Prévenir le client » 48 px ouvre le dialogue), AVIS59 (« Visites du samedi 5 décembre »), AVIS323 (épinglée 56 px, autres 48 px, « Prévue » en texte, un seul Itinéraire, « 0/20 points »), AVIS332 (jour courant `aria-current=date`, 16 « Déplacer » 48×48).

Écarts mineurs vus, non corrigés : le dialogue « Prévenir le client » dit « Aucun numéro WhatsApp exploitable » alors que la carte offre un lien wa.me ; la vue Semaine de Ma journée montre « Prévue » pour une visite « En route » et un « · » orphelin ; la liste du bureau dit « Brouillon » là où le technicien lit « Prévue » ; titre « Planning de la semaine du 2026-11-30 » en ISO.
