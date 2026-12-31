# Lot « finir la liste des leads » — ouvert le 31/12/2026, 21:48 UTC

Reprise de la campagne (voir `../PASSATION.md`). Décision de Reda du 31/12 : finir les restes de la liste AVANT la fiche.
Base : `origin/main` = `47fd109476` (PR 1813 fusionnée, NON déployée ; le serveur sert `d95807cef1`).

## Décisions de Reda du 31/12/2026 (outil de question)

1. **Thème sombre** : « i have 2 themes in my ERP sombre and clair… they both should exist ». Lu ainsi : chaque écran suit
   le thème choisi. La liste le fait déjà ; l'écran du suivi (`/crm/relances`) doit le faire aussi → demande à la campagne
   suivi (partie 2), ce n'est pas notre fichier.
2. **Objection de prix** : une mise au Froid à la main « Trop cher » / « Budget » compte dans l'analyse des pubs. GARDER.
   Rien à construire.
3. **L5F-300** : garder les points, corriger le mot. La raison affichée dit la vérité (« Dernier échange il y a 9 jours »),
   plus « Lead récent ». Aucun score ne bouge.
4. **L5F-307** : la liste au téléphone, « Par étape » au bureau. Une vue choisie par la personne reste gardée.
5. **Reprise** : finir la liste d'abord (ce lot), puis la fiche, maquette montrée avant tout code d'écran.

## Une seule PR, deux branches

- `l5-crm-fiche/liste-fin-serveur` (session serveur) : partie de `origin/main`, **sans PR**.
- `l5-crm-fiche/liste-fin` (session écran) : partie de `origin/main` ; elle fusionne la branche serveur quand je le dis ;
  c'est la SEULE branche qui aura une PR, ouverte sur mon accord écrit.
- Les branches sauvées (`s48-dernier-contact-et-409`, `s49-compteurs-et-libelles`, `e-274-annuler-froid`) ont 440 à 545
  commits de retard sur `main` : reprendre leur contenu sur la base neuve (cherry-pick ou réécriture), ne pas les fusionner.

## Consigne commune (les deux sessions)

- Ne rien pousser d'autre que ta branche ; aucune PR sans mon accord écrit ; jamais force-push, `--amend`, squash,
  `git revert` de la fusion d'une autre branche.
- Un défaut = un test, dans le fichier de tests existant du module (pas de nouveau fichier de test si un fichier convient ;
  un fichier de plus de 2 000 lignes ne grossit pas). Rouge avant, vert après : dis-le dans le commit.
- Aucun rangement dans ce lot : pas de déplacement de code, pas de renommage. Le comportement change, les fichiers restent.
- Avant chaque poussée, résultats LUS : pas de marqueur de conflit, `flake8 --max-line-length=120` (Python changé),
  `eslint` (écran changé), `node --test "src/**/*.test.mjs"` dans `frontend/` (pas de `:hover` hors
  `@media (hover: hover)`, pas de z-index ni de couleur en dur), `check_forme_code.py`, `check_test_placement.py`,
  `codemap_fingerprint.py --check` si `models.py` ou `urls.py` change.
- Dépôt public : aucun nom de client. Pas de production, pas de mot de passe.
- Ce L5 est seul propriétaire de `apps/crm/models.py` et des migrations du CRM ; `webhooks.py` et les blocs `cadence_*`
  se lisent, ne se réorganisent pas ; ne rien écrire dans les fichiers du suivi (partie 2) ; ne rien casser aux visites.
