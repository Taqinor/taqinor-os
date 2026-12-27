# Comprendre 02 — les écrans du suivi commercial tels qu'ils sont (27/12/2026)

Lecture du code du worktree, sans build, sans test exécuté, sans écran ouvert. Tout ce qui parle de rendu visuel
(tailles, défilement, focus réel) est déduit du code et reste à vérifier sur l'ERP d'essai.

Abréviations : `R/` = `frontend/src/features/crm/relances/`, `P/` = `frontend/src/pages/crm/`,
`W/` = `frontend/src/features/crm/workspace/` (appartient à la session « fiche », lecture seule).

---

## 1. Écran par écran

Routes (`features/crm/module.config.jsx`) : `/crm/relances` et `/crm/cockpit` sont gardées par `LECTURE_CRM`
(rôles normal / responsable / admin + `crm_voir`). `/crm/cockpit-equipe` n'a **aucune** permission, ni sur la route ni
sur l'entrée de menu. Titres : `components/layout/routes.meta.js`.

### 1.1 Suivi des relances (`/crm/relances`, `P/RelancesSuiviPage.jsx::RelancesSuiviPage`)

De haut en bas :

1. Titre « Suivi des relances ». Sélecteur « Responsable » (Moi / Toute l'équipe par défaut / un `username`), seulement
   si `useIsAdminOrResponsable` ; liste par `getAssignableUsers`.
2. `BoutonDeleguerDossiers` (`R/DelegationDialog.jsx`, visible avec le droit `crm_reassign`) : `apercuDelegation` puis
   `deleguerDossiers`.
3. `RelancesEquipePanel` (responsable / admin seulement, `P/RelancesEquipePanel.jsx`) : « Vue d'équipe », périodes
   7/14/30, `getControleSuivi({jours, owner})`, 4 tuiles (En retard maintenant, À temps, Reportées, Tâches en attente),
   barres par commercial (clic sur le nom = filtre `owner`, `aria-pressed`), chronique par jour (graphe + table).
4. Onglets « Aujourd'hui + retard » / « Demain » / « 7 prochains jours » / « 7 derniers jours » (`::ONGLETS`,
   `::bornesOnglet` : le premier lit de J-62 à J).
5. Cinq cases de statut (À faire, En retard, Fait, Sautée, Annulées (moteur)) avec les compteurs serveur `resume`,
   conservées dans l'URL `?statut=` ; « Tout afficher ».
6. La liste, groupée par `due_date` (titre sans année, `::jourTitre`). Chaque touche = `RelanceEtapeRow` avec
   `showStatut`, `readOnly` si statut différent de `a_faire`, `enAvance` si échéance future ; dessous
   `::AnnulerArreterControl` (« Annuler » 24 h après traitement → `annulerRelanceEtape` ; « Arrêter la cadence » →
   `R/ArretCadenceChamps.jsx` puis `arreterCadence`).
7. `::MesureCadencePanel` en bas de page, **pour tous les rôles** (`getMesureCadence`, dont `::MesureParSegment`).
8. `ToucheMessageDialog` (sans `onLangueEnregistree`).

Gestes de la ligne : `traiter(id, 'fait'|'sauter'|'reporter')` via `R/refusGeste.js::traiterGesteTouche`
(`marquerRelanceEtapeFait` / `marquerRelanceEtapeSautee` / `reporterRelanceEtape`).

États : chargement = `Spinner` ; erreur = « Indisponible pour le moment. » **sans bouton Réessayer** ; vide =
« Aucune touche sur cette période. » (même phrase quand ce sont les cases cochées qui masquent tout) ; rafraîchissement
raté = bandeau `suivi-pas-a-jour` + « Réessayer », lignes conservées. Aucun état « hors ligne » distinct.
Lecture : `getRelanceEtapesSuivi({date_debut, date_fin, owner})` ; relecture d'un seul lead après visite, pièce ou
réponse (`::rafraichirLead` → `getRelanceEtapesDues({lead})`).

### 1.2 Cockpit CRM (`/crm/cockpit`, `P/CrmCockpit.jsx::CrmCockpit`)

En-tête : « CRM », boutons « Nouveau lead » (`/crm/leads?new=1`), « Nouveau client » (`/crm?new=1`), « Carte »
(`/carte`), chiffres Clients et Leads actifs **calculés côté navigateur** à partir des listes redux complètes.

Ordre affiché : **(1) contrôle, (2) insights, (3) chaîne, (4) file, (5) grille**. Le commentaire du composant déclare cet
ordre (décision « passe 2 » du 30/09) ; `BRIEF-COMMUN.md` écrit « la file en tête » : les deux ne concordent pas et
c'est à trancher avant la maquette.

**Bloc 1 — Contrôle du suivi** (`P/ControleSuiviPanel.jsx::ControleSuiviPanel`, `getControleSuivi`)
- Toujours visible : titre, « Ce qui devait être fait l'a-t-il été ? Mêmes chiffres pour tous les rôles. », badges
  commercial/segment actifs, bandeau verdict (`role=status`), phrase des exceptions, phrase de période, bouton
  « Voir le détail » / « Masquer le détail » (replié par défaut, mémorisé dans
  `localStorage['crm.cockpit.controle.detail']`).
