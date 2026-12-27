"""Les variantes « plus petite / plus grande » d'un devis (« Dupliquer en
variantes »).

Une variante de taille ne se fait pas par règle de trois sur les lignes : elle
vendait « 9,6 panneaux » et « 0,8 onduleur ». Elle se compose pour un nombre
ENTIER de panneaux, par le chemin qui change déjà la taille d'un devis en place
(``taille_assistant._reconcilier_au_compte`` : le mode « réconcilier » du
pipeline), puis l'onduleur est repris par la règle du composeur
(``catalogue.choisir_onduleur_permutation``) à la nouvelle puissance.

Hors du résidentiel à un seul site (pompage, commercial / industriel, plusieurs
villas ou lots) et sans ligne de panneaux, le kit n'est pas celui de cette
composition : les quantités sont ajustées ligne par ligne, toujours entières
pour ce qui se vend à l'unité, et la variante le dit au vendeur.
"""
from decimal import ROUND_HALF_UP, Decimal
from types import SimpleNamespace

from django.db import transaction

PHRASE_NON_LIEE = (
    'Cette variante n\'est pas liée au calepinage du devis d\'origine.')
PHRASE_LIGNE_A_LIGNE = (
    'Quantités ajustées ligne par ligne : vérifiez l\'onduleur et les '
    'protections avant l\'envoi.')


def _entier(valeur):
    """L'entier le plus proche, jamais moins d'un (on ne vend pas 0,8 pièce)."""
    return max(1, int(Decimal(str(valeur)).quantize(
        Decimal('1'), rounding=ROUND_HALF_UP)))


