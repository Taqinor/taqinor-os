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


def _memes_batteries(palier, batteries):
    return sorted((li.get('designation'), li.get('quantite')) for li in palier.get('lignes_batterie') or []) \
        == sorted(batteries)


def ligne_avec_la_batterie_du_devis(ligne, table, batteries):
    """MAJEUR1c — ``ligne`` (tableau des tailles, à la taille de l'option avec batterie) relue pour LA batterie du
    devis : ses économies sont celles de l'option servie (``table`` = ``valeurs.avec``), jamais celles du meilleur
    palier du balayage, qui porte parfois une autre batterie. Coût, retour, résiduel et remplissage viennent du
    palier de CETTE batterie (``batteries`` : ``[(désignation, quantité)]``) ; hors balayage, ils sont omis. Une
    ligne non livrable, ou d'un autre module, reste telle quelle : le verdict ne bouge pas."""
    lu = {cle: (table.get(cle) or {}).get('valeur')
          for cle in ('puissance_kwc', 'economies_annuelles', 'autoconsommation', 'couverture')}
    if ligne.get('batterie_disponible') is not True or lu['economies_annuelles'] is None \
            or abs(float(ligne.get('kwc') or 0) - float(lu['puissance_kwc'] or 0)) > TOLERANCE_KWC:
        return ligne
    palier = next((p for p in ligne.get('balayage_stockage') or [] if _memes_batteries(p, batteries)), None)
    if palier is None:  # la batterie du devis est hors balayage : ses colonnes propres sont omises
        relue = dict(
            ligne, batterie_kwh=None, cout_avec_ttc=None, payback_avec_annees=None,
            residuel_avec_kwh_mois=None, residuel_kwh_mois=None, tranche_apres_avec=None, tranche_apres=None,
            remplissage=None, lignes_avec=[])
    else:  # QJR48 — les colonnes d'un palier sont posées par leur seul lecteur, le dimensionnement
        from apps.ventes.dimensionnement import _ligne_avec_palier
        relue = _ligne_avec_palier(ligne, palier)
    return dict(
        relue, economie_avec_mad=lu['economies_annuelles'], taux_autoconso_avec=lu['autoconsommation'],
        couverture_avec=lu['couverture'])


def livrabilite(etat, marche, option_retenue, valeurs, blocs, choisie=None):
    """``{option, avec: {livrable, verdicts_bloquants_avec, stockage_refuse}}``, ou ``None`` quand le moteur ne dit
    rien de cette taille (jamais un verdict supposé). ``option`` : l'option que les écrans disent retenue, la
    retenue du moteur sauf une option avec batterie non livrable (``sans`` alors, ``None`` si elle est seule),
    à moins que le vendeur l'ait CHOISIE : ``choisie()`` (D-ACAL-366), lue seulement dans ce cas ; son choix reste et
    le verdict le dit non livrable."""
    if etat != 'complet' or marche != 'residentiel' or not (valeurs or {}).get('avec'):
        return None
    ligne = _ligne_de_l_option(valeurs, blocs)
    if ligne is None:
        return None
    livrable = ligne.get('batterie_disponible') is True
    option = option_retenue or None
    if not livrable and option == 'avec' and not (choisie and choisie()):
        option = 'sans' if valeurs.get('sans') else None
    return {'option': option, 'avec': {
        'livrable': livrable,
        'verdicts_bloquants_avec': [] if livrable else list(ligne.get('verdicts_bloquants_avec') or []),
        'stockage_refuse': None if livrable else ligne.get('stockage_refuse')}}


def option_a_montrer(conception, *, batterie_choisie=False):
    """L'option (``'sans'``, ``'avec'`` ou ``None``) qu'un écran dit retenue pour ``conception`` (forme servie) : celle
    du verdict, jamais une batterie non livrable. ``batterie_choisie`` : le vendeur l'a demandée
    (``geometrie.batterie_choisie``) ; son choix reste, l'écran montre le verdict à côté."""
    retenue = conception.get('option_retenue') or None
    verdict = conception.get('livrabilite')
    return retenue if batterie_choisie or not verdict or retenue != 'avec' else verdict['option']
