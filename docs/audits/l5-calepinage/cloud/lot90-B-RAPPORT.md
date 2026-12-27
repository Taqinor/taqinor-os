PAS PRÊT

# Lot 90 — cloud B (écran) : rapport

Branche `lot90/cloud-b-ecran`, tirée de `11dee73e6c`. Aucune base de données dans ce conteneur : côté serveur, seuls
les tests qui n'écrivent pas en base ont été joués ; la CI doit juger les autres. Aucun écran n'a été rejoué sur un
vrai serveur : les gestes ci-dessous sont à faire.

## B1 — « % de votre consommation » : corrigée

- **Commit** : `74bc71fc15`.
- **Cause** : le taux affiché (`taux_couverture`) est celui de la CONCEPTION du lead (`taux_source: conception`), un autre
  calcul que les énergies de la simulation montrées à côté. Ce n'est donc pas « production ÷ consommation », contrairement
  à l'hypothèse du brief.
- **Correctif** : la vue sert `autoconsommation.part_consommation` (kWh autoconsommés ÷ kWh consommés) et `part_definition`,
  à la lecture seulement (l'empreinte des documents ne bouge pas). `production/chiffresServis.js::partServie` la lit pour
  tous les écrans.
- **Tests** : `PartDeLaConsommationTest` (`test_calx70_resultat_sert_la_simulation.py`, module joué : 69 OK) ;
  `production/lectureUnique.test.jsx` + `client/VueClient.test.jsx` (134 OK).
- **Fichiers** : `services/suppositions.py`, `views/electrique.py`, `contract_samples/calepinage_resultat.json`,
  `production/chiffresServis.js`, `TuileCouverture.jsx`, `TuilesResultat.jsx`, tests.
- **À rejouer** : dossier avec batterie, étape Résultats, 1440 × 900 puis 390 × 844 : le pourcentage doit être égal à
  kWh autoconsommés ÷ kWh consommés affichés (4 718 / 5 856 ⇒ 81 %). Même chiffre à l'étape Panneaux et sur la vue client.
- **Reste hors périmètre** : le devis PDF et le rapport d'étude (`services/rapport/synthese.py`,
  `rapport/autoconsommation.py`) lisent toujours `taux_couverture` et peuvent encore dire 99 %.

## B2 — étape Électrique, « Onduleur à désigner » : corrigée, sans reproduction du cas exact

- **Commit** : `32204b9100`.
- **Cause, trouvée par lecture du code** : le sélecteur affichait « Onduleur à désigner » pendant la lecture de l'onduleur
  ou après son échec, et la phrase « non proposé » servie dans les avertissements n'était pas affichée à cet endroit. Le
  dossier précis du constat n'a pas pu être rejoué ici.
- **Correctif** : le sélecteur nomme le modèle du calcul, sinon dit « Lecture de l'onduleur en cours… » ou « Onduleur non
  lu » ; la raison « non proposé » est écrite dessous.
- **Test** : `electrique/EtapeElectrique.carteOnduleur.test.jsx` (2 tests ajoutés ; une assertion existante changée, car
  l'attente et l'échec ne disent plus « Onduleur à désigner »). Dossier `electrique/` joué : 341 OK.
- **Fichiers** : `electrique/entreeElectrique.js`, `EtapeElectrique.jsx`, `DevisRetenu.jsx`, test.
- **À rejouer** : le dossier du constat, étape Électrique, 1440 × 900 : le sélecteur porte le nom de l'onduleur retenu, ou la
  raison pour laquelle celui du devis n'est pas proposé.

## Contrôles joués sur `32204b9100`

Marqueurs de conflit, eslint (fichiers changés), `check_forme_code`, `check_test_placement`, `node --test`, couleurs hex,
flake8, `codemap_fingerprint --check` : tous en code 0.
