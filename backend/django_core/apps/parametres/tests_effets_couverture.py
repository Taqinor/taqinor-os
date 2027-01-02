"""Aucun réglage sans preuve : chaque champ réglable est déclaré EFFETS (avec le
test qui rougit si son lecteur l'ignore), MORTS (avec la raison) ou TRACES dans un
``tests_effets_*.py``. Ajouter un réglage sans dire ce qu'il change échoue ici."""
import re
from importlib import import_module
from pathlib import Path

from django.apps import apps
from django.test import SimpleTestCase

from apps.parametres.models import CompanyProfile
from apps.parametres.models_documents import DocumentTemplates
from apps.parametres.models_tariff import TariffSettings

ICI = Path(__file__).parent
DEPOT = ICI.parents[3]
# Posés par le serveur, jamais réglés par une personne.
SERVEUR = {'id', 'company', 'created_at', 'updated_at', 'date_creation', 'date_modification'}

# Ce qui nomme ou range un élément d'une liste : il s'affiche, il ne règle rien.
NOMS = {
    'nom', 'code', 'cle', 'libelle', 'titre', 'sku', 'description', 'kind',
    'domaine', 'module', 'raison', 'ville', 'user', 'auteur', 'created_by',
    'cadence', 'content_type', 'installation', 'nomenclature', 'plan_flag',
    'protege'}  # posé par le serveur sur les éléments livrés
# État que le serveur tient lui-même à côté du réglage.
ETATS = {
    'last_sync', 'derniere_execution_le', 'dernier_statut', 'dernier_detail',
    'dernier_curseur', 'deja_notifie', 'derniere_valeur', 'lu_le', 'statut',
    'derniere_evaluation_le', 'notifie_24h_avant', 'notifie_1h_avant',
    'date_mise_a_jour'}
HORS_LISTE = {
    'Company': "fiche du compte : l'identité se règle dans CompanyProfile",
    'EtapeApprobationAchat': "décision prise sur un achat, pas un réglage",
    'RegistreTraitement': "registre légal : il consigne, il ne règle rien",
}


def _declares():
    effets, morts = {}, {}
    for fichier in sorted(ICI.glob('tests_effets_*.py')):
        module = import_module(f'{__package__}.{fichier.stem}')
        effets.update(getattr(module, 'EFFETS', {}))
        morts.update(getattr(module, 'MORTS', {}))
        morts.update(getattr(module, 'TRACES', {}))
    return effets, morts


class CouvertureDesReglagesTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.effets, cls.morts = _declares()

    def test_chaque_reglage_de_la_societe_est_declare(self):
        declares = set(self.effets) | set(self.morts)
        for modele in (CompanyProfile, TariffSettings, DocumentTemplates):
            champs = {f.name for f in modele._meta.concrete_fields} - SERVEUR
            with self.subTest(modele=modele.__name__):
                self.assertEqual(
                    sorted(c for c in champs if f'{modele.__name__}.{c}' not in declares), [])

    def test_aucun_champ_oublie_dans_les_modeles_cites(self):
        """Un modèle cité dans les registres l'est en entier."""
        declares = set(self.effets) | set(self.morts)
        cites = {r.split('.')[0] for r in declares} - set(HORS_LISTE)
        oublis = []
        for modele in apps.get_models():
            nom = modele.__name__
            if (nom not in cites or f'{nom}.*' in declares
                    or modele._meta.label == 'crm.MessageTemplate'):
                continue
            oublis += [
                f'{nom}.{f.name}' for f in modele._meta.concrete_fields
                if f.name not in SERVEUR | NOMS | ETATS
                and f'{nom}.{f.name}' not in declares]
        self.assertEqual(oublis, [])

    def test_un_reglage_n_est_pas_a_la_fois_vivant_et_mort(self):
        self.assertEqual(sorted(set(self.effets) & set(self.morts)), [])

    def test_chaque_preuve_citee_existe(self):
        for reglage, preuves in self.effets.items():
            for preuve in [preuves] if isinstance(preuves, str) else preuves:
                with self.subTest(reglage=reglage, preuve=preuve):
                    if '::' in preuve:
                        chemin, titre = preuve.split('::', 1)
                        source = (DEPOT / chemin).read_text(encoding='utf-8').replace("\\'", "'")
                        morceaux = [m for m in re.split(r'%s|\$\w+', titre) if len(m) > 3]
                        self.assertTrue(all(m in source for m in morceaux))
                        continue
                    module, classe, methode = preuve.rsplit('.', 2)
                    self.assertTrue(
                        callable(getattr(getattr(import_module(module), classe), methode, None)))

    def test_chaque_reglage_mort_dit_pourquoi(self):
        self.assertEqual([r for r, raison in self.morts.items() if len(raison) < 15], [])
