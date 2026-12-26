"""T9 — import réutilisable CSV/XLSX (leads, clients, produits).

Flux en deux temps, multi-tenant :
  1. dry-run : on lit les 10 premières lignes, on mappe colonne → champ (par
     en-tête, insensible à la casse/accents), et on liste ce qui n'a PAS été
     mappé — pour validation AVANT le batch complet.
  2. commit : création UNIQUEMENT (jamais d'écrasement silencieux). Les doublons
     (email/téléphone pour leads/clients, SKU pour produits) sont signalés et
     ignorés. Les enregistrements créés sont marqués d'origine (import).

Séparé de la migration ponctuelle des 619 leads Odoo (gardée à part).

SÉCURITÉ DES DONNÉES RÉELLES (garde-fou « écrasement »)
-------------------------------------------------------
Les modes ``maj``/``upsert`` écrivent sur des fiches EXISTANTES — donc sur les
deux seuls jeux de données réels du parc (le catalogue ``stock.Produit`` et le
pipeline ``crm.Lead``). Trois protections, toutes actives par défaut :

1. **Remplissage seul par défaut** (``ecraser=False``) — une ligne importée ne
   peut que RENSEIGNER un champ vide. Un champ déjà rempli n'est JAMAIS remplacé
   sans que l'appelant demande explicitement ``ecraser=True`` : c'est le même
   contrat que les webhooks entrants (fill-only), après l'incident où une source
   externe avait écrasé des noms de leads réels. Les valeurs refusées sont
   renvoyées ligne par ligne (rien n'est avalé en silence).
2. **Aperçu AVANT écriture** — ``dry_run(..., mode=..., ecraser=...)`` rejoue le
   MÊME rapprochement que le commit (mêmes helpers ``_match_*``) sans rien
   écrire, et liste champ par champ ce qui serait écrasé (ancienne → nouvelle).
3. **Journal réversible** — chaque fiche modifiée laisse (a) le détail des
   champs et de leurs valeurs PRÉCÉDENTES sur ``ImportJobRow`` et (b) une ligne
   d'audit via la primitive plateforme ``apps.audit.recorder`` (jamais un
   journal maison).

Une cellule VIDE n'écrase jamais rien, quel que soit le mode : ``_row_to_fields``
écarte les valeurs vides avant tout traitement.
"""
import contextlib
import hashlib
import json
import logging
import re

from django.db import transaction

from .parsing import iter_rows, normalize_header

logger = logging.getLogger(__name__)

# Mapping en-tête (normalisé) → champ modèle, par cible.
FIELD_MAPS = {
    'leads': {
        'nom': 'nom', 'prenom': 'prenom', 'societe': 'societe',
        'email': 'email', 'telephone': 'telephone', 'tel': 'telephone',
        'ville': 'ville', 'whatsapp': 'whatsapp', 'adresse': 'adresse',
        # XPLT1 — identifiant externe optionnel (rapprochement upsert/maj).
        'external_id': 'external_id', 'id_externe': 'external_id',
    },
    'clients': {
        'nom': 'nom', 'prenom': 'prenom', 'email': 'email',
        'telephone': 'telephone', 'tel': 'telephone', 'adresse': 'adresse',
        'ice': 'ice',
        'external_id': 'external_id', 'id_externe': 'external_id',
    },
    'products': {
        'nom': 'nom', 'sku': 'sku', 'reference': 'sku', 'marque': 'marque',
        'prix_vente': 'prix_vente', 'prix': 'prix_vente', 'prix_de_vente': 'prix_vente',
        "prix_d'achat": 'prix_achat', 'prix_d’achat': 'prix_achat',
        'prix_achat': 'prix_achat', 'quantite': 'quantite_stock',
        'quantite_stock': 'quantite_stock', 'stock': 'quantite_stock',
        'description': 'description',
    },
    # FG14 — Fournisseurs : import texte simple, pas de relation.
    'fournisseurs': {
        'nom': 'nom', 'contact': 'contact_personne',
        'contact_personne': 'contact_personne', 'email': 'email',
        'telephone': 'telephone', 'tel': 'telephone',
        'adresse': 'adresse',
    },
    # FG14 — Équipements : import avec résolution produit (par SKU) et
    # installation (par référence). Seuls les champs libres sont importables
    # directement ; produit/installation sont résolus côté commit().
    'equipements': {
        'numero_serie': 'numero_serie', 'serie': 'numero_serie',
        'sn': 'numero_serie', 'statut': 'statut', 'note': 'note',
        'produit_sku': 'produit_sku', 'sku': 'produit_sku',
        'installation_ref': 'installation_ref',
        'chantier': 'installation_ref', 'installation': 'installation_ref',
        'date_pose': 'date_pose',
    },
    # NTMIG10 — Devis (EN-TÊTES seulement — les lignes se rattachent via
    # NTMIG11, un second fichier). Écriture DÉLÉGUÉE à
    # ``apps.ventes.services.creer_devis_import`` (jamais le modèle ``Devis``
    # directement, même motif XFLT22 que ``vehicules``/``contrats``).
    # Vocabulaire cible partagé avec les kits de migration
    # (``apps.migration.kits`` NTMIG8/12) : un kit ne fait que TRADUIRE des
    # en-têtes étrangers vers ces mêmes noms, déjà reconnus ici en IDENTITÉ.
    'devis': {
        'reference': 'reference_source',
        'reference_source': 'reference_source', 'numero': 'reference_source',
        'client_nom': 'client_nom', 'client': 'client_nom',
        'client_email': 'client_email', 'email_client': 'client_email',
        'client_external_id': 'client_external_id',
        'statut': 'statut',
        # AANA82 (D-AANA-VER4-1) — aucune date lue par creer_devis_import.
        'external_id': 'external_id', 'id_externe': 'external_id',
    },
    # NTMIG10 — Factures (EN-TÊTES seulement — lignes via NTMIG11). Écriture
    # DÉLÉGUÉE à ``apps.ventes.services.creer_facture_import`` (``Facture``
    # vit dans ``apps.facturation``, ODX17 ; ``ventes.services`` la crée déjà
    # pour d'autres chemins — jamais un import direct ici, même motif
    # XFLT22).
    'factures': {
        'reference': 'reference_source',
        'reference_source': 'reference_source', 'numero': 'reference_source',
        'client_nom': 'client_nom', 'client': 'client_nom',
        'client_email': 'client_email', 'email_client': 'client_email',
        'client_external_id': 'client_external_id',
        # AANA82 (D-AANA-VER4-1) — ni date ni statut de paiement lus.
        'statut': 'statut',
        'external_id': 'external_id', 'id_externe': 'external_id',
    },
}
# SOLMVP20 — les cibles ``vehicules`` (flotte), ``contrats`` (contrats),
# ``dossiers_rh`` (rh), ``eleves_education`` (education) et
# ``scm_evenement_demande`` (scm) ont été retirées d'ici : leurs apps
# propriétaires sont PARQUÉES (Groupe SOLMVP). Tant qu'elles ne sont pas
# elles-mêmes coquillées, leur ``platform.py`` peut encore les déclarer dans
# ``import_specs`` — ``TARGETS`` les verra alors comme des cibles À LECTEUR
# PROPRE (refusées par ``verifier_cible_importable``, jamais un ``KeyError``)
# jusqu'à leur coquille définitive, qui les retire pour de bon.


# ARC32 — l'ensemble des cibles importables lit désormais le REGISTRE plateforme
# (``core.platform.import_specs``) : chaque app propriétaire déclare ses cibles
# dans son ``apps/<x>/platform.py`` (surface ``import_specs``), exactement comme
# ``records.ALLOWED_TARGETS`` (ARC30). ``TARGETS`` est un OBJET PARESSEUX qui se
# comporte comme un ``set`` immuable en lecture (``in``, itération, ``len``) mais
# calcule son contenu à la PREMIÈRE UTILISATION en unionnant les clés
# ``FIELD_MAPS`` (le MAPPING d'en-têtes → champ reste ici, local à dataimport)
# avec les ``import_specs`` déclarés par tous les manifestes installés.
#
# Résolution PARESSEUSE À DESSEIN : au moment où ce module est importé
# (chargement des apps Django), le registre applicatif n'est pas garanti prêt —
# le calcul n'a lieu qu'au premier ``in``/itération, bien après le démarrage.
# Non-régression garantie par test (le set résolu == les 8 clés FIELD_MAPS
# historiques, chaque cible étant déclarée par son app propriétaire).
class _LazyTargets:
    """Vue ``set``-like sur ``FIELD_MAPS`` ∪ ``core.platform.import_specs()``,
    calculée au premier accès (jamais à l'import de ce module — ``core`` /
    ``django.apps`` peuvent ne pas être prêts à ce moment).

    DROP-IN replacement de l'ancien ``set(FIELD_MAPS)`` littéral pour tous les
    usages du dépôt (``target in TARGETS``, itération, ``len``, ``sorted``)."""

    def _resolve(self):
        cibles = set(FIELD_MAPS)
        try:
            from core import platform
            cibles |= set(platform.import_specs(company=None))
        except Exception:  # pragma: no cover - registre indisponible ⇒ FIELD_MAPS seul
            logger.warning("services._LazyTargets._resolve : erreur ignorée (mode dégradé)", exc_info=True)
        return cibles

    def __contains__(self, item):
        return item in self._resolve()

    def __iter__(self):
        return iter(self._resolve())

    def __len__(self):
        return len(self._resolve())

    def __repr__(self):
        return f'_LazyTargets({sorted(self._resolve())!r})'

    def __eq__(self, other):
        if isinstance(other, _LazyTargets):
            return self._resolve() == other._resolve()
        return self._resolve() == other


