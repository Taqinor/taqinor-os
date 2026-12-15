# Critique lot 25 (d) — liste-devis-3 (dd421c101, 03005ab15, a0f7a0acc), bouton-resynchro (39ae40ba3, 8cffa56d9, 601c778de, ba24d9598), points-a-completer (c003ddcf6, 349211f37)

Lecture seule, dépôt `suspicious-pasteur-9b857a` (`git fetch -q origin` puis `git show` / `git diff`). Django absent : AUCUN test Django exécuté.
Document écrit au fil de l'eau (coupure Windows pendant la session ; repris).

## A1 — dd421c101 `selectors_conception.py::_empreinte_des_entrees` : ok
- Avant : `_porteur(version.lead, company, None if lead_id else calepinage_id)` puis `lu=None` → `_porteur`,
  `porte_calepinage.py::_designations` et `consommation_du_calepinage` appelaient CHACUN
  `selectors_calepinage.calepinage_de_societe(calepinage_id, company)` (lu : `porte_calepinage.py` l.318-321, 346-349 ;
  `service.py::_porteur` l.221-245). Après : un appel à la MÊME fonction, mêmes arguments, objet passé aux trois.
  Même porte ⇒ même filtre société + archive (`calepinage_detail` → `calepinages_actifs`).
- Autre société / archivé : `lu=None` ⇒ `_porteur(..., porte, calepinage=None)` relit par `calepinage_de_societe` ⇒ `None`
  ⇒ `ValueError('Calepinage hors de la société')` (comme avant, `_perimee` attrape et rend False). `_designations` /
  `consommation_du_calepinage` : `lu is None` ⇒ relecture ⇒ `None` ⇒ `{}` / `None` comme avant.
- Version AVEC lead ET calepinage_id : `porte=None` (`_porteur` inchangé), `lu` lu en amont au lieu de `None` : désignations
  et relevé lisent la même ligne par la même porte qu'avant (relecture remplacée par l'objet). Même nombre de lectures.
- Empreinte identique octet pour octet : les champs lus sont les mêmes (`calepinage.pk/company_id/appel_offre_id/lead_id/
  devis.mode_installation` par `_porteur`/`moteur.py::lead_du_calepinage` l.463-472 ; `resultat[CLE_ENTREE]` par
  `entree_stockee` qui rend `dict(entree)` (electrique.py l.512-518) — le `pop('onduleur_produit')` porte sur la copie ;
  `roof_layout['consumption']` lu sans écriture). Aucun de ces lecteurs n'écrit sur l'objet partagé : le partage ne peut pas
  changer `lead`, `toit`, `imposes` ⇒ `empreinte_conception(...)` inchangée. Pas de risque « tous les devis périmés ».
- Test `test_l` : `avant >= 2` → `apres <= avant`. L'assertion ajoutée est quasi creuse (vraie dès que le mémo ne coûte
  rien), MAIS la garde a été déplacée, pas perdue : `apres <= 1` reste, et `test_m` (neuf) porte le mutant du commit
  (première lecture `None` ⇒ ≥ 3 appels de `calepinage_de_societe`, même rendu). Le patch vise
  `selectors_calepinage.calepinage_de_societe`, que les trois lecteurs importent au moment de l'appel : le mutant mord.
  Verdict : ok (non exécuté).