def _quantite_ajustee(ligne, echelle):
    """La quantité mise à l'échelle d'une ligne : entière dès que la source
    l'est (vendu à l'unité), au centième sinon (un métrage saisi). Un forfait
    et un article de pompage ne suivent pas la taille."""
    from .catalogue import est_article_pompage, porte_bareme_par_panneau

    produit = getattr(ligne, 'produit', None)
    if est_article_pompage(produit) or porte_bareme_par_panneau(produit):
        return ligne.quantite
    brute = Decimal(str(ligne.quantite)) * Decimal(str(echelle))
    if ligne.quantite == ligne.quantite.to_integral_value():
        return Decimal(_entier(brute))
    return max(Decimal('0.01'),
               brute.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


def _se_compose(devis):
    """Vrai pour un devis résidentiel d'un seul site qui porte des panneaux."""
    from apps.ventes.models import Devis

    from .etude_schema import MARCHES_CI
    mode = (devis.mode_installation or '').strip().lower()
    return not (mode in MARCHES_CI
                or devis.mode_installation == Devis.ModeInstallation.AGRICOLE
                or devis.lots.exists()
                or devis.lignes.filter(groupe_index__gte=1).exists())


def _watt_du_panneau(devis, lignes_panneau):
    from .catalogue import _parse_watt
    from .scenario import puissance_kwc_du_devis

    dominante = max(lignes_panneau, key=lambda li: li.quantite or 0)
    for nom in (dominante.designation,
                getattr(dominante.produit, 'nom', '') if dominante.produit else ''):
        if _parse_watt(nom):
            return _parse_watt(nom)
    kwc = puissance_kwc_du_devis(devis)
    nb_panneaux = sum(int(li.quantite or 0) for li in lignes_panneau)
    return round(float(kwc) * 1000 / nb_panneaux) \
        if kwc and nb_panneaux else 0


def _porter_l_option(copie, variante, avant, cible):
    """Un devis à deux options de tailles différentes : la réconciliation vient
    de porter les DEUX au compte de la plus grande ; l'autre reprend ses
    panneaux (ses structures : :func:`_porter_les_structures`)."""
    from .catalogue import _is_panel
    from .lignes import _classe_ligne, _lignes_produit, porter_quantite

    famille = [li for li in _lignes_produit(copie) if li.variante == variante
               and li.produit_id and _classe_ligne(li, _is_panel)]
    if famille:
        dominante = max(famille, key=lambda li: li.quantite or 0)
        porter_quantite(dominante, max(
            Decimal('1'), Decimal(str(dominante.quantite)) - (avant - cible)))


def _option_d_une_ligne_commune(quantite, avant):
    """Lot 92 (critique du lot 91) — une ligne commune aux deux options suit celle dont elle sert les panneaux
    (son compte est un multiple du sien), la plus grande d'abord ; à défaut, la plus grande."""
    from .lignes import VARIANTE_AVEC, VARIANTE_SANS

    options = sorted((VARIANTE_SANS, VARIANTE_AVEC), key=lambda option: -avant[option])
    return next((o for o in options if quantite % avant[o] == 0), options[0])


def _porter_les_structures(copie, quantites, avant, cibles):
    """D-ACAL-392 (fondateur, 27/12/2026) — CHAQUE ligne de structure, de socle et de kit de fixation suit les
    panneaux de son option, depuis sa quantité d'origine (``quantites``, par ligne) : la réconciliation ne portait
    que la plus grosse structure et le plus gros socle, jamais le kit. Une ligne à zéro le reste ; une option non
    vendue garde sa quantité, comme ses panneaux."""
    from .catalogue import _is_socle, _is_structure
    from .classe_ligne import role_stocke
    from .composition_residentielle import est_kit_de_fixation
    from .lignes import _classe_ligne, _lignes_produit, porter_quantite

    for ligne in _lignes_produit(copie):
        origine = quantites.get(ligne.pk)
        role = role_stocke(ligne, copie)  # le rôle rangé (« Rail alu » vendu en structure), sinon les mots
        porte = (role.startswith('structure') or role == 'socle') if role else (
            _classe_ligne(ligne, _is_structure) or _classe_ligne(ligne, _is_socle))
        if not origine or ligne.optionnelle or not (
                porte or est_kit_de_fixation(ligne.designation, ligne.produit)):
            continue
        option = ligne.variante or _option_d_une_ligne_commune(origine, avant)
        voulue = _quantite_ajustee(SimpleNamespace(produit=ligne.produit, quantite=origine),
                                   Decimal(cibles[option]) / Decimal(avant[option]))
        if voulue != ligne.quantite:
            porter_quantite(ligne, voulue)


def _porter_les_onduleurs(copie, comptes, watt):
    """L'onduleur de chaque famille à la nouvelle puissance : le modèle que
    prendrait le composeur, au nombre qu'il prendrait. Un onduleur imposé ou
    au prix négocié reste en place ; rend les phrases à dire au vendeur."""
    from .catalogue import (
        _is_hybrid_inverter, _is_reseau_inverter, _parse_kw,
        _pas_micro_onduleur, choisir_onduleur_permutation)
    from .composition import _est_au_prix_catalogue
    from .composition_imposee import marqueur
    from .composition_residentielle import _quantite_onduleur
    from .gammes import gamme_nom
    from .lignes import (
        VARIANTE_AVEC, VARIANTE_SANS, _classe_ligne, _lignes_produit,
        porter_quantite, poser_prix_unitaire)
    from .onduleur_du_client import phase_du_client

    impose = ((marqueur(copie) or {}).get('produits') or {}).get('onduleur')
    phrases = []
    for predicat, role, option in (
            (_is_reseau_inverter, 'onduleur_reseau', VARIANTE_SANS),
            (_is_hybrid_inverter, 'onduleur_hybride', VARIANTE_AVEC)):
        lignes = [li for li in _lignes_produit(copie)
                  if li.produit is not None and _classe_ligne(li, predicat)
                  and _pas_micro_onduleur(li.produit)]
        if len(lignes) != 1:
            continue
        ligne, kwc = lignes[0], comptes[option] * watt / 1000.0
        if kwc <= 0:
            continue
        kw = _parse_kw(ligne.designation) or _parse_kw(ligne.produit.nom)
        choisi = choisir_onduleur_permutation(
            copie.company, predicat, kwc=kwc, role=role,
            phase=phase_du_client(copie, ligne), gamme=gamme_nom(copie))
        kw_choisi = _parse_kw(choisi.nom) if choisi is not None else None
        if kw_choisi and kw_choisi != kw:
            if impose or ligne.prix_manuel or not _est_au_prix_catalogue(ligne):
                phrases.append(
                    'L\'onduleur « %s » a été gardé (imposé ou prix négocié) : '
                    'pour cette taille, le calcul prendrait « %s ».'
                    % (ligne.designation, choisi.nom))
            else:
                ligne.produit, ligne.designation = choisi, choisi.nom
                poser_prix_unitaire(ligne, Decimal(choisi.prix_vente))
                ligne.save(update_fields=[
                    'produit', 'designation', 'prix_unitaire'])
                kw = kw_choisi
        if kw:
            nombre = Decimal(_quantite_onduleur(None, kw, 0.8 * kwc, kwc))
            if nombre != ligne.quantite:
                porter_quantite(ligne, nombre)
    return phrases


def _porter_le_cable(copie, comptes, watt, source):
    """Le câble DC suit l'onduleur finalement vendu (règle de la composition) et la longueur de liaison du
    calepinage de ``source`` (la copie n'en a pas). Rend ce que le vendeur doit en savoir."""
    from .cable_dc import liaison_dc_du_devis, metres_dc_du_devis
    from .catalogue import _arrondi_js, _est_au_metre, _is_cable_dc, avertissements_de_longueur_dc
    from .lignes import (
        VARIANTE_AVEC, VARIANTE_SANS, _classe_ligne, _lignes_produit,
        porter_quantite)

    sans, avec = comptes[VARIANTE_SANS], comptes[VARIANTE_AVEC]
    kwc = sans * watt / 1000.0
    cables = [li for li in _lignes_produit(copie) if li.produit is not None
              and _classe_ligne(li, lambda n: _is_cable_dc(n) and _est_au_metre(n))]
    liaison = liaison_dc_du_devis(copie, source=source) if cables else None
    for variante, metres in metres_dc_du_devis(
            copie, kwc=kwc, paliers=max(1, _arrondi_js(kwc / 5)), nb=sans,
            nb_avec=avec if avec != sans else None, longueur_m=(liaison or {}).get('dc_m')):
        siens = [li for li in cables
                 if variante is None or (li.variante or '') == variante]
        if siens:
            porter_quantite(max(siens, key=lambda li: li.quantite or 0),
                            Decimal(metres))
    return avertissements_de_longueur_dc(liaison['dc_m']) if liaison else []


def _recomposer(copie, echelle, user, source):
    """Porte la copie de ``source`` au nouveau compte ; rend les phrases, ou ``None`` quand
    ce devis ne se compose pas (l'appelant ajuste alors ligne par ligne)."""
    from .catalogue import _is_panel
    from .composition_imposee import marqueur, marqueur_retaille, poser_marqueur
    from .lignes import (
        VARIANTE_AVEC, VARIANTE_SANS, _classe_ligne, _lignes_produit,
        comptes_panneaux_du_devis, retarifer_forfaits_par_panneau)
    from .taille_assistant import TailleRefusee, _reconcilier_au_compte

    panneaux = [li for li in _lignes_produit(copie)
                if _classe_ligne(li, _is_panel)]
    avant = comptes_panneaux_du_devis(copie) or {}
    if not _se_compose(copie) or not panneaux \
            or not avant.get(VARIANTE_SANS) or not avant.get(VARIANTE_AVEC):
        return None
    watt = _watt_du_panneau(copie, panneaux)
    cibles = {option: _entier(Decimal(avant[option]) * Decimal(str(echelle)))
              for option in (VARIANTE_SANS, VARIANTE_AVEC)}
    grande = max(cibles.values())
    en_place = dict(copie.lignes.values_list('pk', 'quantite'))
    try:
        with transaction.atomic():
            _reconcilier_au_compte(
                copie, SimpleNamespace(panel_watt=watt, nb_panneaux=grande),
                None, user)
            # Les variantes se comparent entre elles : une ligne que le devis
            # d'origine n'a pas n'apparaît pas sur une seule d'entre elles.
            copie.lignes.exclude(pk__in=en_place).delete()
            for option, cible in cibles.items():
                if cible != grande:
                    _porter_l_option(copie, option, grande, cible)
            _porter_les_structures(copie, en_place, avant, cibles)
            phrases = _porter_les_onduleurs(copie, cibles, watt)
            phrases += _porter_le_cable(copie, cibles, watt, source)
            retarifer_forfaits_par_panneau(copie, avertissements=phrases)
    except TailleRefusee:
        return None
    # La copie n'a pas de calepinage : le document de travail de la
    # réconciliation n'en devient pas un.
    copie.refresh_from_db()
    copie.roof_layout, copie.layout_hash = None, None
    copie.save(update_fields=['roof_layout', 'layout_hash'])
    if marqueur(copie) is not None:
        ancien = marqueur(copie)
        poser_marqueur(copie, marqueur_retaille(copie, SimpleNamespace(
            nb_panneaux=cibles[VARIANTE_SANS],
            marqueur={'par': ancien.get('par'), 'le': ancien.get('le')})))
    return phrases


def _copier_a_l_echelle(source, echelle, *, user, version, version_parent):
    """Une variante de ``source`` à l'échelle donnée, sans ses études : ``(copie, phrases)``.

    ``quantite_manuelle`` ne se recopie pas (QJR84) : la quantité n'est plus
    celle que le vendeur avait tapée."""
    from apps.ventes.conception.porte_calepinage import calepinage_lie_au_devis

    from .creation_clone import cloner_devis, echeancier_pour_copie
    from .lignes import porter_quantite, retarifer_forfaits_par_panneau

    phrases = []
    copie = cloner_devis(
        source, user=user, note=None, version=version,
        version_parent=version_parent, etudes=False,
        remplacements=lambda _ligne: {'quantite_manuelle': False})
    if abs(echelle - 1.0) >= 1e-9:
        phrases = _recomposer(copie, echelle, user, source)
        if phrases is None:
            phrases = [PHRASE_LIGNE_A_LIGNE]
            # Un titre, une note : aucune quantité à mettre à l'échelle.
            for ligne in copie.lignes.filter(quantite__isnull=False).select_related('produit'):
                porter_quantite(ligne, _quantite_ajustee(ligne, echelle))
            retarifer_forfaits_par_panneau(copie, avertissements=phrases)
        echeancier_pour_copie(copie)
    if source.roof_layout or calepinage_lie_au_devis(source.pk, source.company):
        phrases.append(PHRASE_NON_LIEE)
    return copie, phrases


def creer_variantes_de_taille(source, echelles, *, user, version_parent, libelle):
    """Lot 92, U2 — les variantes de ``source``, une par échelle, dans l'ordre : TOUTES ou aucune (une transaction),
    leur note au chatter comprise, puis leurs études, hors transaction (longues : elles tiendraient la numérotation
    des devis de la société). Un processus tué pendant les études laisse les variantes notées sur la clé du geste
    (``core.idempotency``) : le même envoi les reprend et finit leurs études, il n'en crée pas d'autres."""
    from apps.ventes import activity
    from apps.ventes.models import Devis
    from core.idempotency import avancement, noter_avancement

    from .etudes import rafraichir_etudes_du_devis

    copies = list(Devis.objects.filter(pk__in=avancement() or [], company=source.company).order_by('version'))
    if not copies:
        with transaction.atomic():
            for rang, echelle in enumerate(echelles, start=1):
                copie, phrases = _copier_a_l_echelle(
                    source, echelle, user=user, version=source.version + rang, version_parent=version_parent)
                activity.log_devis_note(copie, user, '\n'.join([f'Variante {libelle(echelle)}', *phrases]))
                copies.append(copie)
            noter_avancement([copie.pk for copie in copies])
    for copie in copies:
        copie.refresh_from_db()
        rafraichir_etudes_du_devis(copie, force=True)
    return copies