TARGETS = _LazyTargets()


def module_proprietaire_de_cible(target):
    """AUD606 — le module qui DÉCLARE une cible d'import, ou ``''``.

    Lu au registre plateforme (``apps/<x>/platform.py``), jamais d'un ``if`` en
    dur : c'est ce qui permet de NOMMER l'app à qui parler quand la cible n'est
    pas servie par l'import générique.
    """
    try:
        from core import platform

        for cle, manifeste in platform.collect_platform_manifests().items():
            if target in (manifeste.get('import_specs') or ()):
                return cle
    except Exception:  # pragma: no cover - registre indisponible
        logger.warning("services.module_proprietaire_de_cible : erreur ignorée (mode dégradé)", exc_info=True)
    return ''


def verifier_cible_importable(target):
    """AUD606 — refuse une cible inconnue, PUIS une cible à lecteur propre.

    Quatre cibles (``obstacles``, ``chaines``, ``avis``, ``avis_veille``) sont
    déclarées importables par le registre plateforme mais N'ONT PAS d'entrée
    dans ``FIELD_MAPS`` : leur lecture est écrite dans leur app propriétaire
    (``apps/ao/imports.py``, ``apps/veille_ao/imports.py``), pas ici. Elles
    passaient donc le contrôle « cible connue » puis explosaient en ``KeyError``
    sur ``FIELD_MAPS[target]`` — une exception non prévue, attrapée par le
    ``except Exception`` générique de la vue, qui répondait au client
    « Lecture du fichier impossible (format invalide ?) » sur un fichier
    PARFAITEMENT valide. Le diagnostic était FAUX, et il envoyait l'utilisateur
    corriger un fichier qui n'avait rien.

    Lève ``ValueError`` — que la vue rend telle quelle en 400 lisible.
    """
    if target not in TARGETS:
        raise ValueError("Cible d'import inconnue.")
    if target not in FIELD_MAPS:
        module = module_proprietaire_de_cible(target)
        precision = (f' Elle est servie par le module « {module} ».'
                     if module else '')
        raise ValueError(
            f"La cible « {target} » a son PROPRE écran d'import : elle n'est "
            f"pas lue par l'import générique.{precision} Le fichier n'est pas "
            'en cause.')


# ERR53 — Plafond de lignes : au-delà, on refuse proprement (ValueError → 400
# clair côté vue) plutôt que de charger un fichier géant en mémoire et risquer
# un OOM. Doit rester aligné avec `views.MAX_ROWS`.
MAX_ROWS = 10000


class ImportTooLarge(ValueError):
    """Le fichier dépasse le plafond de lignes autorisé (ERR53)."""


class ModeNonSupporte(ValueError):
    """Le mode (maj/upsert) n'est pas câblé pour cette cible : le couple
    cible/mode est inexprimable dans le corps publié — la vue répond 409."""


def _norm(s):
    """Normalise un en-tête : minuscules, sans accents, espaces → underscore.

    ARC13 — délègue à ``apps.dataimport.parsing.normalize_header`` (logique
    partagée) ; comportement inchangé."""
    return normalize_header(s)


def parse_rows(file_bytes, filename):
    """Renvoie (headers, rows[list[dict]]) depuis un CSV ou XLSX.

    ARC13 — délègue à ``apps.dataimport.parsing.iter_rows`` (parseur générique
    partagé) ; comportement inchangé pour les 6 cibles historiques."""
    return iter_rows(file_bytes, filename)


def champs_autorises(target):
    """AANA9 — les SEULS champs qu'un import peut écrire pour ``target`` : les
    valeurs de ``FIELD_MAPS[target]``. Un mapping (sauvegardé ou proposé par
    l'IA) qui vise autre chose (``company_id``, ``owner_id``, ``is_deleted``…)
    passerait sinon tel quel en ``**kwargs`` au ``Model.objects.create`` — une
    écriture de champ technique, voire un lead né dans une AUTRE société."""
    return frozenset((FIELD_MAPS.get(target) or {}).values())


def valider_mapping(target, mapping):
    """AANA9 — refuse (``ValueError`` → 400) un mapping colonne→champ dont un
    champ n'appartient pas à ``champs_autorises(target)``."""
    autorises = champs_autorises(target)
    refuses = sorted({str(champ) for champ in mapping.values()
                      if not isinstance(champ, str) or champ not in autorises})
    if refuses:
        raise ValueError(
            'Champ(s) cible(s) non importable(s) pour « %s » : %s. Champs '
            'possibles : %s.' % (target, ', '.join(refuses),
                                 ', '.join(sorted(autorises)) or 'aucun'))


def _map_headers(headers, target, saved_mapping=None):
    """``saved_mapping`` (XPLT2, ``ImportMapping.mapping``) est un dict
    colonne→champ appliqué EN PRIORITÉ (mêmes clés que le mapping automatique) ;
    toute colonne non couverte retombe sur le mapping par en-tête habituel.

    AANA9 — un champ du mapping sauvegardé hors ``champs_autorises(target)``
    (mapping enregistré avant la validation de ``save_mapping``) est IGNORÉ :
    la colonne retombe sur le mapping automatique, jamais sur un champ
    technique comme ``company_id``."""
    fmap = FIELD_MAPS[target]
    autorises = champs_autorises(target)
    mapped, unmapped = {}, []
    for h in headers:
        field = None
        if saved_mapping:
            field = saved_mapping.get(h) or saved_mapping.get(_norm(h))
            if field not in autorises:
                field = None
        if not field:
            field = fmap.get(_norm(h))
        if field:
            mapped[h] = field
        else:
            unmapped.append(h)
    return mapped, unmapped


# ── NTAI33 — Mapping d'import INTELLIGENT (colonnes non reconnues) ──────────
#
# Le mapping automatique (`_map_headers`) reconnaît un en-tête par son NOM
# NORMALISÉ (FIELD_MAPS) — un en-tête inhabituel (« Coordonnées tél. »,
# « E-mail pro ») reste alors dans `non_mappees`, et l'utilisateur le mappe à
# la main. Ce qui suit propose, EN PLUS, un mapping pour ces en-têtes non
# reconnus via le LLM (prompt NTAI5) — SUR LES SEULS EN-TÊTES, jamais une
# donnée de ligne (respect PII NTAI3). Suggestion SEULEMENT : `dry_run`
# l'expose sous une clé séparée (`mapping_propose_ia`), jamais fusionnée dans
# `mapping` — l'utilisateur VALIDE avant tout commit, exactement comme un
# mapping sauvegardé (XPLT2). Sans clé LLM configurée : no-op propre, le
# comportement manuel actuel est INCHANGÉ.

IA_MAPPING_SYSTEM = (
    "Tu proposes un mapping entre des EN-TÊTES DE COLONNES d'un fichier "
    "d'import et des CHAMPS CIBLES connus d'un ERP. Réponds UNIQUEMENT par un "
    'objet JSON {"en-tete": "champ", ...} associant CHAQUE en-tête fourni à '
    'AU PLUS un champ de la liste donnée (omets un en-tête sans '
    "correspondance claire). N'invente AUCUN champ hors de la liste fournie."
)


def _parse_mapping_ia(texte):
    """Extrait un mapping ``{en-tete: champ}`` d'une sortie LLM (JSON
    éventuellement noyé dans du texte). Ne lève jamais : une sortie non
    exploitable renvoie ``{}``."""
    match = re.search(r'\{.*\}', str(texte or ''), re.DOTALL)
    if not match:
        return {}
    try:
        charge = json.loads(match.group(0))
    except (ValueError, TypeError):
        return {}
    if not isinstance(charge, dict):
        return {}
    return {str(k): str(v) for k, v in charge.items()
            if isinstance(k, str) and isinstance(v, str)}


