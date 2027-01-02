"""Tests de scripts/check_api_shapes.py (garde de FORME du 03/08/2026).

Stdlib pur (unittest), aucune base de donnees, aucun Django. Lancer :
    python -m unittest scripts.tests.test_check_api_shapes -v

Les deux tests les plus importants sont ceux qui empechent la garde de crier
au loup : elle a produit, en cours de calibrage, deux classes de faux positifs
(mock apparie par NOM a un autre module, et forme d'un GET opposee au mock
d'un POST) qui l'auraient rendue inutilisable.
"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import check_api_shapes as shapes  # noqa: E402 — après sys.path/setup() (D-ENF22)
import check_api_contract as contract  # noqa: E402 — après sys.path/setup() (D-ENF22)


def write(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


_CONTRAT_REEL = None


def contrat_complet_reel():
    """(shapes, serialiseurs, arbre des routes) du VRAI depot, UNE SEULE FOIS.

    `build_contract_complet()` relit tout le backend (~40 s) : le rappeler dans
    chaque test qui en a besoin triplait la duree du fichier.
    """
    global _CONTRAT_REEL
    if _CONTRAT_REEL is None:
        _CONTRAT_REEL = shapes.build_contract_complet()
    return _CONTRAT_REEL


def contrat_reel():
    return contrat_complet_reel()[0]


class ShapeReaderTests(unittest.TestCase):
    """Lecture du dictionnaire REELLEMENT renvoye par une vue."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        write(self.base / "erp_agentique" / "urls.py", """
from django.urls import include, path
urlpatterns = [path('api/django/', include([path('ao/', include('apps.ao.urls'))]))]
""")
        write(self.base / "apps" / "ao" / "urls.py", """
from django.urls import path
from .kpis import tableau_marches_view
urlpatterns = [path('tableau-marches/', tableau_marches_view)]
""")
        write(self.base / "apps" / "ao" / "kpis.py", """
from rest_framework.response import Response

def tableau_marches_view(request):
    from .selectors import tableau_marches
    return Response(tableau_marches(request.user.company))
""")
        write(self.base / "apps" / "ao" / "selectors.py", """
def _marches_en_execution(company):
    return {'total': 0, 'montant': 0}

def tableau_marches(company):
    return {
        'en_cours': _en_cours(company),
        'echeances_dues': len(echeances_ao_dues(company)),
        'marches_en_execution': _marches_en_execution(company),
        'libelle': 'texte',
    }

def _en_cours(company):
    return {'total': 0}
""")
        self.backend = contract.BackendRoutes(self.base)
        self.backend.build()
        self.reader = shapes.ShapeReader(self.backend)
        self.route = ("api", "django", "ao", "tableau-marches")

    def tearDown(self):
        self.tmp.cleanup()

    def test_forme_traversant_le_selecteur(self):
        # L'incident exact : la vue delegue au selecteur, il faut suivre.
        forme = self.reader.shape_of_route(self.route, "get")
        self.assertEqual(forme["en_cours"], shapes.OBJET)
        self.assertEqual(forme["marches_en_execution"], shapes.OBJET)
        self.assertEqual(forme["libelle"], shapes.TEXTE)

    def test_len_est_un_nombre_pas_une_liste(self):
        # `'echeances_dues': len(...)` -> le front faisait `.map()` dessus.
        self.assertEqual(self.reader.shape_of_route(self.route, "get")["echeances_dues"],
                         shapes.NOMBRE)

    def test_forme_incertaine_reste_hors_contrat(self):
        write(self.base / "apps" / "ao" / "selectors.py",
              "def tableau_marches(company):\n    return construire(company)\n")
        backend = contract.BackendRoutes(self.base)
        backend.build()
        reader = shapes.ShapeReader(backend)
        self.assertIsNone(reader.shape_of_route(self.route, "get"))

    def test_le_verbe_http_compte(self):
        # Faux positif mesure : une vue APIView renvoie `{presets}` en GET et
        # tout autre chose en POST. Apparier le mock d'un POST a la forme du
        # GET accusait du code CORRECT.
        write(self.base / "apps" / "ao" / "urls.py", """
from django.urls import path
from .kpis import AudienceView
urlpatterns = [path('audiences/', AudienceView.as_view())]
""")
        write(self.base / "apps" / "ao" / "kpis.py", """
from rest_framework.views import APIView
from rest_framework.response import Response

class AudienceView(APIView):
    def get(self, request):
        return Response({'presets': []})

    def post(self, request):
        return Response(creer(request))
""")
        backend = contract.BackendRoutes(self.base)
        backend.build()
        reader = shapes.ShapeReader(backend)
        route = ("api", "django", "ao", "audiences")
        self.assertEqual(reader.shape_of_route(route, "get"), {"presets": shapes.LISTE})
        self.assertIsNone(reader.shape_of_route(route, "post"))

    def _forme_de_la_vue(self, source: str):
        write(self.base / "apps" / "ao" / "kpis.py", source)
        backend = contract.BackendRoutes(self.base)
        backend.build()
        return shapes.ShapeReader(backend).shape_of_route(self.route, "get")

    def test_fonction_imbriquee_ne_se_mele_pas_a_la_vue(self):
        # ACHT1993 — lot 1 L5 Chantiers (6cafbc9615) : `carte()` definie dans
        # la vue voyait ses `return` unis a ceux de la vue (cles fantomes).
        forme = self._forme_de_la_vue("""
from rest_framework.response import Response

def tableau_marches_view(request):
    def carte(x):
        return {'intervention_id': x, 'conflit': False}
    return Response({'cartes': [carte(x) for x in range(3)], 'total': 3})
""")
        self.assertEqual(forme, {"cartes": shapes.LISTE, "total": shapes.NOMBRE})

    def test_appel_a_une_fonction_locale_est_resolu(self):
        # ACHT1993 — la racine de la reponse construite par une fonction locale.
        forme = self._forme_de_la_vue("""
from rest_framework.response import Response

def tableau_marches_view(request):
    def corps():
        return {'libelle': 'texte', 'nb': len([])}
    return Response(corps())
""")
        self.assertEqual(forme, {"libelle": shapes.TEXTE, "nb": shapes.NOMBRE})

    def test_liste_de_cartes_a_la_forme_d_une_carte(self):
        # ACHT1993 — l'exemple MEME de la tache, puis ses autres ecritures :
        # la forme lue est la liste de la forme de l'element, jamais None.
        vue = """
from rest_framework.response import Response

def tableau_marches_view(request):
    def carte(x):
        return {'intervention_id': x, 'conflit': False}
    qs = request.user.interventions.all()
    %s
"""
        for corps in ("return Response([carte(x) for x in qs])",
                      "return Response(list(map(carte, qs)))",
                      "return Response(list(carte(x) for x in qs))",
                      "cartes = [carte(x) for x in qs]\n    return Response(cartes)",
                      "cartes = list(map(carte, qs))\n    return Response(cartes)",
                      "if not qs:\n        return Response({'conflit': True}, status=403)\n"
                      "    return Response([carte(x) for x in qs])"):
            with self.subTest(corps=corps):
                forme = self._forme_de_la_vue(vue % corps)
                self.assertEqual(forme, {"intervention_id": shapes.INCONNU,
                                         "conflit": shapes.BOOLEEN})
                self.assertIsInstance(forme, shapes.FormeDeListe)
        rendu = shapes.render_contract({(ROOT / "aoApi.js", "cartes"): ("/api/x", forme)})
        self.assertIn("    [liste] conflit:", rendu)

    def test_liste_incertaine_reste_hors_contrat(self):
        # ACHT1993 — une cle ajoutee en boucle, un ajout, ou un succes tantot
        # liste tantot objet : la forme lue serait fausse, donc aucune.
        vue = """
from rest_framework.response import Response

def tableau_marches_view(request):
    lignes = [{'id': x} for x in range(3)]
    %s
    return Response(lignes)
"""
        self.assertEqual(self._forme_de_la_vue(vue % "total = len(lignes)"),
                         {"id": shapes.INCONNU})
        for corps in ("for ligne in lignes:\n        ligne['rang'] = 1",
                      "for i, ligne in enumerate(lignes):\n        ligne.update(rang=i)",
                      "lignes.append({'id': 1, 'total': 2})",
                      "if request.GET:\n        return Response({'id': 1})"):
            with self.subTest(corps=corps):
                self.assertIsNone(self._forme_de_la_vue(vue % corps))

    def test_cle_d_un_refus_n_est_pas_exigee_de_l_exemple(self):
        # ACHT1993 — `{'detail': ...}` servi SEULEMENT par un 403 entre dans
        # l'union (un mock qui le porte ne rougit pas) mais est nomme cle de
        # refus : l'exemple de succes n'a pas a le porter.
        forme = self._forme_de_la_vue("""
from rest_framework import status
from rest_framework.response import Response

def tableau_marches_view(request):
    if not request.user.is_staff:
        return Response({'detail': 'Reserve.'}, status=status.HTTP_403_FORBIDDEN)
    if request.GET.get('x'):
        return Response({'detail': 'Illisible.'}, status=400)
    return Response({'total': 3})
