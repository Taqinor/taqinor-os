"""AGR619 — modèle d'entretien « Pompage solaire » semé (idempotent), sans
intervalle ni chiffre.

Run :
    python manage.py test apps.sav.tests_agr619_entretien_pompage -v 2
"""
import re

from django.test import TestCase

from apps.sav.models import (
    MaintenanceChecklistItem, MaintenanceChecklistTemplate,
    TicketChecklistItem,
)
from apps.sav.modeles_entretien import (
    ANCIENNES_ETAPES_POMPAGE, MODELE_ENTRETIEN_POMPAGE_ETAPES,
    MODELE_ENTRETIEN_POMPAGE_NOM, MODELE_ENTRETIEN_RESEAU_ETAPES,
    MODELE_ENTRETIEN_RESEAU_NOM, _ecrire_etapes,
    ensure_modele_entretien_pompage,
)
from apps.sav.tests_fg81_fg90 import (
    auth, make_company, make_installation, make_ticket, make_user,
)

URL = '/api/django/sav/checklist-templates/'


#: D6 — réseau puis pompage, recopiées de docs/audits/l5-sav/textes-a-valider.md
#: (approuvées par Reda le 02/01/2027).
LISTES_APPROUVEES = [
    [
        "Photos de l'installation à l'arrivée",
        'Panneaux : casse, saleté, nouvelle ombre ; nettoyage si besoin',
        "Fixations et toiture : rien de desserré, aucune trace d'infiltration",
        'Câbles et connecteurs : ni abîmés, ni trace de chauffe',
        'Coffrets, hors tension : bornes serrées, parafoudres et câble de terre en bon état',
        'Onduleur : défauts enregistrés, ventilation dégagée, suivi à distance actif',
        'Batterie (si posée) : aucun défaut, ni gonflement, ni chaleur anormale',
        'Production relevée au compteur, photos de fin, anomalies montrées au client',
    ],
    [
        "Photos de l'installation à l'arrivée",
        'Panneaux : casse, saleté, sable ; nettoyage si besoin',
        'Connexions et terre, hors tension : bornes serrées, aucune trace de chauffe',
        'Variateur : défauts enregistrés et réglages contrôlés',
        'Moteur et câble : isolement mesuré, courant de chaque phase comparé à la plaque',
        'Eau : débit relevé, niveau dynamique relevé si possible, aucune fuite aux raccords',
        'Sonde de marche à sec (si posée) : arrêt de la pompe vérifié',
        'Heures et index m³ relevés, photos de fin, anomalies montrées au client',
    ],
]