def proposer_mapping_ia(target, en_tetes_non_mappes):
    """NTAI33 — Propose un mapping colonne→champ pour les en-têtes que le
    mapping automatique n'a PAS reconnus, à partir des EN-TÊTES SEULS.

    Sans clé LLM configurée, ou sans en-tête à proposer, ou sans champ connu
    pour ``target`` : no-op propre, renvoie ``{}``. Le mapping renvoyé
    n'accepte QUE des en-têtes RÉELLEMENT demandés et des champs RÉELLEMENT
    connus de la cible (``FIELD_MAPS[target]``) — un champ halluciné par le
    modèle, ou un en-tête inventé, est silencieusement écarté."""
    if not en_tetes_non_mappes or target not in FIELD_MAPS:
        return {}
    from core.ai.registry import get_provider, is_capability_configured

    if not is_capability_configured('llm'):
        return {}
    # AANA9 — même liste blanche que ``save_mapping``/``_map_headers``.
    champs_connus = sorted(champs_autorises(target))
    if not champs_connus:
        return {}
    prompt = ('En-têtes à mapper : %s\nChamps cibles possibles : %s'
              % (json.dumps(list(en_tetes_non_mappes), ensure_ascii=False),
                 json.dumps(champs_connus, ensure_ascii=False)))
    try:
        res = get_provider('llm').complete(
            prompt=prompt, system=IA_MAPPING_SYSTEM, max_tokens=300)
    except Exception:  # noqa: BLE001 — un échec IA ne casse jamais le dry-run (D-ENF22-BLE001)
        logger.debug('NTAI33 : proposition de mapping IA échouée',
                     exc_info=True)
        return {}
    if not res.ok:
        return {}
    charge = _parse_mapping_ia((res.data or {}).get('text'))
    entetes = set(en_tetes_non_mappes)
    return {entete: champ for entete, champ in charge.items()
            if entete in entetes and champ in champs_connus}


def dry_run(file_bytes, filename, target, company=None, mapping_name=None,
            mode='creer', ecraser=False, external_system=None, user=None):
    """Aperçu : mapping colonne→champ + 10 premières lignes mappées + non-mappés.

    XPLT2 — si ``mapping_name`` désigne un ``ImportMapping`` sauvegardé (pour
    ``company``+``target``), son mapping colonne→champ est réappliqué en
    priorité sur le mapping automatique habituel.

    APERÇU DES ÉCRASEMENTS — l'aperçu rejoue en plus, SANS RIEN ÉCRIRE, le
    rapprochement exact du commit (``mode``/``external_system`` identiques) et
    répond à la seule question qui compte avant d'importer sur des données
    réelles : *quelles valeurs déjà saisies ce fichier remplacerait-il, et par
    quoi ?* (clés ``conflits``/``ecrasements_total``/``ecrasements_appliques``).
    Sans ``company`` le rapprochement est impossible (multi-tenant) : l'aperçu
    se limite alors au mapping, comme avant.
    """
    verifier_cible_importable(target)
    _check_mode(target, mode)
    headers, rows = parse_rows(file_bytes, filename)
    if len(rows) > MAX_ROWS:
        raise ImportTooLarge(
            f'Trop de lignes : {len(rows)} (max {MAX_ROWS}).')
    saved_mapping = None
    if mapping_name and company is not None:
        from .models import ImportMapping
        m = ImportMapping.objects.filter(
            company=company, entity=target, nom=mapping_name).first()
        if m is not None:
            saved_mapping = m.mapping
    mapped, unmapped = _map_headers(headers, target, saved_mapping)
    preview = []
    for row in rows[:10]:
        preview.append({field: row.get(col) for col, field in mapped.items()})
    result = {
        'target': target,
        'colonnes': headers,
        'mapping': mapped,
        'non_mappees': unmapped,
        'apercu': preview,
        'total_lignes': len(rows),
        'mode': mode,
        'ecraser': bool(ecraser),
    }
    # NTAI33 — suggestion SEULEMENT (clé séparée, jamais fusionnée à
    # `mapping`) : sans clé LLM, `proposer_mapping_ia` no-op à `{}` et le
    # comportement manuel actuel reste inchangé.
    mapping_ia = proposer_mapping_ia(target, unmapped)
    if mapping_ia:
        result['mapping_propose_ia'] = mapping_ia
    if company is not None and mapped:
        result.update(_analyser_conflits(
            target, rows, mapped, company, mode, external_system,
            ecraser=ecraser, user=user))
    return result


def save_mapping(company, target, nom, mapping):
    """XPLT2 — sauvegarde (ou remplace) un mapping colonne→champ nommé pour
    une cible, réutilisable au prochain dry-run.

    AANA9 — lève ``ValueError`` si un champ cible n'est pas importable."""
    from .models import ImportMapping
    valider_mapping(target, mapping)
    obj, _created = ImportMapping.objects.update_or_create(
        company=company, entity=target, nom=nom, defaults={'mapping': mapping})
    return obj


def list_mappings(company, target=None):
    """XPLT2 — mappings sauvegardés d'une société (sélecteur frontend), triés
    par usage le plus récent. ``target`` optionnel restreint à une cible."""
    from .models import ImportMapping
    qs = ImportMapping.objects.filter(company=company)
    if target:
        qs = qs.filter(entity=target)
    return list(qs)


def _normaliser_date_pose(f):
    """FG14/AANA85 — normalise EN PLACE ``f['date_pose']`` (datetime, ou texte
    aux formats AAAA-MM-JJ, JJ/MM/AAAA, JJ-MM-AAAA) ; renvoie la raison de
    refus d'une cellule non vide illisible (« 31/13/2025 »), sinon ``None``.
    Une cellule vide est écartée comme avant (champ retiré)."""
    import datetime
    raw = f.get('date_pose')
    if isinstance(raw, datetime.datetime):
        f['date_pose'] = raw.date()
    elif isinstance(raw, str):
        for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y'):
            try:
                f['date_pose'] = datetime.datetime.strptime(raw.strip(), fmt).date()
                return None
            except ValueError:
                pass
        if raw.strip():
            return f'date_pose illisible : {raw!r}'
        f.pop('date_pose')
    return None


def _row_to_fields(row, mapped):
    return {field: row.get(col) for col, field in mapped.items()
            if row.get(col) not in (None, '')}


# XPLT1 — modes de commit. ``creer`` (défaut) reproduit exactement le
# comportement historique (création seule, doublons ignorés). ``maj``/
# ``upsert`` rapprochent d'abord par identifiant externe (ExternalRef) puis par
# contact normalisé (réutilise ``find_duplicates_by_contact``) : en cas de
# correspondance, seuls les champs FOURNIS par la ligne sont mis à jour
# (jamais d'écrasement silencieux par une valeur absente) ; ``maj`` n'importe
# JAMAIS de nouvelle fiche (une ligne sans correspondance est ignorée),
# ``upsert`` crée si aucune correspondance n'est trouvée.
MODES = {'creer', 'maj', 'upsert'}

# Cibles où un rapprochement fiable existe : les seules qui acceptent maj/upsert
# (donc les seules où un écrasement est seulement POSSIBLE).
UPSERT_TARGETS = ('leads', 'clients')

DEFAULT_EXTERNAL_SYSTEM = 'import'

# Aperçu : nombre maximum de lignes DÉTAILLÉES renvoyées (les compteurs, eux,
# portent sur la totalité du fichier). Borne la réponse d'un fichier de 10 000
# lignes sans jamais masquer l'existence d'un écrasement.
MAX_CONFLITS_DETAILLES = 200


def _get_or_create_ref(company, external_system, external_id, obj):
    from .models import ExternalRef
    from django.contrib.contenttypes.models import ContentType
    ct = ContentType.objects.get_for_model(obj)
    # AANA10 — la référence est typée : (société, système, TYPE, id externe).
    ExternalRef.objects.get_or_create(
        company=company, external_system=external_system,
        content_type=ct, external_id=str(external_id),
        defaults={'object_id': obj.pk})


def _find_by_external_id(company, external_system, external_id, model):
    """AANA10 — ne rapproche QUE les références du type ``model`` : une
    référence ``A1`` posée sur un lead ne désigne jamais le client de même pk."""
    from django.contrib.contenttypes.models import ContentType

    from .models import ExternalRef
    if not external_id:
        return None
    ref = ExternalRef.objects.filter(
        company=company, external_system=external_system,
        content_type=ContentType.objects.get_for_model(model),
        external_id=str(external_id)).first()
    if ref is None:
        return None
    return model.objects.filter(company=company, pk=ref.object_id).first()


RAISON_DOUBLON_REF = 'doublon'


def _document_deja_importe(company, external_system, external_id, app_label,
                           model_name):
    """AANA11 — vrai si ``external_id`` est DÉJÀ rattaché à un document vivant
    (devis/facture) de cette société. Le modèle est résolu par le registre
    d'apps (aucun import de ``models`` d'une autre app) ; la recherche est la
    MÊME que le rapprochement leads/clients (``_find_by_external_id``)."""
    if not external_id:
        return False
    from django.apps import apps as django_apps
    model = django_apps.get_model(app_label, model_name)
    return _find_by_external_id(
        company, external_system, external_id, model) is not None


def _txt(valeur):
    """Forme texte stable d'une valeur (comparaison + journalisation)."""
    return '' if valeur is None else str(valeur)


def _identique(ancienne, nouvelle):
    """Vrai si les deux valeurs sont la MÊME donnée.

    La comparaison se fait sur la forme texte : une cellule CSV/XLSX arrive
    toujours en texte alors que la valeur stockée peut être typée — comparer
    brut ferait passer une réécriture inutile pour un vrai changement (et la
    ferait apparaître à tort comme un écrasement dans l'aperçu)."""
    return _txt(ancienne).strip() == _txt(nouvelle).strip()


