# Tri des restes ouverts du module SAV (L5, tour 0, 01/01/2027)

**Méthode.** Cases `- [ ]` : `grep -c` puis un `awk` par bloc (chemins SAV, ticket, garantie, contrat d'entretien, monitoring) sur `docs/plans/*.md`, `docs/PLAN.md`, `PLAN2.md`, `ERROR_PLAN.md`, `FRONTEND_GAP_PLAN.md`, `new_tasks_plan.md`, `WEB_PLAN.md`, `WEB_ERROR_PLAN.md` ; `grep`/`python` sur `PLAN_AUDIT_SAV.md` (252 cochées, 0 ouverte, notes et DONE LOG), `decisions.yml`, `acceptation/*/_dette.yml`, les rapports `2026-11-03-sav-verifie.md` et `2026-11-10-chantier-sav-verifie.md` ; lecture ciblée du code. Aucun test lancé, aucun écran joué.

## Tableau

| id | où | lettre | clause(s) concernée(s) | preuve | ce qu'elle attend |
|---|---|---|---|---|---|
| ACSV53 (reste « Créer un devis ») | vérifie 10/11 §5, sans tâche | D | le devis de réparation ne reprend pas les pièces consommées sur la fiche d'intervention (F11) | `sav/views.py::TicketViewSet.creer_devis` ne lit que `ticket.pieces` ; `_facturer_ticket` lit aussi `consommations_appliquees_du_ticket` | reprendre les mêmes pièces dans le devis, avec un test |
| ASAV4 (mention PDF) | vérifie 03/11 §4, sans tâche (S4) | D | la mention « garantie légale » du PDF est jugée au jour d'impression, pas à la date de référence du ticket | `sav/models.py::Equipement.sous_garantie_legale_seule` (`localdate()`), lu par `sav/pdf.py` ; `tests_xsav13.py::test_mention_pdf_garantie_legale_seule` ne vérifie que la taille du PDF | juger à `date_reference_couverture` ; change un PDF client |
| C-ACSV-VER1-067 (ACSV57) | vérifie 10/11 §4, sans tâche (S4) | D | le refus de fusion cite l'identifiant interne de la facture, pas sa référence | `sav/views.py::TicketViewSet.fusionner` (`facture n°{doublon.facture_id_ext}`) | afficher la référence (lue par un sélecteur ventes) |
| ACHT125 | PLAN_AUDIT_SAV, « preuve en direct PA5 due » | B | ordre relevé / réception : parc identique (prouvé au service seulement) | `sav/tests_acht46_ecrivain_parc_chantier.py::EcrivainParcChantierTests::test_ordre_indifferent` ; DONE LOG 03/11 « pas à l'écran » | voir le parc à l'écran après relevé puis réception |
| Dette d'acceptation (72 ids : 69 ASAV, ACHT45, ACHT46, APDF43) | `docs/audits/acceptation/{ASAV,ACHT,APDF}/_dette.yml` | B | cochées à « preuve en direct » sans enregistrement PASS | liste gelée (gardée par `scripts/check_acceptation.py`) | rejeu à l'écran par le bureau ; les P0/S1 ASAV2-7, 53, 100, 102 d'abord |
| ACSV21, 23, 24, 70, 100, 101 | vérifie 10/11 §5 | B | preuve en direct non enregistrée (tâches « API seulement ») ; partage SAV / chantiers non revérifié | rapport 10/11 §5 | sonde ou écran |
| ACSV57 × ACSV54 | vérifie 10/11 §5, sans tâche | F | un brouillon de facture supprimé laisse `facture_id_ext` posé, le ticket reste non fusionnable | `sav/receivers.py::_liberer_ticket_on_facture_annulee` n'écoute que l'annulation | établir d'abord si un brouillon peut être supprimé (non vérifié) |
| ASAV46 (puce d'échéance « calendaire ») | vérifie 03/11 §4, sans tâche (S4) | F | le rapport ne dit pas le résultat attendu ; le texte d'ASAV46 demande « à résoudre sous 18 j » | `pages/sav/ticketsLogique.js::ticketSlaEcheance` compte en jours calendaires | dire si un compte en jours ouvrés est voulu |
| AGRM39 (part contrat d'entretien pompage `ENT-PMP`) | `docs/PLAN.md` | F | prix, périodicité, visites, déplacements inclus | ligne ouverte du plan (QUI : Reda) | données du fondateur |
| AGRM22 (garanties écrites pompage) | `docs/PLAN.md` | F | durées et pièces justificatives fabricant, garantie de pose | ligne ouverte du plan (QUI : Reda) | documents fournisseurs |
| AGRM38 | `docs/PLAN.md` | H | commission liée à l'absence de ticket SAV à J+90 | ligne ouverte | décision |
| AGRM41 | `docs/PLAN.md` | H | engagement SAV affichable (délais, zones) | ligne ouverte | décision |
| Couverture cochée à la main | vérifie 10/11 §8, non déposé | H | sur un ticket sans équipement daté, un technicien peut cocher « sous garantie » et « Facturer » sort à zéro | `sav/models.py::Ticket.sous_garantie_calcule` rend la valeur saisie ; aucune décision trouvée (grep) | règle à confirmer ; vérifier le rôle autorisé après ACSV107 (qui borne la création) |
| ACSV50 (récidive et pose) | vérifie 10/11 §5 | H | l'intervention de pose compte comme « réparation d'origine » : ticket de réserve marqué non facturable | `sav/services.py::suggerer_recidive`, `installations/selectors.py::intervention_recente_pour_chantier` (aucun filtre de type) | règle à trancher |
| ASAV41 (coût réservé par rôle) | vérifie 03/11 §4 | A | coût interne lié à `prix_achat_voir` | `sav/tests_asec34_ticket_fk.py::TicketFkEtChampsServeurTests::test_cout_masque_sans_prix_achat_voir` (ALEC17) | rien |
| ASAV111 (« jusqu'au » à date passée) | vérifie 03/11 §4 | E | avec une fin de garantie effective, le verdict servi est toujours oui ou non | `sav/models.py::Ticket.sous_garantie_calcule`, `TicketsPage.jsx` (bandeau) | rien |
| ACSV53 (« ×0 » et contrôle de clôture) | vérifie 10/11 §5 | E | les lignes à 0 sont filtrées ; le contrôle « à facturer » lit les consommations | `installations/selectors.py::consommations_appliquees_du_ticket` (`quantite_utilisee__gt=0`), `sav/services.py` (alias `f11`) | rien |
| ASAV90/92/93/94 (fichier de décisions) | vérifie 03/11 §4 | E | consignées dans un autre fichier que demandé | `docs/claude-memory/decisions-audit-0810.md`, `decisions.yml` D-ASAV-1/3/4/5 répondues | rien |
| ASAV116 (mutant indiscernable) | vérifie 03/11 §4 | E | aucun comportement en cause | rapport 03/11 | rien |
| ASAV128 « NON jouée » (04/11) | DONE LOG | E | remplacée par le rejeu du 05/12 | DONE LOG « 2026-12-05 ASAV128 — coché » | rien |

## Décompte (une ligne du tableau = 1)

A 1 · B 3 (dont une ligne groupée de 72 ids et une de 6) · C 0 · D 3 · E 5 · F 4 · G 0 · H 4 · I 0 · J 0. Total 20 lignes.

Registre `registre_verdicts.py` : rien écrit (aucun chemin de registre donné, la mission demande un seul fichier).

## Vu, hors périmètre

- Chantiers (`apps/installations`, `features/installations`) : ACSV14 (drapeau `annulation_deplacement`), ACSV21 (date de mise en service non bornée), ACSV31 (`custom_data`), ACSV91 (brouillons du panneau remis à zéro). Notes optionnelles non déposées, non rejugées.
- Garde d'acceptation ASAV120 : chez le propriétaire deploy (son mutant non tué n'est pas rejugé).
- Monitoring : CIQM19 (connecteur onduleur, décision), CIQM16 (garantie de production, assureur et juriste). Les tâches AMON de PLAN_AUDIT_SAV sont cochées ; leurs « preuves dues » n'ont pas été recoupées une à une avec les enregistrements `acceptation/AMON`.
- `decisions.yml` : aucune décision SAV ouverte (les ouvertes sont D-AGR-15 et D-ACAL-*).
- `ERROR_PLAN.md` (3 ouvertes) et `FRONTEND_GAP_PLAN.md` : rien de SAV.

## Ce qui n'a pas été cherché

- Les 252 tâches cochées n'ont pas été rejugées clause par clause : seules les notes, le DONE LOG et les rapports cités.
- Rapports de vérification antérieurs au 03/11/2026 (11/10, 24/10, 01/11) : leurs écarts sont supposés repris en tâches, non recontrôlé.
- `PLAN_YANBOW_WEB.md`, `PLAN_VEILLE.md` : couverts par l'`awk` seulement.
- Les 48 tâches ACSV non contre-visitées le 10/11 ; les sondes ; les écrans ; la production.
