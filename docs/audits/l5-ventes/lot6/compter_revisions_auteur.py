"""LECTURE SEULE : combien de devis révisés portent un autre auteur que la
version qu'ils remplacent (ADEV624), et pour quels montants.

À lancer sur le serveur, dans le dossier du dépôt, avant toute correction :

    docker compose exec -T django_core python manage.py shell \
        < docs/audits/l5-ventes/lot6/compter_revisions_auteur.py

N'écrit rien (la transaction est ouverte en lecture seule) et n'affiche que des
totaux par société : ni personne, ni client, ni numéro de devis.

- « auteur différent » : l'auteur du devis n'est pas celui de la version qu'il
  remplace directement (lien de révision ``superseded_by``, jamais les variantes) ;
- « premier auteur différent » : l'auteur n'est pas celui de la PREMIÈRE version
  de la chaîne. C'est ce qu'une correction rendrait : une troisième version,
  refaite par le même réviseur que la deuxième, ne compte qu'ici ;
- « vente en vigueur » : le devis accepté qui fait foi aujourd'hui.
Montant : total TTC du devis, remise comprise, option retenue, comme dans la liste.
"""
from decimal import Decimal

from django.db import connection, transaction

from apps.ventes.models import Devis
from apps.ventes.selectors import devis_signes_en_vigueur

with transaction.atomic():
    with connection.cursor() as curseur:
        curseur.execute('SET TRANSACTION READ ONLY')
    remplace, auteur, societe_de = {}, {}, {}
    for pk, suivant, cree_par, societe in Devis.objects.values_list(
            'pk', 'superseded_by_id', 'created_by_id', 'company_id'):
        auteur[pk], societe_de[pk] = cree_par, societe
        if suivant:
            remplace.setdefault(suivant, []).append(pk)
    # Deux versions pour une remplaçante n'arrivent pas par « Réviser » : la plus récente compte.
    precedent = {n: max(a) for n, a in remplace.items()
                 if societe_de.get(n) == societe_de[max(a)]}

    def premier(pk):
        vus = {pk}
        while pk in precedent and precedent[pk] not in vus:
            pk = precedent[pk]
            vus.add(pk)
        return pk

    direct = [n for n, a in precedent.items()
              if None not in (auteur[n], auteur[a]) and auteur[n] != auteur[a]]
    origine = [n for n in precedent
               if None not in (auteur[n], auteur[premier(n)]) and auteur[n] != auteur[premier(n)]]
    sans_auteur = [n for n, a in precedent.items() if None in (auteur[n], auteur[a])]
    en_vigueur = set(devis_signes_en_vigueur().values_list('pk', flat=True))
    montants = {d.pk: Decimal(d.total_ttc or 0)
                for d in Devis.objects.filter(pk__in=set(direct) | set(origine))}

    print('Devis révisés dont l\'auteur a changé (lecture seule, rien n\'est modifié)')
    for societe in sorted({societe_de[n] for n in precedent}, key=lambda i: i or 0):
        print(f'société {societe} | devis nés d\'une révision : '
              f'{sum(1 for n in precedent if societe_de[n] == societe)}')
        for titre, liste in (('auteur différent', direct),
                             ('premier auteur différent', origine)):
            ici = [n for n in liste if societe_de[n] == societe]
            ventes = [n for n in ici if n in en_vigueur]
            print(f'société {societe} | {titre} : {len(ici)} devis, '
                  f'{sum((montants[n] for n in ici), Decimal(0)):.2f} TTC | '
                  f'dont ventes en vigueur : {len(ventes)}, '
                  f'{sum((montants[n] for n in ventes), Decimal(0)):.2f} TTC')
        inconnus = sum(1 for n in sans_auteur if societe_de[n] == societe)
        if inconnus:
            print(f'société {societe} | auteur inconnu d\'un côté, non comparable : {inconnus}')
    print(f'Total : {len(direct)} devis à auteur différent, {len(origine)} à premier auteur différent')
