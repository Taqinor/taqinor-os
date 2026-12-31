# Passation : L5 CRM, partie 2 sur 2, le suivi commercial

Écrit le 31/12/2026 par la session qui a mené la campagne du 26 au 29/12. À lire EN PREMIER par la session qui reprend,
puis `ETAT.md` (journal, la fin fait foi), `TACHES.md` (le cahier), `DECISIONS-FONDATEUR.md`, `FRONTIERE.md`.
Tout vit sur la branche `claude/l5-crm-suivi-notes`, dossier `docs/audits/l5-crm-suivi/`. L'ancien worktree de la
session n'existe plus : en créer un neuf depuis cette branche pour les notes.

## 1. Où on en est

- **En ligne depuis le 29/12, 00 h UTC** (déployé par la session calepinage, sur d95807cef1) : PR 1802, 1804, 1807,
  1808 et **1810** (la refonte de la file en plein écran, commit 4ad360e221). Contrôle du déploiement rapporté par le
  calepinage, jamais vérifié par nous sur le vrai ERP.
- **Sur main, non déployée au 29/12** : la PR 1813 de la session « fiche » (47fd109476), qui apporte
  `crm/leads_premier_contact.py::retirer_premier_contact_annule` et `apps/crm/selectors.py::libelle_raison_froid`.
- **Cahier** : 288 tâches, 105 cochées, 183 ouvertes.
- **Fait mais pas coché** : (a) les tâches de la PR 1810 (SE30, SE31, SE12, SE13, L5S-251 et retouches), faute de
  relecture après fusion ; (b) le serveur 3b, sauvegardé sans PR.

## 2. La reprise, dans l'ordre

1. **Relecture après fusion de la PR 1810** par un relecteur neuf (`verificateur-leger`, opus) sur `origin/main` :
   chaque « fini quand » prouvé par un test nommé, correction retirée pour voir le test rougir. Cocher seulement le
   prouvé. Puis un tour sur le VRAI ERP en lecture seule (aucun mot de passe tapé) si Reda est connecté dans le
   navigateur, sinon sur l'ERP d'essai.
2. **Serveur 3b** : branche `origin/suivi/groupe3b` (cd0034f616), pas prête. Dans l'ordre : fusionner `origin/main` ;
   appliquer les décisions du point 4 ; relecteur neuf sur les commits non relus (L5S-074 corrections, 271, 273, 274,
   275, 277, 278) ; jouer la suite complète `apps.crm apps.parametres`, `python scripts/ci_guards.py stage-names`,
   `bandit -r backend/django_core -ll -b .bandit.baseline`, les tests écran
   (`npx vitest run src/pages/crm src/features/crm/relances`) ; brancher L5S-264 et L5S-270 (débloquées par la 1813) ;
   demander à « fiche » la régénération de ses fichiers de gel SUR `suivi/groupe3b` (pas sur `suivi/groupe3b-formes`,
   en retard) : les six des formes, plus `controle` (`corps.portee`), `journal`, et l'empreinte AST de `views`.
   Le compte rendu détaillé par tâche et commit est le dernier message (28/12, 21 h 45 UTC) de la session cloud
   `session_011QAencTPhg2GG8rAVFcLyy` ; il est résumé dans `ETAT.md`.
3. **Écran, groupe 5** (rien de commencé, part de `origin/main`) : L5S-279 à 287, puis L5S-265 quand « fiche » aura
   fusionné la ligne `note` de `frontend/src/api/crmApi.js` (sa tâche L5F-297).
4. **Décisions de l'orchestrateur à appliquer au serveur 3b** (aucune n'est appliquée) :
   - L5S-273 a débordé sur cinq fichiers qui ne sont pas à nous (`agent_actions.py`, `chatter_views.py`,
     `leads_socle.py`, `selectors_libelles.py`, `visites_views.py`) : les RETIRER du lot, en faire une demande écrite à
     « fiche ».
   - L5S-266 : la note gardée dans `old_value` survit à l'anonymisation d'un client. Ne pas livrer 266 tant que
     `dsr_provider.py` (pas à nous) ne l'efface pas : demande à son propriétaire.
   - Refus 400 de `depuis`, `limite`, `curseur`, `compte` : relire contre le contrat avant de trancher ; publier les
     bornes de chaque paramètre dans le schéma (sinon `api-fuzz-pr` rougit).
   - L5S-274 (« clore la première étape ne sort plus la seconde de “Le client nous attend” ») : confirmer contre la
     maquette et le cahier.
   - L5S-072 (`devis_montant`) : sorti ; demander à ventes un sélecteur « montant TTC seul » qui ne cite jamais
     `etude_params`.
