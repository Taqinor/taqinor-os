"""Lot 69 (ville-inconnue) — sur QUELLE ville la production d'un devis est estimée.

Hors étude horaire, pose réelle, productible de la société et production saisie, la production
vient du productible annuel de la ville (``quote_engine/productible.py`` : 5 villes PVGIS et leurs
alias). Une ville hors de cette table retombait EN SILENCE sur Casablanca. Elle suit maintenant
l'ancre TRACÉE que l'étude horaire suit déjà (``pvgis_profils.ancre_de_reference`` : la table PVGIS
de 32 villes, sinon la ville de la table la plus proche), à défaut l'ancre la plus proche du point
du lead. Sans ancre, le repli sur Casablanca est DIT au vendeur (:func:`alerte_ville_production`)
et une ville illisible ne part pas au client (``envoi.exiger_ville_situee``).

Portée : ``regles_calcul.ville_ancree_ouverte`` (un devis sorti du brouillon avant la mise en
service garde son chiffre). Aucun appel réseau ici : tables rangées seulement.
"""


def _etude(devis):
    etude = getattr(devis, 'etude_params', None)
    return etude if isinstance(etude, dict) else {}


def _agricole(devis):
    return getattr(devis, 'mode_installation', None) == 'agricole'  # le pompage garde sa règle


def _ville_figee(etude):
    figee = etude.get('ville_calcul')
    return figee if isinstance(figee, dict) else None


def ancre_gps_du_lead(lead):
    """Clé de la ville de référence la plus proche du point du lead
    (``crm.selectors.repere_toit``), ou ``None`` sans point."""
    from apps.crm.selectors import repere_toit
    from apps.parametres.pvgis_profils import ancre_la_plus_proche
    pin = repere_toit(lead)[0]
    return ancre_la_plus_proche(pin['lat'], pin['lng'])[0] if pin else None


def ville_introuvable(lead):
    """La ville du lead (tapée ou de rattachement) quand elle ne mène à AUCUNE ville de référence
    et que le lead n'a pas de point GPS ; ``''`` sinon (ville vide comprise)."""
    from apps.crm.selectors import repere_toit, ville_effective
    from apps.parametres.pvgis_profils import ancre_de_reference
    ville = ville_effective(lead)
    if not ville or ancre_de_reference(ville) is not None or repere_toit(lead)[0] is not None:
        return ''
    return ville


def ancre_de_production(devis, ville):
    """``{'cle', 'exacte', 'origine': 'ville' | 'gps'}`` de la ville de calcul ``ville``, ou
    ``None``. Le point GPS ne sert que si la ville ne mène à rien ; il est lu sur le devis
    (``ville_calcul['ancre_gps']``, figé à l'envoi), sinon sur le lead."""
    from apps.parametres.pvgis_profils import ancre_de_reference
    ancre = ancre_de_reference(ville) if ville else None
    if ancre is not None:
        return {'cle': ancre['cle'], 'exacte': ancre['exacte'], 'origine': 'ville'}
    cle = (_ville_figee(_etude(devis)) or {}).get('ancre_gps')
    if not cle:
        cle = ancre_gps_du_lead(getattr(devis, 'lead', None))
    return {'cle': cle, 'exacte': False, 'origine': 'gps'} if cle else None


def _ville_servie(cle):
    """La ville dont le productible annuel est réellement servi pour l'ancre ``cle`` : celle de la
    table des 5 villes quand elle y mène (même chiffre qu'un devis tapé dans cette ville)."""
    from apps.ventes.quote_engine.productible import ville_reference
    return ville_reference(cle) or cle


def productible_de_l_ancre(devis, ville):
    """Le productible annuel (kWh/kWc) d'une ville HORS table, lu sur son ancre ; ``None`` ⇒ le
    chemin d'aujourd'hui (ville de la table, règle fermée à ce devis, aucune ancre, agricole)."""
    from apps.parametres.pvgis_profils import productible_mensuel
    from apps.ventes.domain.regles_calcul import angle_suppose_du_devis, ville_ancree_ouverte
    from apps.ventes.quote_engine.productible import productible_for_city, ville_reference
    if _agricole(devis) or ville_reference(ville) is not None or not ville_ancree_ouverte(devis):
        return None
    ancre = ancre_de_production(devis, ville)
    if ancre is None:
        return None
    if ville_reference(ancre['cle']) is not None:
        return productible_for_city(ancre['cle'])
    mensuel = productible_mensuel(ville=ancre['cle'], angle_deg=angle_suppose_du_devis(devis))
    return round(sum(mensuel[0])) if mensuel else None


