# Lot 4, critique adverse du serveur : dossier contractuel et documents

HEAD relu : `e9ba103f3b`, base `origin/main` = `aa975e1b81`. Lecture seule, sans Docker ni base.
Chemins relatifs à `backend/django_core/apps/` sauf mention contraire.
« Exécuté » = rendu ou service lancé en pur (objets simples, WeasyPrint remplacé par un témoin). « Lu » = établi par lecture du code seulement.

## Constats

| N° | Gravité | Constat | Où | Preuve | Origine |
|---|---|---|---|---|---|
| A | BLOQUANT | Le PV de réception dit au client qu'il a tout payé alors qu'il reste un jalon dû plus tard | `documents/contrats/rendu/documents.py:322` | Exécuté (fr, ar) | Régression d'ACTR9 |
| B | SÉRIEUX | Un quitus émis est rétabli et repartagé au portail alors que la vente n'est plus soldée | `documents/contrats/services.py::preparer_dossier`, `::rouvrir_quitus_non_solde` | Exécuté (service), scénario complet lu | Existait sur main ; trou d'ACTR4 et ACTR7 |
| C | SÉRIEUX | Client du chantier changé de A à B : l'acte figé au nom de A passe au portail de B et part à son numéro | `documents/builders.py::_aligner_partage_actes`, `documents/contrats/ecarts_vente.py:11` | Lu | Voulu par APOD21 ; contradiction à trancher |
| D | SÉRIEUX | Le numéro du client, écrit à l'historique, est servi à tout rôle interne | `documents/views_contrats.py:553`, `installations/views/installation.py:656-661` | Lu, masque exécuté | Texte demandé par ACTR37 |
| E | SÉRIEUX | APOD23 est sans effet en pratique : aucun émetteur ne transmet l'identifiant du client | `ventes/utils/pdf.py::_emettre_document_produit` | Lu | Existait sur main ; APOD81 non construite |
| F | MINEUR | La ligne d'historique de l'envoi ne dit pas que le client était opposé | `documents/views_contrats.py:553-562` | Lu | Lot 4 (ACTR32) |

### A. « Payé intégralement » sur un PV de réception où 100 000 DH restent dus

- **Scénario** : installation industrielle, 1 000 000 DH, échéancier 30/40/20/10 (dernier jalon : réception définitive), 900 000 DH payés. Un responsable émet le PV de réception ; le client le lit et le signe.
- **Mécanisme** : ACTR9 met `exigible_maintenant` à `0.00`, comme demandé. Le rendu teste cette seule valeur (`if du in (None, '', 0, '0', '0.00')`) et imprime l'encadré vert. Il ne regarde ni `reste_a_regler` ni `restera_ensuite`. Le diff de ce fichier ne touche pas cette branche.
- **Sortie exécutée** (fixture `vente_a_jalons('1000000', (30,40,20,10), '900000')`, puis `rendu.documents.pv_reception`) :
  - contenu : `exigible_maintenant` = 0.00, `reste_a_regler` = 100000.00 ;
  - encadré fr : « Payé intégralement | 900 000,00 DH | Vous avez réglé la totalité du prix. Il ne reste rien à payer. », juste sous la frise « 100 000,00 DH · 10 % À venir » ;
  - encadré ar : « مؤدّى بالكامل … أدّيتم الثمن بكامله. لم يبقَ شيء للأداء. » ;
  - article « Solde du prix » : « Le Client reconnaît devoir à … la somme de 0,00 DH (), reste du prix … encore dû à ce jour » (parenthèses vides).
- **Ce qui est faux** : la société signe que rien ne reste à payer. Sur main, `exigible_maintenant` valait 100 000 et cet encadré ne sortait pas.
- **Tests** : `ExigibleReceptionTests` (exécuté, vert) vérifie les nombres et l'absence de 100 000 dans l'article, jamais l'encadré rendu.

### B. Quitus émis rétabli sur une vente non soldée

- **Scénario** :
  1. quitus émis, vente soldée ;
  2. un responsable annule le chantier : le quitus passe « annulé », avec `statut_avant_annulation` = émis ;
  3. le chèque du solde est rejeté : `rouvrir_quitus_non_solde` sort aussitôt (`chantier.annule`) ;
  4. le chantier est réactivé, puis le dossier est lu : `preparer_dossier` remet le quitus « émis ».
