# Rapport : `l5-pp/taches-lot1` (Tâches, lot 1 « Confiance »)

Base `0bf8ae9939` (main). **32 lignes faites sur 37**, 5 non faites (dites plus bas). Aucune migration, aucune PR, plan non coché.

| Tâche | SHA | Ce que le test (vu rouge d'abord) prouve |
|---|---|---|
| ATCH64, 2, 9 | `a1fd283d1c` `c40ef80b6f` `cefd8ae0fd` | jeton d'avant le changement de mot de passe refusé ; report rejouable ; conflit gardé au rechargement |
| ATCH3, 1, 5, 4 | `934cb67e87` `2adc67dd8e` `e997b015be` `5a7f88af85` `888b2128fd` | rejeu une op à la fois ; refus dit avec motif ; appareil vidé ; deux reports fondus en un |
| ATCH6, 7, 8 | `2f059abe34` `b822e8fe78` `34a339f58b` | rien de mêlé entre deux sociétés ; op d'un autre compte dite au montage |
| ATCH16, 12, 17, 10, 11 | `46b84da5e0` `2195b206de` `da9e4609dc` `bb6611ff54` `d009ce5fe8` | agendas externes effacés ; jour de Casablanca ; rappels reposés ; phrase déjà créée ; déconnexion propre |
| ATCH18, 61, 14, 63 | `2ed17a6720` `b2c060abdc` `349824f083` `6dc6c35714` | rappel passé refusé (400) ; rappel d'occurrence supprimée annulé ; geste jamais écrasé ; Ramadan |
| ATCH65, 66, 67, 68 | `9e3bd7249a` `b3f82cdb7e` `da55bf4e25` `6abd7c1657` | même verdict fiche et nuit ; « effacé » jamais écrasé ; toutes les tâches liées revérifiées |
| ATCH69, 70 | `fd08ef7337` `bf2cd5cfb6` | activité réassignée comptée chez celui qui la clôt ; société et rôle de la ligne, la nuit |
| TT-73, 54 | `da6c678484` `564b0a500d` | lead à relancer montré une fois ; tâche reportée pas reproposée le jour même (son libellé : test non vu rouge) |
| TT-44, 57 | `d48dc60869` `235f90c6c2` `4f689b5c26` | « Reporter » : même jour travaillé partout (plafond de requêtes de la fiche 16 → 17) ; tuile « La semaine prochaine » |
| TT-58, 59 | `00e8c13625` `4165b3a81b` `f6cc100a76` `f39ed52e23` | coche gardée hors ligne, un seul message ; une lecture ratée dite une seule fois |
| TT-120 | `12598c3412` `4951d9487b` | `ci.yml` joue aussi Agenda et Bureau ; empreinte de CODEMAP et deux appels lisibles par les gardes |

**Sorties** : `apps.taches`, PDF compris : `Ran 1931 … OK` (base sans migrations) ; écrans `53 passed`, `1393 passed` ; eslint OK ; `lint-imports` 23 tenus, 0 rompu ;
`check_forme_code`, `check_frontend_errors` OK ; `backend-lint-fast` exit 0 ; specs Tâches au navigateur, pile locale : `93 passed` ; fusion avec main sans conflit.
Vu à l'écran (390 px) : « Reporter à lun. 4 » ; coche coupée puis partie au retour ; panne dite une fois sur chaque écran. Ce contrôle a trouvé un toast de trop, corrigé (`f39ed52e23`).
`stage-names` exit 1 : deux tests d'outils, rouges aussi sur main intact (`test_feuille_neuve_jugee_…`, `test_message_suit_le_journal_du_serveur`).

**Pas lancé** : CI GitHub, tests `slow`, vrai iPhone, vraies migrations jusqu'au bout.

**Non faites** : ATCH62 attend ATCH60 (Ventes, `devis_ids_des_sujets`, encore ouvert sur main). TT-74 et TT-93 attendent le fondateur. TT-84 et TT-85 sont des chapeaux :
TT-84 peut se fermer (ATCH1 à 11 faites) ; TT-85 après un contrôle du calendrier abonné, non fait ici.

**Revue en direct de la PR 3** : C6 fait (`19984cc1c9`, rejoué à 390 px : 1 résultat, 0 après « Supprimer », 1 après « Annuler »). Constat 12 (toasts empilés) : déjà corrigé par `f39ed52e23`.
**C4 pas fait ici** : ces champs « Jalon » sont dans Paramètres > Devis & Factures (TP-02, `DevisSection.jsx`), à donner à `l5-pp/parametres-lot1`.
**C11 pas commencé** : « tu » ou « vous » est la question 3 de `tri/taches.md` (TT-100, classe H), sans réponse dans DECISIONS.md, et A17 (`textes.md`) impose « tu ».

**Questions au fondateur**
1. TT-74, tâche née de l'ERP close quand sa fiche avance : (a) oui, migration d'un champ « Close par l'ERP », pour devis refusé, expiré, accepté et chantier annulé ; (b) non, à la main. Conseil : a.
2. TT-93, « Reporter » au téléphone : (a) suivre la maquette, bouton dans la fiche seulement (deux touchers, fait) ; (b) un bouton sur chaque ligne. Conseil : a.
3. Compte attaché à A qui travaille dans B : recevoir les suggestions ERP de B ? (a) oui ; (b) non, comme aujourd'hui. Conseil : a.
4. C11, Tâches dit « tu », le reste de l'ERP « vous » : (a) « vous » dans Tâches et le Copilote ; (b) « vous » dans Tâches seulement ; (c) garder « tu ». Conseil : a.
**Vu, pas touché** : changer de mot de passe coupe tous les liens Tâches (à dire à l'écran) ; `recover_owner` ne pose pas `password_changed_at` ; `views/projets.py` : clés d'idempotence sans l'id du projet.
`clore_jour_precedent` et `etapes_nocturnes` lisent encore la société d'attache ; reporter quand le réseau tombe en plein geste n'est pas mis en file ; « Annuler » peut reposer un rappel passé.
La Revue n'a pas de « Réessayer » ; `FichePlus` (recherche) dit deux fois une panne ; « Ma file » montre sans doute encore le lead en double (lu, pas joué).