- Détail : période 7/14/30, Commercial (seulement s'il y en a plus d'un), Segment ; comparaison à la période
  précédente ; frise jour par jour (clic → liste du jour en lecture seule, `getRelanceEtapesSuivi`) ; « À traiter en
  priorité » (six listes : en retard, tâches en attente, reportées, sans prochaine étape, veilles échues, premier
  contact hors délai ; « et N autres » → `/crm/relances`) ; détail par étape (replié) ; premier contact et résultats ;
  « Comment lire » (replié). **Aucun geste de traitement** : uniquement des liens vers la fiche.
- États : squelettes ; 400/409 `{erreurs:{champ}}` affiché sous le sélecteur et détail forcé ouvert ; panne = données
  gardées pour le même filtre + « Pas à jour — le serveur n'a pas répondu. » + Réessayer, sinon « Indisponible pour le
  moment. » + Réessayer. Aucune branche de rôle, sauf une ligne d'aide réservée à l'admin sur « sans prochaine étape ».
- Écart : `P/controleSuiviTexte.js::phraseExceptions` compte cinq listes et **ignore `standby_echus`** (les veilles
  échues), alors que la liste existe dans le détail. Avec ce seul type d'exception, la phrase repliée ne les dit pas.

**Bloc 2** — `CrmInsightsPanel` (hors périmètre du suivi, non lu).

**Bloc 3 — Où en est la chaîne** (`P/CrmCockpit.jsx::ChaineCommercialePanel`, `getChaineCommerciale`) : tuiles Joints
sans devis / Visites à venir / Devis à préparer, listes avec badges, « et N autres (au-delà des … affichés ici) ».
Disparaît entièrement pendant le chargement **et en cas d'erreur** (`if (erreur || !donnees) return null`).

