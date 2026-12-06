# Lot 22 — inventaire des refus du calepinage vus à l'écran (06/12/2026)

Règle du fondateur (06/12/2026, `reponses-fondateur-0612-b.md` n° 10) : quand l'ERP refuse une saisie, l'écran dit en clair
ce qui ne va pas et dans quel champ, JAMAIS un numéro d'erreur ni un nom technique.

Source : éclaireur en lecture seule sur `dev-lot22` (tête 9bb036ae2). Rien n'a été rejoué sur une pile ni par un test ;
environ 25 des ~100 sites qui affichent une erreur ont été lus. Les comptes portent sur ce qui a été lu.

## (a) Aide commune
- Il n'y en a pas une seule. L'aide du dépôt est `lib/apiError.js::getApiError` (via `lib/frenchError.js::frenchError`) ;
  dans `features/calepinage/` un seul fichier l'utilise (`client/partiesClient.jsx:253`).
- Le module a sa propre aide, `commun/refusServeur.js::refusServeur` / `messageRefus` : elle sert le texte du serveur MOT
  POUR MOT, avec les clés brutes dans `champs`. Environ 28 fichiers l'importent.
- Elle est contournée par des aides locales : `refusParChamp` (`electrique/entreeElectrique.js:12`), `erreursParChamp`
  (`Raccordement.helpers.js:194`), `messageErreur` (`DecisionsElectriques.jsx:32`), `messageServeur`
  (`atelier/conceptionAuto.js:34`), `corpsRefus`, `motifDuRefus`, `errMsg`, `refusSection`, `erreursDepuis` ; et des
  `e?.response?.data?.detail` lus à la main (`PanneauDetectionToit.jsx:64`, `pompage/PompagePanel.jsx:524`,
  `Bibliotheque.jsx:423`).
- Seule `PanneauBatterie.helpers.js::refusEnMots` (ACAL1644) traduit un chemin de champ en libellé français, pour les
  chemins de `LIBELLES_SIMPLES` et `libelleDuChemin` ; elle laisse passer le texte tel quel sinon.

## (b) Refus lus

### NUMÉRO (3)
| Écran / geste | Ce que l'utilisateur lit | Où | Correctif |
|---|---|---|---|
| Création du devis depuis le calepinage, erreur serveur | « Le serveur a renvoyé une erreur (502). » / « Création du devis impossible (erreur 418). » | `atelier/contexteAtelier.js:383-384` (`httpMessage`) | dire en clair, sans le numéro |
| Ouverture du calepinage | « Calepinage introuvable (erreur 404). » | `atelier/useAtelierBoot.js:480` | retirer le numéro |
| Bibliothèque, chargement | « Le serveur a répondu par une erreur (code 500). » | `Bibliotheque.jsx:423` | « la bibliothèque n'a pas pu être chargée, réessayez » |