def _est_vide(valeur, valeurs_vides=()):
    """Vrai si la valeur STOCKÉE compte comme « non renseignée ».

    ``None``/``''`` toujours ; plus les sentinelles de vide propres à la cible
    (``valeurs_vides``). Un ``DecimalField(default=0)`` par exemple — un tarif
    fournisseur à 0 n'est PAS un prix négocié, c'est un « prix à renseigner » :
    le remplir doit rester un remplissage, jamais un écrasement à autoriser."""
    if valeur is None or valeur == '':
        return True
    for vide in valeurs_vides:
        try:
            if valeur == vide:
                return True
        except (TypeError, ValueError):  # pragma: no cover - types exotiques
            continue
    return False


def _diff_fields(instance, fields, skip_keys=(), valeurs_vides=()):
    """Diff LECTURE SEULE entre une fiche existante et une ligne importée.

    Renvoie ``(ecrasements, remplissages)`` :

    * ``ecrasements`` — champs DÉJÀ REMPLIS dont la valeur diffère. Ce sont les
      SEULS changements destructeurs : une donnée réelle y serait remplacée.
      Format ``{'champ', 'ancienne', 'nouvelle'}``.
    * ``remplissages`` — champs vides que la ligne renseignerait (jamais
      destructeur). Format ``{'champ', 'nouvelle'}``.

    Une cellule vide n'apparaît dans aucune des deux listes : ``_row_to_fields``
    les a déjà écartées, donc un import ne peut jamais VIDER un champ rempli.

    Partagé par l'aperçu (``dry_run``) et l'écriture (``_apply_updates``) pour
    qu'ils ne puissent pas diverger.
    """
    ecrasements, remplissages = [], []
    for key, value in fields.items():
        if key in skip_keys or not hasattr(instance, key):
            continue
        if value in (None, ''):
            continue
        ancienne = getattr(instance, key, None)
        if _identique(ancienne, value):
            continue
        if _est_vide(ancienne, valeurs_vides):
            remplissages.append({'champ': key, 'nouvelle': _txt(value)})
        else:
            ecrasements.append({'champ': key, 'ancienne': _txt(ancienne),
                                'nouvelle': _txt(value)})
    return ecrasements, remplissages


def _apply_updates(instance, fields, skip_keys=(), ecraser=False,
                   valeurs_vides=()):
    """Met à jour une fiche existante à partir d'une ligne importée.

    Ne considère QUE les champs fournis non vides (une valeur absente n'efface
    jamais rien). Par défaut (``ecraser=False``) le comportement est
    REMPLISSAGE SEUL : un champ déjà rempli est laissé intact et la valeur
    entrante est renvoyée dans ``refuses`` au lieu d'être appliquée en silence.
    ``ecraser=True`` (opt-in explicite de l'appelant) applique aussi ces
    remplacements — et les journalise comme tels.

    Renvoie ``(changed, modifications, refuses)`` :

    * ``changed`` — noms des champs réellement écrits (``update_fields``) ;
    * ``modifications`` — pour CHAQUE champ écrit, sa valeur PRÉCÉDENTE et la
      nouvelle + ``ecrasement`` (vrai si la précédente n'était pas vide). C'est
      la trace qui rend l'import réversible ;
    * ``refuses`` — écrasements bloqués par le garde-fou (mode remplissage seul).
    """
    from apps.records.provenance import ecrire_si_libre

    ecrasements, remplissages = _diff_fields(
        instance, fields, skip_keys, valeurs_vides)
    changed, modifications, refuses = [], [], []

    for item in remplissages:
        # ACVI91 — un champ vidé par un humain reste vide (refus journalisé).
        if not ecrire_si_libre(instance, item['champ'], fields[item['champ']]):
            refuses.append(dict(item, ancienne=''))
            continue
        changed.append(item['champ'])
        modifications.append({'champ': item['champ'], 'ancienne': '',
                              'nouvelle': item['nouvelle'], 'ecrasement': False})

    for item in ecrasements:
        if not ecraser:
            refuses.append(dict(item))
            continue
        setattr(instance, item['champ'], fields[item['champ']])
        changed.append(item['champ'])
        modifications.append(dict(item, ecrasement=True))

    if changed:
        # ACVI26 — `save()` recalcule `*_normalise` mais n'écrit que les colonnes listées.
        derivees = [c.name for c in instance._meta.concrete_fields
                    if c.name.endswith('_normalise')]
        instance.save(update_fields=changed + derivees)
    return changed, modifications, refuses


def _journaliser_maj(instance, company, user, modifications, filename):
    """Trace d'audit d'une fiche modifiée par un import.

    Réutilise la primitive plateforme ``apps.audit.recorder`` (entonnoir ARC16 :
    ``AuditLog`` + diff structuré ``changes``) plutôt qu'un journal maison. UNE
    ligne d'audit par FICHE, portant le diff de tous ses champs modifiés — et
    non une ligne par champ : un import de 10 000 lignes en produirait des
    dizaines de milliers, avec autant de requêtes de chaînage.

    Best-effort de bout en bout (même contrat que ``recorder.record``) : une
    trace d'audit qui échoue ne casse jamais l'import.
    """
    if not modifications:
        return
    try:
        # ENF20 — via core.audit_registry ; 'update' = AuditLog.Action.UPDATE.
        from core.audit_registry import record
        resume = ', '.join(
            f"{m['champ']} « {m['ancienne']} » → « {m['nouvelle']} »"
            for m in modifications)
        prefixe = 'Import (écrasement)' if any(
            m['ecrasement'] for m in modifications) else 'Import'
        record(
            'update', instance=instance, company=company,
            user=user if getattr(user, 'pk', None) else None,
            detail=f'{prefixe} « {filename} » : {resume}'[:2000],
            changes=[{'field': m['champ'], 'old': m['ancienne'],
                      'new': m['nouvelle']} for m in modifications])
    except Exception:  # noqa: BLE001 — best-effort, ne jamais casser l'import (D-ENF22-BLE001)
        logger.debug('audit import échoué', exc_info=True)


# --- Primitive PARTAGÉE : le même garde-fou pour les importeurs MÉTIER --------
# Cinq importeurs spécialisés vivent hors de cette app (prix fournisseur,
# limites de crédit, entités, compteurs de contrat, tâches de projet) mais font
# exactement la même chose de dangereux : écrire sur des fiches EXISTANTES.
# Ils réutilisent DONC ces trois fonctions publiques — jamais une copie locale
# du diff, du remplissage-seul ou du journal (un second journal maison est la
# dette #1 mesurée du dépôt). L'app propriétaire garde son rapprochement
# métier ; seul le garde-fou est mutualisé.

def diff_import(instance, fields, skip_keys=(), valeurs_vides=()):
    """Aperçu LECTURE SEULE d'une ligne importée sur une fiche existante.

    Renvoie ``(ecrasements, remplissages)`` — voir ``_diff_fields``. C'est la
    fonction qu'un dry-run métier appelle pour répondre, AVANT toute écriture,
    à « quelles valeurs déjà saisies ce fichier remplacerait-il, et par quoi ? ».

    ``valeurs_vides`` : sentinelles de « non renseigné » propres à la cible
    (ex. ``(0,)`` pour un montant dont le défaut modèle est 0) — voir
    ``_est_vide``. À passer À L'IDENTIQUE à ``appliquer_maj_import``, sinon
    l'aperçu et l'écriture divergent.
    """
    return _diff_fields(instance, fields, skip_keys, valeurs_vides)


def appliquer_maj_import(instance, fields, company, user=None, filename='',
                         skip_keys=(), ecraser=False, valeurs_vides=()):
    """Écrit une ligne importée sur une fiche existante, avec le garde-fou.

    ``ecraser=False`` (défaut) = REMPLISSAGE SEUL : un champ déjà rempli n'est
    pas remplacé, la valeur entrante repart dans ``refuses``. ``ecraser=True``
    applique aussi les remplacements. Dans les deux cas, chaque champ écrit
    laisse sa valeur PRÉCÉDENTE (retour ``modifications``) et une ligne d'audit
    via la primitive plateforme ``apps.audit.recorder``.

    Renvoie ``(changed, modifications, refuses)`` — voir ``_apply_updates``.
    """
    # ASTK145 — un seul écrivain par ligne d'audit : la ligne UPDATE de cette
    # fiche est celle de ``_journaliser_maj`` (diff + fichier) ; le signal
    # générique du journal (``apps.audit.signals``) ne la double pas.
    instance._audit_update_dedie = True
    try:
        changed, modifications, refuses = _apply_updates(
            instance, fields, skip_keys=skip_keys, ecraser=ecraser,
            valeurs_vides=valeurs_vides)
    finally:
        instance._audit_update_dedie = False
    _journaliser_maj(instance, company, user, modifications, filename)
    return changed, modifications, refuses


