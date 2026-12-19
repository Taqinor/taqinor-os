# Scripts de rejeu du calepinage

Des scripts node autonomes (pas des specs Playwright, jamais lancés en CI) qui rejouent en
une ouverture de page le plus de « Preuve en direct » possible des tâches cochées d'un lot.
Ils préparent l'acceptation en direct : ils ne la remplacent pas (le jugement de fidélité à la
maquette reste celui d'un relecteur neuf, sur les captures).

## Lancer

Depuis `frontend/` :

```bash
BASE_FRONT=http://localhost COMPTE=<compte de revue> MOT_DE_PASSE=<…> SORTIE=../rejeux-sortie node e2e/rejeux/<script>.mjs
```

| Variable | Rôle | Défaut |
|---|---|---|
| `BASE_FRONT` | adresse de l'écran | `http://localhost` |
| `BASE_API` | adresse de l'API | `BASE_FRONT` |
| `COMPTE` | identifiant de connexion | obligatoire |
| `MOT_DE_PASSE` | mot de passe | obligatoire, jamais dans un fichier |
| `SORTIE` | dossier des relevés et des captures | `./rejeux-sortie` |
| `NAVIGATEUR` | `chromium`, `webkit` ou `firefox` | `chromium` |
| `AVEC_TETE` | `1` = navigateur visible | éteint |
| `CHEMIN_NAVIGATEUR` | exécutable du navigateur, si ce n'est pas celui de Playwright | celui de Playwright |
| `CALEPINAGE_*`, `LEAD_*`, `DEVIS_*` | dossier de la copie de revue visé par un script | écrit en tête du script |

Le compte attendu et les dossiers par défaut sont dits en tête de chaque script.

## Ce qui sort

- `SORTIE/<script>.jsonl` : une ligne par preuve,
  `{ tache, clause, verdict, texte_lu, capture, url, taille }` ; `verdict` vaut `PASS`, `FAIL`
  ou `NON_PROUVE`. Élément introuvable, exception, ou `PASS` sans texte lu ⇒ `NON_PROUVE`.
- `SORTIE/<script>.resume.json` : compte, incidents (réponse ≥ 500, erreur de page, dialogue
  natif, écriture refusée) et brouillons créés.
- `SORTIE/captures/` : une capture par preuve.

## Ce que le socle interdit

- cliquer un envoi au client, « Accepter », une signature, « Copier le lien », une suppression ;
- toute écriture vers les réglages de société (la requête est coupée et notée en incident) ;
- supprimer quoi que ce soit : un brouillon créé est listé à la fin, à retirer à la main.

## Fichiers

- `_commun.mjs` : connexion par l'écran, relevé, captures, gardes.
- `<lot>-<écran>-<taille>.mjs` : un script par groupe (écran, taille, état).
- `<lot>-carte.md` : pour chaque tâche cochée du lot, le script et la clause qui la rejouent,
  ou la raison pour laquelle elle ne s'automatise pas.