""")
        self.assertEqual(forme, {"detail": shapes.TEXTE, "total": shapes.NOMBRE})
        self.assertEqual(forme.cles_de_refus, frozenset({"detail"}))
        contrat = {(Path("aoApi.js"), "tableauMarches"): ("/api/django/ao/tableau-marches", forme)}
        apps = self.base / "echantillons"
        write(apps / "ao" / "contract_samples" / "tableau_marches.json",
              '{"endpoint": "GET /api/django/ao/tableau-marches/",'
              ' "exemple": {}}')
        # La cle de succes omise rougit toujours ; la cle de refus, jamais.
        self.assertEqual(
            [c[4] for c in shapes.echantillons_de_contrat(contrat, apps)],
            ["total"])

    def test_cle_servie_aussi_par_un_succes_reste_exigee(self):
        # ACHT1993 — borne : `detail` rendu par un 200 n'est PAS une cle de refus.
        forme = self._forme_de_la_vue("""
from rest_framework.response import Response

def tableau_marches_view(request):
    if request.GET.get('x'):
        return Response({'detail': 'Refus.'}, status=409)
    return Response({'detail': 'Fait.', 'total': 3})
""")
        self.assertEqual(forme.cles_de_refus, frozenset())

    def test_echantillons_cadv_connus(self):
        # CADV96 (PACT10) — les quatre contrats CADV vivent sur main AVANT
        # leurs moitiés : forme seule, porteur nommé, et SANS `forme_serveur`
        # tant que la route n'est pas servie (sinon la garde rougit).
        dossier = ROOT / "backend" / "django_core" / "apps" / "crm" / "contract_samples"
        for nom, porteur in (("dispatch_permanences", "CADV104"),
                             ("experiences_cadence", "CADV33"),
                             ("lead_recontact", "CADV35"),
                             ("reactivation_seaux", "CADV32")):
            with self.subTest(nom=nom):
                document = json.loads(
                    (dossier / f"{nom}.json").read_text(encoding="utf-8"))
                self.assertRegex(document["endpoint"], shapes._ENDPOINT)
                self.assertIsInstance(document["exemple"], dict)
                self.assertIn(porteur, document["pourquoi"])
                self.assertNotIn(shapes.FORME_SERVEUR, document)


class JsObjectTests(unittest.TestCase):
    def _shape(self, source):
        code, _, masked = contract.scan_js(source)
        return shapes.js_object_shape(code, masked, source.index("{"))

    def test_natures_de_base(self):
        self.assertEqual(
            self._shape("{ a: 7, b: 'x', c: [1], d: {}, e: true }"),
            {"a": shapes.NOMBRE, "b": shapes.TEXTE, "c": shapes.LISTE,
             "d": shapes.OBJET, "e": shapes.BOOLEEN})

    def test_objets_imbriques_ne_fuient_pas(self):
        forme = self._shape("{ a: { b: 1, c: 2 }, d: 3 }")
        self.assertEqual(sorted(forme), ["a", "d"])


class MockBindingTests(unittest.TestCase):
    """Le mock est relie au module que le test declare mocker, jamais au nom seul."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        write(self.base / "api" / "importApi.js", "export default {}\n")

    def tearDown(self):
        self.tmp.cleanup()

    def test_module_mocke_resolu(self):
        test = write(self.base / "pages" / "Ecran.test.jsx", """
vi.mock('../api/importApi', () => ({ default: { dryRun } }))
const PAYLOAD = { apercu: [], total_lignes: 1 }
dryRun.mockResolvedValueOnce({ data: PAYLOAD })
""")
        found = shapes.mocked_payloads(test)
        self.assertEqual(len(found), 1)
        _, modules, name, forme = found[0]
        self.assertEqual(name, "dryRun")
        self.assertEqual({p.name for p in modules}, {"importApi.js"})
        self.assertEqual(forme, {"apercu": shapes.LISTE, "total_lignes": shapes.NOMBRE})

    def test_sans_vi_mock_aucun_controle(self):
        # Sans module declare, on ne devine pas : zero constat (c'est le
        # garde-fou qui a supprime 18 faux positifs sur 26).
        test = write(self.base / "pages" / "Autre.test.jsx",
                     "dryRun.mockResolvedValue({ data: { apercu: [] } })\n")
        self.assertEqual(shapes.mocked_payloads(test), [])


class EcranVersChampTests(unittest.TestCase):
    """PACT9 — attraper l'ecran qui lit un champ fantome SANS avoir de test.

    Le contrat AO est celui REELLEMENT publie par le depot (voir
    `docs/api-contracts.md`) : six cles, `echeances_dues` en NOMBRE,
    `marches_en_execution` en OBJET. Les ecrans ci-dessous sont des
    reconstitutions fideles de ce qui etait en production le 03/08/2026.
    """

    CONTRAT_AO = {
        "en_cours": shapes.OBJET,
        "echeances_dues": shapes.NOMBRE,
        "reussite": shapes.OBJET,
        "capacite": shapes.OBJET,
        "cautions": shapes.OBJET,
        "marches_en_execution": shapes.OBJET,
    }

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.client = write(self.base / "src" / "api" / "aoApi.js",
                            "export default { tableauMarches: () => "
                            "api.get('/ao/tableau-marches/') }\n")
        self.contrat = {(self.client.resolve(), "tableauMarches"):
                        ("/api/django/ao/tableau-marches", dict(self.CONTRAT_AO))}
        self._root, self._src = shapes.ROOT, shapes.FRONT_SRC
        shapes.ROOT = self.base
        shapes.FRONT_SRC = self.base / "src"

    def tearDown(self):
        shapes.ROOT, shapes.FRONT_SRC = self._root, self._src
        self.tmp.cleanup()

    def _constats(self, source: str, nom="DashboardPage.jsx"):
        write(self.base / "src" / "features" / "ao" / nom, source)
        return shapes.champs_fantomes(self.contrat)

    def test_reponse_en_liste_nue(self):
        # ACHT1993 — `r.data.results ?? r.data` est tolere, un mock objet non.
        (cle, (route, _)), = self.contrat.items()
        self.contrat = {cle: (route, shapes.FormeDeListe(id=shapes.INCONNU))}
        self.assertEqual(self._constats(
            "import aoApi from '../../api/aoApi'\n"
            "const r = await aoApi.tableauMarches()\n"
            "const lignes = r.data.results ?? r.data\n"), [])
        for charge, attendu in (("{ id: 1 }", ["<racine>"]), ("{ results: [] }", [])):
            with self.subTest(charge=charge), \
                    mock.patch.multiple(shapes, controles_sites_publics=lambda *a: [],
                                        echantillons_de_contrat=lambda *a, **k: [],
                                        routes_client_web=lambda *a: []):
                write(self.base / "src" / "features" / "ao" / "X.test.jsx",
                      "vi.mock('../../api/aoApi', () => ({ default: { tableauMarches } }))\n"
                      "tableauMarches.mockResolvedValue({ data: %s })\n" % charge)
                self.assertEqual([c[4] for c in shapes.analyse(self.contrat)[0]], attendu)

    ECRAN_CASSE = """
import aoApi from '../../api/aoApi'
export default function DashboardPage() {
  const { data } = useResource(() => aoApi.tableauMarches(), undefined, {
    select: (res) => res.data,
  })
  return (
    <div>
      <b>{data.ao_en_cours}</b>
      <b>{data.taux_reussite}</b>
      <b>{data.cautions_immobilisees}</b>
      <b>{data.capacite_vs_engagement}</b>
      {data.echeances_dues.map((e) => <li key={e.id}>{e.libelle}</li>)}
      <span>{data.marches_en_execution}</span>
    </div>
  )
}
"""

    def test_les_quatre_champs_fantomes_de_l_AO_sont_retrouves(self):
        champs = {c[4] for c in self._constats(self.ECRAN_CASSE)}
        self.assertLessEqual(
            {"ao_en_cours", "taux_reussite", "cautions_immobilisees",
             "capacite_vs_engagement"}, champs)

    def test_le_premier_plantage_map_sur_un_nombre_est_retrouve(self):
        motifs = {c[4]: c[5] for c in self._constats(self.ECRAN_CASSE)}
        self.assertIn("echeances_dues", motifs)
        self.assertIn("map is not a function", motifs["echeances_dues"])

    def test_le_second_plantage_objet_rendu_en_JSX_est_retrouve(self):
        motifs = {c[4]: c[5] for c in self._constats(self.ECRAN_CASSE)}
        self.assertIn("marches_en_execution", motifs)
        self.assertIn("not valid as a React child",
                      motifs["marches_en_execution"])

    def test_l_ecran_CORRIGE_ne_produit_aucun_constat(self):
        # Le meme ecran, tel qu'il est aujourd'hui : zero constat. Une garde
        # qui rougirait ici serait desactivee dans la semaine.
        correct = """
import aoApi from '../../api/aoApi'
export default function DashboardPage() {
  const { data } = useResource(() => aoApi.tableauMarches(), undefined, {
    select: (res) => res.data,
  })
  const enCours = data.en_cours ?? {}
  const reussite = data.reussite ?? {}
  const cautions = data.cautions ?? {}
  const marches = data.marches_en_execution ?? {}
  const capacite = data.capacite ?? {}
  return <b>{entier(data.echeances_dues)}{enCours.total}{reussite.gagnes}
    {cautions.nombre}{marches.total}{capacite.ecart_modules}</b>
}
"""
        self.assertEqual(self._constats(correct), [])

    # ── Les trois faux positifs que l'appariement par NOM produisait ────────
    def test_homonymie_un_champ_du_MEME_nom_sur_un_AUTRE_endpoint(self):
        # POS, paie et flotte publient tous un champ `total` : apparier par nom
        # de champ tombait sous 10 % de precision. Ici l'ecran lit `total` sur
        # un endpoint QUI NE PORTE PAS DE CONTRAT -> aucun constat, jamais.
        autre = """
import posApi from '../../api/posApi'
export default function Caisse() {
  const { data } = useResource(() => posApi.tableauCaisse(), undefined, {
    select: (res) => res.data,
  })
  return <b>{data.total}{data.echeances_dues}</b>
}
"""
        write(self.base / "src" / "api" / "posApi.js", "export default {}\n")
        self.assertEqual(self._constats(autre, nom="Caisse.jsx"), [])

    def test_un_nom_de_variable_aussi_utilise_comme_parametre_est_abandonne(self):
        # LE piege mesure : `const r = await aoApi.tableauMarches()` lie `r`,
        # mais `.then((r) => r.data.results)` ailleurs dans le MEME fichier
        # designe un AUTRE endpoint. Cinq faux positifs sur cinq (ged, audit,
        # ia, monitoring, ventes) venaient de la.
        ambigu = """
import aoApi from '../../api/aoApi'
export default function Ecran() {
  const charger = async () => {
    const r = await aoApi.tableauMarches()
    setStats(r.data.en_cours)
  }
  autreApi.getAcls().then((r) => setEntries(r.data?.results ?? []))
}
"""
        self.assertEqual(self._constats(ambigu, nom="Ecran.jsx"), [])

    def test_sans_select_data_on_n_apparie_pas(self):
        # Sans `select: (r) => r.data`, la variable porte peut-etre la reponse
        # axios entiere : accuser reviendrait a deviner.
        sans_select = """
import aoApi from '../../api/aoApi'
export default function Ecran() {
  const { data } = useResource(() => aoApi.tableauMarches())
  return <b>{data.champ_invente}</b>
}
"""
        self.assertEqual(self._constats(sans_select, nom="Ecran.jsx"), [])

    def test_une_variable_liee_deux_fois_est_abandonnee(self):
        deux_fois = """
import aoApi from '../../api/aoApi'
function A() {
  const { data } = useResource(() => aoApi.tableauMarches(), undefined, {
    select: (res) => res.data,
  })
  return <b>{data.champ_invente}</b>
}
function B() {
  const { data } = useResource(() => autreApi.autre(), undefined, {
    select: (res) => res.data,
  })
  return <b>{data.autre_champ}</b>
}
"""
        self.assertEqual(self._constats(deux_fois, nom="Deux.jsx"), [])

    def test_le_depot_reel_ne_produit_AUCUN_constat(self):
        # L'exigence de PACT9 : zero faux positif. Cette garde n'est livrable
        # qu'a cette condition — une garde bruyante sera desactivee, et la
        # recidive serait la cinquieme.
        shapes.ROOT, shapes.FRONT_SRC = self._root, self._src
        try:
            constats = shapes.champs_fantomes(contrat_reel())
        finally:
            shapes.ROOT = self.base
            shapes.FRONT_SRC = self.base / "src"
        self.assertEqual(constats, [], f"faux positifs PACT9 : {constats}")


