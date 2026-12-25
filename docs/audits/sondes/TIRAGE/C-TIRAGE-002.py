"""Tirage « 72 devis avec et sans bordereau » : devis commerciaux et industriels de 20 à 500 kWc, graine fixe.

Chaque devis automatique est lu, puis on y ajoute le bordereau électrique, deux fois.
`empreinte` résume tous les résultats : deux arbres de même empreinte calculent la même chose.
"""
SONDE = {
    'constat': 'C-TIRAGE-002',
    'sha': '235d6c3b2',
    'attendu': 'ecarts = [] : ajouter le bordereau ne baisse jamais le total, ne facture jamais deux fois un '
               'produit déjà vendu, et le refaire ne change rien',
}
NOMBRE, GRAINE, VILLES = 72, 90210, ('Casablanca', 'Ifrane', 'Marrakech', 'Tanger')
PUISSANCES = ((20, 25, 50, 100, 150), (50,), (100,), (150,), (20, 50), (25, 100), (50, 150), (100, 150), (25,))


def _lignes(devis):
    return [(ligne.produit_id, ligne.designation, ligne.quantite, ligne.prix_unitaire)
            for ligne in devis.lignes.order_by('ordre', 'pk')]


def sonde(ctx):
    import collections
    import hashlib
    import io
    import json
    import os
    import random
    import re
    from decimal import Decimal
    from unittest import mock

    from django.contrib.auth import get_user_model
    from django.core.management import call_command

    from apps.crm.models import Lead
    from apps.parametres.models import CompanyProfile
    from apps.stock.models import Produit
    from apps.ventes import tarif_ci
    from apps.ventes.domain import etude_ci
    from apps.ventes.domain.bordereau import ajouter_lignes_boq_electrique
    from apps.ventes.services import AutoDevisError, build_devis_auto
    from apps.ventes.tests import test_ciq120_devis_auto_ci as ci
    from authentication.models import Company

    nombre = int(os.environ.get('TIRAGE_NOMBRE', NOMBRE))  # un essai court : TIRAGE_NOMBRE=4
    societe = Company.objects.create(nom='tirage-ci', slug='tirage-ci')
    call_command('seed_catalogue', company_slug='tirage-ci', verbosity=0, stdout=io.StringIO())
    for rang, produit in enumerate(Produit.objects.filter(company=societe).order_by('sku')):
        if not produit.prix_vente and produit.role_ci not in ci.FORFAITS_TEST:  # prix de test, inventé
            Produit.objects.filter(pk=produit.pk).update(prix_vente=Decimal(300 + 7 * rang))
    CompanyProfile.objects.update_or_create(company=societe, defaults={'forfaits_ci': {
        cle: {'fixe_ht': '500', 'par_kwc_ht': '50', 'source': 'test'} for cle in ci.FORFAITS_TEST}})
    auteur = get_user_model().objects.create_user(username='tirage-ci', password='x', role_legacy='responsable',
                                                  company=societe)
    onduleurs = {}
    for produit in Produit.objects.filter(company=societe, sku__startswith='OND-R-HUA-', sku__endswith='T'):
        onduleurs[int(re.search(r'(\d+)kW', produit.nom).group(1))] = produit.pk

    tirage, ecarts, bilan, tout = random.Random(GRAINE), [], collections.Counter(), []
    with mock.patch.object(etude_ci, 'lire_production', side_effect=ci._production_casablanca), \
            mock.patch.object(tarif_ci, 'tarif_applicable', side_effect=ci._tarif_grille), \
            mock.patch('urllib.request.urlopen', side_effect=OSError('hors réseau')):
        for rang in range(nombre):
            kwc = round(tirage.uniform(20, 500), 1)
            permis = tirage.choice(PUISSANCES)
            for puissance, pk in onduleurs.items():
                Produit.objects.filter(pk=pk).update(is_archived=puissance not in permis)
            fiche = dict(type_installation='industriel', ville=tirage.choice(VILLES), raccordement='triphase',
                         tension_raccordement=tirage.choice(['bt', 'mt']), type_toiture='bac_acier',
                         taille_souhaitee_kwc=Decimal(str(kwc)), conso_mensuelle_kwh=Decimal(int(kwc * 150)),
                         jours_ouverture=[1, 2, 3, 4, 5, 6], heure_debut=7, heure_fin=19)
            if rang % 4 == 3:
                fiche.update(type_installation='commercial', categorie_commerciale='boulangerie', heure_fin=21,
                             jours_ouverture=list(range(1, 8)), batterie_souhaitee='avec')
            nom = f'devis {rang} ({kwc} kWc, onduleurs {permis})'
            lead = Lead.objects.create(company=societe, nom=f'Tirage {rang}', **fiche)
            try:
                devis = build_devis_auto(lead=lead, user=auteur, company=societe)
            except AutoDevisError as refus:
                bilan[f'refusé : {str(refus)[:90]}'] += 1
                tout.append(str(refus))
                continue
            devis.refresh_from_db()
            avant, total_avant = _lignes(devis), devis.total_ht
            vendus = {pk for pk, _, _, prix in avant if pk and prix}
            ajouter_lignes_boq_electrique(devis)
            devis.refresh_from_db()
            apres, total_apres = _lignes(devis), devis.total_ht
            tout.append([avant, total_avant, apres, total_apres])
            if total_apres < total_avant:
                ecarts.append(f'{nom} : le total baisse de {total_avant - total_apres}')
            doubles = [(d, str(q), str(p)) for pk, d, q, p in apres
                       if (pk, d, q, p) not in avant and pk in vendus and p
                       and sum(x[0] == pk for x in apres) > sum(x[0] == pk for x in avant)]
            if doubles:
                ecarts.append(f'{nom} : facturé deux fois : {doubles[:2]}')
            ajouter_lignes_boq_electrique(devis)
            devis.refresh_from_db()
            if _lignes(devis) != apres:
                ecarts.append(f'{nom} : ajouter le bordereau une deuxième fois change le devis')
            bilan['devis lus'] += 1
            bilan['lignes ajoutées'] += len(set(apres) - set(avant))
    if bilan['devis lus'] < nombre / 2:
        ecarts.append(f"tirage creux : {bilan['devis lus']} devis lus sur {nombre}, la sonde ne prouve rien")
    empreinte = hashlib.sha256(json.dumps(tout, sort_keys=True, default=str).encode()).hexdigest()[:16]
    return {'repro': not ecarts, 'bilan': dict(bilan), 'empreinte': empreinte, 'nombre_ecarts': len(ecarts),
            'ecarts': ecarts[:12]}
