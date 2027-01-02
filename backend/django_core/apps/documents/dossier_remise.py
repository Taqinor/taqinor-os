"""DT-53 — composer le dossier de remise : la fiche de l'installation, puis les
documents déjà signés ou établis du chantier, chacun pouvant être écarté.

Aucun document n'est créé pour le dossier : un procès-verbal non signé ou une
attestation jamais établie n'y est pas proposé. Aucune pièce ne porte de prix.
"""
from . import builders

#: Parties de la fiche (première page), dans l'ordre où elles s'impriment.
PARTIES = {
    'garanties': 'Garanties des composants et prestations',
    'liste': 'Liste des pièces du dossier',
    'monitoring': 'Accès au suivi de production',
    'conseils': 'Conseils d’exploitation',
    'materiel': 'Matériel posé, avec ses numéros de série',
}


def _parties_presentes(chantier):
    lu = builders.parties_du_dossier(chantier)
    presentes = {
        'garanties': lu['composants'] or lu['prestations'], 'liste': lu['pack_remise'],
        'monitoring': lu['monitoring_acces'], 'conseils': lu['guidance'],
        'materiel': (builders._equipements_poses_fragment(chantier)
                     or builders._recette_pompage_fragment(chantier)),
    }
    return [(cle, libelle) for cle, libelle in PARTIES.items() if presentes[cle]]


def _documents_prets(chantier, avec_attestations):
    """``(clé, libellé, lecture)`` des documents du chantier prêts à remettre."""
    prets = []
    if chantier.signature_client:
        prets += [('pv_reception', 'PV de réception signé', lambda: builders.pv_reception_pour_client(chantier)),
                  ('bon_livraison', 'Bon de livraison signé', lambda: builders.bon_livraison_pour_client(chantier))]
    if not avec_attestations:
        return prets
    perimees = builders.attestations_a_reemettre(chantier)
    for genre, modele in builders.ATTESTATION_TYPES.items():
        # Jamais une attestation au nom d'un ancien client (D-CHL5-87).
        if genre not in perimees and builders.attestation_etablie(chantier, genre):
            prets.append((f'attestation_{genre}', modele['titre'],
                          lambda genre=genre: builders.attestation_pour_client(chantier, genre)))
    return prets


def pieces_du_dossier(chantier, avec_attestations):
    """Ce qu'on peut garder ou écarter : ``[{cle, libelle}]``."""
    return [{'cle': cle, 'libelle': libelle} for cle, libelle in [
        *_parties_presentes(chantier),
        *((cle, libelle) for cle, libelle, _lire in _documents_prets(chantier, avec_attestations))]]


def composer(chantier, gardees, avec_attestations):
    """Le PDF du dossier : la fiche puis, page à page, les documents gardés."""
    import fitz  # PyMuPDF

    fiche = builders.generate_dossier_remise(chantier, sans=set(PARTIES) - set(gardees))
    with fitz.open(stream=fiche, filetype='pdf') as dossier:
        for cle, _libelle, lire in _documents_prets(chantier, avec_attestations):
            if cle in gardees:
                with fitz.open(stream=lire(), filetype='pdf') as piece:
                    dossier.insert_pdf(piece)
        return dossier.tobytes()