class EchantillonDeContratTests(unittest.TestCase):
    """PACT10 — l'exemple partage derive du serveur, ou il rougit.

    Un exemple qui pourrit dans son coin serait pire que pas d'exemple du tout :
    les deux moities le liraient en croyant lire le serveur.
    """

    ROUTE = "/api/django/ao/tableau-marches"
    CONTRAT = {(Path("aoApi.js"), "tableauMarches"): (
        ROUTE, {"en_cours": shapes.OBJET, "echeances_dues": shapes.NOMBRE})}

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.apps = Path(self.tmp.name) / "apps"

    def tearDown(self):
        self.tmp.cleanup()

    def _constats(self, document: str):
        write(self.apps / "ao" / "contract_samples" / "tableau_marches.json",
              document)
        return shapes.echantillons_de_contrat(self.CONTRAT, self.apps)

    def test_un_exemple_conforme_ne_produit_rien(self):
        self.assertEqual(self._constats(
            '{"endpoint": "GET /api/django/ao/tableau-marches/",'
            ' "exemple": {"en_cours": {"total": 3}, "echeances_dues": 2}}'), [])

    def test_une_cle_inventee_par_l_exemple_rougit(self):
        constats = self._constats(
            '{"endpoint": "GET /api/django/ao/tableau-marches/",'
            ' "exemple": {"en_cours": {}, "echeances_dues": 2, "ao_en_cours": 7}}')
        self.assertEqual([c[4] for c in constats], ["ao_en_cours"])

    def test_une_cle_omise_par_l_exemple_rougit(self):
        # Un exemple incomplet laisse un champ HORS contrat : la moitie qui le
        # lit croit que le champ n'existe pas.
        constats = self._constats(
            '{"endpoint": "GET /api/django/ao/tableau-marches/",'
            ' "exemple": {"en_cours": {}}}')
        self.assertEqual([c[4] for c in constats], ["echeances_dues"])

    def test_un_exemple_d_element_n_est_pas_confronte_a_la_carte(self):
        # ACHT1993 — `visites/calendrier_visite.json` decrit UN element du
        # tableau `events` : aucune de ses cles n'est a la racine de la reponse.
        # Declare `forme_serveur: element`, il n'est plus compare ; sans la
        # declaration, ou `partielle`, il rougit toujours.
        partiel = ('"endpoint": "GET /api/django/ao/tableau-marches/",'
                   ' "exemple": {"type": "visite", "id": 7}}')
        self.assertEqual(
            self._constats('{"forme_serveur": "element", ' + partiel), [])
        for tete in ('{', '{"forme_serveur": "partielle", '):
            self.assertEqual(
                sorted(c[4] for c in self._constats(tete + partiel)),
                ["echeances_dues", "en_cours", "id", "type"])

    def test_une_nature_incompatible_rougit(self):
        # LE plantage du 03/08 : `echeances_dues` est un NOMBRE cote serveur,
        # une LISTE dans la charge utile inventee par le frontend.
        constats = self._constats(
            '{"endpoint": "GET /api/django/ao/tableau-marches/",'
            ' "exemple": {"en_cours": {}, "echeances_dues": []}}')
        self.assertEqual(len(constats), 1)
        self.assertIn("en nombre", constats[0][5])
        self.assertIn("en liste", constats[0][5])

    def test_un_endpoint_hors_contrat_ne_rougit_jamais(self):
        # Un doute ne rougit JAMAIS : la forme de cet endpoint n'est pas
        # certaine statiquement, donc on n'accuse pas son exemple.
        self.assertEqual(self._constats(
            '{"endpoint": "GET /api/django/ao/inconnu/",'
            ' "exemple": {"quoi": 1}}'), [])

    def test_un_fichier_malforme_rougit_avec_le_format_attendu(self):
        constats = self._constats('{"exemple": {}}')
        self.assertEqual(len(constats), 1)
        self.assertIn("contract_samples/README.md", constats[0][5])

    def test_l_echantillon_pilote_du_depot_est_conforme(self):
        # Pilote realigne SOLMVP42 (2026-09-21) : le pilote d'origine de PACT10
        # (`apps/ao/contract_samples/tableau_marches.json`) est parti avec `ao`
        # (Groupe SOLMVP) ; `apps/calepinage/contract_samples/
        # parametres_calepinage.json` (CAL45) porte le meme role sur une app
        # gardee — un contract_samples/ reellement importe par un test reel.
        fichiers = shapes.fichiers_echantillons()
        self.assertTrue(
            any(f.name == "parametres_calepinage.json" for f in fichiers),
            "l'echantillon pilote calepinage a disparu")
        self.assertEqual(shapes.echantillons_de_contrat(contrat_reel()), [])


# ===========================================================================
# QJR228 — L'ECHANTILLON DECLARE COMPLET EST CONFRONTE AU SERVEUR
# ===========================================================================

VUE_ENVELOPPEE = """
from rest_framework.response import Response


def _noindex(response):
    response['X-Robots-Tag'] = 'noindex, nofollow'
    return response


def _not_found():
    return _noindex(Response({'detail': 'expire'}, status=404))


def proposal_data(request, token):
    if token is None:
        return _not_found()
    payload = {
        'reference': 'DEV-1',
        %s: 'Amine',
        'accepted': False,
    }
    payload['offres_tailles'] = _tailles(token)
    return _noindex(Response(payload))
"""

URLS_PUBLIQUES = """
from django.urls import path
from .public_views import proposal_data
urlpatterns = [path('proposal/<str:token>/data/', proposal_data)]
"""

RACINE_PUBLIQUE = """
from django.urls import include, path
urlpatterns = [path('api/django/', include([
    path('public/', include('apps.ventes.public_urls'))]))]
"""

ROUTE_PUBLIQUE = ("api", "django", "public", "proposal", contract.ANY, "data")
CHEMIN_PUBLIC = "/api/django/public/proposal/<token>/data/"