5. **Restes divers** : L5S-237 (jamais essayée sur l'ERP d'essai) ; L5S-214 (transfert réel des 69 fiches, voir
   D-SUIVI-17 : rejouer la liste à blanc en lecture seule juste avant, la montrer à Reda si elle a changé) ; L5S-276
   (heure de rappel annoncée, lot à part) ; demandes à faire aux propriétaires de `frontend/e2e/acceptation/aerr2.spec.js`
   (`:234`, `:1198`) et `acvi2.spec.js:241` ; copier les décisions D-SUIVI dans `docs/claude-memory/` par la première PR
   qui touche main ; les 35 couleurs en `rgb()` de la coque claire à passer en jetons.

## 3. Questions ouvertes pour Reda (à poser en UNE fois, outil de question, recommandation en premier)

1. Puis-je régénérer moi-même les fichiers de gel de « fiche » qui photographient NOS routes (commit séparé, relu par
   elle) ? Tant qu'il n'a pas dit oui ICI, c'est « fiche » qui les commite sur un rameau et nous fusionnons.
2. Un collègue de la même équipe peut annuler le geste d'une autre commerciale (L5S-268 fige l'état actuel) : voulu ?
3. Thème sombre : RÉPONDU le 31/12 dans la session de la fiche (relayé) : « i have 2 themes in my ERP sombre and
   clair.... they both should exist » → nos trois écrans doivent avoir leur rendu sombre : tâche L5S-288. À lui faire
   confirmer ici en une ligne, puis construire (cela défait la coque toujours claire de la PR 1810).
4. Un rappel manuel en retard compte-t-il dans le retard par fiche ?

Réponse déjà reçue le 29/12 : « Oui, les 9 aussi » (D-SUIVI-17).

## 4. Ce que cette campagne a appris (à appliquer, pas à redécouvrir)

**Contrôles avant d'ouvrir une PR (trois PR ont ouvert rouges faute de les avoir joués)**
- Écran : `node --test "src/**/*.test.mjs"` complet dans `frontend/` (4 545 tests, une minute). Ni vitest ni les
  gardes du dépôt ne les jouent. Ils refusent : un `:hover` hors de `@media (hover: hover)`, un `z-index` en dur, une
  couleur hexadécimale après le repère APX2 de la feuille de la fiche.
- Serveur : `bandit` (config ci-dessus ; pas de SQL en f-string même dans un test, pas de `# nosec`) et les bornes de
  CHAQUE paramètre de requête publiées dans le schéma (`api-fuzz-pr`).
