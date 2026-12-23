"""P98-04 — la production, les économies et le retour sur investissement d'un devis AVANT et APRÈS une
resynchronisation, pour son aperçu (:mod:`apercu_resynchro`).

« Aucune ligne ne change » se lisait à côté d'une production qui passait de 11 490 à 11 071 kWh/an. Aucun
calcul ici : chaque chiffre est LU sur ``build_quote_data``, la source du PDF et de la page client ; l'« après »
est lu une fois les études refaites par le geste réel (``etudes.rafraichir_etudes_du_devis``), DANS le point de
sauvegarde que l'aperçu annule. Un chiffre absent vaut ``None``, jamais un chiffre inventé."""
import logging

from .concordance_calepinage import _production_concorde
from .dimensionnement_devis import _payback_servi

__all__ = ['MESSAGE_A_CONFIRMER', 'chiffres_du_devis', 'etude_apres', 'etude_de_l_apercu']

logger = logging.getLogger(__name__)

MESSAGE_A_CONFIRMER = ("Production, économies et retour sur investissement estimés pour la nouvelle composition : "
                       "à confirmer par la simulation.")


def _positif(valeur, decimales):
    try:
        lu = round(float(valeur), decimales)
    except (TypeError, ValueError):
        return None
    return (int(lu) if decimales == 0 else lu) if lu > 0 else None


def _options(data):
    if data.get('nb_options') == 2:
        return ('sans', 'avec')
    return ('sans',) if data.get('recommended') == 'Sans batterie' else ('avec',)


def chiffres_du_devis(devis):
    """``{sans, avec}`` : production (kWh/an), économies (MAD/an) et retour (années) de chaque option VENDUE,
    ``None`` pour une option que le devis ne propose pas. ``None`` hors résidentiel (le retour d'un devis
    professionnel ou d'un pompage vient d'une autre étude) ou si le devis n'est pas lisible."""
    from django.db import transaction

    from apps.ventes.quote_engine.builder import build_quote_data

    if (getattr(devis, 'mode_installation', None) or '').strip().lower() != 'residentiel':
        return None
    try:
        with transaction.atomic():
            data = build_quote_data(devis, {'pdf_mode': 'onepage'})
    except Exception:  # noqa: BLE001 — l'aperçu se sert sans ces chiffres, jamais avec des faux (D-ENF22-BLE001)
        logger.warning('P98-04 : chiffres du devis %s illisibles pour son aperçu', getattr(devis, 'pk', None),
                       exc_info=True)
        return None
    vendues = _options(data)
    return {option: {
        'production_kwh': _positif(data.get('prod_kwh_%s' % option), 0),
        'economies_annuelles': _positif(data.get('eco_s_ann' if option == 'sans' else 'eco_a_ann'), 2),
        'payback_annees': _positif(_payback_servi(data, option, repli=lambda: None), 1),
    } if option in vendues else None for option in ('sans', 'avec')}


def etude_apres(devis_pk):
    """``(chiffres, confirmes)`` une fois les études refaites comme le geste réel les refait — à appeler DANS le
    point de sauvegarde de l'aperçu, lignes déjà écrites. Un devis envoyé se lit comme sa version suivante :
    règles courantes, études forcées. ``confirmes`` : la production est celle d'une simulation à jour."""
    from django.db import transaction

    from apps.ventes.conception.porte_calepinage import calepinage_lie_au_devis
    from apps.ventes.models import Devis

    from .etudes import rafraichir_etudes_du_devis
    from .regles_calcul import REGLES_COURANTES
    from .resynchronisation import _relever_regles_du_brouillon

    try:
        with transaction.atomic():
            relu = Devis.objects.get(pk=devis_pk)
            brouillon = relu.statut == Devis.Statut.BROUILLON
            if brouillon:
                _relever_regles_du_brouillon(relu)
            else:
                relu.regles_calcul = REGLES_COURANTES
                relu.save(update_fields=['regles_calcul'])
            rafraichir_etudes_du_devis(relu, force=not brouillon)
            relu = Devis.objects.get(pk=devis_pk)
            calepinage = calepinage_lie_au_devis(relu.pk, relu.company)
            return chiffres_du_devis(relu), _production_concorde(relu, calepinage) is True
    except Exception:  # noqa: BLE001 — best-effort, comme les études du geste réel (D-ENF22-BLE001)
        logger.warning('P98-04 : études « après » indisponibles pour l’aperçu du devis %s', devis_pk, exc_info=True)
        return None, False


def etude_de_l_apercu(avant, apres, confirmes):
    """La clé ``etude`` de l'aperçu ; ``None`` quand rien n'est lisible."""
    if avant is None and apres is None:
        return None
    a_confirmer = apres is not None and not confirmes
    return {'avant': avant, 'apres': apres, 'a_confirmer': a_confirmer,
            'message': MESSAGE_A_CONFIRMER if a_confirmer else None}