class EnveloppeTransparenteTests(unittest.TestCase):
    """QJR228 (a) — `return _noindex(Response(payload))` devient lisible.

    C'est CE detail qui laissait `proposal_data` — la principale charge utile
    client de la page proposition — hors de toute forme connue : une seule des
    trois sorties de la vue etait illisible, et la regle « si UN return n'est
    pas lisible, la forme entiere est incertaine » emportait tout le reste.
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        write(self.base / "erp_agentique" / "urls.py", RACINE_PUBLIQUE)
        write(self.base / "apps" / "ventes" / "public_urls.py", URLS_PUBLIQUES)

    def _lecteur(self, source: str, enveloppes: bool = True):
        write(self.base / "apps" / "ventes" / "public_views.py", source)
        backend = contract.BackendRoutes(self.base)
        backend.build()
        return shapes.ShapeReader(backend, enveloppes=enveloppes)

    def test_l_enveloppe_est_traversee(self):
        forme = self._lecteur(VUE_ENVELOPPEE % "'client_name'").shape_of_route(
            ROUTE_PUBLIQUE, "get")
        # Les cles du payload ET le `detail` de la sortie 404 : la forme est
        # l'UNION de tout ce que la vue peut renvoyer (convention du script,
        # cf. `etude_horaire.json`).
        self.assertEqual(sorted(forme), [
            "accepted", "client_name", "detail", "offres_tailles", "reference"])
        self.assertEqual(forme["accepted"], shapes.BOOLEEN)
        self.assertEqual(forme["reference"], shapes.TEXTE)

    def test_l_extension_est_OPT_IN(self):
        # Controle negatif : allumee partout, elle deplacerait le contrat
        # versionne et reveillerait des constats etrangers a QJR228. Eteinte,
        # le lecteur se comporte EXACTEMENT comme avant.
        self.assertIsNone(
            self._lecteur(VUE_ENVELOPPEE % "'client_name'",
                          enveloppes=False).shape_of_route(ROUTE_PUBLIQUE, "get"))

    def test_une_fonction_qui_N_EST_PAS_une_enveloppe_reste_illisible(self):
        # Un doute ne rougit jamais : `_noindex` ne rend pas son parametre.
        source = VUE_ENVELOPPEE % "'client_name'"
        source = source.replace("    return response\n",
                                "    return habillage\n")
        self.assertIsNone(self._lecteur(source).shape_of_route(
            ROUTE_PUBLIQUE, "get"))


class EchantillonDeclareCompletTests(unittest.TestCase):
    """QJR228 (b) — `forme_serveur: complete` sort du chemin « doute -> vert ».

    Le test central est `test_un_renommage_de_cle_serveur_rougit` : c'est la
    seule preuve qui compte — avant cette tache, renommer une cle du serveur
    ne faisait rougir ABSOLUMENT RIEN sur cette route.
    """

    EXEMPLE = ('{"endpoint": "GET %s", %s"exemple": {"reference": "DEV-1", '
               '"client_name": "Amine", "accepted": false, '
               '"offres_tailles": {}, "detail": null}}')

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        write(self.base / "erp_agentique" / "urls.py", RACINE_PUBLIQUE)
        write(self.base / "apps" / "ventes" / "public_urls.py", URLS_PUBLIQUES)

    def _constats(self, cle_serveur="'client_name'", declaration="complete",
                  exemple=None, avec_lecteur=True):
        write(self.base / "apps" / "ventes" / "public_views.py",
              VUE_ENVELOPPEE % cle_serveur)
        entete = "" if declaration is None else \
            f'"forme_serveur": "{declaration}", '
        write(self.base / "apps" / "ventes" / "contract_samples" /
              "proposal_data.json",
              exemple if exemple is not None
              else self.EXEMPLE % (CHEMIN_PUBLIC, entete))
        lecteur = None
        if avec_lecteur:
            backend = contract.BackendRoutes(self.base)
            backend.build()
            lecteur = shapes.lecteur_serveur_des_echantillons(backend)
        return shapes.echantillons_de_contrat(
            {}, self.base / "apps", lecteur_serveur=lecteur)

    def test_un_echantillon_conforme_ne_produit_rien(self):
        self.assertEqual(self._constats(), [])

    def test_un_renommage_de_cle_serveur_rougit(self):
        # LE point de QJR228. Le serveur rend desormais `nom_client` ; personne
        # n'a touche a l'echantillon ni a la page qui le lit.
        constats = self._constats(cle_serveur="'nom_client'")
        self.assertEqual(sorted(c[4] for c in constats),
                         ["client_name", "nom_client"])
        motifs = {c[4]: c[5] for c in constats}
        self.assertIn("ne renvoie PAS", motifs["client_name"])
        self.assertIn("l'OMET", motifs["nom_client"])

    def test_sans_declaration_l_echantillon_reste_hors_controle(self):
        # Les SEPT echantillons partiels qui partagent cet `endpoint`
        # (`offres_tailles.json`…) gardent EXACTEMENT le comportement d'avant.
        self.assertEqual(
            self._constats(cle_serveur="'nom_client'", declaration=None), [])

    def test_une_declaration_partielle_explicite_ne_rougit_pas(self):
        self.assertEqual(
            self._constats(cle_serveur="'nom_client'", declaration="partielle"),
            [])

    def test_une_valeur_de_declaration_inconnue_rougit(self):
        constats = self._constats(declaration="oui")
        self.assertEqual([c[4] for c in constats], ["forme_serveur"])
        self.assertIn("'complete'", constats[0][5])
        self.assertIn("'partielle'", constats[0][5])

    def test_un_echantillon_complet_dont_la_VUE_est_illisible_rougit(self):
        # Une declaration qui ne verifie plus rien est un CONSTAT, jamais un
        # silence : c'est ce qui l'empeche de s'eteindre au prochain
        # refactoring de la vue.
        write(self.base / "apps" / "ventes" / "public_views.py",
              "def proposal_data(request, token):\n    return construire(token)\n")
        write(self.base / "apps" / "ventes" / "contract_samples" /
              "proposal_data.json",
              self.EXEMPLE % (CHEMIN_PUBLIC, '"forme_serveur": "complete", '))
        backend = contract.BackendRoutes(self.base)
        backend.build()
        constats = shapes.echantillons_de_contrat(
            {}, self.base / "apps",
            lecteur_serveur=shapes.lecteur_serveur_des_echantillons(backend))
        self.assertEqual([c[4] for c in constats], ["forme_serveur"])
        self.assertIn("n'est pas lisible statiquement", constats[0][5])

    def test_sans_lecteur_serveur_la_declaration_reste_sans_effet(self):
        # Un appelant qui APPORTE ses formes (les tests du script) n'a pas
        # balaye le backend : un doute ne rougit jamais.
        self.assertEqual(
            self._constats(cle_serveur="'nom_client'", avec_lecteur=False), [])

    def test_un_chemin_a_parametre_django_est_resolu(self):
        # `normalise_call` ne connaissait que le trou du frontend : `<token>`,
        # `<int:pk>` et `{id}` etaient refuses en bloc.
        for chemin, attendu in (
                ("/api/django/public/proposal/<token>/data/", ROUTE_PUBLIQUE),
                ("/api/django/public/proposal/<str:token>/data/", ROUTE_PUBLIQUE),
                ("/api/django/public/proposal/{id}/data/", ROUTE_PUBLIQUE)):
            self.assertEqual(shapes.route_serveur(chemin), attendu, chemin)


class ProposalDataSousContratTests(unittest.TestCase):
    """QJR228 sur le VRAI depot : `proposal_data.json` est bien confronte."""

    FICHIER = (ROOT / "backend" / "django_core" / "apps" / "ventes"
               / "contract_samples" / "proposal_data.json")

    def _document(self):
        import json
        return json.loads(self.FICHIER.read_text(encoding="utf-8"))

    def test_l_echantillon_se_declare_complet(self):
        self.assertEqual(self._document().get(shapes.FORME_SERVEUR),
                         shapes.FORME_COMPLETE)

    def test_la_vue_publique_est_desormais_LISIBLE(self):
        forme = contrat_complet_reel()[3]("GET", CHEMIN_PUBLIC)
        self.assertTrue(forme, "la forme serveur de proposal_data est perdue : "
                               "l'echantillon retomberait dans « doute -> vert »")
        self.assertEqual(sorted(forme), sorted(self._document()["exemple"]))

    def test_un_renommage_de_cle_serveur_SIMULE_rougit(self):
        # Simulation fidele d'un renommage cote serveur : la forme lue perd
        # `client_name` et gagne `nom_client`, l'echantillon ne bouge pas.
        reelle = dict(contrat_complet_reel()[3]("GET", CHEMIN_PUBLIC))
        self.assertIn("client_name", reelle)
        reelle["nom_client"] = reelle.pop("client_name")
        constats = shapes.echantillons_de_contrat(
            {}, lecteur_serveur=lambda verbe, chemin: reelle)
        champs = {c[4] for c in constats if c[2] == "proposal_data"}
        self.assertEqual(champs, {"client_name", "nom_client"})

    def test_le_depot_reel_ne_produit_aucun_constat(self):
        shapes_reelles, _, _, lecteur = contrat_complet_reel()
        self.assertEqual(
            shapes.echantillons_de_contrat(shapes_reelles,
                                           lecteur_serveur=lecteur), [])
        self.assertEqual(
            shapes.echantillons_de_contrat(shapes_reelles,
                                           racine=shapes.WEB_ROOT,
                                           lecteur_serveur=lecteur), [])


class MocksLitterauxTests(unittest.TestCase):
    """PACT13 — un mock écrit à la main est une DEUXIÈME source de vérité.

    Dès que l'endpoint porte un exemple committé (PACT10), le test l'importe.
    """

    ROUTE = "/api/django/ao/tableau-marches"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.apps = self.base / "apps"
        write(self.apps / "ao" / "contract_samples" / "tableau_marches.json",
              '{"endpoint": "GET /api/django/ao/tableau-marches/",'
              ' "exemple": {"echeances_dues": 2}}')
        self.client = write(self.base / "src" / "api" / "aoApi.js", "\n")
        self.contrat = {(self.client.resolve(), "tableauMarches"):
                        (self.ROUTE, {"echeances_dues": shapes.NOMBRE})}
        self._root, self._src = shapes.ROOT, shapes.FRONT_SRC
        shapes.ROOT, shapes.FRONT_SRC = self.base, self.base / "src"

    def tearDown(self):
        shapes.ROOT, shapes.FRONT_SRC = self._root, self._src
        self.tmp.cleanup()

    def _constats(self, source: str):
        write(self.base / "src" / "features" / "ao" / "DashboardPage.test.jsx",
              source)
        return shapes.mocks_litteraux_sous_contrat(self.contrat, self.apps)

    TEST_LITTERAL = """