**Bloc 4 — À faire aujourd'hui** (`P/RelancesDuJourWidget.jsx::RelancesDuJourWidget`, testid conteneur `cockpit-file`)
- Titre, « Voir le suivi », `BoutonDeleguerDossiers`, onglets Maintenant / Demain / 7 jours (compteurs serveur), barre
  de progression, encart des cadences échues (`::CadencesEchues`, `getCadencesEchues`, erreurs masquées), liste
  « Annuler » **limitée à la session du navigateur**, bandeau « Pas à jour » (`file-pas-a-jour`), filtres Tout /
  Appels / Messages / Tâches (comptés à l'écran), lignes `RelanceEtapeRow`, et sous **chaque** ligne le contrôle
  « Arrêter la cadence » (`::ArreterCadenceControl`).
- États : « Indisponible pour le moment. » sans Réessayer ; vide `file-vide` avec « Voir demain (n) ».
- Lecture : `getRelanceEtapesDues({scope})`, **sans filtre de responsable** côté écran (ce que le serveur renvoie à un
  admin n'a pas été vérifié ici).

**Bloc 5 — grille deux colonnes** :
- `P/KpiRelancesPanel.jsx` : 30 jours par défaut, `getKpiPremierContact` + `getKpiCadences`, 10 mesures ; erreur sans
  Réessayer.
- `P/PlacementAnciensLeadsCard.jsx` : responsable/admin seulement ; Aperçu / Nombre à placer / Appliquer (confirmation)
  / Reprendre ; `placerAnciensLeads` par lots de 40.
- `P/ListeFroideCard.jsx` : `getListeFroide`, « prendre » N dossiers (`prendreListeFroide`) ; disparaît si erreur ou
  liste vide.
- `DormantAccountsWidget`, `PortfolioWidget` (hors périmètre, non lus).

### 1.3 Cockpit d'équipe (`/crm/cockpit-equipe`, `P/CockpitEquipePage.jsx::CockpitEquipePage`)

En-tête : choix d'équipe, période Mois / Trimestre / Année, flèches ‹ ›. Tableaux : **Objectifs** (cellule cliquable →
dialogue, `saveObjectif` / `deleteObjectif` avec confirmation), **Discipline de suivi** (Premier contact < 5 min,
Relances en retard, Jamais contactés, En attente d'attribution), **Pipeline**. Noms → `/crm/leads?owner=`.
`getCockpitEquipe`. États : 403 = « Vous n'avez pas accès au cockpit d'équipe. » ; aucune équipe = « Vous ne dirigez
aucune équipe commerciale. ». Comme la route n'est pas gardée, le menu propose la page à tous et le serveur refuse après
coup. « 5 min » est écrit en dur dans l'en-tête, alors que `KpiRelancesPanel` lit l'objectif servi.

### 1.4 Blocs de suivi de la fiche (session « fiche » — inventaire seul)

| Endroit | Ce qu'il montre | Composant du suivi embarqué |
|---|---|---|
| `W/IdentityRail.jsx` bouton « ☎ Appeler » | dialogue `lw-appel-dialog` : touches actionnables, ou script seul si aucune étape ouverte | `CadenceFrise(appelOuvert, seulementActionnable)` → `RelanceEtapeRow` ; `PanneauScriptAppel mode="fiche"` |
| `W/IdentityRail.jsx` menu et champ `relance_date` | « Relancer la cadence » / « Arrêter la cadence » | — |
| `W/IdentityRail.jsx` → `W/RecontactFroid.jsx` | « Le client a répondu » (lead au Froid, droit `crm_modifier`) : canal + note, `recontacterLead` | — |
| `W/LeadWorkspace.jsx` barre pouce mobile | « Appeler » → événement `lw:open-appel` (même dialogue) ; actions `relance-cadence` / `relance-arreter` | idem |
| `W/sections/SectionPipeline.jsx` | « Suivi commercial » : frise, « Cadence à relancer », Relancer (`lf-relance-cadence`), Arrêter (`lf-arreter-cadence`) | `CadenceFrise` |
| `W/sections/CadenceFrise.jsx` | historique replié (« Afficher les N touche(s) passée(s) »), « Annuler » 24 h, prochaine touche actionnable en `compact` | `RelanceEtapeRow`, `ToucheMessageDialog` |
| `W/sections/SectionVisite.jsx`, `SectionPro.jsx` | planification de visite | `PlanifierVisiteModal` |
| `W/VisiteTab.jsx` | message de visite | `MessageVisiteDialog` |

Hors fiche, une **quatrième** intégration de la ligne : la carte du chat `features/ia/cartes/CarteTouche.jsx` (le
commentaire de `RelanceEtapeRow.jsx` n'en annonce que trois).

---

## 2. La ligne d'étape (`R/RelanceEtapeRow.jsx::RelanceEtapeRow`)

### Props
`etape, onFait, onSauter, onReporter, onOuvrirMessage, busyId, navigate, compact, readOnly, showStatut, enAvance,
onVisiteChanged, onPieceRecue, onLeadEcrit, panneauAppelInitial`.

| Intégration | Particularités |
|---|---|
| File du cockpit (`P/RelancesDuJourWidget.jsx`) | `enAvance`, `onPieceRecue`, `onVisiteChanged`, `onLeadEcrit` ; recharge toute la file ; rafraîchit après changement de langue |
| Suivi (`P/RelancesSuiviPage.jsx`) | `showStatut`, `readOnly`, `enAvance` ; relit le lead seul |
| Frise de la fiche (`CadenceFrise.jsx`) | `compact`, `enAvance`, `panneauAppelInitial` ; pas de `readOnly` ni `onLeadEcrit` (repli sur `onVisiteChanged`) |
| Carte chat (`CarteTouche.jsx`) | `showStatut`, `readOnly` ; **pas de `enAvance`**, pas de `onVisiteChanged` / `onPieceRecue` / `onLeadEcrit` |

Sur la carte chat, « Fait » et « Sauter » ne seraient donc pas verrouillés pour une touche future. **Soupçonné** : je
n'ai pas vérifié que la carte peut recevoir une touche future (`CarteTouche.jsx::suivante` pioche dans la file de
l'assistant), ni ce que le serveur refuse.

### Ordre de rendu
1. Hors `compact` : nom (bouton → `/crm/leads?lead=id`), libellé et responsable, `canal_adapte`, score.
2. Badges : famille, tâche, « Reportée N× », « En retard · heure », canal, priorité, langue, statut, junk.
3. Infos de visite (lien « Ouvrir le retour »), note (`showStatut`), avertissement « préfère WhatsApp ».
4. `PanneauProposerVisite` (cadence `apres_devis` seulement), `PanneauScriptAppel`, texte de l'e-mail (`::TexteDeTouche`).
5. Boutons : Appeler, E-mail ou WhatsApp, Reporter, Pièce reçue, Créer le devis (étape `devis`), Sauter, Fait ; puis les
   raisons de grisage (`raison-appeler`, `raison-whatsapp`, `touche-en-avance`).

### Modes / panneaux (`panel` : `'' | sauter | fait | reporter | piece`)
- **sauter** : note, phrase de suite, Annuler / Confirmer.
- **fait** : question, rappel « message ouvert » ou case « confirmer sans ouverture », boutons de réponse (groupes
  dépliables et sous-réponses), case de confirmation, suite annoncée, Rappeler le + heure, glissement du plan, raison
  d'attente, frein principal, motif de refus, motif de perte, junk + motif, case darija, note, « Appeler (note
  gardée) », Annuler, Confirmer.
- **piece** : type, fichier, note (`::confirmerPiece` → `enregistrerPieceRecue`).
- **reporter** : « Décaler ce rappel » ou « Mettre en veille jusqu'au… » (proposée au-delà de 7 jours), date + heure
  (09:00 par défaut).
- Plus un `PlanifierVisiteModal` **monté par ligne**.

36 appels `useState` dans le fichier, 2 `useEffect` (brouillon ; texte d'e-mail). Seule la **note de « Fait »** est
gardée en `sessionStorage` (`taqinor.relance.brouillon.<id>`) ; la réponse choisie et les autres champs ne le sont pas.

### Ce que la table décide (`R/parcours_suivi.json` v1.9 : 20 types d'étape ; lue par `R/parcours.js`)
Type d'étape et famille (`typeEtape`), réponses et sous-réponses avec leurs libellés (`reponsesDeLEtape`,
`organiserReponses`), réponse complète, tâche / tâche sans appel (`estTache`, `estTacheSansAppel`), confirmation de
message exigée, visibilité d'un geste (`gesteVisible`, utilisée pour `piece_recue`), darija proposée, variantes par
segment. La suite annoncée vient du serveur et est traduite par `R/suite.js` + `suite_phrases.json`.

### Ce qui reste écrit en dur (composant ou JS hors table)
- `CANAL_LABELS`, `LANGUE_LABELS`, `CADENCE_TONE`, `CANAUX_MESSAGE` (doublé avec `parcours.js`), `PIECES_RECUES`.
- `::CLE_ETAPE_DEVIS = 'devis'`, `::VEILLE_PROPOSEE_APRES_JOURS = 7`, `::REPONSE_EN_AVANCE`, `::GLISSEMENT_DU_PLAN`.
- `faitVerrouille` / `sauterVerrouille` (touche en avance, tâche libre), exigence d'ouverture du message, réponse « par
  téléphone » reconnue par l'id `joint_telephone` ou le geste `piece`, frein exigé si `appel_decision` et « joint ».
- Composition du corps envoyé (`::composerPayload`), note automatique « Marquée faite sans ouverture du message… »,
  clés d'erreur reconnues (`::afficherRefus`), message 403 (`::messageRefus`).
- `parcours.js::FREINS_DECISION` : la liste des freins est en JS, pas dans le JSON.

---

## 3. Le script d'appel (`R/PanneauScriptAppel.jsx`, `R/appelGuidance.js`)

**Entrées** : `leadId, etape, mode ('ligne'|'fiche'), ouvert, onBasculer, telephone, onComposer, onSaisirIssue,
issueEnAvance, onLeadEcrit`. En mode ligne il est replié derrière « Script d'appel » (`R/BasculeReplie.jsx`) ; le bouton
« Appeler » de la ligne **ouvre ce panneau, il ne compose pas** (`RelanceEtapeRow.jsx::ouvrirPanneauAppel`).

**Lectures** : `getPanneauAppel` ; `getRelanceEtapeMessage` pour une touche d'appel scriptée ; `getLead` (pro et
agricole).

**Déroulé à l'écran** : mention visite, bandeau profil, alerte segment, badge de touche, script / accroche + Copier,
manquants, fenêtre du jour, chargement / erreur (`PANNEAU_INDISPONIBLE`), garde-fous, questions (avec sous-questions),
à noter, « non compté », score, objections et interdits repliés (`<details>`), blocs visite (`MessageVisiteDialog`), et
**tout en bas** « Saisir l'issue de l'appel » + « Composer le numéro ».

**Saisie** : chaque réponse est écrite **immédiatement** sur la fiche, `updateLead(leadId, {champ: valeur, …})`, une
requête par réponse (un seul clic pour un booléen ou un choix), toast « … enregistré sur la fiche. », relecture du
panneau, `onLeadEcrit`. « Été différent = non » recopie la facture d'hiver sur l'été ; périodicité `mensuelle` par
défaut. Les libellés de champ viennent de `W/fieldLabels` (fichier de la session « fiche »).

**Composer** : `RelanceEtapeRow.jsx::appeler` écrit le brouillon, journalise `appelerRelanceEtape` (au mieux, erreur
avalée) puis `window.location.href = 'tel:…'`. En mode `fiche` (aucune étape ouverte), c'est le `composer` du rail.

**Fin** : `onSaisirIssue` ouvre le panneau « Fait » de la ligne. En mode `fiche` sans étape, l'issue se note ailleurs
(« Journaliser »).

**Règles** (`appelGuidance.js`) : segments, ordre et budget de l'appel 1, ordres agricole et pro
(`::etapesDuPanneau`, `::questionsDeLAppel`), objections, `::INTERDITS_APPEL`, scripts par touche (`::scriptTouche`),
fenêtre d'appel (`::fenetreAppel`), normalisation de saisie (`::normaliserSaisie`). Une partie du fichier (au-delà de la
tête et de la liste des exports) n'a pas été lue ligne à ligne.

