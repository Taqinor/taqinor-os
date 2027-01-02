"""LECTURE SEULE : ce que la conversion des cibles de CA (L5F958) changera.

À lancer AVANT le merge, sur le serveur, dans le dossier du dépôt :

    docker compose exec -T django_core python manage.py shell \
        < docs/audits/l5-reporting/patchs/compter_cibles_ca.py

N'écrit rien (la transaction est ouverte en lecture seule) et n'affiche que des
totaux par société : ni nom de personne, ni cible d'une personne.
"""
from decimal import ROUND_HALF_UP, Decimal

from django.db import connection, transaction

from apps.crm.models import Defi, ObjectifCommercial
from apps.parametres.models import CompanyProfile

with transaction.atomic():
    with connection.cursor() as curseur:
        curseur.execute('SET TRANSACTION READ ONLY')
    defaut = CompanyProfile._meta.get_field('tva_standard').get_default()
    colonnes = {c.name for c in ObjectifCommercial._meta.get_fields()}
    print('Cibles de CA signé, TTC aujourd\'hui, HT après conversion')
    total = 0
    for titre, lignes in (
            ('objectifs', ObjectifCommercial.objects.filter(metric='ca_signe')
             .values_list('company_id', 'cible')),
            ('défis', Defi.objects.filter(metrique='ca_signe', cible_equipe__isnull=False)
             .values_list('company_id', 'cible_equipe'))):
        if 'base_saisie' in colonnes:  # déjà migré : seules les lignes restées TTC
            lignes = lignes.filter(base_saisie='TTC')
        par_societe = {}
        for societe, cible in lignes:
            par_societe.setdefault(societe, []).append(cible)
        for societe in sorted(par_societe, key=lambda i: i or 0):
            cibles = par_societe[societe]
            taux = (CompanyProfile.objects.filter(company_id=societe).order_by('pk')
                    .values_list('tva_standard', flat=True).first()
                    if societe is not None else None)
            taux = Decimal(str(defaut if taux is None else taux))
            apres = sum((c * 100 / (100 + taux)).quantize(Decimal('0.01'), ROUND_HALF_UP)
                        for c in cibles)
            print(f'société {societe} | {titre} : {len(cibles)} | TVA {taux} % | '
                  f'avant {sum(cibles)} TTC | après {apres} HT')
            total += len(cibles)
    print(f'Total : {total} cible(s) à convertir')
