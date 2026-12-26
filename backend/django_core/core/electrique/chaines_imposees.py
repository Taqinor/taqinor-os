"""Chaînes IMPOSÉES : l'appelant sait déjà, appareil par appareil, quelles chaînes sont vendues.

Un devis commercial ou industriel facture une découpe précise (nombre et longueur des chaînes
de chaque onduleur). Le moteur ne la reconçoit pas : il la POSE, puis la passe aux mêmes
contrôles de tension et de courant que ses propres chaînes, onduleur par onduleur.
"""

from dataclasses import replace

from core.electrique.chaines import (
    SOURCE_REPARTITION, RepartitionPan, ResultatChaines, _verdict,
    _verdicts_courant, _verdicts_tension)
from core.electrique.types import (
    NATURE_FONCTIONNELLE, STATUT_ALERTE, STATUT_BLOQUANT, STATUTS_ALERTANTS,
    Chaine, libelles)

__all__ = ["CRITERE_CHAINES_IMPOSEES", "poser_chaines_imposees"]

#: Pourquoi cette longueur : elle vient du devis, le moteur ne l'a pas choisie.
CRITERE_CHAINES_IMPOSEES = "chaînes facturées au devis"


def _pans_des_modules(groupes):
    """Le pan de chaque module, dans l'ordre des pans."""
    return [groupe.label for groupe in groupes for _ in range(int(groupe.nb_modules))]


def poser_chaines_imposees(entree, groupes, fenetre, verdicts):
    """``ResultatChaines`` des chaînes de ``entree.onduleurs_imposes``.

    L'entrée MPPT garde la numérotation GLOBALE du calepinage (« entrée m de l'onduleur o » vaut
    ``(o - 1) × entrées d'un appareil + m``) : deux onduleurs ne partagent jamais une entrée.
    """
    module = entree.module
    par = max(int(i.onduleur.n_mppt) for i in entree.onduleurs_imposes)
    total = par * len(entree.onduleurs_imposes)
    pans = _pans_des_modules(groupes)
    chaines, par_modele, par_longueur, pose = [], {}, {}, 0
    for rang, impose in enumerate(entree.onduleurs_imposes):
        for mppt, nb_chaines, longueur in impose.entrees:
            for _ in range(nb_chaines):
                pan = pans[min(pose, len(pans) - 1)]
                chaine = Chaine(
                    repere="CH%d" % (len(chaines) + 1), pan=pan,
                    nb_modules=longueur, mppt=rang * par + mppt,
                    voc_froid_v=fenetre.voc_froid_unitaire_v * longueur,
                    vmp_froid_v=fenetre.vmp_froid_unitaire_v * longueur,
                    vmp_chaud_v=fenetre.vmp_chaud_unitaire_v * longueur,
                    vmp_stc_v=module.vmp_v * longueur,
                    isc_a=module.isc_a, imp_a=module.imp_a,
                    puissance_kwc=longueur * module.pmax_wc / 1000.0)
                pose += longueur
                chaines.append(chaine)
                par_modele.setdefault(impose.onduleur, []).append(chaine)
                par_longueur.setdefault((pan, longueur), []).append(chaine)
    if len(groupes) > 1:
        _verdict(
            verdicts, "CH_CHAINES_DU_DEVIS_PLUSIEURS_PANS", NATURE_FONCTIONNELLE, STATUT_ALERTE,
            "%d pans : les chaînes sont celles du devis, conçues sans distinguer les pans — "
            "vérifier qu'aucune chaîne n'est à cheval sur deux orientations" % len(groupes),
            valeur=float(len(groupes)), source=SOURCE_REPARTITION)
    for onduleur, lot in par_modele.items():
        _verdicts_tension(lot, onduleur, fenetre, [], verdicts)
        _verdicts_courant(lot, replace(onduleur, n_mppt=total, mppt_par_onduleur=par), [], verdicts)
    return ResultatChaines(
        chaines=tuple(chaines),
        fenetre=fenetre,
        repartitions=tuple(RepartitionPan(
            pan=pan, nb_modules=longueur * len(lot), longueur_chaine=longueur,
            nb_chaines=len(lot), reste=0, mppt=tuple(sorted({c.mppt for c in lot})),
            homogene=True, critere_longueur=CRITERE_CHAINES_IMPOSEES)
            for (pan, longueur), lot in par_longueur.items()),
        bloquants=libelles(verdicts, (STATUT_BLOQUANT,)),
        alertes=libelles(verdicts, STATUTS_ALERTANTS),
        verdicts=tuple(verdicts))
