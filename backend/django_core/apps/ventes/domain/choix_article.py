"""P98-03 (lot 69) — le devis en BROUILLON et son calepinage ne portent pas le même onduleur (ou la même
batterie) : on DEMANDE, en montrant les deux ; un seul est gardé, celui que l'utilisateur choisit.

Avant, une ligne changée à la main était gardée par la mise à jour, et le devis se disait « à jour ». Ici : la
forme de l'écart (ancien et nouveau, désignation et puissance, aucun prix), le refus 409 de la mise à jour tant
que rien n'est choisi, et l'effet du choix « garder le calepinage » sur le devis. Le choix lui-même est celui de
``calepinage`` : ``POST calepinages/<pk>/arbitrer-devis/`` (``garde`` : ``devis`` ou ``calepinage``).

Un devis envoyé, la version qui le suit pendant sa création et un devis porté par une VARIANTE (que ce choix ne
sait pas arbitrer) gardent la règle d'avant : la ligne changée à la main est gardée, et c'est dit."""

CODE_CHOIX_ARTICLE = 'choix_article'

LIBELLES = {'onduleur': 'Onduleur', 'batterie': 'Batterie'}
_ARTICLES = {'onduleur': "l'onduleur", 'batterie': 'la batterie'}

PHRASE = 'Le devis porte %s « %s » ; le calepinage porte « %s ».'
CONSIGNE = 'Choisissez ce que vous gardez, le devis ou le calepinage, puis relancez la mise à jour.'


def _entier(valeur):
    """Un compte lisible : entier quand il l'est, ``None`` sinon."""
    try:
        return int(valeur) if valeur is not None and int(valeur) == valeur else None
    except (TypeError, ValueError):
        return None


def ecart_article(element, ligne, produit, nombre):
    """Les deux articles côte à côte : celui de la ``ligne`` du devis, celui que le calepinage désigne.
    Marque, puissance et capacité nominale viennent de la fiche du produit ; la puissance d'un onduleur sans
    fiche est lue à son nom. ``None`` quand rien ne la dit. Aucun prix."""
    from apps.stock.selectors import caracteristiques_materiel

    from .catalogue import _parse_kw

    def cote(fiche, designation, quantite):
        lues = caracteristiques_materiel(fiche)
        if element == 'onduleur' and lues['puissance_kw'] is None:
            lues['puissance_kw'] = _parse_kw(designation) or None
        return {'produit': getattr(fiche, 'pk', None), 'designation': designation, 'quantite': _entier(quantite),
                **lues}

    return {'element': element, 'libelle': LIBELLES[element],
            'devis': cote(ligne.produit, ligne.designation or '', ligne.quantite),
            'calepinage': cote(produit, produit.nom, nombre)}


def phrase_des_articles(articles):
    """La phrase qui nomme les deux articles de chaque écart, puis ce qu'il faut faire ; ``None`` sans écart."""
    if not articles:
        return None
    return ' '.join([PHRASE % (_ARTICLES[a['element']], a['devis']['designation'], a['calepinage']['designation'])
                     for a in articles] + [CONSIGNE])


def _se_demande(devis, calepinage):
    """La question se pose : devis en brouillon, lié DIRECTEMENT au calepinage (le choix sait l'arbitrer)."""
    return (getattr(devis, 'statut', None) == 'brouillon' and calepinage is not None
            and getattr(calepinage, 'devis_id', None) == devis.pk)


def ligne_comparee(lignes, produit_id, famille=None, *, les_deux=False):
    """LA ligne du devis que l'article désigné concerne : une seule règle pour la mise à jour (la ligne qu'elle
    pose) et pour l'écart montré. ``lignes`` : celles de l'article (onduleurs, ou batteries). Un « les deux »
    ne regarde que la ``famille`` désignée. Puis : une ligne comptée, de quantité non nulle ; celle qui porte déjà
    le produit, sinon la première de sa famille, sinon la première. Fonction PURE."""
    from .creation_calepinage import _famille_de_ligne

    de_la_famille = [li for li in lignes if famille and _famille_de_ligne(li) == famille]
    retenues = de_la_famille if les_deux and famille else list(lignes)
    retenues = [li for li in retenues if getattr(li, 'compte_dans_totaux', True)] or retenues
    retenues = [li for li in retenues if getattr(li, 'quantite', 1)] or retenues
    return (next((li for li in retenues if li.produit_id == produit_id), None)
            or next((li for li in retenues if li in de_la_famille), None) or next(iter(retenues), None))


