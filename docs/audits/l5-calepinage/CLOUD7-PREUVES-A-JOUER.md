# Preuves en direct à jouer — tâches classées (a) par la session cloud 7

Un parcours par tâche, à rejouer sur la pile de revue (jamais la production, jamais un appel PVGIS : météo déjà en cache ou fichier déposé). Données inventées seulement. Les libellés viennent du code de `92cf61fe8` ; un écran changé depuis prime sur ce texte.

<!-- Parcours tirés du texte des tâches et du code à 92cf61fe8. AUCUN n'a été joué, aucun test n'a été exécuté. Données inventées seulement, jamais un vrai client.
     « Dossier témoin » : lead « Témoin Toit L5 », maison à Casablanca, toit plat, 10 panneaux d'au moins 550 W au catalogue avec prix de vente, onduleur du catalogue.
     « Déjà simulé » : calepinage de la pile de revue qui porte DÉJÀ une simulation, ou site dont la météo est déjà en cache. PVGIS est fermé jusqu'au 4 janvier : ne jamais cliquer « Lancer / Relancer la simulation » sur un site sans météo en cache.
     Mode Expert : boutons « Guidé | Expert », en haut de l'atelier. Étapes : Toit, Panneaux, Électrique, Résultats, Documents. -->

## Classe (a)

### ACAL2144 — Panneau sans coefficient de température
- Préalable : site dont la météo est en cache. Sinon, reporter après le 4 janvier.
- Stock : créer un panneau inventé « Panneau Témoin 550 », champ « Coefficient de température Pmax (%/°C) » VIDE. Le poser (10 panneaux), enregistrer, lancer la simulation, étape Résultats.
- À voir : la carte de production porte « au plus », et la section « Pour un résultat complet » dit que la fiche du panneau n'a pas son coefficient de température de puissance. Même refus sur « Rapport d'étude » (Documents).
- Remplir le champ (ex. -0,35), relancer : l'incomplétude pour cette cause disparaît et une perte due à la chaleur figure au détail des pertes.
- Ancien résultat enregistré comme complet : « Simulation à relancer : la perte due à la chaleur n'était pas comptée ».
- Échec si : un résultat se dit complet avec le champ vide, ou si le motif ne nomme pas le champ.

