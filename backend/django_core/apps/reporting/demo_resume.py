"""NTDMO21/31 — résumé « Ce que vous avez accompli ce mois-ci » (société démo).

Widget du Dashboard réservé aux sociétés de DÉMONSTRATION (``Company.est_demo``) :
une phrase qui aide un commercial de l'opérateur plateforme à raconter une histoire cohérente en
rendez-vous. AUCUNE nouvelle agrégation : on réutilise les sélecteurs existants
(``ventes.selectors.devis_envoyes_periode``, ``installations.selectors.
chantiers_receptionnes``, ``reporting.metriques_ca.ca_ht`` = LE CA HT net
d'avoirs du reporting).

NTDMO31 — le résumé est pré-calculé chaque nuit (tâche ``reporting.
recalcul_nocturne_onboarding``) et SERVI DEPUIS LE CACHE : ``resume_pour_societe``
ne recalcule jamais qu'en cas de défaut de cache (première demande du mois,
purge Redis), puis remet en cache.
"""
import logging
from datetime import date
from decimal import Decimal

from django.core.cache import cache

logger = logging.getLogger(__name__)

#: 26 h : couvre la fenêtre entre deux passages nocturnes (un raté n'éteint pas
#: le widget), sans jamais servir un résumé d'un mois révolu (la clé porte le
#: mois).
TTL_SECONDES = 26 * 3600

_STATUTS_CA = ['emise', 'en_retard', 'payee']


def cle_cache(company_id, today):
    return f'reporting:demo_resume:{company_id}:{today:%Y%m}'


def _debut_fin_mois(today):
    debut = today.replace(day=1)
    if debut.month == 12:
        suivant = date(debut.year + 1, 1, 1)
    else:
        suivant = date(debut.year, debut.month + 1, 1)
    return debut, date.fromordinal(suivant.toordinal() - 1)


def _montant(valeur):
    entier = int(Decimal(str(valeur)).quantize(Decimal('1')))
    return f'{entier:,}'.replace(',', ' ')


def phrase(nb_devis, nb_chantiers, ca_ht):
    """La phrase du widget ; ``ca_ht`` ``None`` : le lecteur n'a pas le droit
    au montant, la phrase n'en parle pas."""
    if ca_ht is None:
        return (f'{nb_devis} devis envoyés, {nb_chantiers} chantiers réceptionnés '
                'ce mois — données de démonstration')
    return (f'{nb_devis} devis envoyés, {nb_chantiers} chantiers réceptionnés, '
            f'{_montant(ca_ht)} MAD facturés ce mois — données de démonstration')


def lit_le_ca_de_la_societe(user):
    """Le CA facturé de TOUTE la société se lit avec le droit aux montants de
    vente (``core.texte_libre.voit_montants_vente``, le même que le module
    Chantiers) et une portée « tout » (ALEC22) : un Commercial, borné à ses
    propres chiffres, ne lit pas celui des autres."""
    from core.texte_libre import voit_montants_vente

    from .services import portee_du_role
    return voit_montants_vente(user) and portee_du_role(user) is None


def resume_pour_compte(user, today=None):
    """``resume_pour_societe`` tel que ``user`` a le droit de le lire. Le cache
    est commun à la société : le montant se retire ici, sur une copie."""
    resume = resume_pour_societe(user.company, today)
    if resume is None or lit_le_ca_de_la_societe(user):
        return resume
    return {**resume, 'ca_facture_ht': None,
            'phrase': phrase(resume['devis_envoyes'], resume['chantiers_receptionnes'], None)}


def calculer_resume(company, today=None):
    """Calcule (sans cache) le résumé du mois courant d'UNE société."""
    from apps.installations.selectors import chantiers_receptionnes
    from apps.reporting.metriques_ca import ca_ht
    from apps.ventes.selectors import devis_envoyes_periode

    today = today or date.today()
    debut, fin = _debut_fin_mois(today)
    nb_devis = devis_envoyes_periode(
        company, date_debut=debut, date_fin=fin).count()
    nb_chantiers = len(chantiers_receptionnes(
        company, date_debut=debut, date_fin=fin))
    ca = ca_ht(company, period=(debut, fin),
               filters={'statut__in': _STATUTS_CA})
    return {
        'mois': f'{today:%Y-%m}',
        'devis_envoyes': nb_devis,
        'chantiers_receptionnes': nb_chantiers,
        'ca_facture_ht': float(ca),
        'phrase': phrase(nb_devis, nb_chantiers, ca),
    }


def precalculer(company, today=None):
    """Calcule ET met en cache le résumé d'une société démo."""
    today = today or date.today()
    resume = calculer_resume(company, today)
    cache.set(cle_cache(company.id, today), resume, TTL_SECONDES)
    return resume


def resume_pour_societe(company, today=None):
    """Résumé servi par l'endpoint : cache d'abord (NTDMO31), calcul seulement
    sur défaut de cache. ``None`` pour une société qui n'est PAS démo."""
    if company is None or not getattr(company, 'est_demo', False):
        return None
    today = today or date.today()
    resume = cache.get(cle_cache(company.id, today))
    if resume is None:
        resume = precalculer(company, today)
    return resume


def precalculer_societes_demo(today=None):
    """Tâche nocturne : pré-calcule le résumé de chaque société démo.
    Une société en échec n'interrompt jamais les suivantes."""
    from authentication.models import Company

    n = 0
    for company in Company.objects.filter(est_demo=True):
        try:
            precalculer(company, today)
            n += 1
        except Exception:  # pragma: no cover - défensif
            logger.warning('demo_resume : échec société %s ignoré',
                           company.id, exc_info=True)
    return n
