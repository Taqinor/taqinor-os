"""MAJEUR1 — LE verdict « l'option avec batterie est-elle livrable à sa taille ? ».

Une seule fonction, lue par la fiche du lead (``selectors_conception._forme``) et par l'écran de devis
(``service.apercu_conception``) : le verdict est celui du balayage des tailles
(``blocs.dimensionnement.tableau``), à la taille de l'option servie. Rien n'est calculé ici.
"""

#: Écart de kWc admis entre l'option et sa ligne : même nombre de panneaux d'un autre module, autre taille.
TOLERANCE_KWC = 0.4


def _ligne_de_l_option(valeurs, blocs):
    """La ligne du tableau des tailles à la taille de l'option avec batterie ; ``None`` si le balayage n'en a pas."""
    lire = {cle: (valeurs['avec'].get(cle) or {}).get('valeur') for cle in ('nb_panneaux', 'puissance_kwc')}
    for ligne in ((blocs or {}).get('dimensionnement') or {}).get('tableau') or []:
        if lire['nb_panneaux'] and ligne.get('panneaux') == lire['nb_panneaux'] \
                and abs(float(ligne.get('kwc') or 0) - float(lire['puissance_kwc'] or 0)) <= TOLERANCE_KWC:
            return ligne
    return None


def livrabilite(etat, marche, option_retenue, valeurs, blocs):
    """``{option, avec: {livrable, verdicts_bloquants_avec, stockage_refuse}}``, ou ``None`` quand le moteur ne dit
    rien de cette taille (jamais un verdict supposé). ``option`` : l'option que les écrans disent retenue, la
    retenue du moteur sauf une option avec batterie non livrable (``sans`` alors, ``None`` si elle est seule)."""
    if etat != 'complet' or marche != 'residentiel' or not (valeurs or {}).get('avec'):
        return None
    ligne = _ligne_de_l_option(valeurs, blocs)
    if ligne is None:
        return None
    livrable = ligne.get('batterie_disponible') is True
    option = option_retenue or None
    if not livrable and option == 'avec':
        option = 'sans' if valeurs.get('sans') else None
    return {'option': option, 'avec': {
        'livrable': livrable,
        'verdicts_bloquants_avec': [] if livrable else list(ligne.get('verdicts_bloquants_avec') or []),
        'stockage_refuse': None if livrable else ligne.get('stockage_refuse')}}
