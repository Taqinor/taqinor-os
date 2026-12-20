# Lot P4 — carte des rejeux ACAL490, ACAL1031, ACAL351

Fait par le rejeu de lot P4 (branche `lot50/rr-4`). Les scripts sont des rejeux isolés (pas des specs Playwright), en LECTURE SEULE, jamais lancés par la CI : voir `README.md`. Outils locaux : `lotP4-outils.mjs`.

Table « id couvert -> enregistrement » : produite par un script de dépouillement des `docs/audits/acceptation/ACAL/*.md` et `*.results.json` (champ `couvre:`). Un id est « couvert » quand un enregistrement de verdict PASS le cite dans `couvre` sans étape FAIL pour cet id. Les enregistrements de même jour sont classés par empreinte, pas par heure : la colonne FAIL signale les ids à relire, elle ne dit pas lequel est le plus récent.

## ACAL490

ACAL490: 99 ids; couverts par un enregistrement PASS : 81; jamais couverts : 18; couverts mais contredits par un FAIL (plus tard ou plus tôt) : 48

### ACAL490 — ids restants : script::clause ou « Non automatisables » (18)

| id | script::clause | ou non automatisable, pourquoi |
|---|---|---|
| ACAL382 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL383 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL384 | | base visuelle `calepinage-visuel.spec.js` : captures relues par l'orchestrateur, hors rejeu |
| ACAL385 | | spec de mesures `calepinage-mesures-ecran.spec.js` (base `.baseline.json`) : non reproductible par script |
| ACAL386 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL387 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL388 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL389 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL390 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL391 | | aucun écran : preuve par test, contrat ou garde (PD « n/a ») |
| ACAL434 | `lotP4-atelier-erp::ACAL434 (2 clauses)` | |
| ACAL437 | `lotP4-atelier-erp::ACAL437` | |
| ACAL447 | `lotP4-atelier-erp::ACAL447` | |
| ACAL454 | | « preuve = ACAL455 » |
| ACAL474 | | API seulement, banc hors ligne |
| ACAL479 | | garde statique |
| ACAL480 | | test unitaire ; le chiffre à l'écran est rejoué par ACAL490 avec les projets d'or |
| ACAL481 | | garde statique ; le geste Annuler est joué par ACAL490 (Ctrl+Z détruit un état de brouillon : geste manuel) |

### ACAL490 — ids déjà couverts : enregistrement(s) PASS | FAIL à relire

| ids | enregistrement(s) PASS | enregistrement(s) FAIL ou écart |
|---|---|---|
| ACAL392 | 2026-11-21-1b556ddd9, 2026-11-21-1ec49bce7 | 2026-11-21-e637e48d6 |
| ACAL393 à ACAL399 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL400 | 2026-11-21-1b556ddd9, 2026-11-21-1ec49bce7 | 2026-11-21-e637e48d6 |
| ACAL401 à ACAL402 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL403 | 2026-11-21-1b556ddd9, 2026-11-21-1ec49bce7 | 2026-11-21-e637e48d6 |
| ACAL404 | 2026-12-15-b41ddcea3 | - |
| ACAL405 à ACAL410 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL411 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL412 à ACAL417 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL418 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL419 à ACAL420 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL421 | 2026-11-21-51c1fdb5e | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL422 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL423 | 2026-12-15-2c95c8894 | - |
| ACAL424 à ACAL425 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL426 | 2026-11-21-1ec49bce7 | - |
| ACAL427 | 2026-11-23-bfb859c90 | - |
| ACAL428 à ACAL429 | 2026-12-05-2a28c75b2 | - |
| ACAL430 | 2026-11-23-bfb859c90 | - |
| ACAL431 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL432 | 2026-12-15-2c95c8894 | - |
| ACAL433 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL435 à ACAL436 | 2026-12-05-2a28c75b2 | - |
| ACAL438 | 2026-11-23-bfb859c90 | - |
| ACAL439 | 2026-11-21-c6b1010de | 2026-11-21-89df2145c |
| ACAL440 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL441 | 2026-12-06-702c2e3f5 | - |
| ACAL442 | 2026-12-05-2a28c75b2 | - |
| ACAL443 à ACAL444 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL445 | 2026-11-21-1ec49bce7 | - |
| ACAL446 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL448 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL449 | 2026-12-05-2a28c75b2 | - |
| ACAL450 | 2026-12-15-c27969ee1 | - |
| ACAL451 à ACAL452 | 2026-11-21-1ec49bce7 | - |
| ACAL453 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL455 à ACAL456 | 2026-11-21-1ec49bce7 | - |
| ACAL458 | 2026-12-05-2a28c75b2 | - |
| ACAL459 à ACAL460 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL461 à ACAL463 | 2026-11-21-1ec49bce7 | - |
| ACAL465 | 2026-11-21-1ec49bce7 | - |
| ACAL466 | 2026-12-06-702c2e3f5 | - |
| ACAL467 à ACAL468 | 2026-11-21-1ec49bce7 | - |
| ACAL469 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL470 | 2026-12-18-7e84c1b46 | - |
| ACAL472 | 2026-11-21-c6b1010de | 2026-11-21-7d558ea59, 2026-11-21-89df2145c |
| ACAL475 | 2026-11-21-1b556ddd9, 2026-11-21-1ec49bce7 | 2026-11-21-e637e48d6 |
| ACAL477 | 2026-11-21-1ec49bce7 | - |
| ACAL478 | 2026-11-23-bfb859c90 | - |
| ACAL482 | 2026-11-21-c6b1010de | 2026-11-21-89df2145c |
| ACAL485 | 2026-11-21-1ec49bce7, 2026-11-21-fc1b069a5 | - |
| ACAL488 | 2026-11-21-1b556ddd9 | 2026-11-21-e637e48d6 |
| ACAL489 | 2026-11-21-fc1b069a5 | - |

