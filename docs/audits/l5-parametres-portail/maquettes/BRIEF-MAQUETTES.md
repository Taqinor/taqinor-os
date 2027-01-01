# Brief des maquettes et du tri — campagne L5 six modules (01/01/2027)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Ce que tu produis, pour TON module (celui que ton prompt nomme)
1. **Les maquettes** des écrans qui portent la direction de la synthèse : 4 à 6 écrans, dont au moins 2 au téléphone.
   Sources dans `maquettes/sources/<Module>-<Ecran>.html`. Chaque maquette répond à des exigences de la synthèse et à des
   constats de l'étape 0 : tu les cites.
2. **`maquettes/<module>-NOTES.md`** : par écran, les exigences servies (ids de la synthèse), les constats de l'étape 0
   résolus (ids), ce qui change par rapport à l'écran actuel (capture de l'étape 0 à côté), et le coût visé pour les
   tâches mesurées dans `etape0/<module>/cout.md` (clics et écrans : avant, visé).
3. **`tri/<module>.md`** : le tri des tâches. Une ligne par travail à faire, venue de la synthèse (exigences retenues et
   différenciantes), de l'étape 0 (constats), de l'inventaire et des tâches déjà ouvertes au plan pour ce module (cherche
   ses lignes non cochées dans `docs/plans/` et `docs/ERROR_PLAN.md`). Colonnes : id, travail en une phrase observable,
   source, « fait quand », fichiers probables, taille (S/M/L), classe A à J de `.claude/skills/go-deep/L5.md` § 3, étape 1 (lis-la et
   applique ses définitions mot pour mot ; une tâche déjà ouverte se lit clause par clause contre le code), lot proposé. Termine par : les lots dans l'ordre, ce qui est
   rejeté et pourquoi, et **les décisions à poser au fondateur** (question, options, option conseillée et sa raison,
   maquette qui la montre). Les décisions déjà prises (fichiers `docs/claude-memory/*decisions*`) ne se reposent pas.

## À lire avant d'écrire (dans cet ordre)
`recherche/<module>-SYNTHESE.md`, `etape0/<module>/constats.md` et `cout.md` (regarde 5 ou 6 captures), `etape0/verification-code*.md`,
`inventaire-<module>.md`, `usage-prod.md`. Finition : `sources/_Modele-Stock-Main.html` fait foi, lis-la en entier.
Langage visuel : `docs/audits/l5-calepinage/maquettes-v2/LANGAGE.md`. Les écrans actuels du module (code dans
`frontend/src`) : ta maquette doit pouvoir être construite dans ce produit, pas dans un autre.

## Format des maquettes
- Première ligne `<!-- titre | largeur | hauteur -->` ; ensuite seulement le CONTENU (cadre, polices et fond sont posés par
  `construire.py`). Bureau 1440 x 900, téléphone 390 x 844. Raccourcis `[[i:<icone>:<taille>]]` (liste en tête de
  `construire.py`). N'utilise PAS `[[rail:…]]`, `[[bandeau:…]]` ni `[[onglets:…]]` : ils dessinent le menu du Stock ;
  dessine le cadre de ton module en ligne, sobrement, en reprenant leurs mesures.
- Tout le style en ligne, aucune classe, aucun script, pas d'émoji. Vrais `<button>`, `<a href>`, `<input aria-label>`.
- Aucun texte sous 12 px (13 px au téléphone). Cibles : 40 px et plus au bureau, 48 px au téléphone, action principale
  52 à 56 px. Texte de légende `#656b8c` au plus clair. **Un seul bouton doré par écran**, l'action qui fait avancer.
- Français simple, sans jargon ni sigle, sans tiret long dans une phrase. Une page destinée au client existe aussi en
  arabe : une maquette au moins la montre de droite à gauche (chiffres 0-9, mois marocains).
- Construire et regarder, depuis `docs/audits/l5-parametres-portail/maquettes/` :
  `python construire.py <Nom>` puis
  `NODE_PATH=C:/dev/taqinor-pile-revue/outils-ecran/node_modules node capturer.cjs <Nom>`, puis REGARDE
  `captures/<Nom>.png` (outil Read) et corrige. Sortie attendue : `dehors: []`, `coupe: []`, `petits: []`, `dores: 1`,
  `cibles: []`. Ne modifie ni `construire.py` ni `capturer.cjs` (partagés) ; s'il te manque une icône, dessine-la en ligne.

## Données d'exemple (les mêmes dans toutes les maquettes, inventées)
Jour : **lundi 4 janvier 2027**, 09:10. Société TAQINOR, Casablanca. Directeur : Reda. Commerciale : Salma. Responsable
commercial : Yassine. Techniciens : Hamza, Youssef, Karim. Bureau : Nadia.
Clients : **Villa Bennani, Casablanca** (M. Karim Bennani, 6,96 kWc, devis DEV-202701-0007 de 62 000 DH TTC accepté, acompte
de 18 600 DH reçu, pose mardi 12 janvier) ; **Riad Fassi, Fès** (Mme Leïla Fassi, devis DEV-202701-0011 envoyé le 2 janvier,
deux options : 60 700 DH sans batterie, 68 600 DH avec batterie) ; **Boulangerie Nour, Salé** (16 kWc, facture
FAC-202612-0031 de 41 300 DH, reste 12 390 DH) ; **Villa Chraibi, Rabat** (installée, deux réserves, demande de dépannage
ouverte le 3 janvier). Aucun prix d'achat ni marge sur un écran, jamais.

## Règles
- Tu écris UNIQUEMENT `maquettes/sources/<Module>-*.html`, leurs `.dc.html` et captures, `maquettes/<module>-NOTES.md` et
  `tri/<module>.md`. Aucun fichier du produit, aucun plan, aucune commande git.
- Rien d'inventé présenté comme un fait : un chiffre de la synthèse ou de l'étape 0 est cité avec sa source ; un choix
  qui est le nôtre est dit « notre choix ».
- Périmètre : ton module seulement. Ce qui touche Ventes, SAV, Reporting, l'accueil ou les approbations se NOTE dans le
  tri sous « à transmettre », sans tâche.
- Message final : 12 lignes au plus (écrans faits avec la sortie de `capturer.cjs`, nombre de lignes du tri par classe,
  décisions à poser, ce qui n'est pas fait).