def enregistrer_job(company, target, filename, user=None, mode='maj',
                    ecraser=False, statut=None, total_lignes=0, created=0,
                    updated=0, lignes=None):
    """Journalise un lot d'import dans ``ImportJob``/``ImportJobRow``.

    Le MÊME journal que celui de ``commit()`` (qui passe désormais par ici),
    ouvert aux importeurs métier des autres apps : un import de prix d'achat ou
    de limites de crédit apparaît dans le même historique, avec la valeur
    précédente de chaque champ écrit — donc réversible.

    ``lignes`` : liste de dicts ``{ligne, statut, motif, donnees, cible,
    cible_id, modifications, refuses}``. Les compteurs d'écrasements, de refus
    et d'erreurs en sont DÉDUITS (jamais recomptés à la main par l'appelant).
    """
    from .models import ImportJob, ImportJobRow
    lignes = list(lignes or [])
    error_count = sum(1 for ligne in lignes
                      if ligne.get('statut') == ImportJobRow.Statut.ERREUR)
    ecrasement_count = sum(
        1 for ligne in lignes for m in (ligne.get('modifications') or [])
        if m.get('ecrasement'))
    refus_count = sum(len(ligne.get('refuses') or []) for ligne in lignes)
    if statut is None:
        statut = (ImportJob.Statut.PARTIEL if error_count
                  else ImportJob.Statut.OK)

    job = ImportJob.objects.create(
        company=company, target=target, fichier_nom=filename, mode=mode,
        statut=statut, total_lignes=total_lignes,
        created_count=created, updated_count=updated,
        error_count=error_count, ecraser=bool(ecraser),
        ecrasement_count=ecrasement_count, refus_count=refus_count,
        created_by=user if getattr(user, 'pk', None) else None)

    job_rows = [
        ImportJobRow(
            job=job, ligne=ligne['ligne'],
            statut=ligne.get('statut') or ImportJobRow.Statut.OK,
            motif=ligne.get('motif'),
            donnees=ligne.get('donnees') or {},
            cible_type=ligne.get('cible') or '',
            cible_id=ligne.get('cible_id'),
            modifications=ligne.get('modifications') or [],
            refuses=ligne.get('refuses') or [])
        for ligne in lignes]
    if job_rows:
        ImportJobRow.objects.bulk_create(job_rows)
    return job


def _check_mode(target, mode):
    """Valide le couple cible/mode — MÊME règle pour l'aperçu et le commit (un
    mode refusé à l'écriture doit l'être aussi à l'aperçu)."""
    if mode not in MODES:
        raise ValueError("Mode d'import inconnu (creer, maj ou upsert).")
    if mode != 'creer' and target not in UPSERT_TARGETS:
        raise ModeNonSupporte(
            f"Le mode « {mode} » n'est pas supporté pour la cible « {target} » "
            "(seuls leads et clients supportent maj/upsert).")


# --- Rapprochement : helpers PARTAGÉS par l'aperçu et le commit ---------------
# L'aperçu doit désigner EXACTEMENT la fiche que le commit modifierait, sinon il
# ment. Les deux passent donc par ces mêmes fonctions (aucune duplication de la
# logique de rapprochement).

def _lead_par_contact(company, f, queryset=None):
    """AANA13 (D-AANA-3) — LE rapprochement contact des leads, partagé par le
    mode ``creer`` (doublon → ligne ignorée) et ``maj``/``upsert`` : e-mail OU
    téléphone NORMALISÉ (``crm.services.find_duplicates_by_contact``).
    Remplace l'ancien ``_doublon_lead`` (e-mail exact d'abord, et téléphone
    STRICTEMENT identique seulement sans e-mail) : ``b@x.ma,+212 612345678``
    passait à côté d'un lead ``a@x.ma,0612345678``."""
    from apps.crm.services import find_duplicates_by_contact
    dupes = find_duplicates_by_contact(
        company, phone=f.get('telephone'), email=f.get('email'),
        queryset=queryset)
    return dupes[0] if dupes else None


def _client_par_contact(company, f):
    """AANA13 (D-AANA-3) — le MÊME rapprochement pour les clients : e-mail
    (insensible à la casse) OU téléphone normalisé (clé QW10), via les
    sélecteurs ``crm.selectors`` (jamais ``crm.models``). Renvoie
    ``(client, cle)`` où ``cle`` nomme ce qui a RÉELLEMENT matché
    (``'email'``/``'telephone'``), ``(None, None)`` sinon.

    AUD824 — conserve le repli téléphone (un carnet terrain SANS colonne
    e-mail rejoué deux fois ne crée plus de second client) et l'étend : une
    ligne AVEC un e-mail nouveau mais le téléphone d'un client existant est
    aussi un doublon."""
    from apps.crm.selectors import find_client_by_email, find_client_by_phone
    if f.get('email'):
        client = find_client_by_email(str(f['email']), company=company)
        if client is not None:
            return client, 'email'
    if f.get('telephone'):
        client = find_client_by_phone(company, f['telephone'])
        if client is not None:
            return client, 'telephone'
    return None, None


def _lead_en_portee(lead, user):
    """ACVI1 — ``lead`` est-il dans la portée de ``user`` ?"""
    from apps.crm.selectors import leads_en_portee
    return leads_en_portee(user).filter(pk=lead.pk).exists()


def _match_lead(company, f, ext_id, external_system, user=None):
    """Lead rapproché en mode maj/upsert : identifiant externe d'abord, sinon
    contact normalisé (email/téléphone). ACVI1 — ``user`` borne le rapprochement
    à sa portée : un lead qu'il ne voit pas est absent (patron ACRM7)."""
    from apps.crm.models import Lead
    from apps.crm.selectors import leads_en_portee
    portee = leads_en_portee(user) if user is not None else None
    existing = _find_by_external_id(company, external_system, ext_id, Lead)
    if existing and portee is not None and not portee.filter(pk=existing.pk).exists():
        existing = None
    if existing is None:
        existing = _lead_par_contact(company, f, queryset=portee)
    return existing


#: ERR-W33-IMPORT-DOUBLON — motif d'une ligne ``upsert`` dont le contact appartient
#: à un lead de la société que l'appelant ne voit pas : ni créée, ni nommée.
RAISON_LEAD_HORS_PORTEE = (
    "contact déjà présent sur un lead de la société, hors de votre portée : "
    "ligne ignorée")


def _lead_hors_portee(company, f, ext_id, external_system):
    """ERR-W33-IMPORT-DOUBLON — appelée quand ``_match_lead`` n'a rien trouvé :
    la ligne vise-t-elle quand même un lead de la société (identifiant externe ou
    contact) ? ACVI1 le cache à l'appelant, mais le créer ferait un doublon."""
    from apps.crm.models import Lead
    return (
        _find_by_external_id(company, external_system, ext_id, Lead) is not None
        or _lead_par_contact(company, f) is not None)


def _match_client(company, f, ext_id, external_system):
    from apps.crm.models import Client
    existing = _find_by_external_id(company, external_system, ext_id, Client)
    if existing is None:
        existing = _client_par_contact(company, f)[0]
    return existing


def _homonyme_actif(company, nom):
    """Les produits ACTIFS de même nom, sans casse ni espaces autour."""
    from django.db.models.functions import Trim

    from apps.stock.models import Produit
    return Produit.objects.annotate(nom_net=Trim('nom')).filter(
        company=company, is_archived=False, nom_net__iexact=str(nom).strip())


def _doublon_produit(company, f):
    """La fiche que la ligne doublerait. Un même nom ne compte que si la
    référence manque d'un côté : deux références différentes font deux
    articles. Le catalogue réel n'est jamais écrasé par un import."""
    from django.db.models import Q

    from apps.stock.models import Produit
    sans_reference = Q(sku__isnull=True) | Q(sku='')
    if f.get('sku'):
        # ASTK297 — archivé par une annulation d'import : le commit le reprend.
        from apps.stock.services_import import article_annule
        doublon = Produit.objects.filter(company=company, sku=f['sku']).first()
        if doublon:
            return None if doublon.is_archived and article_annule(company, f) else doublon
        return _homonyme_actif(company, f['nom']).filter(
            sans_reference).first() if f.get('nom') else None
    if f.get('nom'):
        return _homonyme_actif(company, f['nom']).first()
    return None


def _raison_doublon_produit(f, doublon):
    """Motif d'ignorance affiché : dit VRAI sur la clé qui a matché."""
    if doublon.is_archived:
        return 'doublon (SKU existe, article archivé)'
    return ('doublon (SKU existe)' if f.get('sku') and doublon.sku == f['sku']
            else 'doublon (nom existe)')


# AANA12 — bornes d'un ``DecimalField(max_digits=10, decimal_places=2)``.
PRIX_MAX = 10 ** 8


def _nombre_saisi(valeur):
    """Cellule → ``Decimal`` (virgule décimale, espaces de milliers tolérés),
    ``None`` si illisible ou non fini (``abc``, ``NaN``, ``Infinity``)."""
    from decimal import Decimal, InvalidOperation
    brut = (str(valeur).replace('\xa0', '').replace(' ', '')
            .replace(',', '.'))
    try:
        nombre = Decimal(brut)
    except (InvalidOperation, ValueError):
        return None
    return nombre if nombre.is_finite() else None


def _champs_creation_produit(f, user):
    """Champs d'un produit créé par import : prix de vente par défaut 0 ;
    ADRG78 (D-ASTK-2) — le prix d'achat du fichier n'est écrit qu'avec
    ``prix_achat_voir``, comme le create REST (``ProduitSerializer.get_fields``)."""
    from decimal import Decimal
    f.setdefault('prix_vente', Decimal('0'))
    if user is not None and not user.can_view_buy_prices:
        f.pop('prix_achat', None)


