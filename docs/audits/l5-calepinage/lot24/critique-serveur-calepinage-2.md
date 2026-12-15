# Contre-critique — `origin/lot24/serveur-calepinage` (tête e8abbe256), reprise ACAL2013, 15/12/2026

Lecture seule. `git fetch -q origin` ; `git log --oneline -5 origin/lot24/serveur-calepinage` → e8abbe256, 3d5717664,
c391f33e1, d254ee2ca, 465610881. Diffs lus par `git show c391f33e1 3d5717664 e8abbe256` (273 lignes). Fichiers de la
tête extraits par `git show origin/lot24/serveur-calepinage:<chemin>`. Django absent de l'hôte : aucun test joué,
verdicts « rouge sans le correctif » par LECTURE. Aucun vitest joué (NON VÉRIFIÉ : vitest / eslint).

Texte jugé : plan l.1929 (ACAL2013), l.1855 (ACAL1937) ; décision D-ACAL-228 (`decisions.yml` l.7266-7270 : « dit
TOUJOURS en clair ce qui ne va pas et dans quel champ ») ; critique 1 (`critique-serveur-calepinage.md`, constats 1-3).

---

## c391f33e1 — trois lignes « sans chaîne » en `a_regler` — **partiel (double compte)**

Q1 — DOUBLE COMPTE : OUI.
- `services/pret_a_envoyer.py::_sans_chaine` l.471 : `etat = 'a_regler' if cause and cible == CIBLE_MATERIEL`. Ce cas
  naît de `pourquoi_sans_chaine` l.440-447 : `absents` non vide, ou `conception.manquantes` non vide.