### ACAL2150 — Écart de 0,0 %
- Calepinage déjà simulé et complet, sans devis. Documents : « Générer le devis » (le brouillon prend la production de l'étude), puis étape Résultats.
- À voir dans la ligne d'écart (`data-testid="acal-ecart-devis"`) : « Devis : N kWh/an (production imprimée au client) — identique à l'étude technique ».
- N doit être égal à la production annuelle affichée au-dessus. Télécharger le rapport d'étude : aucune mention d'écart.
- Contre-cas : un devis dont la production diffère affiche l'écart en %, jamais 0,0.
- Échec si : « écart 0,0 % » apparaît à l'écran, au PDF ou dans l'outil de toit.

### ACAL2153 — Citations du profil de départ
- Ouvrir `/calepinage/reglages/demarrage-rapide` (« Démarrage rapide »), puis `/calepinage/reglages` (« Réglages simulation »).
- Lire chaque référence, y compris les réglages « sans valeur publiée ».
- À voir : phrases en français. Seuls restent en anglais les titres de pages PVsyst (noms propres) et les noms de normes.
- Échec si : une phrase anglaise entière y apparaît.
- À noter à part, hors de cette tâche : Résultats, détail d'une perte, ligne « Référence » (neige, salissure, dispersion entre modules, chaleur) cite encore de l'anglais. Voir le complément proposé dans le tri.

### ACAL2154 — Carte du plan DXF sans chaînes
- Dossier témoin enregistré, toit posé, aucune chaîne affectée. Étape Documents, carte « Plan au format DXF ».
- À voir : « Affectez les chaînes à l'étape Électrique pour que le plan les porte. » et le bouton « Affecter les chaînes », qui mène à l'étape Électrique. Vérifier aussi l'onglet Documents en mode Expert.
- Affecter les chaînes, laisser finir le calcul, revenir : l'avis a disparu ; télécharger, le fichier contient le calque `CHAINES`.
- Échec si : l'avis reste alors que le DXF porte les chaînes, ou l'inverse.

### ACAL2155 — « Provisoire » pendant un recalcul
- Dossier témoin avec chaînes affectées et conception à jour. La fenêtre est courte : au besoin, arrêter le worker Celery de la pile LOCALE de revue pendant la lecture.
- Déplacer un panneau, « Enregistrer la pose et recalculer », ouvrir Documents aussitôt.
- À voir : « Provisoire — conception en recalcul » sur les cartes « Schéma électrique » et « Plan au format DXF », et DANS les pièces téléchargées : sous-titre du plan de câblage, cartouche du schéma unifilaire, calque `PROVISOIRE` du DXF.
- « Prêt à envoyer ? », ligne onduleur : « Désigné, conception en recalcul » (ou, onduleur seulement proposé : « La conception se recalcule : il peut encore changer. »).
- Worker relancé, calcul fini, page relue : plus aucune mention, dans l'écran comme dans les pièces retéléchargées.
- Échec si : une surface la dit et pas une autre, ou si elle reste après le calcul. Le plan de pose n'en porte pas : normal.

### ACAL2156 — Un seul calcul pour la liste des sorties
- Calepinage avec chaînes et onduleur. Mode Expert, onglet Fixation, onglet réseau du navigateur ouvert : compter les appels à `…/sorties/` pour une ouverture (attendu : un).
- Le nombre de CALCULS n'est pas visible dans le journal des requêtes. Le compter dans un shell de la pile locale : envelopper `apps.calepinage.services.electrique._resultat_calepinage_calcule` d'un compteur, puis appeler `sorties/` par le client de test.
- Attendu : 1 calcul par lecture ; une seconde lecture en refait 1 (rien n'est retenu).
- À défaut, les trois tests `test_cal175_sorties.py::MemoireDeLInventaireTest` disent la même chose ; je ne les ai pas exécutés.
- Échec si : 2 calculs ou plus par lecture, ou 0 à la seconde.

### ACAL2158 — Phrases du pompage
- Calepinage de type pompage, valeurs inventées. Mode Expert, onglet Pompage : « Débit souhaité (m³/h) » 5, « Heures de pompage par jour » 6, une HMT saisie de 40 m, « Besoin en eau (m³/jour) » 20, une pompe du catalogue dont la courbe donne PLUS de 5 m³/h à 40 m. « Calculer le dimensionnement ».
- À voir : virgule décimale dans toutes les phrases ; sous le tableau, « m³ (plat) : débit retenu à cette HMT × 6 h de pompage par jour, le même chaque jour de l'année. m³ (PVGIS) : production heure par heure sur les heures de soleil du site, mois par mois ; la couverture se lit sur cette colonne. »
- Documents, « Rapport d'étude » : « La pompe retenue est la plus petite pompe compatible dont la courbe atteint au moins le débit souhaité à cette HMT : à cette hauteur, elle débite davantage, c'est son point de fonctionnement. »
- Si une couverture dépasse 100 % (météo en cache nécessaire) : « Une couverture au-dessus de 100 % veut dire que le volume calculé du mois dépasse le besoin déclaré. »
- Échec si : un point décimal, ou un débit au-dessus du souhaité sans explication.

### ACAL2159 — Champ au sol et zone plate vide
- Calepinage neuf : champ au sol, inclinaison 25°, azimut 180°, module de 600 W, 8 modules ; plus une zone de toit plate SANS panneau. Enregistrer.
- Documents, lire l'aperçu, puis « Générer le devis ».
- À voir : aucune phrase « Toit plat sans tables posées : la production du devis est calculée à 20° d'inclinaison », ni dans l'aperçu, ni après la génération.
- Contre-cas : toit plat AVEC panneaux et sans tables : la phrase des 20° doit être là.
- Échec si : les 20° apparaissent dans le premier cas ou disparaissent dans le second.

### ACAL2160 — Refus qui disent où saisir
- Champ au sol « Parking » avec modules, champ « Module — puissance (Wc) » VIDE. Enregistrer, demander le devis.
- À voir : « Champ au sol « Parking » : renseignez « Module — puissance (Wc) » dans l'étape Toit, onglet Terrain (mode Expert) ».
- Optimum : calepinage qui porte déjà un résultat d'optimisation, champ au sol sans espacement ou autre cote requise. Mode Expert, onglet Optimiser, « Appliquer l'optimum ».
- À voir : « L'optimum n'est pas appliqué : pour « … », il manque … », suivi de « choisissez « Expert » (boutons « Guidé | Expert »…), puis ouvrez l'étape Toit, onglet « Terrain ». »
- Suivre le chemin dit : le champ s'y trouve. Le remplir, recommencer : le refus disparaît.
- Échec si : le refus montre `moduleWc` ou un autre nom interne, ou si le chemin dit ne mène pas au champ.

### ACAL2052 — Onduleur désigné à la main repris par la copie (rejeu)
- Dossier témoin. Étape Électrique, liste « Onduleur » : désigner à la main un onduleur AUTRE que celui proposé et adapté aux 10 panneaux ; attendre « Onduleur enregistré » et la fin du recalcul.
- Mode Expert, fiche du calepinage : « Dupliquer », ne choisir NI lead NI client, « Confirmer la duplication ». Un lead ne porte qu'un calepinage actif : faire d'abord « Marquer comme modèle » (ou « Archiver ») sur l'original. C'est la branche qui manquait au rejeu du 15/12.
- Ouvrir la copie, étape Documents, bloc « Le devis portera : » : l'onduleur repris y est ANNONCÉ, avec la note qui dit d'où il vient. Générer : le devis porte cet onduleur.
- Refaire avec un onduleur inadapté (environ 80 kW pour 10 panneaux) : la raison du refus est dite en français. Fermer, rouvrir : même texte.
- Refaire une copie vers un AUTRE lead (« Lead de la copie ») : même jugement.
- Relevé attendu par la tâche : `docs/audits/acceptation/ACAL/<date>-<sha9>.md`, captures 1440×900.
- Échec si : l'onduleur change sans phrase, ou si la raison varie d'une ouverture à l'autre.

## Hors classe (a) : utile à l'orchestrateur

### ACAL2146 — Devis envoyé, puis mis à jour (cas nominal jouable maintenant)
- Dossier témoin, « Générer le devis », passer le devis à « envoyé » dans la pile locale, noter ses lignes et son total. Ajouter 2 panneaux, enregistrer, Documents, « Resynchroniser le devis ».
- À voir : « Ce devis a déjà été envoyé : la mise à jour crée une version 2, le devis envoyé ne change pas. », bouton « Créer la version 2 », puis le lien « Ouvrir la version 2 (référence) ». Le devis envoyé garde lignes et total ; la version 2 est un brouillon. Un devis signé est refusé avec une phrase.
- Après correction seulement : envoyer la version 2, modifier, resynchroniser. Carte ET bouton doivent dire « version 3 ». Aujourd'hui, d'après le code, ils disent encore 2 alors que la version 3 est créée.

### ACAL2152 — Majuscules (après correction)
- Calepinage avec résultat batterie et DEUX groupes de batteries : mode Expert, onglet Batterie, lire l'avertissement. Attendu : « une seule banque », « ne sont donc pas publiés ». Lire aussi Résultats (détail des pertes) et l'étape Électrique : aucun mot d'insistance en capitales.

### ACAL2147 et ACAL2148 — construites, attendent le fondateur
- Calepinage déjà simulé, devis brouillon : même production annuelle sur le devis, son PDF, la page du client et Résultats. Avec batterie : mêmes chiffres « avec batterie » dans le devis, la page du client et l'onglet Batterie. Un devis envoyé avant ne change d'aucun chiffre.

### ACAL2149 — répétition locale, jamais en production sans l'accord du fondateur
- Pile locale : `python manage.py lister_devis_deux_productions --company-id <id de la société de test>`. Attendu : un CSV sur la sortie standard, un résumé sur la sortie d'erreur, aucune écriture (requêtes d'écriture bloquées par la commande).

<!-- Parcours tirés du texte des tâches et du code à 92cf61fe8. Aucun n'a été joué. Données inventées seulement.
     « Dossier témoin » : lead résidentiel inventé « Essai Toit G2 », Casablanca, facture d'hiver 1 500 MAD ; calepinage créé depuis ce lead, toit plat 12 × 8 m, panneau de 710 W, pose enregistrée.
     Le service d'ensoleillement est fermé jusqu'au 4 janvier : partout où il est écrit « déjà simulé », prendre un calepinage de la pile de revue dont la simulation existe. Ne jamais relancer une simulation. -->

### ACAL2161 — Rapport d'ombrage : une seule échelle
1. Dossier témoin avec un obstacle de hauteur saisie (l'image est refusée sans ombre ni obstacle). Ouvrir `/calepinage/<id>` ; l'outil 3D doit être chargé.
2. Dans Documents, toucher « Joindre la carte de chaleur ». Attendu : « Carte de chaleur jointe (<date et heure>). »
3. Télécharger « Rapport d'ombrage » et aller à la carte.
4. Attendu : l'image avec son échelle incrustée, « Carte de chaleur déposée le <date> pour cette conception », puis une phrase. Aucune seconde rampe de couleur dessous.
5. Second cas : un calepinage de la pile dont l'image a été jointe avant le 05/12/2026 23:24 UTC. Attendu : pas d'image, et « Carte de chaleur à rejoindre : celle jointe le <date> ne porte pas son échelle de couleur. Ouvrez l'atelier et joignez de nouveau l'image depuis le panneau Documents. »
6. Échec si : deux échelles, ou une ancienne image imprimée. Sans image ancienne sur la pile, dire que le second cas n'est pas joué (test `test_image_jointe_avant_son_echelle_est_a_rejoindre`).

### ACAL2162 — Plan de pose : cote sortie du cadre
1. Dossier témoin, pan étroit rempli presque bord à bord (par exemple 4 × 3 m), retraits de quelques centimètres. Enregistrer.
2. Dans Documents, carte « Plan de pose pour l'équipe », télécharger le PDF.
3. Zoomer sur les quatre côtés. Attendu : la valeur sans place est écrite hors du cadre, reliée à sa cote par un trait de rappel, et sa cote reste dessinée.
4. Attendu : trait plein quand le rappel est court (moins de 4 mm), tireté au-delà.
5. Attendu : aucune cote ni lettre dans la colonne de la légende.
6. Échec si : valeur sans trait, valeur absente, ou texte posé sur la légende. Si aucune cote ne sort, réduire encore les retraits : la preuve n'est pas faite.

### ACAL2163 — Deux cartes chiffrées de l'étape Panneaux (vaut aussi pour ACAL1917)
1. Dossier témoin avec facture, non agricole (la carte facture n'existe pas en pompage). Relever les chiffres de « Couvrir la facture ».
2. Étape Panneaux, choisir « Le plus de panneaux », enregistrer : la pose a une autre taille que la conception.
3. Noter les deux cartes. Attendu sur chacune : panneaux, kWc et « ≈ N % de la consommation ».
4. Recharger la page (F5) et revenir à Panneaux SANS toucher une carte. Attendu : les mêmes trois chiffres sur les deux cartes.
5. Recommencer avec « Couvrir la facture » choisie, enregistrée, rechargée.
6. Repère du test (pas une valeur à retrouver telle quelle) : 27 panneaux · 15,66 kWc · ≈ 63 % et 40 panneaux · 23,20 kWc · ≈ 80 %.
7. Échec si : une carte vide, un pourcentage qui disparaît au rechargement ou qui ne revient qu'après un clic.

### ACAL2164 — Six défauts d'écran
1. À 1440 × 900 puis 390 × 844, en clair puis en sombre.
2. Liste `/calepinage` : la date de la carte se lit entière (« Modifié … »), sans coupure.
3. `/calepinage/<id>/releve` : toucher le champ Largeur. Attendu : un seul anneau de sélection.
4. Étape Toit en cours de tracé : « Terminer le tracé » ne recouvre pas les boutons de zoom.
5. Onglet Fixation : la colonne « Règle appliquée » est visible.
6. Pose où un seul panneau tient (petit pan) : accords au singulier (« 1 panneau », « seul 1 tient »).
7. Pose de 5 panneaux de 720 W, puis de 3 : « 3,6 » et « 2,16 » kWc, partout le même nombre (cartes, comparatif, allées).
8. Échec si : un seul des six points manque sur une des largeurs ou un des thèmes.

### ACAL2165 — Outil de toit : quatre points
1. Bureau 1440 × 900, dossier témoin. Survoler un module : l'info-bulle commence par une majuscule.
2. Poser un obstacle sur un pan, en garder un sur un second pan. Attendu : le bouton « Effacer les obstacles de ce pan ». Le toucher : seul le pan actif est vidé.
3. Étape Panneaux, toit plat : lire le nombre de la carte Est-Ouest, la choisir, compter les panneaux posés. Attendu : le même nombre.
4. Fixer ensuite un besoin plus petit que ce qui tient et relire la carte. Le test du dépôt veut « ce qui tient », la tâche dit « le nombre posé » : noter lequel s'affiche.
5. Téléphone 390 × 844, ouvrir « Montrer au client ». Attendu : la maison entière, sur au moins 45 % de la largeur.
6. Faire les quatre captures. Échec si : maison coupée ou minuscule, obstacles des autres pans effacés.

### ACAL2166 — Vignette, montants, soleil, titre, tracé
1. Téléphone 390 × 844, `/calepinage/<id>/releve`. Couper le réseau (outils du navigateur), prendre une photo d'essai « Depuis le sol ». Attendu : sa vignette, même hors ligne.
2. Remettre le réseau : la photo part, la vignette reste.
3. `/calepinage/<id>/client` d'un calepinage SANS production. Attendu : « Les montants figurent dans le devis. » et aucun kWh.
4. Même vue : la piste du soleil est visible et suit la réglette de l'heure (la clause ne dit pas plus ; juger à l'œil).
5. Renommer le calepinage avec un titre d'environ 90 caractères, fenêtre de 1100 px. Attendu : deux lignes au plus, rien ne chevauche les boutons.
6. 390 × 844, puis 1100 px et 1440 × 900 de large, mode Expert, étape Toit : noter la place de la consigne, poser le premier coin. Attendu : la carte et la consigne ne bougent pas. Point sensible à 1100 px : « Annuler le dernier point » ne doit pas recouvrir la consigne « 2 · Un clic par coin… » (un correctif de ce défaut, 9fddc2467, a été annulé).
7. Échec si : icône générique au lieu de la photo, un kWh sans production, un saut au premier coin.

### ACAL2167 — « Voir » un pan ne change pas son besoin
1. Dossier témoin avec facture et trois pans. Pan 1 : automatique. Pan 2 : besoin fixé à la main à 8. Pan 3 : automatique. Enregistrer et recharger.
2. Dans la liste des pans, toucher « Voir » sur le pan 3, puis sur le pan 1, sans rien changer.
3. Attendu : les pans 1 et 3 restent automatiques, avec les mêmes nombres. Aucun ne passe de 0 à 17.
4. Une pose proposée sur le pan actif montre « Garder cette pose » : ne pas la toucher. En quittant le pan, la proposition disparaît (D-ACAL-318, `ne_rien_stocker`).
5. Toucher « Voir » sur le pan 2, puis un autre. Attendu : 8, toujours à la main.
6. Enregistrer, recharger. Attendu : mêmes modes, mêmes totaux.
7. Échec si : un pan regardé devient manuel, garde une pose jamais acceptée, ou si le total bouge.

### ACAL2171 — Points électriques sous le chiffre
1. Calepinage déjà simulé dont l'étape Électrique porte des points à régler (par exemple une longueur de câble manquante). Compter ces points dans « Ce qui manque encore ».
2. Ouvrir Résultats, 1440 × 900. Attendu : le chiffre de production affiché et, dessous, « N points électriques restent à régler : le résultat peut changer. » avec le même N.
3. Toucher « Aller à l'étape Électrique » : l'étape Électrique s'ouvre.
4. Régler les points jusqu'à un seul. Attendu : « 1 point électrique reste à régler : le résultat peut changer. » Si le chiffre passe « à refaire », ne pas relancer de simulation et noter que ce pas n'est pas jouable.
5. À 0 point (ou sur un autre calepinage complet) : aucune phrase.
6. Refaire l'étape 2 à 390 × 844.
7. Échec si : chiffre masqué, N différent de l'étape Électrique, phrase présente à 0.

### ACAL2172 — Légende du plan de pose en toutes lettres
1. Dossier témoin, un pan rectangulaire. Enregistrer.
2. Documents, carte « Plan de pose pour l'équipe », télécharger le PDF au bureau puis à 390 × 844.
3. Légende attendue : « Nord : X,XX m », « Sud : … », « Est : … », « Ouest : … », virgule décimale.
4. Dessin attendu : les lettres N, S, E, O seules.
5. Comparer les quatre valeurs de la légende avec celles du dessin : identiques.
6. Échec si : « N : 0,00 m » dans la légende, un sens manquant, ou deux valeurs différentes.

### ACAL2173 — Liste rapide, sans calcul en file
1. Pile de revue avec au moins 50 calepinages déjà simulés. Outils du navigateur, onglet Réseau, cache désactivé.
2. Noter le nombre de tâches en file avant la lecture (suivi des calculs de la pile).
3. Ouvrir `/calepinage`. L'écran demande 24 lignes. Noter le temps de `calepinages/?…page_size=24`.
4. Rejouer la même requête avec `page_size=50` (c'est la mesure de la tâche). Attendu : 50 lignes en moins de 5 s, au premier appel et au second.
5. Relire la file : attendu, aucun calcul ajouté.
6. Changer l'onduleur d'un calepinage simulé, revenir à la liste. Attendu : « simulation à refaire » et plus de kWh/an. Les autres gardent « … kWh/an, simulation du <date> ».
7. Refaire la lecture de l'écran à 390 × 844. Échec si : 5 s ou plus, un calcul mis en file, ou l'ancien chiffre encore affiché. Noter le temps mesuré.

### ACAL2174 — Rapport d'étude avec un état servi
1. Calepinage déjà simulé, jamais imprimé depuis son dernier enregistrement. Onglet Réseau ouvert.
2. Documents, carte « Rapport d'étude », télécharger. Attendu : une réponse 202 immédiate, corps `{"etat": "en_cours"}`, et à l'écran « Préparation en cours : jusqu'à N minutes. »
3. Laisser faire : la requête se répète, puis le PDF se télécharge seul. Aucun « Relancer » pendant l'attente.
4. Télécharger de nouveau sans rien changer : le fichier arrive sans nouvelle préparation.
5. Échec provoqué : arrêter le processus de fond de la pile locale pendant la préparation, si la revue le permet. Attendu : un message d'échec et « Relancer », seul cas où il paraît. Sinon, le dire non joué (tests `PanneauDocuments.test.jsx` 1495, 1521, 1542).
6. Refaire les pas 2 et 3 à 390 × 844.
7. Échec si : une seule requête bloquée plus d'une minute, ou « Relancer » pendant « en cours ».

### ACAL2175 — Conception d'un lead posé au sol
1. Lead inventé « Essai Sol G2 », non agricole, facture d'hiver 800 MAD (la facture seule donnerait quelques panneaux).
2. Créer son calepinage, dessiner un « Champ au sol » d'environ 400 panneaux, enregistrer. Noter le nombre exact posé.
3. Ouvrir la conception du lead (devis automatique de sa fiche) une fois le calcul fini.
4. Attendu : le nombre posé. Exemple de la tâche : 408 posés donnent 408, pas 3.
5. Vérifier que les kWc valent ce nombre × la puissance du panneau.
6. Refaire la lecture à 390 × 844. Ne pas envoyer de devis.
7. Échec si : un petit nombre tiré de la facture, ou un plafond à 200 panneaux.

### ACAL2176 — « Montrer au client » en un toucher
1. Émuler un téléphone TACTILE de 390 × 844 (la règle lit `pointer: coarse` ; une fenêtre rétrécie à la souris ne suffit pas).
2. Ouvrir `/calepinage/<id>`. Attendu dans la barre : « Relevé » et « Montrer au client », sans ouvrir « Avancé ».
3. Toucher « Montrer au client » : `/calepinage/<id>/client` s'ouvre.
4. Revenir, toucher « Relevé » : `/calepinage/<id>/releve` s'ouvre.
5. Mesurer la cible : au moins 44 px de haut, aucun chevauchement.
6. Bureau à la souris, 1440 × 900 : « Montrer au client » seul dans la barre, comme avant.
7. Échec si : le lien n'est que dans « Avancé » ou sous un menu au téléphone.

### ACAL2177 — Onduleur appliqué : annonce et heure
1. Dossier témoin avec au moins deux autres onduleurs compatibles au catalogue. Noter l'heure d'enregistrement de l'en-tête, attendre deux minutes.
2. Étape Électrique guidée : toucher « Comparer avec N autres onduleurs » (dans l'onglet matériel du mode Expert, le lien dit « Comparer avec d'autres onduleurs » ; jouer les deux).
3. Sur une carte sans la mention « Retenu », toucher « Appliquer ».
4. Attendu : le message « Onduleur enregistré », la mention « Retenu » passe sur cette carte.
5. Attendu : l'heure de l'en-tête devient celle du geste, sans recharger.
6. Recharger : même onduleur, même heure.
7. Refaire à 390 × 844. Échec si : aucun message, ou ancienne heure gardée.

Commun à tous les parcours : pile locale migrée, front reconstruit, base de revue. Dossiers inventés, jamais un client réel. Les scripts `frontend/e2e/rejeux/*.mjs` se lancent depuis `frontend/` avec `BASE_FRONT`, `COMPTE`, `MOT_DE_PASSE`, `SORTIE` (voir `rejeux/README.md`) ; ils préparent le rejeu, le jugement de fidélité reste celui d'un relecteur neuf. Aucun recalcul qui appellerait PVGIS avant le 4 janvier. Tout écart devient une tâche, jamais une coche.

### ACAL464 — Faible lumière sans courbe publiée
- Allumage : ajouter `CALEPINAGE_NIVEAU_IRRADIANCE_UNE_DIODE = True` à un fichier de réglages LOCAL non commité (aucune variable d'environnement ne le lit), redémarrer l'API et le worker.
- Dossier : module inventé, sans courbe de rendement, avec Vmp, Imp, Voc, Isc, coefficients de température de Isc et de Voc, nombre de cellules en série ; calepinage de 12 modules dont la série d'ensoleillement est déjà en base.
- Gestes : `/calepinage/<id>`, étape « Résultats », « Lancer la simulation » (ou « Recalculer »).
- À voir : le poste « niveau d'irradiance » porte une perte chiffrée par le calcul `une_diode_de_soto` ; relever la production avant et après, écart en kWh écrit dans l'enregistrement (c'est la mesure que demande D-ACAL-305).
- Contre-épreuve : retirer « nombre de cellules en série » : l'étape est omise avec son motif, aucun chiffre inventé. Réglage éteint : production identique au kWh près à celle d'avant.
- Échec si : perte affichée avec une fiche incomplète, ou chiffre changé réglage éteint.

### ACAL487 — Soleil de la visionneuse client (vaut aussi pour ACAL1026)
- Dossier : lead inventé, toit tracé, calepinage enregistré, devis lié. Dans la fenêtre d'envoi du devis (fiche du lead), choisir le niveau « Client de confiance » et ouvrir le lien local `/proposition/<jeton>` soi-même ; un second devis au niveau « Standard ».
- Gestes, lien de confiance : attendre la scène 3D ; barre « Lire la journée du soleil » ; bouger le curseur « Heure solaire du soleil » ; « Saison » Hiver puis Été ; changer « Mois ».
- À voir : le soleil et les ombres se déplacent ; la légende « Ensoleillement de chaque panneau sur l'année » (Ombragé, Plein soleil) reste fixe ; noter production, prix et économies avant et après : identiques.
- Lien « Standard » : aucune barre de soleil, visionneuse d'avant (D-ACAL-134).
- Échec si : un chiffre bouge, la barre est visible avant la scène, ou le lien « Standard » la montre.

### ACAL1286 — Six specs et base de mesures de l'étape Toit
- Pile au repos, depuis `frontend/` : `npx playwright test e2e/calepinage-studio.spec.js e2e/calepinage-mesures-ecran.spec.js e2e/calepinage-perf.spec.js e2e/calepinage_tactile.spec.js e2e/calepinage-parcours.spec.js` (cinq specs ; le sixième fichier de la tâche est la base `calepinage-mesures-ecran.baseline.json`).
- Attendu : tout vert, dont « ACAL1286+D-ACAL-291: la base committée ne dépasse pas la limite ratifiée par le fondateur ».
- Valeurs : étape Toit, Guidé, clair, 1440 × 900 : au plus 34 contrôles visibles et 7 tailles de texte (D-ACAL-291, D-ACAL-306 ; PAS 33 et 6 comme l'écrit la tâche).
- Capture de l'étape Toit à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html`, verdict FIDÈLE d'un relecteur neuf.
- Échec si : une mesure dépasse la base, ou la base est relevée pour passer.

### ACAL1346 — Quatre scénarios tactiles
- `npx playwright test e2e/calepinage_tactile.spec.js`, WebKit compris.
- Les quatre : « CAL107 : tracer un toit, poser un obstacle et déplacer un panneau au DOIGT sur tablette » ; « la matrice des gestes à la souris » ; « la matrice des gestes au doigt » ; « ACAL988 — WebKit iPhone 13 : tap coin, « + » / « − », plein écran ».
- Le quatrième est LE point à prouver : rouge le 20/12, corrigé par a0767b5b10, jamais rejoué depuis.
- À la main, 1180 × 820, conception d'un devis brouillon : la carte tient dans la fenêtre, une poignée de sommet suit le doigt.
- Échec si : un scénario est sauté (« skipped ») : un saut n'est pas un vert.

### ACAL1347 — Glissé de 500 modules
- Pile au repos (aucun autre test, aucun calcul en cours) : trois fois `npx playwright test e2e/calepinage-perf.spec.js -g "ACAL440: glissé"`.
- Écrire dans l'enregistrement les trois « pire interaction » et la médiane, avec le poste et sa charge.
- Attendu : médiane sous 200 ms. Repère : 216 ms (216, 248, 192) sur runner partagé, limite de la garde 432 ms.
- Au-dessus de 200 ms : la tâche n'est close que si la cause est écrite avec la mesure (banc chargé, démontré par la charge relevée) ; sinon tâche d'écart.

### ACAL1641 — « Chaîne N » puis « Non raccordé » au survol
- Deux passages : `npx playwright test e2e/calepinage-parcours.spec.js -g ACAL1641` (la spec pose seule 12 modules, module et onduleur à fiche complète).
- À la main : `/calepinage/<id>?onglet=affectation&mode=expert`, choisir un module, laisser vides chaîne, MPPT et onduleur, « Affecter la sélection », « Enregistrer l'affectation manuelle » ; message « Affectation manuelle enregistrée. ».
- `/calepinage/<id>?mode=expert`, étape « Toit », « Déplacer les panneaux », survoler à la vraie souris.
- À voir : bulle opaque qui COMMENCE par « Chaîne 1 » (ou le numéro servi) ; sur le module décâblé, « Non raccordé », sans « Chaîne ».
- Échec si : bulle vide, numéro différent de l'affectation servie, ou « Non raccordé » jamais vu.

### ACAL1828 — Atelier, étape Toit, thème sombre
- Dossier : calepinage inventé, pan rectangulaire et panneaux posés, 1440 × 900, Guidé, thème sombre (`html.dark`).
- `npx playwright test e2e/calepinage-maquettes.spec.js` ; prendre la planche « Atelier — Toit (sombre) » (`maquettes-v2/ToitSombre.dc.html`).
- Relecteur NEUF : boîtes, tailles de texte, rayons, couleurs, nombre de commandes ; verdict FIDÈLE, ou chaque écart avec sa correction chiffrée.
- Avec une vraie clé de carte : basculer clair puis sombre, atelier ouvert ; la photo s'assombrit légèrement sans être reposée ; toit et textes lisibles. Rouvrir directement en sombre : même rendu.
- Sans clé : écrire « lisibilité sur photo non jugée » ; ne pas cocher sur cette seule planche.

### ACAL1831 — Atelier, écran Schéma
- Dossier : société d'essai, module et onduleur inventés à fiches complètes (Vmp, Voc, Isc, Imp, Pmax), norme électrique choisie, liaisons tracées dans « Cheminement & câbles ».
- Ouvrir le schéma depuis l'étape « Électrique », 1440 × 900 ; planche `Schema.dc.html` de `calepinage-maquettes.spec.js`.
- À voir : bloc « Câbles » avec, par côté, « N mm² · N m » ; bouton « Schéma détaillé » puis « Schéma en blocs » ; « Télécharger (PDF) » et « DXF » donnent deux fichiers du même schéma.
- Contre-épreuves : sans liaison, « Sections et longueurs de câble : non calculées… » et « Tracer les liaisons » ; sans norme, « Choisir la norme électrique ».
- UN seul verdict d'un relecteur neuf (deux verdicts contraires le 21/12 : FIDÈLE et PROCHE).
- Échec si : une section ou une longueur s'affiche sans être servie.

### ACAL1917 — Les deux cartes de l'étape Panneaux (même séance qu'ACAL2163)
- Dossier : lead inventé avec factures d'hiver et d'été, toit plat 12 × 8 m, module de 710 W ; calepinage enregistré avec une pose d'une AUTRE taille que la conception.
- Gestes : `/calepinage/<id>`, étape « Panneaux » ; lire les cartes ; cliquer « Le plus de panneaux » ; « Enregistrer le calepinage » ; recharger ; relire ; cliquer « Couvrir la facture » ; enregistrer ; recharger.
- À voir, dès l'ouverture et après chaque rechargement, sur « Couvrir la facture » ET « Le plus de panneaux » : panneaux, kWc et part de consommation (forme « 20 panneaux · 14,20 kWc · ≈ 68 % de la consommation »).
- kWc = panneaux × 0,710 ; mêmes valeurs avant et après rechargement ; capture à côté de `Panneaux.dc.html`.
- Une part impossible à calculer doit dire pourquoi. Échec si : la part disparaît après rechargement, ou une carte n'a aucun chiffre ni motif.

### ACAL351 — Acceptation du groupe d'origine (P1.1 à P9.3)
- Dossiers : lead triphasé QA-CAL-ACC, lead QA-ACAL, `exemple` de `roof_layout_v2.schema.json` semé par l'API. Script d'appui : `rejeux/lotP4-acal351-ecran.mjs`, carte `lotP4-carte.md`.
- S-A : ouvrir, « Enregistrer le calepinage » sans rien toucher : document identique avant et après.
- S-B : Horizon puis atelier resté ouvert ; Terrain et Ombrière enregistrés ; restaurer la v1 ; lecture du plan coupée puis enregistrer ; ombrière puis « Générer le devis ».
- S-C : dessiner, enregistrer, « Générer le devis », retirer 2 panneaux SANS enregistrer, « Resynchroniser le devis », conception du devis, envoyer (local), corriger, accepter, réviser depuis le bandeau.
- S-D : cycle des versions, badge périmé, chatter « Corrigé après envoi — calepinage », aucun « Déverrouiller » après acceptation, variante retenue.
- S-E, S-F, S-G, S-H : simulation, électrique, entrée du site, livrables (textes complets dans la ligne de la tâche).
- Attendu : les chiffres du devis envoyé ne bougent jamais ; proposition sans planche périmée.
- À jouer d'abord : S-B, S-C, S-D, S-E, S-F, reste de S-G, S-H (déclarés non joués). Les specs par famille citées par la tâche n'existent pas sous ces noms.

### ACAL490 — Acceptation de la vague 1
- Appui : `e2e/acceptation/acal8.spec.js` (serveur), `acal10.spec.js` (écran : carte, ciel, texture, calage, OSM).
- Parcours PA2.x des tâches du titre, à 1440 × 900 clair puis sombre, 820 × 1180, 390 × 844 ; trois passages ; mode « Expert » éteint puis allumé.
- Relever : chiffres du golden d'ACAL382 inchangés (sauf changements nommés) ; mesures d'ACAL385 avant et après ; section `mode_guide` d'ACAL478 ; images d'ACAL384 relues (attend ACAL1426) ; spec téléphone d'ACAL482 sous WebKit.
- Attendu : trois passages verts sur les parcours critiques, aucun défilement horizontal au téléphone.
- Hors de la main de l'orchestrateur : mise en ligne, 30 minutes sur l'appareil du fondateur, 5 jours d'usage, trois questions.

### ACAL1031 — Acceptation de la vague 2
- Préalable : worker de simulation démarré, seed de démo.
- 1. Parcours des relecteurs S1, S2, F1, B1, T1 : `docs/audits/l5-calepinage/T1/*.md`.
- 2. Les 14 constats de `T1/rejeu.md` (six visibles du client) : aucun ne se reproduit.
- 3. Chaque case « casse » des matrices `T1/classes/K-*.md` : aucune ne casse encore ; annoter la matrice.
- 4. D-ACAL-36 : le PDF d'un devis NEUF est-ouest imprime la production de la pose réelle ; un devis envoyé est relu à l'identique.
- 5. K1 à K15 de `docs/audits/2026-11-20-calepinage-l5.md` mesurés, écrits en tableau ; un seuil manqué devient une tâche.
- 6. Jouer avec elle ACAL487 et ACAL1026 (soleil client).

### ACAL1254 — Acceptation du complément de la recette
- Rejouer les parcours R1 (générateur, PDF), R2 (CRM), R4 (commercial, industriel), R5 (pompage), R6 (téléphone, tablette), R7 (droits).
- Essai 1, deux sociétés A et B : Directeur, Commercial, Commercial responsable et Technicien de B tentent lister, lire, écrire, simuler, générer le devis, renommer, ouvrir planche, plan de pose et rapport de A : 404 partout, jamais 200 ni 403 ; aucune liste de B ne montre A ; le lien de partage de A se lit par son jeton.
- Essai 2, Technicien `rec_d` : plan de pose de SON chantier 200, sans prix d'achat ni marge ; chantier d'un autre 404.
- Essai 3, téléphone : Terrain 25° / 0,6 m, devis du sol, longueur de l'atelier, puces d'aide, sommet au doigt, panneaux à la main, obstacle, pincement (`rejeux/lotP2-trace-tactile.mjs`, `lotP5-telephone.mjs`).
- Sur un VRAI iPhone : ouvrir « Dessiner le toit » (ACAL1271), geste du fondateur.
- Échec immédiat : une donnée de A vue par B, ou un prix d'achat visible.

### ACAL1327 — Fidélité v1 : seulement les essais restants
- Les 13 paires v1 ne se rejouent pas : elles sont jugées en v2 par ACAL1841 (D-ACAL-233).
- `rejeux/lotP3-essais-nuit-1327.mjs`, dossiers en variables : `DEVIS_DEUX_OPTIONS`, `DEVIS_VERROU` (brouillon réservé), `LEAD_DEVIS_ACCEPTE`, `LEAD_DEVIS_NON_ACCEPTE`, `AVEC_ECRITURE=1` pour le point 7.
- V3 n° 6 : devis à deux options de tailles différentes : le rail « Système » a deux lignes.
- V3 n° 7 : même devis brouillon ouvert dans deux onglets, « Enregistrer » dans chacun : le second est prévenu, rien n'est écrasé en silence.
- V3 n° 8 : non-régression R1 (frappe dans l'édition du devis, interface anglaise comprise).
- V1 n° 1c : lead au devis accepté : panneaux dits « vendus » ; contre-épreuve non accepté : « devisés ».
- Puis inscrire ACAL1286, 1346 et 1347 dans le même enregistrement.

### ACAL1449 — Acceptation du lot A (toit et gestes)
- Scripts `rejeux/lotA-*.mjs` (tracé neuf, champ au sol, schéma, 1931, 1943), carte `lotA-carte.md`.
- Réouverture d'un calepinage enregistré : date de photo, hauteur de bâtiment, objets d'environnement, obstacles, pan existant, module choisi, surfaces cochées, tous retrouvés.
- Gestes : Annuler à la souris, « ? » en Guidé, champ d'adresse en Guidé, Terminer le tracé, Effacer puis retracer.
- Chiffres : perte d'ombrage affichée, UNE seule production.
- ACAL1439 : jouer aussi le module substitué et la coupure réseau (restés non joués).
- ACAL1426 : images rangées et CI verte avant de conclure. Verdict d'un relecteur neuf par écran.

### ACAL1554 — Acceptation du lot B (pose et électrique)
- Compte `rev_pose` ; calepinages de revue 1959, 1960, 1962, 1965, 1966, 1968, 1969, 1970, 1975, 1977, 1992, 1998, 2003, 2008 (ou `rejeux/fabrique-dossiers.mjs`).
- Scripts `rejeux/lotB-*.mjs`, carte `lotB-carte.md`.
- Pour chaque tâche cochée ACAL1500 à 1553 : étapes « Panneaux » et « Électrique », Guidé puis Expert, 1440 × 900 ; enregistrer, recharger, relire.
- Captures à côté de `Panneaux.dc.html` et `Electrique.dc.html`, verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT.
- Jouer aussi les bloquées 1501, 1516, 1518. Échec si : une valeur électrique affichée ne vient pas de la fiche.

### ACAL1673 — Acceptation du lot C (production, consommation, résultats)
- Calepinages de revue 1898, 1936, 1978, 1983, 1988, 1997, 2012 ; scripts `rejeux/lotC-*.mjs`, `lotE-resultats-lent.mjs`.
- Société en « pluriannuel » 2014-2023 PUIS en année type, seulement sur des séries déjà en base (non vérifié ici qu'elles y soient toutes).
- À lire avant et après rechargement : P50 des modules raccordés seulement ; consommation et heures annuelles ; thermique calculée ; facture du lead dans la simulation ; factures relues.
- Onglets Expert en pleine largeur ; rapport d'ombrage disponible ; un calcul tué dit son échec.
- Captures à côté de `Resultats`, `ResultatsIncomplet`, `Panneaux`, `Documents` (`.dc.html`).
- À laisser pour après le 4 janvier : écart PVGIS à pertes système (ACAL1606) et toute série à télécharger.

### ACAL1757 — Acceptation du lot D (documents, parcours, liste)
- Comptes `rev_docs`, `rev_b4`, `rev_parcours`, `rev_couture` ; calepinages 1899, 1921, 1934, 1936, 1945, 1946, 1948, 1952, 1974, 1976, 1979, 1980, 2018, 2025.
- Scripts `rejeux/lotD-*.mjs`, carte `lotD-carte.md`.
- Étape « Documents » : chaque pièce, « Aperçu » puis « Télécharger » ; « Composer le dossier technique » ; lire les PDF (pages, valeurs, aucun prix d'achat).
- Liste `/calepinage`, « Nouveau calepinage », réglages ; téléphone 390 × 844.
- Jouer aussi les bloquées 1713, 1720, 1721 (bloc DXF « MODULE_POSE », D-ACAL-234), 1726, 1732.
- L'aperçu et le fichier téléchargé doivent être la même pièce.

### ACAL1841 — Acceptation du lot E (14 planches v2)
- Société d'essai aux fiches complètes et pertes saisies ; calepinages de revue 2004, 2013, 2030.
- `npx playwright test e2e/calepinage-maquettes.spec.js` : « les quatorze écrans de la v2 (canvas.json) sont tous comparés », puis une planche par écran.
- Écrans : Liste, Toit clair et sombre, Panneaux, Électrique, Schéma, Résultats, Résultats incomplets, Documents, Présentation, Démarrage rapide, Tablette, Téléphone, Téléphone client.
- Relecteur NEUF, un verdict par écran ; visé (K8) : 0 ÉLOIGNÉ, au moins 10 FIDÈLE ; mesures des deux côtés.
- Téléphone sous WebKit ; scripts `rejeux/lotE-*.mjs`. Vraie clé de carte pour la lisibilité sur photo.
- Clore dans la même séance ACAL1828 et ACAL1831.

### ACAL1975 — Acceptation du lot O (moteur unique, reprises du tour 3)
- Calepinages de revue 1742, 2039, 2040, 2041, 2043, 2045, 2052 ; scripts `rejeux/lotO1-*.mjs`, `lotO2-*.mjs`.
- 1742 : devis envoyé, calepinage relié, cible = option retenue, matériel du devis, ratio, résultats du devis envoyé.
- Parcours PA2.3 à PA2.5 et PA3, plus les preuves à rejouer de `docs/audits/l5-calepinage/T3/consolidation/lot-O.md`.
- Pour chaque correction : chiffre relu avant, après, puis après rechargement ; capture à côté de la maquette v2.
- Base de mesures régénérée UNE fois, à la fin, seulement à la baisse (D-ACAL-291).
- ACAL1917 se prouve ici ; ACAL1951 se juge par ACAL2012 et ACAL2025 (D-ACAL-255).

### ACAL2028 — Un seul moteur, étape 5
- Dossiers : 1742 (devis envoyé), un brouillon, un calepinage sans devis, un sans lead. Appui : `rejeux/lotO2-lead1742.mjs`, `lotM-*.mjs`.
- Pour chacun, étapes « Panneaux », « Électrique », « Résultats » ; la fiche du lead ouverte à côté.
- À voir : cible, matériel, chaînes, ratio et production ÉGAUX à la fiche du lead ; recharger : mêmes valeurs.
- Aucun « contre 16 », aucune alerte 1,50.
- Devis envoyé : nommé par sa référence, avec le bouton « Réviser le devis » ; ses chiffres ne changent pas.
- Captures à côté de `Panneaux`, `Electrique`, `Resultats` (`.dc.html`), verdict d'un relecteur neuf. Un seul chiffre différent rouvre la tâche.

### ACAL2029 — La même valeur à cinq endroits
- Dossiers : lead 1742, puis un lead inventé sans toit tracé. Appui : `rejeux/lotM-fiche-devis-atelier-bureau.mjs`, `lotM-sans-trace-bureau.mjs`, `lotP2-generateur-lead-bureau.mjs`.
- Sur la fiche, changer la facture d'hiver : « Recalcul en cours », puis la phrase qui dit pourquoi au journal du lead.
- Relever production, économies et retour sur investissement : fiche, `/ventes/devis/nouveau`, atelier, « Montrer au client », « Résultats » : identiques partout.
- Atelier : pendant le dessin, seuls panneaux et kWc bougent ; « Enregistrer le calepinage » relance le moteur ; « Relancer la simulation » aussi.
- Couper le réseau : l'atelier dit « valeurs du dernier calcul, hors ligne ». Une relecture en échec dit « relecture impossible » avec « Réessayer la lecture ».
- Le site public garde ses estimations. Devis envoyé inchangé.
- Preuve portée pour ALEA71, AGEN11, ADEV153, AGEN12, ACAL2019. Échec si : deux valeurs pour une même grandeur.

### ACAL2035 — Rapport à deux productions et « Réviser le devis »
- `CALEPINAGE_LEAD1742=<id> CALEPINAGE_PRODUCTIONS_EGALES=<id> node e2e/rejeux/lotP1-rapport-reviser-1742.mjs` (sans le second dossier, le cas d'égalité reste NON_PROUVE).
- 1742, étape « Documents », carte « Rapport d'étude », « Télécharger » ; ouvrir le PDF, section Production.
- À voir : « Production retenue par le devis » et « Production simulée de la pose », la raison de l'écart, et la proposition qui nomme l'autre chiffre.
- Dossier aux productions égales : UN seul chiffre au rapport.
- Étape « Résultats », « Réviser le devis » : version suivante créée en brouillon ; relire le devis envoyé : référence, total et production identiques.
- Régénérer le PDF après rechargement : mêmes valeurs. Échec si : deux chiffres sans explication, ou le devis envoyé bouge.

# Preuves à jouer — G4 (tête lue 92cf61fe84). Données inventées seulement. Aucun appel PVGIS : simulations sur météo inventée.
Parcours écrits d'après le code lu ; aucun n'a été joué par moi.

### ACAL1348 — « Enregistrer » au-dessus de « Générer le devis » au téléphone
1. Lead inventé « Essai Téléphone », facture 1 200 DH/mois ; calepinage de ce lead, un pan plat tracé et posé.
2. Fenêtre 390 × 844, ouvrir `/calepinage/<id>`. Ouvrir la feuille « Avancé », la fermer.
3. Console : `['cal-enregistrer-calepinage','cal-generer-devis-haut'].map(t => document.querySelector('[data-testid="'+t+'"]').getBoundingClientRect())`.
4. Attendu : `top` du premier STRICTEMENT plus petit que celui du second ; `bottom` des deux ≤ 844.
5. Rejouer aussi `frontend/e2e/calepinage-mesures-ecran.spec.js` (ACAL989) : vert à 1440×900 et 390×844 (le fichier n'a que ces deux appareils, la tâche en cite trois).
6. Échec : même `top` (le test, lui, resterait vert : il accepte « à gauche sur la même rangée »), ou un bouton hors écran.
7. Ne pas juger à 390 × 664 : sur une scène courte, une rangée commune est voulue.

### ACAL1439 — un refus de génération dit une seule fois
1. Taille à confirmer (déjà PASS le 20/12) : lead inventé SANS facture, calepinage posé à la main ; étape Documents, « Générer le devis ». Attendu : la question dans la page, aucun toast.
2. Module substitué (JAMAIS joué) : calepinage dont le panneau dessiné diffère de celui que le devis chiffrerait (code `module_substitue`, `services/devis.py::_garde_module_substitue`). Si le montage est impossible, renvoyer le 409 par interception réseau dans le navigateur, en le notant : `{detail: "…", code: "module_substitue"}`.
3. Attendu : le texte du refus une fois, dans l'encadré près du bouton ; zéro toast en bas à droite ; la carte « Rapport d'étude » reste découverte.
4. Coupure réseau (outils du navigateur, « Hors connexion »), « Générer le devis » : le toast d'erreur réseau s'affiche encore.
5. Échec : le même refus en encadré ET en toast, ou aucun message hors connexion.

### ACAL1732 — le panneau choisi vaut pour tout le toit
1. Calepinage de lead inventé, deux zones tracées ; zone 1 posée, zone 2 laissée sans panneau. Deux panneaux actifs au stock, par exemple 550 Wc et 710 Wc.
2. 1440 × 900, étape Panneaux : choisir le 710 Wc dans la liste du panneau.
3. Attendu : statut « « <nom du panneau> » choisi pour tout le toit — les panneaux sont reposés à la taille du nouveau modèle » ; les deux zones portent ce modèle ; synthèse « Module posé : <nom>. ».
4. Un seul ↶ rend l'état d'avant sur les deux zones.
5. « Enregistrer le calepinage », recharger : même modèle partout.
6. Échec : « Plusieurs modèles posés », « Zone 2 », « repavé à ses cotes » à l'écran, ou une zone restée à l'ancien modèle.
7. Contrôle utile : un pan coché « Pan existant » ne doit PAS changer. Capture à côté de `maquettes-v2/Panneaux.dc.html`.

### ACAL1921 — le seuil d'accès solaire se relit
1. Calepinage inventé, pan plat tracé et posé ; segment « Expert », étape Toit.
2. Champ « Accès solaire minimal (%) » (`#rp9-seuil-acces`) : saisir 98, puis « Enregistrer le calepinage ».
3. Recharger (F5) sur l'étape Toit et regarder dès les premières secondes.
4. Attendu : champ inactif avec « chargement… », puis « 98 ». Passer à une autre étape et revenir : toujours 98.
5. Contrôle : un calepinage neuf sans seuil montre un champ vide et actif une fois chargé.
6. Échec : champ vide ACTIF pendant le chargement, vide après 12 s, ou autre valeur que 98.

### ACAL1943 — le bouton doré des pieds de Documents et de Schéma
1. Calepinage de lead inventé, facture saisie, posé, onduleur choisi et chaînes formées : sans schéma dessiné par le serveur, le pied de Schéma n'existe pas.
2. 1440 × 900, étape Documents : mesurer « Générer le devis » (`[data-testid="cal-generer-devis"]`).
3. Attendu : hauteur 52 px, padding 0 24px, rayon 14 px, largeur de son contenu (PAS 340 px), ombre `0 8px 20px rgba(201,154,43,.38), inset 0 1px 0 rgba(255,255,255,.45)`.
4. Étape Schéma : mesurer « Télécharger (PDF) » et « DXF » au pied.
5. Attendu : 52 px chacun, côte à côte (écart 8 px) ; le bouton doré prend toute la place restante (`flex: 1`).
6. Captures à côté de `maquettes-v2/Documents.dc.html` (l.174) et `maquettes-v2/Schema.dc.html` (l.250).
7. Échec : pas de pied sur Schéma alors que le schéma est dessiné, hauteur différente de 52, ou bouton étiré à 340 sur Documents.

### ACAL2025 — le devis n'est jamais la source du calepinage
1. Lead inventé avec facture ; calepinage posé. Noter la cible (nombre de panneaux), le panneau, l'onduleur et le kWc (capture).
2. « Générer le devis ». Sur le devis en BROUILLON, changer la quantité de panneaux d'une ligne et enregistrer.
3. Rouvrir le calepinage, étapes Panneaux et Électrique.
4. Attendu : cible, panneau, onduleur et kWc identiques à la capture 1 ; l'écart avec le devis peut être SIGNALÉ, jamais appliqué.
5. Trace du 20/12 : 7 panneaux, 4,97 kWc inchangés après génération (sans l'étape de modification du devis).
6. Échec : la cible ou le matériel du calepinage prend la valeur de la ligne modifiée.
7. Test nommé à citer : `test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest::test_cible_et_materiel_sans_lire_les_lignes_du_devis`.

### ACAL2044 — la mémoire d'une longue liste reste bornée (sans écran, D-ACAL-230)
1. NE PAS laisser partir d'appel PVGIS : jouer seulement si la météo est servie par un faux transport (comme `test_calx5_simulation._reponse_meteo`). Sinon, attendre le 4 janvier pour ce geste.
2. Société d'essai avec au moins 60 leads inventés, sans toit tracé, facture remplie, lieux DIFFÉRENTS (sinon le cache ne travaille pas).
3. Conteneur limité à 1 500 Mo : `python manage.py remplir_conceptions --company <id> --ecarts-sans-toit --limite 60` (lecture seule).
4. Attendu : la commande se termine, code de sortie 0 ; relever le pic mémoire.
5. Échec : code 137 (tuée pour mémoire), comme le 25/11 après une dizaine de leads.
6. En complément, le test de nuit `test_acal_empreinte_simulation.py::test_vingt_simulations_la_memoire_ne_grossit_pas_au_dela_du_plafond` (`@tag('slow')`, exclu de la CI de PR) : à lancer nommément.

### ACAL1720 — numérotation après un repavage complet (à jouer une fois la décision (c) notée)
1. Lead inventé à petite facture ; calepinage à un pan, AUCUNE chaîne formée. « Couvrir la facture », enregistrer : noter les numéros.
2. « Le plus de panneaux », « Enregistrer le calepinage », carte « Plan de pose pour l'équipe » : télécharger le PDF, lire les numéros de la page 2.
3. Attendu sans chaîne : 1…N. Retirer un panneau à la main : son numéro reste vacant, les autres ne bougent pas.
4. Même parcours AVEC chaînes servies (automatiques comprises) : les numéros continuent au-dessus des anciens. C'est l'invariant gardé, pas un défaut, si la décision recommandée est prise.
5. Échec : sans chaîne, un départ après 1 ; avec chaînes, un numéro ancien réattribué à une autre place.

### ACAL2088 — NE PAS JOUER avant la correction (classée b) ; parcours pour après
1. Calepinage inventé à trois pans : Zone 1 plate, Zone 2 en pente 22°, Zone 3 en pente 22°, posée puis cochée « Pan existant ». Enregistrer, noter les kWc.
2. Ligne de Zone 1, « Appliquer ces réglages à… » : aujourd'hui Zone 3 est cochable et sera réécrite. Après correction : elle est grisée avec le motif « pan existant (déjà posé) — ses modules ne se modifient pas… ».
3. Cocher Zone 2, « Appliquer », « Confirmer » : Zone 2 devient plate et se re-pave ; kWc, pente et face de Zone 3 inchangés. ↶ rend Zone 2.
4. Zone étroite (≈ 1,50 m), retraits de 0,80 m : le motif accuse les RETRAITS, pas les obstacles.
5. « Carte d'accès solaire » : un panneau et la légende ont la même teinte pour la même valeur ; page publique inchangée.
6. 390 × 844, poignée « Agrandir ou réduire le panneau du bas » : le plan se recadre au repli (jugé peu visible le 15/12).
7. Échec : le moindre chiffre de Zone 3 qui bouge. La coche attend aussi ACAL1828 et ACAL549.

# Preuves à jouer G5 (classe a)

Données inventées seulement (ex. lead « Preuve G5 », Casablanca). Aucune nouvelle simulation, aucun balayage PVGIS avant le 4/01 : là où un résultat est requis, prendre un calepinage déjà calculé.

### ACAL385 — cliquet des mesures d'écran
1. Pile reconstruite à la tête, dans `frontend` : `npx playwright test e2e/calepinage-mesures-ecran.spec.js` (sans `CAL_MESURES_ECRIRE`).
2. Attendu : tous les cas verts, dont « ACAL385: mesures de l'atelier ≤ base committée » et le budget « ACAL478 » (Électrique 18 au plus, Documents 28 au plus).
3. `git status` : `calepinage-mesures-ecran.baseline.json` inchangé.
4. Échec : un cas rouge ou une base réécrite.

### ACAL437 — squelettes de chargement
1. Atelier `/calepinage/<id>` ; dans les outils du navigateur, réseau ralenti (ou requêtes retardées de 5 s).
2. Ouvrir tour à tour les onglets « Production », « Pertes », « Schéma unifilaire », « Dossiers réglementaires », puis recharger la page.
3. Attendu : blocs gris (squelette) dans le rail et dans l'écran d'attente ; jamais le texte seul « Chargement… » à l'écran.
4. Le squelette porte le nom accessible « Chargement… » (role status).
5. Échec : texte nu, zone blanche, ou squelette qui reste après la réponse.

### ACAL700 — résultat incomplet
1. Calepinage déjà simulé auquel il manque une donnée (ne pas relancer la simulation).
2. Onglet « Production ».
3. Attendu : « <nom> · au plus », « C'est un plafond : … Le chiffre réel sera plus bas. », « Pour un résultat complet », « Ce qui est déjà sûr ».
4. Boutons « Renseigner » ou « Désigner » : chacun mène au champ manquant ; « Démarrage rapide » mène à `/calepinage/reglages`.
5. Note : « Les années basses (9 fois sur 10 au-dessus) et l'indice de performance s'affichent dès que le résultat est complet. »
6. Échec : P90 ou indice de performance affiché, chiffre sans « au plus », ou carte présente sur un résultat complet ou périmé.

### ACAL792 — fenêtres de batterie (contrôle court)
1. Onglet « Batterie » (Expert) d'un calepinage avec batterie.
2. « Ajouter une fenêtre » : 10 → 14, jusqu'à 80 % ; une 2e 18 → 22 ; « Enregistrer ».
3. Recharger : « 80 » est relu ; au 3e ajout le bouton se désactive.
4. Fenêtre 2 de 12 → 15 : « Cette fenêtre recouvre une fenêtre de charge précédente » sous la fenêtre fautive.
5. Stratégie « Effacement de pointe » : « Part effaçable » et « Puissance effaçable maximale (kW) » vides, sans défaut.
6. Échec : valeur préremplie ou refus sans localisation.

### ACAL853 — site public, total et carte reco
1. Site public à la tête (`apps/web`, fond de carte configuré), page d'estimation.
2. Dessiner un toit à un pan, fermer, attendre le calcul.
3. Comparer le texte de `#rp9-reco-prod` et de `#rp9-areas-total-prod` : identiques au caractère près.
4. Ajouter un second pan : le total vaut la somme des zones ; le retirer : l'égalité revient.
5. Échec : deux chiffres différents sur le même toit à un pan.

### ACAL858 — contrôles électriques du « Prêt à envoyer ? » (déjà PASS, contrôle court)
1. Calepinage sans onduleur désigné, onglet « Documents ».
2. Attendu : « Matériel électrique désigné » en orange « Non désigné » avec geste, jamais coché.
3. Désigner un onduleur dans « Matériel électrique » : les lignes tension à froid, ratio et chutes portent une valeur ou « à compléter ».
4. État global « Prêt », « À compléter » (sans N, D-ACAL-198) ou « Bloquant : N ».
5. Échec : ligne verte sans matériel.

### ACAL935 — mêmes mots, même N
1. Calepinage posé, chaînes incomplètes ; étape Électrique, « Raccorder automatiquement ».
2. Lire le résumé d'affectation : « À compléter : N points » (ou « Bloquant : N points du dossier »).
3. Documents → « Générer le devis » : lire l'état du cadre de devis.
4. Attendu : même famille de mots et même N ; jamais « indéterminé » quand un état est servi.
5. « Prêt à envoyer ? » dit « À compléter » sans N : normal (D-ACAL-198).
6. Échec : deux N différents ou deux libellés contradictoires.

### ACAL938 — ancre de lestage (déjà PASS, contrôle court)
1. Onglet « Masse & lestage » d'un calepinage à toit plat, paramètres de lestage non saisis.
2. Cliquer « Aller aux réglages de lestage → ».
3. Attendu : URL `/calepinage/reglages#lestage-vitesse_vent_reference_m_s` (1er manquant), carte « Lestage » ouverte sur ce champ.
4. Échec : haut de page des réglages sans ancre.

### ACAL549 — pan sans module (phrase du 21/12)
1. Toit dessiné de 3 × 1,5 m ; retraits de rive, latéral et d'extrémité à 0,80 m.
2. Sous « Panneaux nécessaires » : « Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large, et le panneau en demande au moins … m (son petit côté) … ».
3. La suite dit quoi faire : « le retrait ne doit pas dépasser … m » seulement si le pan sans retrait peut recevoir le petit côté, sinon « il faudrait un panneau plus étroit ».
4. La barre d'état dit la même cause ; enregistrer, rouvrir : même phrase.
5. Retraits à 0 : la phrase disparaît dès qu'un module est posé.
6. Échec : « (toit ou obstacles) », « NaN », ou chiffres d'avant le changement.

### ACAL726 — palette de la carte jointe (c2b seul)
1. Scène avec un obstacle haut et des modules posés ; carte d'ensoleillement éteinte.
2. Expert → « Documents » → « Joindre la carte de chaleur ».
3. « Rapport d'ombrage » → « Télécharger », page 4.
4. Attendu : modules teintés rouge → jaune → vert, même échelle que la légende du rapport ; date de dépôt imprimée.
5. La carte reste éteinte à l'écran après le dépôt.
6. Échec : rampe bleu → or, ou deux rampes sur la même page.

### ACAL813 — optimiser pour juillet (après le 4/01 pour le balayage)
1. Champ au sol (onglet « Terrain » rempli : terrain 40 × 25 m, module 2,384 × 1,303 m), Expert, onglet « Optimiser ».
2. « Optimiser pour le mois de » = juillet, lancer.
3. Attendu : « X° orienté … pour juillet, Y° orienté … pour l'année : + N kWh en juillet ».
4. « Appliquer pour ce mois » : « Inclinaison X° et azimut Z° posés sur … : enregistrez le calepinage pour les conserver. » ; les deux valeurs du mois sont sur la surface balayée.
5. Rouvrir : la liste dit encore juillet ; « Toute l'année » redonne le comportement d'avant.
6. Échec : azimut remplacé par 180°, refus sans onglet existant, bouton de moins de 44 px.
7. Sans PVGIS : seul un « dernier balayage » déjà rangé peut être relu (étapes 3 à 5).

### ACAL815 — pompage direct contre réservoir
1. Calepinage pompage avec pompe retenue et résultat en cache ; Expert, onglet « Pompage ».
2. Sans heures : carte « Pompage direct » = « Non calculé … à remplir : Heures par jour où l'on tire l'eau » (lien).
3. Saisir 2 h : deux cartes avec « Débit de conception : … m³/h · Mois critique : … · Jours où l'eau manque : … ».
4. Attendu : débit direct supérieur au débit avec réservoir ; cartes empilées dans la colonne de 300 px (D-ACAL-282).
5. Échec : un chiffre avec des heures vides, ou des débits identiques sans motif.

### ACAL890 — mesure de la limite (poste avec carte graphique)
1. Pile au repos, un seul utilisateur : `CAL_PERF_ECRIRE=1 CAL_PERF_MARGE_PCT=<marge> npx playwright test e2e/calepinage-perf.spec.js`, trois passes.
2. Attendu : `calepinage-perf.limite.json` porte 500, 2 000, 5 000 et 10 000 dans `mesures`, date, commit, et `limite_modules` = plus grande taille sous le seuil.
3. Relire le diff puis rejouer sans la variable : vert.
4. Vérifier « Remplir automatiquement » sur un toit de plus de 500 modules : pas de refus si la limite mesurée est plus haute.
5. Échec : seule la ligne 500 reste, ou chiffre tapé à la main.

### ACAL1252 — pièce déjà au dossier (aucun geste en production)
1. Ouvrir `docs/audits/l5-calepinage/T5/dryrun-annee-moyenne-2026-11-26.md`.
2. Attendu : lecture seule, 4 lus, 0 concerné, 0 indéterminé, liste montrée au fondateur (D-ACAL-64).
3. Facultatif en local seulement : `manage.py acal_dryrun_annee_moyenne --dry-run` sur la pile de démo ; aucune écriture.
4. Sans `--dry-run`, la commande doit refuser.

### ACAL1253 — copie et onduleur repris
1. Calepinage avec onduleur désigné et déjà simulé ; « Dupliquer » vers un autre lead inventé.
2. Lire « Ce que la copie ne reprend pas ».
3. Ouvrir la copie, onglet « Matériel électrique » ou étape Électrique.
4. Attendu : même onduleur, mention « repris de l'original » ; même nombre de panneaux et kWc.
5. Comparaison de P50 déjà vue le 15/12 (7 983 = 7 983) : ne pas relancer de simulation.
6. Échec : « choisi à la main » ou onduleur différent sans motif.

### ACAL1280 — pièces de la coque (pas de preuve en direct)
1. `cd frontend && npx vitest run src/features/calepinage/atelier/Rail.test.jsx -t ACAL1280`.
2. Attendu : clavier et rôles verts.
3. Aucune couleur en dur dans `styles/calepinage/50-coque-atelier.css`.
4. Cocher sur cette sortie.

### ACAL1296 — alerte d'ombre
1. Calepinage avec obstacle haut et au moins un module sous le seuil société ; mode Guidé, étape « Panneaux », 1440 × 900.
2. Attendu : « N panneaux à l'ombre … », « Retirer ces N panneaux », « Garder », entière sans défiler.
3. « Garder » ferme sans écrire ; recharger puis « Retirer » : le compte baisse de N et s'enregistre.
4. Sans ombre : aucune alerte.
5. Échec : alerte sous la ligne de flottaison (défaut relevé le 20/12) ou présente sans panneau à l'ombre.

### ACAL1298 — planche de l'étape Panneaux
1. Même dossier, thème clair, mode Guidé, 1440 × 900.
2. Ordre attendu : « Étape 2 sur 5 », « Les panneaux », carte « Panneau » (menu), « Combien de panneaux ? » (2 cartes, « Recommandé »), « Sens de pose », alerte, « Raccorder les panneaux ».
3. Poser la capture à côté de `docs/audits/l5-calepinage/maquettes-v2/Panneaux.dc.html` à la même taille ; relecteur neuf.
4. Attendu : FIDÈLE, ou chaque écart listé avec sa correction chiffrée (ACAL1829).
5. En Expert, « Fiches équipements » reste accessible ; aucune clé technique en Guidé.
6. Échec : clé technique visible ou bloc manquant.

Données inventées partout (lead « Client Démo Nord », jamais un client réel). Base commune : pile locale, compte démo, un lead avec consommation, un calepinage avec 20 panneaux posés et enregistrés (les numéros 1898 / 1936 sont ceux du plan ; recréer s'ils n'existent pas). Aucun appel PVGIS. La carte satellite demande la clé MapTiler de la pile.

### ACAL1301 — Étape Schéma
1. Ouvrir `/calepinage/:id?onglet=schema` à 1440×900, calepinage aux chaînes raccordées.
2. Voir la planche, la légende, les câbles et le cartouche (Projet, Date, Version, Auteur remplis).
3. Basculer « Schéma détaillé » puis « Schéma en blocs » : le dessin change ; « Zoomer » et « Dézoomer » répondent.
4. Cliquer « Raccordement », changer une valeur : la note « Le schéma se redessine quand le raccordement change. » se vérifie sur la planche.
5. « Télécharger (PDF) » puis « DXF » (présent seulement avec un balisage) : deux fichiers ouvrables.
Échec si : planche vide, cartouche à blanc, téléchargement en erreur ou schéma inchangé après le raccordement.

### ACAL1302 — Tuiles de l'étape Résultats
1. Ouvrir `/calepinage/:id?onglet=production`, calepinage simulé avec consommation saisie.
2. Voir « Production la première année » en kWh, les mini-barres, « X kWh par kWc · année moyenne (P50) », les pastilles « Année basse … » et « Dans N ans … ».
3. Voir « De la consommation » (anneau) et « Pertes au total » avec « Dans / Hors de la plage habituelle ».
4. Sans valeur PVGIS : trois tuiles seulement, aucune tuile « Écart avec PVGIS » (D-ACAL-208).
5. Retirer la consommation et recharger : « — » avec motif et « Pourquoi ce chiffre ? ».
Échec si : un chiffre diffère entre tuile et détail, ou un 0 ou une valeur inventée s'affiche à la place de « — ».

### ACAL1307 — Étape Documents
1. Ouvrir `/calepinage/:id?onglet=documents`, calepinage enregistré et simulé.
2. Voir « Documents du projet », « Faits à partir de la version enregistrée à {heure}. », la note « Ces documents ne sont pas le devis… ».
3. Voir les 5 cartes : « Plan de pose pour l'équipe » (sélectionnée), « Schéma électrique », « Note de calcul », « Rapport d'étude », « Plan au format DXF », chacune « Prêt · PDF » ou « Il manque : … ».
4. Cliquer chaque carte : l'aperçu suit. « Télécharger : {titre} » sur chaque carte prête.
5. Mesurer titre 24 px et vignette 66×89 (D-ACAL-233). « Empreinte de la conception » absente en Guidé.
Échec si : un prix ou un prix d'achat apparaît dans un document, ou une carte « Prêt » ne se télécharge pas.

### ACAL1310 — Liste des calepinages
1. Ouvrir `/calepinage` à 1440×900 avec au moins 5 calepinages inventés (dont un sans responsable, un à relire).
2. Voir le titre « Calepinages », « N projet(s) », « Nouveau calepinage », les puces dont « Tous », « Mes calepinages », « Filtres ».
3. Carte : date lue en entier, signal, initiales avec nom complet au survol.
4. Jouer une puce, « Mes calepinages » et un filtre : le nombre suit ; refaire à 1024 et 390.
5. Planche v2 `Liste.dc.html` contre réel. Titre attendu 28 px seulement après fusion de `origin/lot69/titre-colonne` (34 px au bureau à la tête actuelle).
Échec si : date tronquée, compte faux, calepinage d'une autre société visible.

### ACAL1311 — Démarrage rapide
1. Ouvrir `/calepinage/reglages/demarrage-rapide` (société démo avec des réglages vides et un réglage déjà saisi).
2. Voir les colonnes Remplir, Réglage, Valeur proposée, Source, État ; « Aucune valeur publiée — à saisir par vous » où rien n'est publié.
3. Aucune phrase ne montre de clé entre accents graves ni d'identifiant ACAL (ancien FAIL).
4. La case non cochée se voit nettement (ancien FAIL) ; la ligne déjà saisie est « Déjà en place, non remplacé ».
5. « Saisir » ouvre la section par son début, même longue (ancien FAIL).
6. « Remplir les N réglages vides » : N lignes remplies, la valeur saisie intacte.
Échec si : une valeur existante est écrasée ou une valeur sans source est proposée.

### ACAL1313 — Relevé de visite
1. Ouvrir `/calepinage/:id/releve` à 390×844 (et WebKit).
2. Voir « Photos » N sur M, les catégories servies (dont « Drone / Oblique », « Depuis le sol »), « Boussole ».
3. Ajouter une photo : N monte. Saisir des mesures, « Terminer le relevé » : « Enregistrement… » puis « Relevé envoyé. ».
4. Recharger : valeurs et photos présentes.
5. « Voir en 3D » mène à `/calepinage/:id/client`.
6. Couper le réseau : « Hors ligne » s'affiche.
Échec si : une valeur saisie disparaît ou le compte de photos est faux.

### ACAL1314 — Vue « Montrer au client »
1. Ouvrir `/calepinage/:id/client` à 390×844 puis 1440×900, calepinage avec devis et simulation.
2. Voir le toit en 3D, Hiver / Été, « Glissez un doigt pour tourner autour » (souris : « Glissez pour tourner autour »).
3. Tuiles « panneaux », « kWh par an » avec la mention d'estimation, « de votre consommation ».
4. Aucun prix d'achat ni marge à l'écran. « Envoyer le lien » prépare un WhatsApp vers la page client ; sans devis il est grisé avec sa raison.
5. « Retour à l'atelier » (ou « Retour au relevé » si on vient du relevé).
Échec si : chiffre différent de l'étape Résultats, ou lien actif sans devis.

### ACAL1806 — Planches v1 / v2 / réel
1. Pile locale avec les données de démonstration, simulation présente (sinon Résultats non jugeable, comme le 20/12).
2. Lancer `frontend/e2e/calepinage-maquettes.spec.js` (cas « les quatorze écrans … tous comparés »).
3. Ouvrir les 14 fichiers `*-trio.png` sous `test-results/maquettes`.
4. Un relecteur neuf rend FIDÈLE / PROCHE / ÉLOIGNÉ par écran, avec chaque écart chiffré.
5. Comparer au 20/12 (0 FIDÈLE, 11 PROCHE, 3 ÉLOIGNÉ : Liste, Resultats, ResultatsIncomplet).
Échec si : moins de 14 planches, écran vide ou en erreur, ou spec rouge.

### ACAL1612 — Carte de texte sans dégradation inventée
1. Ouvrir un calepinage simulé, passer en « Expert », zone de toit tracée (clé MapTiler).
2. Colonne de droite : « Production estimée », « X kWh/an · simulation ».
3. Carte : « Année 1 ~X kWh/an (simulation). » ; avec une fiche de module à dégradation : « Dans la durée : Année N ~X kWh/an (projection de la simulation, …) ».
4. Module sans dégradation : « Production sur la durée : la fiche du module ne porte pas sa dégradation. ».
5. Sans projection : « Dans la durée : non estimée — la simulation ne l'a pas projetée. ».
Échec si : une valeur « dans la durée » apparaît alors que le serveur n'en sert pas.

### ACAL1713 — Planche sans norme électrique
1. Société sans norme électrique choisie ; calepinage sur un lead « Client Démo Nord » sans client, avec une batterie au devis.
2. Ouvrir `/calepinage/:id?onglet=schema` à 1440×900, puis « Télécharger (PDF) ».
3. Liste : panneaux, onduleur, batterie, protections (repère, désignation, quantité, sans calibre), barrette de terre.
4. Voir « Calibres et sections à calculer : aucune norme électrique choisie. » et « Nombre de batteries à calculer : le schéma ne le reçoit pas. ».
5. Bandeau sur 3 lignes au plus, rien de coupé à l'écran ni au PDF ; cartouche « Client Démo Nord ».
Échec si : un calibre ou une section chiffré apparaît, texte coupé, ou nom absent.

### ACAL1807 — Carte et tiroir au téléphone
1. Atelier à l'étape Panneaux, WebKit iPhone 13, 390×664 puis 390×844.
2. Mesurer la carte visible : au moins 299 px, toit entier.
3. Voir la poignée « Étape n sur 5 · titre », le bouton doré, la ligne de chiffres en bandeau.
4. La poignée replie et rouvre le tiroir ; le menu du module fait 64 px (D-ACAL-281).
5. Refaire à l'étape Toit et Électrique.
Échec si : carte sous 299 px, bouton doré hors écran, toit coupé.

### ACAL1809 — Deux entrées visibles au doigt
1. 390×844 tactile : « Relevé » et « Montrer au client » visibles sans défiler, chacune à un toucher.
2. 1440×900 souris : « Montrer au client » seul dans la barre.
3. 1180×820 tactile : ouvrir « Plus », les deux entrées y sont (P89-9, D-ACAL-328) ; amender le texte avant de cocher.
4. « Relevé » mène à `/calepinage/:id/releve`, « Montrer au client » à `/calepinage/:id/client`.
5. Refaire 390×844 en WebKit (non vu le 21/12).
Échec si : une entrée absente au téléphone, hors écran, ou cible qui n'ouvre rien.

### ACAL1810 — Relevé hors ligne
1. WebKit iPhone 13, ouvrir `/calepinage/:id/releve`, puis `setOffline(true)`.
2. Saisir 12,4 × 8,6, pente 22, orientation 160, précision 10 ; « Terminer le relevé ».
3. Voir « Relevé gardé sur cet appareil : il partira au retour du réseau. ».
4. `setOffline(false)`, attendre 6 s : « Relevé envoyé. ».
5. GET `releve/` du calepinage renvoie 12,4, 8,6, 22 et 160 ; une seule écriture.
6. Ne pas recharger hors ligne (pas de service worker) : clause à noter non jouée.
Échec si : saisie perdue, erreur rouge, ou double envoi.

### ACAL1905 — Réponse lente
1. Pile ralentie : réponses de 5 à 17 s ; plus de 20 s sur l'enregistrement.
2. Ouvrir Résultats en Guidé : « Calcul en cours… » puis le résultat, sans erreur.
3. Modifier la pose, « Enregistrer le calepinage » (ou « Enregistrer la conception » avec devis à jour).
4. Attendre : finit « Enregistré à HH:MM », aucune invitation à réenregistrer.
5. Vérifier côté API que le document n'a été écrit qu'une fois.
6. Même ralentissement sur le bouton de devis : relecture, pas de doublon.
Échec si : toast d'erreur alors que le serveur a enregistré, ou deux écritures.

### ACAL1516 — Couleurs des chaînes sur les modules
1. Calepinage avec 20 panneaux posés ET ENREGISTRÉS ; recharger la page.
2. Étape « Électrique » : « Raccorder automatiquement » (confirmer si demandé) : 2 chaînes de 10.
3. Chaque module porte la couleur de sa chaîne et l'étiquette « Chaîne 1 » / « Chaîne 2 » est posée.
4. Comparer module par module avec la légende puis avec le schéma : mêmes couleurs, 10 et 10.
5. Retirer l'affectation d'un module : il redevient neutre (gris).
6. 1440×900 en Chromium puis WebKit.
Échec si : couleur d'un module différente de la légende, module affecté gris, ou couleurs perdues au rechargement.

# Preuves à jouer G7 — tête 92cf61fe84

Communs à tous : société de démonstration, lead INVENTE « Preuve-G7 Toit » (facture 1 200 MAD/mois, repère à Casablanca), jamais un vrai client. Aucune requête PVGIS : les simulations se jouent avec un client météo rejoué (`test_calx5_simulation._ClientRejoue` en shell, ou le montage du 20/12). Aucun chiffre ci-dessous n'a été rejoué par cette passe.

### ACAL1518 — Fixation contenue, quantités françaises
- Dossier : calepinage neuf « Preuve-G7 Toit », toit 10 × 7 m, 6 panneaux, enregistré.
- S'il n'y a aucun système : lien « Saisir un système » (`/calepinage/reglages/fixation`), système inventé « G7 rail » avec un composant en mètres.
- Atelier, « Expert », Panneaux, onglet « Fixation » : choisir le système, « Appliquer », recharger.
- Voir : liste du système et « Télécharger le classeur (nomenclature incluse) » dans la colonne ; une ligne par composant, quantité en tête, virgule décimale (forme « 13,24 m »).
- Echec : point décimal, débordement horizontal, bouton hors colonne.

### ACAL1721 — DXF numéroté avec pan et chaîne
- Dossier : même calepinage, chaînes affectées (Électrique, « Raccorder automatiquement »), enregistré ; un second sans chaîne.
- Documents, carte « Plan au format DXF » : lire la description (« … avec son pan et sa chaîne … »), bouton « Télécharger : Plan au format DXF ».
- Ouvrir avec ezdxf : un INSERT `MODULE_POSE` par panneau, attributs `PAN`, `N`, `CHAINE` remplis ; calque MODULES toujours présent.
- Sans chaîne : `CHAINE` vide ; la carte ne promet pas la chaîne et affiche « Affectez les chaînes à l’étape Électrique pour que le plan les porte. » (ou « Enregistrez le calepinage pour que le plan porte les chaînes. »).
- Echec : polylignes anonymes, chaîne devinée, promesse de chaîne sans chaîne.

### ACAL1726 — Documents : aperçu, pastille, flèche, bandeau
- Dossier : calepinage enregistré et simulé (météo rejouée), mode « Guidé » clair, 1440 × 900, étape Documents.
- Voir : colonne d'aperçu avec la première page de la pièce choisie, « Aperçu » et « Télécharger » ; chaque carte a sa pastille (« Prêt · PDF », « Il manque : … », « Pas encore prête ») ; « Générer le devis » porte la flèche ; note « Ces documents ne sont pas le devis… » visible sans défiler.
- Cliquer une autre carte : l'aperçu la suit, la carte prend le filet bleu nuit.
- Planche à côté de `maquettes-v2/rendu/Documents.png` jugée par un relecteur neuf ; largeur 700 px acceptée (D-ACAL-313).
- Echec : « Aperçu » seul en nouvel onglet, bandeau sous le pli, pastille absente.

### ACAL1829 — Panneaux v2
- Dossier : calepinage 11 panneaux dont 2 ombrés (obstacle haut), 1440 × 900, étape Panneaux.
- Voir : cartes « Couvrir la facture » et « Le plus de panneaux » (~340 × 78, rayon 14, titre Archivo, choisie = filet 2 px) ; « Sens de pose » avec pictogrammes ; légende ~268 × 56 avec bornes « accès solaire N % » / « plein soleil 100 % » ; vignette à gauche du module.
- Changer la cible de carte : le filet suit. Cible hors des deux : « Pose actuelle : N panneaux ».
- Mesurer contre `maquettes-v2/Panneaux.dc.html` ; noter l'alerte d'ombre sous le pli (écart connu, 58 px) avec sa correction chiffrée.
- Echec : écart mesuré non listé.

### ACAL1830 — Électrique v2
- Dossier : 11 panneaux, onduleur 10 kW de démonstration, 2 chaînes, 1440 × 900, étape Électrique.
- Voir : « Prêt à envoyer ? » en tête (~340 × 104, fond crème, rayon 14) avec « Régler » ; sous-titre « … · proposé pour N panneaux », sans « En stock » ; carte « Schéma électrique » ; contrôles dépliés, un seul compte.
- Sur la carte : « Chaîne 1 » / « Chaîne 2 », légende en bas à gauche, barre rayon 18, « Raccorder automatiquement » avec pictogramme (44 px de haut, rayon 12, 13 px).
- Echec : second compte « N bons », bouton sans pictogramme, carte Prêt sous l'onduleur.

### ACAL1833 — Résultat incomplet v2
- Dossier : calepinage simulé avec au moins une perte non renseignée, 1440 × 900, étape Résultats (météo rejouée).
- Voir : « Production la première année · au plus », pilule « Plafond », kWh avec séparateur de milliers lisible, « N étapes sur M » en segments, pastilles des manques.
- « Ce qui est déjà sûr » 2 × 2 : « Panneaux », « Puissance », « Raccordement » (« Conforme » seulement après raccordement, sinon « à renseigner »), « Ombres proches ».
- Sous les cartes « Indice de performance » et « Années basses » ; à droite « Pour un résultat complet », « Renseigner », « Démarrage rapide » avec « Voir les valeurs ».
- Cliquer un « Renseigner » : arrive au champ. Echec : « Conforme » avant l'électrique, valeur inventée.

### ACAL1834 — Documents v2 (trois colonnes)
- Même dossier et écran que 1726, à côté de `maquettes-v2/Documents.dc.html` au même état.
- Voir : contrôles, grand aperçu 320 px, liste 386 px ; cartes rayon 16 avec un seul pictogramme de téléchargement ; titre 24 px ; anneau de progression près de la pastille « Prêt à envoyer ? » ; note bleu clair sous l'aperçu.
- Mesurer les largeurs : la colonne de gauche à 700 px à 1440 × 900 est acceptée (D-ACAL-313).
- Echec : deux colonnes, deux boutons texte par carte, autre écart non listé.

### ACAL1835 — Tablette
- Dossier : calepinage 30 panneaux enregistré, WebKit 1180 × 820 tactile, étape Panneaux.
- Voir : panneau flottant à droite (344 px), pas de tiroir ; bandeau flottant ; rail en tuiles ; deux cartes chiffrées ; barre soleil et légende côte à côte ; bouton de pied 56 px rayon 15.
- Compter les contrôles visibles et les consigner (plafond = compte mesuré propre, D-ACAL-285).
- Echec : tiroir en bas, cartes vides, cartes coupées sans signe de défilement.

### ACAL1836 — Relevé téléphone
- Dossier : calepinage à toit dessiné 12,4 × 8,6, WebKit iPhone 13, `/calepinage/<id>/releve`.
- Voir : plan coté en tête, feuille qui le recouvre, barre de photos en segments, « Longueur » / « Largeur » préremplies, aide « ? » « D’où viennent ces cotes ? », bouton « Boussole » avec pictogramme, « Terminer le relevé ».
- Couper le réseau, prendre une photo : vignette de la photo avec « à envoyer » ; réseau rétabli : envoyée.
- Echec : photo hors ligne sans vignette, cote préremplie envoyée comme mesurée. Lister les écarts mineurs restants.

### ACAL1837 — Montrer au client, téléphone
- Dossier : calepinage enregistré (4 panneaux), WebKit iPhone 13, `/calepinage/<id>/client`, sans devis lié.
- Voir : attente « La vue 3D se prépare… » (pas le plan brut) ; puce titre en haut ; « Glissez un doigt pour tourner autour » ; « Retour à l’atelier » ; « Envoyer le lien » grisé avec « Aucun devis n’est lié à ce calepinage… ».
- Sans résultat : aucun kWh, mention « Les montants figurent dans le devis. » ; simulé : « N kWh par an » + « Estimation ».
- Echec : un prix, un montant, un kWh non servi.

### ACAL1838 — Présentation grand écran
- Dossier : même calepinage simulé, 1440 × 900 souris, `/calepinage/<id>/client`, contre `maquettes-v2/Presentation.dc.html`.
- Voir : puce projet en haut à gauche, « Glissez pour tourner autour », « Retour à l’atelier » et « Envoyer le lien » en haut à droite, carte héros à droite, barre soleil pleine largeur avec lecture, « Soleil », curseur, « Hiver » / « Été ».
- Jouer la lecture et le curseur : bornes = lever / coucher du jour choisi.
- Echec : prix, rail de l'atelier, curseur fixe 6 h - 21 h.

### ACAL1839 — Scène 3D présentable
- Même dossier en 30 panneaux, WebKit iPhone 13 puis 1440 × 900, attendre la 3D (noter la durée).
- Voir : murs clairs, toit coloré, panneaux bleu nuit à cellules et cadre clair, ciel dégradé, halo du soleil.
- Revenir à l'atelier : matériaux de travail inchangés ; légende d'ensoleillement allumée : teintes présentes.
- Echec : boîte grise à dalle noire, à tout instant entre 9 et 30 s.

### ACAL1984 — Panneaux teintés
- Dossier : 11 panneaux simulables, machine AVEC carte graphique, étape Panneaux puis Électrique.
- Voir : Panneaux : chaque panneau à la teinte de son ensoleillement (cellules visibles, jamais noir plein) ; Électrique : couleur de sa chaîne, « Chaîne 1 / 2 ».
- Sans GPU : relever l'erreur WebGL éventuelle et la couleur d'un pixel.
- Echec : un panneau en (0,0,0).

### ACAL1501 — Production stable à la réouverture
- Dossier : toit plat 10 × 7 m, 6 panneaux de 710 Wc, lead à 1 200 MAD, cheminée de 3 m à 1 m au sud de la rangée.
- Étape Panneaux : relever la puce « Production · estimation … hors ombres proches » et la phrase d'ombre de la cheminée ; « Enregistrer » ; attendre ; relever « Production · simulation ».
- Recharger, relever à l'ouverture et à t + 15 s : mêmes kWh, ombre de la cheminée toujours dite.
- Deux chiffres de nature différente ne portent pas la même étiquette.
- Echec : saut de valeur après rechargement (ancien cas 1 883 -> 7 351 kWh/an), ombre disparue.

### ACAL2019 — Un seul moteur
- Dossier : calepinage avec lead « Preuve-G7 Toit », société au niveau de règles 15, pose complète simulée.
- Ajouter ou retirer UN panneau, enregistrer ; attendre la relance du moteur ; puis étape Résultats : « Relancer la simulation » ou « Recalculer ».
- Voir : historique de la fiche du lead « pose enregistrée sur le calepinage » ; taille de la fiche = compte de la pose ; même production P50 sur la fiche et aux Résultats ; relu après rechargement.
- Au journal des jobs : aucune tâche `simuler_calepinage` directe pour ces deux gestes.
- Noter que variante, sans lead, appel d'offres gardent le chemin direct.

### ACAL2026 — Plan par défaut sans calepinage
- `manage.py shell`, base de démonstration avec catalogue ; compter `Calepinage.objects` avant.
- `from apps.calepinage.services.plan_par_defaut import simuler_plan_par_defaut` et `from apps.calepinage.tests.test_calx5_simulation import _ClientRejoue`.
- `simuler_plan_par_defaut(company, 33.5731, -7.5898, 21.6, client=_ClientRejoue())` puis avec `pente=18` (fournir `materiel=` / `reglages=` comme `test_plan_par_defaut.py` si le catalogue ne porte pas les fiches).
- Voir : production annuelle et 12 mois, `version_moteur` identique à une pose, `pente_deg` 20 avec supposition `pente_supposee`, puis 18 sans elle ; deux appels identiques ; même compte d'objets après.
- Echec : écriture en base, pente non dite, appel réseau PVGIS.
