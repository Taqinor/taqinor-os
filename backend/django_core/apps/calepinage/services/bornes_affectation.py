"""Lot 50 (rejeu 18) — l'UNIQUE contrôle des numéros d'une affectation manuelle.

Une affectation « chaîne 99 / MPPT 99 / onduleur 9 » était enregistrée alors que
le matériel désigné ne compte qu'un onduleur à 2 entrées MPPT. Ce module borne
les deux numéros que le matériel PUBLIE, et rien d'autre :

* le numéro d'onduleur, par le nombre d'onduleurs de la conception
  (``evaluer_onduleurs(conception).nombre``) ;
* le numéro d'entrée MPPT, par le nombre d'entrées MPPT publié par la fiche de
  l'onduleur (``n_mppt``, champ existant ; multiplié par le nombre d'onduleurs
  accepté dans la conception, ACAL633, d'où la division ici).

Le numéro de chaîne n'a AUCUNE borne publiée : il n'est pas borné ici.

Fiche muette sur son nombre d'entrées MPPT : rien n'est refusé, la phrase
« non vérifié » le dit. Une même fonction sert l'écriture (``_valider_entree``),
le verdict (évaluation à chaud, import CSV, publication) et la lecture (bloc
« à revoir » du résultat) : une affectation déjà rangée et fausse s'ouvre, sa
raison est dite en clair, jamais une erreur.
"""
from __future__ import annotations

NON_VERIFIE_FICHE = ("Numéros d'onduleur et d'entrée MPPT non vérifiés : la fiche de l'onduleur ne donne pas son "
                     "nombre d'entrées MPPT.")
NON_VERIFIE_MATERIEL = ("Numéros d'onduleur et d'entrée MPPT non vérifiés : le matériel électrique n'est pas encore "
                        "complet.")


def _choix(maximum):
    if maximum == 1:
        return 'choisissez 1'
    if maximum == 2:
        return 'choisissez 1 ou 2'
    return 'choisissez un numéro de 1 à %d' % maximum


def _bornes(conception):
    """``(onduleurs, entrées MPPT par onduleur)`` publiés ; ``None`` = non publié."""
    from . import chaines

    entree = getattr(conception, 'entree', None)
    onduleur = getattr(entree, 'onduleur', None)
    if onduleur is None:
        return None, None
    try:
        nombre = int(chaines.evaluer_onduleurs(conception).nombre or 0) or None
    except (TypeError, ValueError, AttributeError):
        nombre = None
    n_mppt = int(getattr(onduleur, 'n_mppt', 0) or 0) or None
    accepte = getattr(conception, 'nombre_onduleurs', None)
    if n_mppt and accepte:
        n_mppt = max(1, n_mppt // int(accepte))
    return nombre, n_mppt


def refus_numeros(conception, imposee):
    """Les refus ``[(champ, phrase)]`` d'une affectation NORMALISÉE ; un par chaîne et par champ."""
    if getattr(conception, 'micro_seul', False):
        return []
    from . import chaines
    from .numeros_chaines import numeros_affichage

    nombre, n_mppt = _bornes(conception)
    refus, vus, rangs = [], set(), None
    for ligne in imposee or ():
        chaine, onduleur, mppt = ligne.get('chaine'), ligne.get('onduleur'), ligne.get('mppt')
        if chaine is not None and rangs is None:  # D-ACAL-315 — le numéro affiché, table entière
            rangs = numeros_affichage(chaines.affectation(conception, imposee=imposee))
        etiquette = ('Chaîne %s' % rangs.get(chaine, chaine) if chaine is not None
                     else 'Module « %s »' % ligne.get('module'))
        onduleur_faux = bool(nombre and onduleur is not None and not 1 <= onduleur <= nombre)
        if onduleur_faux and ('onduleur', etiquette) not in vus:
            vus.add(('onduleur', etiquette))
            compte = "n'en compte qu'un" if nombre == 1 else "n'en compte que %d" % nombre
            refus.append(('onduleur', "%s : l'onduleur %s n'existe pas, le matériel désigné %s : %s."
                          % (etiquette, onduleur, compte, _choix(nombre))))
        if n_mppt and mppt is not None and not 1 <= mppt <= n_mppt and ('mppt', etiquette) not in vus:
            vus.add(('mppt', etiquette))
            qui = "l'onduleur %s" % onduleur if onduleur is not None and not onduleur_faux else 'chaque onduleur'
            entrees = "qu'une entrée MPPT" if n_mppt == 1 else 'que %d entrées MPPT' % n_mppt
            refus.append(('mppt', "%s : %s n'a %s : %s." % (etiquette, qui, entrees, _choix(n_mppt))))
    return refus


def controle_numeros(conception, imposee):
    """``{a_revoir, non_verifie}`` — la lecture servie au résultat (clé ``controle_affectation``)."""
    if not imposee or getattr(conception, 'micro_seul', False):
        return {'a_revoir': [], 'non_verifie': []}
    if getattr(getattr(conception, 'entree', None), 'onduleur', None) is None:
        fiche = any("nombre d'entrées MPPT" in str(m) for m in getattr(conception, 'manquantes', ()) or ())
        return {'a_revoir': [], 'non_verifie': [NON_VERIFIE_FICHE if fiche else NON_VERIFIE_MATERIEL]}
    return {'a_revoir': [phrase for _champ, phrase in refus_numeros(conception, imposee)], 'non_verifie': []}


def valider_affectation_ecrite(calepinage, fusionnee, brut):
    """Le contrôle à l'ÉCRITURE : normalise (ACAL1627) puis borne les numéros sur la conception.

    Lève ``EntreeInvalide`` (chaque refus sous SON champ) ; ``calepinage`` absent : normalisation seule.
    """
    from .chaines import AffectationInvalide, normaliser_affectation_imposee
    from .electrique import EntreeInvalide, conception_du_calepinage

    try:
        imposee = normaliser_affectation_imposee(brut)
    except AffectationInvalide as refus:
        raise EntreeInvalide(str(refus), champ=refus.champ)
    if calepinage is None or not imposee:
        return
    par_champ = {}
    conception = conception_du_calepinage(calepinage, entree=fusionnee)[0]
    for champ, phrase in refus_numeros(conception, imposee):
        par_champ.setdefault(champ, phrase)
    if par_champ:
        premier = next(iter(par_champ))
        raise EntreeInvalide(par_champ[premier], champ=premier, refus=par_champ)


def causes_materiel_dc(fenetre, nombre):
    """La phrase d'une chaîne imposée trop longue pour la tension du matériel DC, ``[]`` sinon."""
    from core.electrique.types import fr, fr_v

    if fenetre.max_par_organe is None or nombre <= fenetre.max_par_organe:
        return []
    return ["la tension à froid de la chaîne (Voc %s à %s °C) dépasse les %s du matériel DC disponible "
            "(%d modules au plus)" % (fr_v(fenetre.voc_froid_unitaire_v * nombre), fr(fenetre.temp_froid_c, 0),
                                      fr_v(fenetre.limite_organes_v), fenetre.max_par_organe)]
