"""Annuler un geste ou un mouvement saisi à la main (L5 Stock) : l'inverse
s'ajoute, lié ; rien n'est effacé, rien ne s'annule deux fois."""
from datetime import datetime
from unittest import mock

from django.utils import timezone

from apps.stock.models import (
    ContexteMouvement, GesteStock, LigneGeste, MouvementStock, PointAVerifier, StockEmplacement,
)
from apps.stock.models_wms import BlocageQualite
from apps.stock.quantites import quantites
from apps.stock.services import rebuter_produit, record_stock_movement
from apps.stock.services_wms import lever_quarantaine, mettre_en_quarantaine, quantite_en_quarantaine
from apps.stock.test_gestes_camionnette import FORME, BaseGestes, cles

MOUVEMENTS = '/api/django/stock/mouvements/'


class AnnulerUnGesteTests(BaseGestes):
    def annuler(self, pk, compte=None, **entetes):
        return self.poster(f'{pk}/annuler/', {}, compte, **entetes)

    def rendre(self, quantite, **champs):
        return self.poster('rendre/', {
            'source': self.van.pk, 'installation': self.villa.pk,
            'lignes': [{'produit': self.rail.pk, 'quantite': quantite, **champs.pop('ligne', {})}], **champs}).data

    def sortir_de_la_camionnette(self, produit, quantite, installation=None):
        produit.refresh_from_db()
        mouvement = record_stock_movement(
            company=self.co, produit=produit, type_mouvement='sortie', quantite=quantite,
            quantite_avant=produit.quantite_stock, quantite_apres=produit.quantite_stock - quantite,
            reference='CHT-1', note='Consommation', created_by=self.omar, emplacement_source=self.van)
        ContexteMouvement.objects.create(
            company=self.co, mouvement=mouvement, installation=installation, emplacement=self.van)

    def test_l_inverse_est_lie_et_l_original_reste(self):
        geste = self.charger([(self.panneau, 12), (self.rail, 8)], self.hamza).data
        reponse = self.annuler(geste['id'], self.hamza)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual((self.soldes(self.panneau), self.soldes(self.rail)), ((112, 0, 148), (60, 0, 60)))
        self.assertEqual((reponse.data['type'], reponse.data['annule_geste_id']), ('annulation', geste['id']))
        self.assertRegex(reponse.data['note'], rf'^Annulation de {geste["reference"]} de \d\d:\d\d$')
        self.assertEqual(cles(reponse.data).keys(), FORME['exemple'].keys())
        relu = self.api(self.omar).get(f'/api/django/stock/gestes/{geste["id"]}/').data
        self.assertEqual((relu['annule_par_geste_id'], relu['annulable']), (reponse.data['id'], False))
        self.assertEqual([li['quantite'] for li in relu['lignes']], [12, 8])

    def test_jamais_deux_fois_ni_une_annulation(self):
        geste = self.charger([(self.panneau, 12)]).data
        cle = {'HTTP_IDEMPOTENCY_KEY': 'annule-1'}
        premiere, rejouee = self.annuler(geste['id'], **cle), self.annuler(geste['id'], **cle)
        self.assertEqual((rejouee.status_code, rejouee.data), (201, premiere.data))
        seconde = self.annuler(geste['id'])
        self.assertEqual(seconde.status_code, 409)
        self.assertRegex(seconde.data['detail'], r'^Ce geste est déjà annulé \(à \d\d:\d\d\)\.$')
        self.assertEqual(self.annuler(premiere.data['id']).status_code, 409)
        self.assertFalse(PointAVerifier.objects.filter(ligne_geste__geste_id=geste['id'], regle_le=None).exists())
        self.assertEqual((GesteStock.objects.count(), self.soldes(self.panneau)), (2, (112, 0, 148)))

    def test_ce_qui_est_pose_rendu_ou_parti_ne_revient_pas(self):
        geste = self.charger([(self.panneau, 12)]).data
        self.sortir_de_la_camionnette(self.panneau, 4, self.villa)
        self.charger([(self.panneau, 9)], installation=None)
        refus = self.annuler(geste['id'])
        self.assertEqual((refus.status_code, refus.data['detail']),
                         (409, 'Impossible : 4 de ces 12 « Panneau 710 Wc » sont déjà posés.'))
        rails = self.charger([(self.rail, 5)]).data
        self.rendre(1)
        self.assertEqual(self.annuler(rails['id']).data['detail'],
                         'Impossible : 1 de ces 5 « Rail 4,20 m » est sorti de « Camionnette Youssef » entre-temps.')
        self.assertFalse(GesteStock.objects.filter(type='annulation').exists())

    def test_annuler_ne_prend_pas_ce_que_des_chantiers_doivent_encore_rendre(self):
        def sortir(quantite):
            return self.poster('sortir/', {'source': self.van.pk, 'installation': self.villa.pk, 'lignes': [
                {'produit': self.rail.pk, 'quantite': quantite}]})

        premier = self.charger([(self.rail, 4)], installation=None).data
        self.assertEqual(sortir(4).status_code, 201)
        second = self.charger([(self.rail, 4)]).data
        refus = self.annuler(premier['id'])
        self.assertEqual((refus.status_code, refus.data.get('detail')), (
            409, 'Impossible : 4 de ces 4 « Rail 4,20 m » sont sortis de « Camionnette Youssef » entre-temps.'))
        self.assertEqual(self.soldes(self.rail), (52, 4, 56))
        # Le chargement du chantier, lui, se reprend.
        self.assertEqual(self.annuler(second['id']).status_code, 201)
        # Une partie seulement est partie : elle est comptée.
        troisieme = self.charger([(self.rail, 5)], installation=None).data
        self.assertEqual(self.charger([(self.rail, 3)]).status_code, 201)
        self.assertEqual(sortir(5).status_code, 201)
        self.assertEqual(self.charger([(self.rail, 3)]).status_code, 201)
        refus = self.annuler(troisieme['id'])
        self.assertIn('2 de ces 5', refus.data.get('detail', ''))
        self.assertEqual(refus.status_code, 409)

    def test_annuler_un_geste_ferme_ses_points(self):
        geste = self.charger([(self.rail, 1)]).data
        ligne = LigneGeste.objects.get(geste_id=geste['id'])
        point = PointAVerifier.objects.create(
            company=self.co, type='chargement_au_dela', message='x', produit=self.rail, ligne_geste=ligne)
        self.assertEqual(self.annuler(geste['id']).status_code, 201)
        point.refresh_from_db()
        self.assertEqual(point.note_reglement, 'annulé')

    def test_annuler_un_retour_reprend_l_abime(self):
        self.charger([(self.rail, 10)])
        retour = self.rendre(3, ligne={'etat': 'abime'})
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.rail), 3)
        self.assertEqual(self.annuler(retour['id']).status_code, 201)
        self.assertEqual((quantite_en_quarantaine(self.co, produit=self.rail), self.soldes(self.rail)),
                         (0, (50, 10, 60)))
        traite = self.rendre(2, ligne={'etat': 'abime'})
        lever_quarantaine(blocage=BlocageQualite.objects.get(motif__contains=traite['reference']), user=self.omar)
        self.assertEqual(self.annuler(traite['id']).status_code, 409)

    def test_annuler_un_depassement_remet_exactement_les_soldes(self):
        self.charger([(self.rail, 6)])
        avant = self.soldes(self.rail)
        retour = self.rendre(9, accepter_depassement=True)
        self.assertEqual(self.soldes(self.rail), (60, 0, 60))
        self.assertEqual(self.annuler(retour['id']).status_code, 201)
        self.assertEqual(self.soldes(self.rail), avant)

    def test_l_auteur_ou_le_magasin(self):
        du_magasin, du_terrain = self.charger([(self.rail, 1)]).data, self.charger([(self.rail, 1)], self.hamza).data
        self.assertEqual(self.annuler(du_magasin['id'], self.hamza).status_code, 403)
        self.assertEqual(self.annuler(du_terrain['id']).status_code, 201)
        voisin = self.compte('voisin', ['stock_magasin', 'stock_voir'], self.autre)
        self.assertEqual(self.annuler(du_magasin['id'], voisin).status_code, 404)


