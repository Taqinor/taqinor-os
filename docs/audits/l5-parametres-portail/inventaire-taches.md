# Inventaire — module « Tâches et agenda » (01/01/2027)

Lecture du code seulement. Rien n'a été joué à l'écran, aucun test n'a été lancé.

Repères : `F/` = `frontend/src/features/taches/` · `P/` = `frontend/src/pages/taches/` · `B/` = `backend/django_core/apps/taches/`.

## Écrans

Accès : droit `taches_voir` (`F/module.config.jsx::GARDE`). Navigation : 4 onglets (Aujourd'hui, À trier, Projets, Agenda). Les autres écrans passent par le menu ⋯.

Colonne « États » : V = vide, C = chargement, E = erreur. « — » = rien vu dans le fichier (le repli commun `F/ecrans/Frontiere.jsx` affiche un squelette pendant le chargement du code).
Colonne « Tél. » : tous les écrans passent par `F/coquille/CoquilleTaches.jsx` et les feuilles de `frontend/src/styles/taches/` (vu dans le code, pas à l'écran).

### Écrans avec une route

| Écran | Route | Fichier | Ce qu'on peut faire | États | Tél. | Test |
|---|---|---|---|---|---|---|
| Redirection | `/taches` | `F/module.config.jsx::AllerAAujourdhui` | va à Aujourd'hui | sans objet | sans objet | `F/routes.test.jsx` |
| Aujourd'hui | `/taches/aujourdhui` | `P/Aujourdhui.jsx` | cocher, reporter, ★, garder la journée proposée, cartes du moment, activités ERP, bilan, alléger | V (`EtatVide`), C (`Squelette`), E (« Pas à jour · Réessayer »), hors ligne | oui (FAB, balayage, appui long) | oui |
| À trier | `/taches/a-trier` | `P/ATrier.jsx` | Aujourd'hui, Demain, Projet, Plus tard, supprimer, trier une par une, suggestions ERP, convertir des activités | V (« Rien à trier »), C, E | oui (FAB) | oui |
| Projets | `/taches/projets` | `P/Projets.jsx` + `F/projets/ListeProjets.jsx` | liste par priorité, nouveau projet, réordonner | V (« Aucun projet »), C, E | oui (liste puis projet sous 1024 px) | oui |
| Projet | `/taches/projets/:id` | `P/Projet.jsx` | Liste, Tableau, Chronologie ; renommer, couleur, échéance, décaler, terminer, supprimer, modèle | V, C, E | oui | oui |
| Archive | `/taches/projets/archive` | `P/ProjetsArchive.jsx` | chercher, rouvrir | V, C, E | coquille seule | cité dans `F/projets/Dialogues.test.jsx` |
| Modèles | `/taches/projets/modeles` | `P/ProjetsModeles.jsx` | utiliser (avec aperçu), renommer, supprimer | V, C, E | coquille seule | `F/projets/Modeles.test.jsx` |
| Agenda | `/taches/agenda` | `P/Agenda.jsx` | Jour, Semaine, Mois, À venir ; cocher, placer à une heure, Planifier ma semaine, rendez-vous externes en lecture | V (« Rien ce jour-là »), C, E | oui | oui |
| Revue de la semaine | `/taches/revue` | `P/Revue.jsx` | une carte par projet : prochaine action, intention, continuer, pause, terminer | V (« Aucun projet actif »), C, E | coquille seule | oui |
| Mon rythme | `/taches/rythme` | `P/Rythme.jsx` | objectif, 3 modes, constats, Mes jours | V, C, E (Réessayer) | coquille seule | oui |
| Recherche | `/taches/recherche` | `P/Recherche.jsx` | mots, filtres, vues enregistrées, cocher | V (« Rien pour… »), E ; C non vu | oui | oui |
| Supprimées | `/taches/supprimees` | `P/Supprimees.jsx` | restaurer (30 j), annuler un geste (7 j) | V, C, E | coquille seule | oui |
| Réglages | `/taches/reglages/:rubrique?` | `P/Reglages.jsx` | rubriques notifications, iphone, vie-privee, suggestions, donnees, avance | E (Réessayer) ; C non vu | oui (sous-page sous 768 px) | oui |

### Panneaux, feuilles et dialogues

| Nom | Fichier | Ce qu'on peut faire | États | Tél. | Test |
|---|---|---|---|---|---|
| Feuille de saisie | `F/saisie/FeuilleSaisie.jsx` | écrire une phrase, puces comprises, `#projet`, coller une liste, brouillon | V, C, E | oui (`useBureau`) | oui |
| Collage de listes | `F/saisie/ColleListes.jsx`, `F/ui/ApercuListe.jsx` | aperçu, projet par groupe | V, E | oui | aperçu seul |
| Fiche d'une tâche | `F/fiche/Fiche.jsx` | titre, Quand, Échéance, projet, priorité, ★, notes, points, Fait, supprimer | V, C, E | oui (feuille en bas) | oui |
| Fiche « Plus » | `F/fiche/FichePlus.jsx` | répéter, rappel, durée, étiquettes, en attente de | C, E | oui | oui |
| Actions d'une ligne | `F/ui/ActionsLigne.jsx`, `F/ui/LigneTache.jsx` | reporter, choisir un jour, plus tard, projet, « En attente de… », priorité, ★, supprimer | E | oui (appui long, balayage) | `LigneTache.test.jsx` |
| Bilan du soir | `F/aujourdhui/FeuilleBilan.jsx` | décider des restes, réflexion | C, E | feuille commune | oui |
| Alléger ma journée | `F/aujourdhui/FeuilleAlleger.jsx` | cocher ce qu'on garde | — | feuille commune | oui |
| Menu de la journée | `F/aujourdhui/MenuJournee.jsx` | accès alléger, bilan et autres | V, E | oui | non |
| Proposé pour aujourd'hui | `F/aujourdhui/Propose.jsx` | garder, écarter | V, C | coquille | oui |
| Activités ERP | `F/aujourdhui/LignesErp.jsx` | voir et cocher | V, C, E | oui | oui |
| Agenda du jour (bureau) | `F/aujourdhui/ColonneBureau.jsx` | glisser une tâche sur une heure | E | bureau seulement | oui |
| Trier une par une | `F/atrier/TrierUneParUne.jsx` | trier tâche par tâche | V | coquille | non |
| Suggéré par l'ERP | `F/atrier/Suggestions.jsx` | Ajouter, Pas utile | E | coquille | oui |
| Planifier ma semaine | `F/agenda/PlanifierSemaine.jsx` | toucher une tâche puis un jour | — | oui | oui |
| Vue Mois | `F/agenda/VueMois.jsx` | lire le mois | — | oui | non |
| Dialogues de projet | `F/projets/Dialogues.jsx` | couleur, décaler, échéance, modèle, supprimer, terminer, renommer, utiliser | E | oui | oui |
| Planifier le projet | `F/projets/PlanifierProjet.jsx` | « fini quand », échéance, priorité, premières actions | V, E | oui | oui |
| Mes jours | `F/rythme/MesJours.jsx` | jours travaillés, courts, congés | E | coquille | non |
| Notifications | `F/reglages/Notifications.jsx` | heures des messages, réglages société | V, E | coquille | oui |
| Mon iPhone | `F/iphone/MonIphone.jsx` | icône, notifications, jetons, calendrier, Siri, tuile | E | oui | oui |
| Rubriques, Vie privée | `F/reglages/Rubriques.jsx`, `ViePrivee.jsx` | suggestions, données, tout effacer, agendas externes | C, E | oui | non (hors `Reglages.test.jsx`, non lu) |
| Hors de Tâches : bouton ✓+ | `F/presence/BoutonTachesIci.jsx`, `TachesPresence.jsx` (`Header.jsx`, `Layout.jsx`) | tâches liées à la fiche ouverte, en créer une | V, E | oui | oui |
| Hors de Tâches : carte du cockpit | `F/presence/CarteMesTaches.jsx` (`pages/Dashboard.jsx`) | voir les tâches du jour | V | coquille | oui |
| Hors de Tâches : cartes du Copilote | `F/cartes/CartesTaches.jsx` | réponses et écritures à valider | V, E | panneau ERP | oui |

## Serveur

### Modèles (21)

| Modèle | Fichier | Rôle |
|---|---|---|
| `Tache` | `B/models/taches.py` | la tâche (corbeille, verrou de version) |
| `RegleRecurrence` | idem | répétition |
| `Etiquette`, `EtiquetteTache` | idem | étiquettes |
| `ElementChecklist` | idem | points d'une tâche |
| `Rappel` | idem | rappel jour + heure |
| `VueEnregistree` | idem | recherche enregistrée |
| `Projet` | `B/models/projets.py` | projet (corbeille, verrou) |
| `Section` | idem | étapes d'un projet |
| `ModeleProjet` | idem | modèle de projet |
| `RevueProjet` | idem | décision de revue par semaine |
| `PlanJour`, `LignePlanJour` | `B/models/journee.py` | journée gardée |
| `ReglagesRythme` | `B/models/rythme.py` | objectif, mode |
| `Preference` | idem | heures, jours, congés |
| `IncitationCoach` | idem | cartes et messages envoyés |
| `JetonAcces` | `B/models/presence.py` | jetons (calendrier, tuile, capture) |
| `ReglagesSociete` | idem | coupe-circuit des envois |
| `SuggestionTache` | `B/models/erp.py` | proposition venue de l'ERP |
| `GesteAnnulable` | `B/models/gestes.py` | « Annuler » |
| `AgendaExterne` | `B/models/agenda.py` | agenda .ics abonné |

### Routes (`/taches/…`, `B/urls.py`) : 86 chemins, 106 couples méthode × chemin

| Chemin | Méthodes | Vue |
|---|---|---|
| `aujourdhui/` | GET | `journee.AujourdhuiVue` |
| `aujourdhui/ailleurs/` | GET | `erp.AilleursVue` |
| `badge/` | GET | `journee.BadgeVue` |
| `vu/` | POST | `journee.VuVue` |
| `journee/proposition/` | GET | `journee.PropositionJourneeVue` |
| `journee/priorites/` | GET | `journee.PrioritesVue` |
| `journee/point/` | GET | `journee.PointVue` |
| `journee/planifier/` | POST | `journee.PlanifierJourneeVue` |
| `journee/essentiel/` | POST | `journee.EssentielVue` |
| `journee/alleger/` | POST | `journee.AllegerVue` |
| `journee/cloture/` | GET | `journee.ClotureVue` |
| `journee/cloturer/` | POST | `journee.CloturerVue` |
| `agenda/` | GET | `agenda.AgendaVue` |
| `recherche/` | GET | `taches.RechercheVue` |
| `saisie-rapide/` | POST | `saisie.SaisieRapideVue` |
| `capture/` | POST | `saisie.CaptureVue` |
| `taches/` | GET, POST | `taches.TachesVue` |
| `taches/lot/` | POST | `taches.LotVue` |
| `taches/lier-activite/` | POST | `erp.LierActiviteVue` |
| `taches/{id}/` | GET, PATCH, DELETE | `taches.TacheVue` |
| `taches/{id}/planifier/` | POST | `taches.TachePlanifierVue` |
| `taches/{id}/terminer/` | POST | `taches.TacheTerminerVue` |
| `taches/{id}/rouvrir/` | POST | `taches.TacheRouvrirVue` |
| `taches/{id}/trancher/` | POST | `taches.TacheTrancherVue` |
| `taches/{id}/sauter/` | POST | `taches.TacheSauterVue` |
| `taches/{id}/attendre/` | POST | `taches.TacheAttendreVue` |
| `taches/{id}/recu/` | POST | `taches.TacheRecuVue` |
| `taches/{id}/reordonner/` | POST | `taches.TacheReordonnerVue` |
| `taches/{id}/restaurer/` | POST | `taches.TacheRestaurerVue` |
| `taches/{id}/rappels/` | POST | `taches.TacheRappelsVue` |
| `taches/{id}/changement/apercu/` | POST | `taches.TacheChangementApercuVue` |
| `convertir-activite/` | POST | `erp.ConvertirActiviteVue` |
| `rappels/{id}/` | DELETE | `taches.RappelVue` |
| `rappels/{id}/repeter/` | POST | `taches.RappelRepeterVue` |
| `recurrences/{id}/` | PATCH | `taches.RecurrenceVue` |
| `checklist/` | POST | `taches.ChecklistVue` |
| `checklist/{id}/` | PATCH, DELETE | `taches.ElementChecklistVue` |
| `checklist/{id}/reordonner/` | POST | `taches.ElementChecklistReordonnerVue` |
| `etiquettes/` | GET, POST | `taches.EtiquettesVue` |
| `etiquettes/{id}/` | PATCH, DELETE | `taches.EtiquetteVue` |
| `vues/` | GET, POST | `taches.VuesVue` |
| `vues/{id}/` | PATCH, DELETE | `taches.VueEnregistreeVue` |
| `supprimees/` | GET | `taches.SupprimeesVue` |
| `gestes/` | GET | `taches.GestesVue` |
| `gestes/{id}/annuler/` | POST | `taches.GesteAnnulerVue` |
| `suggestions/` | GET | `erp.SuggestionsVue` |
| `suggestions/{id}/accepter/` | POST | `erp.SuggestionAccepterVue` |
| `suggestions/{id}/refuser/` | POST | `erp.SuggestionRefuserVue` |
| `projets/` | GET, POST | `projets.ProjetsVue` |
| `projets/trier-par-priorite/` | POST | `projets.TrierParPrioriteVue` |
| `projets/{id}/` | GET, PATCH, DELETE | `projets.ProjetVue` |
| `projets/{id}/reordonner/` | POST | `projets.ProjetReordonnerVue` |
| `projets/{id}/vue/` | GET | `projets.ProjetAffichageVue` |
| `projets/{id}/planification/apercu/` | POST | `projets.PlanificationApercuVue` |
| `projets/{id}/planification/` | POST | `projets.PlanificationVue` |
| `projets/{id}/decaler/` | POST | `projets.DecalerVue` |
| `projets/{id}/terminer/` | POST | `projets.ProjetTerminerVue` |
| `projets/{id}/rouvrir/` | POST | `projets.ProjetRouvrirVue` |
| `projets/{id}/restaurer/` | POST | `projets.ProjetRestaurerVue` |
| `projets/{id}/dupliquer/` | POST | `projets.DupliquerVue` |
| `projets/{id}/enregistrer-modele/` | POST | `projets.EnregistrerModeleVue` |
| `sections/` | POST | `projets.SectionsVue` |
| `sections/{id}/` | PATCH, DELETE | `projets.SectionVue` |
| `sections/{id}/reordonner/` | POST | `projets.SectionReordonnerVue` |
| `modeles/` | GET | `projets.ModelesVue` |
| `modeles/{id}/` | GET, PATCH, DELETE | `projets.ModeleVue` |
| `modeles/{id}/instancier/` | POST | `projets.ModeleInstancierVue` |
| `revue/projets/` | GET | `projets.RevueProjetsVue` |
| `revue/projets/{projet_id}/` | PUT | `projets.RevueDecisionVue` |
| `rythme/` | GET, POST | `rythme.RythmeVue` |
| `rythme/propositions/{id}/repondre/` | POST | `rythme.RepondrePropositionVue` |
| `preferences/` | POST | `rythme.PreferencesVue` |
| `preferences/{cle}/` | DELETE | `rythme.PreferenceVue` |
| `coach/entete/` | GET | `rythme.CoachEnteteVue` |
| `reglages/` | GET, PATCH | `reglages.ReglagesVue` |
| `reglages-societe/` | GET, PATCH | `reglages.ReglagesSocieteVue` |
| `jetons/` | GET, POST | `presence.JetonsVue` |
| `jetons/{id}/revoquer/` | POST | `presence.JetonRevoquerVue` |
| `mon-iphone/test-notification/` | POST | `presence.TestNotificationVue` |
| `tuile/` | GET | `presence.TuileVue` |
| `flux/{jeton}.ics` | GET | `presence.FluxVue` |
| `mes-donnees/` | GET | `donnees.MesDonneesVue` |
| `tout-effacer/` | POST | `donnees.ToutEffacerVue` |
| `agendas-externes/` | GET, POST | `agenda_externe.AgendasExternesVue` |
| `agendas-externes/{id}/` | PATCH, DELETE | `agenda_externe.AgendaExterneVue` |
| `agendas-externes/{id}/rafraichir/` | POST | `agenda_externe.AgendaExterneRafraichirVue` |

### Tâches planifiées

| Nom | Quand | Ce que ça fait |
|---|---|---|
| `taches.nocturne` (`B/sweeps.py`) | 03:00 Casablanca (`erp_agentique/celery.py`, `taches-nocturne`) | clôt la veille, rythme, revérifie les liens ERP, purge (`B/nocturne.py::ETAPES`) |
| `taches.balayer` | chaque minute (`taches-balayer`) | seul envoi : rappels et sollicitations (`B/balayage.py::executer`) |

Abonnés d'événements (`B/receivers.py`) : lead effacé, devis accepté, acceptation annulée, chantier réceptionné, chantier annulé, visite validée.

## Ce qui a un rythme

À rejouer dans la « semaine simulée ».

| Sujet | Règle | Où |
|---|---|---|
| Rappel posé | part à la minute demandée ; en retard de plus de 2 h : « manqué », jamais envoyé | `B/balayage.py::_rappels_dus`, `RETARD_MANQUE` |
| Répéter un rappel | +10 min, +1 h ou jour et heure | `B/services/rappels.py::repeter_rappel` |
| Rappel ancré | suit le jour prévu ou l'échéance | `rappels.py::recalculer_ancres` |
| Plan du matin | 08:30 par défaut, si journée non gardée | `B/moteur/sollicitations.py::HEURE_MATIN_DEFAUT`, `_condition_d_envoi` |
| Relance | 15:00, au plus une | `sollicitations.py::choisir_relance` |
| Bilan du soir | 18:00 | `sollicitations.py::HEURE_SOIR_DEFAUT` |
| Limites | rien après 20:00, 3 messages/jour, tick de 15 min, pause après 14 ignorés | `sollicitations.py::PLAFOND_PAR_JOUR`, `LARGEUR_TICK`, `IGNOREES_AVANT_PAUSE` |
| Revue | dernier jour travaillé (ou jour choisi) | `sollicitations.py::_est_jour_de_revue` |
| Fenêtre des messages | celle de la société, fermée un jour non ouvré | `B/balayage.py::fenetre_messages` |
| Récurrence | quotidien, jours ouvrés, hebdo, mensuel, annuel, « après fait » | `B/moteur/recurrence.py::prochaine_occurrence` |
| Dates écrites | « demain », « avant vendredi » (= échéance), « ce soir » | `B/saisie/grammaire.py::composer_echeances`, `analyseur.py` |
| Échéance dépassée | texte et ton d'alerte | `F/lib/textes.js::echeanceTexte` |
| Classement du jour | ce qui presse, à revoir, reportée 3 fois | `B/moteur/classement.py::bande`, `reportee_3_fois` |
| Bilan possible | jour même, ou la veille jusqu'à midi | `B/services/journee.py::_possible_jusqua` |
| Carte du soir | à partir de l'heure du bilan | `journee.py::_soir` |
| Clôture de la veille | la nuit | `journee.py::clore_jour_precedent` |
| Retour d'absence ou de congé | une carte | `journee.py::_est_un_retour`, `B/moteur/rythme.py::retour_absence` |
| Rythme et objectif | blocs de jours travaillés, constats, dérive | `moteur/rythme.py::evaluer_bloc`, `derive_tenir`, `constats` |
| Projet à l'arrêt, échéance menacée | calcul au jour J | `B/moteur/sante.py::a_l_arret`, `echeance_menacee`, `burnup` |
| Vues Jour, Semaine, Mois, À venir | jour courant | `P/Agenda.jsx`, `B/views/agenda.py` |
| Semaine à planifier | à partir du jeudi 15 h : la suivante | `P/Agenda.jsx::jourDePlanification`, `HEURE_BASCULE_PLAN` ; `P/Revue.jsx::routePlanifierDepuisRevue` |
| Décaler un projet | dates déplacées sur des jours ouvrés | `B/moteur/decalage.py::decaler` |
| Purges | plans 400 j, lignes et cartes 90 j, rappels et suggestions 30 j, corbeille 30 j, gestes 7 j | `B/services/purge.py::purger` |
| Annuler un geste | 7 jours | `B/services/gestes.py::DUREE_ANNULABLE` |
| « Aujourd'hui » côté écran | date de l'appareil ; relecture au retour au premier plan (Aujourd'hui, pastille) | `F/lib/textes.js::aujourdhuiIso`, `P/Aujourdhui.jsx`, `F/useBadgeTaches.js` |
| Agendas externes | événements gardés en cache, jamais en base | `B/agenda_externe.py` (rythme de rafraîchissement non vérifié) |

## Tâches ouvertes et décisions

`docs/plans/PLAN_TACHES.md` : 200 lignes `- [x]` ; 44 lignes `- [ ]`, dont 1 exemple de format (ligne 69) et **43 tâches ouvertes** (audit ATCH du 05/12/2026, sondes dans `docs/audits/sondes/ATCH/`).

| Id | En une ligne |
|---|---|
| ATCH1 | montrer chaque geste hors ligne refusé, avec motif et « Abandonner » |
| ATCH2 | `planifier/` sans doublon au rejeu (`Idempotency-Key`) |
| ATCH3 | rejouer la file hors ligne une opération à la fois |
| ATCH4 | fondre deux reports hors ligne d'une même tâche |
| ATCH5 | « Tout effacer » vide aussi l'appareil |
| ATCH6 | ne pas rejouer un geste d'une société dans une autre |
| ATCH7 | caches hors ligne rangés par société |
| ATCH8 | dire au montage qu'une action d'un autre compte est retirée |
| ATCH9 | garder un conflit de version après rechargement |
| ATCH10 | phrase hors ligne déjà créée = envoyée |
| ATCH11 | oublier pastille et file à la déconnexion |
| ATCH12 | « aujourd'hui » au jour de Casablanca |
| ATCH13 | écrans Projets : suivre minuit et le retour au premier plan |
| ATCH14 | une relecture ancienne n'écrase pas un geste |
| ATCH15 | une seule création de jeton à la fois |
| ATCH16 | « Tout effacer » vide le cache des agendas externes |
| ATCH17 | restaurer repose les rappels annulés |
| ATCH18 | refuser un rappel dans le passé |
| ATCH19 | dire le rappel ancré poussé dans le passé |
| ATCH30 | « mardi 15 décembre » : la date complète gagne |
| ATCH31 | « le 1er de chaque mois » |
| ATCH32 | « tous les N jours ouvrés » respecte N |
| ATCH33 | retirer horodatage et auteur d'une ligne WhatsApp collée |
| ATCH34 | « 8h du soir » = 20:00 |
| ATCH35 | la date dite avec une récurrence est le départ |
| ATCH36 | « ce soir à 1h » = la nuit qui suit |
| ATCH37 | texte collé en Unicode décomposé |
| ATCH38 | plafond de 10 nouveaux projets par envoi |
| ATCH39 | doublon de collage jugé sur titre et projet |
| ATCH40 | tiret sous tiret = tâche sœur en mode plan |
| ATCH41 | « à minuit » = 00:00 |
| ATCH42 | décalage en arrière : jour ouvré précédent |
| ATCH61 | rappels d'une tâche supprimée jamais envoyés |
| ATCH62 | effacement d'un client : vider les libellés liés à ses devis |
| ATCH63 | Ramadan : ramener les messages dans la fenêtre |
| ATCH64 | jetons refusés après changement de mot de passe |
| ATCH65 | même verdict de lien ERP à la fiche et la nuit |
| ATCH66 | la nuit n'écrase pas un lien « effacé » |
| ATCH67 | Annuler ne ressuscite pas un lead effacé |
| ATCH68 | revérifier les liens des tâches faites aussi |
| ATCH69 | activité réassignée : comptée chez celui qui la clôt |
| ATCH70 | société et rôle lus sur la ligne dans la nuit |
| ATCH71 | stabiliser un test e2e instable (`taches-journee.spec.js`) |

Décisions du fondateur (`docs/claude-memory/taches-decisions-fondateur.md`) :

- **D-TCH-1** : espace privé par utilisateur ; ni délégation ni projet partagé.
- **D-TCH-2** : iPhone complet (icône, pastille, notifications, calendrier, Siri, tuile Scriptable).
- **D-TCH-3** : plan du matin, bilan du soir, au plus une relance ; réglable.
- **D-TCH-4** : démarrage par listes collées ou dictées, rangement proposé puis validé ; pas d'import Odoo.
- **D-TCH-5** : la meilleure agenda possible et simple ; chaque fonction est Essentiel, Avancé (replié) ou Écarté avec raison.

Les choix C-1 à C-24 (`docs/taches/README.md`) ont été pris sans lui et restent réversibles. Restent ses gestes (section GATED) : essai réel sur iPhone, clés et `.env` de production, ouverture aux autres rôles, relances affichées en double.

## Ce qui est déjà figé par des tests

**Contrats** (`B/contract_samples/`, 62 fichiers JSON) : la forme des réponses. Ils ne figent pas les valeurs calculées.

**Serveur** (`B/tests/`, environ 46 fichiers, avec `donnees/agenda.ics` et `liste30.txt`) : moteurs, API, balayage, nuit, rappels, récurrence, confidentialité. Contenu non lu : les noms seuls sont vus.

**Écran** : tests Vitest à côté des fichiers (voir tableaux).

**Bout en bout** (`frontend/e2e/`) :

| Fichier | Fige | Joué |
|---|---|---|
| `taches-journee.spec.js` | garder la journée, 3 ★ au plus, cocher et Annuler, reporter, alléger, largeur 480 px | CI de PR |
| `taches-saisie.spec.js` | puces, `#projet`, collages (4 projets, 12 tâches), brouillon, À trier, conflit, pied des feuilles à 390 px | CI de PR |
| `taches-projets.spec.js` | créer un projet, revue, 4 tâches à une heure, vie privée, export, « EFFACER » | CI de PR |
| `taches-a11y.spec.js` | enveloppe à 390 et 1440 px, cibles 44 px, accessibilité | CI de PR |
| `taches-agenda.spec.js` | géométrie de l'Agenda (colonnes, rangées), glisser | pas dans la liste de `ci.yml` ; nocturne `release-verify.yml` |
| `taches-bureau.spec.js` | 3 colonnes, fiche en panneau, glisser sur 10:00 | idem |
| `acceptation/tch.spec.js`, `tch2`, `tch3` | parcours sur scénario à horloge posée : « 4 sur 5 · essentiel 2 sur 2 », « À revoir 2 », « 3 sur 5 · 2 à faire », rappels « Encore 10 min / 1 h / Demain 9 h » | exclus des projets normaux (`playwright.config.js` `testIgnore`) ; enregistrements du 18/11 dans `docs/audits/acceptation/TCH/` |

Aides : `taches-aides.js`, `taches-acceptation*.js`.

**Non figé** : aucune image de référence visuelle (aucun snapshot Tâches) ; aucun parcours « téléphone » complet et nommé « créer avec échéance puis cocher » dans les 6 specs `taches-*` (titres lus) ; aucune semaine entière rejouée ; le vrai iPhone (notification, calendrier, Siri, tuile) jamais prouvé.

## Les 3 tâches les plus probables

Étapes **lues dans le code et le README, pas jouées à l'écran**. Départ : ERP ouvert sur « Mes applications », sur téléphone.

**1. Créer une tâche avec une échéance** — 4 gestes.
1. Toucher la tuile Tâches (arrive sur Aujourd'hui).
2. Toucher le « + » (`CoquilleTaches.jsx`, `.fab`).
3. Écrire « Appeler le fournisseur avant vendredi » (`grammaire.py::_DECLENCHEUR_ECHEANCE` : pour, avant, d'ici). « vendredi » seul = jour prévu, pas échéance.
4. Toucher « Ajouter ».

Autre voie : créer, puis toucher le titre, la puce « Échéance », un raccourci ou une date (environ 3 gestes de plus). À vérifier à l'écran : depuis Aujourd'hui la puce « aujourd'hui » est posée d'office (choix C-1) en plus de l'échéance.

**2. Voir l'agenda du jour et cocher** — 2 à 3 gestes.
- Depuis Aujourd'hui : tuile Tâches, puis le rond de la ligne (2 gestes). Ou balayer à droite. « Annuler » est proposé.
- Par l'onglet Agenda : tuile, onglet « Agenda », rond du bloc (3 gestes).

**3. Passer une tâche à un collègue** — **impossible dans le module** (D-TCH-1). Aucun champ de responsable dans `F/` ni `P/`.
- Le plus proche : appui long sur la ligne, « En attente de… », écrire le nom, valider (`ActionsLigne.jsx::attendre`). La note reste privée : le collègue ne reçoit rien.
- Vraie passation : passer par une activité de l'ERP, hors du module (parcours non lu).

## Incohérences vues

1. « Aujourd'hui » vient de la date de l'appareil (`F/lib/textes.js::aujourdhuiIso`, `getDate()`), le serveur utilise le jour de Casablanca. Toujours ainsi (ATCH12).
2. Le report d'une tâche n'envoie pas de clé anti-doublon (`frontend/src/api/tachesApi.js::planifierTache`) alors que la création en envoie une (`creerTache`). ATCH2.
3. Un rappel au passé n'est pas refusé à la création (`B/services/rappels.py::_creer` : aucun test sur maintenant). ATCH18.
4. Des routes et fonctions existent sans aucun écran qui les appelle (recherche par nom dans `frontend/src`, hors tests) : `creerSection`, `modifierSection`, `supprimerSection`, `reordonnerSection`, `modifierEtiquette`, `supprimerEtiquette`, `modifierVue`, `supprimerVue`, `reordonnerPoint`, `apercuChangement`, `lireEnteteCoach` (`tachesApi.js`). Conséquence probable : on ne peut pas renommer ni supprimer une étiquette ou une vue enregistrée.
5. Le message de revue de la semaine part sous le type « bilan du soir » (`B/balayage.py::EVENEMENTS`). Couper l'un couperait sans doute l'autre (effet dans `notify` non vérifié).
6. `taches-agenda.spec.js` et `taches-bureau.spec.js` ne sont pas dans la ligne Tâches de `.github/workflows/ci.yml` (seulement 4 specs).
7. Relances en double pour un commercial : notées « à trancher avant TCH168 », TCH168 est faite (Directeur et Administrateur) et le point reste ouvert avant d'autres rôles.
8. `B/contract_samples/README.md` annonce 61 contrats ; 62 fichiers JSON.

## Non lu

- Corps des écrans et des composants : seuls les en-têtes, des recherches ciblées et quelques extraits. Les colonnes « États » et « Tél. » viennent de ces recherches.
- Le contenu des tests serveur et Vitest, et le détail des assertions des specs e2e.
- `docs/taches/reference/`, `conception/`, `maquettes/` (listés seulement, en partie).
- `B/views/`, `B/serializers/`, `B/selectors/`, la plupart des `B/services/`, `agent_actions.py`, `confidentialite.py`, `auth_jeton.py`, `dsr.py`.
- Le relais du Copilote dans `backend/fastapi_ia/` et l'écran Activités (`pages/activities/`).
- Les 43 sondes ATCH : non relancées. Seuls ATCH2, 12 et 18 ont été revus dans le code ; les autres sont repris du plan.
- Aucun écran ouvert, aucun test lancé, état en production non vérifié.
