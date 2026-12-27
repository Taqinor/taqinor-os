# Brief commun — lanes « comprendre » (L5 CRM partie 1 : fiche du lead + liste des leads)

But : décrire le CRM TEL QU'IL EST, sur `origin/main` (worktree courant), sans rien modifier au produit.
Périmètre : la FICHE du lead (`/crm/leads/:id`) et la LISTE des leads (`/crm`, `/crm/leads`, kanban compris).
Hors périmètre (à citer seulement comme frontière) : suivi/cadence (`cadence_*`, relances, script d'appel, contrôle du suivi),
visites, `webhooks.py` (lecture permise, jamais d'analyse de rangement).

Ce que chaque lane écrit dans SON fichier `docs/audits/l5-crm-fiche/comprendre/<lane>.md` (seul fichier qu'elle écrit) :
1. Inventaire : chaque fichier de sa surface, taille (lignes), responsabilité en une ligne.
2. Pour chaque donnée / geste : d'où elle vient, qui l'écrit (écran, webhook, tâche, signal), quelle règle métier s'applique
   (référence `fichier::symbole`, jamais `fichier:ligne` seul).
3. Ce qui est MORT (aucun appelant prouvé par grep), en DOUBLE (deux implémentations de la même règle), ou MAL RANGÉ
   (règle métier dans une vue / un serializer / un composant d'écran ; fichier géant à plusieurs responsabilités).
   Chaque « mort » cite la commande grep qui le prouve.
4. Risques pour une restructuration sans changement de comportement : couplages cachés, imports circulaires, tests qui
   lisent des chemins de module, gardes CI (import-linter, check_forme_code, check_test_placement, CODEMAP fingerprint).
5. Tests existants qui couvrent déjà la surface (fichiers nommés) et trous évidents.

Règles : lecture seule du produit ; lire `docs/CODEMAP.md` §3/§4 d'abord, puis Grep ciblé et Read par plages (jamais un
fichier de 150 Ko en entier) ; lectures groupées en parallèle ; au plus ~70 appels d'outils ; aucun nom de client réel.
Rapport final à l'orchestrateur : 15-20 lignes, le détail dans le fichier.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