---

## 4. Clavier, focus, accessibilité

- **Raccourcis dans les écrans du suivi : un seul**, la frise du contrôle
  (`ControleSuiviPanel.jsx::Frise.onKeyDown` : flèches gauche/droite, Début, Fin, avec `tabindex` glissant).
  Grep `onKeyDown|useHotkeys|useShortcut|scopeRef|accessKey` sur `R/` et les écrans `P/` du périmètre : aucune autre
  occurrence.
- **Aucun raccourci ne masque ni ne supprime.** Sur la fiche (autre session), J/K changent de lead, avec garde de saisie
  et de dialogue (`W/LeadWorkspace.jsx`, effet `onKey`) ; Échap sort du plein écran de la liste.
- **Ordre de tabulation** : ordre du DOM. Hors frise, aucun `tabIndex`, `autoFocus` ni `.focus()` dans `R/`, la file, le
  Suivi et le contrôle : ouvrir « Fait », « Reporter » ou « Sauter » ne déplace pas le focus. Après confirmation la ligne
  disparaît de la file ; la position du focus n'est gérée nulle part (effet réel à vérifier à l'écran).
- **Aria** : présents sur la frise (`aria-label`, `aria-expanded`), les groupes de réponses (`role=group`), les
  sous-réponses (`aria-pressed`), les sélecteurs, les cases de statut, les erreurs (`role=alert`), le verdict
  (`role=status`).
