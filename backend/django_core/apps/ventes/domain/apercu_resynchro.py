"""ACAL1320 (D-ACAL-73 = corriger_dire, fondateur 26/11/2026) — l'APERÇU d'une resynchronisation.

Avant « Resynchroniser le devis », l'écran dit ce qui CHANGERA au devis lié — et, pour un devis
envoyé, que le devis que le client a reçu sera corrigé sur place (règle QJR5) — puis demande de
confirmer. Rien n'est écrit avant la confirmation.

UN SEUL CALCUL. La resynchronisation RÉELLE (:func:`resynchronisation.sync_devis_from_layout`, le
mode « réconcilier » du pipeline, ses refus de statut, ses désignations, sa trace « corrigé après
envoi ») est jouée DANS un point de sauvegarde (``transaction.atomic``) que ce module annule en
levant :class:`_Annule` : tout ce qu'elle a écrit en base repart, et les rappels ``on_commit``
posés sous ce point de sauvegarde sont abandonnés avec lui (Django). Aucune seconde
implémentation : ce qui est montré est ce que le geste réel ferait. Sur un devis envoyé, la cible est la même
que celle du geste réel : la version suivante, créée puis défaite avec le reste (``version_suivante``).

Ce module ne joue PAS l'enveloppe :func:`resynchronisation.resynchroniser_conception` : ses suites
(échéancier re-basé, affiche copiée dans le magasin d'objets, annonce ``layout_finalise``, études
rafraîchies) ne changent ni les lignes ni les totaux, et l'affiche écrirait HORS de la base. P98-04 —
``etude`` se LIT sur l'étude rangée du devis, sans moteur ni réseau, hors de ce point de sauvegarde
(:mod:`apercu_etude`).

Les montants sont LUS sur le devis (lignes : ``LigneDevis.total_ht`` ; totaux : ``Devis.total_ht``
/ ``total_ttc``, vue NET de ``domain.argent``) et servis en chaînes décimales au centime.
"""
from decimal import ROUND_HALF_UP, Decimal

__all__ = ['apercu_de_resynchronisation', 'ecarts_de_lignes', 'jeton_de_resynchronisation']

_CENTIME = Decimal('0.01')


class _Annule(Exception):
    """Levée pour ANNULER le point de sauvegarde de l'aperçu (jamais visible hors de ce module)."""


def _texte(valeur):
    """Une quantité ou un montant en chaîne décimale au centime ; ``None`` reste ``None``."""
    if valeur is None:
        return None
    return str(Decimal(str(valeur)).quantize(_CENTIME, rounding=ROUND_HALF_UP))


def _photo_ligne(ligne):
    return {'designation': ligne.designation or '', 'variante': getattr(ligne, 'variante', '') or '',
            'produit': ligne.produit_id, 'quantite': _texte(ligne.quantite),
            'prix_unitaire': _texte(ligne.prix_unitaire), 'remise': _texte(getattr(ligne, 'remise', None)),
            'total_ht': _texte(ligne.total_ht)}


def _photo(devis):
    """``{lignes: {pk: photo}, totaux: {ht, ttc}}`` du devis tel qu'il est EN BASE (relu)."""
    lignes = {ligne.pk: _photo_ligne(ligne)
              for ligne in sorted(devis.lignes.all(), key=lambda li: (li.ordre, li.pk))}
    return {'lignes': lignes, 'totaux': {'ht': _texte(devis.total_ht), 'ttc': _texte(devis.total_ttc)}}


def _traces_de_correction(devis_pk):
    """Le nombre de traces « corrigé après envoi » du devis (``activity.log_devis_correction_apres_envoi``)."""
    from apps.ventes.models import DevisActivity

    return DevisActivity.objects.filter(devis_id=devis_pk, field='correction_apres_envoi').count()


def _court(photo):
    return {cle: photo[cle] for cle in ('designation', 'variante', 'quantite', 'prix_unitaire', 'total_ht')}


