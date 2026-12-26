# Brief de dessin — maquette 1 (après deux tours d'amélioration, 26/12/2026)

Tu dessines des écrans (HTML statique) du module Stock d'un ERP d'installateur solaire. Tes seuls fichiers :
`sources/<Nom>.html` pour les noms de ta mission (plus les `.dc.html` et captures que les scripts produisent). Ne touche
aucun autre fichier. Aucune commande git. Icônes : `camion` = charger, `haut` (ajoutée) = sortir. L'écran Plus n'a aucun bouton doré (`dores: 0`). Brouillons éventuels dans le sous-dossier du scratchpad nommé dans ta mission.

À lire
1. `BRIEF-MAQUETTES.md` : format, raccourcis de `construire.py`, règles de dessin, données d'exemple.
2. `../amelioration/A2-HARMONISATION.md` : la table de vérité (noms, chiffres par lieu, mouvements du jour) et les
   corrections à appliquer à ton plan. ELLE PRIME sur le plan et sur les données de `BRIEF-MAQUETTES.md`.
2 bis. `../amelioration/A2-DECISIONS.md` : les 14 règles communes et les réponses de Reda. Elles priment sur tout le reste.
3. LE PLAN de chacun de tes écrans : la section `## <Nom>` du fichier `../amelioration/A2-ecrans-*.md` nommé dans ta
   mission. C'est ton cahier : textes exacts, chiffres exacts, zones, un seul bouton doré. Suis-le ; si une zone ne tient
   pas dans le cadre, garde l'essentiel et dis dans ton message final ce que tu as retiré.
4. La référence de FINITION (à égaler, pas à recopier) : `brouillon-0/sources/Main.html` et sa capture
   `brouillon-0/captures/Main.png` ; pour le téléphone `brouillon-0/captures/TelAccueil.png` et sa source. Si ton écran
   existait dans le brouillon 0 (`brouillon-0/sources/<Nom>.html`, ou `TelSortie` pour `TelCharger`), pars de lui et
   transforme-le selon le plan.
5. `../../l5-calepinage/maquettes-v2/LANGAGE.md` (jetons de couleur et de forme).

Méthode
- Depuis ce dossier : `python3 construire.py <Noms> && node capturer.cjs <Noms>` (tes noms seulement).
- REGARDE chaque `captures/<Nom>.png` avec l'outil Read et corrige ; quatre passes de regard au moins par écran. But :
  `dehors: []`, `petits: []`, `dores: 1`, `cibles: []` au téléphone, aucun texte coupé ni chevauché, rien de vide ni de
  tassé, cinq tailles de texte au plus. (`coupe` peut lister de grands chiffres en `line-height: 1` : sans importance.)
- Chaque calcul affiché est juste. Aucun sigle, aucun mot anglais, aucun prix au téléphone, tout montant au bureau porte
  « visible par vous seulement ».
- Liens entre écrans : seulement vers les 18 noms de `A2-DECISIONS.md` (`<Nom>.dc.html`).
- Beauté d'abord : c'est ce que le fondateur jugera. Air, alignements, hiérarchie nette, un seul bouton doré.

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »
Message final : 8 lignes au plus, avec la dernière sortie de capturer.cjs et ce qui s'écarte du plan.