- À la fin : un message court par tâche, avec pour CHAQUE clause du « Fini quand » la preuve (fichier de test:ligne, ou
  « à voir à l'écran »), le SHA de tête, et ce que tu n'as pas pu vérifier. Ce texte ira dans la description de la PR.
- « Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
  evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Session serveur — `l5-crm-fiche/liste-fin-serveur`

Texte complet de chaque tâche : `../TACHES.md` sur la branche `claude/loving-mclaren-fe7288` (lis-le, il fait foi).

1. **L5F-300** (`apps/crm/scoring.py`, `_recency_score`, libellé `'recency': 'Lead récent'`) : les points ne changent pas
   (12 / 10 / 7 / 3 / 1 aux seuils 1, 7, 30, 90 jours depuis le dernier échange, sinon la création). La raison servie dit
   l'âge réel : « Dernier échange il y a N jours » (« aujourd'hui », « hier ») ; sans aucun échange : « Créé il y a N jours,
   jamais contacté ». Un test fige les cinq paliers et les textes. La capture `sla/GET_leads_sla-breach.json` change de
   texte seulement : changement VOULU, à nommer dans le commit ; aucun nombre ne bouge.
2. **L5F-299** et **L5F-301** : reprendre `s49-compteurs-et-libelles` (8d9d372fb8) sur la base neuve ; la route
   `leads/compteurs` revient avec les bornes de ses paramètres dans le schéma (`page=0` refusé proprement),
   `core.tests.test_action_permissions` et le budget de requêtes rejoués. Les trois gardes rouges de la branche (route sans
   écran, deux fichiers neufs sans ligne de plan) : la route aura son écran dans ce lot (dis-moi le nom exact à donner à
   la session écran) ; pour les lignes de plan, dis-moi ce que la garde demande, je l'écris.
3. **L5F-298 (serveur)** et **L5F-302** : reprendre `s48-dernier-contact-et-409` (898a69164b). La date du dernier contact
   réel par lead, sans requête par ligne, budget de la page 1 inchangé. Elle touche `apps/visites/selectors_delais.py` :
   lecture seulement, changement le plus petit possible, tests des visites rejoués verts ; dis-moi le diff exact de ce
   fichier dans ton rapport.