def _valider_ligne_produit(f, user=None):
    """AANA12 — valide une ligne d'import produit SANS rien coercer en silence.

    Renvoie ``(champs, stock_ouverture, erreur)`` : ``erreur`` est le motif
    affiché dans ``skipped`` (``None`` si la ligne est valide). Prix : décimal
    ≥ 0 et < ``PRIX_MAX`` ; quantité : entier ≥ 0 (``2.7`` est refusé, jamais
    tronqué en 2). Partagé par le commit et l'aperçu. Sans ``prix_achat_voir``,
    la colonne prix d'achat est retirée AVANT le contrôle : ni refus, ni recopie."""
    champs = dict(f)
    if user is not None and not user.can_view_buy_prices:
        champs.pop('prix_achat', None)
    for cle in ('prix_vente', 'prix_achat'):
        if cle not in champs:
            continue
        saisi = champs[cle]
        nombre = _nombre_saisi(saisi)
        if nombre is None:
            return champs, 0, f'{cle} invalide : « {saisi} »'
        if nombre < 0:
            return champs, 0, f'{cle} négatif refusé : « {saisi} »'
        from django.apps import apps
        col = apps.get_model('stock', 'Produit')._meta.get_field(cle)
        if nombre >= PRIX_MAX or nombre >= 10 ** (col.max_digits - col.decimal_places):
            return champs, 0, f'{cle} hors bornes : « {saisi} »'
        if nombre.normalize().as_tuple().exponent < -col.decimal_places:
            return champs, 0, f'{cle} : plus de {col.decimal_places} décimales : « {saisi} »'
        champs[cle] = nombre
    ouverture = 0
    if 'quantite_stock' in champs:
        saisi = champs.pop('quantite_stock')
        nombre = _nombre_saisi(saisi)
        if nombre is None:
            return champs, 0, f'quantité invalide : « {saisi} »'
        if nombre != nombre.to_integral_value():
            return champs, 0, f'quantité non entière : « {saisi} »'
        if nombre < 0:
            return champs, 0, 'stock négatif refusé'
        ouverture = int(nombre)
    return champs, ouverture, None


def _creer_produit(company, f, user):
    """L'article de la ligne : neuf, ou repris d'une annulation d'import (ASTK297)."""
    from apps.stock.services_import import creer_ou_reprendre
    _champs_creation_produit(f, user)  # ADRG78
    return creer_ou_reprendre(company, f)


def _raison_doublon_client(cle):
    """AUD824 — même convention que ``_raison_doublon_produit`` : le motif
    affiché nomme la clé qui a RÉELLEMENT matché (``cle`` renvoyée par
    ``_client_par_contact``)."""
    return ('doublon (email existe)' if cle == 'email'
            else 'doublon (téléphone existe)')


def _analyser_conflits(target, rows, mapped, company, mode, external_system,
                       ecraser=False, user=None):
    """Rejoue le rapprochement du commit SANS RIEN ÉCRIRE (cœur de l'aperçu).

    Pour chaque ligne : quelle fiche existante elle vise, ce qu'elle
    ÉCRASERAIT (valeur actuelle → valeur du fichier, champ par champ) et ce
    qu'elle se contenterait de remplir. Les cibles créées uniquement et sans
    rapprochement (fournisseurs, équipements, devis, factures… — écriture
    déléguée à l'app propriétaire) n'ont rien à prévisualiser : aucune fiche
    existante n'y est jamais touchée.
    """
    external_system = external_system or DEFAULT_EXTERNAL_SYSTEM
    conflits = []
    resume = {'creation': 0, 'mise_a_jour': 0, 'ignoree': 0}
    ecrasements_total = 0
    lignes_ecrasees = 0
    tronque = False

    for i, row in enumerate(rows, 1):
        f = _row_to_fields(row, mapped)
        if not f:
            continue
        ext_id = f.pop('external_id', None)
        existing, action, raison = None, 'creation', None
        masquee = False

        # Mêmes lignes écartées d'emblée que par le commit, sinon les compteurs
        # de l'aperçu annonceraient des créations qui n'auront pas lieu.
        if target == 'leads' and not (
                f.get('nom') or f.get('email') or f.get('telephone')):
            continue
        if target in ('clients', 'products') and not f.get('nom'):
            continue

        if target == 'leads':
            if mode in ('maj', 'upsert'):
                existing = _match_lead(
                    company, f, ext_id, external_system, user=user)
                if existing is None and mode == 'maj':
                    action = 'ignoree'
                    raison = 'aucune correspondance (maj seule)'
                elif existing is None and _lead_hors_portee(
                        company, f, ext_id, external_system):
                    # Même décision que le commit ; la ligne ne nomme aucune fiche.
                    action, raison = 'ignoree', RAISON_LEAD_HORS_PORTEE
                    if len(conflits) < MAX_CONFLITS_DETAILLES:
                        conflits.append({
                            'ligne': i, 'action': action, 'raison': raison,
                            'cible': None, 'cible_id': None, 'cible_libelle': '',
                            'ecrasements': [], 'remplissages': [],
                        })
                    else:
                        tronque = True
            else:
                existing = _lead_par_contact(company, f)
                if existing is not None:
                    action, raison = 'ignoree', 'doublon (existe déjà)'
                    # ERR-W33-IMPORT-PORTEE (ACVI1) — un doublon hors de la portée
                    # reste un refus, sans son identifiant, son nom ni ses valeurs.
                    if user is not None and not _lead_en_portee(existing, user):
                        masquee = True
                        raison = 'doublon (fiche hors de votre portée)'
        elif target == 'clients':
            if mode in ('maj', 'upsert'):
                existing = _match_client(company, f, ext_id, external_system)
                if existing is None and mode == 'maj':
                    action = 'ignoree'
                    raison = 'aucune correspondance (maj seule)'
            else:
                existing, cle = _client_par_contact(company, f)
                if existing is not None:
                    action, raison = 'ignoree', _raison_doublon_client(cle)
        elif target == 'products':
            existing = _doublon_produit(company, f)
            if existing is not None:
                action, raison = 'ignoree', _raison_doublon_produit(f, existing)
            elif _valider_ligne_produit(f, user)[2]:
                # AANA12 — la ligne que le commit refusera n'est pas annoncée
                # comme une création.
                action = 'ignoree'
        else:
            continue

        if existing is not None and action != 'ignoree':
            action = 'mise_a_jour'
        resume[action] += 1

        if existing is None:
            continue

        ecrasements, remplissages = (
            ([], []) if masquee else _diff_fields(existing, f))
        if (target == 'products' and user is not None
                and not user.can_view_buy_prices):
            # ADRG63 (D-ASTK-2) — le prix d'achat actuel reste derrière son droit.
            ecrasements = [e for e in ecrasements if e['champ'] != 'prix_achat']
            remplissages = [r for r in remplissages if r['champ'] != 'prix_achat']
        if action == 'mise_a_jour' and ecrasements:
            lignes_ecrasees += 1
            ecrasements_total += len(ecrasements)
        if not ecrasements and not remplissages and action == 'mise_a_jour':
            continue  # rien à signaler : la ligne est identique à la fiche
        if len(conflits) >= MAX_CONFLITS_DETAILLES:
            tronque = True
            continue
        conflits.append({
            'ligne': i,
            'action': action,
            'raison': raison,
            'cible': existing._meta.label_lower,
            'cible_id': None if masquee else existing.pk,
            'cible_libelle': '' if masquee else str(existing)[:150],
            'ecrasements': ecrasements,
            'remplissages': [r['champ'] for r in remplissages],
        })

    return {
        'conflits': conflits,
        'conflits_tronques': tronque,
        'resume': resume,
        # Champs déjà remplis dont la valeur DIFFÈRE, sur les lignes qui seraient
        # effectivement mises à jour : le risque, indépendamment du garde-fou.
        'ecrasements_total': ecrasements_total,
        'lignes_ecrasees': lignes_ecrasees,
        # Ce qui serait RÉELLEMENT écrit compte tenu du garde-fou : 0 en mode
        # remplissage seul (défaut), sinon tous les écrasements ci-dessus.
        'ecrasements_appliques': ecrasements_total if ecraser else 0,
    }


def _raison_de_ne_pas_creer(mode, company, f, ext_id, external_system):
    """Pourquoi cette ligne sans correspondance ne crée pas de lead (``None`` : elle le crée)."""
    if mode == 'creer':
        return 'doublon (existe déjà)' if _lead_par_contact(company, f) is not None else None
    return RAISON_LEAD_HORS_PORTEE if _lead_hors_portee(company, f, ext_id, external_system) else None