def ecarts_de_lignes(avant, apres):
    """``(ajouts, retraits, changements)`` entre deux photos de lignes (``{pk: photo}``). Pure.

    Une ligne de même ``pk`` dont le produit, la désignation, la quantité, le prix ou la remise a
    bougé est un CHANGEMENT (avant → après) ; ``pk`` nouveau = ajout ; ``pk`` disparu = retrait."""
    ajouts = [_court(apres[pk]) for pk in apres if pk not in avant]
    retraits = [_court(avant[pk]) for pk in avant if pk not in apres]
    changements = []
    for pk in avant:
        if pk not in apres or avant[pk] == apres[pk]:
            continue
        a, b = avant[pk], apres[pk]
        changements.append({
            'designation_avant': a['designation'], 'designation_apres': b['designation'],
            'variante': b['variante'], 'quantite_avant': a['quantite'], 'quantite_apres': b['quantite'],
            'prix_unitaire_avant': a['prix_unitaire'], 'prix_unitaire_apres': b['prix_unitaire'],
            'total_ht_avant': a['total_ht'], 'total_ht_apres': b['total_ht']})
    return ajouts, retraits, changements


def jeton_de_resynchronisation(devis, layout, designations=None):
    """Revue du 26/11 — l'empreinte des ENTRÉES d'une resynchronisation (rien n'est stocké) : le document
    du calepinage (aux surfaces chiffrées), sa longueur de liaison DC (elle vit hors du document et fixe
    le câble chiffré), l'onduleur et la batterie désignés, et l'état du devis que
    ``reconcilier`` lit (statut, empreinte de pose, marqueur des désignations, scénario, lignes). Même
    calcul à l'aperçu et à la confirmation : différent ⇒ l'aperçu ne décrit plus ce qui serait écrit."""
    import hashlib
    import json

    from apps.ventes.models import Devis

    from .cable_dc import longueur_dc_du_calepinage

    frais = Devis.objects.get(pk=devis.pk)
    entrees = {
        'longueur_dc_m': longueur_dc_du_calepinage(frais, layout),
        'layout': layout if isinstance(layout, dict) else {},
        'designations': {cle: (designations or {}).get(cle) for cle in ('onduleur', 'batterie')},
        'devis': {'statut': frais.statut, 'layout_hash': frais.layout_hash or '',
                  'marqueur': (frais.roof_layout or {}).get('_designations') if isinstance(frais.roof_layout, dict)
                  else None,
                  'scenario': (frais.etude_params or {}).get('scenario'),
                  'lignes': sorted(_photo(frais)['lignes'].items())},
    }
    brut = json.dumps(entrees, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(brut.encode('utf-8')).hexdigest()


def _rapporter_a_la_version_envoyee(depart, version):
    """``{pk d'une ligne de la version suivante: pk de la ligne envoyée dont elle est la copie}`` : ses écarts
    sont alors des changements des lignes que le client a reçues. À lire AVANT que la resynchronisation
    n'écrive (``cloner_lignes`` copie dans l'ordre de lecture)."""
    envoyees = sorted(depart.lignes.all(), key=lambda li: (li.ordre, li.pk))
    copies = version.lignes.order_by('ordre', 'pk').values_list('pk', flat=True)
    return dict(zip(copies, (ligne.pk for ligne in envoyees), strict=False))


def apercu_de_resynchronisation(devis, layout, user=None, *, designations=None, version_suivante=None):
    """Ce que ``sync_devis_from_layout(devis, layout, user, designations=…)`` CHANGERAIT, sans rien
    écrire (forme : ``apps/calepinage/contract_samples/calepinage_apercu_resync.json``). ``articles_a_trancher``
    (P98-03) et ``refus_de_compte`` (J1) sont INTERNES : le pont en fait le refus annoncé, il ne sert pas ces clés.

    ``version_suivante`` — devis ENVOYÉ que la confirmation ne corrige pas sur place : l'appelable du pont qui
    crée la version suivante et la rend. Il est joué DANS le point de sauvegarde, et la resynchronisation
    s'applique à ce brouillon, comme à la confirmation : le total montré est le total qu'elle écrira.

    Raises:
        SyncLayoutError: le refus de la resynchronisation réelle (statut, document), TEL QUEL — le
            point de sauvegarde est alors annulé par ``atomic`` lui-même. Le refus de STATUT d'un devis
            accepté, refusé ou expiré ne tombe que pour le Directeur qui l'a passé outre (en-tête).
    """
    from django.db import transaction

    from django.db.models import Prefetch

    from apps.ventes.models import Devis, LigneDevis

    from .apercu_etude import etude_de_l_apercu
    from .choix_article import articles_a_trancher
    from .compte_de_la_pose import refus_de_compte
    from .modifiabilite import apercu_conception_franchi
    from .resynchronisation import (MESSAGE_PRODUCTION_A_REPRENDRE, MESSAGE_REGLES_A_RELEVER, brouillon_a_relever,
                                    brouillon_production_a_reprendre, sync_devis_from_layout)

    jeton = jeton_de_resynchronisation(devis, layout, designations)  # AVANT de jouer : les entrées lues
    lus = Devis.objects.select_related('company').prefetch_related(Prefetch(  # servent aussi à ``etude``
        'lignes', queryset=LigneDevis.objects.select_related('produit__fiche_technique')))
    depart = lus.get(pk=devis.pk)
    avant = _photo(depart)
    statut = Devis.objects.filter(pk=devis.pk).values_list('statut', flat=True).first()
    traces_avant = _traces_de_correction(devis.pk)
    jeu = {}
    try:
        # Passe-outre du directeur (vague 2) — l'aperçu d'un devis figé par son statut se joue quand le Directeur
        # l'a passé outre (en-tête) ; rien n'est écrit, donc aucune trace : elle est celle de la confirmation.
        with apercu_conception_franchi(devis), transaction.atomic():
            # Jamais l'instance de l'appelant : elle serait recalée.
            frais = Devis.objects.get(pk=devis.pk) if version_suivante is None else version_suivante()
            frais.apercu_annule = True  # une lecture ne garde pas la version acceptée (``debut_de_geste_devis``)
            copies = {} if version_suivante is None else _rapporter_a_la_version_envoyee(depart, frais)
            jeu['resultat'] = dict(sync_devis_from_layout(frais, layout, user, designations=designations) or {})
            # La version suivante suit les articles du calepinage : la confirmation n'y pose pas la question.
            jeu['articles'] = ([] if version_suivante is not None
                               else articles_a_trancher(frais, jeu['resultat']))
            relu = jeu['devis'] = lus.get(pk=frais.pk)
            jeu['compte'] = None if version_suivante is not None else refus_de_compte(relu, layout)
            jeu['apres'] = _photo(relu)
            jeu['apres']['lignes'] = {copies.get(pk, pk): ligne for pk, ligne in jeu['apres']['lignes'].items()}
            # Critique M (B1) — ACAL1709 : sans ligne changée, le geste réel (``resynchroniser_conception``)
            # RELÈVE encore un brouillon resté sous le niveau 15 et refait ses études. L'aperçu le dit
            # (``inchange`` faux, une phrase) : l'écran demande alors la confirmation et appelle ``sync-devis``.
            jeu['releve'] = bool(jeu['resultat'].get('inchange')) and brouillon_a_relever(relu)
            # D-ACAL-275 (lot 53) — seule la production diffère : le geste réel refait aussi les études.
            jeu['production'] = (bool(jeu['resultat'].get('inchange')) and not jeu['releve']
                                 and brouillon_production_a_reprendre(relu))
            # La trace « corrigé après envoi » que le geste réel POSERAIT (QJR518 : seulement quand un
            # contenu vu par le client change) — lue sous le point de sauvegarde, jamais devinée.
            jeu['trace'] = _traces_de_correction(devis.pk) > traces_avant
            raise _Annule
    except _Annule:
        pass
    resultat, inchange = jeu['resultat'], bool(jeu['resultat'].get('inchange'))
    # J1 — un refus à dire n'est pas « rien à changer » : l'écran le montre.
    rien = inchange and not (jeu['releve'] or jeu['production'] or jeu['compte'])
    apres = avant if rien else jeu['apres']  # rien à changer : la version suivante n'est pas gardée non plus
    ajouts, retraits, changements = ecarts_de_lignes(avant['lignes'], apres['lignes'])
    return {
        'inchange': rien,
        'statut': statut,
        'reference': getattr(devis, 'reference', None) or None,
        'corrige_apres_envoi': bool(jeu['trace']),
        'ajouts': ajouts, 'retraits': retraits, 'changements': changements,
        'totaux': {'avant': avant['totaux'], 'apres': apres['totaux']},
        'avertissements': list(resultat.get('avertissements') or ()) + (
            [MESSAGE_REGLES_A_RELEVER] if jeu['releve']
            else [MESSAGE_PRODUCTION_A_REPRENDRE] if jeu['production'] else []),
        'panneaux': resultat.get('panneaux'), 'kwc': resultat.get('kwc'),
        'scenario': resultat.get('scenario'), 'batterie': resultat.get('batterie'),
        'etude': etude_de_l_apercu(depart, jeu['devis'], inchange=inchange,
                                   a_refaire=jeu['releve'] or jeu['production']),
        'jeton': jeton,
        'articles_a_trancher': jeu['articles'], 'refus_de_compte': jeu['compte'],
    }
