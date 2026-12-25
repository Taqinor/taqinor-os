"""Quelle tranche de l'échéancier est due à l'étape d'un acte.

Module voisin de ``contenu.py`` : règles pures sur les tranches lues par
``Lecture.vente`` (aucune lecture en base, aucune écriture).
"""

#: Les jalons dus APRÈS la réception des travaux : jamais réclamés par le
#: procès-verbal de réception, imprimés « À venir ».
CLES_TRANCHE_TARDIVES = ('reception_definitive', 'liberation_retenue')


def index_reception(tranches):
    """Index de la dernière tranche due à la réception des travaux : la
    dernière qui n'est pas un jalon tardif (toutes tardives : la dernière)."""
    dues = [i for i, t in enumerate(tranches)
            if t['key'] not in CLES_TRANCHE_TARDIVES]
    return dues[-1] if dues else len(tranches) - 1
