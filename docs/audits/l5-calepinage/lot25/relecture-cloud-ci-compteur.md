# Relecture adverse — cloud/ci-compteur
Tête relue : 43e777578c · base : origin/dev-lot25 2909ce1b8b (base de fusion unique) · 15/12/2026.
Tâches visées : ACAL1231 (PLAN_AUDIT_DEVIS.md), décision D-CIQ-29 = ne_plus_composer.
## Exécuté
- Tests sans base : `manage.py test …test_ciq302_option_servie_ci.TestDCiq29ReglePure …TestCpdfNiveauRegles3` : `Ran 10 tests … OK`.
- Mutant 1 : le filtre `est_smart_meter_huawei(...)` remplacé par `False` dans `sans_smart_meter_huawei_orphelin`. 2 rouges (tué).
- Mutant 2 : `panier_sert_huawei` renvoie toujours `False`. 2 rouges (tué).
- Comparaison exécutée (Django chargé, sans base) entre la règle du noyau QJR200 (`utils.options.est_accessoire_huawei`) et la nouvelle règle (`moteur_ci.composition.est_smart_meter_huawei`) :
  « Smart Meter C&I » sans marque : QJR200 le retire = True, la nouvelle règle = False.
  « Smart Meter Deye SUN-SM », marque Deye : True / False. Les Smart Meter Huawei (SMART-MET, SM-HUA-*) : True / True.
- Aucun golden, aucune liste d'exceptions, aucun `contract_samples` touché (3 fichiers : etude_ci_batterie.py, composition.py, test_ciq302).
- NON exécuté (il faut Postgres) : `TestDCiq29ApercuEgalDevisCree`, la seule classe qui joue le vrai chemin (aperçu → devis créé → option_totaux).
  Le câblage `sans_compteur_orphelin=(choix == LES_DEUX)` n'est donc couvert par aucun test exécuté ici.
## Bloquant
B1. `moteur_ci/composition.py::sans_smart_meter_huawei_orphelin`. C'est une SECONDE définition de la règle, plus étroite que QJR200, alors que la tâche dit
  « Code net : réutilise `retirer_accessoires_huawei` (une définition) ». Le « Then » d'ACAL1231 (coût « avec » de l'aperçu = `option_totaux` « avec » après QJR200) reste faux dans un cas réel.
  - QJR200 (`utils/options.py::retirer_accessoires_huawei` → `solar_classification.is_smart_meter`) ôte du panier non-Huawei TOUTE ligne dont le texte contient « smart meter », quelle que soit sa marque.
    La nouvelle règle exige en plus « huawei » dans le nom ou la marque (`_texte_huawei`).
  - Le cas réel : le composeur préfère le compteur de la marque des onduleurs (CMP10, `_comptage_par_calibre` / `_article_de_comptage_legacy`), et la nouvelle alerte demande justement un « dispositif de comptage de la marque des onduleurs ».
    Dès qu'un compteur Deye nommé « Smart Meter … » ou un « Smart Meter » sans marque est au catalogue, l'aperçu le chiffre et le devis à deux options l'ôte. On retrouve l'écart d'ACAL1231.
  - Le test `test_compteur_sans_marque_huawei_reste_compose` fige justement ce cas divergent comme attendu.
  - Le catalogue seedé (SMART-MET marque Huawei, SM-HUA-* « Huawei » au nom) n'a pas l'écart : le lead 119 est corrigé par lecture du code, pas rejoué.
  - À faire : réutiliser le prédicat du noyau (`solar_classification.is_smart_meter`, module sans Django) sur le nom servi de la ligne, avec la même lecture « panier Huawei ».
    Sinon, faire trancher par décision qu'un Smart Meter non-Huawei reste composé, et amender le texte de la tâche.
## Vérifié, sans écart
- Chemin réel : l'aperçu C&I (`etude_ci.py` → `option_avec_de_l_etude`, `choix` normalisé par `choix_batterie`) et la révision après visite d'un « les deux » (`revision_visite_ci`, `imposee=None`) passent par `_dimensionner` avec la règle ; la création (`build_devis_auto`) n'est pas tracée ici (test avec base non exécuté).
  Coût, retour et choix de la banque lisent le panier sans le compteur.
- Prix total : pour un devis neuf à deux options, total inchangé (QJR200 ôtait déjà la ligne). Le mono-option « avec » garde son compteur (QJR300 : imprimé et facturé), cohérent avec « le total reste le même » de D-CIQ-29.
- Devis envoyé : aucune ligne stockée n'est réécrite. `_recomposer` ne sert qu'au mono-option. L'étude d'un devis existant lit `option_totaux` après QJR200 (`_investissement_des_lignes`).
  Une révision après visite d'un « les deux » crée une V+1 sans la ligne compteur « avec », au même total ; la V1 envoyée ne bouge pas.
- Reconnaissance du produit : le rôle (`compteur_injection` / `controleur_injection`) d'abord, puis le nom. Pas de `prix_achat` dans la sortie (assertion du test). Aucun import d'une autre app métier (module pur).
- Frontend `solar.js` / `calc/lignesDefaut.js` : générateur résidentiel, Smart Meter pré-rempli à quantité 0. Rien à chiffrer, pas un jumeau C&I.
## Facultatif
- Le texte de l'alerte interne contient « (D-CIQ-29) », un code de décision. Si l'écran montre les alertes internes au commercial, c'est du jargon (affichage non vérifié).
- Jumeau hors D-CIQ-29 : QJR200 ôte aussi toute ligne « wifi » ou « dongle » d'un panier non-Huawei. Une « Clé Wi-Fi Deye » composée (même marque, `_dongle_de_la_marque`) serait chiffrée par l'aperçu et ôtée du devis. Dépend du catalogue.
- Option « sans » à onduleurs réseau non-Huawei : même écart possible, car QJR200 s'applique aussi au panier « sans ». Les onduleurs réseau seedés sont tous Huawei, donc le cas reste hypothétique.
- Panier mixte : la nouvelle règle lit nom + marque du catalogue, QJR200 lit désignation + marque + nom de la ligne. Proche, pas identique.
## Non vérifié
- Les tests avec base (`TestDCiq29ApercuEgalDevisCree`, tests QJR300/CIQ120), le rejeu R4-04 (lead 119, écran = PDF), l'écran `CarteEconomieCi` / `CarteResultatCi`.
Suite 43e777578c..33062f7dd4 : la tête est une fusion de `lot25/pli-2` ; son arbre est identique à d532025901 (`git diff --stat` vide), donc sans contenu propre hors du lot réuni. Règle du compteur : une seule définition, les deux cas de la fiche rejoués, mutant 2 rouges ; l'alerte n'affiche plus de code interne. Non prouvé : « aperçu = devis créé » (test à base, non joué).
PRÊTE