4. **L5F-311** : servir la liste déjà triée « la plus urgente d'abord » pour que la première page porte les retards
   (aujourd'hui le tri se fait dans le navigateur après 32 pages). Même ordre que celui de l'écran, prouvé par un test qui
   compare les deux sur un jeu de leads ; budget de requêtes tenu. Si l'ordre de l'écran dépend d'une donnée que le
   serveur n'a pas, arrête-toi et dis laquelle.
5. **L5F-312 (serveur)** : écrire à quelle heure le jour bascule pour « Aujourd'hui » et « En retard » (fichier:ligne),
   et le figer à l'heure du Maroc (`Africa/Casablanca`) par un test à 23 h 30 et 00 h 30 UTC.
6. **L5F-308** : le refus 409 « aucun parcage à 0 touche » réécrit en clair, avec quoi faire (noter un premier contact,
   ou choisir une raison qui ne demande pas de contact), rattaché au champ. Vérifie D'ABORD à qui est le fichier : s'il
   est au suivi (`cadence_*`), n'y touche pas et dis-le-moi, je le leur demande.

## Session écran — `l5-crm-fiche/liste-fin`

Tout dans `frontend/src/pages/crm/leads/`, `frontend/src/features/crm/` et les feuilles de la liste, sauf mention.

1. **L5F-307** : au téléphone la page s'ouvre sur la liste, au bureau sur « Par étape » ; une vue déjà choisie par la
   personne (adresse, vue enregistrée) l'emporte. Un test fige la vue d'ouverture par taille.
2. **L5F-306** et **L5F-274** : « Annuler » après un déplacement en masse (chaque fiche revient à son étape d'avant) et
   après un passage au Froid (étape et motif d'avant, sans relire la liste) ; la sortie de « Signé » garde sa
   confirmation avant, sans annulation après. Reprendre `e-274-annuler-froid` (1d208627c4) sur la base neuve ; le test
   du moteur « au titre devenu faux » que tu avais signalé : dis-moi lequel avant de le changer.
3. **L5F-305** : dans la fiche, « Journaliser » : « Enregistrer » visible et cliquable à 1440 × 900 et 1366 × 768.
4. **L5F-309** : dans les filtres du téléphone, le montant sans libellé porte son libellé ou disparaît.
5. **L5F-310** : au téléphone, « Par étape » ne monte qu'un nombre borné de cartes par colonne (« Voir les suivantes »).
6. **L5F-312 (écran)** : le cadre blanc sans un mot avant la première page porte un mot ou un squelette ; le calcul
   « Aujourd'hui » / « En retard » de l'écran suit la même bascule que le serveur (heure du Maroc).
7. **L5F-162** : l'étoile de la vue par défaut ne change plus de couleur dans la liste des Clients
   (`.lp-saved-view-star`, `30-board-lb.css:1082`, `ClientList.jsx:455`) ; les quatre ombres intérieures écrites sur
   place (`23-kanban.css:77` et `:627`, `24-liste.css:201`, `30-board-lb.css:434`) passent par un jeton.
8. **L5F-164** et **L5F-298 (écran)** : « Dernier contact » dans le menu « Tri » et la colonne remise par défaut (date ou
   « Jamais »), sans toucher aux choix de colonnes déjà enregistrés — après la branche serveur.
9. **L5F-299 (écran)**, **L5F-165**, **L5F-256** : « N fiches masquées · Tout montrer » avec le nombre servi par
   `leads/compteurs` — après la branche serveur.
10. **L5F-163** : « Plus tard » et « Mes leads » dans la rangée de vues, pas dans « Autres listes ».
11. **L5F-173** : au téléphone, la barre de sélection ne recouvre aucune ligne.
12. **L5F-151** : un test pur par règle de `carteLead.js` : `minutesDepuis`, `formatDepuis`, `etatDevisCarte`,
    `rappelDitEnL3`, `devisExpireAMarquer`.
13. **L5F-181** : un compte par script des cibles sous 44 px à 390 et à 1024 px (pointeur grossier), zéro attendu.
14. **Densité** — L5F-167 (première carte à 225 px au plus ; mesuré 283 et 275), L5F-171 (16 lignes à 1440, 13 à 1366 ;
    mesuré 14 et 10), L5F-178 (cinq cartes ; ≈ 4), L5F-179 (huit leads au téléphone ; 5), L5F-303 (plafond 318),
    L5F-304 (seuil du test au doigt, source à citer depuis la maquette). La maquette fait foi
    (`docs/audits/l5-crm-fiche/maquette/maquette.html` sur la branche des notes). Atteins la mesure ; si une mesure est
    inatteignable sans retirer une information que la maquette montre, arrête-toi sur celle-là et donne-moi les nombres.
15. Les tests Playwright rouges de la nocturne sur `main` qui touchent la liste : liste à venir dans mon prochain message.

## Hors de ce lot (branches sans PR, plus tard)

- L5F-147 (`LeadsPage.jsx` sous 600 lignes, 638 aujourd'hui) et L5F-150 (`ListView.jsx` sous 450, 522 aujourd'hui) :
  rangement pur, un lot à part après celui-ci (tests qui figent d'abord).
- L5F-291 (menu par équipe) : avec le lot de la fiche.
- L5F-292 : attend que le suivi branche `retirer_premier_contact_annule` (sa tâche L5S-264).

## Preuves que je fais jouer avant la fusion automatique

1. CI de la PR verte.
2. `release-verify.yml` lancé à la main sur la branche (parcours `leads`, `leads-board`, `leads-density`, `visual`,
   `ux-bulk-edit-undo`) : c'est le « Contrôle R » de 144 à 153.
3. `livrer.sh` sur l'ERP d'essai, puis UN `relecteur-leger` (opus) : parcours écrit, 1440 × 900 (menu ouvert),
   1366 × 768, 390 × 844, clair et sombre, trois leads d'essai, à côté de la maquette (« Contrôle E ») ; captures des
   écrans voisins (Clients, suivi, cockpit).
4. UN `verificateur-leger` (opus) neuf : chaque tâche contre TOUT son « Fini quand ». Coche seulement ensuite.
