# L5 questionnaire client — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 08/12/2026 par la session du poste fixe · branche `claude/loving-taussig-e78438`.
**Prochaine action unique** : plier la branche `l5q-pro` (parcours pro, QCL4 à cocher au pliage), rejouer les
tests web, puis la recette serveur réel pro + agricole, puis le tour 1 de relecteurs neufs.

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

2. Décisions de Reda (08/12) : direction « Cinéma », montant d'abord, surface et âge du toit retirés, question
   batterie ajoutée (`docs/claude-memory/questionnaire-client-l5.md`).
3. Construction (08/12), PR #1647 : coque + blocs + parcours résidentiel (QCL1-3) ; moitié serveur (trois colonnes
   écrites : créneau chauffe-eau, statut VE, batterie souhaitée) ; corrections R0-1 à R0-8 (`registre.md`) ;
   parcours agricole plié à 6578f1318b (QCL5) — `compteEtape` compte les questions principales et suit les
   embranchements `quand`. Parcours pro : branche `l5q-pro` (cc76c3fa09, f9f54407f4), pas encore pliée.
4. Recette serveur réel : pile jetable `l5quest` (http://127.0.0.1:8031, base `l5quest`, worktree `l5quest-pile`),
   détail et démontage dans le scratchpad `pile/README.md` ; résidentiel prouvé (lead 2421), pro et agricole à faire.
5. Ouvert : R0-9 (une note de chatter par envoi, côté serveur) ; R0-8 partiel (tanwin arabe sous WebKit-Windows,
   vrai Safari non vu) ; `docs/money-fields-audit.md` et `docs/on-delete-financial-audit.md` modifiés par une garde
   locale : NE PAS les commiter.

6. Tour 1 (08/12 soir) : quatre relecteurs neufs (A particulier, B agricole, C pro, D contre-vérification), critique
   adverse du serveur ; corrections pliées en quatre lanes (coque, particulier + styles, agricole, pro). Parcours pro
   raccourci de 33 à 13 écrans (questions non lues par le calcul regroupées dans un dernier écran facultatif).
   Serveur : une seule note et une seule notification par section, prix du carburant et sa date remis à zéro avec la
   pompe, 60 envois par minute (serveur et relais du site). R0-9 fermé.
7. Recettes vrai serveur (pile `l5quest`) : particulier, agricole, pro raccourci (leads 2504, 2507, 2508, 2501) —
   vertes, fiche lue champ par champ. 135 tests Django verts en local sur 5 modules ; vitest 528 verts ; build et
   `npm run check` verts à bd019a3ee1.
8. Restes S4 non bloquants : voir la fin de `registre.md` (total d'étapes agricole qui rétrécit en route, ligne
   Position du récapitulatif arabe, libellés lecteur d'écran « forage », flèche retour depuis un écran ouvert par le
   récapitulatif, montant en DH proposé à une usine avant que sa tension soit connue, poids de police sous
   WebKit-Windows — à juger sur le vrai iPhone de Reda).

## À dire à Reda dans le rapport final
- Non vu : vrai téléphone, vraie écriture sur une fiche, vrai envoi de photo vers le stockage.
- Références visuelles externes (Typeform, Lemonade, Tesla, Octopus) : non lues par la recherche (accès refusé).
- Ses gestes : choisir la direction visuelle, relire l'arabe, essayer le lien sur son téléphone après fusion.
