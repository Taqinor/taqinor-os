# Mémoire Claude partagée (taqinor-os)

Importée par CLAUDE.md : chargée par toute session Claude, sur tout poste et tout compte, après `git pull`.
Faits durables seulement (décisions fondateur, accords permanents, incidents ouverts) — une entrée = un fichier ci-dessous.
Ajouter/modifier ici via une PR, comme le reste du dépôt ; ne jamais y mettre de secret (clés, jetons, mots de passe).

**Longueur des lignes (fondateur, 28/12/2026) : chaque ligne de cet index fait 160 caractères AU PLUS, lien compris.**
Format : `- [Titre court](fichier.md) — accroche`. L'accroche dit QUAND ouvrir le fichier, ou l'interdit principal. Dates, numéros de PR,
états et chiffres vont dans le fichier. Mettre à jour une entrée REMPLACE son accroche, ne l'allonge jamais. Ligne trop longue croisée :
déplacer le détail dans son fichier et la raccourcir dans la même PR. Contrôle avant commit (doit ne rien afficher) :
`python -c "[print(len(l),l[:70]) for l in open('docs/claude-memory/MEMORY.md',encoding='utf-8').read().split('\n') if l[:3]=='- [' and len(l)>160]"`

## Façon de travailler
- [Claude déploie après le merge](deploy-manuel-1711.md) — `deploy-prod.ps1` puis contrôle de l'extérieur ; ne jamais réactiver la minuterie.
- [Lecture de la prod](prod-read-access.md) — accord permanent en lecture seule (ORM direct) ; correction demandée par Reda = Claude l'applique.
- [Réparations visibles client](reconfirm-client-visible-repairs.md) — essai à blanc comparé avant réparation en prod ; quand re-demander.
- [Devis envoyés : nouveaux rendus](devis-envoyes-nouveaux-rendus.md) — les corrections les touchent aussi ; liste à blanc relue ; signés exclus.
- [CI d'abord, Docker en parallèle](ci-avant-docker.md) — la CI vérifie en premier ; Docker local jamais à sa place.
- [Des scripts plutôt que des tokens](economie-tokens-scripts-2512.md) — contrôle, assemblage, rapports et tirages passent par `scripts/`.
- [Agents légers](agents-legers-economie-tokens.md) — lane, rejeu, relecteur : jamais `general-purpose` ; un lot = une session neuve.
- [Niveaux L4 et L5 de go-deep](go-deep-l4-l5.md) — seulement si Reda les nomme ; pile de revue : jamais le vrai `.env`.
- [Merge queue sur main](merge-queue-main.md) — `gh pr merge --auto --merge` met en file ; plus de boucle update-branch.
- [Auto-fix toujours allumé](auto-fix-toujours.md) — sur TOUTE PR dès l'ouverture, sans demander.
- [Tous les contrôles bloquants](enforce-all-checks.md) — aucun contrôle seulement indicatif ; dettes des gardes à zéro.
- [Pool partagé : claims](pool-claims-rule.md) — « work on all plans » à plusieurs postes ; claims tenues jusqu'au merge.
- [Propriété des fichiers](propriete-fichiers.md) — une tâche va dans le plan du propriétaire de ses fichiers.
- [Outils manquants](setup-missing-tools.md) — les installer et les configurer au lieu d'annoncer un blocage.
- [Mémoire partagée via le dépôt](memory-shared-via-repo.md) — un fait durable s'écrit aussi ici, par PR.
- [Maquettes : comparer d'abord](maquettes-comparer-avant-de-dire-construit.md) — avant de dire « construit » : capture à côté de la maquette.
- [Leçons de la construction QJR5](lecons-construction-qjr5.md) — pourquoi des tâches cochées étaient fausses ; critères d'acceptance.
- [Le directeur peut tout](directeur-peut-tout.md) — un gel par statut n'est jamais une impasse pour lui (`core/passe_outre.py`).

## Audits et qualité
- [Audits : méthode v3](audits-modules.md) — avant tout audit : clauses calculées, `vérifie` dû, parcours, decisions.yml.
- [Audit de la méthode d'audit](audit-methode-v3.md) — faits mesurés et 9 décisions fondateur sur la méthode ; ≤ 3 agents sur 16 Go.
- [Auditeur de cohérence](qa-coherence-auditor.md) — les 4 contrôles QA sur données réelles et comment les lancer.
- [Boucle quotidienne des problèmes](boucle-problemes-quotidienne.md) — l'entrée de la boucle d'erreurs était morte ; D-JPB-1..7.
- [Décisions audits 08/10](decisions-audit-0810.md) — SAV, facturation, Odoo manuel (l'ERP fait foi), moteur PDF, chantiers, lead.
- [Décisions audits 10/11](decisions-audit-1011.md) — copie des sauvegardes, correctifs de sécurité automatiques, micro-onduleur, productible.
- [Décisions audits 11/11](decisions-audit-1111.md) — droits, accès publics, STOP sur toutes les fiches ; réparer après liste montrée.
- [Décisions audits 13/11](decisions-audit-1311.md) — suppression, archivage, tâches planifiées, paiement en double.
- [Décisions audits 17/11](decisions-audit-1711.md) — quand refuser l'anonymisation d'un client (D-ASUP-8).
- [Décisions audits 18/11](decisions-audit-1811.md) — le rapport figé « stock » exige aussi `stock_export` (D-ADRG-15).
- [Décisions sécurité (ASEC)](asec-decisions-fondateur.md) — verrou de compte ; « Commercial responsable » voit TOUT.
- [Décisions stock (ASTK)](astk-decisions-fondateur.md) — écart d'inventaire, seed_catalogue, RAS-TVA, quarantaine non bloquante.
- [Décisions pdf (D-APDF)](apdf-decisions-fondateur.md) — bande légale du devis, identifiants sur BL/PV/remise.
- [Décisions paramètres (D-APAR)](apar-decisions-fondateur.md) — source unique de la TVA, seuil d'approbation de remise, notifications push.
- [Décisions deploy (D-ADEP)](deploy-decisions-fondateur.md) — clés absentes du .env prod ; IP Cloudflare crue seulement avec le secret.
- [Décisions crm (D-ACRM)](acrm-decisions-fondateur.md) — opposé exclu de toute audience pub ; routes sans écran retirées ou parquées.

## Devis et dimensionnement
- [Devis : parcours modifiable](devis-parcours-modifiable-qjr5.md) — envoyé corrigé sur place, accepté → Réviser V2, historique.
- [Décisions QJR5](qjr5-decisions-fondateur.md) — réponses QJR659-669, panneaux ajoutés pour batterie pleine.
- [Calculateur : suppositions dites](calculateur-suppositions-dites.md) — toute entrée supposée est annoncée ; câble AC jamais sous 10 mm².
- [kWh saisis contre factures](kwh-declare-vs-factures.md) — un écart de plus de 2× bloque l'enregistrement du devis.
- [Incident donut COUV-HOR](couv-hor-donut-incident.md) — couverture affichée fausse, devis réparés ; points encore ouverts.
- [Dimensionnement résidentiel](dimensionnement-decisions-2310.md) — présence en journée par défaut ; plafonds de panneaux.
- [Résidentiel 27/10 (D-RES-2710)](residentiel-decisions-2710.md) — ombrage du calepinage dans le moteur, VE déjà possédé, cahier des charges.
- [Page client : batteries](page-client-batteries-0412.md) — ajouter une batterie ne retire JAMAIS de panneaux ; capacité NOMINALE.
- [Réponse client](decisions-reponse-client-0212.md) — visite avant signature, délais, dossier 82-21 inclus, jamais « nous demanderons ».
- [Visite d'abord, signature après](visite-dabord-1212.md) — plus de signature sur le premier devis ; cas agricole à confirmer.
- [Devis agricole (D-AGR)](agricole-decisions-fondateur.md) — moteur serveur, 3 pages, visite avant devis si forage inconnu.
- [Commercial & industriel (D-CIQ)](ci-decisions-fondateur.md) — autoconsommation horaire, règle des 10 ans, visite avant devis si MT.
- [Devis C&I 26-27/10](ci-decisions-2610.md) — devis préliminaire jamais vide, rien d'incertain ni « C&I » côté client.
- [C&I : consommation seule](ci-autoquote-conso-only.md) — le balayage prend la conso réseau et garde l'ancien modèle d'économies.
- [C&I : hybrides haute tension](ci-hybrides-ht-puissance-max-2411.md) — aussi « avec batterie » ; consommation estimée depuis la puissance max.
- [C&I : durée de vie batterie](batterie-duree-cycles.md) — remplacement calculé par les cycles (D-BATCYC-1).
- [C&I : sensibilités par option](sensibilites-deux-options.md) — l'option « avec batterie » a les siennes (D-SENS-1).

## Calepinage, visites, chantiers
- [Décisions calepinage (D-ACAL)](calepinage-decisions-fondateur.md) — LIRE avant tout travail calepinage : moteur unique, maquette v2 fait foi.
- [Restes du calepinage](restes-calepinage-reponses-0612.md) — fiche 715 W, chaînes par numéro, marqueur de la migration 0164 (pas construit).
- [Décisions visites L5](visites-decisions-l5.md) — visite = seule source du rendez-vous, un toucher WhatsApp, PDF sans prix.
- [Chantiers L5](chantiers-decisions-l5.md) — campagne finie ; signature à distance, jamais le quitus ; pas de pénalité chiffrée.
- [Décisions SAV L5](sav-decisions-l5.md) — avant tout travail SAV : messages client, qui paie, garanties, attentes.

## CRM et suivi commercial
- [Table du parcours](suivi-commercial-table-parcours.md) — `parcours_suivi.json` tient écran, garde et guide ; tâches jamais verrouillées.
- [Cockpit : contrôle du suivi](cockpit-controle-suivi.md) — règles de mesure du retard ; pas de note unique, même page pour tous.
- [Cadence v4 (D-CADV)](cadence-v4-decisions.md) — protocole d'appels et WhatsApp, après-devis, validité, file partagée.
- [Clarté des cadences, liste froide](cadence-clarte-1711.md) — quand un lead passe Froid ; restes Odoo servis EN PREMIER.
- [Lead sorti de « Signé »](lead-sortie-signe-desaccepte.md) — vaut dés-acceptation ; 409 si facture, BC ou chantier avancé.
- [Questionnaire client L5](questionnaire-client-l5.md) — direction « Cinéma », facture d'abord, une question par écran.
- [Copilote commercial](copilote-commercial.md) — textes WhatsApp validés seulement ; éteint au merge ; agit dans tout l'ERP.
- [Tâches et agenda personnels](taches-decisions-fondateur.md) — D-TCH-1..5 ; plus aucune question à Reda.
- [Prise en main L5](prise-en-main-decisions-l5.md) — une seule prise en main remplace les cinq ; le référent valide « Prêt ».
- [Accueil et approbations L5](accueil-approbations-decisions-l5.md) — avant de toucher l'accueil, ses chiffres, la boîte d'approbations ou la suppléance.
- [Ventes L5](ventes-decisions-l5.md) — avant de toucher menu Ventes, cockpit, brouillons de devis ou page « à faire ».
- [Suivi commercial L5](suivi-commercial-decisions-l5.md) — avant de toucher annulation, gels, thème ou retard du suivi.
- [Décisions Reporting L5](reporting-decisions-l5.md) — sens de « encaissé », « CA », « signé » ; avant tout chiffre, envoi ou paquet comptable.

## Société, comptes, exploitation
- [Stratégie TAQINOR v2](strategie-v2-2311.md) — réponses de Reda (trésorerie, remises) ; « construit » ≠ « allumable ».
- [Décisions YanBow](yanbow-decisions-fondateur.md) — sociétés, SolarBow remplace Ancreto, site FR+EN sans prix.
- [Polydesign BESS + Huawei](polydesign-bess.md) — appel d'offres BESS TFZ PERDU ; canal Huawei ouvert.
- [Messagerie Microsoft 365](messagerie-m365.md) — comptes, boîtes partagées, DNS ; migration IMAP ADK à faire.
- [Documents de l'ERP : où va quoi](ged-organisation-2311.md) — attention : ajouter au manifest de Meryem = publier.
- [Tokens IA des commerciaux](tokens-ia-commerciaux.md) — abonnement Max = Reda seul, interdit via l'ERP ; crédits API à réclamer.
- [Clés d'IA](cles-ia-secrets-depot.md) — seulement dans le .env serveur et les secrets GitHub ; comment faire un essai réel.
- [Sauvegardes de la prod](prod-sans-sauvegarde.md) — incident CLOS ; copie hors serveur décidée, geste de Reda restant.
- [Comptes de démo en prod](demo-accounts-prod-incident.md) — CLOS : comptes désactivés ; catalogue, clients et leads semés gardés.
- [Données d'essai en prod](essais-prod-neutralises-2111.md) — neutralisées ; `Lead.delete()` est définitif, la corbeille notifie à tort.
- [Run devis 27-28/10, passation PC2](passation-pc2/README.md) — rapport, décisions à revoir, branches à nettoyer.
