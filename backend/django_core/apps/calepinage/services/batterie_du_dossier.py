"""P96-01 — LA batterie du dossier : une seule décision pour tous les documents.

Le schéma seul montrait la batterie du devis lié, le schéma embarqué dans le rapport
et le bordereau ne lisaient que la batterie DÉCLARÉE dans l'entrée électrique : deux
règles, donc deux dossiers différents remis au même client. Le document « schéma
électrique » (``services.sld``) et l'entrée du moteur électrique (``services.electrique``,
d'où sortent la planche, le rapport et le bordereau) appellent tous les deux
:func:`batterie_du_dossier`.
"""
from __future__ import annotations


def batterie_du_dossier(calepinage, donnees, materiel):
    """SCHEL-B2 — ``(batterie, option)`` : la batterie DÉCLARÉE, ou celle de l'option
    « avec » que la conception du calepinage retient — résolue par
    ``chaines.batterie_du_calepinage`` (la ligne du devis lié comprise). ``batterie`` :
    ``{designation, unites, capacite_kwh, tension_v}`` ou ``None``. Capacité =
    ``kwh_nominal`` de la fiche × packs, jamais la capacité utile supposée ; ``None``
    quand la fiche ne la publie pas. Lecture seule : l'entrée électrique (et son
    empreinte) n'est pas touchée."""
    from apps.stock.selectors import specs_for_produit

    from .chaines import batterie_du_calepinage
    from .devis_retenu import conception_du_calepinage, lecture_de_liste, option_retenue

    saisie = donnees.get('batterie') if isinstance(donnees, dict) else None
    option = None
    if not isinstance(saisie, dict) or not saisie:
        # Lecture de LISTE : la version rangée telle quelle, sans relance en file ni
        # péremption — ce dessin ne déclenche jamais de calcul.
        with lecture_de_liste():
            option, _valeurs = option_retenue(conception_du_calepinage(calepinage))
        if option != 'avec':
            return None, option
    trouvee = batterie_du_calepinage(calepinage, donnees, materiel)
    if trouvee is None:
        return None, option
    packs = trouvee.get('packs') or 1
    nominal = (((trouvee.get('specs') or {}).get('grandeurs') or {})
               .get('kwh_nominal') or {}).get('valeur')
    fiche = specs_for_produit(trouvee.get('produit')) or {}
    return {'designation': trouvee.get('designation'), 'unites': packs,
            'capacite_kwh': round(float(nominal) * packs, 3) if nominal else None,
            'tension_v': fiche.get('v_nominal') if isinstance(fiche, dict) else None}, option