## A2 — 03005ab15 `domain/resolution_catalogue.py::vivier` mis en mémoire : ok
- `core/request_cache.py::memoize` : `_CACHE` = ContextVar, défaut `None` ; hors scope ⇒ `producer()` à chaque appel
  (aucun cache de processus). Scopes ouverts (git grep `request_scope` hors tests) : `RequestConfigCacheMiddleware`
  (settings/base.py:417) et `ventes/conception/moteur.py::reglages_lus_sans_creer` (l.179, bloc d'un calcul, dict NEUF).
  Celery / commande / shell : aucun mémo hors de ce bloc. ⇒ Le mémo vit au plus une requête / un calcul.
- Génération `_GENERATION_VIVIER` : par processus, mais elle ne sert qu'à périmer DANS la requête courante. Un autre worker
  qui modifie un produit : la requête suivante de ce worker a un dict neuf ⇒ relu. Fenêtre = durée d'une requête, comme
  toute lecture SQL d'une requête. Pas de fuite inter-requêtes ni inter-sociétés (clé `(… , company.pk, génération)`).
- Champs lus par le vivier : `catalogue.py::catalogue_de_la_societe` (Produit `company|global`, `is_archived=False`,
  `select_related('fiche_technique','categorie')`), `_has_price` (`prix_vente`), `classer_produit(nom)`, `_specs` →
  `stock.selectors.specs_for_produit` (FicheTechnique), `est_triphase_produit` (fiche puis nom). ⇒ Produit, FicheTechnique,
  Categorie seulement : les trois modèles branchés.
- Écritures sans signal (git grep `.update(` / `bulk_update` / `.update(**` hors tests/migrations) sur ces modèles :
  `stock/services_panneau_defaut.py:77-78` (`panneau_par_defaut`, non lu par le vivier ; le panneau par défaut est lu par
  `stock.selectors_panneau_defaut.resume_panneau_par_defaut`, requête à part) ; `stock/management/commands/seed_catalogue.py:2473`
  et `core/management/commands/seed_scale.py:307` (commandes, hors requête ⇒ aucun mémo) ; `core/merge.py:67` via
  `stock/services.py::_fusionner` qui finit par `absorbed.save(...)` / `survivor.save()` ⇒ génération montée. `core/bulk_edit`
  : aucune cible enregistrée (git grep `register_bulk_target` : seulement la définition). `QuerySet.delete()` envoie
  `post_delete` (le receveur connecté empêche le fast-delete). `VerrouOptimisteMixin.save` appelle `super().save` ⇒ signal.
  Aucun modèle proxy / enfant de Produit (git grep).
- Frontière : référence en chaîne `'stock.Produit'` etc. (précédent `ventes/receivers.py:69`) ; aucun import de
  `stock.models` ; `core/request_cache.py` inchangé (diff : 2 fichiers). `lint-imports` NON lancé.
- Copies : `copy.copy(Entree)` = superficielles ; `produit` (instance Django) partagé entre appelants d'une même requête.
  git grep d'écriture `.produit.<attr> =` / `setattr(e.produit…` dans `apps/ventes` hors tests : rien. Liste et
  scalaires de l'Entree propres à chaque appelant (test `lus[0].wc = -1`, `lus.pop()`).
- Verdict : ok (tests non exécutés).

## B — bouton-resynchro
- B1 `devis_est_signe` (`ventes/selectors_calepinage.py`) = `getattr(devis,'signature',None) is not None` ; même expression
  qu'avant dans `production_annoncee_du_devis` (diff 601c778de l.251→252), désormais appelée. Une définition de « signé ».
  La garde serveur de la resynchronisation N'EST PAS « signé » : c'est le statut (`modifiabilite.py::GESTES[CALEPINAGE]`
  = brouillon+envoyé, l.63 ; `gel_par_statut` = actif ET statut clos). La signature écrit l'acceptation avant
  (`cycle_vie.py` docstring « l'acceptation (statut + chatter) est déjà écrite avant cet appel ») ⇒ signé ⊂ accepté ⊂ gelé :
  le bouton caché à un non-Directeur l'est sur un devis que le serveur refuserait de toute façon. ok.
- B2 contract sample : `git diff <merge-base> origin/lot25/bouton-resynchro -- …/contract_samples/ …/_m0_en_attente.py` : seule
  la clé `"signe": false` (+ virgule) ; `EN_ATTENTE_DETAIL` intact (vide). `_devis(` n'est servi que par le détail
  (`views/calepinages.py:1673`). ok. NON VÉRIFIÉ : +1 requête (`devis.signature`, pas de select_related dans `_devis_lie`)
  face au plafond `docs/query-budgets.yml` du détail (`test_calx390…::test_le_detail_ne_grandit_pas…`).
- B3 `useEstDirecteurSansStore.js` : même règle que `hooks/useHasPermission.js::useEstDirecteur` (l.80-87 : `role_nom` ⇒
  `journal_activite_voir`, sinon `role === 'admin'`) ; hors Provider `useContext(ReactReduxContext)` ⇒ `undefined` ⇒ false,
  sans lever (abonnement factice stable). Serveur `core/passe_outre.py::est_directeur` l.53-66 : même règle PLUS
  `is_superuser` toujours vrai — écart déjà présent dans le jumeau `useEstDirecteur` (FACULTATIF). Passe-outre câblé sur
  sync-devis (`CalepinageViewSet.initial` → `suivre_passe_outre_conception` ; `BoutonDevis.jsx` l.482-594 `avecPasseOutre`).
- B4 8cffa56d9 `phraseLisible` : remplace seulement `^[A-Za-z0-9]+([_.:-][A-Za-z0-9]+)+$` ou `^\d+$` (ou vide). Une phrase
  contient une espace ⇒ jamais avalée ; un mot seul (« Interdit ») passe ; lettres accentuées hors classe ⇒ passent.
  Ne peut avaler qu'un jeton ASCII à séparateurs (ex. une référence « [référence masquée] » seule). ok.
- **B5 CONSTAT (justesse, D-ACAL-223)** : `BoutonDevis.jsx` montre « Ce devis est signé : il garde la production standard
  de la ville, il ne sera pas modifié. » pour TOUT devis lié signé (`devisFigeSigne = devisLie?.signe === true && !estDirecteur`).
  D-ACAL-223 (decisions.yml l.7201) fixe cette phrase pour « un devis signé électroniquement RESTÉ AUX ANCIENNES RÈGLES », et
  le serveur ne la dit que dans ce cas (`services/pret_a_envoyer.py::controle_un_seul_chiffre` : `if not lu['regles_a_jour']
  and lu.get('signe')`). Un devis signé au niveau 15 (cas normal de tout devis créé après le 21/11) imprime la production de
  la pose servie (`production_annoncee_du_devis` : « celle de la pose réelle SERVIE par le calepinage, ou le standard de
  la ville ») : l'écran lui affirme à tort « il garde la production standard de la ville ». Le détail ne sert pas
  `regles_a_jour` : l'écran ne peut pas distinguer. À reprendre : soit servir la phrase (ou `regles_a_jour`) depuis le
  serveur, soit une phrase vraie pour les deux cas — phrase nouvelle = décision du fondateur.
- B6 vitest (bouton-resynchro extrait par `git archive` + jonction node_modules) : `vitest run
  src/features/calepinage/BoutonDevis.test.jsx` ⇒ « Test Files 1 passed (1) / Tests 95 passed (95) », exit 0.
  Le test de B5 passe : il fige la phrase pour un devis signé sans regarder les règles (ne la corrige pas). eslint NON lancé.

## A3 — a0f7a0acc `ventes/views/devis.py::DevisViewSet.list` sous `lignes_lues_une_fois()` : ok
- Le bloc : `with lignes_lues_une_fois(): return super().list(...)`. DRF `ListModelMixin.list` évalue `serializer.data`
  AVANT de rendre la `Response` (données déjà des dicts) ⇒ aucune lecture paresseuse hors bloc. `calepinage/selectors.py::
  lignes_lues_une_fois` l.488-511 : ContextVar, `reset(jeton)` en `finally`, ré-entrant ; clés `(société, pk)` ; vidé par
  `post_save`/`post_delete` de Calepinage et CalepinageVariante ; archives exclues (`memoire = None if inclure_archives`).
- Écritures sur le chemin : `serializers.py` lu sur la branche, `DevisSerializer` (l.518) → `DevisListeSerializer` (l.1122-1158) :
  aucun `.save(` / `.update(` de queryset / `objects.create` / `.delay(` / `apply_async` / `select_for_update` avant l.1159
  (grep). `views/devis.py` : seuls `serializer.save` (création, l.569) et `profile.save` (action, l.1030), hors liste.
  `quote_engine/etude_chiffrage.py` et `calepinage/selectors_devis.py` : aucune écriture (grep). `quote_engine/builder.py` :
  seul `devis.save` est l.2984, dans `generate_premium_devis_pdf` (pas sur le chemin de la liste) ; `display_totals` l.2613
  n'écrit pas. ⇒ Rien n'écrit un Devis, un Calepinage ou une Variante sur ce chemin. Même si une écriture arrivait, le
  receveur viderait la mémoire.
- Test `test_liste_lit_chaque_calepinage_une_fois_par_page` : `_ecritures(ctx_avec) == []` (INSERT/UPDATE/DELETE),
  valeurs servies égales avec et sans bloc, mémoire `None` après, et le test-du-test est réel (bloc patché en `nullcontext`
  ⇒ `ouvertures` vide). NON EXÉCUTÉ (pas de Django). FACULTATIF : la borne `charges_avec <= charges_sans` n'est pas stricte ;
  seul `ouvertures` prouve que le bloc mord.

## C — points-a-completer (c003ddcf6, 349211f37)
- **C1 CONSTAT (partiel, D3/ACAL935)** : le total de la carte vient du MÊME magasin que le rail (`useAReglerPret`), mais pas du
  MÊME calcul. `BoutonDevis.jsx::titreCarte` (l.344-348) = `totalAReglerPret(lecture)` = somme de TOUTES les clés numériques
  de la lecture (`commun/lecturePretAEnvoyer.js` l.246-249). Le rail (`commun/RailGuide.jsx::RailVertical` l.28-52) affiche
  par étape de `ETAPES` (`parcoursGuide.js` l.19) :
  (a) Résultats = `refus.length` quand un refus de simulation est publié (`useRefusPublie`), pas `pret.resultats` ;
  (b) une étape absente d'une lecture PARTIELLE (l'étape Électrique publie avec `filtre`, `publierLecturePret` l.28-49) =
      `aReglerDeLEtape(manque)` du parcours ; la carte n'ajoute rien pour elle ;
  (c) la clé `autres` (`PretAEnvoyer.helpers.js::groupeDuControle` l.50-55 : toute cible hors toit/panneaux/electrique/
      resultats, dont la cible par défaut `CIBLE_DOCUMENTS = {'etape': 'documents'}` de `services/pret_a_envoyer.py` l.113,
      l.125) est comptée par la carte et montrée par AUCUNE étape du rail (`pret['documents']` absent ⇒ repli parcours).
  Dans ces trois cas, « À compléter : N points » ≠ la somme des pastilles du rail. Le test D3 ne couvre que
  electrique+resultats, lecture complète, sans refus. De plus, un total à 0 laisse le titre posé à la création
  (`totalRail > 0`) : la carte peut dire « À compléter : 4 points » quand le rail ne dit rien.
  À reprendre : un seul calcul par étape partagé par `RailVertical` et la carte (même règles a/b/c), et un total 0 lu =
  pas d'« À compléter ».
- C2 clé `creation-en-cours` : ok. Posée dans `executer` (l.420-431) APRÈS le garde `if (enCours) return` et juste avant le
  `try` ; remise à `false` dans le `finally` (l.478) avec la clé et l'époque CAPTURÉES ⇒ couvre succès, refus 4xx, 409,
  exception (`catch` qui `return null`). Changement de calepinage ou démontage : `useAtelierBoot.js:678` →
  `oublierIssuesDevis(id)` (`contexteAtelier.js` l.494-502) efface la clé ET avance l'époque. Le `false` tardif est alors
  ignoré (`poserIssueDevis` l.470-474), mais la clé n'existe plus, donc `lireIssueDevis(...) === true` est faux. Magasin en
  mémoire (`Map`, pas de storage) : un rechargement ne laisse rien. Tous les appels passent par `executer`
  (`genererSansDoublon` l.526, `apercuResync` l.582, confirmation l.609). `reviser` (l.670-697) n'y passe pas et ne pose
  pas la clé ; le bouton du haut ne révise pas.
- C3 bouton du haut bloqué : ok. `CoqueAtelier.jsx` lit `lireIssueDevis(cleIssueDevis(calepinageId,'creation-en-cours')) === true`
  (même clé, sans utilisateur, comme celle posée). `BarreProjet` est `disabled` seulement tant que c'est vrai. Vrai est
  toujours suivi de `false`, ou de l'oubli de la clé (C2). La seule attente sans fin serait une promesse qui ne se règle
  jamais, et le bouton du bas resterait alors lui aussi en « Génération… » (même `enCours`). FACULTATIF : la clé n'est pas
  par utilisateur, mais l'oubli par préfixe à chaque changement d'utilisateur la couvre.
- C4 vitest (points-a-completer extrait + jonction, retirée ensuite par `cmd.exe /c rmdir`) : `vitest run BoutonDevis.test.jsx
  atelier/coque/BarreProjet.test.jsx` ⇒ « Test Files 2 passed (2) / Tests 100 passed (100) », exit 0. eslint NON lancé.

## Non couvert
- Aucun test Django exécuté (Django absent de l'hôte) : test_calx390 `test_l`/`test_m`, test_yopsb13 (nouveau test de liste),
  tests du vivier, plafond de requêtes du détail (+1 `devis.signature`, B2). `lint-imports` non lancé. eslint non lancé.
- Rien n'a été vu sur une pile réelle : ni écran ni données.

## FACULTATIF
- A1 : `test_l`, `apres <= avant` est quasi tautologique ; la garde réelle est `test_m`.
- A2 : `copy.copy` partage l'instance `Produit` entre appelants d'une requête. Aucune écriture trouvée ; un `deepcopy` ou une
  règle écrite éviterait une fuite future.
- B3 : le front ne reconnaît pas `is_superuser` comme Directeur (`core/passe_outre.py::est_directeur`) ; écart déjà présent
  dans `useEstDirecteur`.
- B4 : une référence seule, sans espace (« [référence masquée] »), serait remplacée par la phrase générique.

## À reprendre (détail)
1. frontend/src/features/calepinage/BoutonDevis.jsx (branche bouton-resynchro, `devisFigeSigne` / `MESSAGE_DEVIS_SIGNE`) :
   la phrase « il garde la production standard de la ville » ne doit s'afficher que pour un devis signé RESTÉ AUX
   ANCIENNES RÈGLES (D-ACAL-223, comme `services/pret_a_envoyer.py::controle_un_seul_chiffre`). Il faut servir
   `regles_a_jour` (ou la phrase du serveur) dans `devis` du détail (`views/calepinages.py::_devis` + contract sample), et
   pour un devis signé à jour soit masquer la phrase, soit en afficher une vraie. Un nouveau texte demande une décision du
   fondateur. Ajouter un test « signé + règles à jour ⇒ pas cette phrase ».
2. frontend/src/features/calepinage/BoutonDevis.jsx:344-348 + commun/lecturePretAEnvoyer.js:246 (branche points-a-completer) :
   calculer le total de la carte avec le MÊME calcul par étape que `commun/RailGuide.jsx::RailVertical` (l.44 : refus
   Résultats, repli parcours sur une étape non lue, `autres` hors rail), extrait en une fonction partagée. Un total lu à 0
   ne doit plus laisser « À compléter : N ». Tests : lecture partielle, refus publié, point `autres`.

A REPRENDRE: 1. frontend/src/features/calepinage/BoutonDevis.jsx (bouton-resynchro, devisFigeSigne) : phrase « garde la production standard de la ville » limitée aux devis signés restés aux anciennes règles (servir regles_a_jour, D-ACAL-223) ; 2. frontend/src/features/calepinage/BoutonDevis.jsx:344-348 (points-a-completer) : total de la carte = même calcul par étape que RailGuide.jsx:44 (refus, lecture partielle, autres), total 0 sans « À compléter ».
