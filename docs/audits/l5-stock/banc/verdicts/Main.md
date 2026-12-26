# Main (« Aujourd'hui », bureau) : relecture neuve

Lu sur `a9be214f2b`, capture reprise le 26/12/2026 (port 5301). **Verdict : PROCHE.**
Mise en page fidèle : aucun bloc commun ne bouge de plus de 2 px. Restent des textes de la planche absents. Quatre des cinq ont depuis une forme
servie (`6e725c57c3`, branche `claude/l5-stock-lot1`, publiée 18 s après le commit relu), que l'écran ne lit pas encore.

## Mesures (Playwright des deux côtés, 1440 × 900)
Banc : `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides ; `dores` = 1. Tailles, graisses, couleurs des textes communs : identiques.
Décalages : « Atlas Solaire » 1,5 px ; ses deux lignes, la ligne du comptage et le pied « Aucun chargement… » 2 px plus haut. Dans la tolérance.
Ombre du bouton doré : 0,38 au lieu de 0,36 (invisible ; jeton commun).

## Écarts visibles (donnée du serveur)
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Électro Casa, Atlas Solaire | « · livre en 2 jours » (x 1043, 14 px/400), « · livre en 5 jours » | absent | lire `fournisseurs[].delai_jours`, omettre si null |
| À rendre, titre | « À rendre : Équipe Hamza, Usine Atlas Plast » | « À rendre : Camionnette Hamza, … » | lire `a_rendre[].equipe` |
| À rendre, phrase | « encore dans sa camionnette. Omar s'en occupe. » | « encore dans la camionnette. » | « sa » si l'équipe est servie ; Omar : non servi |
| Riad Fassi, phrase | 2 lignes, « Pas encore commandé. Commandé aujourd'hui, il arrive au plus tôt mercredi 30, le jour de la pose. » (titre y 703) | 1 ligne, « Mercredi 30, Équipe Karim. » (titre 9,5 px plus bas, par centrage) | lire `manque[].commande` et `au_plus_tot` |
| À vérifier, ligne 2 | « Demande de l'Équipe Youssef », 456 × 68 à y 774 | absente, vide à la place | lire `demandes[]` ; la rendre seulement avec un geste réel |
| Livraison d'Atlas Solaire | « Omar reçoit. » | absent | non servi |

## Défauts de code
1. **BLOQUANT avec la forme à jour. `aujourdhui/textes.js::manques`, `Urgences.jsx::uneLigne`** lisent `manque[].designation` ; la forme à jour sert `manque[].nom`.
   Tout manque est filtré. Rendu avec l'échantillon de `6e725c57c3` : « Charger pour Riad Fassi, Fès | Pose mercredi 30, Équipe Karim. 6 articles à préparer. »
   avec « Voir le chargement » : le coffret manquant disparaît. Le test ne le voit pas (l'échantillon de la branche a `manque: []`), le banc écrit `designation`.
   Correction : reprendre l'échantillon, lire `nom`, aligner `banc/ecrans/Main.mjs`, tester un manque.
2. **`textes.js::ranger`** : un chantier posé AUJOURD'HUI ou HIER avec un manque, ou déjà chargé, tombe sous « Demain et après »
   (rendu : « Lundi 28, Équipe Youssef. » et « Dimanche 27, … » sous ce titre, le lundi 28). Correction : `date <= auj` va dans « Aujourd'hui ».
3. **`textes.js::enMinuscule` / `auPluriel`** : une marque en tête est mise en minuscule et au pluriel, contre le commentaire du code. Rendu :
   « 72 jinkos Tiger Neo 710 Wc, 2 deyes SUN-12K, 1 huawei SUN2000 ». Correction : n'accorder que les premiers mots connus (panneau, onduleur, pompe…).
4. **`Commander.jsx` (`.aj-calme`, `flex: none`, sans limite)** : 12 articles en route à noms longs, à 1180 × 820 : la liste à commander fait 0 px de haut et
   le bouton doré passe sous la carte « À vérifier » (carte 468 px, contenu 528). À 12 noms courts : liste 198 px, rien de caché. Correction : borner la ligne calme.
5. **`Aujourdhui.jsx`** : toutes les sections à `null` sans erreur (compte sans droit) : écran blanc, sans un mot. `a_commander` seul à null : la carte disparaît
   sans la phrase du plan « Vous n'avez pas accès aux commandes. » (A2-ecrans-accueil ; ROUTES-SERVEUR : « dire la phrase du plan »).
6. **`Urgences.jsx::uneLigne`** : manque sans date ni équipe : la phrase vaut « . ». La pastille omet l'unité : « Il en manque 40 » pour 40 m de câble.
7. **`AVerifier.jsx`** : `total` à 3 avec `lignes: []` et aucun comptage : carte au titre seul, ni points ni phrase.
8. **`Commander.jsx`**, « On remonte à deux fois le seuil. » est écrit en dur ; la forme à jour sert `regle_quantite`, qui peut être une quantité visée. La phrase serait alors fausse.

## États rendus
Panne 500 : message et « Réessayer », bon. Section en erreur : bandeau, les autres cartes restent, bon. Vide : bon. 1180 × 820 : les cartes défilent, rien de superposé.
30 chantiers et 30 points : ça défile. À 1180, un « trop reçu » serre son texte sur 5 lignes (lisible). Refus 409 de « Garder » : « Déjà réglé. » sur la ligne, bon.
Aucun prix, aucun chiffre d'exemple en dur ; écriture par `useEnvois`. Test vitest de l'écran : 7 sur 7 ; eslint : vert.

## Non vérifié
Les adresses des gestes existent dans `module.config.jsx`, mais Achats, Réception, Mouvements et Inventaire sont vides (`return null`) sur cette branche :
la prise en compte de `?commande=`, `?geste=charger&chantier=` et `?comptage=` n'est pas vérifiable ici. Vrai serveur non essayé.
