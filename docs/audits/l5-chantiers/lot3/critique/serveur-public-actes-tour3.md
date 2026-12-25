# Critique serveur, tour 3 : public, rôles sans montant, actes

Surface : `git diff origin/main...HEAD` (base `75d4ab66ae`, code lu à `c746f99da1` ; `b67c4b3f1c` n'ajoute que des preuves et des verdicts).
Chemins relatifs à `backend/django_core/apps/installations/` sauf mention.
« Exécuté » = `python` sur les fonctions réelles, objets factices, sans base. Le reste est « lu ». Aucun test lancé, aucun serveur, aucun rejeu avec un compte.

**Bilan : 0 bloquant, 2 sérieux, 3 mineurs.** Aucun montant, prix d'achat ou marge trouvé chez le public ou un rôle sans droit.

## Constats

### S1. SÉRIEUX : le téléphone d'un client opposé (STOP) sort encore vers le terrain
Décision : ACHT1516, « fini quand un client qui s'oppose au contact n'expose aucun numéro au technicien ».
Tenu dans `GET interventions/`, `GET interventions/<id>/` (`views/intervention_liens.py:124-147`) et Ma journée (`journee_terrain.py:122-146`, `:229-232`). Pas ailleurs :
- `entete_chantier.py:369-377` `client_site` : `telephone` servi avec `client_pii_voir`, sans `peut_contacter`. Affiché par `frontend/src/features/installations/fiche/ClientChantier.jsx:48` et `FicheChantier.jsx:42` (Appeler, WhatsApp).
- `serializers.py:343-344` : champ brut, embarqué dans la fiche par `:612` (`interventions`) ; la fiche sert aussi son propre `contact_site_telephone`.
- Réponses brutes de `InterventionSerializer` : `views/intervention.py:584` (annuler), `:845` (départ), `:895` (arrivée), `:908` (retour), `:2347`, `:2412`, `:2463` (signature client) ; `views/installation.py:1598`.
- PDF interne du compte rendu : `intervention_pdf.py:265` puis `templates/pdf/compte_rendu_intervention.html:101`, route `views/intervention.py:2171` ouverte à `IsAnyRole`.

Le Technicien y accède : `client_pii_voir` est dans `TECHNICIEN_PERMISSIONS` (`apps/roles/permissions_registre.py:1245-1254`), et `views/installation.py:270-277` lui ouvre la fiche du chantier où il est affecté.
Exécuté, même client avec `lead.ne_plus_contacter=True`, même compte :
`peut_contacter` = False ; `journee_terrain.contact_site` : `telephone: None` + motif ; `entete_chantier.client_site` : `telephone: '+212611111111'`.
Scénario : le technicien ouvre la fiche du chantier depuis sa journée ; le bouton Appeler y est, avec le numéro.
Attendu : la règle dans le sérialiseur et dans `client_site`, pas dans deux vues. Le numéro brut du sérialiseur et de `client_site` préexiste sur `origin/main` ; le critère de fin d'ACHT1516 n'est pas atteint. Déjà vu en partie (`cochage-aveugle-B.md` constat 3, `rapports/srv-terrain.md:158`) : seules la liste et la fiche d'intervention ont été reprises.

### S2. SÉRIEUX : une réserve LEVÉE ou RETIRÉE peut rester imprimée comme ouverte sur le PV de réception
`apps/documents/contrats/contenu.py:1478-1492` `_reserves_du_chantier` ajoute les réserves ouvertes à la liste servie, que l'éditeur recharge telle quelle (`frontend/src/pages/installations/contrats/sections.js:125-127`). Dès que le bureau touche à cette section, TOUTE la liste part en surcharge (`surchargesModifiees`), réserves du chantier comprises. Elles deviennent des réserves « écrites à la main », que plus rien ne retire.
Exécuté sur la fonction réelle :
1. réserve ouverte « Joint à refaire (signalée le 20/12/2026) » → imprimée, correct ;
2. le bureau ajoute « Nettoyage du toit » et enregistre ; la réserve est ensuite levée → `reserves` = [« Joint à refaire (signalée le 20/12/2026) », « Nettoyage du toit »].

Effet : le client signe un PV qui déclare non levé un défaut réparé. Si la levée était la seule réserve, le PV prononcé coche « avec réserves » (`contrats/rendu/documents.py:280-290`). Même effet si le texte de la réserve est corrigé côté chantier : ancienne et nouvelle version imprimées.
Attendu : seules les réserves OUVERTES du chantier (docstring de la fonction, ACHT1528). Il faut distinguer à l'enregistrement les lignes venues du chantier de celles tapées. Introduit par ce diff. L'enchaînement écran puis serveur est lu, non rejoué ; le bureau peut effacer la ligne à la main s'il la voit.

### M1. MINEUR : le compte rendu public reste servi après l'annulation du chantier
`public_views.py:265-275` `_rapport_publiable` ne regarde que le statut et les 90 jours ; ni `installation.annule` ni `annulee`. Utilisé par la page, les photos et le PDF. L'annulation du chantier laisse les interventions terminées telles quelles (`services.py:6436-6438`).
Exécuté : intervention terminée ce jour, `Installation(annule=True)` → `True` (servi).
Scénario : chantier annulé après une visite terminée ; la page de suivi, ses photos et les actes rendent 404, l'adresse du compte rendu répond encore. Préexistant sur `origin/main`. Pas de donnée d'un autre client, pas de montant.

### M2. MINEUR : un identifiant de connexion peut sortir comme prénom du conseiller
`suivi_client.py:217-228` `_conseiller` ne refuse que « @ », alors que `nom_public` (`:73-86`) refuse aussi un prénom égal à l'identifiant ou au courriel.
Exécuté : compte `first_name='hkarim'`, `username='hkarim'` → `{'prenom': 'hkarim', 'telephone': …}` ; `nom_public` rend `None` pour un prénom égal à l'identifiant.
Attendu : sa propre docstring, « Jamais un identifiant ». Ne se produit que si le compte a été saisi ainsi. Le téléphone du conseiller est voulu (ACHT1502).

### M3. MINEUR : PV arabe, réserves du chantier imprimées en français sans avertissement
`apps/documents/contrats/contenu.py:1813-1836` ne lit que les surcharges de l'acte. Les réserves ajoutées par `_reserves_du_chantier` s'impriment en français (« … (signalée le 20/12/2026) ») dans l'acte arabe, sans la phrase « ces textes s'impriment en français » que le bureau reçoit pour une réserve tapée. Lu, non exécuté.

## Les huit points

| Point | Verdict |
|---|---|
| 1 Montants, prix d'achat | rien trouvé, tableau ci-dessous |
| 2 Identité servie au public | ok sauf M2 ; `nom_public` = champ prénom seul ; compte rendu et PDF publics en prénoms (`public_views.py:305-306` et `:373`, `prenoms=True`) : M1 du tour 2 corrigé |
| 3 STOP | non tenu : S1 |
| 4 Liens publics | jetons `secrets.token_urlsafe(32)` ou signés (actes, 30 jours) ; 404 neutre et unique ; pas d'identifiant à énumérer sans jeton ; annulation : M1. Photo : M2 du tour 2 corrigé (`photos_client.py:180-204`) |
| 4 bis Adresse du compte rendu | chemin relatif à l'écran (`suivi_client.py:231-232`), pas bâti sur l'hôte d'API. `backend/caddy/Caddyfile:43-46` : écran et API sur le même hôte |
| 5 Dépôts | type lu dans les octets (PDF, PNG, JPEG, WebP), 10 Mo, société de l'intervention ; exécuté : SVG et HTML refusés. Aucun dépôt public hormis la signature d'acte (PNG borné) |
| 6 PV de réception | ouvertes seulement (`selectors_recette.py:116-139`), case liée à la liste, acte émis ou signé figé, lecture par `selectors_recette` ; défaut : S2. Frise et solde lisent le même `vente` (`contenu.py:414`) |
| 7 Garde d'étape | `views_contrats.py` : émettre, régénérer et modifier un acte ÉMIS passent par `_emission_pv_gardee`. Signé modifié par passe-outre : redevient brouillon, son émission est gardée. L'ancien PV (`documents/builders.py:1384-1435`) lit la même règle |
| 8 Multi-société | requêtes ajoutées relevées par grep : aucune sans borne vue ; les lectures par `pk` seul portent sur un objet déjà borné ; aucune société lue dans le corps |

## Réponses nouvelles ou modifiées

| Réponse | Lecteur | Argent |
|---|---|---|
| `chantiers/<id>/argent/` | `ventes_voir` ET `prix_vente_voir`, sinon 403 (`views/chantier_fiche.py:51`) | TTC ; `cout` au seul Directeur avec `prix_achat_voir` (`argent_chantier.py:18-20`) |
| synthèse, Aujourd'hui | lecteurs du module | montant et total `null` sans droit (`synthese_chantiers.py:291-305`, `:315`, `:409`, `:422`) |
| fil | lecteurs de la fiche | « Paiement reçu » seulement avec le droit |
| fiche, carte, `etat_fiche`, `prochaine_action`, préparation | tous, Technicien compris | phrases sans chiffre (« Solde à encaisser ») |
| planning, matériel, réception, demandes d'achat (`oa.listing` seul changé) | lecteurs du module | aucun montant ajouté |
| Ma journée, intervention, confirmation de pose, photos | terrain, bureau | aucun |
| page de suivi, compte rendu, photo | public | aucun |
| actes (détail, dossier, refus 409) | livraison et réception sans montant ; phrases de refus sans chiffre (`views_contrats.py:126-150`) | selon le droit |

`cout.depense` est un total calculé au prix d'achat : la consigne « pour quelque rôle que ce soit » s'y oppose, mais ACHT1002 / ACHT1510 le réservent au Directeur habilité. Compté conforme ; à trancher si la consigne prime.

## FACULTATIF
- `nom_public` rend « Hamza Alaoui » si le nom complet est saisi dans le champ prénom (exécuté).
- La page du lien « technicien en route » sert l'avatar du technicien (`selectors.py:2538`). Préexistant ; aucune décision lue ne le vise.
- Vente avec avoir : la frise montre la tranche solde « à venir » alors que rien ne restera dû (exécuté : prix 100 000, payé 30 000, reste 60 000). Montants justes, calcul préexistant.
- Notes libres du fil : un montant tapé à la main y serait lu par tous.

## Non couvert
- Aucun test, aucune requête HTTP, aucun rejeu avec un compte Technicien ou Commercial.
- Corps des sérialiseurs non modifiés par le diff ; planning et matériel vus par leurs lignes ajoutées et leurs gardes, pas lus en entier.
- PDF : gabarits lus en partie, aucun rendu.
- Écart à la consigne : un `git fetch -q` a été lancé dans mon premier lot, avant lecture du brief qui l'interdit. Aucun fichier de travail touché ; effet sur `origin/*` non vérifié. Non répété.