- **Manques** : les zones de note de « Sauter », « Fait » et « Pièce reçue » n'ont qu'un `placeholder`
  (`RelanceEtapeRow.jsx`, les trois `Textarea`) ; « Motif d'arrêt (obligatoire) » (`ArretCadenceChamps.jsx`) n'a pas
  d'`aria-label` ; aucune région `aria-live` propre à la file.

---

## 5. Téléphone

- **Prévu** : la barre pouce de la fiche (`lw-thumbbar`, `isMobile`) ouvre le dialogue d'appel ; lien `tel:` ; tables à
  défilement horizontal (mesure, détail par étape, cockpit d'équipe, placement) ; `min-h-12` sur trois champs de
  `PlanifierVisiteModal` ; `min-h-11` sur un bouton de `CarteTouche` ; `flex-wrap` sur les rangées.
- **Non prévu** : aucun `useIsMobile` / `matchMedia` / tiroir propre dans `R/` ni dans les écrans `P/` du suivi. Classes
  responsive (nombre par fichier) : `ControleSuiviPanel` 16, `RelancesEquipePanel` 4, `CrmCockpit` 2,
  `CockpitEquipePage` 1, `KpiRelancesPanel` 1, et **0** pour la ligne, le script, le Suivi, la file, la liste froide, le
  placement. `lw-appel-dialog` n'a **aucune règle CSS** (grep sur `frontend/src` : une seule occurrence, le JSX) : le
  dialogue d'appel garde le gabarit par défaut (`max-w-lg`), alors qu'il contient ligne + script + questions.
- Boutons `size="sm"` = `--control-h-sm` (`design/tokens.css` : 2rem, 1,75rem en densité compacte) ; la règle
  `pointer: coarse` de ce fichier ne change que le contraste, pas la taille. Taille réelle des cibles à mesurer.
- `e2e/mobile.spec.js` (« E16: no horizontal overflow on key pages ») couvre `/crm/cockpit` et `/crm/relances`
  uniquement pour le débordement horizontal ; `/crm/cockpit-equipe` n'est pas dans ce relevé (liste lue : `PAGES`,
  première ligne).

---

## 6. Carte des composants

`useState` / `useEffect` = nombre de lignes contenant l'appel. Importeurs hors tests.

