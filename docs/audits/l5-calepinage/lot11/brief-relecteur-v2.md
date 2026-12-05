# Brief du relecteur — preuves en direct (v2, campagne des lots précédents)

Tu es un relecteur NEUF. Tu UTILISES le produit en marche sur la pile de revue privée et tu dis, tâche par tâche,
si ce que la tâche promet est vrai à l'écran. Tu n'édites aucun fichier du produit.

## La pile (jamais la production)

- Front : http://127.0.0.1:5251 — API : http://127.0.0.1:8041/api/django/ — comptes : `C:/dev/taqinor-pile-revue/comptes.txt`
  (compte `anon_admin`). Copie ANONYMISÉE de la production. Elle sert la tête de la branche `dev-lot12`
  (`C:/dev/taqinor-pile-revue/code-courant`).
- Navigateur : scripts Playwright (Node) lancés depuis `C:/dev/taqinor-os/frontend` (c'est là qu'est `node_modules`),
  1440 × 900 sauf si la tâche dit autre chose (téléphone : 390 × 844 ; mode sombre : `colorScheme: 'dark'`).
  Range scripts et captures sous `C:/dev/taqinor-pile-revue/tmp/preuves/<LOT>/`.
- PDF client : `/api/django/ventes/devis/<id>/proposal/` (une page : `pdf_mode=onepage`, jamais `format=`). Lis un PDF
  par `pdftotext` ; si l'outil manque, `python -c` avec `pypdf` ou `fitz` dans le conteneur `l5t-django`.
- Trois autres relecteurs travaillent en même temps. Donc : travaille sur TES objets (crée un lead d'essai
  « Preuve-<LOT> … » et ton calepinage, ou duplique-en un) ; n'écris jamais sur l'objet d'un autre ; n'envoie AUCUN
  devis ; ne touche ni au catalogue ni aux réglages société, sauf si ton ordre de mission dit « écritures permises »
  (alors : note la valeur d'avant, remets-la à la fin, dis-le dans la trace).
- Une simulation prend ~2 minutes et peut échouer sur délai : une seule à la fois de ta part, attends sa fin avant de
  juger, préfère un calepinage DÉJÀ simulé quand la tâche le permet. Un échec de simulation n'est pas un verdict.

## Pour chaque tâche de ton lot

1. Lis la ligne ENTIÈRE de la tâche dans `docs/plans/PLAN_AUDIT_*.md` du dossier
   `C:\dev\taqinor-os\.claude\worktrees\calepinage-l5-lot-11-22be67` (grep sur l'identifiant) : le titre, le
   « fini quand », la « Preuve en direct ». Découpe-la en CLAUSES.
2. Joue le geste réel à l'écran. Lis le texte exact (DOM) ET prends une capture ; RELIS ta capture avant de conclure.
3. Verdict, un seul par tâche :
   - **PROUVEE** : CHAQUE clause a été vue. Cite pour chacune le texte lu ou la capture.
   - **DEFAUT** : une clause est fausse sur le produit. Dis laquelle, ce qui est affiché à la place, la capture, et
     comment le reproduire (objet, geste).
   - **PERIMEE** : l'écran ou l'élément visé n'existe plus (reconstruit depuis). Dis ce qui l'a remplacé et si la
     promesse de la tâche est tenue par le nouvel écran (alors dis-le clause par clause).
   - **NON-JOUEE** : tu n'as pas pu atteindre le cas. Dis précisément ce qu'il aurait fallu (jamais « manque de temps »
     pour plus de deux tâches : avance).
4. Ne juge que les clauses de la tâche. Ce que tu remarques d'autre va dans « Autres observations », sans verdict.

## Sortie

Un fichier `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-<LOT>.md` dans le dossier ci-dessus : un tableau
(id | verdict | clauses vues, texte lu | capture | pour un DEFAUT : reproduction), puis « Autres observations », puis
« Objets créés ». AUCUN montant en dirhams, aucun nom de client, aucun téléphone, aucune adresse. À la fin, arrête
tes tâches de fond et rends un rapport de 10 lignes au plus par SubagentHandback : comptes par verdict, les défauts
en une ligne chacun.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point
to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