vi.mock('../../api/aoApi', () => ({ default: { tableauMarches } }))
const PAYLOAD = { ao_en_cours: 7, echeances_dues: [1, 2] }
tableauMarches.mockResolvedValue({ data: PAYLOAD })
"""

    def test_une_charge_utile_ecrite_a_la_main_est_REFUSEE(self):
        constats = self._constats(self.TEST_LITTERAL)
        self.assertEqual(len(constats), 1)
        motif = constats[0][5]
        self.assertIn("ECRITE A LA MAIN", motif)

    def test_le_message_NOMME_la_fixture_a_importer(self):
        # Une garde qui refuse sans dire par quoi remplacer est une garde qu'on
        # contourne. Le message porte l'import ET l'appel exacts.
        motif = self._constats(self.TEST_LITTERAL)[0][5]
        self.assertIn(shapes.FIXTURE_CONTRAT, motif)
        self.assertIn("reponseContrat('ao', 'tableau_marches')", motif)
        self.assertIn("contract_samples/tableau_marches.json", motif)

    def test_un_test_qui_IMPORTE_la_fixture_passe(self):
        source = (
            "import { reponseContrat } from '../../test/fixtures/contractSamples'\n"
            + self.TEST_LITTERAL)
        self.assertEqual(self._constats(source), [])

    def test_un_exemple_d_ELEMENT_n_oblige_aucun_test_a_l_importer(self):
        # ACHT1993 — un morceau de reponse ne remplace pas la reponse.
        write(self.apps / "ao" / "contract_samples" / "tableau_marches.json",
              '{"endpoint": "GET /api/django/ao/tableau-marches/",'
              ' "forme_serveur": "element", "exemple": {"echeances_dues": 2}}')
        self.assertEqual(self._constats(self.TEST_LITTERAL), [])

    def test_un_test_qui_importe_le_JSON_de_l_exemple_passe(self):
        # ACHT1993 — l'import direct du document committe de CETTE route vaut
        # la fixture ; l'import d'un AUTRE exemple ne protege pas.
        direct = ("import EX from '../../../../backend/django_core/apps/ao/"
                  "contract_samples/tableau_marches.json'\n")
        self.assertEqual(self._constats(direct + self.TEST_LITTERAL), [])
        autre = direct.replace("tableau_marches.json", "autre.json")
        self.assertEqual(len(self._constats(autre + self.TEST_LITTERAL)), 1)

    def test_un_endpoint_SANS_exemple_committe_n_est_jamais_refuse(self):
        # Portée délibérée : exiger une fixture qui n'existe pas serait
        # commander du travail impossible. La migration se fait app par app.
        contrat = {(self.client.resolve(), "autreFonction"):
                   ("/api/django/ao/autre", {"x": shapes.NOMBRE})}
        write(self.base / "src" / "features" / "ao" / "Autre.test.jsx",
              "vi.mock('../../api/aoApi', () => ({ default: { autreFonction } }))\n"
              "autreFonction.mockResolvedValue({ data: { x: 1 } })\n")
        self.assertEqual(
            shapes.mocks_litteraux_sous_contrat(contrat, self.apps), [])

    def test_le_depot_reel_ne_produit_aucun_constat(self):
        # Le module pilote AO est migré : la garde doit être verte, sinon elle
        # commande une migration qui n'a pas de fixture.
        shapes.ROOT, shapes.FRONT_SRC = self._root, self._src
        try:
            constats = shapes.mocks_litteraux_sous_contrat(contrat_reel())
        finally:
            shapes.ROOT, shapes.FRONT_SRC = self.base, self.base / "src"
        self.assertEqual(constats, [], f"tests à migrer (PACT13) : {constats}")

    def test_le_pilote_AO_importe_bien_la_fixture(self):
        # Pilote realigne SOLMVP42 (2026-09-21) : `features/ao/DashboardPage.
        # test.jsx` est parti avec `ao` (Groupe SOLMVP) ; `features/calepinage/
        # Bibliotheque.test.jsx` importe reellement le contrat
        # `parametres_calepinage` (voir le test soeur ci-dessus), meme role.
        pilote = (self._root / "frontend" / "src" / "features" / "calepinage"
                  / "Bibliotheque.test.jsx")
        source = pilote.read_text(encoding="utf-8")
        self.assertIn(shapes.FIXTURE_CONTRAT, source)
        self.assertIn("exempleContrat('calepinage', 'parametres_calepinage')", source)
        # La charge utile ne doit plus être retapée dans le fichier.
        self.assertNotIn("const PAYLOAD = {", source)


class LecteurEtenduTests(unittest.TestCase):
    """PACT175 — les 3 classes d'endpoints agreges qui echappaient au lecteur.

    Chaque extension est verifiee DANS LES DEUX SENS : la forme est desormais
    lue (contrôle positif) ET une forme reellement incertaine reste HORS
    contrat (contrôle negatif) — un lecteur trop bavard produirait des rouges
    sur du code correct, ce qui tuerait la garde.
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        write(self.base / "erp_agentique" / "urls.py", """
from django.urls import include, path
urlpatterns = [path('api/django/', include([path('rh/', include('apps.rh.urls'))]))]
""")

    def _lecteur(self):
        backend = contract.BackendRoutes(self.base)
        backend.build()
        return shapes.ShapeReader(backend)

    # -- (a) route de liste / de detail d'un routeur DRF -------------------
    def _viewset(self, corps: str):
        write(self.base / "apps" / "rh" / "urls.py", """
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import RecrutementStatistiquesViewSet
router = DefaultRouter()
router.register(r'recrutement/statistiques', RecrutementStatistiquesViewSet,
                basename='rh-recrutement-statistiques')
urlpatterns = [path('', include(router.urls))]
""")
        write(self.base / "apps" / "rh" / "views.py",
              "from rest_framework import viewsets\n"
              "from rest_framework.response import Response\n"
              "from . import selectors\n\n"
              "class RecrutementStatistiquesViewSet(viewsets.ViewSet):\n" + corps)
        write(self.base / "apps" / "rh" / "selectors.py", """
def stats_recrutement(company, debut=None, fin=None):
    return {
        'delai_embauche_moyen_jours': 0,
        'entonnoir': [],
        'candidatures_par_ouverture': [],
        'sources': [],
    }
""")
        return self._lecteur()

    def test_l5s172_une_action_a_deux_verbes_rend_la_forme_du_verbe_demande(self):
        lecteur = self._viewset(
            "    @action(detail=False, methods=['get', 'post'], url_path='absences')\n"
            "    def absences(self, request):\n"
            "        if request.method == 'GET':\n"
            "            return Response({'absences': []})\n"
            "        return Response({'absence': {}, 'reportees': 0}, status=201)\n\n"
            "    @action(detail=False, methods=['get', 'post'], url_path='melange')\n"
            "    def melange(self, request):\n"
            "        if request.method == 'GET' and request.user:\n"
            "            return Response({'a': 1})\n"
            "        return Response({'b': 1})\n")
        base = ("api", "django", "rh", "recrutement", "statistiques")
        self.assertEqual(set(lecteur.shape_of_route(base + ("absences",), "get")), {"absences"})
        self.assertEqual(set(lecteur.shape_of_route(base + ("absences",), "post")), {"absence", "reportees"})
        # Une condition composee n'est pas un tri par verbe : l'union reste (jamais un faux rouge).
        self.assertEqual(set(lecteur.shape_of_route(base + ("melange",), "get")), {"a", "b"})

    def test_a_viewset_d_agregation_servant_depuis_list(self):
        # L'endpoint du defaut FONDATEUR : `_expand_router` ne remplissait
        # `views` que pour les `@action`, donc AUCUNE vue n'etait associee a la
        # route de liste d'un `viewsets.ViewSet` d'agregation.
        lecteur = self._viewset(
            "    def list(self, request):\n"
            "        data = selectors.stats_recrutement(request.user.company)\n"
            "        return Response(data)\n")
        forme = lecteur.shape_of_route(
            ("api", "django", "rh", "recrutement", "statistiques"), "get")
        self.assertEqual(sorted(forme), [
            "candidatures_par_ouverture", "delai_embauche_moyen_jours",
            "entonnoir", "sources"])

    def test_a_le_verbe_http_choisit_la_methode_drf(self):
        lecteur = self._viewset(
            "    def list(self, request):\n"
            "        return Response({'liste': []})\n\n"
            "    def create(self, request):\n"
            "        return Response({'cree': 1})\n")
        base = ("api", "django", "rh", "recrutement", "statistiques")
        self.assertEqual(lecteur.shape_of_route(base, "get"), {"liste": shapes.LISTE})
        self.assertEqual(lecteur.shape_of_route(base, "post"), {"cree": shapes.NOMBRE})

    def test_a_la_route_de_detail_lit_retrieve(self):
        lecteur = self._viewset(
            "    def retrieve(self, request, pk=None):\n"
            "        return Response({'detail_kpi': 1})\n")
        base = ("api", "django", "rh", "recrutement", "statistiques")
        self.assertEqual(lecteur.shape_of_route(base + (contract.ANY,), "get"),
                         {"detail_kpi": shapes.NOMBRE})

    def test_a_negatif_un_modelviewset_ordinaire_reste_hors_contrat(self):
        # Un ViewSet qui n'ECRIT pas `list()` sert un serializer : sa forme
        # n'est pas un dictionnaire litteral, elle reste incertaine ici.
        lecteur = self._viewset("    pass\n")
        self.assertIsNone(lecteur.shape_of_route(
            ("api", "django", "rh", "recrutement", "statistiques"), "get"))

    # -- (b) `data = selectors.foo(...)` puis `return Response(data)` ------
    def _vue_fonction(self, corps: str, selecteurs: str = None):
        write(self.base / "apps" / "rh" / "urls.py", """
from django.urls import path
from .views import bilan
urlpatterns = [path('bilan/', bilan)]
""")
        write(self.base / "apps" / "rh" / "views.py",
              "from rest_framework.response import Response\n"
              "from . import selectors\n\n"
              "def bilan(request):\n" + corps)
        write(self.base / "apps" / "rh" / "selectors.py", selecteurs or """
def calculer(company):
    return {'effectif': 0, 'masse_salariale': 0}
""")
        return self._lecteur()

    def test_b_alias_de_module_et_affectation_intermediaire(self):
        lecteur = self._vue_fonction(
            "    data = selectors.calculer(request.user.company)\n"
            "    return Response(data)\n")
        self.assertEqual(
            sorted(lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get")),
            ["effectif", "masse_salariale"])

    def test_b_negatif_une_variable_reaffectee_reste_incertaine(self):
        lecteur = self._vue_fonction(
            "    data = selectors.calculer(request.user.company)\n"
            "    data = enrichir(data)\n"
            "    return Response(data)\n")
        self.assertIsNone(lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get"))

    def test_b_negatif_alias_inconnu(self):
        # `autre` n'est importe nulle part : on ne devine pas le module.
        lecteur = self._vue_fonction(
            "    data = autre.calculer(request.user.company)\n"
            "    return Response(data)\n")
        self.assertIsNone(lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get"))

    def test_b_negatif_selecteur_dont_la_forme_n_est_pas_litterale(self):
        lecteur = self._vue_fonction(
            "    data = selectors.calculer(request.user.company)\n"
            "    return Response(data)\n",
            selecteurs="def calculer(company):\n    return construire(company)\n")
        self.assertIsNone(lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get"))

    # -- (c) dictionnaire mute apres construction -------------------------
    def test_c_cles_de_subscript_litterales_absorbees(self):
        # La forme exacte d'apps/publicapi/views.py : `payload = {…}` puis
        # `payload['devis_reference'] = …` sous condition.
        lecteur = self._vue_fonction(
            "    payload = {'mode': 'lead', 'lead_id': 1}\n"
            "    if True:\n"
            "        payload['devis_id'] = 2\n"
            "        payload['devis_reference'] = 'DV-1'\n"
            "    return Response(payload)\n")
        forme = lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get")
        self.assertEqual(sorted(forme),
                         ["devis_id", "devis_reference", "lead_id", "mode"])
        self.assertEqual(forme["devis_reference"], shapes.TEXTE)

    def test_c_negatif_cle_dynamique_rend_la_forme_incertaine(self):
        # `out[cle] = …` dans une boucle : la forme n'est PAS connaissable, et
        # la publier partiellement accuserait un ecran correct.
        lecteur = self._vue_fonction(
            "    out = {'detail': 'ok'}\n"
            "    for cle in ('devis', 'facture'):\n"
            "        out[cle] = 1\n"
            "    return Response(out)\n")
        self.assertIsNone(lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get"))

    def test_c_negatif_update_rend_la_forme_incertaine(self):
        lecteur = self._vue_fonction(
            "    payload = {'mode': 'lead'}\n"
            "    payload.update(extra)\n"
            "    return Response(payload)\n")
        self.assertIsNone(lecteur.shape_of_route(("api", "django", "rh", "bilan"), "get"))


class SerialiseurTests(unittest.TestCase):
    """PACT177 — les ressources servies par un serialiseur DRF.

    Le contrat de forme ne couvrait que les vues renvoyant un dictionnaire
    LITTERAL : les ressources (`EngineAction`, `AssumptionNode`, …) en etaient
    absentes, alors que c'est LA que vit le vocabulaire qu'un ecran invente.
    """

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        write(self.base / "erp_agentique" / "urls.py", """
from django.urls import include, path
urlpatterns = [path('api/django/', include([
    path('adsengine/', include('apps.adsengine.urls')),
]))]
""")
        write(self.base / "apps" / "adsengine" / "urls.py", """
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import EngineActionViewSet
router = DefaultRouter()
router.register(r'actions', EngineActionViewSet, basename='engine-action')
urlpatterns = [path('', include(router.urls))]
""")
        write(self.base / "apps" / "adsengine" / "models.py", """
from django.db import models


class EngineAction(models.Model):
    class Statut(models.TextChoices):
        PROPOSEE = 'proposee', 'Proposee'
        APPLIQUEE = 'appliquee', 'Appliquee'

    class Kind(models.TextChoices):
        PAUSE = 'pause', 'Pause'
        RENAME = 'rename', 'Renommer'

    kind = models.CharField(max_length=32, choices=Kind.choices)
    status = models.CharField(max_length=12, choices=Statut.choices)
    reason_fr = models.TextField()
""")
        write(self.base / "apps" / "adsengine" / "serializers.py", """
from rest_framework import serializers
from .models import EngineAction


class EngineActionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EngineAction
        fields = ['id', 'kind', 'status', 'reason_fr']
""")

    def _vues(self, corps: str):
        write(self.base / "apps" / "adsengine" / "views.py",
              "from rest_framework import viewsets\n"
              "from .models import EngineAction\n"
              "from .serializers import EngineActionSerializer\n\n"
              "class EngineActionViewSet(viewsets.ModelViewSet):\n" + corps)
        backend = contract.BackendRoutes(self.base)
        backend.build()
        return shapes.SerializerReader(backend)

    ROUTE = ("api", "django", "adsengine", "actions")

    def test_champs_exposes_et_valeurs_des_choix(self):
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n")
        contrat = lecteur.contrat_de_route(self.ROUTE)
        self.assertIsNotNone(contrat)
        serialiseur, champs, choix = contrat
        self.assertEqual(serialiseur, "EngineActionSerializer")
        self.assertEqual(champs, ["id", "kind", "reason_fr", "status"])
        self.assertEqual(choix["kind"], ["pause", "rename"])
        self.assertEqual(choix["status"], ["appliquee", "proposee"])

    def test_choix_d_une_enumeration_imbriquee_dans_une_classe_importee(self):
        """L5F-057 — `choices=Dossier.Canal.choices`, `Dossier` venant d'un
        autre module : deplacer le modele ne doit pas effacer ses valeurs."""
        write(self.base / "apps" / "adsengine" / "dossier.py", """
from django.db import models


class Dossier(models.Model):
    class Canal(models.TextChoices):
        SITE = 'site', 'Site'
        APPEL = 'appel', 'Appel'
""")
        write(self.base / "apps" / "adsengine" / "models.py", """
from django.db import models
from .dossier import Dossier


class EngineAction(models.Model):
    kind = models.CharField(max_length=32, choices=Dossier.Canal.choices)
    status = models.CharField(max_length=12, choices=Dossier.Inconnu.choices)
    reason_fr = models.TextField()
""")
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n")
        _, _, choix = lecteur.contrat_de_route(self.ROUTE)
        self.assertEqual(choix, {"kind": ["appel", "site"]})

    def test_la_route_de_detail_porte_le_meme_contrat(self):
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n")
        self.assertEqual(lecteur.contrat_de_route(self.ROUTE + (contract.ANY,)),
                         lecteur.contrat_de_route(self.ROUTE))

    def test_negatif_get_serializer_class_dynamique(self):
        # Anti-faux-positif : une source non figee reste HORS contrat.
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n\n"
            "    def get_serializer_class(self):\n"
            "        return EngineActionSerializer\n")
        self.assertIsNone(lecteur.contrat_de_route(self.ROUTE))

    def test_negatif_fields_all(self):
        write(self.base / "apps" / "adsengine" / "serializers.py", """
from rest_framework import serializers
from .models import EngineAction


class EngineActionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EngineAction
        fields = '__all__'
""")
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n")
        self.assertIsNone(lecteur.contrat_de_route(self.ROUTE))

    def test_negatif_exclude(self):
        write(self.base / "apps" / "adsengine" / "serializers.py", """
from rest_framework import serializers
from .models import EngineAction


class EngineActionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EngineAction
        exclude = ['reason_fr']
""")
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n")
        self.assertIsNone(lecteur.contrat_de_route(self.ROUTE))

    def test_negatif_list_ecrite_a_la_main_reste_au_lecteur_de_dictionnaires(self):
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n\n"
            "    def list(self, request):\n"
            "        return Response({'total': 1})\n")
        self.assertIsNone(lecteur.contrat_de_route(self.ROUTE))

    def test_negatif_create_ecrite_a_la_main_peut_enrichir_la_reponse(self):
        # Cas REEL : `education.AffectationTransportViewSet.create()` ajoute un
        # champ `avertissement` (soft warning « vehicule indisponible ») a la
        # reponse du serialiseur. Sans cette exclusion, la garde accusait un
        # mock CORRECT d'inventer ce champ.
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = EngineActionSerializer\n\n"
            "    def create(self, request, *args, **kwargs):\n"
            "        reponse = super().create(request, *args, **kwargs)\n"
            "        reponse.data['avertissement'] = None\n"
            "        return reponse\n")
        self.assertIsNone(lecteur.contrat_de_route(self.ROUTE))

    def test_negatif_serializer_class_introuvable(self):
        lecteur = self._vues(
            "    queryset = EngineAction.objects.all()\n"
            "    serializer_class = SerialiseurFantome\n")
        self.assertIsNone(lecteur.contrat_de_route(self.ROUTE))


class MockContreSerialiseurTests(unittest.TestCase):
    """PACT177 — le contrôle exigé : `type`/`statut` au lieu de `kind`/`status`."""

    ROUTE = "/api/django/adsengine/actions"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)
        write(self.base / "api" / "adsengineApi.js", "export default {}\n")
        self.serialiseurs = {
            (self.base / "api" / "adsengineApi.js", "pending"): (
                self.ROUTE, "EngineActionSerializer",
                ["id", "kind", "payload", "reason_fr", "status"],
                {"kind": ["pause", "rename"],
                 "status": ["appliquee", "proposee"]}),
        }

    def _constats(self, corps: str):
        fichier = write(self.base / "pages" / "Journal.test.jsx", corps)
        return shapes.mocks_contre_serialiseur(self.serialiseurs, [fichier])

    def test_le_mock_qui_invente_type_et_statut_echoue(self):
        constats = self._constats("""
vi.mock('../api/adsengineApi', () => ({ default: { pending } }))
pending.mockResolvedValue({ data: { id: 1, type: 'pause', statut: 'proposee' } })
""")
        champs = sorted(c[4] for c in constats)
        self.assertEqual(champs, ["statut", "type"])
        self.assertIn("EngineActionSerializer", constats[0][5])
        self.assertIn(self.ROUTE, constats[0][5])

    def test_le_mock_aligne_est_vert(self):
        self.assertEqual(self._constats("""
vi.mock('../api/adsengineApi', () => ({ default: { pending } }))
pending.mockResolvedValue({ data: { id: 1, kind: 'pause', status: 'proposee' } })
"""), [])

    def test_l_enveloppe_de_pagination_n_est_pas_la_ressource(self):
        # Anti-faux-positif : mocker `{count, results}` n'invente aucun champ.
        self.assertEqual(self._constats("""
vi.mock('../api/adsengineApi', () => ({ default: { pending } }))
pending.mockResolvedValue({ data: { count: 1, results: [] } })
"""), [])

    def test_un_nom_de_verbe_crud_n_apparie_rien(self):
        # LA mesure de PACT177 : 40 faux constats venaient tous d'un `get`
        # apparie a la mauvaise ressource. Un nom generique est exclu.
        serialiseurs = {
            (self.base / "api" / "adsengineApi.js", "get"): self.serialiseurs[
                (self.base / "api" / "adsengineApi.js", "pending")],
        }
        fichier = write(self.base / "pages" / "Autre.test.jsx", """
vi.mock('../api/adsengineApi', () => ({ default: { get } }))
get.mockResolvedValue({ data: { id: 1, objet: 'x', reference: 'R' } })
""")
        self.assertEqual(shapes.mocks_contre_serialiseur(serialiseurs, [fichier]), [])


class DepotReelTests(unittest.TestCase):
    def test_le_contrat_porte_les_ressources_a_serialiseur(self):
        # PACT177, sur le VRAI depot : l'entree citee par la tache doit exister
        # avec ses 9 `kind` et ses 5 `status`.
        contenu = shapes.CONTRACT_PATH.read_text(encoding="utf-8")
        self.assertIn("/api/django/adsengine/actions  [EngineActionSerializer]",
                      contenu)
        bloc = contenu.split(
            "/api/django/adsengine/actions  [EngineActionSerializer]")[1]
        kinds = bloc.split("kind ∈ {")[1].split("}")[0].split(", ")
        statuts = bloc.split("status ∈ {")[1].split("}")[0].split(", ")
        self.assertEqual(len(kinds), 9, kinds)
        self.assertEqual(len(statuts), 5, statuts)
        self.assertIn("pause", kinds)
        self.assertIn("proposee", statuts)

    def test_contrat_versionne_present(self):
        contenu = shapes.CONTRACT_PATH.read_text(encoding="utf-8")
        self.assertIn("GENERE", contenu)
        # SOLMVP (21/09/2026) : `tableauMarches` (AO) est parque ; ancre sur une ressource gardee.
        self.assertIn("kpiFederes", contenu)

    def test_l_entete_explique_pourquoi_pas_l_openapi(self):
        entete = Path(shapes.__file__).read_text(encoding="utf-8")[:5000]
        self.assertIn("03/08/2026", entete)
        self.assertIn("OpenApiResponse(response=dict)", entete)

    def test_la_base_ne_peut_que_retrecir(self):
        self.assertIn("NE PEUT QUE RETRECIR",
                      shapes.BASELINE_PATH.read_text(encoding="utf-8"))


# ---------------------------------------------------------------- QJR110
# La moitie SITE PUBLIC (`apps/web`). Une garde qui ne sait pas rougir ne
# garde rien : ces tests la font rougir sur chacun des trois controles, ET
# verifient qu'elle reste VERTE sur l'arbre courant.

class SurfaceWebTests(unittest.TestCase):
    """(c) — les fichiers TS de `apps/web` qui parlent au backend."""

    def test_la_surface_couvre_lib_et_les_proxys(self):
        fichiers = shapes.fichiers_clients_web()
        libs = {f.name for f in fichiers if f.parent.name == "lib"}
        proxys = [f for f in fichiers if f.parent.name == "api"]
        for attendu in ("proposition.ts", "tailleDetail.ts",
                        "offresTailles.ts", "lead.ts"):
            self.assertIn(attendu, libs,
                          "QJR110 nomme ce module explicitement")
        self.assertTrue(proxys, "aucun proxy pages/api/*.ts scanne")

    def test_les_chemins_sont_extraits_des_litteraux_template(self):
        source = (ROOT / "apps" / "web" / "src" / "lib"
                  / "proposition.ts").read_text(encoding="utf-8")
        chemins = shapes._chemins_api_du_source(source)
        self.assertTrue(chemins, "aucun /api/django/ trouve dans "
                                 "proposition.ts : l'extracteur est mort")
        for _ligne, chemin in chemins:
            self.assertTrue(chemin.startswith("/api/"), chemin)


class RoutesClientWebTests(unittest.TestCase):
    def setUp(self):
        self.trie = contract.RouteTrie()
        self.trie.add(("api", "django", "public", "proposal", "<>",
                       "taille", "<>"))
        self.trie.add(("api", "django", "ventes", "proposal", "<>", "accept"))
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)

    def test_une_url_inventee_rougit(self):
        fichier = write(self.base / "invente.ts",
                        "export function url(base: string, t: string) {\n"
                        "  return `${base}/api/django/ventes/proposal/"
                        "${t}/inexistant/`;\n}\n")
        constats = shapes.routes_client_web(self.trie, [fichier])
        self.assertEqual(len(constats), 1, constats)
        self.assertEqual(constats[0][3],
                         "/api/django/ventes/proposal/<>/inexistant")

    def test_une_url_construite_en_deux_litteraux_ne_rougit_PAS(self):
        """Le faux positif a eviter : `tailleDetailEndpoint` ecrit son URL en
        DEUX litteraux adjacents ; le premier, lu seul, est un PREFIXE."""
        fichier = write(self.base / "morcele.ts",
                        "export function url(b: string, t: string, c: string)"
                        " {\n  return `${b}/api/django/public/proposal/${t}`\n"
                        "    + `/taille/${c}/`;\n}\n")
        self.assertEqual(shapes.routes_client_web(self.trie, [fichier]), [])

    def test_une_url_citee_en_commentaire_est_ignoree(self):
        fichier = write(self.base / "commentaire.ts",
                        "// relaie vers /api/django/ventes/proposal/"
                        "<token>/inexistant/\nexport const x = 1;\n")
        self.assertEqual(shapes.routes_client_web(self.trie, [fichier]), [])

    def test_sans_arbre_de_routes_la_garde_se_tait(self):
        """Un doute ne rougit JAMAIS (principe du script)."""
        self.assertEqual(shapes.routes_client_web(None), [])


