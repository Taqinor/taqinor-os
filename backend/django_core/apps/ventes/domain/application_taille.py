"""« Appliquer » une taille — les écritures héritées de ``offres_tailles``.

Extrait de :mod:`apps.ventes.offres_tailles` (qui les ré-exporte), sans changement de règle :
la cible de calepinage du geste, la trace du chatter, et les deux écritures ligne à ligne qui
servent encore quand le devis n'a pas de plan (:mod:`apps.ventes.domain.plan_taille` : hors
résidentiel composé, plusieurs villas).
"""


def _num(valeur, defaut=0.0):
    from apps.ventes.offres_tailles import _num as lire
    return lire(valeur, defaut)


def _layout_de_la_taille(devis, contexte, nb_panneaux, modules,
                         extract_roof_config):
    """LE CALEPINAGE DU DEVIS, avec la seule CIBLE réécrite.

    La géométrie (zones, pans, tracé du client) est conservée telle quelle :
    on ne redessine pas un toit, on change ce qu'on y pose. Seul ``result``
    est réécrit — le compte visé et son kWc, calculés au wattage RÉEL du
    catalogue (:attr:`_Contexte.panel_watt`), c'est-à-dire celui-là même dont
    les trois cartes tirent leurs chiffres.

    ``annualKwh``/``savings`` sont RETIRÉS plutôt que recopiés : ce sont les
    projections de l'ANCIENNE taille, et ``sync_devis_from_layout`` les
    recopierait telles quelles dans ``etude_params``. Les vraies études sont
    recalculées juste après par ``rafraichir_etudes_du_devis``.

    ``battery`` suit la demande, mais ne RETIRE jamais une batterie que le
    devis vend déjà : une configuration de taille ne porte que des modules
    strictement positifs (le sérialiseur refuse le zéro), elle n'exprime donc
    jamais « enlevez la batterie ».
    """
    layout = dict(getattr(devis, 'roof_layout', None) or {})
    toiture = extract_roof_config(layout)
    watt = _num(getattr(contexte, 'panel_watt', 0)) or _num(
        (toiture or {}).get('panel_watt'), 0)

    result = dict(layout.get('result') or {})
    result.pop('annualKwh', None)
    result.pop('savings', None)
    result['panels'] = int(nb_panneaux)
    result['count'] = int(nb_panneaux)
    if watt > 0:
        result['kwc'] = round(nb_panneaux * watt / 1000.0, 3)
        layout['panelWatt'] = int(round(watt))
    layout['result'] = result

    # ACAL86 (C-ACAL-100) — ``battery`` au format du CONTRAT roof_layout_v2 :
    # objet non vide ou ``None``, jamais un booléen. La capacité est celle
    # des modules de la taille (ou, à défaut, de ceux que le devis vend déjà)
    # quand le module est connu ; sinon une batterie DÉCLARÉE, sans kWh
    # inventé.
    from apps.ventes.domain.dimensionnement_devis import _compter_modules_du_devis
    nb_modules = int(modules or 0) or int(_compter_modules_du_devis(devis) or 0)
    if nb_modules > 0:
        module_kwh = _num(getattr(contexte, 'module_batterie_kwh', None), 0.0)
        layout['battery'] = ({'kwh': round(nb_modules * module_kwh, 2)}
                             if module_kwh > 0 else {'declaree': True})
    else:
        layout['battery'] = None
    layout.update(scenario='avec_batterie' if layout['battery'] else 'reseau', scenarioSource='choix')  # lot 73, D1
    return layout


def _porter_modules_batterie(devis, modules):
    """Porte la banque du devis à ``modules`` modules. ``None`` = rien touché.

    Une QUANTITÉ, et rien d'autre : ni prix, ni produit, ni TVA. C'est la même
    politique que ``sync_devis_from_layout`` applique déjà aux panneaux, aux
    câbles et à la ferrure — et la raison pour laquelle elle n'a pas besoin de
    la garde de prix négocié : un prix unitaire négocié reste intact.

    Plusieurs lignes batterie (rare) : seule la PLUS GROSSE bouge, même règle
    que la ligne dominante des panneaux.

    Lecteurs en aval — une ligne BATTERIE : son rôle RANGÉ d'abord
    (``domain.classe_ligne.est``), sinon les mots-clés d'hier.
    """
    from decimal import Decimal as _Decimal

    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues
    from apps.ventes.domain.lignes import porter_quantite
    from apps.ventes.services import _is_battery

    if not modules:
        return None
    # AMOT31 — « Appliquer » ne modifie QUE des lignes vendues : une ligne
    # optionnelle (add-on hors total) n'est jamais réécrite.
    candidats = [ligne for ligne in lignes_vendues(devis, 'avec')
                 if getattr(ligne, 'produit', None) is not None
                 and est(ligne, _is_battery, lambda li=ligne: _is_battery(
                     getattr(li, 'designation', '') or ''), devis=devis)]
    if not candidats:
        return None
    dominante = max(candidats, key=lambda li: _num(getattr(li, 'quantite', 0)))
    if int(_num(getattr(dominante, 'quantite', 0))) == int(modules):
        return int(modules)
    porter_quantite(dominante, _Decimal(str(int(modules))))
    return int(modules)


