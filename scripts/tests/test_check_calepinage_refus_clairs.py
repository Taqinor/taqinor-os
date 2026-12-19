"""ACAL2062 — scripts/check_calepinage_refus_clairs.py (dépôt factice en tmp)."""
import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import check_calepinage_refus_clairs as guard  # noqa: E402 — après sys.path/setup() (D-ENF22)


def _repo(fichiers):
    tmp = Path(tempfile.mkdtemp())
    for nom, source in fichiers.items():
        p = tmp / guard.APP / nom
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(source, encoding="utf-8")
    return tmp


class RefusClairsTests(unittest.TestCase):
    def test_un_message_en_clair_passe_dans_chaque_classe(self):
        root = _repo({
            "models.py": ("def clean(self):\n    erreurs = {}\n"
                          "    erreurs['pente_deg'] = 'La pente va de 0 à 60 degrés.'\n"
                          "    raise ValidationError(erreurs)\n"),
            "serializers.py": ("def v(x):\n    raise serializers.ValidationError("
                               "{'champ': 'pente_deg', 'detail': 'Saisissez une pente.'})\n"),
            "views/toit.py": ("def post(r):\n    return Response("
                              "{'detail': 'Le toit est trop grand.', 'code': 'toit_trop_grand'},"
                              " status=status.HTTP_409_CONFLICT)\n"),
            "services/plages.py": ("def f(v):\n    raise PlageInvalide("
                                   "'La plage finit avant de commencer.', champ='plages_x[0]')\n"),
        })
        dettes, n, lus = guard.analyser(root)
        self.assertEqual(dettes, set())
        self.assertEqual(n, 4)
        self.assertEqual(lus, {"modele": 1, "serialiseur": 1, "vue": 1, "service": 1})

    def test_un_code_ou_un_numero_fait_echouer_en_nommant_fichier_et_message(self):
        root = _repo({
            "services/plages.py": "def f(v):\n    raise PlageInvalide('Plage refusée (E_PLAGE).')\n",
            "views/toit.py": "def post(r):\n    return Response({'detail': 'Erreur 409 : conflit.'}, status=409)\n",
            "models.py": "def clean(self):\n    erreurs = {}\n    erreurs['x'] = 'Le champ plafond_kw est vide.'\n"
                         "    raise ValidationError(erreurs)\n",
        })
        dettes, _n, _lus = guard.analyser(root)
        self.assertEqual(dettes, {
            "services/plages.py::service::Plage_refusée_(E_PLAGE).",
            "views/toit.py::vue::Erreur_409_:_conflit.",
            "models.py::modele::Le_champ_plafond_kw_est_vide.",
        })
        erreurs = guard.verifier(dettes, set())
        self.assertEqual(len(erreurs), 3)
        self.assertTrue(any("services/plages.py" in e and "E_PLAGE" in e for e in erreurs))
        self.assertTrue(any("409" in e and "numéro d'erreur" in e for e in erreurs))

    def test_un_nombre_de_metier_et_une_reponse_200_ne_sont_pas_des_refus(self):
        root = _repo({
            "services/toit.py": "def f(v):\n    raise ValueError('Le toit dépasse 400 m de long.')\n",
            "views/toit.py": "def get(r):\n    return Response({'detail': 'cle_technique lue'})\n",
            "tests/test_x.py": "def t():\n    raise ValueError('E_TEST dans un test')\n",
        })
        dettes, n, _lus = guard.analyser(root)
        self.assertEqual(dettes, set())
        self.assertEqual(n, 2)

    def test_une_exception_rangee_dans_une_liste_avant_d_etre_levee_est_lue(self):
        # Le refus de la batterie déclarée : `refus.append(StrategieInvalide(...))`, levé plus loin par un autre
        # fichier. Une exception nommée de l'app (classe définie ou levée quelque part) est un refus partout.
        root = _repo({
            "services/batterie.py": "class StrategieInvalide(ValueError):\n    pass\n",
            "services/declaration.py": ("def f(v):\n    refus = []\n"
                                        "    refus.append(StrategieInvalide('La pointe est à saisir (409).'))\n"
                                        "    refus.append(StrategieInvalide('La quantité est à saisir.'))\n"
                                        "    return refus\n"),
        })
        dettes, _n, lus = guard.analyser(root)
        self.assertEqual(dettes, {"services/declaration.py::service::La_pointe_est_à_saisir_(409)."})
        self.assertEqual(lus, {"service": 2})

    def test_un_refus_qui_insere_tel_quel_le_texte_d_une_bibliotheque_echoue(self):
        # D-ACAL-228 : « 'devine' is not one of [...] » ne sort jamais à l'écran. Le `.message` d'une erreur jsonschema
        # et le `str(exc)` d'une exception tierce (ou builtin) inséré dans un refus font échouer la garde.
        root = _repo({
            "services/io.py": ("def f(doc):\n    try:\n        jsonschema.validate(doc, S)\n"
                               "    except jsonschema.exceptions.ValidationError as erreur:\n"
                               "        raise ImportRefuse(f'Document refusé : {erreur.message}.') from erreur\n"),
            "services/lecture.py": ("def g(t):\n    try:\n        return json.loads(t)\n"
                                    "    except json.JSONDecodeError as exc:\n"
                                    "        raise ImportRefuse('Fichier illisible : ' + str(exc))\n"),
        })
        dettes, _n, _lus = guard.analyser(root)
        self.assertEqual(dettes, {
            "services/io.py::service::insere_tel_quel:erreur.message",
            "services/lecture.py::service::insere_tel_quel:exc",
        })
        erreurs = guard.verifier(dettes, set())
        self.assertTrue(any("services/io.py" in e and "erreur.message" in e and "bibliothèque" in e
                            for e in erreurs), erreurs)

    def test_un_refus_qui_insere_l_erreur_d_un_except_exception_echoue(self):
        # ACAL2062 (rejeu 15, restes) : `except Exception as e` puis `{e}` dans le refus recopie le texte brut
        # d'une bibliothèque à l'écran ; une variable qui en dérive directement (`str(e)`) compte aussi.
        root = _repo({
            "services/relief.py": ("def f(o):\n    try:\n        ouvrir(o)\n"
                                   "    except Exception as erreur:\n"
                                   "        raise ReliefIllisible(f'Relief illisible : {erreur}.') from erreur\n"),
            "services/pieces.py": ("def g(o):\n    try:\n        rendre(o)\n"
                                   "    except Exception as e:\n"
                                   "        motif = str(e)\n"
                                   "        raise PackRefuse('Pièce : %s' % motif)\n"),
        })
        dettes, _n, _lus = guard.analyser(root)
        self.assertEqual(dettes, {
            "services/relief.py::service::insere_tel_quel:erreur",
            "services/pieces.py::service::insere_tel_quel:motif",
        })

    def test_une_exception_de_l_app_ou_une_phrase_traduite_ne_sont_pas_des_insertions_brutes(self):
        root = _repo({
            "services/pertes.py": "class PertesInvalides(ValueError):\n    pass\n",
            "services/projet.py": ("def f(x):\n    try:\n        valider(x)\n"
                                   "    except PertesInvalides as refus:\n"
                                   "        raise ImportRefuse('Projet refusé : %s' % refus) from refus\n"
                                   "    except jsonschema.exceptions.ValidationError as erreur:\n"
                                   "        raise ImportRefuse(f'Document refusé : {phrase(erreur)}.') from erreur\n"),
        })
        dettes, _n, _lus = guard.analyser(root)
        self.assertEqual(dettes, set())

    def test_le_passif_gele_passe_et_une_cle_morte_echoue(self):
        cle = "services/plages.py::service::Plage_refusée_(E_PLAGE)."
        self.assertEqual(guard.verifier({cle}, {cle}), [])
        self.assertEqual(len(guard.verifier(set(), {cle})), 1)

    def _main(self, root, base, argv):
        sortie = io.StringIO()
        lire = guard.analyser
        with mock.patch.object(guard, "analyser", lambda: lire(root)), \
                mock.patch.object(guard, "BASELINE", base), contextlib.redirect_stdout(sortie):
            rc = guard.main(argv)
        return rc, sortie.getvalue()

    def test_main_dit_combien_de_sources_ont_ete_lues(self):
        root = _repo({
            "services/toit.py": "def f(v):\n    raise ValueError('Le toit est trop grand.')\n",
            "views/toit.py": "def get(r):\n    return Response({'detail': 'ok'})\n",
            "utils.py": "X = 1\n",
        })
        base = root / "allow.txt"
        base.write_text("# passif\n", encoding="utf-8")
        rc, sortie = self._main(root, base, [])
        self.assertEqual(rc, 0, sortie)
        self.assertIn("OK — 3 source(s) lue(s)", sortie)
        self.assertIn("service 1", sortie)

    def test_write_baseline_refuse_d_ajouter_une_dette(self):
        cle = "services/plages.py::service::Plage_refusée_(E_PLAGE)."
        root = _repo({"services/plages.py": "def f(v):\n    raise PlageInvalide('Plage refusée (E_PLAGE).')\n"})
        base = root / "allow.txt"
        base.write_text("# passif\n", encoding="utf-8")
        rc, sortie = self._main(root, base, ["--write-baseline"])
        self.assertEqual(rc, 1, sortie)
        self.assertIn("REFUS", sortie)
        self.assertIn(cle, sortie)
        self.assertEqual(base.read_text(encoding="utf-8"), "# passif\n")  # le passif n'a pas grandi


if __name__ == "__main__":
    unittest.main()
