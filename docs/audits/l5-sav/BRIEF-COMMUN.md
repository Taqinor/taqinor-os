# Brief commun — L5 SAV, tour 0 (01/01/2027)

Demande de Reda (01/01/2027) : un L5 sur le module **SAV** (après-vente) de TAQINOR OS, l'ERP d'un installateur solaire
marocain, pour qu'il soit le meilleur sur TROIS axes jugés séparément : FONCTIONS, FACILITÉ, BEAUTÉ.

Utilisateurs : le gérant (voit tout, décide), la personne du bureau qui reçoit les appels et WhatsApp des clients et ouvre
les tickets, le technicien sur le terrain (téléphone), le client final (page publique de suivi d'un ticket, QR « signaler
une panne » collé sur l'équipement). Petite entreprise : quelques techniciens, des centaines d'installations posées
(panneaux, onduleurs, batteries, pompes solaires), des garanties fabricant à faire jouer, des contrats d'entretien.

Périmètre du module : `backend/django_core/apps/sav`, `frontend/src/pages/sav`, `frontend/src/features/sav`,
`frontend/src/components/sav`, `frontend/src/api/savApi*`. `frontend/src/pages/interventions` appartient aux CHANTIERS
(`docs/ownership.yml`) : hors périmètre. Écrans : `/sav/cockpit`, `/sav` (tickets), `/equipements`, `/sav/contrats`,
`/sav/warranty-claims`, `/sav/kb`, `/sav/problemes`, `/sav/alarmes`, `/sav/action-requise`, `/sav/sla-rapport`,
`/sav/parametres`, `/sav/monitoring`, pages publiques (suivi de ticket, signalement par QR).

## Règle d'ancrage (mot pour mot)
« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

## Lanes d'INVENTAIRE et de TRI (dépôt, lecture seule)
- `docs/CODEMAP.md` §3/§4 d'abord, puis lectures ciblées (Grep, lectures par plages). Chaque affirmation porte son ancre
  `fichier::symbole` (jamais `fichier:ligne`).
- N'écrire QUE le fichier de sa mission. Aucune commande git qui écrit. Aucun code modifié. Pas de Docker, pas de réseau.
- Français simple, phrases courtes, pas de jargon interne inutile. Message final : 15 lignes au plus.
