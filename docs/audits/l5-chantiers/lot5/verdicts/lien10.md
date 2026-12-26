# LIEN10 — le lien de suivi public ne donne plus de document à montants (D-CHL5-47 réponse a, ACHT1947)

Pile chl5 (écran 5261, API 8051), commit 9f1a174871, horloge du navigateur figée au 26/12/2026 10:30. Chantier témoin : 73 « Usine Atlas Plast » (CHT-202612-0006), devis accepté DEV-L5-05 (980 000) et acompte encaissé (294 000). Compléments : chantiers 69 et 77.

**Verdict : la correction tient. Aucun défaut de la correction trouvé.** Points 1, 2, 3, 4, 5, 7 PASS ; point 6 et « compte d'une autre société » NON JOUABLES.

| Point | Verdict | Preuve |
|---|---|---|
| 1. Lien du Responsable, sans compte, 390 et 1440 | PASS | Interventions › pose 73 › Outils › « Générer le lien de suivi » (200, jeton 0_2H…). « Vos documents » = seulement « Compte rendu d'intervention · 25 déc. · Ouvrir ». Ni reçu, ni devis en document, ni emplacement vide, ni promesse. Aucun montant dans la page ni dans la réponse de l'API (1 633 octets, JSON, lue en entier) ; 97 réponses, aucune 4xx/5xx, console vide, aucun débord. Le compte rendu s'ouvre (200) et son PDF aussi (200 application/pdf, 21 Ko). `cap/p1-public-390.png`, `cap/p1-public-1440.png`, `cap/p1-cr-390.png`, `cap/p1.json` |
| 1 bis. Chantier avec documents de vente mais sans compte rendu (69, jeton J3It… ; 77, jeton 7IkM…) | PASS | « Aucun document à consulter pour le moment. », sans promesse de devis ni de reçu. `cap/p1b-public-390.png` |
| 2. Lien d'un Technicien, 390 | PASS | Même page mot pour mot que celle du Responsable (200, jeton hALm…). À côté du bouton : « Lien public à envoyer au client — statut, technicien et heure d'arrivée estimée. Aucun prix, aucune note interne. » : « Aucun prix » est maintenant vrai. L'heure d'arrivée n'a pas pu être vue (voir Non joué). `cap/p2-lien.png`, `cap/p2-public-390.png`, `cap/p2.json` |
| 3. Anciennes adresses et variantes, sans compte | PASS | 4 liens, ports 8051 et 5261. `…/<jeton>/devis-signe/`, `/recu-acompte/`, puis `/devis-accepte/`, `/devis/pdf/`, `/recu/`, `/documents-vente/…`, sans barre finale : 404 JSON « Ressource introuvable. ». Adresses du bureau sans compte, même avec `?token=` : 401 JSON. Jamais un PDF, jamais un 500. `cap/p1-adresses.json`, `cap/p2-adresses.json` |
| 4. Bureau : Directeur, Responsable, Admin des ventes | PASS | Pastille « Documents 3 » (vue chez le Responsable) ; « Devis accepté », « Reçu de l'acompte · 12/12/2026 », « Compte rendu d'intervention · 25/12/2026 ». Un clic sur chacun des deux premiers : 200 application/pdf. PDF du Responsable lus : devis TOTAL TTC 980 000,00 ; reçu 294 000,00, reste sur la vente 686 000,00, comme la carte « L'argent ». `cap/p4-responsable-documents.png`, `cap/p4-*-res.json` |
| 4. Technicien | PASS | « Devis accepté · accès réservé », « Reçu de l'acompte · 12/12/2026 · accès réservé », sans lien ; l'API rend `url: null`. Demande directe : 403 « Les montants du chantier ne sont pas visibles pour votre rôle. ». L'« Archive documentaire » voisine dit aussi « Pas accessible avec votre compte ». `cap/p4-technicien-documents.png`, `cap/p5-rev_technicien-archive.png` |
| 4. Commercial (constat) | — | Il n'a que l'état de ses 2 chantiers, sans fiche ni documents : « Vous voyez l'état du chantier. Le détail est suivi par le bureau. ». Fiche 73 : « Chantier introuvable ». Demandes directes : 403, y compris pour la liste des documents de ses propres chantiers. `cap/p5-commercial-liste.png`, `cap/p4-commercial-res.json` |
| 4. Compte d'une autre société | NON JOUABLE | Le semis n'a qu'une société. Seul essai : numéros 999999, 1, 2, 67 avec le Responsable, 404. Cela ne prouve pas le cloisonnement entre sociétés. |
| 5. « Ce que voit le client » | PASS | Texte identique, comparé par script, à la page publique pour Responsable, Directeur, Admin des ventes et Technicien ; sans les deux documents. `cap/p4-responsable-apercu.png`, `cap/p4-technicien-apercu-bas.png`, `cap/p5.json` (« egal ») |
| 6. Portail avec compte | NON JOUABLE | Aucun compte client du portail parmi les profils fournis. L'ouverture du devis accepté au portail n'est donc PAS prouvée. |
| 7. Rien d'autre n'a disparu | PASS | Bureau et client disent la même chose : étape 4 sur 7, pose depuis le 25 déc., jour 2 sur 4, fin le 28 déc., équipe Hamza, compte rendu du 25. Aucune 4xx/5xx inattendue, console vide sur les parcours joués. `cap/p4-responsable-01-fiche.png` |

## Défauts
Aucun défaut de la correction.

Deux lectures à ne pas prendre pour des défauts : « Devis accepté » reste sur la page du client comme nom de la première des 7 étapes, sans lien ; le PDF du compte rendu porte « SARL (essai) au capital de 100 000,00 DH », mention légale de la société et non montant de la vente.

## À vérifier (non prouvé, hors de la correction)
- « heure d'arrivée estimée » : aucune intervention « En route » dans la liste du second technicien.
- « Tout exporter (.xlsx) » de l'archive documentaire, offert au Technicien : fichier non ouvert.
- Le plan `PLAN_AUDIT_CHANTIERS.md` écrit encore ACHT1947 en attente de la réponse, alors que D-CHL5-47 est répondue.

## Incidents de mes scripts
Un parcours (second technicien, « Coopérative Agdal ») s'est arrêté : cette intervention n'est pas dans sa liste. Erreur de mon choix, pas du produit ; `cap/p6.json` le montre.

## Laissé sur la pile
Liens de suivi créés ou réutilisés sur les interventions 4, 5, 10 et 17. Aucune autre écriture, aucun envoi, aucune signature.
