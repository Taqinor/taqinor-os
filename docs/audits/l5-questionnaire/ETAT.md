# L5 questionnaire client — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 08/12/2026 par la session du poste fixe · branche `claude/loving-taussig-e78438`.
**Prochaine action unique** : lire la réponse de Reda au lot de 4 décisions (`contrat.md` § 3), la recopier dans
`docs/claude-memory/`, puis lancer la moitié serveur (contrat d'abord) et la lane de la coque.

## Demande et cadre
- Demande : améliorer le questionnaire envoyé au client — contenu (ce dont le calculateur a vraiment besoin),
  simplicité, et surtout beauté ; niveau L5 nommé par Reda.
- Régime EXISTANT en mode refonte, lu sur `origin/main@5a28fb404` (page de 2 039 lignes, 4 fichiers de tests web,
  propriétaire `web`, plan `docs/WEB_PLAN.md` ; moitié serveur chez `lead`).
- Contrat : `contrat.md` (K1-K14). Conception : `conception.md`. Sources : `recherche.md`,
  `inventaire-calculateur.md`, `inventaire-questionnaire.md`.
- Coût annoncé : 2 tours × 21 points + réserve finale 10 ; quota au départ 33 % (lu le 08/12).
- Poste : 8 cœurs, 19 Go de disque libre → 3 agents à la fois au plus, 1 à 2 avec navigateur.
- Types d'agents légers : fichiers présents dans `.claude/agents/` mais NON offerts dans cette session
  (worktree de bureau) → repli `general-purpose` / `Explore`, lanes de 5 tâches au plus.
- WebKit : installé (`webkit-2388`), il pilote la page (7 captures au tour 0).

## Où sont les choses
- Instrument (faux serveur, pas de pile Docker) : `mock-api.mjs` (port 8791) et `capture.mjs`, copiés ici.
  Lancer : `node mock-api.mjs`, puis dans `apps/web` :
  `PUBLIC_API_BASE=http://127.0.0.1:8791 npx astro dev --host 127.0.0.1 --port 4391` ; captures :
  `TAG=T1 node capture.mjs`. Jetons servis : `res`, `res-prefill`, `pro`, `agri`, `interne`.
  `apps/web/node_modules` = jonction vers celui du dépôt principal (à retirer par `cmd /c rmdir` avant de
  supprimer le worktree).
- Limite dite : le faux serveur ne prouve pas l'écriture sur la fiche du lead ; un passage contre le vrai
  serveur local reste à faire avant le merge (K5).
- Mesures de départ : `mesures-T0.json` ; captures avant et maquettes : `captures/`.
- Claims : `file:docs/WEB_PLAN.md app:web`, tenues par `<poste>/claude/loving-taussig-e78438` (bail 6 h ;
  relâcher après le merge).

## Déroulé
1. Tour 0 (08/12) : régime, poste, quota, trois inventaires (internet, calculateur, page), instrument et captures
   de départ, conception, maquette en deux directions, contrat. Constats de départ vus sur les captures :
   l'en-tête et le pied du site public encadrent le formulaire et la bannière des cookies le recouvre ; les boutons
   radio sont rendus sombres ; jusqu'à 35 contrôles sur un seul écran (agricole) ; cibles de 20 px.

## À dire à Reda dans le rapport final
- Non vu : vrai téléphone, vraie écriture sur une fiche, vrai envoi de photo vers le stockage.
- Références visuelles externes (Typeform, Lemonade, Tesla, Octopus) : non lues par la recherche (accès refusé).
- Ses gestes : choisir la direction visuelle, relire l'arabe, essayer le lien sur son téléphone après fusion.
