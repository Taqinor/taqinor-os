# ACAL533 - tableau « Objets du site » (joueur, pile 1, 1440 × 900)
Clause jouée (ÉCRAN, partie du verdict COMPOSÉ) : le « — » sans hauteur, les libellés de provenance, les deux listes de filtre, tailles ≥ 12 px / lignes ≥ 44 px, et la place du bloc. Liste de 30, tri, clic et masquage sont déjà prouvés par test : seulement revérifiés au passage.
État préparé : calepinage 41 (lead 47) par l'API : 2 pans (Zone 1, Zone 2), 15 obstacles chacun (4 types, provenances RELEVE/DEVINE/PLAN/DECLARE_CLIENT, un obstacle sur quatre sans hauteur) : données de démonstration. Gestes : `/calepinage/41?mode=expert`, rail « Toit », clic sur le résumé « Objets du site (30) », filtres, clic sur une ligne de Zone 2.
VU (ACAL533-mesures.json ; captures 2 et 4 regardées) :
- Bloc replié visible à côté du panneau de droite : « Objets du site (30) » (summary 44 px de haut, 12 px de police).
- 30 lignes de la forme « Climatiseur / groupe de clim · 0,8 × 0,8 m · hauteur 0,8 m · Deviné · Zone 1 ». Hauteur absente : « hauteur — » (ex. « Cheminée · 0,6 × 0,5 m · hauteur — · Plan · Zone 1 »). Provenances en mots : « Deviné », « Plan », « Relevé sur place », « Déclaré par le client ». Les non mesurés (Deviné, Plan) en premier, les relevés/déclarés en fin.
- Tailles : lignes 55–74 px de haut, texte 14 px ; étiquettes 12 px, listes 44 px de haut.
- Listes : Type = Tous / Climatiseur / Lanterneau / Ventilation / Cheminée ; Provenance = Toutes / Deviné / Plan / Relevé sur place / Déclaré par le client. Provenance « Deviné » ⇒ 6 lignes ; + Type « Cheminée » ⇒ 1 ligne.
- Clic sur une ligne de Zone 2 : la ligne passe en ambre, la carte bascule sur Zone 2 (cadre à poignées), et le bloc « OBSTACLE SÉLECTIONNÉ » du panneau d'édition est rendu (Provenance, Type…), mais plus bas que les 30 lignes (hors de l'écran sans défiler). Le bandeau passe à « Modifications non enregistrées » après ce clic.
Observation : le libellé du pan est « Zone 1 / Zone 2 » (ACAL1430), pas le libellé « Pan Sud » du document.
Non joué : maquette (aucune pour ce bloc) ; édition (non voulue).
Avis : TENU pour les clauses d'écran (« — », libellés, filtres, 12/44 px, place).