def _substituer_sur_le_devis(devis, equipements, contexte):
    """Remplace le PRODUIT des lignes substituées. ``{role: nom}`` appliqué.

    LA GARDE DE LIGNE NÉGOCIÉE EST ICI, ET NULLE PART AILLEURS DANS CE CHEMIN.
    Une substitution re-tarife la ligne : y passer par-dessus un prix ou une
    remise que le commercial a négociés détruirait une décision commerciale
    que personne n'a demandé de revoir. Le geste est donc REFUSÉ EN NOMMANT LA
    LIGNE — l'utilisateur choisit alors de remettre la ligne au catalogue, ou
    de faire la substitution à la main sur l'écran de devis.

    Un rôle qu'aucune ligne du devis ne porte est IGNORÉ (rien à remplacer) —
    ajouter une ligne ici serait une composition, et ce chemin n'en fait pas.

    TOUTES LES LIGNES DU RÔLE, PAS LA PREMIÈRE (F1, revue Fable, 29/08/2026).
    Sur un devis « Les deux (Sans + Avec) », un même rôle porte DEUX lignes —
    une par option. N'en substituer qu'une (``cibles[0]``) faisait vendre au
    même client deux options équipées de PANNEAUX DIFFÉRENTS, sans que rien ne
    le dise. Et le contrôle des lignes négociées passe AVANT la première
    écriture : tout ou rien, jamais une option substituée et l'autre refusée.
    """
    from decimal import Decimal as _Decimal

    from apps.ventes.domain.dimensionnement_devis import lignes_vendues
    from apps.ventes.domain.lignes import poser_prix_unitaire
    from apps.ventes.offres_tailles import (
        ApplicationImpossible, _resoudre_substitutions, _role_de_la_ligne)
    from apps.ventes.services import _est_au_prix_catalogue

    if not equipements:
        return {}
    produits = _resoudre_substitutions(
        equipements, company=(contexte.entrees or {}).get('company'))
    if not produits:
        return {}

    lignes = list(lignes_vendues(devis))
    a_ecrire = []
    for role, produit in produits.items():
        cibles = [ligne for ligne in lignes
                  if _role_de_la_ligne(
                      getattr(ligne, 'designation', '') or '', ligne, devis) == role]
        if not cibles:
            continue
        # TOUT LE CONTRÔLE D'ABORD — une seule ligne négociée refuse le geste
        # ENTIER, avant qu'aucune n'ait bougé (la transaction englobante le
        # garantirait aussi, mais un refus qui n'a rien commencé se relit).
        for ligne in cibles:
            if not _est_au_prix_catalogue(ligne):
                raise ApplicationImpossible(
                    'La ligne « %s » porte un prix ou une remise négociés : '
                    'la remplacer par « %s » les effacerait. Remettez la ligne '
                    'au prix catalogue, ou faites la substitution à la main '
                    'sur le devis.'
                    % (getattr(ligne, 'designation', '') or 'sans nom',
                       getattr(produit, 'nom', '') or 'ce produit'))
        a_ecrire.append((role, produit, cibles))

    appliquees = {}
    for role, produit, cibles in a_ecrire:
        for ligne in cibles:
            ligne.produit = produit
            ligne.designation = (getattr(produit, 'nom', '')
                                 or ligne.designation)
            prix = getattr(produit, 'prix_vente', None)
            poser_prix_unitaire(
                ligne, None if prix is None else _Decimal(str(prix)))
            tva = getattr(produit, 'tva', None)
            if tva is not None:
                ligne.taux_tva = _Decimal(str(tva))
            ligne.save(update_fields=['produit', 'designation',
                                      'prix_unitaire', 'taux_tva'])
            appliquees[role] = ligne.designation
    return appliquees


def _resume_applique(panneaux, modules, substitutions):
    """La ligne de chatter — ce qui a RÉELLEMENT changé, rien de plus."""
    morceaux = ['%s panneaux' % (panneaux if panneaux is not None else '?')]
    if modules:
        morceaux.append('%s module(s) de batterie' % modules)
    for role, nom in sorted((substitutions or {}).items()):
        morceaux.append('%s → %s' % (role, nom))
    return ', '.join(morceaux)