@contextlib.contextmanager
def _verrou_lot(company, target):
    """ACNC45 — sérialise deux imports concurrents du même lot (société, cible).

    Verrou consultatif de TRANSACTION (``pg_advisory_xact_lock``, patron de
    ``calepinage/services/creation.py::_verrou_creation``) : à prendre DANS le
    ``transaction.atomic()`` de l'import et AVANT toute lecture de
    déduplication ; le second import attend le commit du premier puis voit ses
    lignes (« doublon »). Libéré seul en fin de transaction. No-op hors PostgreSQL."""
    from django.db import connection

    if connection.vendor == 'postgresql':
        empreinte = hashlib.blake2b(
            f'dataimport.lot:{company.pk}:{target}'.encode('utf-8'), digest_size=8).digest()
        with connection.cursor() as curseur:
            curseur.execute('SELECT pg_advisory_xact_lock(%s)',
                            [int.from_bytes(empreinte, 'big', signed=True)])
    yield


def _commit_raw(file_bytes, filename, target, company, user, mode='creer',
                external_system=None, mapping_name=None, ecraser=False):
    """Crée (mode=creer, défaut inchangé) ou rapproche+met à jour (maj/upsert)
    les enregistrements. Renvoie un récapitulatif (dont ``lignes`` : le détail
    ligne par ligne utilisé par XPLT2 pour le journal ``ImportJob``, et
    ``maj_par_ligne`` : pour chaque fiche modifiée, ses valeurs PRÉCÉDENTES).

    ``ecraser=False`` (défaut) = remplissage seul : les champs déjà remplis ne
    sont pas remplacés, les valeurs entrantes correspondantes sont remontées
    dans ``refuses``. ``ecraser=True`` = l'appelant assume les remplacements,
    qui sont alors tous journalisés (``ImportJobRow`` + ``AuditLog``).
    """
    verifier_cible_importable(target)
    # XPLT1 — le rapprochement maj/upsert n'est câblé que pour les cibles où un
    # contact (email/téléphone) permet un rapprochement fiable (leads, clients).
    # Les autres cibles gardent le comportement historique (création seule) et
    # refusent explicitement un mode qu'elles ne supportent pas encore, plutôt
    # que de l'ignorer silencieusement.
    _check_mode(target, mode)
    external_system = external_system or DEFAULT_EXTERNAL_SYSTEM
    headers, rows = parse_rows(file_bytes, filename)
    if len(rows) > MAX_ROWS:
        raise ImportTooLarge(
            f'Trop de lignes : {len(rows)} (max {MAX_ROWS}).')
    saved_mapping = None
    if mapping_name:
        from .models import ImportMapping
        m = ImportMapping.objects.filter(
            company=company, entity=target, nom=mapping_name).first()
        if m is not None:
            saved_mapping = m.mapping
    mapped, _ = _map_headers(headers, target, saved_mapping)
    created, updated, skipped = 0, 0, []
    # Ligne → fiche touchée + valeurs PRÉCÉDENTES de chaque champ modifié (+ les
    # écrasements refusés par le garde-fou). Persisté par ``commit()`` sur
    # ``ImportJobRow`` : c'est ce qui rend l'import auditable et réversible.
    maj_par_ligne = {}

    def _noter_maj(ligne, instance, modifications, refuses):
        if not modifications and not refuses:
            return
        maj_par_ligne[ligne] = {
            'cible': instance._meta.label_lower,
            'cible_id': instance.pk,
            'modifications': modifications,
            'refuses': refuses,
        }
        _journaliser_maj(instance, company, user, modifications, filename)

    # ERR51 — Tout l'import est atomique : une erreur en cours de boucle annule
    # l'intégralité du lot (jamais de demi-import laissant le compteur perdu et
    # une partie des lignes déjà créées). ACNC45 — verrou du lot avant toute déduplication.
    with transaction.atomic(), _verrou_lot(company, target):
        if target == 'leads':
            from apps.crm.models import Lead
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                if not f.get('nom') and not f.get('email') and not f.get('telephone'):
                    skipped.append({'ligne': i, 'raison': 'ligne vide'})
                    continue
                ext_id = f.pop('external_id', None)

                existing = None
                if mode in ('maj', 'upsert'):
                    existing = _match_lead(company, f, ext_id, external_system, user=user)

                if existing is not None:
                    _, modifications, refuses = _apply_updates(
                        existing, f, ecraser=ecraser)
                    _noter_maj(i, existing, modifications, refuses)
                    if ext_id:
                        _get_or_create_ref(
                            company, external_system, ext_id, existing)
                    updated += 1
                    continue

                if mode == 'maj':
                    skipped.append(
                        {'ligne': i, 'raison': 'aucune correspondance (maj seule)'})
                    continue

                # Création (mode=creer, ou mode=upsert sans correspondance).
                raison = _raison_de_ne_pas_creer(mode, company, f, ext_id, external_system)
                if raison:
                    skipped.append({'ligne': i, 'raison': raison})
                    continue
                tags = (f.pop('tags', '') or '')
                f['tags'] = (tags + (', ' if tags else '') + 'Import').strip(', ')[:500]
                lead = Lead.objects.create(company=company, **f)
                # AUD518 — le lead importé reçoit les MÊMES effets de création
                # que le chemin manuel (owner par défaut, chatter de création,
                # score + évaluation MQL), via la frontière
                # ``apps.crm.services`` — jamais ``crm.activity`` en direct.
                from apps.crm.services import finaliser_lead_importe
                finaliser_lead_importe(lead, user=user, lead_attrs=f)
                if ext_id:
                    _get_or_create_ref(company, external_system, ext_id, lead)
                created += 1

        elif target == 'clients':
            from apps.crm.models import Client
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                if not f.get('nom'):
                    skipped.append({'ligne': i, 'raison': 'nom manquant'})
                    continue
                ext_id = f.pop('external_id', None)

                existing = None
                if mode in ('maj', 'upsert'):
                    existing = _match_client(company, f, ext_id, external_system)

                if existing is not None:
                    _, modifications, refuses = _apply_updates(
                        existing, f, ecraser=ecraser)
                    _noter_maj(i, existing, modifications, refuses)
                    if ext_id:
                        _get_or_create_ref(
                            company, external_system, ext_id, existing)
                    updated += 1
                    continue

                if mode == 'maj':
                    skipped.append(
                        {'ligne': i, 'raison': 'aucune correspondance (maj seule)'})
                    continue

                if mode == 'creer':
                    doublon, cle = _client_par_contact(company, f)
                    if doublon is not None:
                        skipped.append(
                            {'ligne': i, 'raison': _raison_doublon_client(cle)})
                        continue
                client = Client.objects.create(company=company, **f)
                if ext_id:
                    _get_or_create_ref(company, external_system, ext_id, client)
                created += 1

        elif target == 'products':
            from apps.stock.models import MouvementStock
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                if not f.get('nom'):
                    skipped.append({'ligne': i, 'raison': 'nom manquant'})
                    continue
                # Le catalogue réel n'est JAMAIS écrasé par un import : un SKU
                # déjà présent fait ignorer la ligne (l'aperçu le dit, champ par
                # champ, via le même ``_doublon_produit``) — et, pour une ligne
                # SANS SKU, un homonyme actif (contrainte stock.0135).
                if doublon := _doublon_produit(company, f):
                    skipped.append({'ligne': i, 'raison': _raison_doublon_produit(f, doublon)})
                    continue
                # AANA12 — chaque valeur est VALIDÉE (jamais coercée en
                # silence) : une erreur nomme la ligne dans ``skipped``.
                # ERR52 — le stock d'ouverture (jamais négatif) passe par le
                # registre des mouvements (audit) comme partout ailleurs : on
                # crée le produit à 0 puis on enregistre un MouvementStock
                # ENTREE pour la quantité importée.
                f, opening, erreur = _valider_ligne_produit(f, user)
                if erreur:
                    skipped.append({'ligne': i, 'raison': erreur})
                    continue
                produit = _creer_produit(company, f, user)
                if opening > 0:
                    # AUD223 — le stock d'ouverture passe par le service
                    # unique de mouvement (miroir comptable + alerte
                    # seuil-bas), qui cale lui-même `quantite_stock`.
                    from apps.stock.services import record_stock_movement
                    record_stock_movement(
                        company=company, produit=produit,
                        type_mouvement=MouvementStock.TypeMouvement.ENTREE,
                        quantite=opening, quantite_avant=0,
                        quantite_apres=opening, created_by=user,
                        reference='', note='Stock initial (import)')
                created += 1

        # FG14 — Fournisseurs.
        elif target == 'fournisseurs':
            from apps.stock.models import Fournisseur
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                if not f.get('nom'):
                    skipped.append({'ligne': i, 'raison': 'nom manquant'})
                    continue
                if Fournisseur.objects.filter(
                        company=company, nom__iexact=f['nom']).exists():
                    skipped.append({'ligne': i, 'raison': 'doublon (nom existe)'})
                    continue
                Fournisseur.objects.create(company=company, **f)
                created += 1

        # FG14 — Équipements : résolution produit par SKU, installation par réf.
        # AUD517 — l'ÉCRITURE est déléguée à ``apps.sav.services``
        # (``creer_equipement_import``), jamais ``apps.sav.models`` : c'est là
        # que les garanties sont recalculées, le jeton QR posé, et la garde de
        # doublon alignée sur la contrainte DB (company, numero_serie).
        elif target == 'equipements':
            from apps.sav.services import creer_equipement_import
            from apps.stock.models import Produit
            from apps.installations.models import Installation
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                # Résolution produit (SKU obligatoire).
                produit_sku = f.pop('produit_sku', None)
                if not produit_sku:
                    skipped.append({'ligne': i, 'raison': 'produit_sku manquant'})
                    continue
                try:
                    produit = Produit.objects.get(company=company, sku=produit_sku)
                except Produit.DoesNotExist:
                    skipped.append({'ligne': i, 'raison': f'produit SKU inconnu : {produit_sku}'})
                    continue
                # Résolution installation (référence obligatoire).
                install_ref = f.pop('installation_ref', None)
                if not install_ref:
                    skipped.append({'ligne': i, 'raison': 'installation_ref manquant'})
                    continue
                try:
                    installation = Installation.objects.get(
                        company=company, reference=install_ref)
                except Installation.DoesNotExist:
                    skipped.append({'ligne': i, 'raison': f'installation inconnue : {install_ref}'})
                    continue
                # AUD517 — la garde de doublon vit désormais DANS le service
                # sav (alignée sur la contrainte DB réelle : company +
                # numero_serie, plus étroite que l'ancien quadruplet).
                # Normalisation date_pose (AANA85 : illisible ⇒ ligne refusée, nommée).
                raison = _normaliser_date_pose(f)
                if raison:
                    skipped.append({'ligne': i, 'raison': raison})
                    continue
                statut, message = creer_equipement_import(
                    company, f, produit=produit, installation=installation,
                    user=user)
                if statut == 'cree':
                    created += 1
                elif statut == 'doublon':
                    skipped.append(
                        {'ligne': i, 'raison': 'doublon (série existe)'})
                else:
                    skipped.append({'ligne': i, 'raison': message or 'erreur'})

        # NTMIG10 — Devis (en-têtes) : écriture DÉLÉGUÉE à
        # ``apps.ventes.services.creer_devis_import`` (jamais le modèle
        # ``Devis`` directement, même motif que ``factures`` ci-dessous).
        # ``external_id`` posé en ``ExternalRef`` comme ``leads``/``clients`` :
        # c'est ce qui permet à NTMIG11 de rattacher les lignes au bon
        # en-tête ensuite.
        elif target == 'devis':
            from apps.ventes.services import creer_devis_import
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                ext_id = f.pop('external_id', None)
                # AANA11 — rejeu idempotent : AVANT toute création (donc avant
                # de consommer un numéro DEV-…).
                if _document_deja_importe(
                        company, external_system, ext_id, 'ventes', 'Devis'):
                    skipped.append({'ligne': i, 'raison': RAISON_DOUBLON_REF})
                    continue
                statut, message, devis = creer_devis_import(
                    company, f, external_system=external_system, user=user)
                if statut == 'cree':
                    created += 1
                    if ext_id:
                        _get_or_create_ref(
                            company, external_system, ext_id, devis)
                else:
                    skipped.append({'ligne': i, 'raison': message or 'erreur'})

        # NTMIG10 — Factures (en-têtes) : écriture DÉLÉGUÉE à
        # ``apps.ventes.services.creer_facture_import`` (``Facture`` vit dans
        # ``apps.facturation``, ODX17 ; jamais un import direct ici, motif
        # XFLT22).
        elif target == 'factures':
            from apps.ventes.services import creer_facture_import
            for i, row in enumerate(rows, 1):
                f = _row_to_fields(row, mapped)
                ext_id = f.pop('external_id', None)
                # AANA11 — même garde que les devis (aucun numéro FAC consommé).
                if _document_deja_importe(
                        company, external_system, ext_id,
                        'facturation', 'Facture'):
                    skipped.append({'ligne': i, 'raison': RAISON_DOUBLON_REF})
                    continue
                statut, message, facture = creer_facture_import(
                    company, f, external_system=external_system, user=user)
                if statut == 'cree':
                    created += 1
                    if ext_id:
                        _get_or_create_ref(
                            company, external_system, ext_id, facture)
                else:
                    skipped.append({'ligne': i, 'raison': message or 'erreur'})

    return {'ok': True, 'target': target, 'mode': mode, 'ecraser': bool(ecraser),
            'created': created, 'updated': updated, 'skipped': skipped,
            'total': len(rows), 'headers': headers, 'rows': rows,
            'maj_par_ligne': maj_par_ligne}