def batterie_par_son_seul_nom(ligne):
    """B73-D2 — la ligne n'est « batterie » que par un mot de son nom (« Support batterie au sol ») : ni rôle déclaré,
    ni fiche ni catégorie de batterie sur son produit, ni capacité lue dans le nom (celle que le PDF compte). Le rôle
    RANGÉ ne prouve rien ici : à défaut du reste, l'écriture de la ligne l'a déduit de ce même nom. « Batterie … »
    nomme l'article lui-même : sans fiche, elle reste une batterie. LA règle, servie aussi à ``calepinage``."""
    from apps.stock.selectors import type_fiche_produit

    from .catalogue import _parse_kwh, classer_produit

    nom = (ligne.designation or '').strip()
    if nom.lower().startswith('batterie') or _parse_kwh(nom) or classer_produit(nom) != 'batterie':
        return False
    produit = ligne.produit if ligne.produit_id else None
    return produit is None or not (
        produit.role_devis == 'batterie' or type_fiche_produit(produit) == 'batterie'
        or getattr(produit.categorie, 'type_equipement', None) == 'batterie')


def est_batterie_a_comparer(ligne):
    """La ligne porte LA batterie du choix par article : sa classe (rôle rangé, puis nom), sauf un accessoire que
    seul son nom y range ; une ligne que ni rôle ni nom ne classent (« Pack 10 kWh ») l'est quand sa FICHE le dit."""
    from apps.stock.selectors import type_fiche_produit

    from .catalogue import _is_battery, classer_produit
    from .classe_ligne import role_de_ligne
    from .lignes import _classe_ligne

    if _classe_ligne(ligne, _is_battery):
        return not batterie_par_son_seul_nom(ligne)
    return bool(ligne.produit_id and role_de_ligne(ligne, lambda: classer_produit(ligne.designation or '')) is None
                and type_fiche_produit(ligne.produit) == 'batterie')


def ligne_de_l_article(devis, element, produit_id, nom):
    """:func:`ligne_comparee` parmi les lignes d'``element`` du ``devis`` ; ``None`` quand il n'en porte pas."""
    from .creation_calepinage import _est_onduleur, famille_lue_au_nom, forme_du_devis
    from .lignes import _lignes_produit

    onduleur = element == 'onduleur'
    portees = [li for li in _lignes_produit(devis) if (_est_onduleur(li) if onduleur
                                                       else est_batterie_a_comparer(li))]
    if not portees:
        return None
    return ligne_comparee(portees, produit_id, famille_lue_au_nom(nom) if onduleur else None,
                          les_deux=onduleur and forme_du_devis(devis)[2])


def articles_en_ecart(devis, calepinage):
    """Les articles désignés à l'étape Électrique que le brouillon ne porte pas, alors qu'il en porte un autre du
    catalogue. Vide quand rien n'est désigné, que le produit désigné n'est pas chiffrable, ou que la question ne
    se pose pas. Lecture seule."""
    if not _se_demande(devis, calepinage):
        return []
    from apps.ventes.conception.porte_calepinage import articles_designes

    designes = {element: lu for element, lu in articles_designes(calepinage).items() if lu}
    if not designes:
        return []
    from .etape_composer import _fiche_tarifee

    ecarts = []
    for element, lu in designes.items():
        produit = _fiche_tarifee(devis.company, lu['produit_id'])
        ligne = ligne_de_l_article(devis, element, produit.pk, produit.nom) if produit is not None else None
        if ligne is not None and ligne.produit_id not in (None, produit.pk):
            ecarts.append(ecart_article(element, ligne, produit, lu['nombre']))
    return ecarts


#: Lot 69 (décision d'orchestration, à confirmer par le fondateur) — l'onduleur du devis trop petit pour la pose.
ONDULEUR_ECRETE = ("L'onduleur du devis (« %s ») écrête %s %% de la production de cette pose. Choisissez un modèle "
                   "plus puissant à l'étape Électrique, puis dites quel matériel garder.")
ONDULEUR_NON_REJUGE = ("La pose a changé et l'onduleur du devis n'a pas été rejugé : relancez la simulation du "
                       "calepinage.")


