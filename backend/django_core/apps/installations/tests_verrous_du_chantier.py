"""« Installé », la pose validée et le magasin en même temps : personne ne reste bloqué.

Un seul ordre de verrous : le chantier, ses articles (par numéro), puis ses
promesses. Chaque test met les deux gestes face à face au pire moment.
"""
import threading
from unittest import mock

from django.db import connection
from django.test import TransactionTestCase
from rest_framework.test import APIClient

from apps.installations import field_capture, promesse_du_magasin, services
from apps.installations.models import Installation, Intervention, StockReservation
from apps.stock import services_sortie
from apps.stock.models import Produit
from apps.stock.test_sortie_pour_un_chantier import URL, BaseSortie

ATTENTE = 1.5  # assez pour que l'autre arrive, moins que l'arbitrage de la base


def attendre_qu_on_me_bloque():
    """Depuis le fil qui tient un verrou : rend la main dès qu'un autre geste
    l'attend (vu dans la base), au plus tard après ``ATTENTE``."""
    pas = 0.02
    for _ in range(int(ATTENTE / pas)):
        with connection.cursor() as curseur:
            curseur.execute('SELECT 1 FROM pg_locks WHERE NOT granted '
                            'AND pg_backend_pid() = ANY(pg_blocking_pids(pid)) LIMIT 1')
            if curseur.fetchone():
                return True
        threading.Event().wait(pas)
    return False


def ensemble(*gestes):
    """Chaque geste dans son fil ; leurs résultats, ou l'erreur qui les a tués."""
    rendus = [None] * len(gestes)

    def jouer(rang, geste):
        try:
            rendus[rang] = geste()
        except Exception as exc:
            rendus[rang] = f'{type(exc).__name__}: {exc}'
        finally:
            connection.close()

    fils = [threading.Thread(target=jouer, args=(rang, geste)) for rang, geste in enumerate(gestes)]
    for fil in fils:
        fil.start()
    for fil in fils:
        fil.join(60)
    return rendus


class VerrousDuChantierTests(TransactionTestCase):
    _chantier = BaseSortie._chantier
    _stock = BaseSortie._stock

    def setUp(self):
        BaseSortie.setUp(self)
        self.inst = self._chantier('CHT-1', promis=2)
        self.api.get(URL)  # les routes se chargent hors de la course

    def _sortir(self, quantite):
        api = APIClient(raise_request_exception=False)
        api.force_authenticate(self.user)
        return api.post(URL, {'produit': self.onduleur.pk, 'type_mouvement': 'sortie', 'quantite': quantite,
                              'installation': self.inst.pk}, format='json').status_code

    def test_installe_pendant_une_sortie_du_magasin(self):
        """La sortie tient l'article et va solder la promesse quand « Installé »
        arrive : il attend l'article sans tenir la promesse, puis n'a plus rien
        à sortir."""
        tenu, vrai = threading.Event(), promesse_du_magasin.solder

        def lent(*args, **kwargs):
            tenu.set()
            attendre_qu_on_me_bloque()
            return vrai(*args, **kwargs)

        def installe():
            tenu.wait(30)
            return services.consume_reservations(self.inst, self.user)

        with mock.patch.object(promesse_du_magasin, 'solder', lent):
            rendus = ensemble(installe, lambda: self._sortir(2))
        self.assertEqual((rendus, self._stock()), ([0, 201], 3))
        self.assertTrue(StockReservation.objects.get(installation=self.inst).consomme)

    def test_le_statut_change_pendant_une_sortie_du_magasin(self):
        """Le passage à « Installé » tient le chantier : la sortie qui le nomme
        l'attend sans tenir l'article, puis voit que le besoin est déjà posé."""
        pret, tenu = threading.Event(), threading.Event()
        consommer, noter = services.consume_reservations, services_sortie.noter_contexte

        def lent(*args, **kwargs):
            pret.set()
            tenu.wait(ATTENTE)
            return consommer(*args, **kwargs)

        def tient(*args, **kwargs):
            tenu.set()
            return noter(*args, **kwargs)

        def installe():
            api = APIClient(raise_request_exception=False)
            api.force_authenticate(self.user)
            return api.patch(f'/api/django/installations/chantiers/{self.inst.pk}/',
                             {'statut': Installation.Statut.INSTALLE}, format='json').status_code

        def magasin():
            pret.wait(30)
            return self._sortir(2)

        with mock.patch.object(services, 'consume_reservations', lent), mock.patch.object(
                services_sortie, 'noter_contexte', tient):
            rendus = ensemble(installe, magasin)
        self.assertEqual((rendus, self._stock()), ([200, 409], 3))
        self.assertTrue(StockReservation.objects.get(installation=self.inst).consomme)

    def test_deux_poses_croisees(self):
        """Deux chantiers posent les mêmes articles, saisis en ordre inverse."""
        rail = Produit.objects.create(company=self.company, nom='Rail', sku='RAIL-S', prix_vente=10, quantite_stock=9)
        releves = []
        for inst, articles in ((self.inst, (self.onduleur, rail)), (self._chantier('CHT-2'), (rail, self.onduleur))):
            cons = field_capture.ensure_consommation(Intervention.objects.create(
                company=self.company, installation=inst, type_intervention='pose', created_by=self.user))
            for ordre, produit in enumerate(articles):
                cons.lignes.create(produit=produit, designation=produit.nom, quantite_prevue=1,
                                   quantite_utilisee=1, ordre=ordre)
            releves.append(cons)
        rendez_vous, vraie = threading.Barrier(2), services_sortie.sortir_pour_la_pose

        def lente(**kwargs):
            vraie(**kwargs)
            try:
                rendez_vous.wait(ATTENTE)
            except threading.BrokenBarrierError:
                pass
        with mock.patch.object(services_sortie, 'sortir_pour_la_pose', lente):
            rendus = ensemble(*[lambda cons=cons: field_capture.validate_consommation(cons, self.user)
                                for cons in releves])
        rail.refresh_from_db()
        self.assertEqual((rendus, self._stock(), rail.quantite_stock), ([2, 2], 3, 7))
