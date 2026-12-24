# Critique serveur, tour 2 : montants, prix d'achat, page publique, sociétés

Surface : `git diff origin/main...HEAD -- backend/django_core/apps`, tête `66e0717f77`.
Règle vérifiée : « aucun montant visible sans le droit, aucun prix d'achat nulle part ».
**Tout ce qui suit est « lu, non exécuté »** : aucun test, aucun serveur, aucune requête réelle.
Chemins relatifs à `backend/django_core/apps/installations/` sauf mention.

## Verdict

- Bloquant : 0. Grave : 0.
- Mineur : 2 (M1, M2), page publique du client, sans montant.
- Aucun montant servi à un rôle sans le droit, aucun `prix_achat` dans une réponse ou un PDF
  de la surface changée, aucune fuite entre sociétés : rien trouvé à la lecture.

## Les droits

| Droit | Définition | Règle |
|---|---|---|
| Montants de vente | `prochaine_action.py:18-28` `voit_montants_vente` | `ventes_voir` ET `prix_vente_voir` (superuser et compte hérité sans rôle fin : oui) |
| Ventes | `synthese_chantiers.py:79` `a_le_droit(user, 'ventes_voir')` | même repli |
| Coût | `argent_chantier.py:18-20` `voit_le_cout` | Directeur ET `prix_achat_voir` |
| Montants des actes | `apps/documents/views_contrats.py:213` `_sans_montant` | version sans montant sinon |

## 1. Réponses ajoutées ou changées, clés d'argent et garde

| Réponse | Clés d'argent | Garde |
|---|---|---|
| `chantiers/{id}/argent/` | vendu, encaissé, reste TTC, `prochaine_echeance.montant_ttc` et `pourcentage` | 403 : `views/chantier_fiche.py:51` |
| idem, bloc `cout` | `prevu`, `depense` (totaux, jamais un prix unitaire) | `argent_chantier.py:126` |
| `chantiers/{id}/fil/` | texte « Paiement reçu : 18 600 DH » | `fil_chantier.py:177` : la ligne n'est pas construite sans le droit |
| en-tête, `prochaine_action` | point « acompte », `valeur` = payé TTC | `prochaine_action.py:63` (`montants`) |
| `prochaine_action.libelle` | aucun chiffre ; « Facturer : <tranche> » | sans garde sur le libellé (O1) ; le geste est retiré : `prochaine_action.py:35-37` |
| `chantiers/aujourdhui/`, `chantiers/synthese/` | `a_encaisser` (montant, total), `par_etape[].a_encaisser_ttc`, phrase « À encaisser : Acompte (18 600 DH) » de `a_regler` | bloc absent sans `ventes_voir` (`synthese_chantiers.py:270`, `:325`) ; montants et totaux à `null` sans `voit_montants_vente` (`:272`, `:326`, `_servir`, `_total_servi`) ; la phrase n'écrit le chiffre que s'il est servi (`_ligne_argent`) ; clés privées retirées (`_public`) |
| cartes de « par étape » | aucune ; « <tranche> à encaisser » sans chiffre, `reste_a_payer` en oui/non | tranche nommée seulement avec `ventes_voir` : `carte_chantier.py:513-530`, `:333` |
| `chantiers/planning-semaine/` | aucune (codes de manque) | sans objet |
| `chantiers/materiel/` | aucune ; ni prix ni total de commande | détail réservé par `materiel_chantiers.py:373`, sinon `{date, a_charger}` |
| `NouvelleDonneeView` (`views/chantier_synthese.py`), équipes, réserves, mise en service | aucune | sans objet |
| journée et intervention du technicien (`journee_terrain.py`, `serializers.py`, `views/intervention*.py`) | aucune ; `facture_id` et référence du devis seulement | sans objet |
| réception (`selectors_recette.py`) | aucune | sans objet |
| PV, BL (`apps/documents/views_contrats.py`) | selon l'acte | `sans_montant=_sans_montant(request)` sur l'émission normale ET le passe-outre |
| `chantiers/a-facturer/` | aucune (type et libellé de tranche) | `ventes_creer`, `views/installation.py:363` |
| page du client (`suivi_client.py`, `public_views.py`, `photos_client.py`, `models_suivi_client.py`, `confirmation_pose.py`) | aucune : liste blanche `CLES` | sans objet |

