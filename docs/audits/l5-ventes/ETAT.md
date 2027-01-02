# L5 Ventes — état de la campagne (à lire EN PREMIER pour reprendre)

Dernière écriture : 01/01/2027 par la session du poste (bureau), branche `l5-ventes/lot1`.
**Prochaine action unique** : lire la CI de la PR du lot 1, puis faire critiquer par un agent neuf (opus) le diff
serveur de `replace-lines` (cas « phase du lead ») avant le merge.

## Reprendre ici

### Demande et cadre
- Demande de Reda (01/01/2027), mot pour mot : « i want you to an L5 on the module ventes, i want you to double search
  on the net on forums how to make it the best features and ease of use and beaty wise. look careffully and make my
  ventes modules the best. » Puis : ajouter SAV et Reporting, puis l'accueil et les approbations ; sessions cloud
  autorisées « as many as needed to go fast while using tokens efficiently ».
- Niveau L5 · régime EXISTANT (le module existe : 1 851 fichiers serveur, 533 fichiers d'écran, lus sur
  `origin/main@6376250dd`).
- Poste mesuré : 8 cœurs, 15 Go de disque libres (peu : lanes locales limitées), une autre pile de revue en marche
  (`chl5-*`, campagne chantiers) : aucune seconde pile lancée.
- Quota au départ : 30 % (hebdomadaire, tous modèles).

### Ce qui est fait
- Carte du module, coût des trois travaux principaux lu dans le code : `usage-ecran-par-le-code.md`.
- Usage réel en production, lecture seule, agrégats : `usage-prod.md`. Incident : une sonde tuée pour manque de mémoire
  (912 Mo sur 1 Go), conteneur resté debout, rien écrit.
- Recherche : round 1 (7 lanes) et round 2 (5 lanes), chacun contre-vérifié par un agent neuf
  (`recherche/r1/CONTRE-VERIFICATION.md`, `recherche/r2/CONTRE-VERIFICATION.md`, articles du CGI relus dans le texte :
  `recherche/r2/CONTRE-VERIFICATION-CGI.md`).
- Tri A-J des 42 tâches ouvertes : `tri.md` (16 défauts confirmés, 19 en attente de décision).
- Causes lues dans le code des lenteurs et des bruits vus en production : `causes-racines.md`.
- Synthèse, 58 exigences, 11 lots dans l'ordre : `SYNTHESE.md`.
- Lot 1 construit (trois branches assemblées dans `l5-ventes/lot1`) :
  - écran : couleurs des statuts de vente, puces commande et facture qui ouvrent le bon document, libellés sur
    téléphone, lien du cockpit vers « Action requise » ;
  - serveur : une seule note « à facturer » par acceptation, adresse e-mail du client servie et envoi désactivé sans
    adresse, acceptation saisie par l'équipe distinguée d'une signature du client ;
  - `replace-lines` ne recalcule les études que si une de leurs entrées a changé.

### Décisions de Reda (01/01/2027, outil de questions)
1. Travail du matin : le suivi client reste dans la file du CRM ; Ventes reçoit une courte page « à faire » pour
   l'argent et les devis oubliés, qui remplace le cockpit et « Action requise ».
