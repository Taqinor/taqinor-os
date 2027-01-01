# Étape 0 — lecture des écrans actuels, par rôle (brief commun des lecteurs)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Pour qui tu lis
TAQINOR OS est l'ERP d'un installateur solaire marocain. Équipe : le fondateur (directeur), des commerciales, des
techniciens, une personne au bureau. Le fondateur veut que ces modules soient « les meilleurs » en fonctions, en facilité
et en beauté. Avant toute maquette, il faut savoir ce que chaque rôle voit et subit AUJOURD'HUI. Tu n'es pas là pour
proposer une refonte : tu constates, avec preuve, sur l'écran réel.

## L'instrument
- Adresse : `http://127.0.0.1:5260` (ERP d'essai, copie anonymisée, société `taqinor-anon`). Aucun autre hôte. Jamais la
  production. Aucune commande `docker` ni `ssh`. S'il ne répond plus : dis-le et arrête-toi.
- Il sert un code d'une autre campagne (main du 01/01/2027 plus 97 commits du suivi commercial) et d'autres lecteurs s'en
  servent en même temps : ne modifie que ce que ta mission demande, et jamais un réglage de la société qui changerait
  l'écran des autres (pas de changement de thème de société, de rôles système, de mots de passe, de comptes).
- Comptes : fichier `C:/dev/taqinor-pile-revue/comptes.txt` (nom, mot de passe, rôle). Ne recopie JAMAIS un mot de passe
  dans un fichier, un rapport ou un message : tes scripts le lisent dans ce fichier.
  Rôles à jouer : `anon_admin` (directeur), `anon_resp` (responsable), `anon_commercial`, `anon_tech`.
- Playwright : `C:/dev/taqinor-pile-revue/outils-ecran/node_modules/playwright` (Chromium installé). Écris tes scripts
  `node` dans ton dossier de travail, un script par parcours, qui fait tous ses gestes, enregistre toutes ses captures et
  écrit dans un JSON les mesures du DOM (nombre d'éléments de menu, d'onglets, tailles de texte distinctes, hauteur des
  cibles) et les erreurs de console et de réseau (4xx, 5xx). Regarde ensuite les captures du parcours ensemble.
- Deux vues : bureau 1440×900, téléphone 390×844 (tactile, échelle 2).

## Ce que tu produis (un seul dossier : celui que ton prompt nomme)
1. `constats.md` : ce que chaque rôle voit (entrées de menu, écrans ouverts ou refusés), puis les constats prouvés, du
   plus gênant au moins gênant. Un constat = les gestes exacts, la capture (chemin), ce qui se passe, ce qu'on attendait.
2. `cout.md` : pour les 6 à 10 tâches les plus courantes du module (celles que ton prompt liste, complétées par ce que
   tu trouves), le coût d'interaction par rôle : nombre de clics, de saisies, d'écrans traversés, de secondes d'attente
   mesurées, et où l'on hésite. C'est la ligne de base : après la refonte on refera la même mesure.
3. `captures/` : tes captures, nommées `<vue>-<role>-<parcours>-<n>.png`.
4. Ce qui est BIEN et ne doit pas être cassé ; ce que tu n'as PAS pu essayer, et pourquoi.

## Règles
- Ce que tu n'as pas vu sur l'écran réel va sous « à vérifier ». Lis d'abord l'inventaire que ton prompt nomme : ne
  redécouvre pas le connu, VÉRIFIE-le à l'écran (l'inventaire a été fait en lisant le code, rien n'y a été joué).
- Calibrage : un constat est ce que l'utilisateur remarquerait, ou qui le ferait hésiter, chercher, se tromper ou perdre
  du temps. Pas de préférence sans raison. Un chiffre faux ou inventé visible d'un client est toujours un constat.
- Ne contourne pas un défaut pour finir ; rejoue une fois avant d'accuser ton clic.
- Écris au fil de l'eau. Aucun fichier du produit, aucune commande git.
- Rapport final : 12 lignes au plus (rôles joués, parcours, constats par gravité, tâches mesurées, non essayé).