- Dans EXACTEMENT ces deux cas la ligne `materiel_designe` est déjà `a_regler` avec la même cause et le même lien :
  `controles_electriques` l.722-736 (`absents` → « Non désigné », `cause=' ; '.join(absents)`, `cible=CIBLE_MATERIEL` ;
  `fiche` = motifs `FICHE_INCOMPLETE`, que `electrique.py` l.2837-2840 fabrique un par un depuis
  `conception.manquantes`). Même cause, même geste (« Choisir le module et l'onduleur »), même lien.
- Résultat : UN geste (désigner l'onduleur ou compléter sa fiche) compte 4 points (materiel + froid + chaud + courant)
  dans `agreger` l.1395-1399 ; le ratio de la conception (`_ratio_de_la_conception` l.652-656, `a_regler` « Non
  calculé » + « Compléter la fiche technique », `CIBLE_MATERIEL`) peut en ajouter un 5e pour la même fiche (préexistant,
  non tracé jusqu'aux données).
- Le dépôt a déjà une doctrine écrite contre ceci : `tests/test_pret_a_envoyer.py::UnPointParProblemeTest` (docstring
  « Critique lot22 (F1, F2) … un problème de chaîne ajoute UN point, jamais deux (ligne de détail + carte) ») ;
  `_verdict_electrique` docstring N4 (« le rail disait « 5 à régler » pour 4 réglages » corrigé comme défaut) ; et,
  dans ce même cas, `controle_compatibilite` l.1321-1326 sert la même cause en `info` précisément pour ne pas compter
  deux fois. `UnPointParProblemeTest` ne couvre pas le cas « matériel non désigné » : la CI reste verte, la doctrine est
  violée.
- ACAL1937 (« un seul nombre ») : PAS contredit au sens strict — rail, pastille, Verdict (`points_a_regler` l.1407-1418),
  parcours guidé (`parcours_guide.py` l.177-196 : même `agreger(..., (controles_electriques, controle_compatibilite))`),
  devis (`devis.py::_consigner_et_servir` l.1111), assistant (`assistant.py` l.251) et la liste (`lecture_liste.py`
  l.130, verdict rangé) lisent tous le même compte : ils disent tous +3. Le nombre est le même partout, mais gonflé.
- Geste bloqué nouvellement ? NON. Aucun lecteur serveur de `pret` / `nombre_a_regler` comme garde (`git grep
  "\['pret'\]\|get('pret')"` sur `backend/django_core/apps` hors tests : aucun résultat calepinage ; `BoutonDevis.jsx` :
  aucune lecture de `a_regler`). Et `pret` était déjà faux dans ces cas (ligne matériel `a_regler`). Seuls changent les
  nombres affichés (+3) et le rangement à l'écran (`GroupesPretAEnvoyer.jsx::estPoint` l.256 : les trois lignes sortent du
  repli avec chacune un « Régler » vers le même onglet).
- RECOMMANDATION : UNE seule ligne à régler (`materiel_designe`, qui porte déjà cause + « Régler » vers Matériel
  électrique) ; les trois lignes de chaîne reviennent en `info` avec cause et un geste de renvoi (« Voir « Matériel
  électrique désigné » ») ; si on veut qu'elles restent visibles hors du repli, étendre `estVisible` (l.259) comme
  ACAL901 l'a fait pour `compatibilite_equipements` en `info`, sans compter. Ajouter à `UnPointParProblemeTest` le cas
  « onduleur non désigné ⇒ compte = 1 ».

Q2 — liste figée : AUCUNE ne fige ce niveau. `contract_samples/calepinage_pret_a_envoyer.json` : `tension_froid` y est
`"etat": "ok"` (l.102-105), aucun exemple « chaînes non calculées » ; `git grep "chaînes non calculées|NON_EVALUEE_SANS_CHAINE"`
hors service : seulement `test_pret_a_envoyer.py` (l.564, 592, 619 — valeur_texte, pas l'état), `planche.py` (autre
mention), tests du frontend. `nombre_a_regler` figé à 1 / 0 dans le contrat : exemples sans ce cas. CI non rougie.

Q5 — rouge sans le correctif : test serveur `test_sans_chaine_les_trois_lignes_disent_la_cause` : `assertEqual(etat,
'a_regler')` échouait sur `info` → discriminant. Les deux cas vitest ajoutés à `PretAEnvoyer.test.jsx` moquent une
ligne DÉJÀ `a_regler` : ils décrivent l'écran existant (non modifié) et passeraient aussi sans le correctif serveur —
non discriminants pour c391f33e1 (pas affaiblis pour autant).

## 3d5717664 — « aucun module posé » : phrase D-ACAL-169 + `CIBLE_PANNEAUX` — **ok (serveur) ; le lien reste sans effet**

- `pourquoi_sans_chaine` l.449-454 rend `sans_chaine.MOTIF_RIEN_A_RACCORDER` (« Aucun panneau posé sur ce
  calepinage : il n'y a rien à raccorder. Posez les panneaux à l'étape Panneaux et enregistrez le calepinage, puis
  relancez « Raccorder automatiquement ». ») et `CIBLE_PANNEAUX` (l.976 : `onglet: ''`). Comme `cible != CIBLE_MATERIEL`,
  la ligne reste `info` (l.471) : pas de point compté ici (cohérent).
- Q3 : la phrase nomme l'étape (« à l'étape Panneaux ») et l'ordre des gestes : suffisant pour savoir où aller. Aucun
  bouton : `GroupesPretAEnvoyer.jsx::Ligne` l.224 exige `a_regler|bloquant` ET `cible.onglet` non vide ; `CIBLE_PANNEAUX`
  n'a pas d'onglet et `atelier/onglets.js` n'a aucune clé de l'étape Panneaux (l.47-87 lus). Aucune autre cible ne mène
  à l'étape Panneaux par un bouton : `git grep "'etape': 'panneaux'"` → seulement `CIBLE_PANNEAUX` ; ses autres
  lecteurs (`pans_vides` l.991-1011, `kwc_coherent` l.1054-1069), bien qu'`a_regler`, n'ont pas non plus de « Régler ».
  Le titre du commit (« mène à l'étape Panneaux ») est donc vrai pour la donnée servie, pas pour l'écran : pas une
  constatation contre la tâche (le texte de la ligne suffit), remarque en FACULTATIF.
- Q5 : rouge sans le correctif — avant, cause = « Aucun module posé : il n’y a rien à chaîner » et cible = défaut
  Schéma ⇒ `assertEqual((cause, geste, cible), (MOTIF_RIEN_A_RACCORDER, …, CIBLE_PANNEAUX))` échoue. Discriminant.

## e8abbe256 — `_pourquoi_non_servi` — **partiel (écran mal nommé)**

Exactitude des trois cas (lecture de `equipements.py` l.211-240, `stock/selectors.py::get_produit_scoped` l.56-59
(filtre `id` + `company`, archivés compris), `stock/selectors_fiche_technique.py::type_fiche_produit` l.16-23) :
- pas de fiche : `getattr(produit, 'fiche_technique', None) is None` (OneToOne inverse, l'exception d'absence hérite
  d'AttributeError) → « n'a pas de fiche technique » : exact.
- fiche sans type : `lu == ''` → « dont le type n'est pas renseigné » : exact.
- fiche d'un autre type (ex. `optimiseur`, `batterie`) → « n'est pas « Onduleur » » : exact.
- archivé → `is_archived` vrai → ancienne phrase « introuvable ou archivé » : exact ; autre société → `get_produit_scoped`
  rend None → ancienne phrase : exact, et rien d'une autre société n'est lu ni dit (isolation tenue).
- module vs onduleur : `_TYPE_DIT` = libellés de `FicheTechnique.TypeFiche` (`models_fiche_technique.py` l.167-168 :
  'Module (panneau)', 'Onduleur') ; suffixe « (le module posé sert en attendant) » gardé pour le module. Exact.

Bon écran ? NON — constat 1 de ce commit (justesse, D-ACAL-228 « dans quel champ ») :
- Le message dit « ouvrez ce produit dans le catalogue (Stock) et choisissez le type de fiche « Onduleur » ». Le
  formulaire du catalogue `frontend/src/pages/stock/ProduitForm.jsx` n'a AUCUN champ « type de fiche » (`grep -i "type de
  fiche"` : 0 dans ce fichier) : le type est DÉRIVÉ (`typeFicheFormulaire` l.708-709 ← « Rôle de devis » l.2145-2148, sinon
  le nom, `pvondFicheTechnique.js` l.478-495 ; `typeFicheBackend` l.697-699) et reposé à chaque enregistrement
  (l.998-1024). Le seul sélecteur « Type de fiche » éditable est `pages/parametres/DonneesSection.jsx::FichesTechniques`
  l.629-634 (Paramètres entreprise > Données > Fiches techniques), pas le catalogue du Stock.
- Geste réel au catalogue : renseigner « Rôle de devis » = onduleur réseau / hybride (ou module) puis enregistrer —
  ou le sélecteur « Type de fiche » des Paramètres. La phrase doit nommer l'un de ces deux champs réels.
- Même remarque, plus faible, pour « créez sa fiche technique de type « … » » (au catalogue, la fiche se crée en
  remplissant la section fiche qu'ouvre le rôle de devis).
- Commercial sans droit sur le Stock (droits NON lus) : la nouvelle phrase a PERDU le renvoi de l'ancienne
  (« désignez-le dans l'onglet Matériel électrique ») ; il reste servi par la ligne `materiel_designe` (geste « Choisir le
  module et l'onduleur », « Régler » vers Matériel électrique), donc pas sans issue. Remarque en FACULTATIF.
- Q5 : `test_onduleur_actif_a_fiche_non_typee_dit_la_vraie_cause` : avant, « introuvable ou archivé » ⇒ `assertIn` de la
  nouvelle phrase et `assertNotIn('introuvable ou archivé')` échouent : discriminant. Couvre UN cas sur six (onduleur,
  fiche non typée) : ni « pas de fiche », ni « autre type », ni le module.

---

## FACULTATIF
- `_pourquoi_non_servi` : `isinstance(identifiant, int)` — un identifiant servi en chaîne (« 12 ») retomberait sur
  « introuvable ou archivé » alors que `_produit_actif` l'accepte. Le contrat `conception_lead.json` sert des entiers
  (non relu ici) : hypothétique.
- 3d5717664 : un « Régler » vers l'étape Panneaux demanderait une cible d'étape sans onglet côté écran (`Ligne` l.224) —
  utile aussi à `pans_vides` / `kwc_coherent` ; hors tâche.
- e8abbe256 : ajouter les cas « pas de fiche », « autre type », module.
- Commercial sans Stock : ajouter « ou désignez-en un autre dans l'onglet Matériel électrique » à la phrase.

## NON VÉRIFIÉ
- Aucun test Django ni vitest joué. Droits d'accès au catalogue du Stock non lus. Le 5e point (ratio) et l'état
  « À compléter » de la ligne Dossier électrique dans le même cas : non tracés jusqu'aux données.

A REPRENDRE:
1. `backend/django_core/apps/calepinage/services/pret_a_envoyer.py:471` (`_sans_chaine`) : un seul point pour un seul geste — remettre les trois lignes en `info` (cause gardée, geste de renvoi vers « Matériel électrique désigné », qui est déjà `a_regler` avec le même lien, l.722-736) ; si on veut les montrer hors du repli, étendre `frontend/src/features/calepinage/commun/GroupesPretAEnvoyer.jsx:259` (`estVisible`) comme ACAL901, sans compter ; ajouter à `tests/test_pret_a_envoyer.py::UnPointParProblemeTest` le cas « onduleur non désigné ⇒ +1 point, pas +4 » ; réaligner les deux cas vitest ajoutés.
2. `backend/django_core/apps/calepinage/services/equipements.py:232-238` (`_pourquoi_non_servi`) : nommer un champ qui existe — au catalogue du Stock, « Rôle de devis » (onduleur réseau / hybride, ou panneau) puis Enregistrer (`ProduitForm.jsx:2145`, type dérivé l.708-709), ou le sélecteur « Type de fiche » de Paramètres > Données > Fiches techniques (`DonneesSection.jsx:629-634`) ; garder un renvoi vers l'onglet Matériel électrique ; tester aussi « pas de fiche », « autre type » et le module.