2. Fonctions jamais utilisées (listes de prix, remises volume, commissions, notes de débit, promesses, remises
   d'encaissement, mandats…) : déplacées sous « Plus », rien de retiré.
3. Vieux brouillons : masqués de la liste par défaut après 30 jours, filtre pour les revoir, rangement par lot ;
   rien de supprimé.
4. Recherche des modules cloud : nouvelles sessions dans l'environnement « Research open web ».
Prises seules, par la recommandation (à redire à Reda, réversibles) : motif de refus facultatif en un toucher ;
acceptation saisie par l'équipe dite comme telle, photo facultative ; CPQ et Marketing non restaurés ; domaine de
contact `.ma` ; échéancier 30/60/10 gardé et mesuré.

### Lot 9 (factures, encaissements) et relances au téléphone : branche `l5-ventes/lot9-factures` (02/01/2027)
- Les six points de la critique (`lot6-9/CRITIQUE.md`) sont corrigés. Filtres d'adresse de la liste des factures :
  `?vue=en_retard&etat=a_relancer` (exactement les factures en retard que compte « À faire »), `?facture=<id>` (ouvre
  la fiche), `?vue=en_retard` (onglet entier, factures contestées ou exclues comprises).
- Les 27 tests serveur en échec sur la machine de la session (1 855 joués, sans MinIO ni stockage de fichiers) : LES MÊMES
  27 échouent sur le code d'avant le lot (c9dea308c), liste comparée test par test. Le lot n'en est pas la cause.
  Rejoués après la fusion de `main` (1 856 tests) : les mêmes 27, plus 3 erreurs de PostgreSQL
  (« out of shared memory », quatre processus en parallèle) ; ces trois classes, rejouées seules, passent (7 tests).
- Relances à 390 px : les colonnes portaient leur `data-label`, mais le tableau partagé (`pages/reporting/Table.jsx`) a la
  classe `report-table` et le pliage en cartes du téléphone ne visait que `.data-table`. La classe `cartes-telephone`
  le demande maintenant ; le bureau garde son habillage. Âge, nombre de relances et mode restent masqués au téléphone
  (`m-hide`, choix déjà écrit dans la page, sans effet jusque-là).
- Adresse e-mail du client sur les factures (quatre endroits), correctif et test prêts à poser après le merge du lot 7, et état
  des specs de parcours : `lot9/ETAT.md`.

### Ce qui attend
- Lot 1 : CI, critique du diff serveur, puis merge par la file. Pas de deploy (geste de Reda).
- Non fait du lot 1 : le filtre `?client=` de la liste des devis demande un paramètre côté serveur
  (`views/devis.py`, même motif que `lead`).
- Risque connu de `replace-lines` : la phase du lead (`raccordement`) n'est pas dans l'empreinte du dimensionnement
  (`domain/entrees.py::empreinte_entrees`) ; un changement de phase suivi d'un enregistrement sans changement ne
  recalcule plus. Le chemin PATCH avait déjà ce trou. À fermer avant le merge ou à retirer du lot.
- 16 défauts confirmés du tri (dont 6 sur des chiffres vus par le client) : session cloud proposée, pas encore lancée.
- Axe beauté : aucun écran de référence n'a encore été REGARDÉ ; 11 références à capturer (liste dans `SYNTHESE.md`).
- Preuve à l'écran du lot 1 : pas encore jouée (ERP d'essai du serveur, `scripts/erp-essai/`).
- Pour le comptable : TVA 10 % ou 20 % sur une installation complète à prix global (l'article 99 du CGI ne cite que
  les panneaux et les chauffe-eau solaires) ; amende de 6 % sur les espèces à partir de 20 000 DH, qui vaut aussi pour
  un particulier (article 193) ; retenue de TVA sur les prestations (article 117-V).
- Reda : cliquer la carte « L5 Ventes — fix the 16 confirmed defects » ; le deploy après chaque merge.

### Autres modules de la campagne (sessions cloud)
- SAV `l5-sav/campagne`, Reporting `l5-reporting/campagne`, accueil et approbations `l5-accueil/campagne` : inventaire
  et tri poussés ; leur recherche n'est faite que d'extraits (l'environnement cloud « Default » ne lit pas les pages).
  Les claims de plan sont prises par le poste (le cloud ne peut pas).
- Trouvé par l'inventaire de l'accueil, lu dans le code, pas rejoué : le cache des badges n'est pas vidé à la
  déconnexion (60 s pendant lesquelles un autre utilisateur du même onglet peut voir les chiffres du précédent).

### Non couvert
- Routes de production avant le 27/12 (journal du proxy recréé) ; envoi réel des WhatsApp ; motifs de refus ; montants.
- Aucune voix d'installateur solaire ni d'utilisateur marocain trouvée.
- Temps de production non remesurés après le lot 1 (il faut le deploy).