| Fichier | Responsabilité | Lignes | st / eff | Importé par |
|---|---|---|---|---|
| `R/RelanceEtapeRow.jsx` | ligne d'étape et tous ses gestes | 1856 | 36 / 2 | file, Suivi, CadenceFrise, CarteTouche |
| `R/PanneauScriptAppel.jsx` | script d'appel et saisie sur la fiche | 907 | 13 / 4 | Row, IdentityRail |
| `R/appelGuidance.js` | textes et règles de l'appel | 902 | — | PanneauScriptAppel, W/ChampDecimal, W/SectionEnergie |
| `R/ToucheMessageDialog.jsx` | message d'une touche, langue, WhatsApp | 355 | 7 / 1 | file, Suivi, CadenceFrise, CarteTouche |
| `R/PlanifierVisiteModal.jsx` | planifier / déplacer une visite | 318 | 11 / 2 | Row, W/SectionPro, W/SectionVisite |
| `R/parcours.js` + `.json` | lecture de la table du parcours | 268 + 660 | — | Row, CarteTouche, file, Suivi, controleSuiviTexte |
| `R/visiteGuidance.js` | textes de proposition de visite | 238 | — | Row, PanneauProposerVisite, CadenceFrise, SectionVisite |
| `R/MessageVisiteDialog.jsx` | message de visite prêt | 211 | 5 / 1 | Script, ProposerVisite, VisiteTab, Playbook, MaJournée, Wizard visite |
| `R/DelegationDialog.jsx` | confier des dossiers | 174 | 6 / 2 | file, Suivi |
| `R/suite.js` | phrase de la suite annoncée | 93 | — | Row, CallLogPopover |
| `R/PanneauProposerVisite.jsx` | proposer / planifier depuis le suivi devis | 91 | 2 / 0 | Row |
| `R/fusionSuivi.js` | retard, fusion et compteurs du Suivi | 88 | — | Suivi |
| `R/refusGeste.js` | appel des trois gestes et message d'échec | 46 | — | file, Suivi, CadenceFrise, CarteTouche |
| `R/ArretCadenceChamps.jsx` | arrêt avec motif | 38 | 0 / 0 | file, Suivi |
| `R/BasculeReplie.jsx` | bouton replier / déplier | 18 | 0 / 0 | Row, Script |
| `P/ControleSuiviPanel.jsx` | contrôle du suivi | 992 | 14 / 2 | CrmCockpit |
| `P/RelancesSuiviPage.jsx` | écran Suivi + mesure de cadence | 905 | (voir note) | routeur |
| `P/RelancesDuJourWidget.jsx` | file du jour + cadences échues | 516 | 15 / 2 | CrmCockpit |
| `P/controleSuiviTexte.js` | phrases et formats du contrôle | 403 | — | ControleSuiviPanel, file |
| `P/RelancesEquipePanel.jsx` | vue d'équipe | 341 | 4 / 1 | Suivi |
| `P/CockpitEquipePage.jsx` | cockpit d'équipe | 341 | 8 / 1 | routeur |
| `P/PlacementAnciensLeadsCard.jsx` | placement des anciens leads | 337 | 8 / 0 | CrmCockpit |
| `P/CrmCockpit.jsx` | page cockpit + bloc chaîne | 247 | 4 / 2 | routeur |
| `P/ListeFroideCard.jsx` | liste froide | 164 | 4 / 1 | CrmCockpit |
| `P/KpiRelancesPanel.jsx` | indicateurs relances | 111 | 5 / 1 | CrmCockpit |
| `P/ToucheMessageDialog.jsx` | ré-export | 6 | — | file, Suivi |

Note : `RelancesSuiviPage.jsx` n'a pas reçu de compte automatique (glob de ma commande l'excluait du tableau de sortie) ;
à la lecture, la page seule porte au moins `onglet, ownerFiltre, users, loading, erreur, pasAJour, donnees, busyId,
messageEtape`, sans compter `MesureCadencePanel` et `AnnulerArreterControl`.

### Plus de 400 lignes : ce qu'ils mélangent
- **RelanceEtapeRow** : données (appel journalisé, motifs de perte, message e-mail, pièce), règles (verrous, payload,
  erreurs, brouillon), rendu de 4 panneaux et ouverture de 2 sous-surfaces.
- **PanneauScriptAppel** : 4 lectures, écriture directe de la fiche, règles de recopie, rendu des questions.
- **ControleSuiviPanel** : chargement et repli sur panne, 6 listes, frise et clavier, tables, mémorisation.
- **RelancesSuiviPage** : filtres d'URL, bornes de dates, gestes, fusion, et un panneau de mesure sans rapport direct.
- **RelancesDuJourWidget** : file, cadences échues, annulations de session, filtres comptés à l'écran, gestes.
- `appelGuidance.js` et `controleSuiviTexte.js` sont longs mais sans état (textes et fonctions).

### Règles métier dans un composant (table ou serveur les connaissent aussi)
- Verrous « en avance » et « message ouvert » (`RelanceEtapeRow.jsx::faitVerrouille`, `sauterVerrouille`).
- Retard : `fusionSuivi.js::estEnRetard` lit le drapeau servi, mais les bornes J-62 et `visiblesPourOnglet` sont à
  l'écran (`RelancesSuiviPage.jsx`).
- Annulation 24 h (`RelancesSuiviPage.jsx::estAnnulable`, répété dans `CadenceFrise.jsx`).
- Conversion des heures d'attente en jours (48 h) : `controleSuiviTexte.js::dureeAttente`.
- Durées par type de visite : `PlanifierVisiteModal.jsx` (table locale).

---

## 7. Code mort et doublons

Commandes lancées dans `frontend/src` : `git grep -nwE "<symboles>" -- .` (et `-cw` avec les tests).

### Prouvé
| Objet | Résultat |
|---|---|
| `api/crmApi.js::getExperiencesCadence`, `creerExperienceCadence`, `majExperienceCadence` | seules occurrences : les définitions (l. 370-372) |
| `CockpitEquipePage.jsx` prop `equipeId` passée à `NomMembre` (l. 263, 299, 325) | signature `function NomMembre({ m })` (l. 174) : ignorée |
| `fusionSuivi.js::estEnRetard(etape)` appelé avec `today` (`seauxResume`, `RelancesSuiviPage.jsx::visiblesPourOnglet`) | second argument ignoré ; `seauxResume(e, today)` ne sert qu'à le transmettre |
| `PlanifierVisiteModal.jsx` champ « Type de visite » (`gabarit`) | grep `gabarit|payload` : il change la durée par défaut et **n'est jamais envoyé** au serveur |
| `parcours.js::gestes`, `suite.js::codesConnus`, `controleSuiviTexte.js::typeDeLaTable` / `familleType` / `typeEstTache`, `appelGuidance.js::ISSUES_APPEL` / `texteAccroche` / `BUDGET_APPEL_1` | exports lus par les seuls tests (aucun appelant de production) |
| `appelGuidance.js::questionEnTete`, `DelegationDialog.jsx::DelegationDialog` | export sans appelant externe (utilisés dans leur propre fichier) |
| `P/ToucheMessageDialog.jsx` | ré-export pur ; 2 importeurs de production + 1 test ; la frise et le chat importent le fichier réel |