def _onduleur_juge(devis, calepinage, pose):
    """La phrase sur l'onduleur VENDU d'un brouillon : jugé par l'écrêtage de la simulation (``ecretage_onduleur``,
    gardé jusqu'à ``SEUIL_PALIER_PCT``), jamais par un rapport de puissances. ``None`` : il tient la pose, ou rien
    ne dit qu'elle a changé depuis qu'il a été jugé."""
    from . import ecretage_onduleur as ecretage
    from .concordance_calepinage import ecart_de_selection

    range_ = (devis.etude_params or {}).get(ecretage.CLE)
    options = (range_ if isinstance(range_, dict) else {}).get('options')
    options = {cle: bloc for cle, bloc in (options if isinstance(options, dict) else {}).items()
               if isinstance(bloc, dict)}
    champ = 'kwc_option' if ecart_de_selection(devis, calepinage) else 'kwc_calepinage'
    pertes = [(lu['pct'], (bloc.get('onduleur') or {}).get('designation') or '') for bloc in options.values()
              if (lu := ecretage.ecretage_au_champ(bloc, bloc.get(champ))) and lu.get('pct') is not None]
    pct, designation = max(pertes, default=(None, ''))
    pose_changee = pose is False or any(bloc.get('panneaux') not in (None, ecretage._champ_de_l_option(devis, cle)[0])
                                        for cle, bloc in options.items())
    if not pose_changee and (pct is None or pct <= ecretage.SEUIL_PALIER_PCT):
        return None
    if pct is not None and ecretage.bloc_frais(devis) is not None:
        if pct <= ecretage.SEUIL_PALIER_PCT:
            return None
        return ONDULEUR_ECRETE % (designation, ('%.1f' % pct).replace('.', ','))
    vendu = any(ecretage.onduleur_de_l_option(devis, option) for option in ecretage._options_du_devis(devis))
    return ONDULEUR_NON_REJUGE if pose_changee and vendu else None


def ecart_avec_onduleur(devis, calepinage, pose, a_jour, dit):
    """Ce que l'écart ``dit`` déjà, suivi du jugement de l'onduleur du devis (:func:`_onduleur_juge`), même quand
    l'étape Électrique désigne toujours le même. BROUILLON seulement ; ``a_jour`` ne change pas : mettre le devis à
    jour ne changerait pas son onduleur, le choix reste à l'utilisateur. Lecture seule."""
    if (getattr(devis, 'statut', None) != 'brouillon' or a_jour is None
            or getattr(devis, 'mode_installation', None) == 'agricole'):
        return dit
    return ' '.join(phrase for phrase in (dit, _onduleur_juge(devis, calepinage, pose)) if phrase) or None


def articles_a_trancher(devis, resultat):
    """RETIRE du ``resultat`` de la resynchronisation les articles gardés contre le calepinage et rend ceux
    sur lesquels il faut choisir (jamais dans la réponse d'une API)."""
    articles = resultat.pop('articles_a_trancher', None) if isinstance(resultat, dict) else None
    if not articles:
        return []
    from apps.ventes.conception.porte_calepinage import calepinage_lie_au_devis

    return articles if _se_demande(devis, calepinage_lie_au_devis(devis.pk, devis.company)) else []


def exiger_le_choix(devis, resultat, *, libre=False):
    """Le refus de la mise à jour tant que l'utilisateur n'a pas choisi : 409, les deux articles, rien d'écrit
    (l'appelant l'appelle DANS sa transaction). ``libre`` : la version suivante d'un devis envoyé."""
    articles = articles_a_trancher(devis, resultat)
    if not articles or libre:
        return
    from .resynchronisation import SyncLayoutError

    phrase = phrase_des_articles(articles)
    refus = SyncLayoutError(phrase, code=CODE_CHOIX_ARTICLE)
    # ``detail`` répété : le pont y ajoute la phrase « c'est l'onduleur du devis que ce refus juge », fausse ici.
    refus.passe_outre = {'detail': phrase, 'code': CODE_CHOIX_ARTICLE, 'ecarts': articles}
    raise refus


def suivre_le_calepinage(devis, elements):
    """L'utilisateur garde le CALEPINAGE pour ces ``elements`` (``onduleur``, ``batterie``) : la prochaine mise à
    jour posera l'article désigné, même sur une ligne changée à la main ou à prix négocié (``<article>_choisi`` du
    marqueur, que cette mise à jour consomme). Les lignes ne bougent pas ici : l'aperçu puis la mise à jour restent
    le seul chemin d'écriture. Rend vrai quand le brouillon a été marqué."""
    from django.db import transaction

    from apps.ventes.models import Devis

    from .creation_calepinage import CLE_DESIGNATIONS

    choisis = [element for element in elements if element in LIBELLES]
    retirees = {cle for element in choisis for cle in (element, f'{element}_main')}
    if not choisis:
        return False
    with transaction.atomic():
        verrou = (Devis.objects.select_for_update()
                  .filter(pk=devis.pk, company_id=devis.company_id, statut=Devis.Statut.BROUILLON).first())
        if verrou is None or not isinstance(verrou.roof_layout, dict):
            return False
        ancien = verrou.roof_layout.get(CLE_DESIGNATIONS)
        marqueur = {cle: valeur for cle, valeur in (ancien or {}).items() if cle not in retirees}
        marqueur.update({f'{element}_choisi': True for element in choisis})
        if marqueur == ancien:
            return False
        verrou.roof_layout = dict(verrou.roof_layout, **{CLE_DESIGNATIONS: marqueur})
        verrou.save(update_fields=['roof_layout'])
    return True
