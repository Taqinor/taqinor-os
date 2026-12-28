"""P94-01 — les CHIFFRES d'un devis brouillon concordent-ils avec ceux de son calepinage,
la pose étant la même ? « Devis à jour » se lisait à côté de 33 panneaux posés et 17 275 kWh
pour un devis de 28 panneaux et 30 532 kWh : l'empreinte comparée est celle des seules surfaces
que le devis chiffre, et la production n'était comparée que si sa base venait de la pose.

Lu par ``selectors_calepinage`` (LE ``a_jour`` des écrans). Lecture seule."""

#: P94-01 — la pose est la même, les chiffres non.
ECART_PARTIEL = "Ce devis chiffre %d des %d panneaux posés dans le calepinage."
ECART_PRODUCTION_DEVIS = "La production annoncée par ce devis n'est pas celle de la simulation du calepinage."


#: P99-15 — le devis de pompage et sa pose ne comptent pas les mêmes panneaux.
ECART_AGRICOLE = "%d panneaux au devis, %d posés dans l'atelier."


def ecart_agricole(devis, calepinage):
    """P99-15 — la phrase d'un BROUILLON agricole dont les lignes ne comptent pas les panneaux posés,
    ``None`` quand les deux comptes concordent, que l'un manque ou que le devis n'est pas concerné."""
    if (getattr(devis, 'statut', None) != 'brouillon'
            or getattr(devis, 'mode_installation', None) != 'agricole'):
        return None
    from apps.ventes.quote_engine.builder import _compte_du_layout

    from .comparaison_pose import nombre_de_panneaux

    au_devis = nombre_de_panneaux(devis)
    poses = _compte_du_layout(getattr(calepinage, 'roof_layout', None))
    if not (au_devis and poses) or au_devis == poses:
        return None
    return ECART_AGRICOLE % (au_devis, poses)


def ecart_de_selection(devis, calepinage):
    """La phrase d'un BROUILLON qui chiffre VOLONTAIREMENT une partie des panneaux posés, sinon ``None``. C'est le
    choix du commercial : la phrase se lit, mais le devis est à jour (le resynchroniser ne changerait rien, il
    garde sa sélection). Lecture seule, aucune requête."""
    if getattr(devis, 'statut', None) != 'brouillon':
        return None
    if getattr(devis, 'mode_installation', None) == 'agricole':
        return None
    from apps.ventes.selectors_calepinage import surfaces_chiffrees_du_devis

    from .geometrie import pans_du_document, pans_vendus

    selection = surfaces_chiffrees_du_devis(devis)
    if selection is not None:
        pans = pans_vendus(pans_du_document(getattr(calepinage, 'roof_layout', None) or {}))
        poses = sum(int(p.get('modules') or 0) for p in pans)
        chiffres = sum(int(p.get('modules') or 0) for p in pans if p.get('cle') in selection)
        if poses != chiffres:
            return ECART_PARTIEL % (chiffres, poses)
    return None


#: R104-7 — la fiche du lead lisait 8 141 MAD, le devis 9 229 : le calepinage disait « Devis à jour ».
DEBUT_ECART_ECONOMIE = "L'économie annuelle n'est pas la même : "


def ecart_d_economie(devis, calepinage):
    """R104-7 — la phrase d'une économie annuelle RANGÉE au devis qui n'est pas celle de la conception courante du
    calepinage (celle de la fiche du lead, même comparaison : ``selectors_conception.economies_en_ecart``) ; ``None``
    quand elles sont égales, que l'une manque, que la conception est celle d'une autre pose, ou que le devis ne
    chiffre qu'une partie des surfaces. Quel que soit le statut du devis : l'appelant juge. Lecture seule."""
    from apps.ventes.selectors_conception import economies_en_ecart, mad

    if ecart_de_selection(devis, calepinage):
        return None
    economies = economies_en_ecart(devis, calepinage)
    if economies is None:
        return None
    return '%s%s MAD par an au devis, %s pour la conception du calepinage.' % (
        DEBUT_ECART_ECONOMIE, mad(economies[0]), mad(economies[1]))


def ecart_de_chiffres(devis, calepinage):
    """P94-01 — la phrase de ce que « Resynchroniser » corrigerait entre un BROUILLON et son calepinage à pose
    égale, ``None`` quand tout concorde ou que rien n'est mesurable (une partie seulement des panneaux : la
    production de la pose entière n'est pas la sienne, :func:`ecart_de_selection` le dit). Un devis sorti du
    brouillon garde le verdict d'avant : son client a reçu ses chiffres. Lecture seule ; les lignes ne sont lues
    que si le calepinage désigne un article, pour un pompage (ni onduleur ni batterie : ses panneaux seuls), ou
    pour le métré de câble DC, qui suit la longueur de liaison du calepinage."""
    if getattr(devis, 'statut', None) != 'brouillon':
        return None
    if getattr(devis, 'mode_installation', None) == 'agricole':
        return ecart_agricole(devis, calepinage)
    from .compte_de_la_pose import ecart_de_compte, phrase_de_l_ecart

    if dit := phrase_de_l_ecart(ecart_de_compte(devis)):
        return dit
    if not ecart_de_selection(devis, calepinage) and _production_concorde(devis, calepinage) is False:
        return ECART_PRODUCTION_DEVIS
    if dit := ecart_d_economie(devis, calepinage):
        return dit
    # P98-03 — en dernier, pour toute sélection : pas le même onduleur ou la même batterie.
    from .cable_dc import ecart_du_cable
    from .choix_article import articles_en_ecart, phrase_des_articles

    return phrase_des_articles(articles_en_ecart(devis, calepinage)) or ecart_du_cable(devis, calepinage)


def _production_concorde(devis, calepinage):
    """P94-01 — la production annuelle de l'étude rangée du devis est-elle le P50 de la simulation rangée du
    calepinage (tolérance du câblage), quelle que soit la source de sa base ? ``None`` quand l'une des deux n'est pas
    lisible, ou que la simulation est incomplète ou faite sur une autre pose. Devis à deux options de tailles
    différentes : l'une des deux suffit (une seule est celle de la pose)."""
    from apps.ventes.coherence.registre import TOLERANCES

    def nombre(valeur):
        nombre = isinstance(valeur, (int, float)) and not isinstance(valeur, bool)
        return float(valeur) if nombre and valeur > 0 else None

    def bloc(porteur, cle):
        lu = porteur.get(cle) if isinstance(porteur, dict) else None
        return lu if isinstance(lu, dict) else {}

    resultat = getattr(calepinage, 'resultat', None)
    total = bloc(bloc(resultat, 'production'), 'total')
    p50 = nombre(total.get('p50_kwh'))
    if p50 is None or total.get('complete') is False:
        return None
    simulee = resultat.get('empreinte_pose_simulee')
    if simulee and simulee != (getattr(calepinage, 'layout_hash', '') or ''):
        return None
    etude = getattr(devis, 'etude_params', None)
    lues = [nombre(bloc(bloc(etude, cle), 'annuel').get('production_kwh'))
            for cle in ('etude_horaire', 'etude_horaire_sans')]
    lues = [kwh for kwh in lues if kwh is not None]
    if not lues:
        return None
    return any(abs(kwh - p50) / p50 <= TOLERANCES['kwc_calepinage_ratio'] for kwh in lues)
