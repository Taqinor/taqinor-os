# Chantiers L5 — archive de l’état (tour 0)

Copie mot pour mot de `ETAT.md` à la fin du tour 0 (19/12/2026), déplacée ici au registre du lot 1 pour garder
`ETAT.md` court. Le point de reprise courant est `ETAT.md`.

---

# Chantiers L5 — état de la campagne (à lire EN PREMIER pour reprendre, sur ce poste ou un autre)

Dernière écriture : 19/12/2026 par la session cloud du tour 0 · branche `claude/l5-chantiers-tour0`.
**Prochaine action unique** : la maquette est approuvée (Reda, 19/12). Ouvrir la session suivante avec
`PROMPT-SESSION-SUIVANTE.md` : gel (K10) d'abord, puis contrats et coque.

## Demande et cadre
- Demande de Reda, mot pour mot : voir l'en-tête de `contrat-de-sortie.md`. Consigne ajoutée en cours de session :
  « use a lot of parallel lanes as much as possible to finish asap ».
- Niveau L5, modifié à la demande de Reda (recherche d'utilisateurs étendue, maquette d'abord) · régime EXISTANT lu
  sur `origin/main@29b75c2ca`.
- Contrat de sortie : `contrat-de-sortie.md` (K1 à K17) ; registre : à créer au tour 1 (`registre/`).
- Coût : quota hebdomadaire ILLISIBLE dans une session cloud (l'outil de lecture n'existe que sur le poste). Coût du
  tour 0 : 36 agents (9 recherche web, 4 inventaire, 1 captures, 7 lecture d'avis en sonnet ; 8 maquettes, 1 relecteur
  et 5 corrections en opus ; 1 lane de méthode en sonnet) ; mesure en dollars non faite (`cout_session.py` à lancer sur le poste).
- Poste mesuré : 4 cœurs, 15 Go, 60 Go de disque libres, Docker présent mais non lancé.

## Ce que le tour 0 a produit (tout est dans ce dossier)
| Pièce | Fichier |
|---|---|
| Synthèse : ce que disent les utilisateurs et ce que la maquette en fait | `SYNTHESE.md` |
| Recherche : 9 lanes web (429 pages ouvertes, 1 664 points de donnée) | `recherche/R1` à `R9` |
| Recherche : 21 468 avis App Store de 59 applications, comptés par thème | `recherche/R10-avis-app-store-chiffres.md` |
| Recherche : 2 111 de ces avis lus un par un, 7 groupes | `recherche/R11-avis-A` à `G` |
| Inventaire du serveur, des écrans, des parcours et décisions, de la méthode des L5 précédents | `inventaire/I1` à `I4` |
| Captures « avant » des 13 écrans actuels, et le script pour les refaire | `captures/` |
| Maquette : dix écrans, mêmes fichiers que le canevas | `maquettes/*.dc.html`, `maquettes/canvas.json` |
| Captures des dix écrans de la maquette | `maquettes/captures/` |
| Brief des maquettes (format, règles, données d'exemple) | `maquettes/BRIEF-MAQUETTES.md` |
| Relecture n° 1 par un relecteur neuf (19 incohérences entre écrans) et les corrections appliquées | `maquettes/RELECTURE-1.md`, `maquettes/CORRECTIONS-1.md` |
| Contrat de sortie et lot de décisions D1 à D8 | `contrat-de-sortie.md` |

Canevas de la maquette (privé, compte de Reda) : https://claude.ai/artifact/1UjfV2pdnNcKfVC2SxeLth

## Ce qui n'est PAS fait (L5, dans l'ordre où le faire)
1. ~~Réponses de Reda~~ : D1 répondue le 19/12 (la maquette fait foi, sans retouche). Restent à confirmer, sans
   bloquer : N = 7 jours (D4), suivi continu éteint (D7), « Nouveau chantier » pour le Directeur seul (D8).
2. **Gel (K10)** : goldens des étapes, des gardes, des refus et des effets de chaque étape, enregistrés sur le commit
   intact, verrouillés en CI. Une lane, sonnet, avant tout code.
3. **Lecture de la CI** contre le périmètre (quel job lit vraiment le module) et **claims** des plans
   (`PLAN_AUDIT_CHANTIERS.md`, `PLAN_AUDIT_TRANSVERSE.md`). Non faits : cette session n'a écrit que des documents.
4. **Découpe en tâches**, la COQUE d'abord (bandeau, rail à cinq vues, cartes, frise des sept étapes, « prochaine
   action »), puis un écran par tâche jugeable face à sa maquette. Tâches v3 dans `PLAN_AUDIT_CHANTIERS.md`.
5. **Contrat d'abord** pour les quatre moitiés serveur neuves (écran du matin, matériel de tous les chantiers, argent
   de la fiche, fil du chantier) : `apps/installations/contract_samples/*.json` seuls sur `main` (PACT10).
6. **Tours de relecteurs** sur le produit réel (pile de revue, poste seulement), WebKit pour le téléphone, semaine
   simulée (le module a un rythme : poses, rappels, relances), puis l'étape de vraie vie avec Reda.

## Points de vigilance déjà connus
- 48 comportements figés par décision (`inventaire/I3` §2). Les plus exposés par la maquette : le Directeur n'est
  jamais bloqué (dialogue commun « Passer outre »), « Matériel commandé » veut dire bons de commande ENVOYÉS, planifier
  exige l'acompte encaissé, le technicien ne voit aucun prix, le GPS n'est jamais à l'insu.
- Le 23/11 l'ERP ne voyait ni les paiements ni le stock réel : « encaissé », « à encaisser » et « matériel complet »
  seront faux en production tant que ces saisies ne sont pas faites. La maquette ne doit pas cacher ce manque : un
  chiffre sans donnée dit « à renseigner ».
- 99 méthodes du serveur n'ont aucun écran (`inventaire/I1` §6) : plusieurs écrans de la maquette ont déjà leur moitié
  serveur (besoin en matériel, frise, temps des équipes, suggestion de créneau, taux de ponctualité). À vérifier une à
  une avant d'écrire du serveur neuf.
- Le serveur a deux calculs du retard (liste des chantiers, pilotage) : à réunir avant d'afficher « 2 en retard »
  (règle « un seul chiffre par valeur »).
- La maquette montre des fonctions que le serveur n'a pas : indisponibilités d'équipe dans le planning (les modèles
  existent sans route), météo, confirmation de la date par le client, choix de trois photos pour le client, alerte
  « client sans nouvelle ». Chacune est une décision de produit (D3 à D5) avant d'être une tâche.

## Leçons du tour 0 (pour la prochaine recherche)
- Le brief des maquettes portait un jour faux (« vendredi 19 décembre » : le 19/12/2026 est un samedi) et deux comptes
  contradictoires ; huit lanes l'ont recopié. Un relecteur neuf l'a trouvé en croisant les dix écrans. Vérifier les
  dates et les comptes des données d'exemple par une commande AVANT de lancer les lanes, et garder la relecture
  croisée : la maquette jugée « prête » par ses auteurs avait 19 incohérences.
- Capterra, G2, GetApp, Software Advice, TrustRadius et Reddit sont fermés aux outils de recherche ; le quota de
  recherche est partagé entre les lanes et s'épuise vers la vingtième requête de chacune. Le flux public des avis de
  l'App Store, lui, répond sans limite : 26 208 avis en dix minutes. Commencer par lui.
- Deux lanes ont partagé le même dossier temporaire et se sont écrasé un fichier de travail : donner à chaque lane un
  sous-dossier à son nom.