class EchantillonsWebJumeauxTests(unittest.TestCase):
    """(a) — la copie `apps/web` d'un echantillon EGALE sa copie backend."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)

    def _paire(self, web_exemple, backend_exemple, nom="x.json"):
        import json
        write(self.base / "web" / "src" / "contract_samples" / nom,
              json.dumps({"endpoint": "GET /api/x/",
                          "exemple": web_exemple}))
        write(self.base / "apps" / "ventes" / "contract_samples" / nom,
              json.dumps({"endpoint": "GET /api/x/",
                          "exemple": backend_exemple}))
        return shapes.echantillons_web_jumeaux(self.base / "web",
                                               self.base / "apps")

    def test_deux_copies_egales_ne_disent_rien(self):
        self.assertEqual(self._paire({"a": 1}, {"a": 1}), [])

    def test_une_cle_inventee_dun_seul_cote_rougit(self):
        constats = self._paire({"a": 1, "c": 2}, {"a": 1, "b": 2})
        champs = sorted(c[4] for c in constats)
        self.assertIn("b", champs)
        self.assertIn("c", champs)
        self.assertIn("<echantillon>", champs)

    def test_un_echantillon_web_sans_jumeau_backend_rougit(self):
        import json
        write(self.base / "web" / "src" / "contract_samples" / "orphelin.json",
              json.dumps({"endpoint": "GET /api/x/", "exemple": {"a": 1}}))
        constats = shapes.echantillons_web_jumeaux(self.base / "web",
                                                   self.base / "apps")
        self.assertEqual([c[4] for c in constats], ["<jumeau>"], constats)

    def test_l_arbre_courant_est_vert(self):
        self.assertEqual(shapes.echantillons_web_jumeaux(), [])

    def test_les_echantillons_web_sont_bien_trouves(self):
        noms = {f.name for f in shapes.fichiers_echantillons(shapes.WEB_ROOT)}
        self.assertIn("proposal_data.json", noms)
        self.assertIn("taille_detail.json", noms)


class SitesPublicsMultiplesTests(unittest.TestCase):
    """YBW2 — `apps/yanbow-web` passe les MEMES controles que `apps/web`."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.base = Path(self.tmp.name)

    def test_les_deux_sites_sont_couverts(self):
        self.assertEqual(shapes.WEB_ROOTS[0], shapes.WEB_ROOT)
        self.assertEqual(shapes.WEB_ROOTS[1],
                         shapes.ROOT / "apps" / "yanbow-web")

    def test_jumeau_divergent_sous_yanbow_web_rougit_et_nomme_fichier(self):
        import json
        write(self.base / "yanbow-web" / "src" / "contract_samples"
              / "demande_x.json",
              json.dumps({"endpoint": "POST /api/x/", "exemple": {"a": 1}}))
        write(self.base / "apps" / "crm" / "contract_samples"
              / "demande_x.json",
              json.dumps({"endpoint": "POST /api/x/", "exemple": {"b": 1}}))
        constats = shapes.echantillons_web_jumeaux(
            self.base / "yanbow-web", self.base / "apps")
        self.assertIn("<echantillon>", [c[4] for c in constats])
        self.assertTrue(all(c[0] == "demande_x.json" for c in constats),
                        constats)
        self.assertTrue(any("demande_x.json" in c[5] for c in constats))

    def test_controles_sautent_une_racine_absente_et_couvrent_les_autres(self):
        import json
        write(self.base / "yanbow-web" / "src" / "contract_samples"
              / "orphelin.json",
              json.dumps({"endpoint": "GET /api/x/", "exemple": {"a": 1}}))
        constats = shapes.controles_sites_publics(
            {}, None, racines=(self.base / "absent", self.base / "yanbow-web"))
        self.assertEqual([c[4] for c in constats], ["<jumeau>"], constats)
        self.assertIn("yanbow-web", constats[0][5])

    def test_routes_client_scanne_aussi_yanbow_web(self):
        fichiers = [f for r in shapes.WEB_ROOTS
                    for f in shapes.fichiers_clients_web(r)]
        racine_yb = shapes.ROOT / "apps" / "yanbow-web"
        if racine_yb.is_dir():
            self.assertTrue(any(racine_yb in f.parents for f in fichiers))

    def test_l_arbre_courant_est_vert_pour_tous_les_sites(self):
        self.assertEqual(
            [c for r in shapes.WEB_ROOTS if r.is_dir()
             for c in shapes.echantillons_web_jumeaux(r)], [])


