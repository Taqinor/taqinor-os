# Lot 7 — relecteur B2 — rapport

Pile `chl5` (écran 5261). Rien signé, rien envoyé, rien supprimé définitivement. Captures : `cap/` (nom sans `.png` ci-dessous).
« Lu » = texte de l'écran, mot pour mot. Les appels directs au serveur (API) sont signalés comme tels.
Captures relues à l'œil : celles marquées (vue). Les autres lignes reposent sur le texte lu dans la page et sur la réponse du serveur, enregistrés dans le `.json` du même nom.

## 1. D-CHL5-94 — corriger le client d'un chantier

| Compte | Geste | Attendu | Lu à l'écran | État après | Verdict |
|---|---|---|---|---|---|
| rev_responsable | CHT-202612-0031 (Signé), carte → « Corriger le client » → ZK Client B → « Changer le client » | aperçu, puis client changé, trace | « Les documents du chantier suivent le client. Un acte déjà signé n'est jamais réécrit. » ; aperçu « Aucun document ne change de client et rien n'est à réémettre. » ; historique « Client : ZK Client B — test (avant : ZK Stockage — test) par Responsable » | client ZK Client B ; onglet Contrats au nom de ZK Client B | PASS (p1-resp-01 à 06) |
| rev_responsable | CHT-202612-0029 (En cours), par « Tout le détail » | idem | idem (avant : ZK Tranche réglée) | client ZK Client B | PASS (p1-resp-07 à 12) |
| rev_responsable | CHT-202612-0030 (Réceptionné), carte, puis retour par « Tout le détail » | idem | idem | changé puis remis à ZK Soldé | PASS (p1-resp-13 à 18, p1c-resp-01 à 06) |
| rev_responsable | CHT-202612-0016 (Planifié, contrat émis), par « Tout le détail » | l'aperçu nomme ce qui suit et ce qui est à réémettre | « Passent sur le portail du nouveau client : Contrat d'installation CTR-202612-0016, … (traduction arabe) », « À réémettre au nom du nouveau client : Contrat d'installation CTR-202612-0016 » ; après, onglet Contrats : « Établi au nom de l'ancien client : à réémettre. Le client d'aujourd'hui le lit sur son portail ; il ne peut ni le recevoir par WhatsApp ni le signer. », « Envoyer par WhatsApp » éteint | puis remis à ZK Contrat par la carte : l'avertissement disparaît | PASS (p1-resp-19 à 24, p1c-resp-07 à 12) |
| rev_responsable, 390 | même chantier, aperçu puis Annuler | lisible, rien ne change | les deux listes, « Changer le client », « Annuler » | client inchangé | PASS (p1c-390-02, vue) |
| rev_adminventes | 4 chantiers (Signé, Planifié, En cours, Réceptionné), carte et détail | le mandat attend le geste | pas de « Corriger le client » ; détail : « Lecture seule : ces informations se modifient au bureau. » ; API 403 « Vous n'avez pas la permission d'effectuer cette action. » | inchangé | NON JOUABLE avec ce compte ; écran et serveur sont d'accord. À trancher : ce rôle doit-il l'avoir ? (p1-av) |
| rev_technicien | Riad Fassi et chantier n° 73, carte et détail | pas de geste | geste absent ; API 403 « Seul le bureau modifie la fiche du chantier. » | inchangé | PASS (p1-rev_technicien-05 à 08) |
| rev_commercial | chantier n° 122, carte et détail | pas de geste | geste absent ; API 403 « Vous voyez l'état du chantier. Le détail est suivi par le bureau. » | inchangé | PASS (p1-rev_commercial-05, 06) |
| rev_responsable | CHT-202612-0030 CLÔTURÉ, carte et détail | l'équipe est refusée en clair | le lien disparaît sans phrase ; seul texte proche : « Aucune autre étape ne vous est ouverte pour ce chantier. » ; adresse, ville, dates gardent l'air modifiable avec « Mettre à jour ». Le motif « Chantier clôturé — champ gelé, non modifiable. » n'existe que dans la réponse du serveur (400) | inchangé | **FAIL sur « en clair »** (bien refusé, raison invisible ; même constat que A-03) (p1e-rev_responsable-01 et 03, vues) |
| rev_directeur | même chantier, carte → Passer outre → Annuler | question, rien ne change | « Passer outre en tant que directeur ? Chantier clôturé — champ gelé, non modifiable. Le chantier clôturé CHT-202612-0030 sera modifié — client : ZK Soldé — test → ZK Client B — test . Le geste sera inscrit au journal d'activité. » | inchangé | PASS (p1e-dir-01 à 03) |
| rev_directeur | même chantier, par le détail, motif « Essai relecture B2 », « Passer outre » | modifié, tracé | historique « Client : ZK Soldé — test → ZK Client B — test » | client changé, toujours clôturé | PASS (p1f-dir-01 à 03) |
| rev_admin | journal | une ligne pour le vrai passe-outre, aucune pour Annuler | « Passe-outre du directeur : Modification des champs gelés du chantier clôturé CHT-202612-0030 — motif : Essai relecture B2 » | une seule ligne | PASS (jrn-p1b-01, vue) |

