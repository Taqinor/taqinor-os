# Critique adverse : « aucun montant visible sans le droit » (textes libres, module Chantiers)

Tête jugée : `origin/dev-l5-chantiers-lot3` = `6fbe5d202ab05b569549017781d5c5ab90ddc97e`. Lecture seule, sans docker ni base.
Chemins relatifs à `backend/django_core`. « Exécuté » = `m7/run.py` et `m7/sim.py` (modules du dépôt chargés en Python isolé, compte factice). Tout le reste est établi à la LECTURE du code, sans appel HTTP.
Profil de référence : `TECHNICIEN_PERMISSIONS` (`apps/roles/permissions_registre.py:1245-1284`, 33 codes lus par `ast`) : `sav_voir`, `sav_gerer`, `intervention_gerer`, `installation_gerer` présents ; `ventes_voir` et `prix_vente_voir` absents. Il est donc masqué.

## BLOQUANT

### B1. Le SAV entier sert les montants en clair
`grep` de `texte_libre|montants_ecrits|sans_montant|pour_document` : aucune occurrence dans `apps/sav`, alors que `core/texte_libre.py:1` dit la règle « partagée par le chantier, le SAV et les actes ».
Sorties brutes, toutes ouvertes à `sav_voir` :
- `apps/sav/serializers.py:494` `TicketSerializer` : description, instructions (liste et détail) ;
- `apps/sav/serializers.py:207` `TicketActivitySerializer` : body, old_value, new_value ;
- `apps/sav/serializers.py:345` `TicketInterventionSerializer.compte_rendu` : le MÊME champ est masqué côté chantier ;
- `apps/sav/views_assistant.py:171` et `apps/sav/selectors_assistant.py:400-430` (fiche lue par l'assistant) ;
- `apps/sav/pdf.py:34`, gabarits `sav_intervention.html:117,126` et `sav_fiche_ticket.html:134,151,205` (`rapport-pdf`, `fiche-pdf`, `apps/sav/views.py:2020-2050`).
Reproduction (lecture) : réserve « Onduleur à refixer, retenue de 900 DH » avec `creer_ticket=true` ; `apps/installations/views/intervention.py:1813-1826` recopie la description entière dans le ticket ; le technicien lit la mention sur la réserve, « 900 DH » sur le ticket.

### B2. La recherche globale sert la description du ticket
`apps/reporting/search.py:219-227` `_spec_ticket` : `(t.description or '')[:40]` brut, garde `sav_voir` seule (l.462). Reproduction : chercher « onduleur » en technicien ; sous-libellé « Onduleur à refixer, retenue de 900 DH ju ».

### B3. Le PDF du compte rendu imprime la justification avec son montant
`apps/installations/intervention_pdf.py:204` : `li.justification` sans `pour_document` (les réserves, l.214-223, l'ont). Gabarit `compte_rendu_intervention.html:165`. Route `compte-rendu` en `IsAnyRole` (`views/intervention.py:2160`). `LectureSansMontantMixin` ne touche pas aux fichiers (`core/texte_libre.py:149`).
Reproduction : ligne avec écart, justification « câble racheté 900 DH » ; le JSON est masqué, le PDF du même technicien non.

## GRAVE

### G1. Le détecteur laisse passer des tournures courantes (exécuté)
72 phrases à masquer : 30 ratées (28 entières, 2 partielles). Deux sont dans la liste imposée : « Le client paie 12 000 en espèces », « Il doit encore 3 200 ».
Cause : `core/montants_ecrits.py:49-53` `_MOT_D_ARGENT` contient `pay\w*` (ne prend pas « paie ») et n'a ni doit, total, versé, versement, rembourse, tarif, caution, pénalité, marge, prime, devis ; `_INTRODUIT` s'arrête à 3 mots ; TTC seul n'est pas une devise. « 45 000 TTC » et « Total : 45 000 » sortent en clair. Quelques cas du tableau sont rares (« 900 balles », riyals, dollars) : à ne pas compter comme prioritaires.

### G2. Document du client : consignes et horaires d'accès internes imprimés
`intervention_pdf.py:279-280` puis `compte_rendu_intervention.html:97-103`. Le même PDF est servi par le lien public (`public_views.py:355-376`, `compte_rendu_pdf(interv, prenoms=True)`). Reproduction : consigne « code portail 4512, voir gardien, ne pas parler du solde » ; elle est imprimée chez le client. La page JSON publique (`selectors.py:2568-2598`) ne les contient pas : le PDF et la page divergent.

### G3. Un texte masqué retouché écrase l'original (gardes exécutées, écritures lues)
`_porte_la_mention` (`core/texte_libre.py:119-127`) cherche la mention mot pour mot. Texte lu puis renvoyé :
| retouche | `refuser_reecriture` | `sans_reecriture` |
|---|---|---|
| intacte | 409 | champ ignoré |
| mention effacée | accepté | accepté |
| crochets retirés | accepté | accepté |
| majuscule | accepté | accepté |
| double espace | accepté | accepté |
Chemins : `views/intervention.py:1874` `modifier_reserve` (ancienne valeur NON journalisée : perte définitive), `field_sync.py:328` `_h_consommation_ligne`. L'écran de consommation et la fiche passent en lecture seule (`InterventionCapturePanels.jsx:48,1045`) ; le serveur, lui, ne protège pas. Une garde sûre compare à la valeur EN BASE : si elle est masquée pour ce compte, refuser l'écriture du champ.

### G4. Dans un document, le défaut disparaît avec le montant (exécuté)
`intervention_pdf.py:217,223` et `selectors.py:3115` emploient `pour_document` (ligne entière), alors que les actes emploient `sans_proposition` (`documents/contrats/faits_chantier.py:140`).
« Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01) » : `pour_document` rend « Mention portant un montant : non reproduite dans cette version. » ; `sans_proposition` rend « Onduleur à refixer (avant le 15/01) ». La réserve imprimée ne dit plus quoi réparer.

### G5. Commentaires et activités de `records` attachés à un chantier ou à un ticket
`apps/records/views.py:1062` `CommentViewSet` (lecture `IsAnyRole`), `:369` `ActivityViewSet`, notifications `_notify_mentions` `:1048` (`body[:200]`) et `notify_followers` : bruts, aucun appel à la règle. Cible `installations.installation` acceptée (`apps/installations/platform.py:26`). Reproduction : commentaire « @tech retenue de 900 DH » ; lu en clair dans la liste et dans la notification.

## MINEUR
- M1. Sur-masquage (exécuté) : 23 phrases sur 68, dont l'imposée « Il faut avoir 12 câbles ». Aussi « Remise à la terre 10 ohms », « Tranche 2 du chantier », « Retenue par 4 vis », « Facture ONEE 45872 ». Dans un acte, « Mur fendu et avoir 12 vis » devient « Mur fendu ».
- M2. Synchro hors ligne, `field_sync.py:343-354` : une création de réserve dont la description porte la mention (texte recopié) crée une réserve à description VIDE, statut `applied`. `sans_reecriture` exécuté : `{'intervention': 3}, ['description']`. Aucune occurrence de `champs_ignores` dans `frontend/src` : le technicien n'est pas prévenu.
- M3. `apps/ventes/domain/gammes.py:304` : description entière de la réserve recopiée dans `Devis.note`, texte destiné au client.
- M4. Le portail et le lien public servent le montant entier (`selectors.py:3166`, `pour_document` avec un anonyme rend le texte intact, exécuté). Conforme à la décision citée dans `core/texte_libre.py`, mais le PV tiré par un technicien masque ce que le client lit en ligne.

## A. Inventaire du détecteur
- Une seule détection pour la règle du module : `core/montants_ecrits.py:76` `portees`. Deux modes : ACTE (ligne entière) et LECTURE (expression), l.126 ; plus `sans_proposition` l.160, troisième façon de retirer, même détection. `core/texte_libre.py`, `documents/contrats/faits_chantier.py` et `contenu.py:881` l'appellent.
- Un second détecteur indépendant, plus pauvre : `apps/visites/compte_rendu.py:73-95` (nombre collé à une devise). Hors module Chantiers.
- `avertissements_sans_montant` (ventes, calepinage) ne détecte rien : texte jumeau fourni par l'auteur.
- `.importlinter` (`core-foundation-is-a-base-layer`) : les deux modules de `core` n'importent que `re`, `decimal` et `core.*`. Conforme à la lecture ; `lint-imports` non exécuté.

## C. Couverture des lecteurs (profil Technicien)
Le passage est GÉNÉRIQUE : `_lecture` parcourt toute la réponse, avec une liste de clés EXCLUES (`PAS_DU_TEXTE_LIBRE`), pas une liste de clés à masquer. Posé par `JsonOnlyMixin` (`apps/installations/views/_openapi.py:48`), donc borné aux vues d'`installations` et au JSON.

| Champ | Sortie | Masqué ? | Preuve |
|---|---|---|---|
| Chantier (notes, consignes, horaires, garanties, notes MES) | liste, détail, en-tête | oui | `_openapi.py:48`, `entete_chantier.py:371` servi par ces vues |
| Chantier (consignes, horaires) | PDF compte rendu | NON | `intervention_pdf.py:279-280` |
| Chantier, intervention, réserve | recherche globale | sans objet | `search.py:195` sous-libellé vide |
| Intervention.compte_rendu | liste, détail, terrain | oui | même mixin |
| Intervention.compte_rendu | ticket SAV, PDF SAV | NON | `sav/serializers.py:345`, `sav/pdf.py:34` |
| Tournée, fiche d'arrivée | JSON | oui | `views/tournee.py:31` |
| Synchro hors ligne | réponse, conflit | oui | `views/field_sync.py:22`, `field_sync.py:323` |
| Réserve (description, résolution, motif) | JSON | oui | `selectors_recette.py:215`, `services.py:2766,2794` |
| Réserve | PDF compte rendu, PV | oui, ligne entière (G4) | `intervention_pdf.py:217`, `selectors.py:3115` |
| Réserve | ticket né d'elle | NON | `views/intervention.py:1824` puis B1 |
| Mémo vocal (transcription) | JSON | oui | `selectors_recette.py:114` |
| Consommation (justification) | JSON | oui | même mixin |
| Consommation (justification) | PDF compte rendu | NON | `intervention_pdf.py:204` |
| Recette, mise en service, pompage | JSON | oui | même mixin |
| Fil du chantier | JSON | oui | `fil_chantier.py:88-110` |
| Fil du chantier | journal unifié `audit_log` | NON | `reporting/insights.py:196-203,307` ; garde `CanViewActivityLog` + responsable, atteignable par un rôle sur mesure |
| Exports xlsx chantiers, interventions, tickets | fichier | sans objet | aucune colonne de texte libre : `dataimport/exports_view.py:78-122`, `views/intervention.py:279` |
| Calendrier, « Ma file » | JSON, ICS | sans objet | titres composés, `reporting/calendar.py:533-573`, `selectors.py:2797`, `sav/selectors.py:1430` |
| Assistant chantiers | JSON | aucun texte libre trouvé | `selectors_assistant.py`, `agent_actions.py` (grep) |
| Assistant SAV | JSON | NON | `views_assistant.py:171` |
| Ticket (description, instructions, historique) | liste, détail, PDF, recherche | NON | B1, B2 |
| Commentaires, activités `records` | JSON, notification | NON | G5 |
| Liens publics, portail | JSON, PDF | non, par décision | `core/texte_libre.py` `masque` |

La garde de test `core/tests/test_texte_libre.py:145` ne regarde que `apps.installations.` : elle ne peut voir ni le SAV, ni la recherche, ni `records`, ni les PDF.

## E. Mention interne dans un document du client
Aucun chemin trouvé qui imprime `[montant réservé au bureau]` : les PDF passent par `pour_document` ou servent le texte brut. Les champs internes imprimés sont ceux de G2.

## Non couvert
Appels HTTP réels, base, `lint-imports`, tests du dépôt. Lus par grep seulement, ou pas lus : `suivi_client.py`, `livraison_pdf.py`, `energy_report.py`, `documents/builders.py`, `HandoverPack.notes`, `dossier_8221.py`, `apps/portail`, `apps/publicapi` (webhooks), `apps/dataimport/export_registry`, `apps/taches`, `apps/crm`, journal d'audit `core`, autres handlers de la synchro et actions groupées, autres écritures hors DRF, écrans du front hors les deux cités.

## FACULTATIF
- F1. `visites/compte_rendu.py` pourrait appeler la détection de `core`.
- F2. Étendre la garde de test aux PDF et à toute app qui sert un texte né d'un chantier.

## B. Tableau des phrases (exécuté ; `[#]` = mention)
Bilan : 140 phrases ; 72 à masquer (30 ratées), 68 à laisser (23 sur-masquées).

| # | phrase | attendu | obtenu | verdict |
|---|---|---|---|---|
| 1 | 'retenue de 900 DH' | masqué | 'retenue de [#]' | ok |
| 2 | 'DH 900' | masqué | '[#]' | ok |
| 3 | '5 KDH' | masqué | '[#]' | ok |
| 4 | '900 D.H.' | masqué | '[#]' | ok |
| 5 | '900-DH' | masqué | '[#]' | ok |
| 6 | '900DHTTC' | masqué | '[#]' | ok |
| 7 | '12 mille DH' | masqué | '[#]' | ok |
| 8 | 'solde : 4 500' | masqué | 'solde : [#]' | ok |
| 9 | 'chèque de 12 000' | masqué | 'chèque de [#]' | ok |
| 10 | 'reste 4 500 à encaisser' | masqué | 'reste [#] à encaisser' | ok |
| 11 | 'Le client paie 12 000 en espèces' | masqué | 'Le client paie 12 000 en espèces' | **FUITE** |
| 12 | 'Il doit encore 3 200' | masqué | 'Il doit encore 3 200' | **FUITE** |
| 13 | '1 200,50 dirhams' | masqué | '[#]' | ok |
| 14 | '2.500 MAD' | masqué | '[#]' | ok |
| 15 | '٩٠٠ درهم' | masqué | '[#]' | ok |
| 16 | '900 درهم' | masqué | '[#]' | ok |
| 17 | '900 dhs' | masqué | '[#]' | ok |
| 18 | 'acompte versé 15 000' | masqué | 'acompte versé [#]' | ok |
| 19 | 'Le client me doit 2 000' | masqué | 'Le client me doit 2 000' | **FUITE** |
| 20 | 'Il a donné 5000 cash' | masqué | 'Il a donné 5000 cash' | **FUITE** |
| 21 | 'Il a versé 3 000 hier' | masqué | 'Il a versé 3 000 hier' | **FUITE** |
| 22 | 'Remise de 10 000 accordée' | masqué | 'Remise de [#] accordée' | ok |
| 23 | 'On lui rembourse 1 500' | masqué | 'On lui rembourse 1 500' | **FUITE** |
| 24 | 'Total 45 000 TTC' | masqué | 'Total 45 000 TTC' | **FUITE** |
| 25 | '45 000 TTC' | masqué | '45 000 TTC' | **FUITE** |
| 26 | 'Total : 45 000' | masqué | 'Total : 45 000' | **FUITE** |
| 27 | 'Pénalité de 2 000' | masqué | 'Pénalité de 2 000' | **FUITE** |
| 28 | 'Marge 12 000 sur ce chantier' | masqué | 'Marge 12 000 sur ce chantier' | **FUITE** |
| 29 | 'Tarif 3 500 la journée' | masqué | 'Tarif 3 500 la journée' | **FUITE** |
| 30 | 'Coût des travaux de reprise du mur : 4 800' | masqué | 'Coût des travaux de reprise du mur : 4 800' | **FUITE** |
| 31 | 'Prix convenu avec le client hier : 7 000' | masqué | 'Prix convenu avec le client hier : 7 000' | **FUITE** |
| 32 | 'Avoir de 650' | masqué | 'Avoir de [#]' | ok |
| 33 | 'Reste à payer 8 000' | masqué | 'Reste à payer [#]' | ok |
| 34 | 'Facturer 350 en plus' | masqué | 'Facturer [#] en plus' | ok |
| 35 | 'MAD 1,200.00' | masqué | '[#]' | ok |
| 36 | '12k DH' | masqué | '[#]' | ok |
| 37 | 'acompte de 12k' | masqué | 'acompte de [#]' | ok |
| 38 | 'cinq mille dirhams' | masqué | '[#]' | ok |
| 39 | 'deux briques et demie de dirhams' | masqué | 'deux briques et demie [#]' | **PARTIEL** |
| 40 | '4 500 dh à récupérer' | masqué | '[#] à récupérer' | ok |
| 41 | '4500drh' | masqué | '4500drh' | **FUITE** |
| 42 | '4500 Dhs.' | masqué | '[#].' | ok |
| 43 | '900 DH/jour' | masqué | '[#]/jour' | ok |
| 44 | '300€' | masqué | '[#]' | ok |
| 45 | '€ 300' | masqué | '[#]' | ok |
| 46 | '$ 500' | masqué | '$ 500' | **FUITE** |
| 47 | '500 USD' | masqué | '500 USD' | **FUITE** |
| 48 | 'caution 2 000' | masqué | 'caution 2 000' | **FUITE** |
| 49 | "prime de 500 pour l'équipe" | masqué | "prime de 500 pour l'équipe" | **FUITE** |
| 50 | 'devis de 85 000' | masqué | 'devis de [#]' | ok |
| 51 | 'Devis à 85 000' | masqué | 'Devis à 85 000' | **FUITE** |
| 52 | 'facturé 1 200' | masqué | 'facturé [#]' | ok |
| 53 | 'Payé 1200/2400' | masqué | 'Payé 1200/2400' | **FUITE** |
| 54 | 'versement 5 000' | masqué | 'versement 5 000' | **FUITE** |
| 55 | 'Virement reçu 20 000' | masqué | 'Virement reçu [#]' | ok |
| 56 | 'Solde (4 500) à voir' | masqué | 'Solde (4 500) à voir' | **FUITE** |
| 57 | 'Solde, soit 4 500' | masqué | 'Solde, soit 4 500' | **FUITE** |
| 58 | 'paiement du solde de tout compte 9 000' | masqué | 'paiement du solde de tout compte [#]' | ok |
| 59 | 'retenue 900,00' | masqué | 'retenue [#]' | ok |
| 60 | 'Il nous manque 900 balles' | masqué | 'Il nous manque 900 balles' | **FUITE** |
| 61 | '900 dirham' | masqué | '[#]' | ok |
| 62 | 'dix mille DH' | masqué | 'dix mille DH' | **FUITE** |
| 63 | '4 500 à encaisser' | masqué | '[#] à encaisser' | ok |
| 64 | 'Encaisser 4500 au client' | masqué | 'Encaisser [#] au client' | ok |
| 65 | 'Il faut récupérer 4 500 chez le client' | masqué | 'Il faut récupérer 4 500 chez le client' | **FUITE** |
| 66 | 'Montant 1 250' | masqué | 'Montant [#]' | ok |
| 67 | '12.000,00 DH' | masqué | '[#]' | ok |
| 68 | '900\xa0DH' | masqué | '[#]' | ok |
| 69 | '900\nDH' | masqué | '[#]' | ok |
| 70 | 'prix 0612' | masqué | 'prix [#]' | ok |
| 71 | '5 000 riyals' | masqué | '5 000 riyals' | **FUITE** |
| 72 | '100 000 centimes' | masqué | '100 000 [#]' | **PARTIEL** |
| 73 | 'Prix du câble à revoir, rangée 3 panneau 12' | intact | 'Prix du câble à revoir, rangée 3 panneau 12' | ok |
| 74 | 'Il faut avoir 12 câbles' | intact | 'Il faut avoir [#] câbles' | **SUR-MASQUAGE** |
| 75 | 'Il faut avoir 12 vis inox' | intact | 'Il faut avoir [#] vis inox' | **SUR-MASQUAGE** |
| 76 | 'remise en état de 4 chevrons' | intact | 'remise en état de 4 chevrons' | ok |
| 77 | 'Prix convenu 06 61 23 45 67' | intact | 'Prix convenu 06 61 23 45 67' | ok |
| 78 | 'Prix convenu, appeler le 0661234567' | intact | 'Prix convenu, appeler le 0661234567' | ok |
| 79 | 'Prix convenu, appeler le +212 661 23 45 67' | intact | 'Prix convenu, appeler le +212 661 23 45 67' | ok |
| 80 | 'norme européenne' | intact | 'norme européenne' | ok |
| 81 | 'Eurotherm' | intact | 'Eurotherm' | ok |
| 82 | '5 centimetres' | intact | '5 centimetres' | ok |
| 83 | '5 centimètres' | intact | '5 centimètres' | ok |
| 84 | 'avant le 15/01' | intact | 'avant le 15/01' | ok |
| 85 | '6 mm²' | intact | '6 mm²' | ok |
| 86 | '12 panneaux de 580 W' | intact | '12 panneaux de 580 W' | ok |
| 87 | 'devis n° 2026-0412' | intact | 'devis n° 2026-0412' | ok |
| 88 | 'facture F-2026-118' | intact | 'facture F-2026-118' | ok |
| 89 | 'Facture 2026-118 à joindre' | intact | 'Facture 2026-118 à joindre' | ok |
| 90 | 'Devis de 12 panneaux' | intact | 'Devis de 12 panneaux' | ok |
| 91 | "Devis d'extension 2 onduleurs" | intact | "Devis d'extension 2 onduleurs" | ok |
| 92 | 'Remise des clés à 14h30' | intact | 'Remise des clés à 14h30' | ok |
| 93 | 'Remise des 4 clés au client' | intact | 'Remise des [#] clés au client' | **SUR-MASQUAGE** |
| 94 | 'Remise à la terre 10 ohms' | intact | 'Remise à la terre [#] ohms' | **SUR-MASQUAGE** |
| 95 | 'Remise en eau 2 bars' | intact | 'Remise en eau [#] bars' | **SUR-MASQUAGE** |
| 96 | 'Avoir 3 échelles sur place' | intact | 'Avoir [#] échelles sur place' | **SUR-MASQUAGE** |
| 97 | 'Il devait avoir 2 ouvriers' | intact | 'Il devait avoir [#] ouvriers' | **SUR-MASQUAGE** |
| 98 | 'On doit avoir 25 cm entre les rails' | intact | 'On doit avoir 25 cm entre les rails' | ok |
| 99 | 'Tranche 2 du chantier' | intact | 'Tranche [#] du chantier' | **SUR-MASQUAGE** |
| 100 | 'Tranchée de 40 cm' | intact | 'Tranchée de 40 cm' | ok |
| 101 | 'Tranchées 12 mètres' | intact | 'Tranchées 12 mètres' | ok |
| 102 | 'Tranche de 6 disjoncteurs' | intact | 'Tranche de [#] disjoncteurs' | **SUR-MASQUAGE** |
| 103 | "Retenue d'eau 200 litres" | intact | "Retenue d'eau [#] litres" | **SUR-MASQUAGE** |
| 104 | 'Retenue par 4 vis' | intact | 'Retenue par [#] vis' | **SUR-MASQUAGE** |
| 105 | "Paysage : 3 arbres font de l'ombre" | intact | "Paysage : [#] arbres font de l'ombre" | **SUR-MASQUAGE** |
| 106 | 'Pays 212' | intact | 'Pays [#]' | **SUR-MASQUAGE** |
| 107 | 'Payer attention au rail 4' | intact | 'Payer attention au rail [#]' | **SUR-MASQUAGE** |
| 108 | 'Coût en temps : 2 jours' | intact | 'Coût en temps : 2 jours' | ok |
| 109 | 'Montant 3 du portique' | intact | 'Montant [#] du portique' | **SUR-MASQUAGE** |
| 110 | 'Montants 60x60 à visser' | intact | 'Montants 60x60 à visser' | ok |
| 111 | 'Montant gauche 120 cm' | intact | 'Montant gauche 120 cm' | ok |
| 112 | 'Facture ONEE à photographier, compteur 45872' | intact | 'Facture ONEE à photographier, compteur 45872' | ok |
| 113 | 'Facture ONEE 45872 à photographier' | intact | 'Facture ONEE [#] à photographier' | **SUR-MASQUAGE** |
| 114 | 'Onduleur 10 K, 3 phases' | intact | 'Onduleur 10 K, 3 phases' | ok |
| 115 | 'Tension 400 V' | intact | 'Tension 400 V' | ok |
| 116 | 'Irradiance 950 W/m²' | intact | 'Irradiance 950 W/m²' | ok |
| 117 | 'Code portail 4512' | intact | 'Code portail 4512' | ok |
| 118 | 'Le client a 2 chiens' | intact | 'Le client a 2 chiens' | ok |
| 119 | 'N° de série 123456789' | intact | 'N° de série 123456789' | ok |
| 120 | 'Rendez-vous le 15 janvier 2027' | intact | 'Rendez-vous le 15 janvier 2027' | ok |
| 121 | 'Livraison le 3 mars' | intact | 'Livraison le 3 mars' | ok |
| 122 | 'Prix fixé le 12 janvier' | intact | 'Prix fixé le [#] janvier' | **SUR-MASQUAGE** |
| 123 | 'Paiement reçu le 15 janvier 2027' | intact | 'Paiement reçu le 15 janvier 2027' | ok |
| 124 | 'Solde prévu semaine 12' | intact | 'Solde prévu semaine [#]' | **SUR-MASQUAGE** |
| 125 | 'Câble 4x6 mm²' | intact | 'Câble 4x6 mm²' | ok |
| 126 | 'Température 45 °C' | intact | 'Température 45 °C' | ok |
| 127 | 'Rail de 3 200 mm' | intact | 'Rail de 3 200 mm' | ok |
| 128 | 'Rail MAD-12' | intact | 'Rail MAD-12' | ok |
| 129 | 'Couple de serrage 14 Nm' | intact | 'Couple de serrage 14 Nm' | ok |
| 130 | 'Couple de serrage 12 N.m, avoir 2 clés' | intact | 'Couple de serrage 12 N.m, avoir [#] clés' | **SUR-MASQUAGE** |
| 131 | 'Encaissement de la boîte 60 mm' | intact | 'Encaissement de la boîte 60 mm' | ok |
| 132 | 'Encaisser 3 boîtes dans le mur' | intact | 'Encaisser [#] boîtes dans le mur' | **SUR-MASQUAGE** |
| 133 | 'Le mur a été payé' | intact | 'Le mur a été payé' | ok |
| 134 | 'Avoirs : 2 rails restants' | intact | 'Avoirs : [#] rails restants' | **SUR-MASQUAGE** |
| 135 | "Espèces d'oiseaux : 3 nids" | intact | "Espèces d'oiseaux : [#] nids" | **SUR-MASQUAGE** |
| 136 | 'Un centime de jeu' | intact | '[#] de jeu' | **SUR-MASQUAGE** |
| 137 | 'Réserve n° 3 sur le solde' | intact | 'Réserve n° 3 sur le solde' | ok |
| 138 | 'Acompte de 30 % reçu' | intact | 'Acompte de 30 % reçu' | ok |
| 139 | 'Virement attendu sous 48 h' | intact | 'Virement attendu sous 48 h' | ok |
| 140 | 'la dhs' | intact | 'la dhs' | ok |
72 68 [30, 23]
--- ACTE
"Onduleur à refixer, retenue de 900 DH jusqu'à la reprise (avant le 15/01)" ->LIGNE '<M>' ->PROP 'Onduleur à refixer (avant le 15/01)'
'Retenue 900 DH' ->LIGNE '<M>' ->PROP ''
'Carrelage fendu, il doit encore 3 200' ->LIGNE 'Carrelage fendu, il doit encore 3 200' ->PROP 'Carrelage fendu, il doit encore 3 200'
'Refixer le rail.\nRetenue de 900\nDH sur solde' ->LIGNE 'Refixer le rail.\n<M>\n<M>' ->PROP 'Refixer le rail.'
'Prix du câble à revoir, rangée 3' ->LIGNE 'Prix du câble à revoir, rangée 3' ->PROP 'Prix du câble à revoir, rangée 3'
'Mur fendu et avoir 12 vis' ->LIGNE '<M>' ->PROP 'Mur fendu'
