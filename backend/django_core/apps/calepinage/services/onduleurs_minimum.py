"""ACAL632 — le plus petit nombre d'onduleurs qui tient le champ, SUGGÉRÉ.

Le noyau ne connaît que le plafond de dossier (« sans plafond, un seul
onduleur »). Quand les pans dépassent les entrées MPPT d'un onduleur sans
polystring, la conception le dit en alerte sans jamais proposer un second
onduleur. Ici, on relance la conception avec ``n_mppt × k`` entrées pour
k = 1, 2, … et on retient le plus petit k où les signaux réels sont au vert :
(a) aucun dépassement des entrées MPPT, (b) aucune surcharge de courant
d'entrée, (c) plus aucun module hors chaîne, et (d) P100-07 — la puissance des
panneaux face à celle des onduleurs (ratio DC/AC). (d) ne dépend d'aucun nombre
de pans : une terrasse d'un seul pan de 250 panneaux demande plusieurs onduleurs
comme un toit à dix pans. Il se déclenche au seuil d'alerte (``ratio_devis.
seuil_hors_usage``) et se règle à la borne qui juge le ratio partout ailleurs.

Aucun coût ici (l'argent reste dans ``apps/ventes``) ; le noyau n'est pas
modifié ; rien n'est écrit.

Lot 74 — le nombre SAISI (:func:`nombre_saisi`) et ce qu'il devient quand aucun
onduleur n'est désigné (:func:`onduleur_calcule_au_nombre_saisi`).
"""
import math

#: Codes du noyau qui disent une surcharge de courant d'entrée (``core/
#: electrique/chaines.py`` : Isc cumulé hors spécification, Imp cumulé qui
#: écrête).
CODES_SURCHARGE_COURANT = ('CH_ISC_CUMULE_HORS_SPECIFICATION',
                           'CH_IMP_CUMULE_ECRETAGE')


def nombre_saisi(entree):
    """``(entier, illisible)`` : le nombre d'onduleurs saisi à l'étape Électrique (``nombre_onduleurs``), entier
    d'au moins 1 ; ``(None, False)`` sans saisie, ``(None, True)`` quand elle n'est pas un tel entier."""
    brut = (entree or {}).get('nombre_onduleurs')
    if brut in (None, ''):
        return None, False
    lisible = (isinstance(brut, (int, float)) and not isinstance(brut, bool)
               and float(brut).is_integer() and brut >= 1)
    return (int(brut), False) if lisible else (None, True)


def onduleur_calcule_au_nombre_saisi(calepinage, entree):
    """Lot 74 — un nombre saisi SANS onduleur désigné : le schéma dessinait ce nombre d'onduleurs « proposés par le
    calcul », le devis en vendait un autre. Rend ``{'produit_id', 'nombre', 'nombre_illisible', 'calcule': True}``
    (la forme de ``devis._onduleur_designe``) pour l'onduleur que la carte et le schéma servent
    (``electrique.resoudre_materiel``) ; ``None`` sans nombre saisi, sans onduleur servi, ou pendant que la
    composition cherche justement cet onduleur (``devis_apercu.lecture_du_propose``).

    Devis lié ACTIF : le nombre va à l'onduleur que ce devis porte, qui n'est jamais re-choisi (D-ACAL-148) ; un
    devis à deux modèles ne le prend que sur celui qui est servi. ``calcule`` : les phrases de ``ventes`` ne le
    disent pas « désigné ». Lecture seule."""
    from .devis import _devis_lie_actif
    from .devis_apercu import _specs_du_brouillon, lecture_du_propose, propose_en_lecture
    from .electrique import resoudre_materiel

    nombre, illisible = nombre_saisi(entree)
    if (nombre is None and not illisible) or propose_en_lecture():
        return None
    with lecture_du_propose():
        servi = resoudre_materiel(calepinage.company, entree, calepinage=calepinage)['produits'].get('onduleur')
    lie = _devis_lie_actif(calepinage)
    if lie is not None:
        portes = {s['produit'] for s in _specs_du_brouillon(lie)
                  if str(s['role_devis'] or '').startswith('onduleur_') and s['quantite'] and s['produit']}
        servi = next(iter(portes)) if len(portes) == 1 else servi if servi in portes else None
    if servi in (None, ''):
        return None
    return {'produit_id': servi, 'nombre': nombre, 'nombre_illisible': illisible, 'calcule': True}


def signaux(conception):
    """Les phrases des trois signaux de CETTE conception (vide = au vert)."""
    if conception.resultat is None or not conception.chaines:
        return []
    lignes = []
    if 'non autorisé' in (conception.regle_mppt or ''):
        lignes.extend(alerte for alerte in conception.alertes
                      if 'entrée(s) MPPT pour' in alerte)
    lignes.extend(verdict.libelle for verdict in getattr(
        conception.resultat, 'verdicts', ()) or ()
        if verdict.code in CODES_SURCHARGE_COURANT)
    reste = int(getattr(conception.resultat, 'reste_total', 0) or 0)
    if reste > 0:
        lignes.append("%d modules restent hors chaîne" % reste if reste > 1 else "1 module reste hors chaîne")
    return lignes


