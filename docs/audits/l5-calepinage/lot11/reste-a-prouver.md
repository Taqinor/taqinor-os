# Reste à prouver en direct — 98 tâches du lot 10 non cochées (campagne L5 calepinage), 2026-12-04

Tête à rejouer : `37f9acc0e` (branche `dev-lot11`). Inventaire en lecture seule : rien n'a été lancé contre la pile de revue (elle se reconstruit). Aucun montant ni nom de client. Source des 127 tâches : `docs/audits/l5-calepinage/lot11/preuves-a-jouer.md`. Cochées : 29, par `docs/audits/acceptation/ACAL/2026-12-04-89ca26be9.md` (champ `couvre`).

## Comptes (vérifiés par commande)

**98 tâches non cochées** = 93 `- [ ]` + 5 `- [BLOCKED…]` au plan (ACAL1331, ACAL1448, ACAL1606, ADEV149, ADEV155) ; 127 − 29 cochées = 98.

| État | Tâches |
|---|---|
| jamais jouée | 43 |
| partielle | 27 |
| défaut corrigé au lot 11 à rejouer | 22 |
| défaut NON corrigé | 4 |
| contestée | 2 |
| **Total** | **98** |

Commandes (depuis la racine du dépôt) :

```
grep -o '^| \(ACAL\|ADEV\)[0-9]*' docs/audits/l5-calepinage/lot11/preuves-a-jouer.md | sed 's/| //' | sort -u > /tmp/ids.txt
grep -hE '^- \[[^]]*\] (ACAL|ADEV)[0-9]+ ' docs/plans/PLAN_AUDIT_*.md | grep -F -f <(sed 's/^/] /;s/$/ /' /tmp/ids.txt) | cut -c1-5 | sort | uniq -c
#   93 « - [ ] », 5 « - [BL », 29 « - [x] »
grep -E '^\| (ACAL|ADEV)[0-9]+ \|' docs/audits/l5-calepinage/lot11/reste-a-prouver.md | awk -F' [|] ' '{print $4}' | sort | uniq -c
#   comptes par état du tableau ci-dessous
```

**Lecture des états.** *jamais jouée* : aucune trace de verdict utile (non jouée, file de calcul bloquée, ou jouée sans pouvoir conclure). *partielle* : une partie de la clause est vue, le reste est nommé. *défaut corrigé au lot 11 à rejouer* : un défaut constaté (triage ou trace) ou une clause non tenue a un commit de correction dans `origin/main..HEAD` ; à rejouer sur la tête, pas sur l'état d'avant. *défaut NON corrigé* : défaut constaté, aucun commit de correction. *contestée* : le défaut relevé était une erreur du relecteur ; la tâche reste non prouvée.

**Ce que je n'ai PAS vérifié.** L'état « corrigé » se lit sur les titres des commits de `git log origin/main..HEAD` et sur la trace L11b (pile à `21439813e`), pas sur un rejeu de la tête. L'état du catalogue de la pile (pompe ou kit sans prix, module sans dégradation ou sans NOCT, système de fixation, onduleurs) n'a pas été relu. Les sorties des jobs CI du lot « CI » n'ont pas été lues. La durée d'une simulation sur la tête (lane durée, comparaisons météo bornées) n'a pas été mesurée : les 111 à 114 s de S1 datent de `21439813e`, plafond 120 s.

## 1. Tableau — une ligne par tâche non cochée