class PlancherInventaireTests(unittest.TestCase):
    """AUD832 — « OK : 0 endpoint(s) agrege(s) » ne doit plus valoir un vert."""

    def _inventaire(self, tmp: Path) -> Path:
        path = tmp / "contract_inventory.json"
        path.write_text(json.dumps({
            "check_api_shapes": {
                "endpoints": {"valeur": 561,
                              "chemin": "backend/django_core/**/views*.py"},
                "serialiseurs": {"valeur": 995,
                                 "chemin": "backend/django_core/**/serializers*.py"},
            }
        }), encoding="utf-8")
        return path

    def test_zero_forme_analysee_fait_echouer_main_en_nommant_le_chemin(self):
        with tempfile.TemporaryDirectory() as tmp:
            inventaire = self._inventaire(Path(tmp))
            sortie = io.StringIO()
            with mock.patch.object(contract, "INVENTORY_PATH", inventaire):
                with mock.patch.object(shapes, "analyse",
                                       return_value=([], {}, {})):
                    with contextlib.redirect_stdout(sortie):
                        code = shapes.main([])
        self.assertEqual(code, 1)
        texte = sortie.getvalue()
        self.assertIn("views", texte)                 # le chemin en cause
        self.assertIn("check_api_shapes.endpoints", texte)

    def test_l_inventaire_committe_porte_un_plancher_positif(self):
        entree = contract.load_inventory()["check_api_shapes"]
        self.assertGreater(entree["endpoints"]["valeur"], 0)
        self.assertGreater(entree["serialiseurs"]["valeur"], 0)


