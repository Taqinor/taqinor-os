"""L5F-284 — ce que la fiche d'un lead SIGNÉ lit : le devis ACCEPTÉ et SON option.

La version rangée de la conception suit la fiche du lead et ses brouillons : après la signature, elle peut décrire une
installation que le client n'a pas achetée. :func:`servir_le_devis_accepte` pose sur la forme servie les chiffres RANGÉS
du devis accepté, à l'option acceptée. Lecture seule : ni le devis, ni la version rangée, ni le PDF ne changent.
"""
from types import SimpleNamespace

OPTIONS_EN_MOTS = {'sans': 'sans batterie', 'avec': 'avec batterie'}


def devis_accepte_du_lead(company, lead):
    """LE devis retenu du lead (règle unique du CRM, ``crm.devis_retenu``) s'il est accepté, sinon ``None``."""
    from apps.crm.devis_selectors import devis_retenu_de

    from ..models import Devis
    from ..selectors_listes import BLOCS_LOURDS
    if company is None or lead is None:
        return None
    devis = devis_retenu_de(lead, Devis.objects.filter(
        company=company, lead_id=lead.pk).defer(*BLOCS_LOURDS).select_related('company'))
    return devis if devis is not None and devis.statut == Devis.Statut.ACCEPTE else None


def option_du_devis(devis, lignes):
    """``'sans'`` ou ``'avec'`` : l'option acceptée ; un devis à option unique, celle que ses lignes vendent."""
    from ..selectors_conception import _vend_l_option
    from ..utils.options import AVEC_BATTERIE, SANS_BATTERIE, option_effective

    effective = option_effective(devis)
    if effective in (AVEC_BATTERIE, SANS_BATTERIE):
        return 'avec' if effective == AVEC_BATTERIE else 'sans'
    return 'avec' if _vend_l_option(devis, 'avec', lignes) else 'sans'


def _table(devis, option, lignes, marche, cles):
    """La table §2 de l'option acceptée, LUE sur le devis ; une clé que le devis ne porte pas vaut ``None``."""
    from ..selectors_calepinage import _devis_servi
    from .valeurs import _bilan, _materiel, _produits, _v

    etude = devis.etude_params if isinstance(devis.etude_params, dict) else {}
    panneaux, (nombre, _watt), onduleurs, batteries, _lignes = _materiel(SimpleNamespace(lignes=lignes), option)
    table = {cle: _v(None, source='devis') for cle in cles}
    lues = {
        'nb_panneaux': (nombre or None, 'panneaux'),
        # La même lecture que ``conception.devis.kwc`` de la fiche.
        'puissance_kwc': (_devis_servi(devis)['kwc'], 'kWc'),
    }
    if marche == 'agricole':
        lues['m3_jour'] = (etude.get('m3_jour'), 'm³/jour')
        for cle, role in (('pompe', 'pompe'), ('variateur', 'variateur_pompage')):
            ligne = next((li for li in lignes if getattr(li.produit, 'role_pompage', '') == role), None)
            lues[cle] = ({'produit': ligne.produit_id, 'nom': getattr(ligne.produit, 'nom', '') or ligne.designation}
                         if ligne else None, None)
    else:
        production, mensuelle, autoconso, couverture, economies, conso, _f, _s = _bilan(
            SimpleNamespace(marche=marche, etude_params=etude), option)
        lues.update({
            'module': (panneaux[0].designation if panneaux else None, None),
            'onduleurs': (onduleurs or None, None),
            'nombre_onduleurs': (sum(o['quantite'] for o in onduleurs) or None, 'onduleurs'),
            'production_annuelle': (production, 'kWh/an'),
            'production_mensuelle': (mensuelle or None, 'kWh'),
            'autoconsommation': (autoconso, 'ratio'), 'couverture': (couverture, 'ratio'),
            'economies_annuelles': (economies, 'MAD/an'), 'consommation_annuelle': (conso, 'kWh/an')})
        table.update({cle: dict(v, source='devis') for cle, v in _produits(panneaux, onduleurs, batteries).items()})
        table['payback'] = _v(None, 'ans', 'devis')
    table.update({cle: _v(valeur, unite, 'devis') for cle, (valeur, unite) in lues.items()})
    return table


def servir_le_devis_accepte(forme, version, devis):
    """``forme`` (contrat ``conception_lead.json``) avec les chiffres du devis accepté : une seule option, la sienne.

    Ce qui ne parle que de la version calculée (suppositions, pose, verdict de livraison, « recalcul en cours ») n'est
    plus servi : ces phrases décriraient une autre installation. ``ecart_devis`` et ``brouillons_a_mettre_a_jour``
    gardent leur sens, l'écran des devis les lit."""
    from ..selectors_conception import _payback_servi
    from ..utils.options import (
        AVEC_BATTERIE, SANS_BATTERIE, deux_options_declarees, filter_lines_for_option, lignes_avec_produit)

    toutes = list(lignes_avec_produit(devis))
    marche = devis.mode_installation or version.marche
    option = option_du_devis(devis, toutes)
    lignes = (filter_lines_for_option(toutes, AVEC_BATTERIE if option == 'avec' else SANS_BATTERIE, devis=devis)
              if deux_options_declarees(devis, lignes=toutes) else toutes)
    cles = (forme['valeurs'].get(option) or next(iter(forme['valeurs'].values()), {})) if forme['valeurs'] else {}
    valeurs = {option: _table(devis, option, lignes, marche, cles)}
    lue = SimpleNamespace(etat='complet', marche=marche, blocs=version.blocs or {})
    valeurs, payback = _payback_servi(lue, valeurs, devis=devis)
    return dict(
        forme, etat='complet', refus=None, marche=marche, option_retenue=option, valeurs=valeurs,
        payback_devis=payback, perimee=False, livrabilite=None, suppositions=[], production_comptee=None,
        production_nulle=None,
        entrees_utilisees={cle: v for cle, v in (forme.get('entrees_utilisees') or {}).items() if cle != 'pose'},
        declencheur={'raison': 'Chiffres du devis accepté %s, %s.' % (
            devis.reference, OPTIONS_EN_MOTS[option]) if marche != 'agricole'
            else 'Chiffres du devis accepté %s.' % devis.reference, 'champs': [], 'origine': 'devis_accepte'},
        devis_accepte={'id': devis.pk, 'reference': devis.reference, 'option': option,
                       'kwc': valeurs[option]['puissance_kwc']['valeur'], 'total_ttc': str(devis.total_ttc)})


def conception_servie_du_lead(company, lead):
    """La conception que la fiche montre : la version courante, ou les chiffres du devis ACCEPTÉ d'un lead signé."""
    from ..selectors_conception import _forme, _versions

    version = _versions(company, lead.pk, None).filter(courante=True).select_related('company').first()
    if version is None:
        return None
    devis = devis_accepte_du_lead(company, lead)
    forme = _forme(version, payback=devis is None)
    return forme if devis is None else servir_le_devis_accepte(forme, version, devis)