## ACAL1031

ACAL1031: 471 ids; couverts par un enregistrement PASS : 323; jamais couverts : 148; couverts mais contredits par un FAIL (plus tard ou plus tôt) : 0

### ACAL1031 — ids restants : script::clause ou « Non automatisables » (148)

| id | script::clause | ou non automatisable, pourquoi |
|---|---|---|
| ACAL487 | | tâche GATED (la page hôte de la vue 3D publique n'est pas routée) |
| ACAL496 | | geste sur la carte ou le canevas (tracé, survol, Ctrl+Z, injection d'une valeur) : aucun repère assez sûr pour un script |
| ACAL505 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL506 | `lotP4-atelier-erp::ACAL506` | |
| ACAL512 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL514 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL517 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL521 | | la spec WebKit EST la preuve ; WebKit n'est pas installé ici |
| ACAL526 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL528 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL530 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL533 | `lotP4-atelier-erp::ACAL533` | |
| ACAL534 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL547 | `lotP4-atelier-erp::ACAL547` | |
| ACAL549 | `lotP4-atelier-erp::ACAL549` | |
| ACAL555 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL557 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL558 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL563 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL564 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL567 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL571 | | la preuve passe par une écriture (saisie enregistrée, import de fichier, création de donnée) : le socle ne la joue pas |
| ACAL573 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL581 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL583 | | absent du plan (ligne introuvable) |
| ACAL584 | | geste « alignement Centre » puis Ctrl+Z sur le canevas : geste sur la carte ou le canevas (tracé, survol, Ctrl+Z, injection d'une valeur) : aucun repère assez sûr pour un script |
| ACAL586 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL587 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL589 | | réseau coupé (Hors connexion) dans « Ma journée » sur téléphone : geste manuel, pincement sur vrai téléphone pour Reda |
| ACAL590 | | téléchargement du PDF du plan de pose et lecture imprimée en A4 (juger à 1 m) : manuel |
| ACAL597 | | la preuve passe par une écriture (saisie enregistrée, import de fichier, création de donnée) : le socle ne la joue pas |
| ACAL599 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL611 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL614 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL615 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL616 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL618 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL620 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL626 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL629 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL645 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL646 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL648 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL649 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL650 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL657 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL658 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL659 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL661 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL662 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL663 | | la preuve passe par une écriture (saisie enregistrée, import de fichier, création de donnée) : le socle ne la joue pas |
| ACAL665 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL666 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL669 | | l'enregistrement puis le rechargement écrivent un réglage de société, bloqué par le socle |
| ACAL670 | | la preuve passe par une écriture (saisie enregistrée, import de fichier, création de donnée) : le socle ne la joue pas |
| ACAL676 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL700 | `lotP4-resultats-pompage::ACAL700 (2 clauses)` | |
| ACAL703 | `lotP4-resultats-pompage::ACAL703` | |
| ACAL709 | `lotP4-resultats-pompage::ACAL709` | |
| ACAL718 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL726 | `lotP4-resultats-pompage::ACAL726 (bouton lu ; « Joindre » = écriture, non joué)` | |
| ACAL729 | | geste sur la carte ou le canevas (tracé, survol, Ctrl+Z, injection d'une valeur) : aucun repère assez sûr pour un script |
| ACAL734 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL737 | `lotP4-resultats-pompage::ACAL737` | |
| ACAL743 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL747 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL764 | | la preuve passe par une écriture (saisie enregistrée, import de fichier, création de donnée) : le socle ne la joue pas |
| ACAL780 | | la preuve passe par une écriture (saisie enregistrée, import de fichier, création de donnée) : le socle ne la joue pas |
| ACAL792 | `lotP4-resultats-pompage::ACAL792 (lecture ; enregistrer une fenêtre = geste manuel)` | |
| ACAL804 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL805 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL806 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL807 | `lotP4-resultats-pompage::ACAL807` | |
| ACAL808 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL809 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL810 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL812 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL813 | `lotP4-resultats-pompage::ACAL813 (liste des 12 mois lue ; lancer le balayage = geste manuel)` | |
| ACAL814 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL815 | `lotP4-resultats-pompage::ACAL815 (cartes empilées lues ; le calcul avec heures de demande = geste manuel)` | |
| ACAL816 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL818 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL819 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL821 | `lotP4-resultats-pompage::ACAL821 (groupe lu ; ajouter 4 pompes et calculer = geste manuel)` | |
| ACAL834 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL836 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL838 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL839 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL842 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL843 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL845 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL846 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL853 | `lotP4-atelier-erp::ACAL853` | |
| ACAL858 | `lotP4-resultats-pompage::ACAL858` | |
| ACAL864 | `lotP4-resultats-pompage::ACAL864` | |
| ACAL865 | `lotP4-resultats-pompage::ACAL865` | |
| ACAL869 | `lotP4-atelier-erp::ACAL869` | |
| ACAL870 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL876 | | geste sur la carte ou le canevas (tracé, survol, Ctrl+Z, injection d'une valeur) : aucun repère assez sûr pour un script |
| ACAL886 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL890 | | mesure de fluidité à 2 000 / 5 000 / 10 000 modules, fichier commis : banc de mesure, pas un rejeu |
| ACAL891 | | geste sur la carte ou le canevas (tracé, survol, Ctrl+Z, injection d'une valeur) : aucun repère assez sûr pour un script |
| ACAL903 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL911 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL913 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL922 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL927 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL929 | | absent du plan (ligne introuvable) |
| ACAL935 | `lotP4-resultats-pompage::ACAL935 (lecture du résumé ; le cadre « Générer le devis » écrit : manuel)` | |
| ACAL938 | `lotP4-resultats-pompage::ACAL938` | |
| ACAL942 | `lotP4-resultats-pompage::ACAL942 (motif lu ; « Enregistrer » puis fiche « Oui » = manuel)` | |
| ACAL968 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL973 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL976 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL983 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL985 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL986 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL990 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL991 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL992 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL996 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL997 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL998 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL999 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL1000 | | commande sur une copie anonymisée de la production : pas de script de navigateur |
| ACAL1005 | | contrat seul |
| ACAL1008 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL1009 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1011 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1026 | | absent du plan (ligne introuvable) |
| ACAL1029 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1032 | | geste sur la carte ou le canevas (tracé, survol, Ctrl+Z, injection d'une valeur) : aucun repère assez sûr pour un script |
| ACAL1033 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL1041 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1049 | | réponses de fournisseur enregistrées : preuve par test, pas d'écran |
| ACAL1050 | | réponses de fournisseur enregistrées : preuve par test, pas d'écran |
| ACAL1081 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1113 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL1114 | | preuve par l'API seulement (POST de calcul) : pas d'écran |
| ACAL1145 | | lecture interne ; rejouée par ACAL922 (409 `confirmation_taille`) |
| ACAL1169 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1170 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1172 | | commande `seed_catalogue` à passer avant (pas de script de navigateur) |
| ACAL1187 | | PD « n/a » ou preuve hors écran (contrat, test unitaire, garde statique, calcul serveur) : rien à jouer dans le navigateur |
| ACAL1188 | `lotP4-resultats-pompage::ACAL1188` | |
| ACAL1189 | | garde CI : `ACAL478 budget du mode guidé`, jouée par la CI e2e |
| ACAL1195 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |
| ACAL1196 | | la preuve est une génération de devis ou de PDF sur la copie de revue (écriture ; niveau de règles 15 forcé tant qu'ACAL1001 n'a pas activé le niveau) : geste de l'orchestrateur |

### ACAL1031 — ids déjà couverts : enregistrement(s) PASS | FAIL à relire

| ids | enregistrement(s) PASS | enregistrement(s) FAIL ou écart |
|---|---|---|
| ACAL492 à ACAL493 | 2026-12-05-2a28c75b2 | - |
| ACAL494 | 2026-11-23-bfb859c90 | - |
| ACAL495 | 2026-12-06-702c2e3f5 | - |
| ACAL497 à ACAL498 | 2026-12-06-1467ffc60 | - |
| ACAL499 | 2026-12-06-702c2e3f5 | - |
| ACAL500 | 2026-12-06-c1ac88ed8 | - |
| ACAL501 | 2026-12-06-702c2e3f5 | - |
| ACAL502 | 2026-12-05-2a28c75b2 | - |
| ACAL503 | 2026-11-23-bfb859c90 | - |
| ACAL504 | 2026-12-05-2a28c75b2 | - |
| ACAL507 | 2026-11-23-bfb859c90 | - |
| ACAL508 | 2026-12-18-7e84c1b46 | - |
| ACAL509 à ACAL511 | 2026-12-05-2a28c75b2 | - |
| ACAL513 | 2026-11-23-bfb859c90 | - |
| ACAL515 | 2026-12-18-7e84c1b46 | - |
| ACAL516 | 2026-11-23-bfb859c90 | - |
| ACAL518 à ACAL519 | 2026-11-23-bfb859c90 | - |
| ACAL520 | 2026-12-05-2a28c75b2 | - |
| ACAL527 | 2026-12-05-2a28c75b2 | - |
| ACAL529 | 2026-12-05-2a28c75b2 | - |
| ACAL531 | 2026-11-23-bfb859c90 | - |
| ACAL535 à ACAL537 | 2026-11-23-bfb859c90 | - |
| ACAL546 | 2026-12-18-7e84c1b46 | - |
| ACAL548 | 2026-11-23-bfb859c90 | - |
| ACAL550 | 2026-11-23-bfb859c90 | - |
| ACAL551 | 2026-12-18-7e84c1b46 | - |
| ACAL552 | 2026-12-06-c1ac88ed8 | - |
| ACAL553 | 2026-12-06-702c2e3f5 | - |
| ACAL554 | 2026-12-15-19b2535bc | - |
| ACAL559 à ACAL560 | 2026-11-23-bfb859c90 | - |
| ACAL561 | 2026-12-05-2a28c75b2 | - |
| ACAL562 | 2026-12-06-702c2e3f5 | - |
| ACAL565 à ACAL566 | 2026-12-05-2a28c75b2 | - |
| ACAL568 | 2026-12-05-2a28c75b2 | - |
| ACAL569 | 2026-12-15-bdcd40f2b | - |
| ACAL572 | 2026-12-05-2a28c75b2 | - |
| ACAL574 | 2026-12-15-b41ddcea3 | - |
| ACAL575 à ACAL576 | 2026-11-23-bfb859c90 | - |
| ACAL577 | 2026-12-18-1cf02c8f3 | - |
| ACAL578 | 2026-12-15-995559b88 | - |
| ACAL579 | 2026-12-15-b353fe5d6 | - |
| ACAL580 | 2026-12-05-2a28c75b2 | - |
| ACAL582 | 2026-11-23-bfb859c90 | - |
| ACAL585 | 2026-12-05-2a28c75b2 | - |
| ACAL588 | 2026-12-18-1cf02c8f3 | - |
| ACAL591 | 2026-12-18-4006c65d8 | - |
| ACAL592 à ACAL594 | 2026-12-05-2a28c75b2 | - |
| ACAL595 | 2026-12-15-2c95c8894 | - |
| ACAL596 | 2026-11-23-bfb859c90 | - |
| ACAL598 | 2026-12-05-2a28c75b2 | - |
| ACAL600 | 2026-12-05-2a28c75b2 | - |
| ACAL601 à ACAL606 | 2026-11-23-bfb859c90 | - |
| ACAL607 | 2026-12-05-2a28c75b2 | - |
| ACAL608 à ACAL609 | 2026-11-23-bfb859c90 | - |
| ACAL610 | 2026-12-05-2a28c75b2 | - |
| ACAL612 à ACAL613 | 2026-11-23-bfb859c90 | - |
| ACAL617 | 2026-11-23-bfb859c90 | - |
| ACAL619 | 2026-12-05-2a28c75b2 | - |
| ACAL627 à ACAL628 | 2026-12-05-2a28c75b2 | - |
| ACAL630 à ACAL635 | 2026-11-23-bfb859c90 | - |
| ACAL636 | 2026-12-15-bdcd40f2b | - |
| ACAL641 | 2026-11-23-bfb859c90 | - |
| ACAL642 | 2026-12-15-b41ddcea3 | - |
| ACAL643 | 2026-12-05-2a28c75b2 | - |
| ACAL647 | 2026-12-05-2a28c75b2 | - |
| ACAL664 | 2026-12-18-1cf02c8f3 | - |
| ACAL667 à ACAL668 | 2026-12-05-2a28c75b2 | - |
| ACAL671 à ACAL674 | 2026-11-23-bfb859c90 | - |
| ACAL675 | 2026-12-05-2a28c75b2 | - |
| ACAL677 | 2026-11-23-bfb859c90 | - |
| ACAL678 | 2026-12-18-1cf02c8f3 | - |
| ACAL685 | 2026-11-23-bfb859c90 | - |
| ACAL686 à ACAL687 | 2026-12-05-2a28c75b2 | - |
| ACAL692 | 2026-12-06-1467ffc60 | - |
| ACAL693 | 2026-12-06-702c2e3f5 | - |
| ACAL694 | 2026-12-06-1467ffc60 | - |
| ACAL695 | 2026-11-23-bfb859c90 | - |
| ACAL696 | 2026-12-18-1cf02c8f3 | - |
| ACAL697 | 2026-12-05-2a28c75b2 | - |
| ACAL698 | 2026-12-18-468c68aba | - |
| ACAL699 | 2026-12-15-2c95c8894 | - |
| ACAL701 | 2026-12-15-bdcd40f2b | - |
| ACAL702 | 2026-12-05-2a28c75b2 | - |
| ACAL704 | 2026-12-15-bdcd40f2b | - |
| ACAL705 à ACAL708 | 2026-12-05-2a28c75b2 | - |
| ACAL710 | 2026-12-18-468c68aba | - |
| ACAL711 à ACAL712 | 2026-12-06-1467ffc60 | - |
| ACAL713 | 2026-11-23-bfb859c90 | - |
| ACAL714 | 2026-12-05-2a28c75b2 | - |
| ACAL715 | 2026-11-23-bfb859c90 | - |
| ACAL716 | 2026-12-06-702c2e3f5 | - |
| ACAL717 | 2026-12-18-7e84c1b46 | - |
| ACAL719 | 2026-12-06-c1ac88ed8 | - |
| ACAL720 | 2026-11-23-bfb859c90 | - |
| ACAL721 à ACAL722 | 2026-12-05-2a28c75b2 | - |
| ACAL723 | 2026-12-18-1cf02c8f3 | - |
| ACAL724 | 2026-12-15-bdcd40f2b | - |
| ACAL725 | 2026-12-05-2a28c75b2 | - |
| ACAL727 | 2026-11-23-bfb859c90 | - |
| ACAL728 | 2026-12-05-2a28c75b2 | - |
| ACAL730 | 2026-12-05-2a28c75b2 | - |
| ACAL731 | 2026-12-15-bdcd40f2b | - |
| ACAL732 à ACAL733 | 2026-12-05-2a28c75b2 | - |
| ACAL735 à ACAL736 | 2026-12-05-2a28c75b2 | - |
| ACAL738 | 2026-12-05-2a28c75b2 | - |
| ACAL740 | 2026-11-23-bfb859c90 | - |
| ACAL742 | 2026-11-23-bfb859c90 | - |
| ACAL744 | 2026-12-15-2c95c8894 | - |
| ACAL745 | 2026-11-23-bfb859c90 | - |
| ACAL746 | 2026-12-04-2a28c75b2 | - |
| ACAL748 | 2026-12-05-2a28c75b2 | - |
| ACAL749 à ACAL750 | 2026-11-23-bfb859c90 | - |
| ACAL751 | 2026-12-06-702c2e3f5 | - |
| ACAL752 | 2026-12-05-2a28c75b2 | - |
| ACAL753 | 2026-11-23-bfb859c90 | - |
| ACAL754 | 2026-12-18-1cf02c8f3 | - |
| ACAL755 | 2026-12-05-2a28c75b2 | - |
| ACAL756 | 2026-12-18-1cf02c8f3 | - |
| ACAL757 | 2026-12-05-2a28c75b2 | - |
| ACAL758 à ACAL759 | 2026-11-23-bfb859c90 | - |
| ACAL760 | 2026-12-15-2c95c8894 | - |
| ACAL761 | 2026-12-05-2a28c75b2 | - |
| ACAL762 à ACAL763 | 2026-11-23-bfb859c90 | - |
| ACAL767 | 2026-12-18-4006c65d8 | - |
| ACAL768 à ACAL771 | 2026-11-23-bfb859c90 | - |
| ACAL772 à ACAL773 | 2026-12-05-2a28c75b2 | - |
| ACAL774 | 2026-12-15-bdcd40f2b | - |
| ACAL776 à ACAL778 | 2026-11-23-bfb859c90 | - |
| ACAL779 | 2026-12-05-2a28c75b2 | - |
| ACAL781 | 2026-12-18-468c68aba | - |
| ACAL782 à ACAL784 | 2026-11-23-bfb859c90 | - |
| ACAL786 à ACAL787 | 2026-11-23-bfb859c90 | - |
| ACAL788 | 2026-12-18-468c68aba | - |
| ACAL789 | 2026-11-23-bfb859c90 | - |
| ACAL790 | 2026-12-06-1467ffc60 | - |
| ACAL791 | 2026-11-23-bfb859c90 | - |
| ACAL793 à ACAL795 | 2026-11-23-bfb859c90 | - |
| ACAL796 | 2026-12-05-2a28c75b2 | - |
| ACAL797 à ACAL799 | 2026-11-23-bfb859c90 | - |
| ACAL800 | 2026-12-06-1467ffc60 | - |
| ACAL801 | 2026-11-23-bfb859c90 | - |
| ACAL802 | 2026-12-05-2a28c75b2 | - |
| ACAL803 | 2026-11-23-bfb859c90 | - |
| ACAL811 | 2026-12-05-2a28c75b2 | - |
| ACAL817 | 2026-12-15-995559b88 | - |
| ACAL820 | 2026-12-18-7e84c1b46 | - |
| ACAL822 | 2026-11-23-bfb859c90 | - |
| ACAL824 | 2026-12-05-2a28c75b2 | - |
| ACAL827 | 2026-11-23-bfb859c90 | - |
| ACAL828 | 2026-12-15-2c95c8894 | - |
| ACAL829 à ACAL830 | 2026-11-23-bfb859c90 | - |
| ACAL831 | 2026-12-15-995559b88 | - |
| ACAL832 | 2026-12-06-702c2e3f5 | - |
| ACAL833 | 2026-11-23-bfb859c90 | - |
| ACAL835 | 2026-12-18-1cf02c8f3 | - |
| ACAL837 | 2026-12-05-2a28c75b2 | - |
| ACAL840 | 2026-12-06-702c2e3f5 | - |
| ACAL847 | 2026-12-18-468c68aba | - |
| ACAL848 | 2026-11-23-bfb859c90 | - |
| ACAL851 | 2026-12-18-7e84c1b46 | - |
| ACAL852 | 2026-12-05-2a28c75b2 | - |
| ACAL854 à ACAL857 | 2026-11-23-bfb859c90 | - |
| ACAL859 à ACAL861 | 2026-12-05-2a28c75b2 | - |
| ACAL862 | 2026-11-23-bfb859c90 | - |
| ACAL863 | 2026-12-15-2c95c8894 | - |
| ACAL866 | 2026-12-15-b353fe5d6 | - |
| ACAL867 | 2026-12-18-7aea1c53c | - |
| ACAL868 | 2026-12-06-702c2e3f5 | - |
| ACAL871 à ACAL872 | 2026-12-05-2a28c75b2 | - |
| ACAL873 | 2026-12-18-4006c65d8 | - |
| ACAL874 | 2026-12-18-7e84c1b46 | - |
| ACAL875 | 2026-12-18-4006c65d8 | - |
| ACAL877 | 2026-12-15-2c95c8894 | - |
| ACAL878 | 2026-12-18-7e84c1b46 | - |
| ACAL879 | 2026-12-06-702c2e3f5 | - |
| ACAL880 | 2026-11-23-bfb859c90 | - |
| ACAL883 | 2026-12-06-702c2e3f5 | - |
| ACAL884 à ACAL885 | 2026-12-15-2c95c8894 | - |
| ACAL887 à ACAL888 | 2026-11-23-bfb859c90 | - |
| ACAL889 | 2026-12-05-2a28c75b2 | - |
| ACAL892 | 2026-11-23-bfb859c90 | - |
| ACAL893 | 2026-12-15-995559b88 | - |
| ACAL894 | 2026-11-23-bfb859c90 | - |
| ACAL895 | 2026-12-18-7e84c1b46 | - |
| ACAL896 à ACAL897 | 2026-11-23-bfb859c90 | - |
| ACAL901 à ACAL902 | 2026-12-05-2a28c75b2 | - |
| ACAL904 | 2026-11-22-41cd61bd9 | - |
| ACAL906 | 2026-12-06-702c2e3f5 | - |
| ACAL912 | 2026-12-05-2a28c75b2 | - |
| ACAL914 | 2026-11-23-bfb859c90 | - |
| ACAL915 | 2026-11-23-bfb859c90, 2026-12-05-2a28c75b2 | - |
| ACAL916 | 2026-12-05-2a28c75b2 | - |
| ACAL918 | 2026-12-05-2a28c75b2 | - |
| ACAL923 | 2026-11-23-bfb859c90 | - |
| ACAL925 | 2026-12-06-c1ac88ed8 | - |
| ACAL926 | 2026-11-23-bfb859c90 | - |
| ACAL928 | 2026-11-23-bfb859c90 | - |
| ACAL934 | 2026-12-06-702c2e3f5 | - |
| ACAL937 | 2026-11-23-bfb859c90 | - |
| ACAL939 à ACAL940 | 2026-11-23-bfb859c90 | - |
| ACAL945 | 2026-11-23-bfb859c90 | - |
| ACAL946 | 2026-12-05-2a28c75b2 | - |
| ACAL947 | 2026-11-23-bfb859c90 | - |
| ACAL948 à ACAL949 | 2026-12-05-2a28c75b2 | - |
| ACAL950 à ACAL952 | 2026-11-23-bfb859c90 | - |
| ACAL954 à ACAL955 | 2026-11-23-bfb859c90 | - |
| ACAL956 à ACAL957 | 2026-12-05-2a28c75b2 | - |
| ACAL958 | 2026-11-23-bfb859c90 | - |
| ACAL959 | 2026-12-05-2a28c75b2 | - |
| ACAL960 | 2026-11-23-bfb859c90 | - |
| ACAL961 | 2026-12-05-2a28c75b2 | - |
| ACAL962 | 2026-12-18-4006c65d8 | - |
| ACAL963 à ACAL964 | 2026-12-05-2a28c75b2 | - |
| ACAL965 à ACAL966 | 2026-11-23-bfb859c90 | - |
| ACAL967 | 2026-12-18-7e84c1b46 | - |
| ACAL969 | 2026-12-05-2a28c75b2 | - |
| ACAL970 | 2026-12-15-2c95c8894 | - |
| ACAL971 | 2026-11-23-bfb859c90 | - |
| ACAL972 | 2026-12-05-2a28c75b2 | - |
| ACAL974 | 2026-12-05-2a28c75b2 | - |
| ACAL975 | 2026-11-23-bfb859c90 | - |
| ACAL977 | 2026-12-05-2a28c75b2 | - |
| ACAL978 | 2026-11-23-bfb859c90 | - |
| ACAL979 | 2026-12-06-702c2e3f5 | - |
| ACAL980 | 2026-12-15-2c95c8894 | - |
| ACAL981 | 2026-12-15-bdcd40f2b | - |
| ACAL982 | 2026-12-15-19b2535bc | - |
| ACAL984 | 2026-12-18-1cf02c8f3 | - |
| ACAL987 | 2026-12-15-995559b88 | - |
| ACAL988 à ACAL989 | 2026-11-22-41cd61bd9 | - |
| ACAL993 | 2026-12-18-1cf02c8f3 | - |
| ACAL994 | 2026-12-15-2c95c8894 | - |
| ACAL995 | 2026-12-18-468c68aba | - |
| ACAL1002 | 2026-12-18-1cf02c8f3 | - |
| ACAL1003 | 2026-12-19-4777b657c | - |
| ACAL1004 | 2026-12-05-2a28c75b2 | - |
| ACAL1006 | 2026-12-18-4006c65d8 | - |
| ACAL1007 | 2026-11-23-bfb859c90 | - |
| ACAL1010 | 2026-12-15-19b2535bc | - |
| ACAL1027 | 2026-11-23-bfb859c90 | - |
| ACAL1028 | 2026-12-15-2c95c8894 | - |
| ACAL1065 | 2026-11-23-bfb859c90 | - |
| ACAL1171 | 2026-12-06-702c2e3f5 | - |
| ACAL1173 | 2026-12-15-bdcd40f2b | - |
| ACAL1185 | 2026-11-23-bfb859c90 | - |
| ACAL1190 à ACAL1192 | 2026-11-22-41cd61bd9 | - |
| ACAL1193 | 2026-12-19-d9baa91cf | - |
| ACAL1194 | 2026-12-15-bdcd40f2b | - |
## ACAL351

ACAL351 ne couvre pas d'ids ACAL : ses « ids » sont les pas P1.1 à P9.3 et les scénarios S-A à S-H. Les enregistrements ne parlent qu'au grain des `etapes` (ids `S-A.…`, `API.S-C.…`, `ECRAN.S-E.onglets`…), la table se lit donc par scénario. Ligne du plan : non cochée (« Rejeu ÉCRAN 2026-10-30 NON cochée »).

### Déjà couvert (étapes PASS des enregistrements 2026-10-30-665a4ce53, 2026-10-30-db8ca9670, 2026-11-01-c6ab9b58e ; FAIL au niveau du fichier : 2026-10-30-d9803fdc8, 2026-11-01-94ca76a51)

| scénario | étapes PASS |
|---|---|
| S-A | S-A.idempotence, S-A.premier-enregistrer-js |
| S-B | S-B.409, S-B.lecture-bloquee |
| S-C | API.S-C.generer, API.S-C.perime-planche, API.S-C.reviser, API.S-C.parite |
| S-D | API.S-D.variantes, API.P6.3.approbation-perimee, API.P6.4.corriger-apres-envoi, API.P6.4.accepte-verrou, API.P6.5.archiver-delete |
| S-E | API.S-E.simulation, ECRAN.S-E.onglets |
| S-F | API.S-F.verdict |
| S-G | S-G.meme-message, S-G.lead-deja-ouvert, API.S-G.fusion-corbeille, API.S-G.renommer-liste, P6.2.restaurer, C-ACAL-ACC-API.S-G, C-ACAL-ACC-API.P6.2 |
| S-H | API.S-H.livrables, API.S-H.pose-reelle, API.P8.4.export-import |
| gardes | ACAL351.gardes |

### Restant (trace `traces/2026-11-01/ACAL351-rejeu.txt`, lignes 106 à 114, « Non joué ce rejeu »)

| clause | script::clause | ou non automatisable, pourquoi |
|---|---|---|
| S-G liste (vignette, référence, recherche) | `lotP4-acal351-ecran::ACAL351` « S-G liste » | |
| S-G photos sans requête vers le stockage interne | `lotP4-acal351-ecran::ACAL351` « S-G photos » | |
| S-D « Déverrouiller » absent | `lotP4-acal351-ecran::ACAL351` « S-D : aucun bouton » | |
| S-D bandeau « révisez-le » | `lotP4-acal351-ecran::ACAL351` « S-D : devis déjà envoyé » (variable `DEVIS_ENVOYE`) | |
| S-C bandeau « Document mis à jour » sur `/design` | `lotP4-acal351-ecran::ACAL351` « S-C » (variable `DEVIS_DESIGN`) | |
| S-E P5.1 réglages typés et fuseau | `lotP4-acal351-ecran::ACAL351` « S-E / P5.1 » | |
| S-E P50 en chiffres | `lotP4-acal351-ecran::ACAL351` « S-E : P50 » | |
| S-F P4.1, P4.4/P4.5, P8.3 (onglets lisibles) | `lotP4-acal351-ecran::ACAL351` « S-F » (3 clauses) | |
| S-H mention verrouillé | `lotP4-acal351-ecran::ACAL351` « S-H » | |
| S-B atelier après onglet Horizon / Terrain / Ombrière, ombrière → Générer | | écritures (Enregistrer, Générer le devis) et deux états de page à comparer avant/après : geste de l'orchestrateur |
| S-B ligne panneau au module saisi | | saisie puis enregistrement |
| S-C dessin, Générer, Resynchroniser, retirer 2 panneaux, déplacer un panneau, Réviser depuis le bandeau | | tracé et écritures de devis |
| S-C badge périmé, étude horaire = lignes, affiche, underlay | | exige l'état précédent (écriture) ; badge à lire à la main |
| S-D onglet Pertes refusé, atelier = variante retenue, Générer chiffre la variante, P1.5 modèle → lead d'une autre ville | | écritures (Générer) ; dossier envoyé requis |
| S-E P5.3 en cours → résultat, Recalculer, P7 devis lié | | lance un calcul (écriture) |
| S-F P4.3 raccordement + simulation concurrente, P4.6 refus de génération + dérogation | | deux onglets concurrents et écritures |
| S-G GPS corrigé, cible depuis les factures, calage croisé des photos, relevé aller-retour, plan DXF cp1252, reprise de visite, double clic depuis-lead | | saisies, imports de fichiers, double clic créateur de calepinage |
| S-H jeu anonymisé, rapport d'étude Remettre ×2, plan de pose et plan de masse, titres (dont les titres à caractères arabes), P8.3 gabarit/dossier GED, P9.2 retouche du toit, P9.3 dossier de fin de chantier | | écritures, téléchargements de PDF à lire à l'œil, noms de clients absents d'un dépôt public |
| huit specs Playwright « une par famille » du texte de la tâche | | le plan demande des specs ; ce lot ne produit que des rejeux isolés |

## Scripts

| script | tâches | dossiers (variables, défaut = copie de revue) | taille | durée | écrit |
|---|---|---|---|---|---|
| `lotP4-atelier-erp.mjs` | ACAL434, 437, 447 (490) ; 506, 533, 547, 549, 853, 869 (1031) | `CALEPINAGE_ATELIER` 2004, `CALEPINAGE_PLAT` 1970, `CALEPINAGE_BATTERIE` 2013 (avec batterie du stock), `CALEPINAGE_PAN_VIDE` 2003, `CALEPINAGE_OBSTACLES` 2003 | bureau 1440 x 900 | 4 min | rien |
| `lotP4-resultats-pompage.mjs` | ACAL700, 703, 709, 737, 792, 807, 813, 815, 821, 726, 858, 864, 865, 935, 938, 942, 1188 | `CALEPINAGE_INCOMPLET` 2004, `CALEPINAGE_COMPLET` 2013, `CALEPINAGE_INDUSTRIEL` 1962, `CALEPINAGE_BATTERIE` 2013, `CALEPINAGE_POMPAGE` 2041, `CALEPINAGE_CHAMP_SOL` 1960, `CALEPINAGE_MICRO_ONDULEURS` 1969, `CAL_SANS_ONDULEUR` 2043, `CALEPINAGE_PAN_VIDE` 2003, `CALEPINAGE_SANS_SIMULATION` 1952, `CALEPINAGE_LESTAGE` 2003 | bureau | 6 min | rien |
| `lotP4-acal351-ecran.mjs` | ACAL351 (clauses écran lisibles) | `CALEPINAGE_COMPLET` 2013, `CALEPINAGE_PHOTOS` 1931, `DEVIS_ENVOYE` et `DEVIS_DESIGN` sans défaut (clause NON_PROUVE avec consigne si absents) | bureau | 4 min | rien |

Les numéros par défaut sont ceux d'autres lots (`lotA` à `lotO2`) ; ils sont à vérifier sur la copie de revue : un dossier qui n'a pas l'état voulu donne NON_PROUVE avec la consigne, jamais un PASS. Les clauses d'état (« phrase attendue ») ne sortent jamais FAIL sur une absence : l'absence peut venir du dossier.

Lancer : `BASE_FRONT=<adresse> COMPTE=<compte de revue> MOT_DE_PASSE=<mot de passe> CHEMIN_NAVIGATEUR=<chromium> SORTIE=<dossier> node e2e/rejeux/lotP4-<script>.mjs` (voir `README.md`).
