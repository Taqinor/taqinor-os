"""MAJEUR1d — l'option qu'un devis à deux options RECOMMANDE quand le vendeur n'a rien choisi.

Même règle que la fiche du lead et l'atelier (``livrabilite.livrabilite``), sur les études et les panneaux du
devis lui-même : une batterie que le moteur dit non livrable à cette taille n'est jamais recommandée toute seule.
Le devis garde ses deux options, leurs lignes et leurs prix ; seul ``etude_params.recommended_option`` est écrit,
et seulement sur un brouillon résidentiel. Un choix du vendeur (la batterie choisie dans la pose ou sur la
fiche, ou l'option recommandée prise au menu du devis) n'est jamais défait.

MAJEUR1e — ce que le serveur range lui-même porte le marqueur ``recommended_option_auto`` et suit les études, dans
les deux sens. Toute autre écriture de ``recommended_option`` retire ce marqueur (``etude_schema.fusionner``) : une
option sans marqueur est un choix. L'écran sur « Auto » envoie ``null``, jamais le conseil qu'il affiche.

MAJEUR1h — un seul point de passage : ranger la table des tailles (``etude_schema.ecrire``, seul écrivain, seul
propriétaire) relit la recommandation ; ``etudes.rafraichir_dimensionnement_devis`` la relit quand la table ne change
pas. Un chemin qui refait l'étude n'a donc rien à appeler.
"""
from copy import copy


def _avec_ses_lignes(devis):
    """Une copie de lecture de ``devis``, lignes, produits et fiches lus en UNE requête (le cache de lignes de
    l'appelant n'est ni lu ni changé)."""
    from django.db.models import Prefetch, prefetch_related_objects

    from apps.ventes.models import LigneDevis

    lu = copy(devis)
    lu._prefetched_objects_cache = {}
    prefetch_related_objects(
        [lu], Prefetch('lignes', queryset=LigneDevis.objects.select_related('produit__fiche_technique')))
    return lu


def _batterie_choisie(devis):
    """MAJEUR1f — la batterie est-elle choisie dans la pose, sinon sur la fiche ? Le calepinage du devis, sinon celui
    du lead : ce que lit l'aperçu de l'écran (``service.apercu_conception``)."""
    from apps.ventes.conception.porte_calepinage import calepinage_lie_au_devis
    from apps.ventes.conception.pose_de_l_apercu import calepinage_lu
    from apps.ventes.domain.geometrie import batterie_choisie

    lu = calepinage_lu(devis.lead, devis.company, calepinage_lie_au_devis(devis.pk, devis.company))
    return batterie_choisie(getattr(lu, 'roof_layout', None), devis.lead)


def recommandation_automatique(devis):
    """``'Sans batterie'`` quand la batterie du devis n'est pas livrable à sa taille et que personne ne l'a choisie ;
    ``None`` sinon (la recommandation par défaut du document reste), ou quand le moteur n'en dit rien."""
    from apps.ventes.conception.livrabilite import livrabilite
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues_de_l_option
    from apps.ventes.domain.scenario import SCENARIO_SANS_BATTERIE
    from apps.ventes.quote_engine.lignes_classement import panneaux_et_watt_lu
    from apps.ventes.utils.options import deux_options_declarees

    tailles = ((devis.etude_params or {}).get('dimensionnement') or {}).get('tableau') or []
    if (devis.mode_installation or 'residentiel') != 'residentiel' \
            or all(taille.get('batterie_disponible') is True for taille in tailles):
        return None  # rien à lire : le moteur ne refuse la batterie à aucune taille
    devis = _avec_ses_lignes(devis)
    if not deux_options_declarees(devis):
        return None
    panneaux, watt = panneaux_et_watt_lu(lignes_vendues_de_l_option(devis, 'avec'))
    if not panneaux or not watt:
        return None
    valeurs = {'sans': True, 'avec': {'nb_panneaux': {'valeur': panneaux},
                                      'puissance_kwc': {'valeur': panneaux * float(watt) / 1000}}}
    verdict = livrabilite('complet', 'residentiel', 'avec', valeurs, devis.etude_params,
                          choisie=lambda: _batterie_choisie(devis))
    return SCENARIO_SANS_BATTERIE if verdict and verdict['option'] == 'sans' else None


def recommander_l_option_livrable(devis):
    """Range (ou retire) la recommandation automatique du BROUILLON ``devis``, marquée ``recommended_option_auto``.
    Une option rangée sans le marqueur est un choix du vendeur : elle reste. Rend l'option rangée, ou ``None``."""
    from apps.ventes.domain.etude_schema import PIPELINE, ecrire
    from apps.ventes.models import Devis

    etude = devis.etude_params or {}
    rangee = etude.get('recommended_option') or None
    if getattr(devis, 'statut', None) != Devis.Statut.BROUILLON \
            or (rangee and not etude.get('recommended_option_auto')):
        return rangee
    option = recommandation_automatique(devis)
    if option != rangee:
        ecrire(devis, proprietaire=PIPELINE, recommended_option=option,
               recommended_option_auto=True if option else None)
    return option