Déjà connu, revu : sur les chantiers sans contrat émis, le même dialogue dit « Les documents du chantier suivent le client » puis « Aucun document ne change de client ». Après enregistrement, les brouillons de l'onglet Contrats portent bien le nouveau client : c'est donc la seconde phrase qui trompe.

## 2. D-CHL5-96 — photo portée par un PV signé

| Compte | Geste | Attendu | Lu à l'écran | État après | Verdict |
|---|---|---|---|---|---|
| tous | chercher un PV signé avec photo | « Retirer » éteint avec raison ; passe-outre du Directeur | les 55 chantiers de la pile : aucun PV de réception ni de livraison signé, tous en brouillon ; trois chantiers à réserves (75, 77, 68), sans photo | — | **NON JOUABLE** : il manque un PV signé portant une photo (réception avec réserve photographiée avant signature, ou livraison / photos de chantier sous PV signé). Il faut une signature, interdite ici |
| rev_responsable, 1440 | Hôtel Al Kasbah (sans PV signé) : Ajouter une photo, puis Retirer | retirer puis restaurer marche | photo ajoutée ; **aucun bouton « Retirer »** sur la vignette, seulement le choix de phase ; API 403 « Vous n'avez pas la permission d'effectuer cette action. » | photo en place | **FAIL** (rejoué ; p2-resp-02, vue) |
| rev_responsable, 1440 | Riad Fassi : ajoute sa propre photo | idem | aucun « Retirer » | photo en place | **FAIL** (p2e-resp-03, vue) |
| rev_responsable, 390 | mêmes deux chantiers | idem | aucun « Retirer » | inchangé | **FAIL** (p2h-resp-390-01, 02) |
| rev_responsable | Corbeille → Restaurer la photo retirée par le Directeur | restaurée | « Élément restauré. », ligne « Restauré » | photo revenue sur le chantier | PASS (p2e-resp-02, vue) |
| rev_technicien, 1440 et 390 | Riad Fassi, onglet Photos | hors PV signé, constat seulement | « Ajouter » présent, aucun « Retirer » | inchangé | constat (p2e-tech-1440-02, p2e-tech-390-02, vues) |
| rev_directeur, 1440 et 390 | Hôtel Al Kasbah : Retirer, Corbeille, Restaurer | marche, sans passe-outre | « Retirer ce fichier du chantier ? Il quitte la fiche et part à la corbeille : il peut être restauré pendant 30 jours. Le fil du chantier garde qui l’a retiré et quand. » ; « Élément restauré. » ; fil : « Photo retirée du chantier : … », « Photo restaurée depuis la corbeille : … » | photo revenue | PASS (p2d-dir, p2d-390) |

Conséquence à vérifier : « Retirer » n'existe aujourd'hui que chez le Directeur et l'Administrateur. Si rien d'autre ne l'affiche sous un PV signé, ni le Responsable ni le Technicien ne pourront lire le bouton éteint et sa raison. Déduit, non vu.

## 3. D-CHL5-97 — dossier 82-21

Joué avec rev_responsable : **rev_adminventes ne peut pas changer ce statut** (détail « Lecture seule : ces informations se modifient au bureau. », pas de « Mettre à jour », p3-av-depose). NON JOUABLE avec ce compte ; il n'a fait que relire.