def _puissance(conception, bornes, reglages, *, au_seuil=False):
    """P100-07 — ``(phrase, facteur)`` quand les panneaux dépassent la puissance des onduleurs
    de CETTE conception (``facteur`` : par combien multiplier leur nombre), ``('', 1.0)`` sinon.
    ``au_seuil`` : seul un ratio « bien au-delà de l'usage » compte (le déclenchement) ;
    un hybride est jugé à sa capacité publiée (D-HYB-1), sans seuil."""
    from core.electrique.types import fr

    from .chaines import evaluer_onduleurs
    from .ratio_devis import SOURCE_BORNE_CAPACITE, bornes_du_verdict, seuil_hors_usage

    evaluation = evaluer_onduleurs(conception, reglages=reglages)
    valeur = evaluation.ratio_dc_ac.valeur if evaluation is not None else None
    if valeur is None:
        return '', 1.0
    limites = bornes_du_verdict(bornes, evaluation, conception)
    borne, source = limites[0], limites[2]
    seuil = (seuil_hors_usage(borne, limites[1])
             if au_seuil and source != SOURCE_BORNE_CAPACITE else borne)
    if valeur <= seuil + 1e-9:
        return '', 1.0
    return ("%s kWc de panneaux pour %s kW d'onduleur : ratio %s pour %s au plus (%s)"
            % (fr(evaluation.puissance_dc_kwc, 1), fr(evaluation.puissance_ac_kw, 1),
               fr(valeur, 2), fr(borne, 2), source)), valeur / borne


def _avec_nombre(calepinage, materiel, entree, layout, nombre):
    """La conception relancée avec ``nombre`` onduleurs ACCEPTÉS (ACAL633 :
    ``nombre_onduleurs`` multiplie les entrées MPPT et le compte d'onduleurs)."""
    from .electrique import conception_du_calepinage

    return conception_du_calepinage(
        calepinage, entree={**(entree or {}), 'nombre_onduleurs': nombre},
        layout=layout, materiel=materiel)[0]


def onduleurs_suggeres(calepinage, conception, materiel, *, entree=None,
                       layout=None):
    """``{nombre, motif, signaux_avec_1}``, ou ``None`` si rien à juger.

    ``nombre`` vaut ``None`` quand aucun nombre d'onduleurs jusqu'au plus grand
    utile (une entrée par pan, une entrée par chaîne, la puissance tenue) ne
    lève les signaux : le ``motif`` nomme alors l'obstacle.
    """
    if (conception.fiche_incomplete or conception.resultat is None
            or not conception.chaines):
        return None
    from .electrique import _parametres_electriques, _reglages_electrique_societe, parametres_societe
    from .ratio_devis import bornes_ratio

    base = (conception if conception.nombre_onduleurs in (None, 1)
            else _avec_nombre(calepinage, materiel, entree, layout, 1))
    societe = parametres_societe(calepinage)
    reglages = _reglages_electrique_societe(calepinage, parametres=societe)
    bornes = bornes_ratio(
        exigence_marche=_exigence_marche(calepinage, entree),
        parametres_societe=_parametres_electriques(calepinage, parametres=societe),
        reglages=reglages)
    # La puissance n'entre en jeu que si le nombre d'onduleurs EN PLACE (celui du
    # devis compris) ne la tient pas : quatre onduleurs déjà retenus et suffisants
    # ne font proposer rien de plus.
    puissance, facteur = (_puissance(base, bornes, reglages)
                          if _puissance(conception, bornes, reglages, au_seuil=True)[0]
                          else ('', 1.0))
    avec_un = signaux(base) + ([puissance] if puissance else [])
    if not avec_un:
        return {'nombre': 1, 'motif': '', 'signaux_avec_1': []}

    def restants(nombre):
        essai = _avec_nombre(calepinage, materiel, entree, layout, nombre)
        encore = _puissance(essai, bornes, reglages)[0] if puissance else ''
        return signaux(essai) + ([encore] if encore else [])

    pans = [pan.label for pan in base.pans]
    entrees = max(1, int(base.entree.onduleur.n_mppt or 1))
    # Au-delà d'une entrée par pan et par chaîne, un onduleur de plus ne change
    # plus ni les courants ni les orientations.
    bas = max(1, math.ceil(facteur - 1e-9)) if puissance else 1
    haut = max(bas, len(pans), math.ceil(len(base.chaines) / entrees))
    reste = restants(haut) if haut > 1 else avec_un
    if reste:
        return {'nombre': None,
                'motif': "aucun nombre d'onduleurs jusqu'à %d ne lève : %s"
                         % (haut, ' ; '.join(reste)),
                'signaux_avec_1': avec_un}
    # Un onduleur de plus n'aggrave aucun signal : le plus petit nombre qui tient
    # se trouve par moitiés (un grand champ en demanderait sinon des dizaines).
    bas = max(2, bas)
    while bas < haut:
        milieu = (bas + haut) // 2
        if restants(milieu):
            bas = milieu + 1
        else:
            haut = milieu
    raisons = ([puissance] if puissance else [])
    if len(pans) > entrees:
        raisons.insert(0, "%d pans pour %d entrées par onduleur (pans : %s)"
                       % (len(pans), entrees, ', '.join(pans)))
    return {'nombre': haut,
            'motif': '%d onduleurs sont nécessaires : %s'
                     % (haut, ' ; '.join(raisons or avec_un)),
            'signaux_avec_1': avec_un}


def _exigence_marche(calepinage, entree):
    """L'exigence de marché (CPS) de l'entrée en vigueur : celle proposée à chaud, sinon l'enregistrée."""
    from .electrique import entree_stockee

    if 'exigence_marche' in (entree or {}):
        return entree['exigence_marche']
    return (entree_stockee(calepinage) or {}).get('exigence_marche')
