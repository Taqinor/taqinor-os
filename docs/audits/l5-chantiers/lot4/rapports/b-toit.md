# Lot 4 — restes de « Sur le toit » et « Fin de journée » (téléphone)

Branche `lane/l5ch4b-toit`, tirée de `origin/dev-l5-chantiers-lot3` (137d610aa7), `origin/lane/l5ch4-reponses-2412` fusionnée (0416b33286). Aucune PR, aucune fusion dans le lot, aucun déploiement.

**Rien n'a été vu sur la vraie pile de revue.** Vu seulement sur un banc local (Chromium 390×844, écran construit, serveur simulé), pour T12-FIN-1 et T9-FIN-2.

## À lire d'abord : retouches hors des deux écrans

- `frontend/src/api/axios.js` : sur toute adresse `/ma-journee*`, une LECTURE sans réponse ne lève plus le message commun « Connexion perdue ». Une écriture perdue se dit toujours ; ailleurs dans l'ERP rien ne change.
- `frontend/src/api/installationsApi.js` : une ligne EXISTANTE modifiée (`ajouterSerial` devient muet), alors que ce fichier est en ajout seul. Son seul appelant est la feuille des numéros de série, qui dit elle-même le refus.
- `ManqueMateriel.jsx` et l'encadré « Infos client » : ils disent maintenant une lecture ratée, puisque le message commun ne la dit plus.
- Fusion : conflit dans `backend/django_core/apps/installations/tests_montants_reserves.py` (deux séries de tests ajoutées au même endroit), les deux gardées. Ces tests serveur n'ont PAS été joués ici (ni Docker ni base) : à la CI de le faire.

## Point 1 — écarts restants

| Écart | Commit | Ce qui change |
|---|---|---|
| T12-FIN-1 | 863289fbda, 12c532a7fd | Réseau muet : le mot déjà relu sur ce téléphone revient en 1,4 s au banc (avant : 20 s puis « n'a pas pu être relu »). La réponse tardive le remplace. Une copie sans mot ne fait jamais dire « Aucun mot laissé ». Un mot envoyé d'ici périme la copie. |
| T9-FIN-2 | 4656bf4f3e, 307af4c670 | Cause : la cloche et les compteurs de l'en-tête, relus en fond. Au banc, « Ma journée » sans internet pendant 80 s : le message apparaissait (reproduit), il n'apparaît plus. |
| RF-7 | 861d6d6ee6, 8acadda7aa | Numéro de série en double : dit une fois, sous le champ. |
| RF2-3 | rien à faire | Déjà corrigé côté serveur par `34b1e9d651` (`origin/lane/l5ch4-reserve-conflit`), lu, non fusionné ici. Le téléphone ne compte déjà que les photos. |

## Point 2 — test fragile T4-TOIT-5 : f9cb5c305f

Le fichier est `frontend/src/features/installations/InterventionFieldExecution.horsLigne.test.jsx` (il n'y a pas de dossier `__tests__`).

Cause, lue dans le journal de la CI : ni minuterie ni lenteur. L'écran et le panneau « Sécurité » lisent les consignes chacun de son côté. Le test rétablissait le serveur dès l'échec de l'écran ; si le panneau lisait après, il réussissait et « Réessayer » n'apparaissait jamais.

**Le produit avait le même défaut** : consignes affichées et signées, mais bouton photo fermé sans « Réessayer ». Une lecture réussie du panneau débloque maintenant l'écran ; un nouveau test force cet ordre. L'ancien test garde toutes ses assertions et attend « Réessayer » avant de rétablir le serveur. Rejoué 10 fois, 8 processus occupant la machine : 10 fois vert.

## Point 3 — question fermée pour le fondateur (rien n'a été changé)

> Un mémo vocal que l'appli n'a pas encore transcrit peut contenir un montant sans qu'elle puisse le savoir. Tant qu'il n'est pas transcrit, qui peut l'écouter ?
> **A.** Toute l'équipe du chantier (comme aujourd'hui).
> **B.** Son auteur et le bureau seulement, puis l'équipe une fois la transcription faite et sans montant.

À savoir pour B : si la transcription est éteinte ou échoue, le mémo reste réservé au bureau.

**Réponse du fondateur (25/12/2026) : A, toute l'équipe.** Le comportement actuel est donc le bon : aucun code à changer.

## Point 4 — corbeille selon le droit servi : bcb753d663

Photo et relevé de série : `peut_supprimer: false` cache la corbeille ; `true` ou clé absente l'affiche.

**Sans effet visible pour l'instant** : au dernier relevé, `origin/lane/l5ch4-srv-terrain` (bcbf205aec) ne sert ce champ que pour les mémos vocaux. L'écran attend exactement `peut_supprimer` sur chaque photo et chaque relevé.

## Contrôles

- Suite vitest entière sur le code final (307af4c670) : 16 226 verts, 0 rouge (1 167 fichiers).

- Les nouveaux tests ont été joués sur les sources d'avant : ils échouent ; sur les sources corrigées : ils passent.
- `node --test` : 4 763 verts, joué avant les trois derniers commits (12c532a7fd, 8acadda7aa, 307af4c670), pas rejoué depuis.
- eslint propre sur les dossiers touchés.
- Gardes vertes sur le code final : test_placement, forme_code, duplicats_litteraux, ownership, api_contract, api_shapes, frontend_query_params, frontend_errors, stages, platform. Non jouées : openapi_schema (Django absent ici), audit_dossier, et les autres `check_*.py`.
- Travail fait directement et non par des sous-agents en parallèle (les points touchent les mêmes fichiers). Un relecteur neuf a relu les cinq premiers commits : il a trouvé une régression (vieux mot affiché à la place du récent) et deux restes, corrigés par les trois derniers, que personne n'a relus.

## Vu dans les verdicts, pas corrigé

- « Chargement… » de la page Fin de journée sans bouton retour.
- Journée finie : ronds des photos et « prendre la photo » encore offerts.
- Heure 22:50 au lieu de 23:50, page d'erreur en anglais hors ligne, rechargement vide de 26 s : à vérifier sur la vraie pile.
- Réseau lent : une lecture des consignes partie avant la signature et arrivée après referme brièvement le bouton photo, jusqu'à la relecture suivante (relevé par le relecteur).

## Reste à faire (session arrêtée ici, le travail continue en local)

1. Servir `peut_supprimer` pour les photos et les relevés de série (session « serveur terrain et client ») : sans lui, le point 4 ne se voit pas.
2. (Fait : le fondateur a répondu à la question du point 3.)
3. Faire tourner la CI (tests serveur du conflit de fusion compris) et rejouer les deux écrans sur la vraie pile.
4. Faire relire 12c532a7fd, 8acadda7aa et 307af4c670.