def commit(file_bytes, filename, target, company, user, mode='creer',
           external_system=None, mapping_name=None, rollback_on_error=False,
           ecraser=False):
    """XPLT2 — enveloppe publique de ``_commit_raw`` : journalise l'import dans
    un ``ImportJob``/``ImportJobRow`` (statut par ligne, motif d'échec,
    contenu brut ré-importable) et applique le choix commit partiel (défaut,
    comportement historique inchangé) vs rollback atomique total.

    ``rollback_on_error=True`` : si NE SERAIT-CE QU'UNE ligne échoue, tout le
    lot est annulé (aucune création/mise à jour ne subsiste) — le job est
    journalisé statut ECHEC et la réponse renvoie l'erreur sans avoir rien
    persisté. ``rollback_on_error=False`` (défaut) : comportement historique —
    les lignes en échec sont signalées, les autres restent commitées.

    ``ecraser`` (défaut ``False`` = remplissage seul) : voir ``_apply_updates``.
    Chaque fiche modifiée laisse sur son ``ImportJobRow`` la valeur PRÉCÉDENTE
    de chaque champ écrit (``modifications``) et les écrasements bloqués par le
    garde-fou (``refuses``) — de quoi auditer et revenir en arrière.
    """
    from .models import ImportJob, ImportJobRow

    def _run():
        return _commit_raw(
            file_bytes, filename, target, company, user, mode=mode,
            external_system=external_system, mapping_name=mapping_name,
            ecraser=ecraser)

    if rollback_on_error:
        # Rejoue tout dans UNE transaction externe : si des lignes ont échoué,
        # on annule le lot entier plutôt que de garder les créations partielles.
        with transaction.atomic():
            result = _run()
            if result['skipped']:
                transaction.set_rollback(True)
    else:
        result = _run()

    rows = result.pop('rows', [])
    headers = result.pop('headers', [])
    maj_par_ligne = result.pop('maj_par_ligne', {})
    skipped_by_line = {s['ligne']: s['raison'] for s in result['skipped']}
    error_count = len(skipped_by_line)
    rolled_back = rollback_on_error and error_count > 0
    ecrasements = [m for detail in maj_par_ligne.values()
                   for m in detail['modifications'] if m['ecrasement']]
    refuses = [r for detail in maj_par_ligne.values() for r in detail['refuses']]

    if rolled_back:
        statut = ImportJob.Statut.ECHEC
    elif error_count:
        statut = ImportJob.Statut.PARTIEL
    else:
        statut = ImportJob.Statut.OK

    lignes = []
    for i, row in enumerate(rows, 1):
        raison = skipped_by_line.get(i)
        detail = {} if rolled_back else maj_par_ligne.get(i, {})
        lignes.append({
            'ligne': i,
            'statut': (ImportJobRow.Statut.ERREUR if raison
                       else ImportJobRow.Statut.OK),
            'motif': raison,
            'donnees': {h: row.get(h) for h in headers} if raison else {},
            'cible': detail.get('cible') or '',
            'cible_id': detail.get('cible_id'),
            'modifications': detail.get('modifications') or [],
            'refuses': detail.get('refuses') or [],
        })
    # Même journal que les importeurs métier des autres apps (primitive
    # partagée ``enregistrer_job``) : un seul historique, un seul format.
    job = enregistrer_job(
        company, target, filename, user=user, mode=mode, ecraser=ecraser,
        statut=statut, total_lignes=result['total'],
        created=0 if rolled_back else result['created'],
        updated=0 if rolled_back else result['updated'], lignes=lignes)

    result['job_id'] = job.pk
    result['statut'] = statut
    # Ce que l'import a réellement remplacé (et ce que le garde-fou a bloqué) :
    # remonté dans la réponse pour que l'écran le montre sans re-requêter.
    result['ecrasements'] = len(ecrasements)
    result['refuses'] = refuses
    if rolled_back:
        result['created'] = 0
        result['updated'] = 0
        result['ecrasements'] = 0
        result['refuses'] = []
    return result


def erreurs_csv_rows(job):
    """XPLT2 — lignes en ÉCHEC d'un ``ImportJob``, prêtes à être ré-écrites en
    CSV (mêmes en-têtes que le fichier d'origine + une colonne ``_motif``)."""
    from .models import ImportJobRow
    error_rows = job.rows.filter(statut=ImportJobRow.Statut.ERREUR).order_by('ligne')
    fieldnames = []
    seen = set()
    for r in error_rows:
        for k in r.donnees.keys():
            if k not in seen:
                seen.add(k)
                fieldnames.append(k)
    fieldnames.append('_motif')
    out_rows = []
    for r in error_rows:
        row = dict(r.donnees)
        row['_motif'] = r.motif or ''
        out_rows.append(row)
    return fieldnames, out_rows
