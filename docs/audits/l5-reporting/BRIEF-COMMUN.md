# Brief commun — L5 Reporting (01/01/2027)

Demande de Reda (01/01/2027) : une campagne L5 pour que les modules de TAQINOR OS (ERP d'un installateur solaire
marocain, petite équipe) soient les meilleurs sur TROIS axes jugés à part : **FONCTIONS**, **FACILITÉ**, **BEAUTÉ**.
Cette session tient le module **Reporting** (tableaux de bord, analyses, exports).

Utilisateurs : le fondateur (regard du matin sur l'affaire, bureau et téléphone), la commerciale (ses propres chiffres),
le responsable, et le comptable extérieur (reçoit des exports). Trois tâches principales : (1) le regard du matin du
fondateur, (2) une commerciale qui vérifie ses chiffres, (3) un export pour le comptable.

Périmètre de la session : `backend/django_core/apps/reporting`, `frontend/src/pages/reporting`,
`frontend/src/features/reporting` (+ `frontend/src/pages/Reporting.jsx`, `Rapports.jsx`, `frontend/src/api/reportingApi*`).
Les fichiers `ventes` (serveur et front), SAV, paramètres, portail, documents appartiennent à d'autres sessions : on les
LIT, on ne les modifie jamais.

## Règle d'ancrage (mot pour mot)
« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Lanes d'INVENTAIRE (dépôt, lecture seule)
- `docs/CODEMAP.md` §3/§4 d'abord (chercher « reporting »), puis lectures ciblées. Chaque affirmation porte son ancre
  `fichier::symbole` (jamais `fichier:ligne`).
- N'écrire QUE le fichier de sa mission, au fur et à mesure. Aucune commande git qui écrit. Aucun code modifié.
  Ne lancer ni Docker ni suite de tests. Pas de sous-agents.
- Français simple. Un chiffre = sa définition exacte lue dans le code (formule, périmètre société, champ de date,
  statuts comptés, HT ou TTC), jamais devinée ; « non établi » si le code ne le dit pas.
- Message final : 15 lignes au plus.
