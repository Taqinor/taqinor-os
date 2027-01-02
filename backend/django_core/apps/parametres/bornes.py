"""Les limites des réglages chiffrés : ce que l'écran dit AVANT et ce que le
serveur refuse. Une seule table, recopiée dans
``contract_samples/tables/bornes_reglages.json`` que l'écran et le serveur
comparent chacun à la leur.

``{champ: (mini, maxi, limite)}`` — ``None`` : pas de limite de ce côté.
``limite`` se lit telle quelle sous le champ ; le refus la reprend.
"""
from decimal import Decimal

_POUR_CENT = (0, 100, 'De 0 à 100 %.')
_PLUS_DE_ZERO_POUR_CENT = (
    Decimal('0.01'), 100, 'Plus de 0, et 100 % au plus.')
_POSITIF = (0, None, '0 ou plus.')
_JOURS = (0, None, 'Un nombre entier, 0 ou plus.')
_PRIX_KWH = (0, 20, 'De 0 à 20 MAD par kWh.')
# Au-delà de 3 000 kWh par kWc et par an, aucun site au monde.
_PRODUCTIBLE = (0, 3000, 'De 0 à 3 000 kWh par kWc et par an.')

BORNES_PROFIL = {
    'quote_validity_days': (0, 365, 'De 1 à 365 jours (0 : 30 jours).'),
    'agricole_pump_hours': (0, 24, 'De 0 à 24 heures par jour.'),
    'agricole_part_debit_forage_pct': _POUR_CENT,
    'agricole_marge_cable_descente_m': (0, None, '0 ou plus, en mètres.'),
    'agricole_salissure_supp_pct': _POUR_CENT,
    'variante_pct': _POUR_CENT,
    'onee_tarif_kwh': _PRIX_KWH,
    'productible_kwh_kwc': _PRODUCTIBLE,
    'prix_cible_kwc_defaut': _POSITIF,
    'commission_valeur': _POSITIF,
    'referral_reward': _POSITIF,
    'lead_sla_hours': _JOURS,
    'premier_contact_objectif_min': _JOURS,
    'round_robin_plafond_leads_ouverts': _JOURS,
    # Un minimum démesuré empêcherait tout le monde de changer son mot de passe.
    'password_min_length': (0, 64, 'De 1 à 64 caractères.'),
    'lockout_max_attempts': _JOURS,
    'lockout_duration_minutes': (0, 1440, 'De 1 à 1 440 minutes (un jour).'),
    'password_expiry_days': _JOURS,
    'audit_retention_days': _JOURS,
}

BORNES_TARIF = {
    'tolerance_kwh': _JOURS,
    'selective_threshold_kwh': _JOURS,
    'force_motrice_prix_kwh_ttc': _PRIX_KWH,
    'surplus_prix_kwh_ttc': _PRIX_KWH,
    'autoconsommation_pct_defaut': _POUR_CENT,
    'pertes_systeme_pct': _POUR_CENT,
    'productible_manuel_kwh_kwc': _PRODUCTIBLE,
    'inclinaison_defaut_deg': (0, 90, 'De 0 (à plat) à 90 degrés.'),
    'azimut_defaut_deg': (-180, 180, 'De -180 à 180 degrés.'),
    'redevance_compteur_mad_mois': _POSITIF,
    'prix_unique_kwh': _PRIX_KWH,
    'poste_haut': _PRIX_KWH,
    'poste_bas': _PRIX_KWH,
}

BORNES_TAUX_TVA = {'taux': _POUR_CENT}
BORNES_CONDITION_PAIEMENT = {
    'delai_jours': _JOURS, 'escompte_pct': _POUR_CENT}

#: Réglages dont la borne vit déjà ailleurs, avec son propre refus : seule la
#: limite à l'écran vient d'ici. Un essai vérifie que le serveur refuse bien.
BORNES_AILLEURS = {
    'tva_standard': _POUR_CENT,
    'tva_panneaux': _POUR_CENT,
    'remise_max_pct': _POUR_CENT,
    'discount_approval_threshold': _POUR_CENT,
    'seuil_regime_declaration_kwc': _POSITIF,
    'seuil_regime_anre_kwc': _POSITIF,
    'recette_pompage_ecart_max_pct': _PLUS_DE_ZERO_POUR_CENT,
    'recette_ecart_pmax_pct': _PLUS_DE_ZERO_POUR_CENT,
    'recette_echantillon_iv_pct': _PLUS_DE_ZERO_POUR_CENT,
    'recette_pr_seuil_interne': _PLUS_DE_ZERO_POUR_CENT,
    'recette_isolement_min_mohm': (
        Decimal('0.01'), 1000, 'Plus de 0, et 1 000 MΩ au plus.'),
    'delai_intervention_suivi_heures': (1, None, 'Un nombre entier, 1 ou plus.'),
    'delai_reception_definitive_mois': (1, None, 'Un nombre entier, 1 ou plus.'),
    'rappel_pre_echeance_jours': (0, 365, 'De 0 à 365 jours.'),
}

BORNES_TARIF_AILLEURS = {
    'report_periode': (1, None, 'Un nombre entier de mois, 1 ou plus.'),
    'plafond_annuel_kwh': _POSITIF,
    'ratio_compensation': (0, 1, 'De 0 à 1.'),
    'charge_minimale_mad_jour': _POSITIF,
    'taux_imposition_pct': (0, Decimal('99.99'), 'De 0 à moins de 100 %.'),
    'amortissement_duree_ans': (
        1, None, 'Un nombre entier d’années, 1 ou plus.'),
    'amortissement_coefficient': (Decimal('1.001'), None, 'Plus de 1.'),
}


def kwargs_bornes(modele, bornes):
    """Les ``extra_kwargs`` d'un sérialiseur : la borne est tenue par le champ,
    donc publiée au schéma, avec un refus qui dit la limite."""
    resultat = {}
    for champ, (mini, maxi, limite) in bornes.items():
        decimal = (modele._meta.get_field(champ).get_internal_type()
                   == 'DecimalField')
        nombre = Decimal if decimal else int
        refus = f'Valeur refusée. {limite}'
        # Django formate le refus d'une borne (``message % params``).
        refus_borne = refus.replace('%', '%%')
        kwargs = {'error_messages': {}}
        if mini is not None:
            kwargs['min_value'] = nombre(mini)
            kwargs['error_messages']['min_value'] = refus_borne
        if maxi is not None:
            kwargs['max_value'] = nombre(maxi)
            kwargs['error_messages']['max_value'] = refus_borne
        if not decimal:
            kwargs['error_messages']['invalid'] = refus
        resultat[champ] = kwargs
    return resultat


def table_bornes():
    """La table publiée à l'écran : ``{champ: {mini, maxi, limite}}``."""
    def nombre(valeur):
        return float(valeur) if isinstance(valeur, Decimal) else valeur
    return {
        ecran: {champ: {'mini': nombre(mini), 'maxi': nombre(maxi), 'limite': limite}
                for champ, (mini, maxi, limite) in sorted(bornes.items())}
        for ecran, bornes in (
            ('profil', {**BORNES_PROFIL, **BORNES_AILLEURS}),
            ('tarif', {**BORNES_TARIF, **BORNES_TARIF_AILLEURS}),
            ('taux_tva', BORNES_TAUX_TVA),
            ('condition_paiement', BORNES_CONDITION_PAIEMENT))
    }