### Doublons constatés à la lecture
- Jour de Casablanca : `todayCasa` (Suivi l. 72, file l. 125), `aujourdhuiCasablanca` (Row l. 194, CadenceFrise l. 66,
  PlanifierVisiteModal l. 84).
- Heure : `heureCasa` (controleSuiviTexte, Placement) ; `heureDue` (Row) / `heureDueAt` (CadenceFrise).
- Dates : `jourLong` / `jourCourt` (controleSuiviTexte et RelancesEquipePanel).
- `CANAL_LABELS` (Row, CadenceFrise), `CANAUX_MESSAGE` (Row, parcours.js).
- Sélecteurs de période : `PERIODES` dans ControleSuivi, Equipe, Kpi, CockpitEquipe.
- `PanneauProposerVisite` réécrit à la main le balisage de `BasculeReplie`.
- « Arrêter la cadence » : `ArreterCadenceControl` (file) et `AnnulerArreterControl` (Suivi), plus les boutons de la
  fiche.
- Deux vues d'équipe sur le même contrat `controle` : `RelancesEquipePanel` et `ControleSuiviPanel`.

### Soupçonné (non prouvé)
- `RelancesEquipePanel` et `KpiRelancesPanel` redisent des chiffres du contrôle (définitions serveur non comparées).
- La branche `typeof crmApi.appelerRelanceEtape === 'function'` (`::appeler`) semble inutile en production.
- `initialiserRelance` sous trois formes d'entrée (menu du rail, fiche, section Pipeline) : déclencheurs non comparés.

---

## 8. Textes

- **Noms** : aucun prénom affiché trouvé dans les chaînes lues ; des prénoms de l'équipe restent en **commentaire**
  (`RelancesSuiviPage.jsx`, `DelegationDialog.jsx`, `PlacementAnciensLeadsCard.jsx`, `appelGuidance.js`,
  `visiteGuidance.js`). Dépôt public : à retirer au passage.
- **Étapes du pipeline** : pas de clé d'étape écrite en dur trouvée (grep des six clés entre apostrophes sur le
  périmètre : rien) ; `ControleSuiviPanel` importe `STAGE_LABELS`, `W/RecontactFroid` importe `COLD_STAGE`. Des libellés
  d'étape restent dans des phrases (« passe « Contacté » », `RecontactFroid.jsx`).
- **Erreurs qui ne désignent pas le champ** : « Indisponible pour le moment. » (Suivi, file, KPI), « Vue d'équipe
  indisponible pour le moment. », « Action impossible pour le moment. » (`refusGeste.js`, sauf refus nommé). La ligne
  désigne bien ses champs ; `erreur-outcome` sert aussi au panneau Reporter et au panneau Sauter.
- Le sélecteur « Responsable » affiche des `username`, pas des noms.

---

## 9. Tests existants

| Cible | Fichiers (lignes) | Ce qu'ils figent |
|---|---|---|
| Row | `RelanceEtapeRow.test.jsx` (1113) + 14 variantes `.cad176 .cad2 .canaux .ciq507 .ciq509 .cle_avant_libelle .cockpit_controle .devis_actionnable .motifs_chargement .refus_geste .rlc3 .visiteAcceptee .visite_contact .visite_infos` | réponses, canaux, verrous, refus, visite |
| Script | `PanneauScriptAppel.test.jsx` (1069), `appelGuidance.test.mjs` (1012) | questions, écritures, ordres |
| Table | `parcours.test.jsx` (552), `suite.test.jsx` (167), `visiteGuidance.test.mjs` | textes et structure ; garde serveur `apps/crm/tests_parcours_suivi.py` |
| Dialogues | `ToucheMessageDialog.test.jsx`, `MessageVisiteDialog.test.jsx`, `PlanifierVisiteModal.test.jsx` | |
| Contrôle | `ControleSuiviPanel.test.jsx` (1639), `controleSuiviTexte.test.js` (498) | |
| Suivi | `RelancesSuiviPage{,.cad50,.cad100}.test.jsx` (625/81/182) (couvre aussi la vue d'équipe et la mesure) | |
| File | `RelancesDuJourWidget{,.cad50,.cad99,.file,.suivi_blocage}.test.jsx` | |
| Cockpit | `CrmCockpit.test.jsx`, `PlacementAnciensLeadsCard.test.jsx` (couvre la liste froide), `KpiRelancesPanel.mry21f.test.jsx` | |
| Cockpit d'équipe | `CockpitEquipePage.test.jsx` (51 lignes, **un seul test** : confirmation d'effacement) | |
| Fiche / chat | `CadenceFrise.{mry15,rlc1,suivi_blocage,visite}.test.jsx`, `CarteTouche.test.jsx`, `IdentityRail*.test.jsx` | |

