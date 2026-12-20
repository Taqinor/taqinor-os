# Critique adverse du diff SERVEUR — lot 1 Chantiers

- Arbre : `/tmp/claude-0/s/967666534202/scratchpad/integ`, branche `integ-l5ch`, tête `b168d8f032`.
- Diff lu : `git diff ed369404a3..HEAD -- backend/django_core` (37 fichiers, 5 356 lignes ajoutées, 8 retirées, tout sous `apps/installations/`).
- Date de la critique : 2026-12-19. Lecture seule, aucun fichier du produit modifié.
- **Aucun test n'a tourné sur une base** : `pile/RECETTE.md` est absent (`ls pile/` = `env.sh logs pgdata pgrun revue-env.sh src tester.sh venv`), donc `tester.sh` n'a pas été lancé. Les deux bloquants sont prouvés par introspection SANS base (venv de la pile, `django.setup()`, rien d'écrit). Tout le reste est « lu dans le code, non exécuté » et le dit.

Décompte : **2 BLOQUANTS, 7 IMPORTANTS, 11 OPTIONNELS**.

---

## BLOQUANTS avant fusion

### B1 — Les sept nouvelles routes répondent 403 à tout le monde sauf l'administrateur

- **Où** : `apps/installations/views/installation.py::InstallationViewSet.get_permissions` (l. 259) ; code mort : `views/chantier_fiche.py::ChantierFicheMixin.get_permissions`, `views/chantier_synthese.py::ChantierSyntheseMixin.get_permissions`, et le `permission_classes=[LectureDuModule]` de l'action `planning_semaine`.
- **Cause** : `InstallationViewSet` définit SON `get_permissions`, qui ne fait jamais `super().get_permissions()` et finit par `return [IsAdminRole()]` pour toute action absente de ses listes. Le lot a ajouté les mixins en bases de la classe mais n'a pas ajouté les sept actions aux listes ; les `get_permissions` des mixins sont masqués par l'ordre de résolution, et un `permission_classes` posé sur `@action` n'a d'effet que par le `get_permissions` par défaut de DRF.
- **Preuve** (introspection, sortie réelle) :
  ```
  own get_permissions: True InstallationViewSet.get_permissions
  MRO: ['InstallationViewSet', 'ChantierFicheMixin', 'ChantierSyntheseMixin', 'ChantierAssistantMixin', 'JsonOnlyMixin', 'CompanyScopedModelViewSet']
  calls super: False
  argent -> ['IsAdminRole'] ; fil -> ['IsAdminRole'] ; materiel -> ['IsAdminRole'] ; suivi_client -> ['IsAdminRole']
  synthese -> ['IsAdminRole'] ; aujourdhui -> ['IsAdminRole']
  planning_semaine -> ['IsAdminRole'] | action kwargs permission_classes: ['LectureDuModule']
  retrieve -> ['LectureDuModule'] ; historique -> ['LectureDuModule']
  ```
- **Scénario** : un Commercial, un Responsable de chantier, un Technicien ou un compte hérité `role_legacy='responsable'` ouvre « Aujourd'hui », « Matériel », « Planning » ou une fiche. `GET chantiers/synthese/`, `aujourdhui/`, `materiel/`, `planning-semaine/`, `{id}/argent/`, `{id}/fil/`, `{id}/suivi-client/` renvoient 403. Les écrans du lot sont inutilisables pour les rôles auxquels ils sont destinés. Le défaut est fermé (aucune fuite), mais la fonction n'est pas livrée.
- **Plus petit correctif** : ajouter `'argent', 'fil', 'materiel', 'suivi_client', 'synthese', 'aujourdhui', 'planning_semaine'` à la liste `LectureDuModule` de `InstallationViewSet.get_permissions` (là où sont déjà `etat_assistant`, `liste_assistant`), et supprimer les deux `get_permissions` morts des mixins pour qu'une seule liste fasse foi.
- **Un test du lot l'aurait-il attrapé ?** Oui, dès qu'ils tourneront : `tests_argent_chantier.py::test_commercial_sans_cout` attend 200, et tout `tests_synthese_chantiers.py` utilise `role_legacy='responsable'` et affirme 200. Attention : `tests_argent_chantier.py::test_technicien_refus_en_clair` passerait pour la mauvaise raison (403 d'`IsAdminRole`, pas le message `MESSAGE_REFUS`) s'il n'affirme que le code. **Test manquant** : un test de garde qui, pour chaque action de `ACTIONS_FICHE + ACTIONS_SYNTHESE + ('planning_semaine',)`, affirme que `InstallationViewSet(action=a).get_permissions()` contient `LectureDuModule` ; et une affirmation du texte du refus technicien.

### B2 — `GET chantiers/aujourdhui/` plante (500) dès qu'une intervention existe

- **Où** : `apps/installations/synthese_chantiers.py::aujourdhui`, lignes 262, 267, 285, 288, 291.
- **Cause** : le code lit `i.type` et `i.get_type_display()` ; le modèle `Intervention` n'a pas de champ `type` (le champ est `type_intervention`).
  ```python
  262: pose = i.type == 'pose' and i.installation.duree_pose_jours
  267: 'libelle': i.get_type_display(),
  285: if i.equipe_ref_id and i.type == 'pose':
  288: 'libelle': f'{_client(i.installation) or i.installation.reference}, {i.get_type_display()}',
  291: 'a_deplacer': bool(i.equipe_ref_id and i.type == 'pose' and pris.get(i.equipe_ref_id, 0) > 1),
  ```
- **Preuve** (introspection, sortie réelle) :
  ```
  Intervention.type: False get_type_display: False get_type_intervention_display: True
  i.type -> AttributeError 'Intervention' object has no attribute 'type'
  i.get_type_display() -> AttributeError 'Intervention' object has no attribute 'get_type_display'
  ```
- **Scénario** : le Directeur ouvre l'écran du matin. Dès qu'une intervention non annulée visible est prévue dans les 7 jours à venir (ligne 288, évaluée pour chaque intervention), ou qu'une est `en_route` / `sur_site` aujourd'hui (ligne 262), la réponse est une erreur 500. C'est le cas normal d'une société en activité : l'écran « Aujourd'hui » ne s'ouvre jamais.
- **Plus petit correctif** : `i.type_intervention` et `i.get_type_intervention_display()` aux cinq lignes.
- **Un test du lot l'aurait-il attrapé ?** Non. `tests_synthese_chantiers.py::test_aujourdhui_suit_le_contrat` ne crée aucune `Intervention` (`grep "Intervention.objects.create" tests_synthese_chantiers.py` : aucun résultat). **Test manquant** : une pose avec `equipe_ref` à J+1 et une intervention `sur_site` aujourd'hui, affirmer 200, le contenu de `jours[0].lignes` et de `sur_le_terrain[0]` (`libelle`, `jour`, `a_deplacer`).

---

## IMPORTANTS (lus dans le code, non exécutés)

### I1 — « À encaisser » : montant attribué par rang, pas par tranche ; total partiel à côté d'un compte complet
- **Où** : `synthese_chantiers.py::_a_encaisser` (l. 54-88).
- `chantiers_a_facturer` rend la tranche due (`d['tranche']` = `jalon.tranche_echeancier`, `services.py` l. 6737) mais le code l'ignore : il prend `echeances[:k]`, les k premières tranches « à faire » du plan (`vente_facturation.py` l. 752, chaque échéance porte pourtant sa `cle`).
- **Scénario** : sur un chantier, le jalon du solde est coché atteint alors que celui de la tranche intermédiaire ne l'est pas (les jalons se cochent un par un). Une tranche due, `k = 1` : la carte additionne le montant de la tranche intermédiaire, pas celui du solde. Le Directeur lit un montant « à encaisser » faux, par colonne et au total.
- Second défaut : un chantier dont le devis n'est pas la tête de chaîne a `prochaines_echeances = []`, il est sauté (`continue`), mais `nb_etapes` le compte. La carte affiche « 3 étapes » avec un montant qui n'en couvre que 2, sans le dire.
- **Correctif** : sommer les échéances dont `e['cle'] == d['tranche']` ; compter dans `nb_etapes` seulement les tranches dont le montant a été lu (ou servir `montant_ttc: null` dès qu'une tranche due n'a pas de montant lisible).
- Aucun test du lot ne pose un montant (`tests_synthese_chantiers.py` n'affirme que les clés et l'absence du bloc).

### I2 — Initiale d'équipe : « É » pour toutes les équipes, contre l'exemple du contrat, et deux règles dans le même lot
- **Où** : `carte_chantier.py::_equipe_du_chantier` l. 38 (`nom[:1]`), `synthese_chantiers.py` l. 221 et 264 (`nom[:1]`) ; contre `planning_semaine.py` l. 122 et `materiel_chantiers.py` l. 126 (première lettre du DERNIER mot).
- Les contrats donnent « Équipe Hamza » → `"H"` (`chantiers_liste_carte.json::exemple_manque`, `chantiers_aujourdhui.json::exemple.equipes_sorties.detail[0]`). Le code sert « É » : sur la liste et sur « Aujourd'hui », toutes les pastilles d'équipe sont identiques ; sur Planning et Matériel la même équipe est « H ».
- Un test fige la valeur fautive : `tests_carte_chantier.py` l. 110 affirme `'É'`, alors que `tests_planning_semaine.py` l. 77 affirme `'H'`.
- **Correctif** : une seule fonction d'initiale (dernier mot) appelée par les quatre modules ; corriger l'affirmation de `tests_carte_chantier.py`.

### I3 — Le technicien d'une intervention ouvre la fiche mais reçoit 404 sur le fil et le suivi client
- **Où** : `views/installation.py::InstallationViewSet.get_queryset` (l'élargissement « technicien d'une intervention du chantier » ne vaut que pour `action == 'retrieve'`) ; `views/chantier_fiche.py::fil`, `suivi_client` (passent par `get_object`).
- **Scénario** (une fois B1 corrigé) : un technicien affecté par une intervention, sans être `technicien_responsable` du chantier, ouvre la fiche : `GET chantiers/{id}/` 200, puis `GET chantiers/{id}/fil/` et `suivi-client/` 404. Le contrat prévoit pourtant sa lecture du fil (`chantier_fil.json::exemple_technicien`).
- **Correctif** : étendre la condition à `('retrieve', 'fil', 'suivi_client', 'argent')` (`argent` rend alors son refus 403 en clair au lieu d'un 404). **Test manquant** : technicien d'intervention, 200 sur `fil`.

### I4 — Trois définitions de « prêt à poser » dans le même lot
- `synthese_chantiers.py::_prets_a_poser` : matériel sans manque ET `paye_ttc > 0` (tout encaissement, pas l'acompte), dossier 82-21 ignoré.
- `prochaine_action.py::preparation_chantier` (fiche) : quatre points, acompte lu par `acompte_paye_pour_devis`, dossier, date.
- `planning_semaine.py::_a_placer` : les trois premiers points de la fiche (conforme à son contrat).
- **Scénario** : un chantier dont le dossier 82-21 est requis et non approuvé, ou dont un paiement partiel n'atteint pas l'acompte, est compté dans « Prêts à poser 1 » (filtre et carte du matin) alors que sa fiche affiche « Prêt à poser ? 2 sur 4 » et que le planning le dit non prêt.
- À cela s'ajoutent deux sources de matériel : `carte_chantier.resumes_materiel` (écart connu documenté : ne retire pas le déjà sorti) pour le badge et la liste, `approvisionnement_chantier` pour l'écran Matériel. Le badge « Matériel 2 » peut ne pas égaler le nombre de chantiers en manque de l'écran qu'il ouvre.
- **Correctif** : `_prets_a_poser` appelle la même lecture que la fiche pour l'acompte et le dossier (`acompte_paye_pour_devis` est une requête filtrée société ; à lire en lot).

### I5 — Planning : toute la file des chantiers est chargée avec ses préchargements, puis une préparation complète par ligne
- **Où** : `planning_semaine.py::_a_placer`, appelé avec `self.get_queryset()`.
- Le filtre « avant En cours, sans date » est fait en Python après chargement de tout le queryset de la société (avec les `prefetch_related` lourds de la liste), puis `preparation_chantier` est appelé par ligne (`compute_besoin_materiel`, `compute_chantier_readiness`, `etat_vente`, `acompte_paye_pour_devis`), le plafond de 30 n'étant appliqué qu'au résultat. Coût non borné, proportionnel au nombre de chantiers sans date. Non mesuré (pas de base).
- **Correctif** : filtrer en base (`annule=False`, `date_pose_prevue__isnull=True`, statuts d'avant pose), `prefetch_related(None)`, puis trancher à 30 AVANT la boucle.

### I6 — Matériel : plafonds silencieux et totaux calculés sur l'ensemble tronqué
- **Où** : `materiel_chantiers.py` (plafond 60 chantiers « à venir », 20 « en pose »).
- Au-delà de 60 chantiers à poser, les cartes « Complets », « En attente de livraison », « Manques à commander N articles » et « À commander maintenant » sont calculées sur les 60 premiers, sans clé qui le dise : un chiffre faux affiché comme un total. La boucle appelle `approvisionnement_chantier` par chantier (jusqu'à 60), plus `serials_attendus_intervention` par pose (jusqu'à 20) : borné mais lourd, non mesuré.
- **Correctif** : servir une clé `tronque` (ou le nombre total) dès que le plafond coupe, ou calculer les compteurs hors plafond.

### I7 — Planning : faux conflit pour deux interventions « Sans équipe » le même jour
- **Où** : `planning_semaine.py` (calcul des conflits par `(equipe_id, jour)`, la valeur `None` comprise).
- Le contrat définit le conflit comme « l'Équipe X a deux chantiers le même jour ». Deux interventions sans équipe le même jour tombent sous la clé `None` et déclenchent le bandeau « Un conflit » et un remède (`suggerer_creneau`) alors qu'aucune équipe n'est en double. Lu dans le code, non exécuté.
- **Correctif** : ignorer `equipe_id is None` dans le calcul des conflits.

---

## Vérifié, sans constat

- **Étanchéité société** : tous les querysets neufs lus filtrent la société (`suivi_client.py`, `journee_terrain.py`, `fil_chantier.py`, `carte_chantier.py` par `company_id__in`, `materiel_chantiers.py`, `planning_semaine.py`, `synthese_chantiers.py`) ; les actions de détail passent par `get_object` sur le queryset scopé ; `achats.selectors.bcf_du_chantier` et `ventes.selectors.acompte_paye_pour_devis` filtrent la société ; `company` n'est jamais lu du corps (le lot n'ajoute que des lectures).
- **Coût et prix d'achat** : `argent_chantier.py::argent_du_chantier` ne sert `cout` que si `voit_le_cout(user)` = `est_directeur` ET `can_view_buy_prices` ; aucune autre route du lot ne lit un prix d'achat (`bcf_du_chantier` ne rend aucun prix). `passe_outre_directeur` n'est pas un code de permission : l'autorité Directeur est `journal_activite_voir` (`core/passe_outre.py`, `installations/services.py::est_directeur`) ; non recoupé avec le registre des rôles.
- **Montants de vente** : `etat_vente` ne masque PAS les montants selon l'utilisateur (seule la clé `peut` en dépend) ; chaque appelant du lot ferme lui-même : `argent` (403 en clair), `fil` (paiements seulement si `voit_montants_vente`), `synthese` (`a_encaisser` absent sans `ventes_voir`, `null` sans `prix_vente_voir`), `pret_a_poser.points[acompte].valeur` (`null` sans le droit).
- **Encaissé / reste** : lus de `ventes.selectors.etat_vente` (`prix_convenu_ttc`, `paye_ttc`, `reste_a_payer_ttc`), jamais recalculés.
- **Surface publique** : `suivi_client.py::CLES` est une liste fermée de 9 clés, sans montant, sans identifiant de connexion (`_prenom` = prénom seul, refuse un « @ »), sans nom de produit ; `public_views.py::InterventionLienClientPublicView.get` rend le même 404 `{'detail': 'Lien invalide ou expiré.'}` pour jeton inconnu, expiré, intervention annulée et chantier annulé ; `PublicTokenThrottle` (30/min) conservé ; aucune clé existante retirée.
- **Retard** : une seule fonction (`retard_chantier.py::retard_du_chantier`) appelée par le sérialiseur, `synthese` et `aujourdhui` ; `jours` vaut `null` hors retard.
- **Fuseau** : `aujourd_hui_local()` (Africa/Casablanca, `settings.TIME_ZONE` vérifié) dans le sérialiseur et la synthèse.
- **Régression de clés** : diff de `serializers.py`, `views/installation.py`, `views/intervention.py`, `public_views.py` lu en entier : ajouts seulement (`ma_tournee` garde `date` et `stops`, gagne `demain` et quatre clés par arrêt). Comme rien n'est retiré, les lecteurs front et hors ligne n'ont pas été relus un par un.
- **Gel** : `git log ed369404a3..HEAD -- apps/installations/test_gel_l5_chantiers.py` = deux commits seulement, `98cbebb800` et `50fb017395`.
- **Fausses pistes écartées** : `compute_chantier_readiness` ajoute toujours un contrôle `dossier` (trois branches exhaustives, `services.py` l. 2183-2204), donc le `next(...)` de `preparation_chantier` ne lève pas ; `'statut': 'confirmee'` en dur sur les cartes du planning et `valeur` de l'acompte = `paye_ttc` sont écrits tels quels dans les contrats (`chantiers_planning_semaine.json`, `chantier_pret_a_poser.json`) ; les noms de champs utilisés sur `Equipe`, `ChantierChecklistItem`, `ComponentSerial`, `PreparationMaterielLigne` existent.

## NON couvert

- Aucun test exécuté sur base ; aucune mesure de requêtes (I5, I6 sont des lectures).
- `factures_de_la_vente` avec une facture consolidée : le fil d'un chantier peut-il afficher le paiement entier d'une facture qui couvre plusieurs ventes ? Non tranché.
- Qui passe `LectureDuModule` sur ce viewset après correction de B1 (contenu de `_OCTROIS_LECTURE`) : non lu.
- Double portée dans `materiel` (`scoper_chantiers` appliqué par-dessus `get_queryset`) : peut masquer des lignes au commercial entré par `ventes_voir` ; non vérifié.
- Autres appelants de `InstallationSerializer` hors vue (coût du calcul de `pret_a_poser`), autre calcul de retard préexistant ailleurs que dans ce lot, contrat import-linter, `docs/CODEMAP.md`, `BRIEF-COMMUN.md`, `MOITIES-SERVEUR.md` : non lus.
- Front et hors ligne : non relus (hors périmètre serveur).

---

## OPTIONNELS (style, durcissement, cas hypothétiques)

1. `views/chantier_fiche.py::planning_semaine` : semaine par défaut calculée avec `datetime.date.today()` au lieu de `aujourd_hui_local()` (juste tant que le processus tourne en Africa/Casablanca).
2. `views/chantier_fiche.py::fil` : `page.isdigit()` accepte `'²'`, que `int()` refuse → 500 sur `?page=²`.
3. `planning_semaine.py` l. 122 : `nom.split()[-1][0]` lève `IndexError` sur un nom d'équipe vide ou blanc (le garde existe dans `materiel_chantiers.py` l. 126).
4. `carte_chantier.py` l. 50, 65, 66 : `get_model('stock', 'Produit')`, `get_model('achats', …)` au lieu d'un selector. Précédent dans l'app (`selectors.py` l. 522, 568, 1733 ; `views/demande_achat.py`, `views/approbation_bcf.py`), donc pas une nouveauté du lot.
5. `fil_chantier.py::_nombre_documents`, `journee_terrain.py::_photos` : import de `apps.records.models.Attachment` (app socle, import documenté comme autorisé).
6. `carte_chantier.py::_anterieures` : boucle Python chantiers × produits × réservations.
7. `synthese_chantiers.py::aujourdhui` : une requête `membres.filter(...).exists()` par équipe pour un utilisateur en portée restreinte.
8. `materiel_chantiers.py` : la requête des interventions pour le nom d'équipe ne filtre pas `annulee`.
9. `journee_terrain.py::_series` et `serials_attendus_intervention` comptent les numéros de série par deux chemins.
10. `fil_chantier.py` : tout le fil est construit en mémoire puis tranché par page de 20.
11. Surface publique : `suivi_client.documents` remet au porteur du lien « technicien en route » les liens des comptes rendus publiables du chantier (90 jours). C'est écrit au contrat (`chantier_suivi_client.json`) et le destinataire est le même client ; à confirmer par le propriétaire du produit, pas un défaut de code.
