"""Les gardes électriques du pont devis (verdict bloquant, panneaux non raccordés) : elles refusent, n'écrivent rien.

Sorties de ``services/devis.py`` (mur de taille) ; ``devis`` est importé à l'appel, jamais au chargement."""


def _garde_electrique(calepinage, derogation, user, *, geste, couple_passe_outre=None):
    """ACAL170 — ``garde_publication`` traduite en refus du pont devis.

    Rejeu du 21/12 (ACAL2145) — ``couple_passe_outre`` : le couple que le Directeur vient de passer outre. Sans
    dérogation saisie, ses bloquants de chaîne (:data:`CODES_BLOQUANTS_DU_COUPLE`) sont couverts par ce passe-outre
    (une dérogation consignée, motif :data:`MOTIF_COUPLE_PASSE_OUTRE`) ; il ne reste au refus que les autres
    bloquants, nommés.

    Bloquant sans dérogation ⇒ 422 ``{detail, electrique{verdict,
    bloquants, derogation_possible}}`` (contrat
    ``calepinage_publication_electrique.json``) ; dérogation illisible ou
    sans motif ⇒ 400 nommant ``derogation_electrique``. N'écrit rien.
    """
    from .bloquants_en_mots import en_mots
    from .devis import (CODES_BLOQUANTS_DU_COUPLE, MOTIF_COUPLE_PASSE_OUTRE,
                        REFUS_APRES_PASSE_OUTRE, DevisRefuse)
    from .electrique import (
        CHAMP_DEROGATION_PUBLICATION, EntreeInvalide, PublicationBloquee,
        garde_publication,
    )

    try:
        return garde_publication(calepinage, derogation=derogation,
                                 user=user)
    except PublicationBloquee as refus:
        restants = list(refus.bloquants)
        detail = ("Le verdict électrique est bloquant : le devis n'est pas "
                  f"{geste}.")
        if couple_passe_outre is not None and derogation is None:
            restants = [b for b in restants if b.get('code') not in CODES_BLOQUANTS_DU_COUPLE]
            if not restants:
                return garde_publication(calepinage, user=user, derogation={
                    'motif': MOTIF_COUPLE_PASSE_OUTRE % couple_passe_outre})
            detail = REFUS_APRES_PASSE_OUTRE % geste
        raise DevisRefuse(detail, champ='electrique', statut=422, donnees={
            'detail': detail,
            'electrique': {'verdict': 'bloquant',
                           'bloquants': [en_mots(b) for b in restants],  # lot 42 : sans sigle
                           'derogation_possible': True},
        }) from None
    except EntreeInvalide as refus:
        raise DevisRefuse(str(refus), champ=(
            refus.champ or CHAMP_DEROGATION_PUBLICATION)) from None


def _refuser_panneaux_non_raccordes(calepinage):
    """P05-1 — un devis ne se chiffre pas sur des panneaux posés que rien ne raccorde : refus nommé, rien d'écrit.
    Aucune dérogation électrique ne le lève (la production ne les compte pas)."""
    from .. import selectors
    from .devis import DevisRefuse
    from .agregation_electrique import panneaux_non_raccordes, phrase_aucune_chaine

    nombre, poses = panneaux_non_raccordes(selectors.resultat_servi(calepinage))
    if nombre:
        raise DevisRefuse('%s : étape Électrique, Raccorder les panneaux.' % phrase_aucune_chaine(nombre, poses),
                          champ='affectation', statut=422)