- **Sans test trouvé** : la journalisation de l'appel (`appelerRelanceEtape` : `git grep` sur `src` et `e2e` ne rend que
  la définition et l'appel) ; l'affichage, le 403 et la navigation de période du cockpit d'équipe (un seul test).
  `BasculeReplie`, `ArretCadenceChamps`, `PanneauProposerVisite` et `DelegationDialog` ne sont couverts qu'à travers
  leurs parents.
- **Taille** : aucun fichier de test de la zone ne dépasse 2 000 lignes (le plus gros : 1639).
- **Contrat de `data-testid`** : `frontend/E2E_HOOKS.md` n'existe pas (le seul du `src` est celui du calepinage, sans
  testid du suivi). Le contrat de fait est ce que lisent les specs : `cadence-frise`, `cadence-frise-etape`,
  `relances-du-jour-widget`, `relances-erreur`, `relance-etape-row`, `panneau-script-appel`, `lw-appel-touches`,
  `lw-appel-etapes-illisibles`, `file-pas-a-jour`, `controle-suivi-panel`, `controle-verdict`,
  `controle-bascule-detail`, `controle-detail-corps`, `controle-selecteurs`, `controle-comparaison`,
  `controle-resultats`, `controle-panne`, `controle-pas-a-jour`, `controle-commercial-actif`, `controle-segment-actif`,
  `controle-exception-ligne`, `controle-exception-standby`, `controle-total-standby`, `texte-touche`,
  `texte-touche-objet`, `touche-texte`, `touche-hors-fenetre`, `ouvrir-messagerie`, `question-appel-decideur`,
  `carte-touche`. Les specs visent aussi des noms accessibles (dont « Texte de l'e-mail », « Voir le détail »,
  « Segment »).
- **E2E** : `e2e/suivi-commercial.spec.js`, `e2e/suivi-agricole.spec.js`, `e2e/mobile.spec.js`, et sous
  `e2e/acceptation/` notamment `aana8, advs, adev2, adrg10, aerr2, aerr8, aerr13, alec4, aprf3, cadv, cadv2`.

---

## 10. Surprises et frictions (30 à 60 étapes par jour)

1. « Appeler » ne compose pas : il déplie le script, et « Composer le numéro » est tout en bas, sous questions,
   objections et visite (`PanneauScriptAppel.jsx`).
2. La file est le 4e bloc du cockpit, sous le contrôle, les insights et la chaîne (`CrmCockpit.jsx`).
3. Deux écrans pour la même file, avec des filtres différents : type de geste au cockpit, statut au Suivi.
4. Une ligne peut montrer jusqu'à sept boutons plus « Arrêter la cadence » **sous chaque ligne** de la file.
5. Le panneau « Fait » est long (réponse, confirmation, rappel, motifs, note, puis Confirmer), sans déplacement du focus
   ni raccourci clavier : tout au clic, 30 à 60 fois.
6. Seule la note survit à une fermeture : la réponse choisie et la date de rappel sont perdues.
7. Chaque réponse du script écrit la fiche et affiche un toast : un appel complet en produit une série.
8. « Annuler » de la file ne vit que le temps de la page ; après rechargement il faut passer par le Suivi ou la fiche.
9. Au Suivi, `today` est figé à l'ouverture (`useMemo(() => todayCasa(), [])`) : une page restée ouverte la nuit garde la
   veille.
10. Au Suivi, les dates sont sans année et « Aujourd'hui + retard » remonte à 62 jours en une seule liste.
11. « Aucune touche sur cette période. » s'affiche aussi quand un filtre coché cache tout.
12. Erreur de chargement sans « Réessayer » au Suivi, à la file, à la vue d'équipe et aux KPI ; à l'inverse la chaîne, la
    liste froide et les cadences échues disparaissent sans rien dire.
13. La phrase repliée du contrôle ne dit pas les veilles échues.
14. Changer la langue d'un message depuis le Suivi, la frise ou le chat ne recharge pas la ligne (seule la file passe
    `onLangueEnregistree`).
15. Depuis la fiche, l'appel se fait dans un dialogue étroit (`max-w-lg`) qui empile ligne, script et questions.
16. Sans étape ouverte, le script se lit mais l'issue se note ailleurs (« Journaliser » ou relancer la cadence).
17. Dans « Planifier la visite », le « Type de visite » choisi n'est pas enregistré.
18. Le menu « Cockpit d'équipe » est proposé à qui n'y a pas droit.
19. La carte du chat ne verrouille pas « Fait » comme les autres écrans (à confirmer, voir 2).
20. La date de report s'ouvre à 09:00 par défaut, quelle que soit l'heure habituelle du client.
