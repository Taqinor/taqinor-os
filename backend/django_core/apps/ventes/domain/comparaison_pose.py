"""La comparaison « nombre de panneaux × inclinaison » de la page client (fondateur 05/12/2026).

DEV-202612-0012 : « 17 panneaux à 15° valent mieux que 15 à 20°, même avec le coût des deux
panneaux » — et le client doit le LIRE sur sa page. Le calcul (commande ``comparer_pose``,
jamais dans une requête) range sur le devis :

* le RENDEMENT (kWh/kWc/an, P50) de la pose RÉELLE du calepinage à chaque inclinaison
  comparée — la simulation COMPLÈTE à blanc du balayage (mêmes positions, mêmes pertes,
  rien n'est écrit : ``conception.porte_calepinage.rendements_par_inclinaison``) ;
* le TTC d'UN panneau posé, lu sur les LIGNES du devis : la ligne panneau, chaque ligne
  dont la quantité est un multiple entier du nombre de panneaux (structure, socles…) et la
  part d'un panneau des forfaits au barème (pose, tableau, accessoires), remises de ligne,
  TVA de ligne et remise globale comprises ;
* les scénarios demandés (``[{panneaux, inclinaison_deg}]``), le retenu étant le devis.

La page (``public/payload_comparaison_pose.py``) met ces rapports à l'échelle des chiffres
DU DEVIS servis dans la même page (production, économie, retour) : le scénario retenu y
affiche EXACTEMENT les chiffres du haut de page, jamais un second modèle de production.

L'EMPREINTE (lignes, conception du devis, inclinaisons) est rangée avec le bloc : une
lecture qui ne la retrouve pas ne sert RIEN. Aucun statut, aucune ligne, aucun total n'est
touché (règle #4).
"""
from __future__ import annotations

import hashlib
import json

CLE = 'comparaison_pose'
VERSION = 1


def _num(valeur, defaut=0.0):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return defaut


def _lignes(devis):
    return list(devis.lignes.all().order_by('id'))


def nombre_de_panneaux(devis):
    """Les panneaux VENDUS (somme des lignes panneau), ``0`` sans ligne panneau."""
    from apps.ventes.domain.classe_ligne import texte_de_panneau
    return int(round(sum(_num(ligne.quantite) for ligne in _lignes(devis)
                         if texte_de_panneau(
                             ligne, ligne.designation, getattr(ligne.produit, 'nom', ''), devis=devis))))


def _part_forfait(ligne, nombre, geles):
    """La part d'UN panneau d'une ligne TARIFÉE AU PANNEAU (QJR83 : pose, tableau, accessoires),
    au barème gelé à l'envoi s'il existe : barème(n) − barème(n − 1). ``None`` hors barème ou
    prix tapé (D12 : le prix tapé ne suit pas le compte)."""
    from types import SimpleNamespace

    from apps.ventes.domain.catalogue import porte_bareme_par_panneau, prix_forfait_ht
    from apps.ventes.domain.classe_ligne import entretien_sous_un_autre_article
    produit = getattr(ligne, 'produit', None)
    if (not porte_bareme_par_panneau(produit) or getattr(ligne, 'prix_manuel', False)
            or entretien_sous_un_autre_article(ligne)):
        return None
    bareme = geles.get(str(getattr(produit, 'pk', '')))
    if isinstance(bareme, dict):
        produit = SimpleNamespace(prix_fixe_ht=bareme.get('prix_fixe_ht'),
                                  prix_par_panneau_ht=bareme.get('prix_par_panneau_ht'))
    haut, bas = prix_forfait_ht(produit, nombre), prix_forfait_ht(produit, nombre - 1)
    return None if haut is None or bas is None else _num(haut) - _num(bas)


def ttc_par_panneau(devis):
    """Le TTC d'UN panneau posé : la ligne panneau, chaque ligne dont la quantité est un
    multiple entier du nombre de panneaux (structure, socles…) et la part d'un panneau des
    forfaits au barème (pose, tableau, accessoires — ce que l'ERP re-tarifie quand le compte
    change). ``None`` sans panneau."""
    from apps.ventes.domain.dimensionnement_devis import facteur_remise_du_devis
    from apps.ventes.domain.envoi import baremes_forfaits_geles
    from apps.ventes.domain.classe_ligne import texte_de_panneau
    nombre = nombre_de_panneaux(devis)
    if nombre <= 0:
        return None
    geles = baremes_forfaits_geles(devis) or {}
    total = 0.0
    for ligne in _lignes(devis):
        quantite = _num(ligne.quantite)
        par_panneau = quantite / nombre
        panneau = texte_de_panneau(ligne, ligne.designation, getattr(ligne.produit, 'nom', ''), devis=devis)
        forfait = None if panneau else _part_forfait(ligne, nombre, geles)
        if forfait is not None:
            prix, par_panneau = forfait, quantite
        elif not panneau and (quantite <= 0 or abs(par_panneau - round(par_panneau)) > 1e-9):
            continue
        else:
            prix = _num(ligne.prix_unitaire)
        brut = prix * (1 - _num(getattr(ligne, 'remise', 0)) / 100.0)
        total += brut * par_panneau * (1 + _num(getattr(ligne, 'taux_tva', 0)) / 100.0)
    from core.money import quantize_mad
    return float(quantize_mad(total * facteur_remise_du_devis(devis)))