| id | plan | surface | état | clause(s) encore à voir | pour la jouer | lot |
|---|---|---|---|---|---|---|
| ACAL450 | CALEPINAGE | atelier | partielle | La clause « aucun conseil servi ⇒ aucune carte » : jamais vue (le cas avec obstacle, 2 codes sur 5, est vu). | Calepinage toit plat SANS obstacle, Expert, « Remplir » (moteur seul, pas de simulation). | T1 |
| ACAL982 | CALEPINAGE | autre (garde CI) | jamais jouée | La garde fait échouer la CI quand une grandeur prend deux valeurs sur deux surfaces ; rien à voir à l'écran. | Sortie du job CI ; rejeu indirect S1-005 / S1-018 : pas de geste sur la pile. | CI |
| ACAL984 | CALEPINAGE | autre (garde CI) | jamais jouée | La garde fait échouer la CI quand un document dessine ou compte autre chose que la conception enregistrée. | Sortie du job CI ; rejeu indirect REV-COUTURE : pas de geste sur la pile. | CI |
| ACAL1001 | DEVIS | PDF devis | jamais jouée | [GATED] Le plan attend la lecture, par le fondateur, de la liste des écarts ACAL1000 sur une copie de ses devis. | Niveau de règles 15 activé et lecture du fondateur : ni l'un ni l'autre sur la pile. | IMP |
| ACAL1204 | GENERATEUR | générateur | jamais jouée | Aperçu sans aucune ligne panneau : aucun retour sur investissement chiffré. Jouée une fois, sans conclure : aperçu indisponible (56 s côté serveur contre abandon à 20 s côté écran, hôte saturé). | Lead d'essai résidentiel, générateur, aperçu ; hôte non saturé (aucune simulation en cours). | T6 |
| ACAL1205 | GENERATEUR | générateur | jamais jouée | « Auto-remplir » compose avec la taille « avec batterie » du moteur horaire, jamais « sans » faute d'attendre l'étude. | Générateur sur un lead avec factures ; aperçu qui répond ; comparer le total composé à la taille servie. | T6 |
| ACAL1209 | GENERATEUR | générateur | jamais jouée | Un lead de Casablanca ouvre le générateur sur « Lydec » ; un changement à la main est gardé après enregistrement. | Un lead de Casablanca (sinon en créer un sur la copie) ; générateur ; enregistrer. | T6 |
| ACAL1211 | GENERATEUR | générateur | partielle | Le champ manquant est nommé (« Facture Hiver/Été (MAD/mois) ») : lien vu. La branche « graphique masqué » de l'aperçu n'a jamais été rendue. | Lead résidentiel SANS facture hiver/été ; générateur ; aperçu. | T6 |
| ACAL1212 | GENERATEUR | générateur | jamais jouée | « Auto-remplir » d'un devis Industriel ouvert depuis ?lead= compose par l'étude C&I, jamais par la branche résidentielle. Jouée : « Le moteur C&I n'a retenu aucune taille », lignes non composées (prix C&I absents). | Prix C&I posés au catalogue (écriture), puis lead C&I et devis Industriel ?lead=. | E3 |
| ACAL1213 | GENERATEUR | générateur | jamais jouée | « Les deux options » : le tableau montre le retour au dixième (« 5,1 ans »), comme la carte et le PDF, plus de « 6 ans » à côté. | Lead C&I, aperçu « Les deux » (prix C&I posés). | E3 |
| ACAL1214 | GENERATEUR | générateur | jamais jouée | Postes et omissions de l'économie C&I par leur libellé de métier, jamais par leur clé ni un code de décision. | Aperçu / économie C&I d'un lead C&I (prix C&I posés). | E3 |
| ACAL1217 | MOTEUR | PDF devis | défaut corrigé au lot 11 à rejouer | PDF une page : adresse sans ville répétée, téléphone formaté, y compris pour un brouillon SANS aucune ligne (5f0df75a4, ea0d69fae) ; le devis envoyé garde son texte brut. | Un brouillon résidentiel sans ligne et un avec lignes ; PDF une page ; comparer à un devis déjà envoyé (identique avant/après). | T7 |
| ACAL1223 | DEVIS | autre (contrat) | jamais jouée | Contrat seul : `retour_dixieme_ans` et `postes[].libelle` dans l'échantillon ; le plan dit « Preuve en direct : n/a », preuve portée par ACAL1224 (cochée) et ACAL1213. | Rien à jouer : `check_api_shapes.py` ; la vue vient d'ACAL1224 et d'ACAL1213 (lot E3). | CI |
| ACAL1227 | DEVIS | API | partielle | Alerte « facture d'été non prise en compte » servie (vue). Manquent : « aucun chiffre ne change » (avant/après) et « jamais imprimée au PDF ». | Lead C&I avec facture d'été déclarée ; étude C&I avant/après ; PDF. | E3 |
| ACAL1228 | DEVIS | générateur | jamais jouée | Le lead gagne sur les horaires d'une étude C&I à la réapplication, et la taille n'est pas recalculée (dit à l'écran). Jouée : aucun brouillon C&I constructible (409, prix C&I absents). | Prix C&I posés au catalogue (écriture) ; brouillon C&I existant. | E3 |
| ACAL1233 | DEVIS | lead | partielle | L'historique du lead écrit « il y a … » avec l'heure réelle (acceptation à 15 h 20) : seule l'API a été lue, la capture ne montre que des dates. | Lead avec un devis accepté à une heure non nulle ; fiche, historique ; fuseau du navigateur. | T7 |
| ACAL1234 | LEAD | lead | partielle | `lead_valeurs_modifiees` lu à l'API ; manquent : bannière sur le devis après modification du lead, et « estampille ancienne ⇒ rien ». | Lead C&I avec un devis C&I existant ; modifier un champ pro (horaires) ; rouvrir le devis. | E3 |
| ACAL1235 | LEAD | lead | défaut corrigé au lot 11 à rejouer | Historique du lead : plus d'avatar « ? » sur les jalons sans auteur (b3a114a02 ; rejoué TIENT sur 21439813e) ; reste « Devis signé … — par <auteur> » à relire sur la tête. | Un lead dont le devis a été envoyé automatiquement puis signé. | T7 |
| ACAL1236 | DEVIS | PDF devis | jamais jouée | Un 502 isolé pendant la génération ne laisse pas le dialogue PDF attendre pour toujours ; l'échec est dit après plusieurs sondages manqués. | Plan : redémarrer le conteneur Django pendant la génération (pile à l'arrêt pour les autres) ; ou 502 injecté sur `etat-pdf` par le navigateur. | E2 |
| ACAL1237 | DEVIS | API | jamais jouée | À l'envoi, la base de production de la pose réelle d'un devis résidentiel sans consommation connue est rangée et relue. | Un devis de niveau 15 : `regles_calcul` est en lecture seule à l'API, niveau courant 14. | IMP |
| ACAL1238 | DEVIS | API | jamais jouée | Devis de niveau 15 dont on change la quantité de panneaux : la ligne « kit de fixation » ne doit jamais régresser. | Un devis de niveau 15 : introuvable et non fabricable sur la pile. | IMP |
| ACAL1239 | DEVIS | atelier | partielle | Économie de l'atelier (sans devis lié) comparée à celle du PDF après « Générer le devis » : lecture de l'atelier faite, devis jamais généré (6 points à régler le bloquaient). | Calepinage lié à un lead, dossier électrique réglé jusqu'à « Prêt à envoyer » ; crée un devis brouillon (jamais envoyé). | T3 |
| ACAL1240 | DEVIS | page publique | jamais jouée | La page publique de la vue 3D n'affiche plus les modules des pans déjà équipés (drapeau `existant`). | Site public (`apps/web`) absent de la pile ; aucun devis d'extension envoyé avec pan existant. | IMP |
| ACAL1243 | LEAD | lead | défaut corrigé au lot 11 à rejouer | Fiche du lead : plus de toast « La connexion a expiré » au rafraîchissement (c0959d9e3 rend la relecture de l'historique silencieuse). | Lead ouvert, rafraîchir ; l'hôte lent aggrave le symptôme : l'observer 2 fois. | T7 |
| ACAL1244 | LEAD | lead | partielle | PATCH 22 h → 6 h accepté, 8 → 8 refusé, 0 → 24 accepté (vus). Manquent : une étude de 8 h et le questionnaire public. | Devis C&I auto (prix C&I posés) ; questionnaire public : site public absent de la pile. | E3 |
| ACAL1245 | TRANSVERSE | lead | jamais jouée | Le sélecteur d'attribution affiche le responsable servi même si la liste des utilisateurs n'est pas chargée. | Un compte Responsable sans droits `crm_*` : inexistant ; à créer (écriture comptes / rôles). | E2 |
| ACAL1256 | GENERATEUR | générateur | jamais jouée | « Aucune pompe ne sera chiffrée au devis » seulement si la pompe retenue est sans prix. | Lead agricole pré-dimensionné (HMT, débit) ; une pompe sans prix retenue (écriture catalogue si absente ; état du catalogue non vérifié). | E1 |
| ACAL1257 | DEVIS | autre (contrat) | jamais jouée | Contrat puis service de `tailles[].articles_sans_prix` ; plan : « Preuve en direct : n/a — servi ; preuve portée par ACAL1258 ». | Rien à jouer : tests du contrat ; la vue vient d'ACAL1258 (lot E1). | CI |
| ACAL1258 | GENERATEUR | générateur | jamais jouée | Chaque carte de taille du pompage nomme l'article sans prix, au lieu d'un « prix à renseigner » nu. | Lead agricole ; un kit avec un article sans prix (structure au sol sans prix) ; écriture catalogue si absent. | E1 |
| ACAL1259 | GENERATEUR | générateur | défaut corrigé au lot 11 à rejouer | Pompe existante au débit déclaré : libellé « estimation · débit déclaré par vous » (vu) ; production servie et cause vraie (0085144c9 ; elle restait absente). | Lead agricole avec pompe existante en CV et débit déclaré ; générateur agricole. | T6 |
| ACAL1260 | DEVIS | générateur | défaut corrigé au lot 11 à rejouer | Plaque de la pompe actuelle : kW tiré des CV, alimentation, heures de pompage repris du lead (94524351c ; le kW restait vide). | Lead agricole avec CV et triphasé saisis ; générateur agricole. | T6 |
| ACAL1269 | LEAD | lead | partielle | Fiche d'un lead de pompage : plus de « Toit non épinglé » ni « Facture manquante » ; vu : pastille « Prêt à deviser » seulement ; la lecture clause par clause n'a pas été faite. | Un lead de pompage au gasoil (sur la pile, deux leads agricoles dont un seul porte « Prêt à deviser »). | T7 |
| ACAL1271 | LEAD | autre (iPhone réel) | jamais jouée | « Dessiner le toit » ouvre l'onglet pré-ouvert sans `window.open` après requête (Safari iOS). | Un vrai iPhone : la pile ne le prouve pas. | IMP |
| ACAL1276 | DEPLOY | autre (menu ERP) | contestée | Jouée sur /calepinage/:id, route sans menu ERP (relecteur à tort) ; la tâche vise le menu latéral replié entre 769 et 900 px et la barre du haut sans icônes superposées. | Une route AVEC menu (liste des calepinages, leads) à 820 × 1180. | T5 |
| ACAL1286 | CALEPINAGE | atelier | jamais jouée | Les six specs de bout en bout réalignées sur la coque : spec jamais lancée ; plafond de contrôles dépassé à la mesure directe. | Specs Playwright du dépôt lancées depuis le poste contre la pile (la pile n'embarque pas de config de test), avec la base relevée par ACAL1293. | T1 |
| ACAL1293 | CALEPINAGE | atelier | défaut NON corrigé | Étape Toit guidée : au plus 33 contrôles ; mesuré 36 (tri : défaut réel, tâche non construite). Le champ d'adresse hors toit est voulu (erreur du relecteur). | Calepinage 1 pan avec toit TRACÉ, Guidé, étape Toit, 1440 × 900 ; mesure `mesurerPremierEcran`. | T1 |
| ACAL1331 | CALEPINAGE [BLOCKED] | atelier | défaut corrigé au lot 11 à rejouer | La pose suit la facture (6 visés, pas 15 ; pas 30 sur toit plat) sur un lead sans position (f5948832f). Cas voisin vu en L11 (lead sans position, 6 panneaux) ; la clause du plan reste à rejouer. | Lead sans position avec factures ; calepinage neuf ; « Créer le toit » ; toit plat. | T3 |
| ACAL1347 | CALEPINAGE | atelier | jamais jouée | Le glissé de 500 modules tient sous 200 ms hors charge (3 passes, médiane) : jamais mesuré. | `calepinage-perf.spec.js` ou script de glissé sur un toit rempli à 500 modules ; hôte au repos (il était à 100 % de CPU). | T2 |
| ACAL1426 | CALEPINAGE | autre (CI e2e) | jamais jouée | `frontend/e2e/calepinage-visuel.spec.js` existe et couvre liste, atelier… avec ses images de référence. | Run du job e2e en CI : pas de geste sur la pile. | CI |
| ACAL1448 | CALEPINAGE [BLOCKED] | atelier | défaut corrigé au lot 11 à rejouer | 15 posés pour une cible de 6 et Panneaux / Électrique « fait » sans geste : même racine qu'ACAL1331 (corrigée). Reste ouvert : D-ACAL-76 ne cite toujours pas le constat T2-F2-TOIT-a-001. | Comme ACAL1331, puis « 2 pans » et « Créer le toit » sur le même lead ; relire `decisions.yml` D-ACAL-76. | T3 |
| ACAL1532 | CALEPINAGE | atelier | partielle | La phrase de seuil est vue ; après rechargement l'alerte d'ombre est absente sans explication. | Calepinage enregistré avec obstacle et panneaux ombrés ; rouvrir. | S2 |
| ACAL1552 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Enregistrer sans geste n'écrit rien : `modifie_le` inchangé (8d32ccdf0 ; TIENT sur 21439813e) ; les 55 panneaux relus et le hash de pose inchangé étaient déjà vus. | Calepinage enregistré (50 panneaux ou plus) ; deux « Enregistrer » sans geste ; relever `modifie_le` et le hash de pose. | T2 |
| ACAL1606 | CALEPINAGE [BLOCKED] | atelier | jamais jouée | La perte envoyée à PVcalc exclut les étapes que PVGIS modélise déjà (réflexion, température…) : comparaison PVGIS à pertes comparables. | Une simulation terminée sur un calepinage frais ; lire la validation (c7a6949f1 ; lane durée). | S1 |
| ACAL1608 | CALEPINAGE | atelier | jamais jouée | Un lead à facture connue sans consommation saisie nourrit la simulation (`courbe_origine` = facture). | Calepinage d'un lead avec facture mais sans consommation ; une simulation. | S2 |
| ACAL1620 | CALEPINAGE | atelier | jamais jouée | À la réouverture, le panneau Accès solaire lit l'obstacle enregistré de 3 m. | Calepinage avec obstacle de 3 m, enregistré puis rouvert ; lecture à 12 s ; simulation peut être requise. | S2 |
| ACAL1629 | CALEPINAGE | atelier | jamais jouée | Plus de nom d'exception Python au balayage Optimiser ; la météo permise est dite avant de lancer (le motif de dépassement est maintenant en mots : 44ee1e9f8). | Balayage Optimiser sur un calepinage simulable ; fenêtre météo pluriannuelle ; un job de calcul. | S2 |
| ACAL1630 | CALEPINAGE | atelier | partielle | « Ce qui est supposé » à l'étape Résultats : entrevu sur un résultat ancien ; la section Expert › Production et son absence sont à lire clause par clause. | Calepinage simulé (Guidé et Expert) ; lire la longueur de chaîne de dossier. | S1 |
| ACAL1631 | CALEPINAGE | atelier | partielle | Consommation à l'étape Résultats : seul le cas « sans courbe » est vu (il dit pourquoi) ; le cas avec courbe non. | Calepinage simulé d'un lead avec consommation saisie. | S1 |
| ACAL1634 | CALEPINAGE | atelier | partielle | Fiche sans dégradation : « production dans 25 ans : la fiche… » vu (libellé différent du texte du plan). La moitié « avec dégradation » n'est pas jouée. | Un module dont la fiche porte une dégradation annuelle (écriture catalogue si aucun) ; résultats simulés. | E1 |
| ACAL1638 | CALEPINAGE | atelier | jamais jouée | « Le devis annonce » lu à l'étape Résultats guidée quand un devis est lié. | Calepinage simulé lié à un devis brouillon : aucun n'existait, simulation jamais finie. | S1 |
| ACAL1641 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Le survol d'un module dit sa chaîne même sans obstruction saisie (8b3bc8739 ; l'infobulle disait « non renseigné » seule). | Calepinage avec affectation de chaînes servie, sans obstruction ; 4 survols. | T1 |
| ACAL1643 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Les douze barres de « Mes factures » se lisent entières à 1440 × 900 et à 375 (523b99b53 : « F » / « E » + légende ; « facture » était coupé en milieu de mot). | Atelier Consommation ; lead avec 12 factures ; fenêtres 1440 × 900 puis 375. | T5 |
| ACAL1644 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Déclaration batterie : champs lisibles et touchables, refus dit en mots, sans chemin technique dans le toast (c37f3ce3b, e093def12). | Onglet Batterie ; provoquer un refus (puissance continue). | T4 |
| ACAL1645 | CALEPINAGE | atelier | partielle | Charge à venir « Climatisation » : « postée, enregistrée » non prouvé (le script cherchait « climatisation » au lieu de `"type":"clim"`). | Onglet Production, ajouter la charge ; relire le corps POST du layout et le `roof_layout` relu. | T4 |
| ACAL1646 | CALEPINAGE | atelier | jamais jouée | Une charge ignorée par le serveur est nommée à l'onglet Production (« Voiture… »). | Calepinage simulé avec une charge à venir que le serveur ignore. | S1 |
| ACAL1650 | CALEPINAGE | atelier | jamais jouée | Réglages météo vides : « Pour un résultat complet » et la pastille du rail citent le vrai blocage. | Vider les réglages météo de la société (écriture, partagée) puis les remettre. | E2 |
| ACAL1652 | CALEPINAGE | atelier | jamais jouée | L'étape « mppt » se lit « Plage de tension de l'onduleur » et un champ manquant n'est listé qu'une fois. | Cas où le thermique est omis (fiche module sans NOCT/Uc, écriture catalogue) : non atteignable sur les calepinages actuels. | E1 |
| ACAL1655 | CALEPINAGE | atelier | contestée | Motifs des 26 étapes en français de métier : le défaut relevé était une erreur du relecteur (26 étapes jamais ouvertes sur le bon calepinage). | Calepinage simulé APRÈS le lot ; « Voir les 26 étapes » ouvert. | S1 |
| ACAL1657 | CALEPINAGE | atelier | partielle | « Année basse (variabilité météo seule, 9 années sur 10 au-dessus) » : le cas « météo seule » jamais vu ; `incertitude.composantes` servies non relevées. | Calepinage simulé ; relever `incertitude.composantes` et comparer à la ligne. | S1 |
| ACAL1665 | CALEPINAGE | atelier | partielle | Plus de nombre-sentinelle comme cible : absence vue ; le scénario « cible chiffrée » (cible = factures) non joué. | Lead avec factures, Guidé puis Expert, « Le plus de panneaux » et « 13 posés — le plus possible ». | T1 |
| ACAL1666 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | La stratégie batterie ne poste que ses champs ; les champs masqués gardent leur valeur après enregistrement (c37f3ce3b ; ils étaient vidés). | Onglet Batterie : appareils de secours déclarés puis stratégie changée, enregistrer. | T4 |
| ACAL1667 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Avertissement « le groupe démarre… » quand le groupe démarre à 20 % avec une veille à 30 % (c37f3ce3b ; aucun avertissement avant). | Onglet Batterie : groupe électrogène démarrage 20 %, veille 30 %, enregistrer. | T4 |
| ACAL1668 | CALEPINAGE | atelier | partielle | Quatre batteries du stock proposées, choix relu (vu). Manque : « avec un devis lié, sa ligne par défaut ». | Calepinage lié à un devis portant une ligne batterie. | T4 |
| ACAL1670 | CALEPINAGE | autre (garde de test) | jamais jouée | Garde K-ANNEE-MOYENNE : en météo pluriannuelle, aucune grandeur publiée « par an » ne dépasse celle d'une année. | Sortie de la CI : un test, pas un écran. | CI |
| ACAL1674 | CALEPINAGE | API | partielle | Sans bandes : diode omise, absente de `non_localisables`, 21 étapes à compter (vu). Manque « avec bandes » (aucun moyen propre de poser des bandes). | Une chaîne portant des bandes + une simulation : donnée absente de la pile. | IMP |
| ACAL1707 | CALEPINAGE | atelier | partielle | « 2 pans » garde 4 panneaux répartis sur les deux pans (tous vus sur un seul pan : clause contredite) ; le pourcentage d'avant la découpe jamais lu. | Toit à 4 panneaux recommandés ; noter le pourcentage ; « 2 pans » ; enregistrer, recharger. | T2 |
| ACAL1716 | CALEPINAGE | PDF calepinage | défaut corrigé au lot 11 à rejouer | Rapport d'étude sans simulation : « Donnée manquante » traduit (p. 3, 4, 8) ; p. 15 imprimait encore 3 clés de norme, écrites en mots depuis 115c7e030. | GET `rapport-etude.pdf` d'un calepinage non simulé, lecture du texte (pas de simulation requise). | T7 |
| ACAL1719 | CALEPINAGE | PDF calepinage | partielle | Flèche de chaîne foncée, extrémités + / −, légende à 9,1 pt : vus sur deux chaînes de 8. Manquent : une chaîne de 3 modules et le plan de pose. | Calepinage avec chaîne de 3 modules ; plan de câblage ET plan de pose en PDF. | T7 |
| ACAL1722 | CALEPINAGE | PDF calepinage | jamais jouée | L'encart « Fixation de ce pan » dit la vraie quantité ou saisie manquante pour les composants d'échafaudage. | Calepinage 2 pans + sol + ombrière avec un système de fixation à composants d'échafaudage : écriture catalogue (aujourd'hui « Aucun système de fixation »). | E1 |
| ACAL1735 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Confirmer la pente d'un pan découpé la confirme pour les deux, après rechargement aussi (7302f50cd ; l'ancienne preuve disait « jamais confirmée »). | Toit découpé en 2 pans, enregistré, rechargé, « Confirmer » sur la carte de pente. | T2 |
| ACAL1737 | CALEPINAGE | atelier | défaut NON corrigé | « Réglez-le dans Réglages › Site » nomme l'écran et y mène : phrase et lien bons, mais la section arrive hors écran (haut à 992 sur 900). Aucun commit. | Expert › Toit › « Tracer une allée de circulation » avec pays du site non réglé (état actuel) ; cliquer le lien. | T1 |
| ACAL1808 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Au doigt : quatre touchers puis la consigne de fermeture (8a4aee6cb la change en « Terminer le tracé ») ; à relire contre le texte de la tâche (« Touchez le premier coin… » n'était jamais vu). | Navigateur tactile iPhone émulé, calepinage neuf, hors plein écran. | T5 |
| ACAL1815 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Onglet « Horizon lointain » au doigt : le message d'enregistrement ne passe plus sous la barre du bas ; `?onglet=horizon&mode=expert` ouvre le tiroir (86ed9e225 ; TIENT avec réserve : la bannière iOS couvre la dernière ligne). | webkit iPhone 13 (390 × 664), première visite (bannière « Installer Taqinor OS » affichée). | T5 |
| ACAL1819 | CALEPINAGE | atelier | partielle | Le premier calepinage se lit (nom et client) dans le premier écran à 390 × 664 : tenu. Contredit : « Filtres » sur une 3e rangée ; capture « avant » manquante. | Liste des calepinages à 390 × 664 ; capture avant / après ; aucun commit. | T5 |
| ACAL1824 | CALEPINAGE | atelier | jamais jouée | Garde K-COUCHE-FIXE : aucune pièce fixe ou flottante ne recouvre une réponse ; spec jamais rejouée (la mesure d'ACAL1815 la contredisait, corrigée depuis). | Spec Playwright du dépôt aux trois tailles, lancée depuis le poste contre la pile. | T1 |
| ACAL1825 | CALEPINAGE | atelier | défaut NON corrigé | Liste des calepinages à sa maquette v2 : verdict PROCHE, écarts listés sans correction chiffrée, pas de planche v1 / v2 / réel (clause du plan non tenue). Aucun commit. | Liste en clair et en sombre à 1440 × 900 ; maquette ; planche à produire. | T5 |
| ACAL1828 | CALEPINAGE | atelier | partielle | Atelier — Toit (sombre) : couleurs mesurées conformes (étape active, panneau, bandeau flou). Manquent : l'assombrissement de la carte (imagerie satellite indisponible) et la planche v1 / v2 / réel. | Atelier en mode sombre 1440 × 900 ; la carte réelle n'est pas réalisable sans imagerie. | T5 |
| ACAL1914 | CALEPINAGE | atelier | partielle | Carte « Production » de l'étape Panneaux = P50 servi (vu après simulation). Manque le cas « résultat incomplet » / panneaux non raccordés qui gonflent l'estimation (la carte ne compte plus que les raccordés : fedcd7f61). | Calepinage simulé avec des panneaux non raccordés (pose plus grande que le raccordé) ; simulation. | S1 |
| ACAL1916 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Choisir un pan (« Voir ») ou ouvrir l'étape Toit ne marque plus « Modifications non enregistrées » ni n'écrit de brouillon (f042b7441 ; TIENT en partie : « Voir » puis Toit en une séance non rejoué). | Calepinage 2 pans enregistré, rouvert en Expert ; « Voir » puis étape Toit. | T2 |
| ACAL1925 | CALEPINAGE | atelier | partielle | Étiquettes au-dessus des champs du pan et sélecteur « Module du pan » dans le panneau : vus en clair. Manque la capture en mode sombre. | Panneau du pan en clair ET en sombre, 1440 × 900. | T5 |
| ACAL1932 | CALEPINAGE | atelier | jamais jouée | L'écran dit que le groupe électrogène ne démarre jamais quand la veille coupe la décharge au-dessus de son seuil (veille 30 %, démarrage 20 %). | Calepinage hors réseau avec batterie et groupe ; simulation. | S2 |
| ACAL1933 | CALEPINAGE | atelier | partielle | Plus de « à pertes système égales » quand une étape que PVGIS modélise est omise : tuile vue (« sans la perte par faible éclairement »). La clause « chaleur omise » n'a pas pu être vue. | Fiche module sans NOCT/Uc (écriture catalogue) ; simulation. | E1 |
| ACAL1934 | CALEPINAGE | atelier | jamais jouée | « Chaleur des panneaux » dit « aucune valeur pour votre société » avec le champ rempli ; sur la pile la chaleur est calculée (table sans ligne « south » absente). | Réglage société : table chaleur sans ligne « south » (écriture) ; simulation. | E2 |
| ACAL1937 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Un seul nombre de points à régler (rail, pastille, ligne dossier, Verdict) : « 3 à régler » = « 3 points », Documents = 4. Corrections N4/N6 (14a7a3a1c, b48684c05, eae51dc74, 6e7af2714) ; l'état « À compléter » jamais atteint. | Calepinage au dossier électrique non bloquant (« À compléter ») puis bloquant ; rail, pastille, Documents, Verdict. | T4 |
| ACAL1939 | CALEPINAGE | atelier | jamais jouée | Le compte « N pertes » et « Voir les étapes » : le clic défile jusqu'au détail ; la condition (lignes à renseigner non vides) n'a pas pu être obtenue. | Simulation avec des valeurs manquantes (`a_renseigner.lignes` non vide) : l'écriture de réglage à déterminer. | E2 |
| ACAL1940 | CALEPINAGE | atelier | jamais jouée | « Aucun onduleur désigné » avec renvoi à l'étape Électrique : introuvable (un onduleur est désigné d'office dès que des panneaux sont posés). | Catalogue sans onduleur adapté (écriture) ou calepinage sans panneaux ni onduleur ; non vérifié. | E1 |
| ACAL1945 | CALEPINAGE | atelier | partielle | Aucun panneau à l'étape Toit (Guidé), les 20 reviennent aux Panneaux : tenu. Non prouvé : « la pose n'est pas modifiée » (l'en-tête passait à « Modifications non enregistrées » sans geste). | Calepinage 20 panneaux en Guidé ; hash de pose avant / après l'aller-retour Toit → Panneaux. | T1 |
| ACAL1946 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | « Générer le devis » dit son résultat à l'écran (créé, question de taille, refus) ; une réponse lente (> 20 s) ne dit plus « Réessayez » ni ne double le devis (35c541de2). | Calepinage lié à un lead, bouton « Générer le devis » ; crée un devis brouillon (jamais envoyé). | T3 |
| ACAL1957 | CALEPINAGE | atelier | défaut NON corrigé | Après « Générer le devis » (20 panneaux) plus de « cible de calepinage vide » : bandeau absent (bon) mais la cible servie reste 4 « factures », pas les 20 du devis. Non triée ; aucun commit. | Après la génération du devis du calepinage de T3 ; relire la cible servie par `design-context`. | T3 |
| ACAL1959 | CALEPINAGE | atelier | jamais jouée | Dix étapes de la cascade lisent la fiche du module POSÉ, pas celle du module par défaut (13 modules d'une autre marque posés). | Un pan de 13 modules d'une autre marque que le défaut ; deux simulations. | S2 |
| ACAL1961 | CALEPINAGE | API | jamais jouée | Un « poste principal » de perte n'est nommé que si la chaîne produit MOINS que PVGIS (écart négatif hors tolérance). | Réglage société : tolérance de validation (écriture, partagée) ; simulation terminée. | E2 |
| ACAL1964 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Le tableau par pan de l'étape Toit tient dans son cadre sans défilement horizontal (dda393e12 ; il faisait 438 px dans 290 px). | Toit 2 pans, Expert, 1440 × 900. | T2 |
| ACAL1966 | CALEPINAGE | atelier | partielle | Un pan sans anneau posable dit « aucun anneau posable » ; vu : « Surface trop petite… » ; le motif jamais affiché, tableau des pans resté périmé. Défaut probable, non trié, aucun commit. | Toit de 3 × 1,5 m avec retraits de 0,8 m en Expert. | T2 |
| ACAL1972 | CALEPINAGE | atelier | jamais jouée | La carte « Devis DEV-… créé — Voir le devis » apparaît avec sa boîte juste : jamais vue, la requête expirait avant le 201 (réponse perdue corrigée en 35c541de2). | Même geste qu'ACAL1946. | T3 |
| ACAL1980 | CALEPINAGE | atelier | défaut corrigé au lot 11 à rejouer | Module retiré du catalogue : bandeau visible (role=alert) au ton « À régler » dans le panneau d'étape (17f3d3f2f ; il était en display:none). | Étape Électrique avec la réponse `modules-disponibles` filtrée par le navigateur (aucune écriture au catalogue). | T4 |
| ACAL2046 | TRANSVERSE | autre (CI) | jamais jouée | Plafond de poids des écrans du calepinage remis en service et dépassement mesuré décidé. | Sortie du job CI : pas de geste sur la pile. | CI |
| ADEV149 | DEVIS [BLOCKED] | atelier | jamais jouée | Toit tracé et pose complète : l'étape `production` range la production par l'appel du moteur (`calculer_conception`). | Niveau de règles 15 et appel interne : inatteignables depuis la pile. | IMP |
| ADEV155 | DEVIS [BLOCKED] | générateur | partielle | Sans toit, un lead est simulé par le plan par défaut : la moitié « niveau 14 » est vue ; l'autre moitié exige le niveau 15. | Niveau de règles 15 pour la moitié restante. | IMP |

« lot » : T1 à T7 = rejeu à l'écran sans écriture ; S1, S2 = simulations ; E1 à E3 = écritures catalogue / réglages / comptes ; IMP = impossible tel quel ; CI = preuve par la CI.

## 2. Impossibles sur la pile telle quelle

La pile est une copie privée anonymisée de la production (front 5251, back 8041, compte `anon_admin`). Une écriture au catalogue ou aux réglages de la société y est permise si UN seul relecteur la fait à la fois et la défait après (lots E1 à E3). Ne sont listées ici que les tâches qui exigent autre chose.

**a. Niveau de règles 15 (pas activé, pas activable).** `regles_calcul` est en lecture seule à l'API et le niveau courant est 14 : aucun devis de niveau 15 ne peut être fabriqué (trace R11 ; décision « pas maintenant » dans `docs/audits/l5-calepinage/niveau15-a-lire.md`).
- ACAL1237, ACAL1238 : devis de niveau 15 introuvable. Preuve seule possible : la liste avant/après de `niveau15-avant-apres-2026-12-04.md` (22 devis sur la copie).
- ACAL1001 : GATED, attend la lecture de cette liste par le fondateur.
- ADEV149 : niveau 15 et appel interne `calculer_conception`, rien à voir à l'écran.
- ADEV155 : la moitié « niveau 14 » est vue ; l'autre moitié exige le niveau 15.

**b. Appareil ou site absent.**
- ACAL1271 : vrai iPhone (Safari iOS, `window.open` après requête) ; un navigateur émulé ne le prouve pas.
- ACAL1240 : le site public (`apps/web`) n'est pas servi par la pile, et aucun devis d'extension envoyé ne porte de pan existant.

**c. Donnée absente de la pile.**
- ACAL1674 : moitié « avec bandes » : aucun moyen propre de poser des bandes de chaîne (la moitié « sans bandes » est vue).

**d. Preuve par la CI, pas par la pile** (ACAL982, ACAL984, ACAL1223, ACAL1257, ACAL1426, ACAL1670, ACAL2046) : gardes, contrats et specs ; « Preuve en direct : n/a » ou « sortie du job de CI » au plan. Les deux contrats (ACAL1223, ACAL1257) sont portés par ACAL1224 (cochée), ACAL1213 et ACAL1258 (lots E3 et E1).

**e. Jouables seulement avec une réserve** (dans les lots, pas ici) : ACAL1286, ACAL1824 (specs Playwright du dépôt lancées depuis un poste contre la pile : la pile n'a pas de config de test) ; ACAL1347 (mesure de glissé : hôte au repos requis, il était à 100 % de CPU) ; ACAL1828 (l'assombrissement de la carte réelle : imagerie satellite indisponible).

**f. Écritures à faire (une personne à la fois, à défaire), exactement.**

| Tâche | Écriture | Où | Défaire |
|---|---|---|---|
| ACAL1634 | renseigner une dégradation annuelle sur la fiche d'UN module | catalogue produits | remettre la valeur d'avant |
| ACAL1652, ACAL1933 | vider NOCT / Uc (coefficient thermique) sur la fiche d'UN module | catalogue produits | remettre les valeurs d'avant |
| ACAL1722 | créer un système de fixation à composants d'échafaudage (la pile répond « Aucun système de fixation ») | catalogue de la société | le supprimer |
| ACAL1940 | retirer ou désactiver les onduleurs adaptés (seul moyen connu d'obtenir « aucun onduleur désigné »), à confirmer | catalogue produits | les remettre |
| ACAL1256, ACAL1258 | une pompe sans prix retenue ; un kit avec un article sans prix (état du catalogue non vérifié) | catalogue produits | remettre les prix |
| ACAL1212, 1213, 1214, 1227, 1228, 1234, 1244 | poser les prix des articles C&I absents (aujourd'hui « 409, prix C&I absents » ; liste exacte des articles à relever d'abord) | catalogue produits | retirer les prix posés |
| ACAL1650 | vider les réglages météo de la simulation | réglages société | remettre les réglages |
| ACAL1961 | poser la tolérance de validation | réglages société | remettre la valeur d'avant |
| ACAL1934 | table « chaleur des panneaux » sans ligne « south » | réglages société | restaurer la table |
| ACAL1939 | un réglage laissant des lignes à renseigner (à déterminer en lisant `a_renseigner.lignes`) | réglages société | restaurer |
| ACAL1245 | créer un compte Responsable sans droits `crm_*` | utilisateurs / rôles | supprimer le compte |
| ACAL1236 | redémarrer le conteneur Django pendant la génération d'un PDF (ou injecter un 502 dans le navigateur, sans écriture) | pile | aucune si 502 injecté |

## 3. Lots de rejeu

Règles : deux relecteurs au plus en même temps ; UNE simulation à la fois (environ 2 minutes, plafond 120 s) ; les lots E à un seul relecteur, sans simulation d'un autre lot en cours, écriture défaite avant le lot suivant. Montages d'essai partagés (à créer sur la pile reconstruite, aucun devis envoyé) :

- **M1** : calepinage de toit plat, 1 pan, toit TRACÉ, 16 à 20 panneaux, lead avec 12 factures et facture hiver/été, sans obstacle.
- **M2** : toit découpé en 2 pans, enregistré, puis rouvert en Expert.
- **M3** : lead SANS position, factures renseignées, calepinage neuf.
- **M4** : calepinage de M3 poussé jusqu'à « Prêt à envoyer ? » (dossier électrique réglé), lié à son lead.
- **M5** : navigateur tactile iPhone 13 (390 × 664), puis 820 × 1180 et 1440 × 900.
- **M6** : lead agricole avec pompe existante (CV, triphasé, débit déclaré).

Ordre conseillé : T1 à T7 d'abord (sans écriture, deux relecteurs), puis S1 et S2 (simulations, une par une), puis E1 à E3 (un seul relecteur, un lot après l'autre).

### T1 — Atelier — écran Toit, premier écran et mesures (M1 ; clair, 1440 × 900 ; le lot lance aussi les specs du dépôt)

8 tâches : ACAL450, ACAL1286, ACAL1293, ACAL1641, ACAL1665, ACAL1737, ACAL1824, ACAL1945

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL450 | partielle | atelier | Calepinage toit plat SANS obstacle, Expert, « Remplir » (moteur seul, pas de simulation). |
| ACAL1286 | jamais jouée | atelier | Specs Playwright du dépôt lancées depuis le poste contre la pile (la pile n'embarque pas de config de test), avec la base relevée par ACAL1293. |
| ACAL1293 | défaut NON corrigé | atelier | Calepinage 1 pan avec toit TRACÉ, Guidé, étape Toit, 1440 × 900 ; mesure `mesurerPremierEcran`. |
| ACAL1641 | défaut corrigé au lot 11 à rejouer | atelier | Calepinage avec affectation de chaînes servie, sans obstruction ; 4 survols. |
| ACAL1665 | partielle | atelier | Lead avec factures, Guidé puis Expert, « Le plus de panneaux » et « 13 posés — le plus possible ». |
| ACAL1737 | défaut NON corrigé | atelier | Expert › Toit › « Tracer une allée de circulation » avec pays du site non réglé (état actuel) ; cliquer le lien. |
| ACAL1824 | jamais jouée | atelier | Spec Playwright du dépôt aux trois tailles, lancée depuis le poste contre la pile. |
| ACAL1945 | partielle | atelier | Calepinage 20 panneaux en Guidé ; hash de pose avant / après l'aller-retour Toit → Panneaux. |

### T2 — Atelier — toit à plusieurs pans, enregistrement et pose (M2 et un petit toit)

7 tâches : ACAL1347, ACAL1552, ACAL1707, ACAL1735, ACAL1916, ACAL1964, ACAL1966

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1347 | jamais jouée | atelier | `calepinage-perf.spec.js` ou script de glissé sur un toit rempli à 500 modules ; hôte au repos (il était à 100 % de CPU). |
| ACAL1552 | défaut corrigé au lot 11 à rejouer | atelier | Calepinage enregistré (50 panneaux ou plus) ; deux « Enregistrer » sans geste ; relever `modifie_le` et le hash de pose. |
| ACAL1707 | partielle | atelier | Toit à 4 panneaux recommandés ; noter le pourcentage ; « 2 pans » ; enregistrer, recharger. |
| ACAL1735 | défaut corrigé au lot 11 à rejouer | atelier | Toit découpé en 2 pans, enregistré, rechargé, « Confirmer » sur la carte de pente. |
| ACAL1916 | défaut corrigé au lot 11 à rejouer | atelier | Calepinage 2 pans enregistré, rouvert en Expert ; « Voir » puis étape Toit. |
| ACAL1964 | défaut corrigé au lot 11 à rejouer | atelier | Toit 2 pans, Expert, 1440 × 900. |
| ACAL1966 | partielle | atelier | Toit de 3 × 1,5 m avec retraits de 0,8 m en Expert. |

### T3 — Atelier — cible de la facture et « Générer le devis » (M3 puis M4 ; crée un devis brouillon, jamais envoyé)

6 tâches : ACAL1239, ACAL1331, ACAL1448, ACAL1946, ACAL1957, ACAL1972

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1239 | partielle | atelier | Calepinage lié à un lead, dossier électrique réglé jusqu'à « Prêt à envoyer » ; crée un devis brouillon (jamais envoyé). |
| ACAL1331 | défaut corrigé au lot 11 à rejouer | atelier | Lead sans position avec factures ; calepinage neuf ; « Créer le toit » ; toit plat. |
| ACAL1448 | défaut corrigé au lot 11 à rejouer | atelier | Comme ACAL1331, puis « 2 pans » et « Créer le toit » sur le même lead ; relire `decisions.yml` D-ACAL-76. |
| ACAL1946 | défaut corrigé au lot 11 à rejouer | atelier | Calepinage lié à un lead, bouton « Générer le devis » ; crée un devis brouillon (jamais envoyé). |
| ACAL1957 | défaut NON corrigé | atelier | Après la génération du devis du calepinage de T3 ; relire la cible servie par `design-context`. |
| ACAL1972 | jamais jouée | atelier | Même geste qu'ACAL1946. |

### T4 — Atelier — Batterie, charges, dossier électrique (M1 ; un onglet Électrique avec la réponse `modules-disponibles` filtrée par le navigateur)

7 tâches : ACAL1644, ACAL1645, ACAL1666, ACAL1667, ACAL1668, ACAL1937, ACAL1980

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1644 | défaut corrigé au lot 11 à rejouer | atelier | Onglet Batterie ; provoquer un refus (puissance continue). |
| ACAL1645 | partielle | atelier | Onglet Production, ajouter la charge ; relire le corps POST du layout et le `roof_layout` relu. |
| ACAL1666 | défaut corrigé au lot 11 à rejouer | atelier | Onglet Batterie : appareils de secours déclarés puis stratégie changée, enregistrer. |
| ACAL1667 | défaut corrigé au lot 11 à rejouer | atelier | Onglet Batterie : groupe électrogène démarrage 20 %, veille 30 %, enregistrer. |
| ACAL1668 | partielle | atelier | Calepinage lié à un devis portant une ligne batterie. |
| ACAL1937 | défaut corrigé au lot 11 à rejouer | atelier | Calepinage au dossier électrique non bloquant (« À compléter ») puis bloquant ; rail, pastille, Documents, Verdict. |
| ACAL1980 | défaut corrigé au lot 11 à rejouer | atelier | Étape Électrique avec la réponse `modules-disponibles` filtrée par le navigateur (aucune écriture au catalogue). |

### T5 — Atelier et liste — petits écrans, tactile, mode sombre (M5 ; la liste des calepinages avec menu ERP)

8 tâches : ACAL1276, ACAL1643, ACAL1808, ACAL1815, ACAL1819, ACAL1825, ACAL1828, ACAL1925

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1276 | contestée | autre (menu ERP) | Une route AVEC menu (liste des calepinages, leads) à 820 × 1180. |
| ACAL1643 | défaut corrigé au lot 11 à rejouer | atelier | Atelier Consommation ; lead avec 12 factures ; fenêtres 1440 × 900 puis 375. |
| ACAL1808 | défaut corrigé au lot 11 à rejouer | atelier | Navigateur tactile iPhone émulé, calepinage neuf, hors plein écran. |
| ACAL1815 | défaut corrigé au lot 11 à rejouer | atelier | webkit iPhone 13 (390 × 664), première visite (bannière « Installer Taqinor OS » affichée). |
| ACAL1819 | partielle | atelier | Liste des calepinages à 390 × 664 ; capture avant / après ; aucun commit. |
| ACAL1825 | défaut NON corrigé | atelier | Liste en clair et en sombre à 1440 × 900 ; maquette ; planche à produire. |
| ACAL1828 | partielle | atelier | Atelier en mode sombre 1440 × 900 ; la carte réelle n'est pas réalisable sans imagerie. |
| ACAL1925 | partielle | atelier | Panneau du pan en clair ET en sombre, 1440 × 900. |

### T6 — Générateur de devis — résidentiel et agricole (M6 et un lead résidentiel ; hôte sans simulation en cours)

6 tâches : ACAL1204, ACAL1205, ACAL1209, ACAL1211, ACAL1259, ACAL1260

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1204 | jamais jouée | générateur | Lead d'essai résidentiel, générateur, aperçu ; hôte non saturé (aucune simulation en cours). |
| ACAL1205 | jamais jouée | générateur | Générateur sur un lead avec factures ; aperçu qui répond ; comparer le total composé à la taille servie. |
| ACAL1209 | jamais jouée | générateur | Un lead de Casablanca (sinon en créer un sur la copie) ; générateur ; enregistrer. |
| ACAL1211 | partielle | générateur | Lead résidentiel SANS facture hiver/été ; générateur ; aperçu. |
| ACAL1259 | défaut corrigé au lot 11 à rejouer | générateur | Lead agricole avec pompe existante en CV et débit déclaré ; générateur agricole. |
| ACAL1260 | défaut corrigé au lot 11 à rejouer | générateur | Lead agricole avec CV et triphasé saisis ; générateur agricole. |

### T7 — Fiche du lead, historique et documents PDF (un lead avec devis envoyé, un brouillon sans ligne, un calepinage non simulé)

7 tâches : ACAL1217, ACAL1233, ACAL1235, ACAL1243, ACAL1269, ACAL1716, ACAL1719

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1217 | défaut corrigé au lot 11 à rejouer | PDF devis | Un brouillon résidentiel sans ligne et un avec lignes ; PDF une page ; comparer à un devis déjà envoyé (identique avant/après). |
| ACAL1233 | partielle | lead | Lead avec un devis accepté à une heure non nulle ; fiche, historique ; fuseau du navigateur. |
| ACAL1235 | défaut corrigé au lot 11 à rejouer | lead | Un lead dont le devis a été envoyé automatiquement puis signé. |
| ACAL1243 | défaut corrigé au lot 11 à rejouer | lead | Lead ouvert, rafraîchir ; l'hôte lent aggrave le symptôme : l'observer 2 fois. |
| ACAL1269 | partielle | lead | Un lead de pompage au gasoil (sur la pile, deux leads agricoles dont un seul porte « Prêt à deviser »). |
| ACAL1716 | défaut corrigé au lot 11 à rejouer | PDF calepinage | GET `rapport-etude.pdf` d'un calepinage non simulé, lecture du texte (pas de simulation requise). |
| ACAL1719 | partielle | PDF calepinage | Calepinage avec chaîne de 3 modules ; plan de câblage ET plan de pose en PDF. |

### S1 — Simulations — lecture des résultats (deux simulations de 2 min : A1 = M1 avec consommation saisie, devis brouillon lié et une charge à venir que le serveur ignore ; A2 = pose plus grande que le raccordé)

8 tâches : ACAL1606, ACAL1630, ACAL1631, ACAL1638, ACAL1646, ACAL1655, ACAL1657, ACAL1914

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1606 | jamais jouée | atelier | Une simulation terminée sur un calepinage frais ; lire la validation (c7a6949f1 ; lane durée). |
| ACAL1630 | partielle | atelier | Calepinage simulé (Guidé et Expert) ; lire la longueur de chaîne de dossier. |
| ACAL1631 | partielle | atelier | Calepinage simulé d'un lead avec consommation saisie. |
| ACAL1638 | jamais jouée | atelier | Calepinage simulé lié à un devis brouillon : aucun n'existait, simulation jamais finie. |
| ACAL1646 | jamais jouée | atelier | Calepinage simulé avec une charge à venir que le serveur ignore. |
| ACAL1655 | contestée | atelier | Calepinage simulé APRÈS le lot ; « Voir les 26 étapes » ouvert. |
| ACAL1657 | partielle | atelier | Calepinage simulé ; relever `incertitude.composantes` et comparer à la ligne. |
| ACAL1914 | partielle | atelier | Calepinage simulé avec des panneaux non raccordés (pose plus grande que le raccordé) ; simulation. |

### S2 — Simulations — cas particuliers (une simulation chacun : lead sans consommation, obstacle de 3 m, hors réseau avec groupe, balayage Optimiser, pose de 13 modules d'une autre marque en deux temps ; environ 7 simulations au total)

6 tâches : ACAL1532, ACAL1608, ACAL1620, ACAL1629, ACAL1932, ACAL1959

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1532 | partielle | atelier | Calepinage enregistré avec obstacle et panneaux ombrés ; rouvrir. |
| ACAL1608 | jamais jouée | atelier | Calepinage d'un lead avec facture mais sans consommation ; une simulation. |
| ACAL1620 | jamais jouée | atelier | Calepinage avec obstacle de 3 m, enregistré puis rouvert ; lecture à 12 s ; simulation peut être requise. |
| ACAL1629 | jamais jouée | atelier | Balayage Optimiser sur un calepinage simulable ; fenêtre météo pluriannuelle ; un job de calcul. |
| ACAL1932 | jamais jouée | atelier | Calepinage hors réseau avec batterie et groupe ; simulation. |
| ACAL1959 | jamais jouée | atelier | Un pan de 13 modules d'une autre marque que le défaut ; deux simulations. |

### E1 — Écritures catalogue produits (un relecteur ; chaque écriture défaite avant la suivante ; ACAL1634, 1652, 1933 se jouent avec une simulation chacune)

7 tâches : ACAL1256, ACAL1258, ACAL1634, ACAL1652, ACAL1722, ACAL1933, ACAL1940

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1256 | jamais jouée | générateur | Lead agricole pré-dimensionné (HMT, débit) ; une pompe sans prix retenue (écriture catalogue si absente ; état du catalogue non vérifié). |
| ACAL1258 | jamais jouée | générateur | Lead agricole ; un kit avec un article sans prix (structure au sol sans prix) ; écriture catalogue si absent. |
| ACAL1634 | partielle | atelier | Un module dont la fiche porte une dégradation annuelle (écriture catalogue si aucun) ; résultats simulés. |
| ACAL1652 | jamais jouée | atelier | Cas où le thermique est omis (fiche module sans NOCT/Uc, écriture catalogue) : non atteignable sur les calepinages actuels. |
| ACAL1722 | jamais jouée | PDF calepinage | Calepinage 2 pans + sol + ombrière avec un système de fixation à composants d'échafaudage : écriture catalogue (aujourd'hui « Aucun système de fixation »). |
| ACAL1933 | partielle | atelier | Fiche module sans NOCT/Uc (écriture catalogue) ; simulation. |
| ACAL1940 | jamais jouée | atelier | Catalogue sans onduleur adapté (écriture) ou calepinage sans panneaux ni onduleur ; non vérifié. |

### E2 — Écritures réglages société, comptes et pile (un relecteur ; chaque réglage remis tel quel)

6 tâches : ACAL1236, ACAL1245, ACAL1650, ACAL1934, ACAL1939, ACAL1961

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1236 | jamais jouée | PDF devis | Plan : redémarrer le conteneur Django pendant la génération (pile à l'arrêt pour les autres) ; ou 502 injecté sur `etat-pdf` par le navigateur. |
| ACAL1245 | jamais jouée | lead | Un compte Responsable sans droits `crm_*` : inexistant ; à créer (écriture comptes / rôles). |
| ACAL1650 | jamais jouée | atelier | Vider les réglages météo de la société (écriture, partagée) puis les remettre. |
| ACAL1934 | jamais jouée | atelier | Réglage société : table chaleur sans ligne « south » (écriture) ; simulation. |
| ACAL1939 | jamais jouée | atelier | Simulation avec des valeurs manquantes (`a_renseigner.lignes` non vide) : l'écriture de réglage à déterminer. |
| ACAL1961 | jamais jouée | API | Réglage société : tolérance de validation (écriture, partagée) ; simulation terminée. |

### E3 — Écritures catalogue — prix C&I, puis le générateur et les leads C&I (un relecteur ; liste des articles sans prix à relever avant d'écrire)

7 tâches : ACAL1212, ACAL1213, ACAL1214, ACAL1227, ACAL1228, ACAL1234, ACAL1244

| id | état | surface | montage / ce qu'il faut |
|---|---|---|---|
| ACAL1212 | jamais jouée | générateur | Prix C&I posés au catalogue (écriture), puis lead C&I et devis Industriel ?lead=. |
| ACAL1213 | jamais jouée | générateur | Lead C&I, aperçu « Les deux » (prix C&I posés). |
| ACAL1214 | jamais jouée | générateur | Aperçu / économie C&I d'un lead C&I (prix C&I posés). |
| ACAL1227 | partielle | API | Lead C&I avec facture d'été déclarée ; étude C&I avant/après ; PDF. |
| ACAL1228 | jamais jouée | générateur | Prix C&I posés au catalogue (écriture) ; brouillon C&I existant. |
| ACAL1234 | partielle | lead | Lead C&I avec un devis C&I existant ; modifier un champ pro (horaires) ; rouvrir le devis. |
| ACAL1244 | partielle | lead | Devis C&I auto (prix C&I posés) ; questionnaire public : site public absent de la pile. |

### IMP et CI — non jouables (voir la section 2)

IMP (8) : ACAL1001, ACAL1237, ACAL1238, ACAL1240, ACAL1271, ACAL1674, ADEV149, ADEV155.

CI (7) : ACAL982, ACAL984, ACAL1223, ACAL1257, ACAL1426, ACAL1670, ACAL2046.

## Contrôle

Les 98 identifiants du tableau sont ceux de `preuves-a-jouer.md` privés des 29 cochées ; chaque tâche est dans exactement un lot (T1 à T7, S1, S2, E1 à E3, IMP, CI : 83 + 8 + 7 = 98).
