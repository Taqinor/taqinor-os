"""Fixtures des tests du moteur de conception (``test_conception_lead``).

Le préfixe ``_`` garde ce module hors de la découverte (``test*.py``) : aucun test ici.
Extraites de ``test_conception_lead.py`` (fichier mur, budget nul), corps inchangés.
"""


def _reglages_de_la_societe(company):
    """Les singletons de réglages société naissent à leur PREMIÈRE lecture
    (``TariffSettings.get`` : ``get_or_create``) — une lecture de réglage, pas
    une écriture du pipeline : matérialisés AVANT la capture."""
    from apps.parametres.models import CompanyProfile
    from apps.parametres.models_tariff import TariffSettings

    TariffSettings.get(company=company)
    # ADEV133 — le profil société naît aussi à sa première lecture
    # (``creation.devise_par_defaut`` : ``CompanyProfile.get``).
    CompanyProfile.get(company=company)


def _absents_sans_mode_meteo(agricole=False):
    """Bascule 15 — la société des fixtures n'a JAMAIS choisi son mode météo (réglage
    sans défaut, voulu : aucun chiffre inventé, refus nommé ``test_sans_mode_meteo_409_nomme``) :
    le plan par défaut d'un lead sans toit est REFUSÉ et le moteur le DIT (absent nommé et
    supposition ``plan_par_defaut_non_simule``) ; la production de la ville reste, celle des goldens."""
    from apps.calepinage.services.manquants_simulation import MOTIF_MODE_METEO_ABSENT

    if agricole:  # le pompage n'a pas de plan par défaut : il suit sa pose (D-ACAL-46, moteur.py)
        return {}
    return {'production_plan_par_defaut': 'plan par défaut refusé : %s' % MOTIF_MODE_METEO_ABSENT}


def _recommandee(conception, blocs):
    """MAJEUR1d (D-ACAL-366) — ce que le devis généré range en plus des études de ``conception`` : la recommandation
    « Sans batterie », marquée automatique (MAJEUR1e), quand la source unique (``livrabilite``) dit la batterie non
    livrable ; rien sinon."""
    from apps.ventes.conception.livrabilite import livrabilite

    verdict = livrabilite(conception.etat, conception.marche, conception.option_retenue, conception.valeurs, blocs)
    ecartee = bool(verdict) and conception.option_retenue == 'avec' and verdict['option'] == 'sans'
    return {'recommended_option': 'Sans batterie', 'recommended_option_auto': True} if ecartee else {}
