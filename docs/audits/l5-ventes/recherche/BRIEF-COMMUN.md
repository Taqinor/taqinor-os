# L5 Ventes — brief commun des lanes de recherche (round 1)

Contexte : TAQINOR OS est l'ERP interne d'un installateur solaire marocain (petite équipe : un directeur, un ou deux
commerciaux, sur l'outil toute la journée, bureau et téléphone). Le module « ventes » couvre : liste des devis, écran de
création de devis, PDF du devis, bons de commande, factures, paiements / acomptes, relances. On veut savoir ce que font
les meilleurs, sur trois axes jugés séparément : FONCTIONNALITÉS, FACILITÉ D'USAGE, BEAUTÉ.

Ta lane a UNE sous-question (dans ton prompt). Ne traite pas celle des autres lanes.

## Règles
- Recherche web seulement. Aucune automatisation de navigateur. Ne lis ni ne modifie le code du dépôt.
- Les pages se lisent UNIQUEMENT avec WebFetch. Jamais `curl`, `wget`, PowerShell ni aucun autre moyen de télécharger :
  une page que WebFetch ne peut pas lire (403, 429, nom non résolu) va dans « sources refusées », sans autre essai.
- Round 2 : écris dans `docs/audits/l5-ventes/recherche/r2/` (chemin exact dans ton prompt). Tu peux lire les fichiers de
  `docs/audits/l5-ventes/recherche/r1/` pour ne pas refaire ce qui est déjà trouvé.
- Budget dur : 25 recherches web au plus. Préfère ouvrir directement des URL (WebFetch, non plafonné) et LIRE les pages.
- Sources illisibles par les outils, ne bâtis rien dessus : Reddit, Quora, Facebook, Instagram, TikTok, commentaires
  YouTube. Un site qui refuse les lecteurs automatiques n'est jamais contourné : nomme-le dans « sources refusées ».
- Chaque affirmation porte : URL, date de la page (ou « non datée »), une courte citation mot pour mot (moins de 15 mots),
  et « page lue » ou « extrait seulement ». Un extrait seul ne fonde rien.
- Une demande d'utilisateur est une solution proposée : réécris-la comme le PROBLÈME derrière.
- Voix d'utilisateurs : compte les auteurs et fils DISTINCTS par thème, avec langue, type de source et période. Moins de
  3 auteurs = « anecdote ». Sites d'avis à classement payant ou avis incités : marqués, pesés à la baisse.
- Cherche aussi un contre-argument à tes propres conclusions ; sinon écris « aucun trouvé » avec les requêtes essayées.
- N'invente aucun chiffre. Ce que tu n'as pas pu vérifier est écrit comme tel.
- Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
  evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Livrable
Un seul fichier : `docs/audits/l5-ventes/recherche/r1/<ta-lane>.md` (chemin exact dans ton prompt), en français simple :
1. Ce qui a été cherché (requêtes, pages lues, sources refusées).
2. Constats, un par ligne numérotée : constat · preuve (URL, date, citation, page lue / extrait) · problème résolu ·
   « à garder » ou « à éviter » pour une petite équipe sur l'outil toute la journée.
3. Thèmes des voix d'utilisateurs avec décomptes (si ta lane en porte).
4. Contre-arguments.
5. Zones minces ou contradictoires à creuser au round 2.

Ton message final : 15 à 20 lignes, les 8 constats les plus importants et les zones minces. Rien d'autre.
