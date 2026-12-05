# Preuves P11 — relecteur neuf (pile tête 2a28c75b2)

Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P11/` (e8_*.png, p1_*.png, c1_*.png, c2_ph_chromium.png, d1_*.png, JSON associés).
Les objets cités dans la mission n'existent pas : équivalents créés par duplication sur mes leads.

| id | verdict | clauses vues (texte lu) | capture | reproduction si DEFAUT |
|---|---|---|---|---|
| ACAL1272 | DEFAUT | (1) 390x664, tracé 4 coins : « Terminer le tracé » et « Annuler le dernier point » mesurés (e8_ip.json) mais à moitié recouverts par la barre d'outils et le tiroir (elementFromPoint ≠ bouton) : pas « entier à l'écran ». (2) 820x1180 : boutons recouverts par la barre soleil. (3) tap en bas de carte : un coin posé (vu). Clauses 1 et 2 fausses. | e8_ip_1.png, e8_ipad_1.png | Duplicata d'un calepinage, étape Toit, « Ajouter un pan » (tap), 4 taps sur la carte, regarder les deux boutons. |
| ACAL1837 | PROUVEE avec écarts | `/calepinage/2004/client` équivalent 390x844 relu contre TelephoneClient.dc.html ; données absentes lues « à renseigner », rien d'inventé. Écarts de détail notés (maquette fait foi, D-ACAL-179). | c1_ph_0.png, c1_dk_0.png | — |
| ACAL1839 | NON-JOUEE (clause 2) | (1) murs clairs, toit coloré, panneaux marine à cellules, ciel dégradé : vu sur 1440x900 et sur téléphone en émulation Chromium. WebKit headless affiche un dégradé vide (limite de l'instrument). (2) aucune commande de légende sur la vue client : teinte soleil + légende non rejouable ; geste manquant = une légende activable sur /client. | c1_dk_0.png, c2_ph_chromium.png | — |
| ACAL1818 | PROUVEE | curseur « Heure du soleil » : 178x44 à l'atelier (390x664), 44 px de haut sur /client (390x844) ; piste fine conservée (capture relue). | p1_ph_pan.png, c1_ph_0.png | — |
| ACAL1807 | DEFAUT partiel | (2) tiroir réduit : poignée, « Étape 2 sur 5 / Les panneaux », bouton or « Raccorder les panneaux » : vu. (1) `#rp9-map` 355 px (>= 299) mais carte recouverte (carte de chiffres, note satellite, légende, barre soleil) : le toit entier n'est pas lisible à 390x664. (3) bande de chiffres : carte à 2 colonnes avec phrase qui passe à la ligne et recouverte par la note satellite : pas sur une ligne. (4) menu déroulant : aucun `select` dans le DOM, NON-JOUEE. | p1_ph_pan.png | Duplicata avec 4 panneaux, 390x664, étape Panneaux. |
| ACAL1275 | NON-JOUEE (clauses 2 et 3), clause 1 vue sur un cas bloqué | Lead sans facture, 390 px, étape Documents : clic « Générer le devis » → POST layout 200 puis résultat « Données insuffisantes pour dimensionner le devis : renseignez la facture d'électricité d'hiver… » ; aucun toast « Aucun changement » (texte absent du DOM). La question `cal-devis-confirmation-taille` / « Confirmer et générer » n'apparaît pas (devis bloqué, donc non atteinte) ; « Enregistrer » avec son toast non cliqué (un toast « Enregistré à 02:26 » est apparu après le clic de génération). Aucun devis envoyé. Une 403 en console non investiguée. | d1_600.png, d1_6000.png | — |
| ACAL1979 | PROUVEE | 1180x820 tactile, étape Panneaux : panneau flottant à droite mesuré [820,160,344,644] (écart de hauteur avec 344x712 du texte, bandeau haut + carte ; maquette fait foi), légende (gauche) et barre soleil (centre) en bas de carte sans couvrir le toit (capture relue). | p1_tab_pan.png | — |

## Autres observations
- Sur le téléphone, avec un lead non localisé, bandeau « Site non localisé » + carte « Localiser » grignotent la carte avant même le tracé.
- Les brouillons autosauvegardés par de simples taps déclenchent « Brouillon d'un autre poste » sur les rejeux.
- WebKit headless ne rend pas la 3D : à rejouer sur appareil réel.
- Au clic sur « Générer le devis », le calepinage est enregistré (« Enregistrement du calepinage… ») avant le résultat.

## Objets créés
Leads « Preuve-P11 … » (id 1508 et suivants) et calepinages dupliqués 236, 238, 243, 245, 246 ; aucune écriture catalogue/société ; aucun devis envoyé.
