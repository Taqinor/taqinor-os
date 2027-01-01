# Étape 0 — lecture des écrans actuels, par rôle (brief commun des lecteurs)

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Pour qui tu lis
TAQINOR OS est l'ERP d'un installateur solaire marocain. Équipe : le fondateur (directeur), des commerciales, des
techniciens, une personne au bureau. Le fondateur veut que ces modules soient « les meilleurs » en fonctions, en facilité
et en beauté. Avant toute maquette, il faut savoir ce que chaque rôle voit et subit AUJOURD'HUI. Tu n'es pas là pour
proposer une refonte : tu constates, avec preuve, sur l'écran réel.

## L'instrument
- Adresse : `http://127.0.0.1:5261` (pile de revue locale de ce poste, laissée par la campagne Chantiers, close ; serveur
  `127.0.0.1:8051`). Aucun autre hôte : jamais la production, jamais `127.0.0.1:5260` (l'ERP d'essai du serveur sert une
  autre campagne et nos comptes n'y ouvrent pas). Aucune commande `docker` ni `ssh`. S'il ne répond plus : dis-le et
  arrête-toi.
- Code servi : `main` du 28/12/2026 (`eea6e7283`) ; pour ces modules, `main` d'aujourd'hui ne diffère que d'un fichier
  de calcul. Données : semis de démonstration (`seed_demo` et chantiers semés), PAS la copie anonymisée de la production :
  un écran vide peut venir du semis ; dis-le au lieu d'en faire un constat.
- Connexion : `import { ouvrir } from 'file:///C:/dev/taqinor-pile-chl5/connexion.mjs'` puis
  `const { browser, context, page } = await ouvrir('rev_directeur', { width: 1440, height: 900 })`. Le mot de passe est
  lu par ce module : n'ouvre JAMAIS `comptes.txt`, ne recopie aucun mot de passe. Playwright est celui de
  `C:/dev/taqinor-pile-chl5/nm2/node_modules` (déjà chargé par `connexion.mjs`).
  Comptes : `rev_directeur`, `rev_responsable`, `rev_commercial`, `rev_technicien` (et `rev_adminventes`, `demo_admin`).
  Si un compte est refusé : UN seul nouvel essai, puis arrête-toi et dis-le (pas de rafale d'essais).
- Ne modifie que ce que ta mission demande, jamais un rôle, un mot de passe, un compte ni un réglage de société.
- Un script `node` par parcours, qui fait tous ses gestes, enregistre toutes ses captures et écrit dans un JSON les
  mesures du DOM (nombre d'éléments de menu, d'onglets, tailles de texte distinctes, hauteur des cibles) et les erreurs
  de console et de réseau (4xx, 5xx). Regarde ensuite les captures du parcours ensemble.
- Deux vues : bureau 1440×900, téléphone 390×844 (tactile, échelle 2).
- Un premier passage du 01/01 a échoué à la connexion ; ton dossier peut contenir ses restes (scripts, constats des pages
  publiques) : réutilise ce qui sert, remplace le reste.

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
