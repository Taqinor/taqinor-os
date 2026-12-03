"""D-ACAL-169 (rejeu 2, F-B) — pourquoi aucune chaîne n'est formée quand RIEN n'est posé.

Le noyau rend « aucun module posé : il n'y a rien à chaîner » sans résultat ; l'évaluation électrique taisait cette
alerte (aucun résultat ⇒ aucune alerte) et l'étape Électrique retombait sur un repli qui accusait le module et
l'onduleur. La raison est servie ici, avec le geste qui en sort. Aucun chiffre.
"""

__all__ = ['MOTIF_RIEN_A_RACCORDER', 'alertes_sans_chaine']

MOTIF_RIEN_A_RACCORDER = (
    "Aucun panneau posé sur ce calepinage : il n'y a rien à raccorder. Posez les panneaux à l'étape Panneaux et "
    "enregistrez le calepinage, puis relancez « Raccorder automatiquement ».")


def alertes_sans_chaine(conception):
    """Les alertes d'une conception SANS résultat : la phrase ci-dessus quand aucun pan n'est posé, sinon rien
    (fiche incomplète : les manquantes parlent ; micro-onduleurs seuls : leur propre verdict)."""
    if conception.fiche_incomplete or conception.resultat is not None or conception.pans:
        return ()
    return (MOTIF_RIEN_A_RACCORDER,) if conception.alertes else ()
