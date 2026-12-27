"""D-CHL5-94 — ce qui suit quand le client d'un chantier est corrigé.

Lecture seule, montrée AVANT le geste. L'écriture reste le PATCH de la fiche
(``InstallationViewSet.perform_update``), qui déplace les partages et marque
ce qui est à réémettre : rien n'est décidé ici, on lit les mêmes règles
(D-CHL5-87) — ``documents_remis_au_client`` pour le portail,
``identite_client.autre_client`` pour les actes, la trace du client pour les
attestations.
"""
from .nom_client import nom_affiche_client
from .serializers_gel_cloture import documents_remis_au_client


def _actes_au_nom_d_un_autre(chantier, nouveau):
    """``(à réémettre, signés)`` : les actes en vigueur qui se liront au nom
    d'un autre client une fois ``nouveau`` posé. Le client n'est posé que sur
    l'instance, le temps de poser la question à la règle, puis rendu."""
    from apps.documents.contrats import identite_client, types as T
    emis, signes = [], []
    ancien = chantier.client
    chantier.client = nouveau
    try:
        for acte in chantier.actes_contractuels.filter(statut__in=(T.EMIS, T.SIGNE)).order_by('pk'):
            acte.chantier = chantier
            if identite_client.autre_client(acte):
                nom = ' '.join(filter(None, (T.TITRES[acte.type], acte.reference)))
                (emis if acte.statut == T.EMIS else signes).append(nom)
    finally:
        chantier.client = ancien
    return emis, signes


def _attestations_a_refaire(chantier, nouveau):
    """Les attestations établies au nom d'un autre que ``nouveau``. Sans trace
    du client, elle l'a été au nom de celui que le chantier quitte."""
    from apps.documents import builders
    from apps.ged.selectors import documents_par_source
    titres = []
    for cle, cfg in builders.ATTESTATION_TYPES.items():
        documents = documents_par_source(
            chantier.company, source_type=f'{builders.SOURCE_ATTESTATION}.{cle}',
            source_id=chantier.pk)
        if not documents:
            continue
        note = (documents[0].custom_data or {}).get(
            builders.CLIENT_DU_GEL_KEY, chantier.client_id)
        if note is not None and note != nouveau.pk:
            titres.append(cfg['titre'])
    return titres


def ce_qui_suit(chantier, nouveau):
    """Le contenu du dialogue (contrat ``chantier_changement_client.json``).
    Le client déjà en place ne fait rien suivre : listes vides."""
    documents, emis, signes, attestations = [], [], [], []
    if nouveau.pk != chantier.client_id:
        documents = documents_remis_au_client(chantier, chantier.client)
        emis, signes = _actes_au_nom_d_un_autre(chantier, nouveau)
        attestations = _attestations_a_refaire(chantier, nouveau)
    ancien = chantier.client
    return {
        'client_actuel': (nom_affiche_client(ancien.prenom, ancien.nom) or None) if ancien else None,
        'client_nouveau': nom_affiche_client(nouveau.prenom, nouveau.nom),
        'documents_deplaces': documents,
        'a_reemettre': emis + attestations,
        'signes_inchanges': signes,
    }