class AnnulerUnMouvementTests(BaseGestes):
    def setUp(self):
        super().setUp()
        self.omar = self.compte('salma', ['stock_magasin', 'stock_voir', 'stock_mouvement'])
        self.onduleur = self.article('Variateur 5 kW', 'VAR-5', 9)

    def saisir(self, type_mouvement, quantite, **champs):
        reponse = self.api(self.omar).post(MOUVEMENTS, {
            'produit': self.onduleur.pk, 'type_mouvement': type_mouvement, 'quantite': quantite, **champs,
        }, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        return MouvementStock.objects.get(pk=reponse.data['id'])

    def ecrire(self, quantite=1, type_mouvement='sortie', **champs):
        self.onduleur.refresh_from_db()
        avant, signe = self.onduleur.quantite_stock, 1 if type_mouvement == 'entree' else -1
        return record_stock_movement(
            company=self.co, produit=self.onduleur, type_mouvement=type_mouvement, quantite=quantite,
            quantite_avant=avant, quantite_apres=avant + signe * quantite,
            **{'reference': '', 'note': '', 'created_by': self.omar, **champs})

    def annuler(self, mouvement, compte=None):
        return self.api(compte or self.omar).post(f'{MOUVEMENTS}{mouvement.pk}/annuler/', {}, format='json')

    def test_une_sortie_saisie_deux_fois(self):
        premiere = self.saisir('sortie', 1)
        matin = timezone.make_aware(datetime(2026, 12, 28, 7, 33))
        with mock.patch('django.utils.timezone.now', return_value=matin):
            seconde = self.saisir('sortie', 1)
        original = MouvementStock.objects.filter(pk=seconde.pk).values().get()
        reponse = self.annuler(seconde)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual((reponse.data['annule_mouvement_id'], reponse.data['type_mouvement']), (seconde.pk, 'entree'))
        self.assertEqual(
            reponse.data['note'],
            'Annulation +1 : sortie du 28/12/2026 à 07:33, remis à « Dépôt principal ».')
        self.assertFalse([cle for cle in reponse.data if 'prix' in cle or 'cout' in cle])
        self.assertEqual(self.soldes(self.onduleur), (8, 0, 8))
        self.assertEqual(MouvementStock.objects.filter(pk=seconde.pk).values().get(), original)
        self.assertEqual(seconde.contexte_annulation.mouvement_id, reponse.data['id'])
        self.assertEqual(self.annuler(seconde).status_code, 409)
        self.assertEqual(self.annuler(seconde.contexte_annulation.mouvement).status_code, 409)
        self.assertEqual(MouvementStock.objects.count(), 3)
        self.assertFalse(ContexteMouvement.objects.filter(annulation_de=premiere).exists())

    def test_entree_et_ajustement_s_annulent(self):
        for type_mouvement, quantite in (('entree', 4), ('ajustement', 2), ('ajustement', 30)):
            mouvement = self.saisir(type_mouvement, quantite)
            self.assertEqual(self.annuler(mouvement).status_code, 201)
            self.assertEqual(self.soldes(self.onduleur), (9, 0, 9))

    def rebuter(self, quantite, emplacement=None):
        self.onduleur.refresh_from_db()
        return rebuter_produit(company=self.co, produit=self.onduleur, quantite=quantite, motif='casse',
                               user=self.omar, emplacement=emplacement)['mouvement']

    def test_une_casse_annulee_retrouve_son_lieu(self):
        StockEmplacement.objects.create(company=self.co, produit=self.onduleur, emplacement=self.van, quantite=3)
        for quantite, lieu, reste in ((2, self.van, (6, 1, 7)), (4, self.van, (5, 0, 5)), (2, None, (4, 3, 7))):
            casse = self.rebuter(quantite, lieu)
            self.assertEqual(self.soldes(self.onduleur), reste)
            self.assertEqual(self.annuler(casse).status_code, 201)
            self.assertEqual(self.soldes(self.onduleur), (6, 3, 9))

    def test_une_casse_annulee_remet_de_cote_ce_qui_l_etait(self):
        for quantite, motif in ((2, 'Rendu fissuré'), (3, 'Boîte ouverte')):
            mettre_en_quarantaine(company=self.co, produit=self.onduleur, quantite=quantite, motif=motif)
        casse = self.rebuter(4)
        self.assertEqual(quantite_en_quarantaine(self.co, produit=self.onduleur), 1)
        self.assertEqual(self.annuler(casse).status_code, 201)
        self.assertEqual(self.soldes(self.onduleur), (9, 0, 9))
        self.onduleur.refresh_from_db()
        self.assertEqual(quantites(self.onduleur).disponible, 4)
        self.assertEqual(sorted(BlocageQualite.objects.filter(statut='en_quarantaine').values_list(
            'motif', 'quantite')), [('Boîte ouverte', 1), ('Boîte ouverte', 2), ('Rendu fissuré', 2)])

    def test_une_casse_en_camionnette_ne_touche_pas_au_mis_de_cote_du_depot(self):
        StockEmplacement.objects.create(company=self.co, produit=self.panneau, emplacement=self.van, quantite=5)
        type(self.panneau).objects.filter(pk=self.panneau.pk).update(quantite_stock=51)  # 36 à l'atelier
        self.panneau.refresh_from_db()
        mettre_en_quarantaine(company=self.co, produit=self.panneau, quantite=3, motif='Vitre fêlée')

        def etat():
            soldes = self.soldes(self.panneau)
            return soldes[:2], quantite_en_quarantaine(self.co, produit=self.panneau), quantites(
                self.panneau).disponible - 36

        self.assertEqual(etat(), ((10, 5), 3, 12))
        casse = rebuter_produit(company=self.co, produit=self.panneau, quantite=2, motif='casse', user=self.omar,
                                emplacement=self.van)['mouvement']
        self.assertEqual(etat(), ((10, 3), 3, 10))
        self.assertEqual(self.annuler(casse).status_code, 201)
        self.assertEqual(etat(), ((10, 5), 3, 12))

    def test_une_casse_ancienne_ne_se_devine_pas(self):
        casse = self.ecrire(2, 'rebut', reference='REBUT', note='Rebut (Casse)')
        refus = self.annuler(casse)
        self.assertEqual(refus.status_code, 409)
        self.assertIn('avant que le lieu et le matériel mis de côté soient retenus', refus.data['detail'])
        self.assertEqual(self.soldes(self.onduleur), (7, 0, 7))

    def test_le_lieu_d_origine_est_recredite_et_la_reservation_dite(self):
        StockEmplacement.objects.create(company=self.co, produit=self.onduleur, emplacement=self.van, quantite=3)
        sortie = self.ecrire(2, reference='CHT-1', note='Oublié ce matin', emplacement_source=self.van)
        ContexteMouvement.objects.create(
            company=self.co, mouvement=sortie, installation=self.villa, emplacement=self.van)
        self.assertEqual(self.soldes(self.onduleur), (6, 1, 7))
        reponse = self.annuler(sortie)
        self.assertEqual(self.soldes(self.onduleur), (6, 3, 9))
        self.assertIn('remis à « Camionnette Youssef ». La réservation du chantier n’est pas rouverte.',
                      reponse.data['note'])

    def test_une_sortie_au_dela_du_lieu_ne_lui_rend_que_ce_qu_il_a_perdu(self):
        coffret = self.article('Coffret DC', 'COF-DC', 12)
        StockEmplacement.objects.create(company=self.co, produit=coffret, emplacement=self.van, quantite=2)
        for quantite, reste, rendu in (
                (5, (7, 0, 7), '2 remis à « Camionnette Youssef » et 3 au dépôt principal'),
                (2, (10, 0, 10), 'remis à « Camionnette Youssef »')):
            sortie = self.api(self.omar).post(MOUVEMENTS, {
                'produit': coffret.pk, 'type_mouvement': 'sortie', 'quantite': quantite,
                'emplacement_source': self.van.pk, 'accepter_depassement': True}, format='json')
            self.assertEqual((sortie.status_code, self.soldes(coffret)), (201, reste), sortie.data)
            reponse = self.annuler(MouvementStock.objects.get(pk=sortie.data['id']))
            self.assertEqual((reponse.status_code, self.soldes(coffret)), (201, (10, 2, 12)))
            self.assertIn(rendu, reponse.data['note'])

    def test_une_entree_deja_ressortie_ne_s_annule_pas(self):
        entree = self.saisir('entree', 4)
        self.saisir('sortie', 11)
        refus = self.annuler(entree)
        self.assertEqual((refus.status_code, refus.data['detail']), (
            409, 'Impossible : 2 de ces 4 « Variateur 5 kW » sont sortis de « Dépôt principal » entre-temps.'))
        self.assertEqual(self.soldes(self.onduleur), (2, 0, 2))

    def test_ce_qui_vient_d_un_document_se_corrige_dans_le_document(self):
        for reference, note in (
                ('BCF-202612-0001', 'Réception'), ('FAC-202612-0004', ''), ('INVENTAIRE', ''), ('ANNUL-3', ''),
                ('CHT-1', 'Consommation chantier CHT-1'), ('', 'Stock initial')):
            refus = self.annuler(self.ecrire(reference=reference, note=note))
            self.assertEqual((refus.status_code, 'document' in refus.data['detail']), (409, True), reference)
        self.assertEqual(self.annuler(self.ecrire(reference='BL-4521', note='Bon papier')).status_code, 201)

    def test_seul_le_magasin(self):
        mouvement = self.saisir('sortie', 1)
        self.assertEqual(self.annuler(mouvement, self.hamza).status_code, 403)
        voisin = self.compte('voisin', ['stock_magasin', 'stock_voir'], self.autre)
        self.assertEqual(self.annuler(mouvement, voisin).status_code, 404)

    def test_la_sortie_faite_pour_un_chantier_s_annule_celle_de_la_pose_non(self):
        def pour_le_chantier(note):
            mouvement = self.ecrire(reference='CHT-202612-0007', note=note)
            ContexteMouvement.objects.create(company=self.co, mouvement=mouvement, installation=self.villa)
            return mouvement

        self.villa.reference = 'CHT-202612-0007'
        self.villa.save(update_fields=['reference'])
        for note in ('Consommation chantier CHT-202612-0007', 'Consommation réelle intervention 4'):
            self.assertEqual(self.annuler(pour_le_chantier(note)).status_code, 409, note)
        self.assertEqual(self.annuler(pour_le_chantier('Retour prévu vendredi')).status_code, 201)

    def test_annuler_ferme_les_points_encore_ouverts(self):
        mouvement = self.saisir('sortie', 1)
        point = PointAVerifier.objects.create(
            company=self.co, type='sortie_au_dela', message='x', produit=self.onduleur, mouvement=mouvement)
        self.assertEqual(self.annuler(mouvement).status_code, 201)
        point.refresh_from_db()
        self.assertEqual((point.regle_par, point.note_reglement, point.regle_le is None),
                         (self.omar, 'annulé', False))