class CalepinageApiGoldenTests(unittest.TestCase):
    """SPL291 — fige les 16 fonctions de calepinageApi.js que la garde
    resout aujourd'hui (16 + ``recalculerSimulations``, ACAL134, moins
    ``creerDepuisModele`` retiree par ACAL185), AVANT tout eclatement en fragments (SPL292-SPL295).
    Un deplacement qui ferait sortir une fonction de l'index (cle (fichier,
    nom) introuvable) passerait a vide — ce test le rougit."""

    FACADE = ROOT / "frontend" / "src" / "api" / "calepinageApi.js"
    # ACAL242 — + les quatre portes ``gabarits`` (liste, creer, modifier,
    # supprimer) que la garde résout. ACAL403 — + les trois portes du profil
    # de départ (lire, appliquer, retirer), résolues elles aussi. ACAL960 — + la
    # porte ``catalogueMateriel`` (GET calepinages/catalogue-materiel/).
    # ACAL628 + la porte ``controleChaine`` (POST calepinages/controle-chaine/,
    # écran electrique/ControleChaine.jsx) ; ACAL871 + ``explications`` (GET
    # calepinages/explications/, fragment simulation.js, lu par commun/useExplications.js). Lot 73 + ``duLead`` (GET
    # calepinages/du-lead/, CALA3).
    RESOLUES = [
        "appliquerProfilDepart", "calculer", "catalogueMateriel", "comparerProjets",
        "controleChaine", "creer", "depuisLead",
        "depuisModele", "duLead", "enregistrerFacteurCo2", "enregistrerProfilsTypes", "explications",
        "facteurCo2", "get", "importerProjet",
        "liste", "modeles", "modifier", "pose", "profilDepart", "profilsTypes",
        "recalculerSimulations", "resultat", "retirerProfilDepart", "suggererPentesIGN",
        "suggestionPenteDisponible", "supprimer", "update", "zonesLestage",
    ]

    def test_les_16_fonctions_calepinage_sont_resolues(self):
        # SPL293+ : la façade ET ses fragments (rattachés à la façade).
        fichiers = [self.FACADE] + sorted(
            f for f in (self.FACADE.parent / "calepinage").glob("*.js")
            if f.name != "_base.js")
        fonctions = shapes.ApiFunctions(fichiers)
        fonctions.collect()
        noms = sorted(nom for (module, nom) in fonctions.functions
                      if module == self.FACADE.resolve())
        self.assertEqual(noms, self.RESOLUES)

    # SPL292 — une fonction deplacee dans un fragment `api/calepinage/*.js`
    # reste indexee sous la FACADE (le module importe/mocke par les ecrans).
    FACADE_SEULE = (
        "import api from './axios'\n"
        "const calepinageApi = {\n"
        "  calepinages: {\n"
        "    modeles: () => api.get('/calepinage/calepinages/modeles/'),\n"
        "    depuisLead: (leadId) =>\n"
        "      api.post('/calepinage/calepinages/depuis-lead/', {}),\n"
        "  },\n"
        "}\n"
        "export default calepinageApi\n"
    )
    FACADE_ECLATEE = (
        "import api from './axios'\n"
        "import { sorties } from './calepinage/sorties'\n"
        "const calepinageApi = {\n"
        "  calepinages: {\n"
        "    modeles: () => api.get('/calepinage/calepinages/modeles/'),\n"
        "    ...sorties,\n"
        "  },\n"
        "}\n"
        "export default calepinageApi\n"
    )
    FRAGMENT = (
        "import api from '../axios'\n"
        "export const sorties = {\n"
        "    depuisLead: (leadId) =>\n"
        "      api.post('/calepinage/calepinages/depuis-lead/', {}),\n"
        "}\n"
    )
    BASE = ("export const pivot = (id) => "
            "`/calepinage/calepinages/${id}/`\n")

    def _couples(self, racine, fichiers):
        fonctions = shapes.ApiFunctions(fichiers)
        fonctions.collect()
        return {(Path(m).relative_to(racine.resolve()).as_posix(), nom, *appel)
                for (m, nom), appels in fonctions.functions.items()
                for appel in appels}

    def test_un_fragment_est_indexe_sous_la_facade(self):
        with tempfile.TemporaryDirectory() as tmp:
            racine = Path(tmp)
            seule = write(racine / "a" / "api" / "calepinageApi.js",
                          self.FACADE_SEULE)
            avant = self._couples(racine / "a", [seule])
            facade = write(racine / "b" / "api" / "calepinageApi.js",
                           self.FACADE_ECLATEE)
            frag = write(racine / "b" / "api" / "calepinage" / "sorties.js",
                         self.FRAGMENT)
            base = write(racine / "b" / "api" / "calepinage" / "_base.js",
                         self.BASE)
            apres = self._couples(racine / "b", [facade, frag, base])
        self.assertEqual(len(avant), 2)
        self.assertEqual(apres, avant)


if __name__ == "__main__":
    unittest.main()