- **Mécanisme** : la comparaison porte sur `ECARTS = {'prix', 'echeancier', 'devis'}`, pas sur le payé. Le solde n'est relu qu'aux trois événements d'argent (`documents/receivers.py`), jamais au rétablissement. La version n'a pas changé, donc l'ancien lien client revit.
- **Sortie exécutée** (harnais `PreparerDossierPurTests._preparer`, quitus figé à 100 000 payés, vente du jour à 90 000 payés) : `[('partage', 11)]`, statut `emis`, contenu `total_regle 100000.00`, `reste_a_regler 0.00`.
- **Tests** : aucun ne couvre le retour. `test_sans_quitus_emis_signe_entre_temps_ou_chantier_annule` fige la sortie sur chantier annulé.

### C. Acte de l'ancien client remis au nouveau

- **Scénario** : contrat émis ou signé au nom de A (nom, CIN, adresse, montants figés). Le client du chantier devient B (`InstallationViewSet.perform_update`, l.549-551).
- **Ce qui arrive** : les PDF quittent le portail de A et passent à celui de B. `ecarts_de_vente` ne compare pas le client : l'acte émis n'est pas rouvert, l'acte signé n'appelle pas d'avenant. Le lien WhatsApp part au numéro de B.
- **Deux règles écrites se contredisent** : APOD21 demande que tous les documents du chantier suivent le nouveau client ; la règle de cloisonnement veut qu'un document d'un client n'aille jamais au portail d'un autre. Le code suit APOD21. À trancher par le fondateur.
- La docstring de `liens.py::telephone_du_client` (« l'acte est au nom du client du chantier ») est fausse dans ce cas.

### D. Numéro du client dans l'historique

- **Scénario** : un responsable prépare un lien ; la ligne « … pour le 212611223344. » est écrite au journal. Un technicien sans `client_pii_voir` lit `historique/` (`IsAnyRole`).
- **Ce qui arrive** : il lit le numéro, alors que la fiche le lui masque, et le tait aussi au terrain pour un client opposé (`journee_terrain.py::telephone_servi_au_terrain`).
- **Masque exécuté** : `core.texte_libre.sans_montant`, seul filtre de `InstallationActivitySerializer`, laisse le numéro intact et masque bien « 45 000 DH ».

### E. APOD23 sans émetteur

- `ged/routage_source.py::choisir` sépare bien deux clients quand `contexte['client_id']` est posé. Mais `_emettre_document_produit` n'envoie que `annee`, `reference`, `client`. Facture, avoir et note de débit sont tous concernés.
- **Scénario** : l'avoir AVO-…-0003 de A est supprimé, son numéro est repris pour B. Le PDF de B devient encore la version 2 du document de A : le cas que la tâche visait.
- APOD81 porte l'émetteur et reste ouverte au plan. Ne pas cocher APOD23 comme fuite close avant elle. Condition : routage GED actif pour la source.

### F. Trace muette sur l'opposition

La réponse porte `client_oppose`, l'écran peut avertir ; la ligne d'historique n'en garde rien. On ne peut pas prouver ensuite que l'agent savait.

## Point 3 : client opposé (exposé, sans trancher)

**Ce que fait le code** (`ActeWhatsappView.post`, commit 97042ddc82)
- Canal : WhatsApp seul. Le serveur prépare un lien `wa.me` ; l'agent l'ouvre et envoie. Le serveur n'envoie rien.
- Actes : les quatre types, émis ou signés, quitus compris, relance de signature comprise.
- Réponse : 200 avec `client_oppose: true` ; le 409 du lot 3 (228ab5b8b6) est retiré.
- Trace : acte, version, numéro ; pas l'opposition (constat F).

**Ce qui l'autorise**
- D-ACTR-12 (05/12/2026, `permis_affiche`) : « Envoi permis (document contractuel), l'opposition est affichée à l'agent avant d'ouvrir WhatsApp ».
- D-ACVI-10 (05/11/2026, `contractuel_autorise`) : opposition = prospection (loi 09-08, art. 9) ; factures, relances, messages chantier, SAV et portail partent, tracés.
- Réponse du 25/12/2026 rapportée dans `rapports/srv-terrain.md` et `BRIEF-ACTES-SERVEUR-4.md`, point 3.

**Un acte est-il un message commercial ?** Les deux décisions répondent non. Aucune ne distingue le premier envoi d'une relance de signature.

**Ce qui ne s'accorde pas**
- `installations/whatsapp_client.py::refuser_envoi` refuse toujours, au même client, l'avis de livraison (`livraison_client_notify.py:83`), l'avis de jalon (`services.py:6568`) et le lien de suivi (`views/intervention.py:859`). D-ACVI-10 les autorise. Fichiers hors de mon périmètre.
- D-CHL5-61 et D-CHL5-62 (numéro d'un client opposé) sont ouvertes.
- `docs/claude-memory/contrats-chantier-decisions.md` ne dit rien de l'opposition.
- D-ACVI-7 (409) vise devis, visite et relance commerciale : pas de contradiction.

## Tâches non construites, à ne pas cocher

- **ACTR6** : `contenu.py::avertissements` rend `[]` pour un acte émis ; rien n'avertit que les paiements ont changé.
- **ACTR10** : aucun traitement de la part du financeur dans l'exigible ; le client reconnaît encore la devoir au PV. Chiffre faux vu du client, déjà présent sur main.
- **APOD81** : voir E.

## Vérifié et sain

Par lecture, sauf mention « exécuté ».

| Fichier | Ce qui tient |
|---|---|
| `documents/contrats/services.py` | Acte signé jamais rouvert par le système (exécuté : `test_un_acte_signe_ne_bouge_jamais`) ; version signée archivée avec preuve, nom, date et documents GED avant réouverture ; état relu sous verrou ; quitus jamais signable, sur place ou à distance ; version obligatoire (409) ; empreinte lue exigée à distance ; tracé vide ou tronqué refusé |
| `documents/contrats/liens.py`, `views_contrats.py` | Jeton lié à la version ; 404 uniforme ; 503 sans trace ; débit gardé ; ni identifiant interne ni courriel de compte servis |
| `documents/receivers.py` | Relecture après commit ; avance rejetée remontée par ses affectations ; signatures des signaux conformes aux envois relus |
| `documents/contrats/ecarts_vente.py`, `etapes_paiement.py` | Acte périmé rouvert (exécuté) ; nombres d'ACTR9 justes (exécuté) ; seul le rendu est faux (A) |
| `documents/builders.py` | Chantier annulé : partages retirés, duplicatas de la corbeille compris |
| `ged/routage_source.py` | Recherche bornée à la société, documents vivants seulement |
| `portail/views_client.py` | Jalons lus après contrôle du client ; lecture d'installations par `jours_reels` |
| `records/selectors.py`, `serializers.py` | Montant dans un nom de fichier masqué sans droit des prix, auteur excepté |
| Frontières entre apps | `lint-imports` exécuté : 22 kept, 0 broken |
| Tests | Comparaison des noms entre main et HEAD (documents, ged, portail, records, taches, monitoring, roles) : un seul disparu, `test_whatsapp_client_oppose_aucun_lien`, remplacé selon D-ACTR-12 |

Tests exécutés : 14 `SimpleTestCase` de `test_contrats_vente.py` (préparation, quitus, exigible), tous verts.

## Non couvert

- Aucun test avec base, aucune route appelée : B, C et D ne sont pas rejoués de bout en bout.
- PDF réel non produit (WeasyPrint absent du poste) ; A est prouvé sur le HTML qui l'alimente.
- Assertions affaiblies à l'intérieur de tests gardant leur nom : non comparées une à une.
- Installations, core, reporting, stock, ventes, crm, sav, parametres, visites : lus seulement comme appelants.
- Textes arabes : non relus par un juriste ou un arabophone.

## OPTIONNEL

- PV et bon de livraison mis en corbeille GED : `aligner_partage_portail_chantier` ne retire pas leur partage.
- Nom du signataire tapé en arabe : avertissement « autre nom » à tort possible.
- Un document GED routé sans client n'est jamais étiqueté ensuite.
- Un tracé réduit à un seul point gris passe le contrôle d'ACTR40.
