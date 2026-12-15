# Critique lot 25 — j (trois branches)

Vérificateur en lecture seule, le 15/12/2026. Dépôt lu : `suspicious-pasteur-9b857a` après `git fetch -q origin`, par `git show`.
Django est absent de l'hôte et Docker arrêté : aucun test du backend n'a été exécuté (NON VÉRIFIÉ, exécution backend).
Tests d'écran lancés un fichier à la fois, sur une copie `git archive` dans le scratchpad. La jonction
vers `C:\dev\taqinor-nm-lot24\frontend\node_modules` a été retirée par `cmd /c rmdir`.

---

## A) `origin/lot25/listes-a-blanc-2` — 4d87e9758

Lu : `git show 4d87e9758`, puis `acal_dryrun_commun.py` (l. 36-72, 137-192), `ci/onepage.py::adresse/telephone/lire_synthese`,
`ci/couverture.py::format_telephone`, `residential/theme.py::join_meta`, `generate_devis_premium.py` l. 3597-3632,
`legacy_onepage.py:538-539`, `parametres/pvgis_profils.py` (l. 1265-1312), `settings/base.py` (CACHES, DATABASES).

1. **Classement des requêtes par `execute_wrapper` (`_guetter_ecritures`)** : le verbe pris est `str(sql).lstrip()[:6].upper()`.
   - `SAVEPOINT` / `ROLLBACK TO SAVEPOINT` / `RELEASE` ne sont pas comptés. C'est juste.
   - `SET TRANSACTION READ ONLY` donne `SET TR` : non compté. C'est juste.
   - **`SELECT … FOR UPDATE`** n'est pas compté. Or PostgreSQL le refuse en `READ ONLY`. Avalé par le moteur, il laisserait le devis
     « identique » ou « changé » au lieu de « rendu incomplet ». Le chemin de rendu n'en contient aucun :
     `git grep select_for_update` dans `quote_engine` et `pvgis_profils` ne renvoie rien. Les autres occurrences sont des chemins
     d'écriture : `comparaison_pose.calculer_et_ranger`, `fetes_mobiles.enregistrer_fetes_mobiles`, `numbering`.
     Classement : FACULTATIF.
   - Une requête qui commence par `WITH` : l'ORM n'en émet pas pour écrire, et le chemin de rendu ne contient aucun `cursor()`, `.raw(`
     ou `.extra(` (même grep). Classement : FACULTATIF.
   - Le cache est Redis (`base.py:1168`), pas `DatabaseCache`. Les écritures du cache PVGIS ne passent donc pas par le SQL et ne
     peuvent pas rendre faussement chaque devis « incomplet ».
2. **Le wrapper reste-t-il posé après une exception ?** Non.
   - `with transaction.atomic(), connection.execute_wrapper(garde):` : `execute_wrapper` est un gestionnaire de contexte qui fait
     `append` puis, dans un `finally`, `pop`. Il est retiré avant la sortie de `atomic`.
   - Le `ROLLBACK TO SAVEPOINT` n'est donc pas vu, et l'exception remonte vers `impossibles`.
   - Les écritures partent toutes sur l'alias `default` (le routeur réplica ne sert qu'à lire), là où le wrapper est posé.
3. **`ce_qui_change` contre les signatures réelles** :
   - `onepage.adresse(adresse_esc, ville_esc, historique=True)` et `onepage.telephone(brut, chiffres, historique=True)` existent
     avec ces signatures.
   - `chiffres` vaut `None` hors C&I et `{}` en C&I, ce qui reproduit `lire_synthese` : `(None, None)` hors C&I, des dicts sinon.
   - La ville est prise comme `VILLE_CALCUL` (`client_ville_libelle or client_city`). Seul écart : `_esc` n'est pas appliqué. Il ne
     change que l'égalité, et seulement dans des cas marginaux.
   - Rien de personnel n'est imprimé : seuls les noms « adresse », « téléphone » et « liste du point d'eau » sortent.
   - Une exception éventuelle ne porte que `type(exc).__name__`. `exc_info` va au journal, sans les valeurs locales.
4. **Pourcentage (`ecart_pourcentage`)** : (après − avant) / |avant| × 100.
   - Le signe suit le sens de la variation, y compris quand l'avant est négatif : de −100 à −50, on lit +50 %.
   - Un avant nul est dit, sans division.
   - `bool` est exclu ; un texte ou une liste donne une chaîne vide.
   - Le cas du test : (1000 − 1500) / 1500 donne `-33,3`. Juste.
5. **`format_telephone('0600000000')`** :
   - Le calcul : 10 chiffres commençant par 0, donc `212600000000`, donc `+212 6 00 00 00 00`. C'est différent du brut.
   - Côté adresse, `join_meta('rue X', 'Ville', sep=', ')` donne `rue X, Ville`, différent de `rue X`.
   - Les assertions `document une-page (adresse, téléphone)` seront donc vertes, mais ce n'est pas exécuté : NON VÉRIFIÉ, sans Django.
   - Les anciennes assertions `assertIn('rendus comparés : 3 ; … rendu impossible : 1')` restent vraies, car le nouveau segment est
     ajouté après.
6. **« PVGIS : aucun interrupteur hors-ligne »** : vrai.
   - `_appel_pvgis` ne s'arrête que sur `_cache_lire(PANNE_CLE)`. Aucun réglage ni variable d'environnement : le grep de
     `settings.` / `getenv` / `OFFLINE` dans `pvgis_profils.py` ne trouve rien.
   - Poser `PANNE_CLE` écrit dans le cache système partagé de production. Ne pas s'en servir est donc juste.
