"""Ce que l'écran doit dire de l'identité du Client avant d'émettre un acte.

Module voisin de ``contenu.py`` : règles pures sur la fiche client déjà
chargée avec le chantier (aucune lecture en base, aucune écriture).
"""


def avertissements(client):
    """Client société dont la raison sociale reste « à confirmer » (la fiche
    vient d'une demande sans société : le nom de la personne en tient lieu) :
    la phrase nomme ce que l'acte imprimerait comme société."""
    if (getattr(client, 'type_client', '') != 'entreprise'
            or not getattr(client, 'raison_sociale_a_confirmer', False)):
        return []
    return ["La raison sociale du client est à confirmer : l'acte nommerait "
            f'« {client.nom} » comme société. Corrigez la fiche client avant '
            "d'émettre."]
