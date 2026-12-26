# Relecture : planche TelCharger (`/stock/charger?chantier=41`, téléphone 390 × 844)

**Verdict : PROCHE.** Avec les données à la forme du contrat, blocs et textes tombent à 2 px près. Restent des rayons, une graisse et
une rangée de série coupée sur petit écran. **À ne pas livrer en l'état : le défaut 1 charge deux fois la camionnette.**

`capturer.mjs TelCharger` : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides, 1 doré.
`vitest` ChargerTelephone + RendreTelephone : 10 tests passés sur 10 ; aucun ne couvre les défauts ci-dessous.

## Écarts à la planche

| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Scanner le numéro, Sans scanner, Scanner un article, Chercher par nom | rayon 14 px | 12 px | 14 px |
| Phrase du pied « 2 restent à charger… » | graisse 700, 246 px de large | 600, 244,9 px | 700 |
| Rangée de série à 360 px | dans l'écran | « Sans scanner » finit à 364 | boutons souples (`min-width: 0`), aujourd'hui 180 + 118 px fixes dans `85-charger-telephone-l5.css` |
| Rangée « Série à compléter » | dans l'écran | « Sans scanner » finit à 412, à 390 comme à 360 de large : coupé de 22 et 52 px, la liste défile de côté | même correction |

**Le banc fausse la capture** (ce n'est pas l'écran) : `banc/ecrans/TelCharger.mjs::ligne` sert `unite: p.unite` (un id) alors que
`a_charger.json` sert le code. D'où « 102 1 au dépôt après » et « 60 » sans « m » sur la paire. Servir `unite_stock`.

## Écarts dus au serveur (non comptés)

- « Voir le bon » absent après l'envoi.
- « À ranger : … » (rangement) : non servi par `a_charger`.

## Défauts de code

1. **BLOQUANT : double chargement après une coupure.** `gestestelephone/useGeste.js::cleDe` garde les clés dans un `useRef`, perdu
   quand l'écran se ferme ; rien ne regarde si un geste du même chantier est déjà dans la file.
   - Coupure avant le serveur, écran fermé, rouvert, second appui : deux clés acceptées, 2 chargements, soit 20 panneaux
     pour 10, 16 rails pour 8, 48 crochets pour 24.
   - Même résultat sans fermer l'application : 503, « Revenir à la liste », rouvrir le chantier, appuyer. L'écran affiche
     « 1 à envoyer » et le doré reste actif.
   - L'écran y pousse : la file part à la réouverture (« Tout est envoyé »), mais la liste n'est pas relue. Elle dit encore
     « 3 prêts sur 5 » et « Charger 3 articles » alors que le chargement est fait.
   - Le 409 n'arrête rien tant que le stock libre suffit.
   - Correction : garder la clé dans le brouillon persistant (compte + chantier), éteindre le doré tant qu'un chargement de ce chantier est
     dans la file, relire la liste quand la file se vide.
   - Tient : double appui (1 envoi), coupure après le serveur (1 chargement), 409 puis « quand même » (même clé).
2. **Unité fausse sur un article ajouté.** `gestestelephone/donnees.js::article` lit `p.unite`, un id sur `produits/`, au lieu de
   `uniteDe(p)`. Câble ajouté par la recherche : « 599 2 au dépôt après », « 1 » sans « m ». Même cause que TelRendre.
3. **« 0 au dépôt après » quand il en manque.** Le serveur (`origin/claude/l5-stock-lot1`, `selectors_a_charger.py`) borne
   `reste_au_depot_apres` à 0 et sert `manque` à part ; l'écran ne lit jamais `manque`. Rendu avec 1 coffret demandé, 0 en stock :
   « 0 au dépôt après » au lieu de « il en manque 1 ». Correction : lire `manque`.
4. **409 au retour du réseau : impasse.** Un geste gardé puis refusé en `depassement` n'offre que « Réessayer » et « Abandonner »,
   sans « quand même ». « Réessayer » renvoie le même corps, refusé de nouveau. L'écran dit en même temps « Refusé » et
   « Camionnette chargée · 3 articles, il partira au retour du réseau ».
5. **2,5 onduleurs acceptés.** `Volet.jsx::VoletQuantite` prend les décimales quelle que soit l'unité ; envoyé tel quel (`3x2.5`).
   Correction : entier sauf au mètre.
6. **Chargement en deux fois : la correction restante est perdue.** `useListe.js::vider` efface quantités et séries de toutes les lignes.
   Câble corrigé à 80 mais pas prêt : revenu à 60 après le premier envoi. Ne vider que les lignes parties.
7. **« Continuer sans numéro » ne laisse pas de trace** si un numéro était promis : la ligne reste « Prévu 0412 » au lieu de
   « Série à compléter » (`LigneCharger.jsx::etatSerie`).
8. **Une seule série par ligne**, même pour une quantité de 2.

## Essayé dans le navigateur (serveur simulé)

- Sans `?chantier` : chantiers et réserve d'une équipe pour le magasinier ; chantiers seuls pour le technicien ; refus clair sans le droit.
- Réserve d'une équipe : bon destinataire, bonne camionnette, sans chantier.
- Deux fois : les lignes déjà chargées ne repartent pas (second envoi : onduleur et câble seulement).
- Numéro manquant : n'empêche pas l'envoi ; numéro tapé bien envoyé. Brouillon retrouvé après fermeture.
- 30 lignes à noms longs : doré visible à 390 × 844 (y 708 à 764) et 360 × 640 (504 à 560).
- Sans camionnette : doré éteint jusqu'au choix. « Prêt » refusé : la marque revient en arrière.
- Champs envoyés conformes à `gestes_stock.json`.

**Non vérifié** : le vrai serveur. `gestes/charger/` n'a pas été trouvé dans les routes de `claude/l5-stock-lot1` ; clés et 409 sont ceux de ma simulation, d'après le contrat.
