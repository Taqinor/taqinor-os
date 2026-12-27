# L5 CRM, partie 2 : le suivi commercial — où en est la campagne

Dernière mise à jour : 27/12/2026. Branche des notes : `claude/l5-crm-suivi-notes` (aucune PR, aucun code touché).
Une session neuve reprend par ce fichier, puis lit les fichiers qu'il nomme.

## Fait

| Étape | Fichier | État |
|---|---|---|
| Comprendre | `comprendre/01` à `06`, `lecture_prod_suivi*.py` | fait (code, écrans, production en lecture seule, écrans réels avec le compte Directeur, gestes comptés, douze questions tranchées dans le code) |
| Frontière | `FRONTIERE.md` | accord de la session « Fiche et liste leads CRM » ; demandes D1 à D18 |
| Recherche | `recherche/` (R1-R7, Z1-Z13), `recherche/ROUNDS.md` | sept rounds, arrêt décidé ; trois recontrôles par agents neufs (Z1, Z5, Z10) |
| Synthèse | `SYNTHESE.md` version 4 | 79 exigences (53 fermes, 26 probables), six questions pour le fondateur |
| Contre-lecture | `CONTRE-LECTURE-FINALE.md` | 33 défauts, tous traités dans la version 4 |
| Standards | `STANDARDS-SUIVI.md` | S-01 à S-55 repris de la session fiche ; SS-01 à SS-15 ; C-01 à C-11 acceptées par elle |
| Maquette | `maquette/maquette-suivi.html`, `CHOIX-PRIS.md`, `EXIGENCES-MONTREES.md`, `VERDICT.md` | dessinée, jugée par un second agent (44 tenues, 28 en partie, 0 non tenue, 7 hors maquette) ; dix corrections en cours |
| Tâches | `TACHES.md` | en cours d'écriture |

## À faire, dans l'ordre

1. Relire la maquette corrigée et le cahier des tâches ; les faire contre-lire.
2. Poser au fondateur, EN UNE FOIS avec l'outil de question : les six questions de `SYNTHESE.md` section 6, le choix
   « deux gestes ou quatre gestes », et lui redire les trois consignes relayées (`DEMANDES-RELAYEES.md`).
3. Réserver le plan (`python scripts/plan_claims.py claim`) quand les tâches entrent dans un plan propriétaire.
4. Démarrer deux sessions cloud en Opus (une file serveur, une file écran), fichiers disjoints, une branche chacune,
   la frontière donnée mot pour mot, réveil toutes les 30 minutes. Cette session ne lance aucun agent pour coder.
5. Une PR par lot, la CI juge, `gh pr merge --auto --merge`. Tout lot d'écran est jugé sur l'ERP d'essai avant fusion.
6. À chaque fusion : bilan, coût (`.claude/skills/go-deep/outils/cout_session.py`), dire à la session calepinage quel
   lot attend le déploiement, une ligne pour la commerciale. Cette campagne ne déploie jamais.

## En attente chez d'autres

- Session « Fiche et liste leads CRM » : réponse aux demandes D8 à D14 et au paramètre d'adresse
  (`?lead=<id>&file=suivi&etape=<id>`). Je lui dois les noms exacts des sélecteurs et services pour D1, D2, D5.
- PR #1752 (campagne « Prise en main ») : gèle `models.py`, `views.py`, la fiche et 13 entrées de la table golden.

## Ce qui reste non vérifié

- Les écrans réels n'ont été vus qu'avec le compte Directeur : la lecture du mot de passe des autres comptes d'essai
  par une commande a été refusée par le garde-fou, et je ne l'ai pas contournée. La revue par rôle reste à faire.
- Aucun outil concurrent n'a été essayé ; la comparaison à l'œil avec des écrans de référence n'a pas été faite.
- Vrai téléphone, lecteur d'écran, annulation sur 24 h, vitesse sur 393 lignes.
- En production : l'écart entre 25 et 2 fiches sans suite ; le nombre de numéros invalides (non comptable par
  l'issue) ; l'origine des 100 appels sans issue.
- Le nouveau lead créé sur l'ERP d'essai (id 2308, nom d'essai) n'a reçu aucune étape : pas de planificateur là-bas.

## Coût

27/12, avant la maquette : 94 $ au tarif de l'API (orchestrateur 23 $, 25 agents 71 $ dont 8 $ pour la passe Fable).
Passes Fable utilisées : 1 sur 3 (contre-lecture finale de la synthèse : 4 défauts bloquants, 3 questions qui
rouvraient des décisions déjà prises).

## Mise à jour du 27/12 (après-midi)

- Le fondateur a vu la première maquette (« peut être beaucoup plus jolie »), puis la version redessinée dans le style
  maison (jetons communs `docs/audits/l5-crm-commun/jetons-maquette.css`, branche de la session fiche) : « much better ».
  Recherche de beauté : `recherche/B1`, `B2` ; critique : `maquette/CRITIQUE-BEAUTE.md`. Verdict côte à côte en cours
  (`maquette/VERDICT-BEAUTE.md`).
- Cahier des tâches contre-lu : 65 lots, 200 tâches (`TACHES.md`, section H). À METTRE À JOUR : les lots d'écran
  décrivent encore l'ancien dessin (contrôle et équipe au-dessus de la file, couleurs de `tokens.css`).
- Réponse du fondateur (donnée à la session fiche) : « joint » compte la visite acceptée, un seul nombre partout (Q3
  close ; SS18 porte la définition unique).
- PR 1752 fusionnée le 27/12 à 10:15 UTC : les 22 lots qu'elle retenait sont libres.
- Deux sessions cloud demandées par le fondateur : file serveur (SS01 à SS05), file écran (SE01 à SE04, SE06).
- Réservations prises (`plan_claims.py`, propriétaire `Reda_Laptop/l5-crm-suivi`, à renouveler toutes les 6 h).
- Questions encore à poser au fondateur : Q1, Q2, Q4, Q5, Q6, deux ou quatre gestes, seuil du retard fort
  (5 jours ouvrés), raisons de « Froid », motifs de « Perdue », qui compte comme recrue.
- Promis à la session fiche (son lot S25 l'attend) : `retard_max_par_lead(lead_ids, company, today) -> dict[int, int]`
  dans `crm/cadence_selectors.py` (une requête groupée, jours ouvrés, congés retirés, fiche sans retard absente du
  dictionnaire). À AJOUTER au cahier avec le lot SS09.