def inclinaison_du_devis(devis):
    """L'inclinaison de la pose du devis (pan unique), ``None`` sinon."""
    zones = [z for z in ((devis.roof_layout or {}).get('zones') or [])
             if isinstance(z, dict) and isinstance(z.get('geometry'), dict) and z['geometry'].get('panels')]
    if len(zones) != 1:
        return None
    incl = zones[0]['geometry'].get('tiltDeg')
    return float(incl) if isinstance(incl, (int, float)) else None


def empreinte(devis):
    """Lignes (produit, quantité, prix, remises, TVA) + conception du devis : ce que le bloc décrit."""
    lignes = [(ligne.produit_id, str(ligne.quantite), str(ligne.prix_unitaire), str(getattr(ligne, 'remise', '')),
               str(getattr(ligne, 'taux_tva', ''))) for ligne in _lignes(devis)]
    brut = json.dumps({'lignes': lignes, 'layout': devis.roof_layout or {},
                       'remise': str(getattr(devis, 'remise_globale', ''))}, sort_keys=True, default=str)
    return hashlib.sha256(brut.encode('utf-8')).hexdigest()


def calculer(devis, scenarios, *, rendements=None):
    """Le bloc à ranger, ou un motif ``str`` de refus (rien n'est rangé).

    ``scenarios`` : ``[(panneaux, inclinaison_deg)]`` autres que le retenu. ``rendements`` :
    injectable (tests) ; sinon la simulation à blanc du calepinage du devis."""
    retenu_n = nombre_de_panneaux(devis)
    retenu_incl = inclinaison_du_devis(devis)
    par_panneau = ttc_par_panneau(devis)
    if retenu_n <= 0 or retenu_incl is None or par_panneau is None:
        return 'Devis sans panneau, sans pose à un seul pan ou sans inclinaison lisible.'
    autres = [(int(n), float(i)) for n, i in scenarios if int(n) > 0 and (int(n), float(i)) != (retenu_n, retenu_incl)]
    if not autres:
        return 'Aucun scénario à comparer au devis.'
    inclinaisons = sorted({retenu_incl, *(i for _n, i in autres)})
    if rendements is None:
        from apps.ventes.conception.porte_calepinage import rendements_par_inclinaison
        rendements = rendements_par_inclinaison(devis, inclinaisons)
    if any(not isinstance(rendements.get(i), (int, float)) for i in inclinaisons):
        return 'Simulation incomplète pour une des inclinaisons demandées.'
    return {
        'version': VERSION, 'empreinte': empreinte(devis),
        'retenu': {'panneaux': retenu_n, 'inclinaison_deg': retenu_incl},
        'ttc_par_panneau': par_panneau,
        'rendements': [{'inclinaison_deg': i, 'kwh_kwc_an': round(float(rendements[i]), 1)} for i in inclinaisons],
        'scenarios': [{'panneaux': n, 'inclinaison_deg': i} for n, i in autres],
    }


def calculer_et_ranger(devis, scenarios, *, rendements=None):
    """Calcule et range ``etude_params.comparaison_pose`` ; renvoie le bloc ou le motif du refus."""
    from django.db import transaction

    from apps.ventes.domain.etude_schema import MOTEUR_COMPARAISON_POSE, appliquer
    bloc = calculer(devis, scenarios, rendements=rendements)
    if isinstance(bloc, dict):
        with transaction.atomic():
            frais = type(devis).objects.select_for_update().get(pk=devis.pk)
            appliquer(frais, proprietaire=MOTEUR_COMPARAISON_POSE, **{CLE: bloc})
            frais.save(update_fields=['etude_params'])
        devis.refresh_from_db(fields=['etude_params'])
    return bloc


def bloc_frais(devis):
    """Le bloc rangé dont l'empreinte est celle du devis d'aujourd'hui, sinon ``None``."""
    bloc = (devis.etude_params or {}).get(CLE)
    if not isinstance(bloc, dict) or bloc.get('version') != VERSION:
        return None
    return bloc if bloc.get('empreinte') == empreinte(devis) else None