| Compte | Geste | Attendu | Lu à l'écran | État après | Verdict |
|---|---|---|---|---|---|
| rev_responsable | CHT-202612-0023, « à renseigner » | manque partout | fiche « à renseigner », 1 sur 4 ; réception « loi 82-21 / manque », « 0 sur 6 · 6 manquent » | — | PASS (p3-resp-90-01 à 03) |
| rev_responsable | → « À déposer », avec une référence saisie | manque encore | fiche « à déposer », 1 sur 4 ; réception « dossier à déposer / manque », 6 manquent | À déposer | PASS (p3-resp-90-02 à 04) |
| rev_responsable | → « Déposé » : pièces à fournir | fourni | la référence à la place de « manque », « 0 sur 6 · 5 manquent », lien « Renseigner le dossier… » parti | Déposé | PASS (p3-resp-90-08, vue) |
| rev_responsable | → « Déposé » : fiche « Prêt à poser ? » | compte comme fourni | **toujours un rond vide, « déposé, pas encore approuvé », compteur resté à 1 sur 4**, et le détail le garde dans ce qui reste à faire | Déposé | **FAIL au sens du mandat, à trancher** : la fiche demande « approuvé » (prêt à poser), la réception demande « déposé » (p3-resp-90-06, 07, vues) |
| rev_responsable | → « Approuvé » | compte | fiche « Approuvé », 2 sur 4 ; réception 5 manquent | Approuvé | PASS (p3-resp-90b) |
| rev_responsable | contrôle de réception (CHT-202612-0022, « Faire signer la réception », puis Annuler) | manque avant Déposé, fourni à Déposé | « N pièces obligatoires du dossier manquent encore. » : 6 à « à renseigner », 6 à « à déposer », 5 à « Déposé » | rien signé | PASS (p3f-89, p3f-89b, p3g-89-01 vue) |
| rev_adminventes | relire CHT-202612-0023 à « Déposé » | mêmes lectures | fiche « déposé, pas encore approuvé » ; réception 5 manquent | inchangé | mêmes lectures (p3-av-depose) |

## 4. Échéancier d'un devis

| Compte | Geste | Attendu | Lu à l'écran | État après | Verdict |
|---|---|---|---|---|---|
| rev_directeur | DEV-ZK-05 (Accepté) : Éditer, « Enregistrer les modifications » sans rien changer | aucune question | « Aucune modification à enregistrer : le devis reste tel quel. », aucune question, aucune requête d'écriture | identique | PASS (p4b-meme-2298 ; message lu dans la page, la capture est prise après sa disparition) |
| rev_directeur | même devis, 30 → 31 → 30 puis enregistrer | idem | idem | identique | PASS (p4b-retape-2298) |
| rev_directeur | DEV-DEMO-0004 (Refusé) : 30 → 25, 60 → 65, enregistrer, Annuler | question posée | « Passer outre en tant que directeur ? Devis « Refusé » : ses lignes ne peuvent plus être remplacées. Utilisez « Réviser » pour en créer une nouvelle version. Il reste « Refusé », même référence et même lien client. Le geste sera inscrit au journal d'activité. » | identique | PASS (p4b-change-2278-03, vue) |
| rev_directeur | DEV-DEMO-0005 (Expiré), même geste | question posée | même texte avec « Expiré » | identique | PASS (p4b-change-2279) |
| rev_admin | journal du jour, 4 premières pages | aucune ligne de passe-outre de devis | seule ligne de passe-outre : celle du chantier CHT-202612-0030 (point 1) | — | PASS (jrn-p4) |

## À vérifier (vu en passant, non jugé)

- « Marquer réceptionné » sur CHT-202612-0023 avec le dossier 82-21 « À déposer » passe d'un clic, sans question ni avis sur les pièces manquantes (p3-porte).
- CHT-202612-0030 Réceptionné, rev_responsable : « Clôturer le chantier — À faire par le responsable du chantier. », sans bouton (p1-resp-16).
- Un même retrait est à 17:07 dans le fil et le journal, à 18:07 dans la Corbeille. Peut venir de l'heure de la pile.
- Journal filtré, 4 premières pages : j'y ai lu les restaurations de photo, pas les retraits.
- Le passe-outre d'un devis parle de « ses lignes » alors que seul l'échéancier a changé.

## Laissé modifié sur la pile (relu en fin de passage)

- CHT-202612-0031 : client ZK Stockage → ZK Client B. CHT-202612-0029 : client ZK Tranche réglée → ZK Client B.
- CHT-202612-0030 : clôturé, client ZK Soldé → ZK Client B.
- CHT-202612-0016 : client d'origine remis, lignes d'historique en plus.
- CHT-202612-0023 : Installé → Réceptionné ; dossier 82-21 « À déposer », référence ESSAI-B2-8221.
- CHT-202612-0022 : dossier 82-21 « Déposé ».
- Hôtel Al Kasbah : photo b2-photo-relecture.jpg. Riad Fassi : photo b2-photo-70.jpg. Lignes « restauré » dans la Corbeille.
- Aucun devis modifié.