def figer_ancre_gps(devis):
    """À l'envoi (``envoi.geler_document_engage``, encore brouillon) : une production lue sur le
    point GPS du lead range son ancre dans ``ville_calcul`` — déplacer le point ensuite ne change
    plus le devis envoyé. N'écrit rien dans tout autre cas."""
    from apps.ventes.domain.etude_schema import PIPELINE, ecrire
    from apps.ventes.quote_engine.etude_chiffrage import _ville_du_devis
    from apps.ventes.quote_engine.productible import ville_reference
    lead = getattr(devis, 'lead', None)
    figee = _ville_figee(_etude(devis))
    if lead is None or _agricole(devis) or (figee or {}).get('ancre_gps'):
        return
    ville = _ville_du_devis(devis, _etude(devis))[0]
    if ville_reference(ville) is not None:
        return
    ancre = ancre_de_production(devis, ville)
    if ancre is None or ancre['origine'] != 'gps':
        return
    if figee is None:
        figee = {'ville': (lead.ville or '').strip(), 'reference': ville}
    ecrire(devis, proprietaire=PIPELINE, ville_calcul=dict(figee, ancre_gps=ancre['cle']))


def _productible_de_la_ville(devis):
    """La production ANNUELLE du devis repose-t-elle sur le productible de sa ville ? Faux dès
    qu'une source plus précise la donne : productible de la société, production saisie, pose
    réelle (lue en dernier : elle relit le calepinage)."""
    from apps.parametres.selectors import tariff_for
    from apps.ventes.domain.etude_schema import PRODUCTION_CALEPINAGE
    from apps.ventes.domain.scenario import puissance_kwc_du_devis
    from apps.ventes.horaire.productible_pose import base_de_production
    etude = _etude(devis)
    if not (etude.get('puissance_kwc') or puissance_kwc_du_devis(devis)):
        return False  # aucun panneau : aucune production imprimée
    if tariff_for(devis.company).get('productible_kwh_kwc'):
        return False
    if etude.get('production_annuelle') and etude.get('production_source') != PRODUCTION_CALEPINAGE:
        return False
    return base_de_production(devis) is None


def _solaire_en_brouillon(devis):
    return devis.statut == devis.Statut.BROUILLON and not _agricole(devis)


def ville_bloquante(devis):
    """La ville tapée qui interdit l'envoi de ce BROUILLON : illisible, sans point GPS, alors que
    la production imprimée repose sur elle (donc sur Casablanca) ; ``''`` sinon."""
    from apps.ventes.quote_engine.etude_chiffrage import _ville_du_devis
    if not _solaire_en_brouillon(devis) or devis.lead is None or _etude(devis).get('etude_horaire'):
        return ''
    ville = _ville_du_devis(devis, _etude(devis))[0]
    if not ville or ancre_de_production(devis, ville) is not None or not _productible_de_la_ville(devis):
        return ''
    return ville


def alerte_ville_production(devis):
    """``{'code', 'message', 'champ_lead'}`` (forme des alertes de ``journal_auto``) quand la
    production de ce BROUILLON est estimée sur une autre ville que la sienne ; ``None`` sinon.
    INTERNE : jamais sur un document client."""
    from apps.parametres.villes_resolution import nom_canonique
    from apps.ventes.quote_engine.etude_chiffrage import _ville_du_devis
    from apps.ventes.quote_engine.productible import ville_reference
    if not _solaire_en_brouillon(devis):
        return None
    etude = _etude(devis)
    dites = (etude.get('journal_auto') or {}).get('alertes') or []
    if any(isinstance(a, dict) and a.get('code') == 'ville_reference' for a in dites):
        return None  # déjà dite à la création du devis automatique
    ville = _ville_du_devis(devis, etude)[0]
    horaire = etude.get('etude_horaire')
    horaire = horaire if isinstance(horaire, dict) else None
    if horaire is None and ville_reference(ville) is not None:
        return None
    ancre = ancre_de_production(devis, ville)
    if ancre is not None and ancre['exacte']:
        return None
    if horaire is not None:
        if ancre is None or not str(horaire.get('source_productible') or '').startswith('pvgis_ville'):
            return None
        cle = ancre['cle']
    elif not _productible_de_la_ville(devis):
        return None
    else:
        cle = _ville_servie(ancre['cle']) if ancre else 'casablanca'
    if devis.lead is None:
        cause = 'devis sans fiche lead : créez-le depuis un lead qui porte sa ville'
    elif not ville:
        cause = 'ville du lead non renseignée : renseignez la ville de la fiche'
    else:
        cause = 'ville du lead « %s » non reconnue : corrigez la ville de la fiche' % ville
        if ancre is None:
            cause += ' ou posez le point GPS (envoi bloqué d’ici là)'
    return {'code': 'ville_reference', 'champ_lead': None if devis.lead is None else 'ville',
            'message': 'Production estimée sur %s, %s.' % (nom_canonique(cle), cause)}
