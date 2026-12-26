"""D-CHL5-47 — « Devis accepté » et « Reçu de l'acompte » du chantier, pour le
BUREAU seulement : ces deux PDF portent des prix, donc aucun lien sans compte ne
les nomme ni ne les ouvre (le client lit son devis dans son espace, avec
compte). Lu par ``GET chantiers/{id}/documents-vente/`` et ses deux fichiers
(``views/chantier_fiche.py``, contrat
``contract_samples/chantier_documents_vente.json``) et par la pastille
« Documents » de la fiche (``fil_chantier``).

Nouveau fichier car : ``suivi_client.py`` est la liste blanche du lien public ;
rien de ce qui porte un montant n'y a sa place."""
from .prochaine_action import voit_montants_vente
from .suivi_client import LIBELLE_DEVIS, _comptes_rendus, _etapes, _iso

LIBELLE_RECU = "Reçu de l'acompte"
URL_DOCUMENT = '/api/django/installations/chantiers/{pk}/documents-vente/{document}/'


def documents_de_la_vente(installation, user=None):
    """Les lignes ``{libelle, date, url}``, sans montant ni référence ; ``url``
    est ``None`` pour qui ne voit pas les montants de vente (annoncé, sans
    adresse). ``[]`` : chantier annulé, sans vente ou devis non accepté."""
    if installation.annule or not installation.devis_id:
        return []
    from apps.ventes.selectors_portail import documents_du_chantier
    vente = documents_du_chantier(installation.devis_id, installation.company)
    if vente is None:
        return []
    if vente['devis_id'] == installation.devis_id:
        date_devis = _etapes(installation)[1][0]['date']
    else:  # révision acceptée depuis
        date_devis = _iso(vente['date_acceptation'])
    lignes = [(LIBELLE_DEVIS, date_devis, 'devis-signe')]
    if vente['acompte_le']:
        lignes.append((LIBELLE_RECU, _iso(vente['acompte_le']), 'recu-acompte'))
    ouvert = voit_montants_vente(user)
    return [{'libelle': libelle, 'date': jour,
             'url': URL_DOCUMENT.format(pk=installation.pk, document=document) if ouvert else None}
            for libelle, jour, document in lignes]


def nombre_de_documents(installation):
    """Les documents que l'onglet du bureau liste en plus des pièces jointes :
    ceux de la vente et les comptes rendus partagés avec le client."""
    return len(documents_de_la_vente(installation)) + len(_comptes_rendus(installation))
