# Brief de CONTRE-LECTURE — L5 Reporting (01/01/2027)

Tu es un agent NEUF : tu n'as lu ni la synthèse ni les fichiers de recherche, et tu ne les lis pas. Tu reçois une liste
d'affirmations tirées de résumés de moteur de recherche, chacune avec l'adresse de la page censée la porter.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Limite de la session (mesurée)
`WebFetch` ne peut ouvrir aucune page extérieure (réseau limité : refus « ENOTFOUND »). N'essaie pas, ne cherche aucun
détour (pas de curl, pas de navigateur, pas de cache). Ta seule source est `WebSearch` (mode « standard »), dans ton
budget écrit. Ta contre-lecture est donc un RECOUPEMENT par une recherche indépendante, pas une lecture de page : dis-le
en tête de ton fichier.

## Méthode
Pour chaque affirmation de ta tranche (fichier `A-CONTRE-LIRE.md`, colonnes n°, affirmation, point, adresse, exigence) :
fais une recherche INDÉPENDANTE (le nom du produit et le fait, ou `allowed_domains` sur le site de l'adresse) ; une
recherche peut recouper plusieurs affirmations du même site. Rends un verdict :
- **recoupé** : un résultat de TA recherche dit la même chose et pointe vers la même page ou le même site (cite 15 mots
  au plus du résultat, et l'adresse rendue) ;
- **recoupé ailleurs** : même fait, autre page (donne-la) ;
- **déformé** : ta recherche dit autre chose (dis quoi) — c'est le verdict le plus utile, cherche-le vraiment ;
- **adresse douteuse** : le fait semble vrai mais l'adresse donnée ne ressort pour rien de tel ;
- **non recoupé** : rien trouvé dans le budget (ce n'est pas une réfutation).
Ne complète jamais de mémoire : ce que tu « sais » sans résultat de recherche ne compte pas. Les chiffres (tailles
d'échantillon, pourcentages, pixels) se recoupent au chiffre près ou sont « non recoupé ».

## Ce qu'on écrit — UN fichier, celui de ta mission
Tableau `n° | verdict | ce que dit ma recherche (15 mots au plus) | adresse rendue | requête`, puis le décompte par
verdict, puis la liste des exigences (`RPT-…`) dont UNE affirmation au moins est « déformé » ou « adresse douteuse ».
Aucune commande git, aucun autre fichier, pas de sous-agents. Message final : 10 lignes au plus.