class EntretienPompageTests(TestCase):
    def setUp(self):
        self.co = make_company(slug='agr619-co', nom='AGR619 Co')
        self.user = make_user(self.co, username='agr619_admin')
        self.api = auth(self.user)

    def _modeles(self):
        # CIQ641 — l'affichage sème aussi « Entretien site professionnel » :
        # on ne compte que le modèle pompage (marqueur = sa première étape).
        marqueur = MODELE_ENTRETIEN_POMPAGE_ETAPES[0][0]
        return MaintenanceChecklistTemplate.objects.filter(
            company=self.co, items__cle=marqueur)

    def test_supprimer_un_modele_protege_409(self):
        """ERR-ENF11 (cron 41296444614) : DELETE conforme, état opposé = 409."""
        self.api.get(URL)
        modele = self._modeles().get()
        modele.protege = True
        modele.save(update_fields=['protege'])
        r = self.api.delete(f'{URL}{modele.pk}/')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertTrue(self._modeles().exists())

    def test_cree_une_seule_fois_a_l_affichage(self):
        r = self.api.get(URL)
        self.assertEqual(r.status_code, 200)
        noms = [x['nom'] for x in r.data['results']]
        self.assertEqual(noms.count(MODELE_ENTRETIEN_POMPAGE_NOM), 1)
        self.api.get(URL)
        self.assertEqual(self._modeles().count(), 1)
        modele = self._modeles().get()
        self.assertFalse(modele.protege)
        self.assertEqual(
            list(modele.items.order_by('ordre').values_list('cle', flat=True)),
            [cle for cle, _ in MODELE_ENTRETIEN_POMPAGE_ETAPES])
        self.assertIsNone(ensure_modele_entretien_pompage(self.co))

    def test_renomme_ou_desactive_jamais_recree(self):
        modele = ensure_modele_entretien_pompage(self.co)
        modele.nom = 'Visite forage'
        modele.save(update_fields=['nom'])
        self.assertIsNone(ensure_modele_entretien_pompage(self.co))
        self.assertEqual(self._modeles().count(), 1)
        modele.actif = False
        modele.save(update_fields=['actif'])
        r = self.api.get(URL)
        self.assertEqual(r.status_code, 200)
        noms = [x['nom'] for x in r.data['results']]
        self.assertNotIn('Visite forage', noms)
        self.assertNotIn(MODELE_ENTRETIEN_POMPAGE_NOM, noms)
        self.assertEqual(self._modeles().count(), 1)

    def test_ticket_preventif_recoit_les_8_etapes(self):
        modele = ensure_modele_entretien_pompage(self.co)
        inst, client = make_installation(self.co, ref='CHT-AGR619')
        ticket = make_ticket(self.co, self.user, client, inst)
        ticket.type = 'preventif'
        ticket.save(update_fields=['type'])
        r = self.api.post(f'/api/django/sav/tickets/{ticket.pk}/checklist/',
                          {'template_id': modele.pk}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(
            TicketChecklistItem.objects.filter(ticket=ticket).count(), 8)

    def test_aucune_valeur_numerique_dans_les_libelles(self):
        ensure_modele_entretien_pompage(self.co)
        libelles = MaintenanceChecklistItem.objects.filter(
            company=self.co).values_list('libelle', flat=True)
        self.assertEqual(len(libelles), 8)
        for libelle in libelles:
            self.assertIsNone(re.search(r'\d', libelle), libelle)
        self.assertIsNone(
            re.search(r'\d', MODELE_ENTRETIEN_POMPAGE_NOM))

    def test_listes_mot_pour_mot_celles_approuvees(self):
        """D6 — les deux listes servies sont celles que Reda a approuvées."""
        servis = {m['nom']: [i['libelle'] for i in m['items']]
                  for m in self.api.get(URL).data['results']}
        self.assertEqual(LISTES_APPROUVEES, [servis[MODELE_ENTRETIEN_RESEAU_NOM],
                                             servis[MODELE_ENTRETIEN_POMPAGE_NOM]])
        self.api.get(URL)
        self.assertEqual(MaintenanceChecklistItem.objects.filter(
            company=self.co, cle__startswith='reseau_').count(),
            len(MODELE_ENTRETIEN_RESEAU_ETAPES))

    def _ancien_modele(self):
        modele = MaintenanceChecklistTemplate.objects.create(
            company=self.co, nom=MODELE_ENTRETIEN_POMPAGE_NOM)
        _ecrire_etapes(modele, ANCIENNES_ETAPES_POMPAGE)
        return modele

    def _libelles(self, modele):
        return list(modele.items.order_by('ordre').values_list(
            'libelle', flat=True))

    def test_les_dix_anciens_points_remplaces_la_fiche_d_un_ticket_gardee(self):
        modele = self._ancien_modele()
        inst, client = make_installation(self.co, ref='CHT-D6')
        ticket = make_ticket(self.co, self.user, client, inst)
        r = self.api.post(f'/api/django/sav/tickets/{ticket.pk}/checklist/',
                          {'template_id': modele.pk}, format='json')
        self.assertEqual(len(r.data), 10)
        self.api.get(URL)
        self.assertEqual(self._libelles(modele),
                         [t for _, t in MODELE_ENTRETIEN_POMPAGE_ETAPES])
        self.assertEqual(ticket.checklist_items.count(), 10)

    def test_ancien_modele_retouche_par_la_societe_jamais_ecrase(self):
        modele = self._ancien_modele()
        modele.items.filter(cle='pompage_photos').update(libelle='Photos x')
        self.api.get(URL)
        self.assertEqual(modele.items.count(), 10)
        self.assertIn('Photos x', self._libelles(modele))
        self.assertEqual(MaintenanceChecklistTemplate.objects.filter(
            company=self.co, nom=MODELE_ENTRETIEN_POMPAGE_NOM).count(), 1)

    def test_nettoyage_date_seulement_par_l_ancien_point(self):
        """« … nettoyage si besoin » coché ne prouve aucun nettoyage."""
        from datetime import timedelta

        from django.utils import timezone

        from apps.sav.selectors_supervision import dernier_nettoyage_sav
        inst, client = make_installation(self.co, ref='CHT-NET')
        ticket = make_ticket(self.co, self.user, client, inst)
        hier = timezone.now() - timedelta(days=1)

        def cocher(cle):
            TicketChecklistItem.objects.create(
                company=self.co, ticket=ticket, cle=cle, libelle='x',
                coche=True, date_coche=hier)
            return dernier_nettoyage_sav(
                self.co, inst.pk, timezone.localdate())
        self.assertIsNone(cocher('pompage_panneaux'))
        self.assertIsNone(cocher('reseau_panneaux'))
        self.assertEqual(cocher('pompage_nettoyage_panneaux'),
                         timezone.localtime(hier).date())
