"""Tirage « taille libre puis imposée » : 60 fiches résidentielles, graine fixe.

Pour chaque fiche : le moteur choisit la taille, puis on lui impose CETTE taille, puis moins, puis plus.
`empreinte` résume tous les résultats : deux arbres de même empreinte calculent la même chose.
"""
SONDE = {
    'constat': 'C-TIRAGE-001',
    'sha': '235d6c3b2',
    'attendu': 'ecarts = [] : imposer la taille que le moteur a choisie rend le même devis, et toute taille '
               'imposée est tenue ou refusée avec un motif',
}
NOMBRE, GRAINE, VILLES = 60, 7, ('Casablanca', 'Marrakech', 'Agadir', 'Tanger', 'Fès', 'Oujda', 'Rabat')


def _val(objet, cle):
    return objet.get(cle) if isinstance(objet, dict) else getattr(objet, cle, None)


def _lire(resultat):
    valeurs = {option: {cle: (v or {}).get('valeur') for cle, v in (cles or {}).items() if isinstance(v, dict)}
               for option, cles in (resultat.valeurs or {}).items()}
    lignes = [[str(_val(ligne, 'designation')), str(_val(ligne, 'quantite')),
               str(_val(ligne, 'prix_unit_ht') or _val(ligne, 'prix_unitaire'))] for ligne in resultat.lignes or []]
    return {'etat': resultat.etat, 'refus': str(resultat.refus or ''), 'valeurs': valeurs, 'lignes': lignes}


def _tailles(lu):
    """{option: nombre de panneaux} : « sans » et « avec » batterie peuvent choisir des tailles différentes."""
    return {option: v['nb_panneaux'] for option, v in lu['valeurs'].items() if v.get('nb_panneaux')}


def sonde(ctx):
    import collections
    import hashlib
    import json
    import os
    import random
    from decimal import Decimal

    from apps.crm.models import Lead
    from apps.stock.models import Produit
    from apps.ventes.tests.test_conception_lead import MoteurUniqueTests

    fiches = int(os.environ.get('TIRAGE_NOMBRE', NOMBRE))  # un essai court : TIRAGE_NOMBRE=4
    cas = MoteurUniqueTests()
    cas.setUp()
    tirage, ecarts, motifs, tout = random.Random(GRAINE), [], collections.Counter(), []
    try:
        company, _ = cas._residentiel(facture_hiver=Decimal('900'))
        panneau = Produit.objects.get(company=company, nom='Panneau Jinko 550W').pk
        for rang in range(fiches):
            fiche = dict(ville=VILLES[rang % len(VILLES)], facture_hiver=Decimal(tirage.randrange(400, 6000, 50)),
                         occupation_jour=tirage.choice([None, 'present', 'absent', 'partielle']),
                         batterie_souhaitee=tirage.choice(['', 'avec', 'sans']))
            if tirage.random() < .3:
                fiche['surface_toiture_m2'] = Decimal(tirage.choice([30, 50, 80]))
            lead = Lead.objects.create(company=company, nom=f'Tirage {rang}', **fiche)
            libre = _lire(cas._calculer(company, lead))
            tout.append(libre)
            tailles = _tailles(libre)
            nombre = max(tailles.values(), default=None)
            if not nombre:
                motifs[f"libre sans taille : {libre['etat']}"] += 1
                if not libre['refus']:
                    ecarts.append(f'fiche {rang} : ni taille ni motif')
                continue
            for impose in (nombre, max(4, nombre - 5), nombre + 8):
                lu = _lire(cas._calculer(company, lead, imposes={'nb_panneaux': impose,
                                                                 'panneau_produit_id': panneau}))
                tout.append(lu)
                obtenu = set(_tailles(lu).values())
                if obtenu != {impose} and not lu['refus']:
                    ecarts.append(f'fiche {rang} : {impose} panneaux imposés, {sorted(obtenu)} rendus sans motif')
                elif impose == nombre and set(tailles.values()) != {nombre}:
                    motifs['non comparée : une taille par option'] += 1
                elif impose == nombre and lu['lignes'] != libre['lignes']:
                    plus = [a[:2] for a in lu['lignes'] if a not in libre['lignes']]
                    moins = [a[:2] for a in libre['lignes'] if a not in lu['lignes']]
                    ecarts.append(f'fiche {rang} : même taille ({tailles}), en plus {plus}, en moins {moins}')
                else:
                    motifs['tenue' if obtenu == {impose} else 'refusée avec motif'] += 1
    finally:
        cas.doCleanups()
    if motifs['tenue'] < fiches:
        ecarts.append(f"tirage creux : {motifs['tenue']} tailles tenues pour {fiches} fiches, la sonde ne prouve rien")
    empreinte = hashlib.sha256(json.dumps(tout, sort_keys=True, default=str).encode()).hexdigest()[:16]
    return {'repro': not ecarts, 'fiches': fiches, 'bilan': dict(motifs), 'empreinte': empreinte,
            'nombre_ecarts': len(ecarts), 'ecarts': ecarts[:12]}
