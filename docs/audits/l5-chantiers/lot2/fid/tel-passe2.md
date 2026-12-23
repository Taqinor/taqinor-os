# Lot 2 — fidélité téléphone, seconde passe (lane fid-tel-2)

Branche `lane/l5ch2-fid-tel-2`. Un commit par écran. Format : écart du verdict → changé (`fichier::symbole`) / laissé et pourquoi.
Contrôles : `npx vitest run src/features/installations src/pages/interventions src/pages/installations/InterventionPublicPages.test.jsx` → 35 fichiers, 352 tests verts ; `npx eslint` sur les fichiers touchés : aucun message.

## Ma journée (TelJournee) — d083ebeeb8

- Le nom de l'arrêt ouvrait la feuille du bureau → changé : il ouvre « Sur le toit » de cet arrêt, `/ma-journee/sur-le-toit/:id` (D-CHL5-19) (`frontend/src/pages/interventions/MaJourneePage.jsx::ChantierEnCours` prop `onToit`, `MaJourneePage::versLeToit`). La fiche complète de l'arrêt reste ouverte par « Photo rapide », dans le pli ; les tests qui ouvraient la fiche par le nom passent désormais par là (`ouvrirFiche` dans les trois fichiers de test).
- La ligne « Check-list » était inerte → changé : elle ouvre la check-list du chantier en feuille sur place, cochable, avec les mêmes opérations hors ligne (`MaJourneePage::ouvrirLigne`, `VoletSurPlace` « Check-list » + `ChantierChecklist`). Sans chantier rattaché, la feuille le dit.
- « Photos du jour » menait à l'étape Sécurité sans montrer les photos → changé : la feuille « Photos du jour » s'ouvre sur place avec les photos du chantier (`VoletSurPlace` « Photos du jour » + `PhotosPanel`).
- « À charger demain » affichait toute la nomenclature → changé : un résumé d'une ligne, les deux premières lignes servies puis « et N autres » (`MaJourneePage.jsx::resumeCharge`, `67-ma-journee.css` `.ch-journee__charge` nowrap). « Voir la liste » vers `/chantiers/materiel` n'a pas changé (testé).
- La puce « Suivi actif » décalait la carte de 30 px → changé : elle passe sous « Il me manque du matériel » et reste visible (figé 14).
- « Il me manque » était caché sous le doré → réglé en conséquence : la puce et le résumé d'une ligne font remonter le bouton. Non mesuré sur un vrai téléphone dans cette lane.
- Le pli « Carte et liste » contient une seconde page → laissé. Il porte la carte, les autres arrêts, la météo, « Photo rapide » et « Mes positions du jour » (droit d'accès, loi 09-08). Tout cela est testé, et le retirer enlèverait des fonctions.
- « Appeler le client » est absent quand le téléphone du site est vide → laissé. Aucun téléphone client n'est servi sur les arrêts (`serializers.py` ne sert que `contact_site_telephone`), donc il n'y a rien à afficher.

## Sur le toit (TelIntervention) — 49a67bf634

- Les cases de sécurité et de check-list faisaient 18 × 44 px et se lisaient comme des barres vides → changé : carré de 48 × 48, bordure de 2 px (navy à 30 % par `color-mix`), rayon de 12 px, coche de 24 px, libellé 15 px / 600 (`68-sur-le-toit.css`, règles `fid-tel-2` sur `.ch-toit__courante`, `.ch-volet` et `.ch-toit__case`).
- « Signer les consignes » et « Ajouter le relevé » étaient en 12 px → changé : 48 px, 15 px / 600 dans l'étape en cours et dans les feuilles (`68-sur-le-toit.css`, et `.ch-journee__series button` dans `67-ma-journee.css`).
- Ces changements sont du CSS seul. ATST53 interdit un test qui lit une feuille, et le rendu jsdom ne calcule pas les tailles : aucun test ne les prouve. À vérifier sur la capture réelle.

## Fin de journée (TelPhotos) — 92e2b9cb52

- La check-list apparaissait deux fois, dont une avec un rond vide → changé : seule « Check-list du jour » reste, comme sur la maquette (`terrain/FinDeJournee.jsx`, ligne « Check-list du chantier » retirée ; test dans `FinDeJournee.test.jsx`).
- Le cadre faisait 354 px au lieu de 390 → changé : `width: 100%; box-sizing: border-box` sur `.chantiers-v2.ch-fin` (`69-fin-de-journee.css`). Dans un parent flex, `margin: auto` rétrécissait le cadre à son contenu. Non vérifié sur capture.
- Panneaux posés, heure de départ et durée ne sont pas servis → laissés (clés non servies).

## Suivi du client (TelClient) — 11162a004d

- Aucune heure n'était affichée alors que la fenêtre 09:00-10:00 est servie à la racine → changé : la page publique passe `date_prevue`, `fenetre_debut` et `fenetre_fin` de la racine, et la carte du haut dit « Arrivée prévue mercredi 23 décembre, entre 9 h et 10 h. » quand la pose ne sert pas sa fenêtre (`client/SuiviClient.jsx::ligneFenetre`, `pages/installations/InterventionSuiviPublicPage.jsx`). Aucun changement serveur.
- Le conseiller s'affichait « Responsable », un rôle au lieu d'un prénom → changé : un rôle servi comme prénom est écarté et le pied dit « votre installateur » (`SuiviClient.jsx::estPrenom`). La source serveur de ce prénom n'a pas été modifiée (hors périmètre).
- Le vide de 300 px → laissé. Il est la place des nouvelles et photos (ACHT1903, GATED) et des garanties (non servies) ; le pied reste collé en bas.
- La civilité n'est pas servie → laissée (« Bonjour » seul).
