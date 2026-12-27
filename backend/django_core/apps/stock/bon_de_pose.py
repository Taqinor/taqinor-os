"""Le bon de pose : un PDF par chantier et par jour, tiré du journal, sans aucun prix.

Mêmes lignes et même portée que ``Mouvements`` (``selectors_journal``) ; les
poses annulées n'y sont pas. Rien n'est stocké.
"""
from rest_framework.exceptions import NotFound

from apps.ventes.utils.pdf import _company_context, _html_to_pdf, _render_html
from core.texte_libre import pour_document

from . import selectors_journal


def _chantier_lu(user, pk):
    """Le chantier, s'il est de la société et que le compte le lit."""
    chantiers = selectors_journal.chantiers_lus_si_borne(user)
    if chantiers is None:
        chantiers = selectors_journal.chantiers_de_la_societe(user.company)
    if not chantiers.filter(pk=pk).exists():
        raise NotFound('Chantier introuvable.')


def poses_du_jour(user, installation, jour):
    """Les lignes de pose non annulées, TOUTES (le journal n'est pas paginé ici),
    de la plus ancienne à la plus récente."""
    _chantier_lu(user, installation)
    lignes = selectors_journal.journal(user, {
        'genre': ('pose',), 'installation': installation, 'date_min': jour, 'date_max': jour})
    servies = selectors_journal.lignes_du_journal(user.company, list(lignes))
    poses = [ligne for ligne in reversed(servies) if not ligne['annulee_par']]
    if not poses:
        raise NotFound('Aucune pose enregistrée ce jour-là pour ce chantier.')
    return poses


def _ajouter(liste, valeur):
    if valeur and valeur not in liste:
        liste.append(valeur)


def articles_poses(poses):
    """Une ligne par fiche article : quantités cumulées, numéros et lieux réunis."""
    articles = {}
    for pose in poses:
        for article in pose['articles']:
            cumul = articles.setdefault(article['produit_id'], {
                # Jamais un montant, même écrit dans le nom de la fiche.
                'designation': pour_document(article['nom']) or '—', 'unite': article['unite'],
                'quantite': 0, 'numeros': [], 'lieux': []})
            cumul['quantite'] -= article['quantite']  # le journal sert une pose en négatif
            for numero in article['numeros_serie']:
                _ajouter(cumul['numeros'], numero)
            _ajouter(cumul['lieux'], (pose['de'] or {}).get('nom'))
    return list(articles.values())


def bon_de_pose_pdf(user, installation, jour):
    """``(octets, référence du chantier)`` ; 404 en clair s'il n'y a rien à dire."""
    poses = poses_du_jour(user, installation, jour.isoformat())
    chantier = next(p['installation'] for p in poses if p['installation'])
    personnes = []
    for pose in poses:
        _ajouter(personnes, (pose['par'] or {}).get('nom'))
    context = _company_context(company=user.company)
    context.update({
        'chantier': chantier, 'jour': jour, 'personnes': personnes, 'articles': articles_poses(poses)})
    return _html_to_pdf(_render_html('bon_de_pose.html', context)), chantier['reference']
