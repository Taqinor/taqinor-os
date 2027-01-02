"""Ce qu'une page publique de la GED dit AVANT le fichier : qui, quoi, jusqu'à quand.

Tout est lu DEPUIS le lien (jamais depuis la requête) ; rien n'est compté ni
servi ici : lire ces lignes n'use pas un téléchargement.
"""
from apps.parametres.selectors import company_identity, nom_intervenant
from apps.records.storage import regles_de_fichier

from . import selectors
from .langue_client import langue_du_lien
from .partage_plusieurs import documents_du_partage


def de_qui(lien):
    societe = company_identity(lien.company)
    return {
        'societe': societe['nom'] or lien.company.nom,
        'telephone': societe['telephone'],
        'envoye_par': nom_intervenant(lien.created_by, lien.company),
        'expires_at': lien.expires_at,
        'langue': langue_du_lien(lien),
    }


def infos_partage(partage):
    """DT-16 — le nom du document, et la langue de la personne (D-PP-34), restent
    cachés tant qu'un mot de passe les garde."""
    protege = partage.has_password
    documents = documents_du_partage(partage)
    lisibles = [] if protege else [
        {'id': d.pk, 'nom': d.nom, 'mime': (v.mime or '') if (v := selectors.latest_version(d)) else ''}
        for d in documents]
    return {
        **de_qui(partage),
        **({'langue': ''} if protege else {}),
        'mot_de_passe_requis': protege,
        'document_nom': '' if protege else partage.document.nom,
        'mime': lisibles[0]['mime'] if lisibles else '',
        'nombre': len(documents),
        'documents': lisibles,
    }


def infos_depot(depot):
    """DT-19 — la taille annoncée tient compte de ce que le lien accepte encore."""
    regles = regles_de_fichier()
    if depot.quota_octets is not None:
        reste = max(0, depot.quota_octets - depot.octets_deposes)
        regles['taille_max_octets'] = min(regles['taille_max_octets'], reste)
    return {
        **de_qui(depot),
        **regles,
        'message': depot.message,
        'quota_fichiers_restant': (
            None if depot.quota_fichiers is None
            else max(0, depot.quota_fichiers - depot.depots_effectues)),
    }