7. Les deux « A REPRENDRE » de critique-lot25-f sont **fermés** :
   - L'avant, l'après et l'écart en % sont imprimés sans `--detail`.
   - Le une-page nomme ce qui change : adresse et téléphone.

FACULTATIF (A) :
- Pour attraper toute écriture refusée, quel que soit son verbe (FOR UPDATE, WITH), il serait plus sûr de noter dans `garde` toute
  `DatabaseError` levée par `execute(...)`, en plus du verbe.
- Un écart minime s'imprime `+0,0 %`.

A REPRENDRE: AUCUN

---

## B) `origin/lot25/production-par-pan` — b33cc765d, 593634132, a92b45eec

1. **Test ACAL1617 (`PanneauProduction.test.jsx`)** : non affaibli.
   - L'assertion retirée, `grid-cols-[minmax(0,…)]`, décrivait la mise en page côte à côte, que la tâche abandonne (pleine largeur,
     l'un sous l'autre).
   - Elle est remplacée par quatre assertions plus strictes : `grid-cols-1`, ni `grid-cols-[`, ni `sm:grid-cols`, et 2 enfants.
   - Le conteneur `overflow-x-auto min-w-0` reste vérifié.
   - Aucun golden ne portait l'ancienne classe : `git grep "minmax(0,2fr)_minmax(0,3fr)"` ne renvoie rien.
   - Exécuté sur une copie de 593634132 : `Test Files 1 passed (1) · Tests 115 passed (115)`.
2. **Pied des résultats (`PiedResultats.jsx`)** : le retrait du ` · ` est juste.
   - `.cal-res-pied-ligne` est `display:flex; flex-direction:column` (`54-etape-resultats.css:145`) : la phrase et le motif sont des
     éléments empilés, pas collés.
   - Les assertions ` · ` d'`EtapeResultats.test.jsx` (l. 219 et 305) portent sur la jonction interne de la phrase
     (`segments.join(' · ')`), qui n'est pas touchée.
3. **`services/hors_reseau.py::_banque_pour_autonomie`**, import différé `from .rapport import nombre_tel_que_servi` :
   - Il pointe vers `services/rapport/__init__.py:380`, dans le même paquet `calepinage`. Aucune frontière entre apps de domaine n'est
     franchie. L'import différé évite un cycle.
   - `nombre_tel_que_servi(98)` donne `98` et `nombre_tel_que_servi(92.5)` donne `92,5`, sans arithmétique.
   - **Document anglais** : la mention est une phrase française en dur. `rapport/hors_reseau.py:98-99` l'imprime telle quelle quelle
     que soit la langue (`escape(str(mention))`). Un rapport anglais reçoit donc « 92,5 % », mais à l'intérieur d'une phrase déjà
     française avant ce commit. Les mentions non traduites sont déjà présentes et le nombre est cohérent avec sa phrase.
     Ce n'est pas une régression de la branche.
   - Test backend non exécuté : NON VÉRIFIÉ, sans Django.

FACULTATIF (B) :
- Traduire les mentions hors réseau, ou les servir avec leurs nombres à part, pour le rapport en anglais. C'est hors de cette tâche.

A REPRENDRE: AUCUN

---

## C) `origin/lot25/points-a-completer` — 27426cfaf, 23c9e0373

1. **La phrase du devis signé n'est dite que si le serveur la sert** (point 1 de critique-lot25-d) : fermé.
   - `BoutonDevis.jsx` n'affiche `cal-devis-signe` que si `usePhraseUnSeulChiffre(id) === MESSAGE_DEVIS_SIGNE`.
   - Côté serveur, `pret_a_envoyer.py::controle_un_seul_chiffre` ne sert `SIGNE_GARDE_LA_VILLE` que pour `not regles_a_jour and signe`,
     ou pour un signé dont le geste serait « Resynchroniser ».
   - Les chaînes sont identiques des deux côtés.
   - `groupeDuControle({code:'un_seul_chiffre'})` donne `panneaux` par `ETAPE_DU_CODE`, ce qui est cohérent avec la péremption
     (`perimerLecturePret`) et le filtrage (`publierLecturePret`).
   - Le rail lance la lecture complète (`useCompleterLecturePret`), donc la phrase arrive dans l'atelier.
   - Tests : signé aux anciennes règles, signé à jour, sans lecture, rôle non Directeur.
2. **Un seul calcul du total** (point 2) : fermé.
   - `parcoursGuide.js::aReglerDuRail` est extrait mot pour mot de l'ancien calcul de `RailGuide.jsx` (neutre, refus sur Résultats,
     lecture sinon parcours).
   - `totalARegler` somme sur `ETAPES`, donc la clé `autres` est exclue.
   - La carte reçoit `parcours={coque.parcours}`, le même objet que le rail (`AtelierCoque.jsx:52`, `RailEtapes`). C'est le seul
     appelant de `<BoutonDevis` hors tests.
   - Un total de 0 donne `titreCarte = null`. Une lecture périmée ou absente, sans refus, garde le titre posé à la création, comme avant.
   - `totalAReglerPret` n'a plus aucun appelant (`git grep`).
   - Tests : refus, lecture partielle, `autres`, total 0.
   - Exécuté sur une copie de 23c9e0373 : `BoutonDevis.test.jsx`, `Test Files 1 passed (1) · Tests 103 passed (103)`.

FACULTATIF (C) :
- Une lecture complète qui ne contient pas `un_seul_chiffre` (cas pompage) laisse en mémoire la phrase précédente. Ce cas reste
  théorique : un même calepinage qui passerait au pompage.

A REPRENDRE: AUCUN

---

Non couvert :
- Les tests backend (A et a92b45eec), non exécutés faute de Django.
- eslint.
- Aucun rendu réel en navigateur.