### TECHNIQUE (9 groupes, plus une famille serveur non tracée)
| Écran / geste | Ce que l'utilisateur lit | Où | Correctif |
|---|---|---|---|
| Raccordement, plage de plafond d'injection refusée (ACAL828) | bandeau « … à corriger : plages_plafond_injection[1] » | `electrique/Raccordement.jsx:193-198` (`BandeauRefus`) ; `Raccordement.test.jsx:481` verrouille ce texte brut | « Plage horaire 2 du plafond d'injection » |
| Hors réseau, groupe d'appoint, démarrage au-dessus de l'arrêt (ACAL800) | « « soc_demarrage_pct » (…) doit être strictement sous « soc_arret_pct » (…) … » | serveur `services/groupe_appoint.py:75-79` ; l'écran ne le réécrit pas (`PanneauBatterie.helpers.js:204-216`) | phrase serveur sans nom de clé |
| Groupe : grandeur vide ou hors bornes | « « soc_arret_pct » : saisissez un nombre … (reçu : « None ») » ; idem `heures_max_par_jour` | `services/groupe_appoint.py:42-45, 64-72, 82-84` | libellé français, jamais « None » |
| Hors réseau, seuil vide ou hors 0-100 (ACAL790) | « Le seuil « veille_pct » est SAISI … (reçu : None) … » | `services/hors_reseau.py:183-186` ; le front poste `null` pour un champ vidé (`PanneauBatterie.helpers.js:148`) | « Le seuil de mise en veille est à saisir, entre 0 et 100 % » |
| Hors réseau, champ inconnu | « Champ hors réseau inconnu : « x ». Champs admis : actif, jours_autonomie… » | `services/hors_reseau_declaration.py:39-45` (lu par un client d'API, pas par le formulaire) | retirer la liste de clés |
| Documents, génération ou téléchargement refusé | « roof_layout — … » : la clé serveur en gras suivie du texte | `documents/PanneauDocuments.jsx:108-113` (`ErreursSortie`), `documents/ColonneDocuments.jsx:21`, `documents/telechargement.js:13-28` | le texte seul, ou un libellé français |
| Dépôt d'image, photo du relevé | « Photo refusée (champ : texte). » | `deposerImage.js:62`, `releve/usePhotosReleve.js:91` | libellé du champ |
| Dérogation électrique sans le droit | « … exige le droit « calepinage_approuver » … » | `views/electrique.py:188` ; affiché par `electrique/VerdictElectrique.jsx:241` | « le droit d'approuver un calepinage » |
| Réglage des systèmes de fixation | dictionnaire du serveur posé tel quel (probable, non rejoué) | `reglages/ReglagesFixation.jsx:171` | table de libellés |
| Messages serveur à clés citées, écran non tracé | `pv_optimise`, `energie_reseau_kwh`, `cop_points`, `cle_tarifaire`, `annee_fin`, `azimut_face_deg`… | `services/charges.py:287,295,298,312,345,348,455,609`, `services/pvgis_serie.py:711`, `services/horizon.py:215,383`, `services/thermique.py:202`, `services/batterie.py:963` | à tracer |

### GÉNÉRIQUE (le champ n'est pas dit)
- `atelier/PanneauBatterie.jsx:172` : « Déclaration non enregistrée : le serveur n'a pas accepté la saisie. »
- `electrique/ParcoursDuPan.jsx:72`, `electrique/ControleChaine.jsx:80`, `DecisionsElectriques.jsx:98`, `Raccordement.jsx:315` : même patron.
- `atelier/PanneauActivite.jsx:63`, `atelier/PanneauProjet.jsx:41`, `PoseReelle.jsx:136,159,179`.
- Une trentaine de `.catch(() => …)` de lecture (« … indisponible », « … n'a pas pu être chargé »).

### CLAIR (non compté)
Sûr : `refusEnMots` pour `batterie.appareils[i].…` et les fenêtres de décharge, `refusLocalDeFenetres`, la phrase serveur
de l'ordre veille / arrêt, `libelleDuChemin` des 7 chemins hors réseau.

## (c) Tâches déjà jugées
- **ACAL790** — veille sous l'arrêt : sous « Seuil de mise en veille », « Le seuil de veille (…) est sous le seuil
  d'arrêt (…) : la veille protège AVANT l'arrêt, jamais après. » (`hors_reseau.py:188-192`) : CLAIR ; le bandeau nomme le
  champ. La coche tient pour le cas nommé par la tâche. Le cas « seuil vide ou hors bornes » est TECHNIQUE (tableau).
- **ACAL800** — la coche NE TIENT PAS : le refus « démarrage au-dessus de l'arrêt » de l'intitulé affiche les deux noms
  de clés sous le champ. `PanneauBatterie.test.jsx:693` simule un refus propre, pas le vrai texte du serveur.
- **ACAL828** — texte sous la plage CLAIR (`limites_livraison.py:128-160`), bandeau TECHNIQUE. Tâche BLOCKED : rien à
  décocher, défaut à corriger avant la preuve en direct.
- Geste de preuve : cocher le groupe, démarrage 40 et arrêt 30, enregistrer, lire la phrase rouge sous « Seuil de
  démarrage du groupe » ; deux plages qui se chevauchent dans le Raccordement, lire le bouton du bandeau.

## (d) Garde
- `scripts/check_frontend_errors.py` (EZ16, AFAC95) : trois cas (`JSON.stringify(err…)`, `toast.error(err)` nu, `catch`
  vide) ; ne regarde ni `status`, ni les clés brutes, ni les textes serveur.
- À écrire, deux volets. Front : sur `features/calepinage/` hors tests, refuser un numéro d'erreur dans un gabarit
  affiché et une clé de champ affichée sans libellé. Serveur : un test qui passe les messages de refus de
  `apps/calepinage` à une recherche de clé `snake_case` entre guillemets. Un test front plus fin envoie les vrais textes
  serveur dans `PanneauBatterie` et `Raccordement` et refuse un nom `snake_case` dans le DOM visible.

## Non lu
`apps/web/src/scripts/roofPro11/` (`#rp9-status`) ; `PanneauReleve`, `PoseReelle`, `AffectationChaines`,
`PlanImporteCalage`, `ReglagesSimulation`, `DossiersReglementaires`, `VariantesCompare`.