Contrôle de couverture : comptage, par fichier, des lignes AJOUTÉES qui contiennent
`_ttc|_ht|montant|prix|total|solde| DH|cout|encaisse` (hors tests et migrations). Les fichiers de
code qui ressortent sont tous dans le tableau : `synthese_chantiers`, `argent_chantier`,
`carte_chantier`, `prochaine_action`, `planning_semaine`, `entete_chantier`, `materiel_chantiers`,
`views/intervention_liens`, `jalon_reception` (écrit une clé d'échéance, ne sert rien),
`selectors_recette`, `fil_chantier`, `documents/views_contrats`.

## 2. `prix_achat`

`git grep -n "prix_achat" -- installations documents` hors tests et migrations : 53 lignes.
- Ajoutées par ce diff : deux lignes de code, dans `argent_chantier.py` (lecture interne ; seul un
  total sort, au Directeur habilité).
- `documents` : commentaires et docstrings seulement.
- Préexistant : `serializers.py:1584-1687` et `serializers_blocs.py` masqués sans `prix_achat_voir` ;
  `views/gr_ir.py`, `kitting.py`, `program.py`, `controle_budgetaire.py` gardés par
  `prix_achat_voir` ; `chantiers/{id}/cout/` réservé à l'administrateur.
- Compte rendu PDF et public : numéros de série, consommation et réserves sans prix.

## 3. Page publique du client

- Jeton : cherché par égalité stricte en base (`public_views.py:172-177`), aléatoire long ; une seule
  404 neutre pour inconnu, expiré, coupé, annulé. Pas d'énumération par identifiant.
- « Documents » (`suivi_client.py:208-226`) : comptes rendus du même chantier et de la même société,
  jamais un devis ni un prix.
- Technicien et conseiller : prénom seul (`nom_public`, `suivi_client.py:71`).
- Journaux : les lignes ajoutées écrivent l'objet ou l'identifiant du chantier, jamais le jeton.

### M1. Mineur, à trancher : le nom de famille du technicien est à un clic de la page du client
La page n'écrit que le prénom, mais son bloc « Documents » ouvre `/intervention-rapport/<jeton>`, dont
la réponse sert `equipe` et `reserves[].assignee` en **nom complet** :
`selectors.py::intervention_rapport_public_payload` → `intervention_pdf.py::_equipe_payload` et
`_reserves_payload` → `parametres/selectors.py:86-103::nom_intervenant` (`get_full_name()`).
Scénario : intervention terminée, lien de compte rendu existant ; le client ouvre sa page (« L'équipe
de Hamza »), touche « Compte rendu d'intervention », lit « Hamza <nom de famille> ».
Le nom complet du compte rendu est PRÉEXISTANT et voulu (APDF41, « par leur NOM »). Ce lot ajoute le
lien sur la page. Deux règles se contredisent : soit le compte rendu garde son nom complet par
décision écrite, soit il passe au prénom.

### M2. Mineur : une photo du client reste servie quand la page ne la montre plus
`photos_client.py:175-183::photo_publique` vérifie l'état ACCEPTÉE et le chantier non annulé, mais pas
`intervention.annulee`, alors que la liste de la page l'exige
(`photos_client.py:152-166::nouvelles_du_chantier`, `intervention__annulee=False`). Elle ne regarde
pas non plus l'expiration ou la coupure du lien du client (`public_views.py:174`).
Scénario : photo acceptée, puis intervention annulée ou lien du client coupé ; la page disparaît ou
retire la photo, mais l'adresse gardée de la photo la sert encore. Portée limitée : il faut déjà
connaître l'adresse (jeton long) ; aucune donnée d'un autre client.

## 4. Sociétés

Chaque réponse part de `request.user.company` ou de l'objet déjà filtré : `get_object()` (404 hors
société ou hors portée) pour argent, fil, réception, suivi ; filtre de société dans les synthèses, le
planning, le matériel, la journée, l'en-tête ; `suivi_du_lead(company, …)` et
`date_visite_faite_du_lead(company, …)` bornés. Aucune société lue dans le corps. Aucune fuite trouvée.

## Optionnel

- O1. `prochaine_action.py:164-167` sert « Facturer : <libellé de tranche> » sans regarder
  `ventes_voir`, alors que la carte ne nomme la tranche qu'avec ce droit. Les libellés par défaut n'ont
  ni pourcentage ni montant (`ventes/utils/echeancier.py:45-53`) ; seul un libellé tapé à la main
  (`:196`) pourrait en porter un.
- O2. `avertissements_cloture` (« solde non encaissé », sans chiffre) est servi à tout lecteur du
  détail. Préexistant.
- O3. Les textes libres (notes du fil, note de livraison, objet d'une demande) peuvent porter un
  montant tapé par quelqu'un.
- O4. Un compte hérité sans rôle fin voit les montants : repli historique, préexistant.
- O5. La limite d'appels publics est comptée par adresse IP ET jeton : elle ne freine pas l'essai de
  jetons différents. Sans portée pratique vu la longueur du jeton.

## Non couvert

- Aucune exécution : ni test, ni appel réel avec un compte Technicien ou Commercial.
- Gabarits HTML et PDF des actes (`sans_montant`) et du compte rendu : le drapeau est suivi jusqu'à
  l'appel, pas jusqu'au rendu.
- Écrans (`frontend`, `apps/web`), exports et points d'accès non touchés par ce diff.
- Contenu des migrations du lot ; journaux du serveur web (l'adresse contient le jeton).
