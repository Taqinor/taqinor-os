WebKitGTK 2.52.6, zone de page 390x844 : 6 écrans joués sur 6 ; S1 : 0, S2 : 1 ; débordements : 0 ; erreurs JS : 0

Instrument : http://127.0.0.1:5173, 27/12/2026. Captures : cap/ (cr_* = même écran sous Chromium). Mesures brutes : resultats.json.

## Écrans (scrollWidth = 390 partout ; 0 erreur JS ; 0 cible < 44 px dans la carte, la bulle et le panneau)
| Écran | Doré PEM visible | Capture | Sous Chromium |
|---|---|---|---|
| 1. TelBienvenue Technicien | 1 « Ouvrir ma journée » | 01_bienvenue_tech | non comparé |
| 1. TelJournee | 1 « Le faire maintenant » | 03_journee_carte | identique (cr_03) |
| 2. TelGeste matériel : bulle y 514-688, bouton y 720-768 non recouvert | 1 (le bouton « Confirmer ») | 04_geste_materiel | identique, sauf anneau doré autour du tiroir, absent sous WebKit (cr_04) |
| 2. TelGeste arrivée : bulle y 395-569, bouton « Check-in » non recouvert | 1 | 08_geste_arrivee | identique (cr_08) |
| 3. TelAide : tient, se ferme (flèche retour) | « Le faire maintenant » + pastille de l'interrupteur | 09_aide_geste, 09b_aide_fermee | non comparé |
| 4. Bienvenue + accueil Commercial : le doré mène à /crm/relances et coche le geste | 1 | 10_bienvenue_com, 12_accueil_com | identique (cr_10, cr_12) |
| 5. TelReferent (menu puis « Accompagner Mehdi ») | 0 (personne n'est bloqué) | 21_referent_tiroir, 22_referent_ecran | identique (cr_22) |
| 6. File du jour /crm/relances, carte + ligne d'exemple | 1 sur la carte | 13_relances, 15_relances_exemple | non comparé |

Aide Commercial (17_aide_com) : tient en largeur, défile verticalement (875 px pour 844), se ferme.

## Geste réel coché
Technicien wk_tech, intervention 33 : 8 cases du matériel cochées puis « Confirmer « Tout est chargé » » : la carte passe de « 1 sur 5 » à « 2 sur 5 », geste suivant « Pointer l'arrivée » (07_carte_geste_suivant). Réussi.

## Défauts (aucun n'apparaît propre à WebKit)
- WK-1 (S2) Matériel : des appuis rapprochés sont perdus sans message. Chaque coche désactive TOUTES les cases jusqu'à la réponse du serveur (~1,3 à 1,8 s ici). Gestes : « Le faire maintenant » puis toucher les cases toutes les 0,4 s. Obtenu : 8 appuis -> 3 retenus ; rejoué : 5 -> 1 (clics_rapides.json). Grisé à peine visible (05_materiel_coche, 05c_cases_grisees). Attendu : chaque appui compte, ou l'attente se voit. Non rejoué sous Chromium (le code lu, `disabled={busy}`, laisse attendre la même chose).
- WK-2 (S3) « Le faire maintenant » (matériel) ouvre le tiroir déjà défilé : titre « Matériel à charger » à y=-316, les premiers articles cachés au-dessus (04_geste_materiel). Pareil sous Chromium (cr_04).
- WK-3 (S3) Après confirmation, la bulle « Cocher le matériel ... Se coche tout seul quand le matériel est confirmé / Plus tard » reste dans le tiroir (encore là après 8 s), alors que le geste est fait (06_apres_confirmation, 06b_apres_15s). Vu une fois, non comparé sous Chromium.
- WK-4 (S4) Bienvenue Commercial : la bande du bouton collé recouvre la dernière ligne « Fixer un rappel » à l'arrivée, le texte dépasse au-dessus et au-dessous (10_bienvenue_com). Pareil sous Chromium.

## À vérifier (pas un défaut établi)
- Commercial, « Le faire maintenant » depuis la file : la page défile jusqu'à la ligne d'exemple mais je ne vois ni bulle ni mise en évidence sur « Appeler » (19_geste_com_avec_numero). Une mise en évidence brève a pu m'échapper ; non comparé sous Chromium.

## Notes hors périmètre
- /apps : étoile et poignée de déplacement des tuiles 19x19 px.

## Limites
Ce n'est PAS Safari iOS sur un iPhone : moteur WebKitGTK sous Linux, agent « bureau », polices Linux, aucun tactile (clics), pas de clavier virtuel, barre d'adresse ni zones sûres. Largeur 390 obtenue en ouvrant une fenêtre surgissante 390x844 (la fenêtre MiniBrowser ne descend pas sous 447). Le relevé d'erreurs est installé après le chargement : une erreur pendant le chargement initial échappe (vérifié par une erreur témoin qu'il fonctionne ensuite ; le bandeau « Une erreur inattendue » vu pendant ce test venait de moi).

## Données créées sur la pile partagée (laissées en place)
wk_ref, wk_tech, wk_com (mot de passe de la fiche) ; matériel confirmé et conditions de géolocalisation acceptées sur l'intervention 33 ; fiche d'exemple (lead 142) et numéro 0662000092 pour wk_com.

## Arrêté
Ma session WebDriver, puis WebKitWebDriver (21942), Xvfb :100 (21939), xvfb-run (21924). Rien d'autre ; la pile et l'Xvfb :99 restent.
