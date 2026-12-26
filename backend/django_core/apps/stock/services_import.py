"""Créer l'article d'une ligne d'import, ou reprendre celui qu'une annulation
d'import avait archivé (ASTK297). Point d'entrée de l'application d'import.

Un article archivé à la main est un choix : il n'est jamais repris ici.
"""
from django.db import models

#: Ce qu'un fichier d'articles porte ; une colonne absente redonne la valeur d'un article neuf.
CHAMPS_DU_FICHIER = ('nom', 'marque', 'description', 'prix_vente')


def article_annule(company, valeurs):
    """L'article de cette ligne, si une annulation d'import l'a archivé et que
    personne ne l'a touché depuis (sa version n'a pas bougé)."""
    from .models import Produit
    from .models_gestes import ArticleImporte
    archives = Produit.objects.filter(company=company, is_archived=True)
    if valeurs.get('sku'):
        archives = archives.filter(sku=valeurs['sku'])
    else:
        archives = archives.filter(models.Q(sku__isnull=True) | models.Q(sku=''), nom=valeurs['nom'])
    return archives.filter(models.Exists(ArticleImporte.objects.filter(
        company=company, produit=models.OuterRef('pk'), version_archivee=models.OuterRef('lock_version'),
    ))).order_by('-pk').first()


def creer_ou_reprendre(company, valeurs):
    """L'article de la ligne, actif et à zéro ; son stock vient ensuite par un mouvement."""
    from .models import Produit
    article = article_annule(company, valeurs)
    if article is None:
        return Produit.objects.create(company=company, quantite_stock=0, **valeurs)
    article = Produit.objects.select_for_update(of=('self',)).get(pk=article.pk)
    for champ in CHAMPS_DU_FICHIER:
        setattr(article, champ, valeurs.get(champ, Produit._meta.get_field(champ).get_default()))
    if 'prix_achat' in valeurs:  # absent : pas le droit de le voir, on n'efface rien en silence
        article.prix_achat = valeurs['prix_achat']
    article.is_archived = False
    article.repris_par_import = True
    article.save()
    return article