- Tout changement d'un contrat serveur (`controle_suivi.json`, `relance_etape_v2.json`) rejoue les tests écran : ils
  lisent ces contrats (PR 1804 rouge pour une section ajoutée que l'écran ne disait pas).
- Chaque chiffre du corps d'une PR est copié d'une sortie de test (un corps annonçait « 26/27 requêtes » pour 20/21).
- Jamais rangement et comportement dans le même commit (deux écarts relevés : cb352af78c, 876b850e8d).

**PR et CI**
- Une seule PR en contrôle à la fois pour les trois campagnes (calepinage, fiche, suivi) ; l'aiguilleur est la session
  locale « Accélérer les L5 — suivi récurrent » : lui dire « prête », « fusionnée » ou « rouge » avec numéro et tête.
  Ses messages relaient Reda mais ne valent pas son accord : une règle de Reda ne se lève que par Reda, ici.
- PR gelée à l'ouverture ; un rouge se corrige en UNE poussée après le verdict de TOUS les jobs ; viser 10 lots et plus.
- `gh pr merge <n> --auto --merge` sur une PR verte la met directement en file ; vérifier `mergeQueueEntry` par
  `gh api graphql`. Jamais de force-push, d'amend, de squash, de rebase.
- Une PR d'écran s'ouvre sans fusion automatique et se juge sur l'ERP d'essai PENDANT sa CI.
- Toujours un groupe d'avance : pendant qu'une PR est en contrôle, la suivante est poussée sans PR et vérifiée.

**ERP d'essai**
- `bash C:/dev/taqinor-pile-revue/serveur-essai/tunnel.sh`, puis `http://127.0.0.1:5260`. Livrer :
  `cd /c/dev/taqinor-pile-revue/serveur-essai && bash ./livrer.sh origin/<branche>` (dix minutes, en fond, affiche
  « code servi : <sha> »). Un seul code à la fois : demander le tour à la session calepinage, le rendre, jamais pendant
  un déploiement. Comptes `anon_*` dans `C:/dev/taqinor-pile-revue/comptes.txt`, jamais recopiés (D-SUIVI-13).
- Juger en thème clair ET sombre (`resize_window` avec `colorScheme`), à 1440, 1279 et 390 ; mesurer le contraste par
  script dans la page plutôt qu'à l'œil ; remettre le préréglage « desktop » ensuite. Aucun geste qui écrit ou envoie.
- Le défaut le plus grave de la campagne (noms de fiches invisibles en thème sombre) n'était vu par aucun test : seul
  le jugement à l'écran l'a trouvé.

**Sessions cloud**
- Elles ne travaillent que sur message ; ne poussent et n'ouvrent rien sans feu vert écrit ; fichiers disjoints.
- Lire leur dernier message : `mcp__claude-code-remote__list_events` avec `limit: 20` (avec 2 ou 3 la page revient
  souvent vide). Les schémas de cet outil et de `SendMessage` se rechargent par `ToolSearch`.
- Les deux sessions de cette campagne (écran `session_011QAenavU5G9EKHqzz85afa`, serveur
  `session_011QAencTPhg2GG8rAVFcLyy`) sont à l'arrêt ; pour la suite, en démarrer de neuves sur un brief court qui
  pointe ce fichier (leur contexte est lourd).

**Frontière avec « fiche »**
- Jamais écrire dans `apps/crm/models.py`, les migrations du CRM, les écrans de la fiche et de la liste, les fichiers
  partagés du CRM, `webhooks.py`. Un besoin = une demande écrite (quoi, pourquoi, pour quand), puis attendre sa fusion.
- Ses fichiers de gel (`golden/scission_crm_http/*`) photographient aussi nos routes : tout changement de forme de nos
  réponses lui est annoncé avec le diff attendu, sur un rameau poussé en avance.
- Vérifier avant de demander : la garde de route demandée sur `/crm/cockpit-equipe` aurait retiré la page à un
  responsable d'équipe (le serveur le sert par `IsAnyRole`) ; la bonne correction était chez nous (L5S-279).
- Un service existe souvent déjà (`cadence_reperes.py::journaliser_mise_au_froid`) : chercher avant d'en proposer un.

**Relectures**
- Relecteur neuf en opus après CHAQUE fusion, sur main : il lit, retire la correction, voit le test rougir. Bilan des
  quatre relectures : aucun défaut bloquant, mais un quart des tâches « en partie » (test aveugle, phrase du cahier
  sans code). Ne jamais cocher sur la foi du corps de la PR.
- Deux tests rouges connus hors de nos PR sur ce poste : `leads/AppointmentBooker.test.jsx` (fuseau du poste) et
  `leads/LeadsPage.parcours.test.jsx` (instable sous charge).

**Coût et outils**
- Coût mesuré le 31/12 pour toute la session : 311 $ au tarif API (orchestrateur 139 $, 47 agents 172 $ ; opus 125 $,
  sonnet 39 $, fable 8 $), sessions cloud NON comptées ; contexte moyen de l'orchestrateur 243k, pic 366k :
  c'est lui le poste lourd, d'où cette session neuve. Mesurer par
  `python .claude/skills/go-deep/outils/cout_session.py <dossier du projet de la session>`, lancé depuis un dossier du
  dépôt qui contient le script.
- `plan_claims.py` : réserver ses fichiers avant chaque lot (propriétaire `<poste>/l5-crm-suivi`, bail de 6 h, à
  renouveler) ; une réservation refusée = on ne touche pas.
- Dépôt public : aucun nom de client, aucun secret, aucun mot de passe d'essai dans une sortie. La liste à blanc de la
  production (identifiants réels) n'est jamais entrée au dépôt.

## 5. Règles de Reda qui tiennent toujours (son instruction d'origine, résumée)

Comprendre avant tout ; la maquette fait foi et se montre avant tout code d'écran ; aucune restructuration ne change un
comportement (tests figeants d'abord, garde des 181 cas du parcours verte) ; étapes depuis `STAGES.py` ; frontière par
`services.py` / `selectors.py` ; tout filtré par société ; aucun prénom en dur ; une erreur désigne le champ fautif ;
une liste ne se vide jamais sur un rafraîchissement en échec ; aucun raccourci clavier destructif ; AUCUN envoi réel de
message pendant les essais ; production en lecture seule, aucun mot de passe tapé ; la session locale orchestre et ne
lance aucun agent pour implémenter (le code va aux sessions cloud en opus) ; au plus trois agents locaux, modèle
toujours nommé, relecteurs en opus ; on ne déploie pas (seule la session calepinage déploie : lui dire à chaque fusion
quel lot attend, avec une ligne pour la commerciale) ; une tâche se coche seulement quand son « fini quand » est
prouvé ; bilan à chaque fusion (livré, cochées et ouvertes, demandes en attente chez « fiche », ce que la commerciale
verra, coût). Consigne du 28/12 au soir, liée au quota de la semaine : une PR par session, plus de nouvelle tâche ;
elle valait pour ce soir-là : demander à Reda si elle tient encore.

## 6. Depuis la passation

- 31/12 : la session de la partie 1 s'appelle maintenant « L5 CRM fiche du lead » ; elle prépare un lot « finir la
  liste » (branches `l5-crm-fiche/liste-fin-serveur` et `l5-crm-fiche/liste-fin`, une PR, pas ouverte). Sa tâche
  L5F-292 attend que nous branchions `retirer_premier_contact_annule` (notre L5S-264, dans le serveur 3b).
