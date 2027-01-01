"""ASTK354 — aucune lecture des Chantiers ne nomme à un technicien le chantier
d'un collègue.

La sonde remplit TOUTES les tables du module, rattachées à un chantier qu'il ne
lit pas, puis lit toutes les routes GET : une table ou une route neuve est
couverte sans rien ajouter ici.
"""
import datetime
import itertools
import json
import re
import uuid
from decimal import Decimal

from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import DatabaseError, transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.installations.models import (
    Colis, ConsommationLigne, Installation, Intervention, Livraison, MaterielConsommation, OrdreAssemblage)
from apps.roles.models import Role
from apps.roles.permissions_registre import CANONICAL_SYSTEM_ROLES
from apps.stock.models import EmplacementStock, Produit
from authentication.models import Company

BASE = '/api/django/installations'
NOM, REF, VILLE, PK = 'Zqxnom', 'CHT-ZQX-0001', 'Zqxville', 987654


class ChantierDUnAutreTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Chantiers', slug='chantier-autre')
        self.technicien, self.collegue, self.directeur = (
            self._compte('hamza', 'Technicien'), self._compte('karim', 'Technicien'), self._compte('dir', 'Directeur'))
        soc = {'company': self.company}
        jour = timezone.localdate()
        client = Client.objects.create(nom=NOM, prenom='Ali', **soc)
        self.chantier = Installation.objects.create(
            pk=PK, reference=REF, client=client, site_ville=VILLE, technicien_responsable=self.collegue, **soc)
        van = EmplacementStock.objects.create(nom='Camionnette', **soc)
        intervention = Intervention.objects.create(
            installation=self.chantier, technicien=self.collegue, date_prevue=jour, camionnette=van, **soc)
        produit = Produit.objects.create(nom='Rail', sku='RAIL', prix_vente=1, prix_achat=1, **soc)
        consommation = MaterielConsommation.objects.create(intervention=intervention, valide=True, **soc)
        ConsommationLigne.objects.create(
            consommation=consommation, produit=produit, designation='Rail',
            quantite_prevue=1, quantite_utilisee=9, **soc)
        self.faits = {type(o): o for o in (
            self.company, client, self.chantier, van, intervention, produit, consommation, self.collegue)}
        self.compteur = itertools.count(1)
        for modele in apps.get_app_config('installations').get_models():
            self._remplir(modele)

    def _compte(self, nom, role):
        fiche, _ = Role.objects.get_or_create(
            company=self.company, nom=role, est_systeme=True,
            defaults={'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[role])})
        return get_user_model().objects.create_user(f'{nom}-autre', password='x', company=self.company, role=fiche)

    def _valeur(self, champ):
        if champ.choices:
            return champ.choices[0][0]
        genre, n = champ.get_internal_type(), next(self.compteur)
        if genre in ('CharField', 'TextField', 'SlugField'):
            return f'v{n}'[:champ.max_length or 20]
        return {'DateField': timezone.localdate(), 'DateTimeField': timezone.now(), 'TimeField': datetime.time(8),
                'DecimalField': Decimal('1'), 'FloatField': 1.0, 'BooleanField': True, 'JSONField': [],
                'UUIDField': uuid.uuid4(), 'EmailField': f'z{n}@example.invalid'}.get(
                    genre, (n if champ.unique else 1) if 'Integer' in genre else None)

    def _remplir(self, modele, pile=()):
        """Une ligne de ``modele``, reliée au chantier du collègue par tous ses liens."""
        if modele in self.faits:
            return self.faits[modele]
        valeurs = {}
        for champ in modele._meta.concrete_fields:
            if champ.primary_key or getattr(champ, 'auto_now', False) or getattr(champ, 'auto_now_add', False):
                continue
            if champ.is_relation:
                lie = champ.remote_field.model
                if lie not in self.faits and (lie in pile or lie is modele or (champ.null and len(pile) > 1)):
                    continue
                if lie in self.faits or not champ.null or lie._meta.app_label in ('installations', 'stock'):
                    valeurs[champ.name] = self._remplir(lie, (*pile, modele))
            elif not champ.has_default():
                valeurs[champ.name] = self._valeur(champ)
        try:
            with transaction.atomic():
                self.faits[modele] = modele.objects.create(**valeurs)
        except (DatabaseError, ValueError, ValidationError):
            return None  # une règle propre à cette table : les tables sûres sont exigées plus bas
        return self.faits[modele]

    def _routes(self):
        from apps.installations import urls

        def aller(motifs, avant=''):
            for motif in motifs:
                chemin = avant + str(motif.pattern)
                if hasattr(motif, 'url_patterns'):
                    yield from aller(motif.url_patterns, chemin)
                elif 'format' not in chemin:
                    yield re.sub(r'\(\?P<\w+>[^)]*\)|<[^>]+>', '{}', chemin).translate({ord(c): None for c in '^$\\'})
        return sorted({route.removesuffix('Z') for route in aller(urls.urlpatterns)})

    def _lire(self, compte):
        api = APIClient()
        api.force_authenticate(compte)
        jour = timezone.localdate().isoformat()
        requetes = ('', f'?jour={jour}&debut={jour}&fin={jour}&date={jour}', f'?installation={PK}&chantier={PK}')
        lues, ids = {}, {}
        for route in self._routes():
            famille = route.split('/')[0]
            essais = ([route.replace('{}', str(pk), 1).replace('{}', '1') for pk in ids.get(famille, [PK])[:3]]
                      if '{}' in route else [route + q for q in requetes])
            for essai in essais:
                reponse = api.get(f'{BASE}/{essai}')
                self.assertLess(reponse.status_code, 500, essai)
                if reponse.status_code != 200 or reponse.streaming:
                    continue
                lues[essai] = reponse.content.decode('utf-8', 'ignore')
                donnees = getattr(reponse, 'data', None)
                if essai == f'{famille}/' and isinstance(donnees, dict):
                    ids[famille] = [li['id'] for li in donnees.get('results', ()) if 'id' in li]
        return lues

    def _nomment(self, lues):
        return {re.sub(r'\d+|\?.*', '', essai) for essai, texte in lues.items()
                if any(mot in texte for mot in (NOM, REF, VILLE)) or re.search(rf'\b{PK}\b', texte)}

    def test_aucune_route_ne_le_nomme_a_un_technicien_non_affecte(self):
        lues = self._lire(self.technicien)
        self.assertEqual(self._nomment(lues), set())
        revue = json.loads(lues['interventions/overage-review/'])['interventions']
        self.assertEqual([ligne['chantier'] for ligne in revue], [None])
        jour = timezone.localdate().isoformat()
        plan = json.loads(lues[f'interventions/planning-camionnettes/?jour={jour}&debut={jour}&fin={jour}&date={jour}'])
        [prevue] = plan['camionnettes'][0]['interventions']
        self.assertEqual((prevue['chantier_id'], prevue['chantier_reference']), (None, None))
        self.assertEqual(plan['totaux']['nb_interventions'], 1)  # la charge reste comptée

    def test_un_fichier_d_un_autre_chantier_ne_se_donne_pas(self):
        """Un PDF ne se lit pas dans la sonde : bon de livraison, étiquettes."""
        lies = [self.faits[modele] for modele in (Livraison, Colis, OrdreAssemblage)]
        chemins = [f'{BASE}/{famille}/{objet.pk}/{fichier}/' for (famille, fichier), objet in zip((
            ('livraisons', 'bon-livraison'), ('colis', 'etiquette'), ('ordres-assemblage', 'etiquette')), lies)]
        for compte, attendu in ((self.technicien, 404), (self.collegue, 200), (self.directeur, 200)):
            compte.role_legacy = 'responsable'  # la garde du bon de livraison
            api = APIClient()
            api.force_authenticate(compte)
            self.assertEqual([api.get(chemin).status_code for chemin in chemins], [attendu] * 3, compte.username)

    def test_le_technicien_affecte_et_le_directeur_le_lisent_encore(self):
        for compte in (self.collegue, self.directeur):
            self.assertLessEqual({
                'chantiers/', 'interventions/overage-review/', 'interventions/planning-camionnettes/', 'livraisons/',
                'pick-lists/', 'retours-materiel/', 'recettes-commissioning/', 'recurrences-intervention/',
                'ordres-assemblage/', 'programme-chantiers/', 'tournee-livraison/', 'colis//etiquette/',
            }, self._nomment(self._lire(compte)), compte.username)
