5 FIDÈLE, 1 PROCHE, 0 ÉLOIGNÉ, 0 ABSENT sur 6 ; S1 : 0, S2 : 1

Pile http://127.0.0.1:5173 (code `pile/code` à f8710b49e0 ; la FICHE écrit encore 6ea842bbd9). Jamais redémarrée. Date serveur : dimanche 27/12/2026. Chromium 390×844 tactile émulé (WebKit absent : limite).

| Écran | Verdict | Écarts (détail : verdicts.json) | Capture |
|---|---|---|---|
| TelBienvenue | FIDÈLE | cosmétiques : société tronquée, retrait d'une ligne | cap/TelBienvenue.png |
| TelJournee | FIDÈLE | jugé sur les ajouts ; « Check-list » sur l'hôte | cap/TelJournee.png |
| TelGeste | FIDÈLE | la bulle nomme bien « Scanner » ; données seulement | cap/TelGeste.png |
| TelAide | FIDÈLE | tout tient dans la fenêtre ; taille des compteurs | cap/TelAide.png |
| TelCommercial | FIDÈLE | 0 sur 4 ; flèche en plus ; le doré mène à /crm/relances et le geste se coche | cap/TelCommercial.png |
| TelReferent | PROCHE | lien « Rappeler ce geste » en plus ; carte « Un mot / Pas encore » en plus | cap/TelReferent.png |

TelReferent, le doré « Lui montrer sur le chantier » mène à /ma-journee/sur-le-toit/22?detail=serials (onglet N° de série, doré « Scanner »). Aucune mention d'Anas ni « ? Aide » pour le référent. « Appeler » / « WhatsApp » visibles (tel:0662000072, wa.me/212662000072 ; liens non ouverts).

## Arbitrages vérifiés
1. Genre : aucune phrase adressée à une personne avec un genre vue (les « elle » désignent visite, fiche, conception). Tenu.
2. « Je l'ai vu faire » / « Pas encore » : les deux présents une fois tout fait (cap/r-valider.png, gestes de la semaine marqués « déjà sus » par moi) ; avant, « Pas encore » seul sans question (manquement léger).
3. Libellés du registre : constaté. 4. « Presque tout marche sans réseau » : tenu. 5. Coque et onglets hôtes : tels que dits. 6. Aucune heure de visite inventée : tenu.
7. Référent retiré de l'équipe : le doré devient « Rappeler ce geste à Anas », envoi 200, « Rappel envoyé… », et hb_tech voit la relance sur Ma journée (cap/r-rappel.png, cap/t-rappel-journee.png). Tenu.

## Contrôles demandés (technicien neuf)
- « arrivée » : bulle avec « Plus tard » et X, doré « Check-in (arrivée) » entouré ; la bulle ne nomme pas le bouton (cap/g-arrivee.png).
- « sécurité » : bulle avec « Plus tard » et X, doré « Signer les consignes » (cap/g-securite.png).
- Un seul doré : tenu sur les écrans de prise en main capturés (tiroir matériel : le doré de la carte reste, assombri, derrière ; page photos : aucun).
- Débordement de page à 390 px : aucun (scrollWidth 390 partout). Mais un texte coupé, voir D4. Cibles sous 44 px : seulement le fil « Prise en main » de l'en-tête ERP (72×13) côté référent.

## Défauts fonctionnels
- **D1 (S2)** « Le faire maintenant » de « Prendre les photos » : /ma-journee/sur-le-toit/21?detail=photos arrive défilé (scrollY 286) ; de la bulle on ne voit que « Plus tard × » (titre à y = -115). Rejoué. Attendu : bulle lisible à l'arrivée. cap/g-photos.png, cap/g-photos-replay.png.
- **D2 (S3)** « Matériel à charger » : la bulle est sous la ligne de flottaison (il faut dépasser les 8 articles) ; après confirmation elle dit encore « Se coche tout seul quand le matériel est confirmé », sans retour « fait ». cap/g-materiel.png, cap/g-materiel-bas.png, cap/j1-apres-materiel.png.
- **D3 (S3)** Accueil du Commercial, référent sans téléphone : « Demander à Sara » reste comme un libellé nu, sans action ni explication. Accueil hb_com2 avec ce référent : cap/TelCommercial-sans-telephone.png.
- **D4 (S3)** Écran du référent, quand une prise en main est à valider : « 1 à valider » coupé au bord droit (on lit « 1 … va… ») à côté des onglets. cap/r-valider.png.
- **D5 (S4)** « Check-list du jour » visible sur Ma journée (mot proscrit par K14, écran hôte).
- **D6 (S4)** Écran N° de série : « 2 sur 17 numéros relevés » et « Aucun numéro sur cette intervention » sur le même écran (compte chantier contre intervention, hôte). cap/TelGeste.png.

À noter (non compté) : après « Plus tard, je connais déjà », dans la même session, « Le faire maintenant » ouvre la fiche sans bulle ; elle revient à la connexion suivante (probablement voulu).

## Bon, à ne pas casser
Aide tenant en une fenêtre ; aller-retour de la relance du référent ; dorés qui mènent au bon endroit et gestes qui se cochent ; « Tout est envoyé » ; rédaction sans genre.

## Non essayé
WebKit / vrai téléphone ; hors ligne et file « à envoyer » ; ouverture réelle de tel: et WhatsApp ; le référent agissant sur l'intervention après le doré ; données de démo seulement (schéma tiré des modèles).

## Laissé dans la pile (taqinor-demo)
Comptes hb_ref (158), hb_neuf (162), hb_tech (163), hb_com (164), hb_com2. Interventions 21 (hb_neuf) et 22 (hb_tech), hb_ref dans les deux équipes. Fiche d'exemple (lead 117). Dates de hb_tech vieillies de 3 jours 2 h ; gestes « Cette semaine » de hb_neuf marqués « déjà sus » ; référent de hb_com2 remis sur hb_com. Aucun compte partagé modifié.
