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

# Relecture 2 (contre-vérification, œil neuf)

Lu sur `3adc067b6d`, port 5321, 26/12/2026. **Verdict : FIDÈLE.** Seuls restent « Omar reçoit. » et « Omar s'en occupe. », non servis.

## Mesures (Playwright des deux côtés, 1440 × 900)
Capture reprise : identique à celle du dépôt. `deborde`, `petits`, `basses`, `erreurs`, `nonServies` vides ; `dores` = 1.
Blocs : 62 de chaque côté, aucun à plus de 2 px. Seul décalage : les lignes et le pied de « À vérifier », 2 px plus haut (774 → 772, 852 → 850).
Textes des cartes, mot à mot : deux phrases diffèrent, celles d'Omar. Tailles, graisses et couleurs égales.
Les cinq textes absents au verdict 1 et servis depuis (délais, équipe, « sa camionnette », Riad Fassi sur 2 lignes, demande) sont là, à leur place.

## Les huit défauts du verdict 1, rejoués
| N° | Verdict | Rendu |
|---|---|---|
| 1 manque perdu | ok | `nom` lu ; « Riad Fassi, Fès : il manque 1 coffret AC ». Échantillon identique à `origin/claude/l5-stock-lot1` ; un test couvre le manque |
| 2 rangement | ok | posé le 28 avec manque, posé le 27 chargé : sous « Aujourd'hui » |
| 3 marques | ok | « 72 × Jinko Tiger Neo 710 Wc, 2 × Deye SUN-12K, 1 × Huawei SUN2000 » |
| 4 ligne calme | ok | 1180 × 820, 12 en route à noms longs : ligne 68 px (elle défile), liste 232 px, bouton doré entier (y 468 à 516), carte 468/468 |
| 5 sections `null` | ok | tout à null : « Ce compte n'a pas accès au stock du jour. » ; `a_commander` seul : « Vous n'avez pas accès aux commandes. » |
| 6 phrase « . », unité | ok | sans date ni équipe : aucune phrase ; « Il en manque 40 m » |
| 7 `total` 3, `lignes` [] | ok | « 3 points à vérifier. » |
| 8 règle en dur | ok | règles mêlées : la phrase de tête part, chaque article écrit sa `regle_quantite` |

## États rendus
1180 × 820, noms longs, 12 articles à commander et 12 en route : les cartes défilent, bouton doré visible ; une superposition (A). Panne 500 : message et « Réessayer ».
Section en erreur : bandeau, les autres cartes restent. 30 chantiers : ça défile. Vitest de l'écran : 10 sur 10 ; eslint de `ecrans/` : vert.

## Défauts neufs (hors planche, aucun bloquant)
A. **`76-aujourdhui-l5.css`, `.aj-commander h3 { height: 28px }`** : à 1180, un fournisseur au nom long (« Atlas Solaire Équipements du Maroc SARL », 39 lettres) passe sur 2 lignes
   dans 28 px (contenu 32) : le filet traverse la 2e ligne, qui touche l'article. Rien à 1440 avec ce nom, ni à 1180 avec 31 lettres. Correction : `min-height: 28px`, `flex: none` et `white-space: nowrap` sur le délai.
B. **`AVerifier.jsx::Demande`** : une demande en texte libre (`deja_compris: null`, cas écrit dans l'échantillon), rendue ici avec `articles: []` (forme supposée), disparaît sans un mot.
   De même, `demandes` servi avec `a_verifier` et `comptages` à null : la carte entière disparaît. Correction : montrer la ligne (équipe, chantier) et compter `demandes` dans la condition de la carte.
C. **`AVerifier.jsx::Demande`** : l'unité manque : « 40 m de câble… Déjà compris dans les 500 à commander. » Correction : `quantite(propose, uniteDe(article))`.
D. **`textes.js::suiteManque`** : quand l'article arrive APRÈS la pose, la phrase ne dit plus la date de pose ni l'équipe. Rendu pour une pose le mercredi 30 : « Commandé aujourd'hui, il arrive
   au plus tôt samedi 2 janvier. » Le retard ne se voit pas. Correction : ajouter « , après la pose du mercredi 30 ».

## Non vérifié
Vrai serveur : sur `lot1`, `deja_compris`, `au_plus_tot` et `regle_quantite` n'existent encore que dans l'échantillon, pas dans le code Python. Arrivée des gestes sur Achats, Mouvements, Inventaire : écrans non repris ici.
