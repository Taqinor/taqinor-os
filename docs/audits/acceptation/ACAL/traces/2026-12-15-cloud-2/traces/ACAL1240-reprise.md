# ACAL1240 (reprise) — page publique d'un devis d'extension (A existant 10, B neuf 6)
- Pile 1, site public Astro http://127.0.0.1:4321/proposition/<jeton> (jeton du devis DEV-DEMO-0002, posé par le shell au premier essai), 1440 × 900 puis 390 × 844. Devis statut `envoye` (posé par le shell, aucun envoi cliqué). roof_layout posé par le shell : zone A `existant:true` (10), zone B neuve (6), result.panels = 6.
- Script : e2e/acceptation/zzP7-1240r.spec.js (+ zzP7-1240s.spec.js, sonde du DOM) ; JSON : ACAL1240r.json (état final), ACAL1240r_ligne20.json (premier passage), ACAL1240s.json.
## Ce qui a été fait / VU
1. Premier passage (lignes du devis = 20 panneaux 550 W, restées de la démo) : page 200, charge en ~15 s. VU (ACAL1240r_ligne20_1440.png et _390.png, ouvertes ; JSON) : « 11 kWc · 20 panneaux », « 16 894 kWh / an », « 20 × 550 W panneaux », « 20 × Panneau mono 550W ». Aucune mention de 16, de 10, de « existant », de « Pan A/B » dans le texte de la page (mesure du script). Ce « 20 » vient des lignes du devis, sans rapport avec 10+6 : la clause ne le concerne pas.
2. Pour rendre le devis cohérent avec une extension de 6 modules neufs, état posé par le shell : quantité de la ligne panneau mise à 6 (le devis passe de « layout_stale: true » à false). L'API publique sert alors nb_panneaux = 6, layout_nb_panneaux = 6, roof_layout.zones = [zA existant:true (count 10), zB (count 6)], result.panels = 6.
3. Deuxième passage : VU (ACAL1240r_390.png ouverte ; ACAL1240r_1440.png et _full.png produites, JSON) : « 3,3 kWc · 6 panneaux » (bureau et mobile), total « 42 000 MAD », « 5 068 kWh / an ». Aucun « 16 », aucun « 10 panneaux » (« 11,36 kWc » n'apparaît que dans le bloc « installation la plus proche », autre installation réelle). Les 16 modules ne sont donc pas présentés comme vendus (ni 16, ni 10+6 ne s'affichent).
4. Page longue (ACAL1240r_1440_full.png, ouverte en tranches au passage 1) : aucun visualiseur 3D / plan de toit sur la page : 0 canvas, aucun bloc toit (ACAL1240s.json). La 3D publique que le dossier annonçait « dessine les 16 modules » n'existe pas sur cette page : rien à comparer.
## Écart / remarque
- Rien d'anormal vu à l'écran.
- Constat de lecture : la page tire son compte des lignes du devis (nb_panneaux), pas du layout : si les lignes d'un devis d'extension comptent les 16 modules, la page affichera 16 ; ce cas n'a pas été joué (non vérifié).
## Console / réseau
- Erreurs console / page : aucune (champ err = []) aux deux tailles.
