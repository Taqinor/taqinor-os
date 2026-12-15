# Relecture adverse — cloud/serveur-niveau15
Tête relue : b1bfba0fba · base : origin/dev-lot25 2909ce1b8b · 15/12/2026
« Multiple merge bases » (19b2535bc8, ab0ca317cc) : relu les 14 commits propres (`git log --reverse --no-merges`), les 3 fusions (5221ef70a0 : deux parents ancêtres de dev-lot25 ; 90b030c438 : fusion interne) et l'état final des 5 fichiers touchés.
Tâches visées : ACAL2065 (étape 1 à blanc, étape 2 montée), socle ACAL2071 ; D-ACAL-181, 185, 243, 263, 272.
## Exécuté
- `selection.py` (objets factices, sans base) : `lire_statuts` refuse en clair accepte, refuse, brouillon, signe, archive, vide, ENVOYE ; `Bilan.trier` sur 9 devis : seuls envoyé 14, expiré 8, expiré 0 sont candidats ; le signé envoyé va dans « signés » ; accepté/refusé/brouillon dans « hors statut » ; 15 et 16 dans « hors tâche ».
- `synthese.py` : `renderer.synthese_economies` sur le MÊME payload, seul `regles_pose_reelle` ajouté : `annual_after` 2355 -> 2356, `eco_mensuelles_total` 8265 -> 8264.
- `arrondi.py` : `montants.arrondi_affichage(2.675, 2)` = 2.67 avec `regles_arrondi_historique`, 2.68 sans.
- Tests Django (TestCase, base requise) NON exécutés ; mutants NON exécutés (base requise), jugés par lecture.
## Réponses (preuves par lecture)
1. Sélection : ok. Tri `Bilan.trier` + revérification SOUS VERROU dans `monter_un_devis` (select_for_update, même société, `regles_calcul__lt=15`, `statut__in`, puis `signature__isnull=False` relu), transaction par devis. `regles_calcul` NOT NULL (models.py l.226). Client qui accepte pendant : `accept_devis` verrouille aussi la ligne (cycle_vie.py l.1349) et écrit par `update_fields` (l.1505) : acceptation d'abord ⇒ devis sauté « changé entre-temps » ; montée d'abord ⇒ page ouverte refusée 409 `empreinte_perimee` (R2, conforme D-ACAL-272). Pas de champ « supprimé » ; les versions remplacées envoyées/expirées sont candidates (comme dans la liste).
2. À blanc par défaut : oui ; écrire exige `--appliquer --company --sauvegarde` (+ `--confirmer-production`) ; `--dry-run` + écriture refusé. Même code que l'écriture (`build_quote_data`, niveau posé en mémoire) mais voir B1.
3. Idempotence : second passage n'écrit rien ; ancien niveau noté AVANT ; un échec annule son seul devis, est nommé, compté, sortie non nulle. Coupure entre commit et `marquer` : `monte_le` reste vide mais le retour arrière ramène quand même (il ne lit pas `monte_le`).
4. Retour arrière : niveau + statut dans le JSON, et `old_value` dans le chatter. Étude, prix, lignes jamais écrits. Le PDF rangé (clé fixe) sera re-rendu au prochain service (`builder.cle_pdf_a_jour`) : anciens octets écrasés, mais reproduits en ramenant le niveau (test `test_monte_puis_ramene_rend_les_memes_chiffres`).
5. Effets : `update()` seul ⇒ ni signal, ni `updated_at`, ni `lock_version`, ni dates d'envoi/validité, ni statut ; un expiré reste expiré ; une ligne `DevisActivity` (aucun receveur trouvé, non lue par portail ni page publique). Aucun PDF, envoi ni relance déclenchés ; le client verra les nouveaux chiffres au prochain rendu (voulu, D-ACAL-181/263).
6. Chiffres : colonnes prix/lignes inchangées (le test compare toutes les colonnes) ; tous les niveaux < 15 sont traités. L'AFFICHAGE change aussi par les seuls drapeaux (B1).
7. Commande de gestion, pas de migration (voir B2) ; aucune requête PVGIS à l'écriture ; à blanc sans réseau par défaut.
8. Chaque statut exclu est couvert à l'écriture ; aucun golden, `contract_samples` ni liste d'exceptions touché (`git show --name-only` des 14 commits). Le filtre de statut est double (tri + verrou) : retirer l'un des deux laisse les tests verts ; aucun test ne change le statut entre le tri et le verrou.
## Bloquant
- B1 `acal_dryrun_commun.py::Bilan.comparer` / `est_drapeau_regles` (commit 42aad4f472) : un devis où seuls les drapeaux `regles_*` bougent est affiché « aucun chiffre servi ne change ». C'est faux : ces drapeaux pilotent le rendu client. Preuves : `renderer._apres_annuel` (facture « après » de la page 1 et de la page publique) change avec le seul `regles_pose_reelle` (synthese.py) ; `montants.arrondi_affichage` (argent affiché) change avec `regles_arrondi_historique` (niveaux < 6, arrondi.py) ; `validite.date_seule` (mention de validité, niveaux < 11). La liste montrée au fondateur (D-ACAL-185 « devis et chiffres qui bougent ») sous-estime donc les devis dont un chiffre client change. Le test `test_drapeaux_regles_seuls_comptes_a_part` verrouille ce libellé faux.
- B2 Conformité ACAL2065 étape 2 : le texte demande une migration à part, revertable, avec une TABLE des identifiants montés notée en base AVANT. Ici : une commande et un fichier JSON à chemin libre. Lancé dans le conteneur, ce fichier disparaît au redéploiement : il ne resterait que le `old_value` du chatter, et aucune commande ne sait le relire. Il faut un arbitrage écrit, ou au minimum un chemin persistant imposé et vérifié.
- B3 Avant lancement : la tâche ACAL2065 porte « @after: ACAL2063, ACAL2064 ». ACAL2063 n'est pas cochée (PLAN_AUDIT_MOTEUR.md l.444) et `git log --all --grep=ACAL2063` ne trouve qu'un commit de documents. Sans elle, la montée imprime le défaut de garantie d'onduleur sur plus de devis (texte de la tâche).
## Facultatif
- F1 Nombre : `--appliquer` monte TOUS les envoyés/expirés non signés < 15, pas « 104 ». Sur la copie du 15/12 (lot24/listes-a-blanc.md §3) : 56 envoyés + 105 expirés = 161 candidats, dont 104 « changent ». L'écriture n'est liée à aucune liste confirmée (`--ids` reste possible).
- F2 Le rendu à blanc ne compare que `pdf_mode=full`. Une page, page publique (`_opts_quote_data_public`) et variantes ne sont pas comparées.
- F3 Le texte du chatter montre « ACAL2065 », un code interne, au commercial.
- F4 Le retour arrière n'a pas de mode à blanc : il écrit dès qu'il est lancé.
- F5 R2 : l'empreinte de TOUS les devis change une fois au déploiement (409 unique pour une page ouverte). Le commit le dit, « à confirmer » par le fondateur.
- F6 La liste à blanc retire la référence et la société (a955c097ef), alors que le texte d'ACAL2065 les demande. D-ACAL-243 n'exclut que montants et noms.
## Non vérifié
Tests Django et mutants (pas de base) ; comptes réels de production ; présence en production de devis où seuls les drapeaux changent (B1 prouvé sur fonctions pures, pas sur données) ; acceptation interne par un commercial (sans contrôle d'empreinte) pendant la montée.
Je la lancerais : non, parce que la liste dit « aucun chiffre ne change » pour des devis dont la facture « après » ou l'arrondi affiché changent (B1), que la sauvegarde peut être perdue au redéploiement sans arbitrage du format (B2), et qu'ACAL2063 n'est pas faite (B3).
A REPRENDRE:
- B1 compter comme « changent » les devis dont un drapeau `regles_*` bouge (ou comparer les valeurs rendues), corriger le test.
- B2 migration avec table de retour en base, ou arbitrage écrit + chemin de sauvegarde persistant imposé.
- B3 faire ACAL2063 (ou lever l'ordre par décision) avant tout `--appliquer`.
