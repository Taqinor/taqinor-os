# Lot 24 — comptages en production (lecture seule)

Lu le 2026-12-15 sur root@178.105.192.116, conteneur `erp-agentique-django_core-1`,
commit déployé `14c93eb1fd` (8 déc. 2026). Accès : accord permanent `docs/claude-memory/prod-read-access.md`.
Chaque requête tourne dans `transaction.atomic()` + `SET TRANSACTION READ ONLY`
(sortie vérifiée : `transaction_read_only = on`) puis `transaction.set_rollback(True)`.
Aucun montant, nom ni référence sorti : seulement des nombres de devis.
Script passé par l'entrée standard de `python manage.py shell` (aucun fichier écrit sur le serveur).

## Où vit l'économie du layout (code, dépôt local)
- `Devis.roof_layout['result']['savings']` (`apps/ventes/models.py::Devis.roof_layout`) ;
  la synchro (`domain/pipeline.py:800-809`, `domain/resynchronisation.py:1229-1232`) la copie via
  `domain/etude_schema.py::cles_etude_du_layout` dans `Devis.etude_params['economies_annuelles']`
  (aujourd'hui `int()` = troncature ; lot 23 : `entier_annuel` = `round()` au pair).
- Au rendu, `quote_engine/etude_chiffrage.py::chiffrer_etude` impose `etude['economies_annuelles']`
  aux deux options (`calculate_savings_roi(economie_imposee=…)`, `pricing.py:1799-1805`) si la clé
  est non nulle et le devis n'est pas C&I ; règles d'origine (`calcul_corrige` faux) : `int()` gardé ;
  règles corrigées : `entier_annuel` (lot 23, sans garde `_corrige`).
- Deux options : `apps/ventes/utils/options.py::deux_options_declarees(devis)`.

## Résultats
Parc : 618 devis — brouillon 386, envoye 77, accepte 8, refuse 5, expire 142.

(1) Layout portant `savings`
- `roof_layout` non vide : 440 (accepte 5, brouillon 238, envoye 65, expire 132).
- `roof_layout.result` dict : 420 ; clé `savings` présente : 28 (brouillon 22, envoye 4, expire 2).
- `result.savings` NON NUL : **0** (tous statuts). Donc deux options parmi eux : **0**.
- `Calepinage` / `CalepinageVersion` / `CalepinageVariante` .roof_layout.result.savings non nul : 0 / 0 / 0.
- `etude_params['economies_annuelles']` présente : 5 (brouillon 5), toutes de type `int`, non nulles,
  toutes en mode C&I => jamais imposées au PDF (`not _mode_ci`). Économie imposée (non C&I) : **0**.

(2) Économie annuelle à virgule, partie fractionnaire >= 0,5
- Acceptés : **0**. Envoyés : **0**. (Tous statuts : 0 ; aucune valeur à virgule stockée.)
- `roof_layout.result.savings` dont `round() != int()` (une prochaine synchro changerait) : 0.

Champs lus : `Devis.statut`, `Devis.roof_layout` (['result'], ['result']['savings'], clés de 'result'),
`Devis.etude_params` (['economies_annuelles'] + noms de clés contenant eco/saving),
`Devis.mode_installation`, `Devis.regles_calcul` (via `calcul_corrige`, min 1 / max 15),
lignes + registre de surcharges (via `deux_options_declarees`), `Calepinage*.roof_layout`.

## Limites
- `Devis.objects` (gestionnaire par défaut), toutes sociétés confondues ; pas de ventilation par société.
- Seul `etude_params` est lu ; un `economies_annuelles` posé par le registre de surcharges
  (`devis_etude_override`) n'est pas couvert par ce comptage.
- `entier_annuel` arrondit au pair : x,5 exact ne monte pas toujours ; sans objet ici (0 valeur à virgule).
- Instantané du 2026-12-15 ; le commit déployé ne contient pas encore le lot 23.

## Requêtes jouées (texte exact)
### Requête 1
```python
from django.db import connection, transaction
from collections import Counter, defaultdict
import math
with transaction.atomic():
    connection.cursor().execute('SET TRANSACTION READ ONLY')
    connection.cursor().execute('SHOW transaction_read_only')
    with connection.cursor() as cur:
        cur.execute('SHOW transaction_read_only'); print('transaction_read_only =', cur.fetchone()[0])
    from apps.ventes.models import Devis
    from apps.ventes.utils.options import deux_options_declarees
    from apps.ventes.domain.regles_calcul import calcul_corrige
    from apps.ventes.domain.etude_schema import MARCHES_CI
    C = defaultdict(Counter)
    def num(v):
        if isinstance(v, bool) or v is None: return None
        try:
            f = float(v)
            return f if math.isfinite(f) else None
        except (TypeError, ValueError): return None
    for d in Devis.objects.all().iterator():
        s = d.statut
        C['total'][s] += 1
        lay = d.roof_layout if isinstance(d.roof_layout, dict) else {}
        res = lay.get('result') if isinstance(lay.get('result'), dict) else {}
        ep = d.etude_params if isinstance(d.etude_params, dict) else {}
        ci = (d.mode_installation or '').strip().lower() in MARCHES_CI
        sav = res.get('savings')
        eco = ep.get('economies_annuelles')
        if sav is not None:
            C['Q1_layout_savings_non_nul'][s] += 1
            if num(sav): C['Q1_layout_savings_non_zero'][s] += 1
            if deux_options_declarees(d): C['Q1_layout_savings_ET_deux_options'][s] += 1
        if eco and not ci:
            C['Q1b_etude_eco_imposee(non CI)'][s] += 1
            if sav is not None: C['Q1b_etude_eco_imposee_ET_layout_savings'][s] += 1
            if deux_options_declarees(d): C['Q1b_etude_eco_imposee_ET_deux_options'][s] += 1
        if eco is not None:
            C['Q2_type_eco:' + type(eco).__name__][s] += 1
        f = num(eco)
        if f is not None and eco and not ci:
            fr = f - math.floor(f)
            if fr > 0: C['Q2_eco_a_virgule'][s] += 1
            if fr >= 0.5:
                C['Q2_eco_frac>=0.5'][s] += 1
                k = 'corrige' if calcul_corrige(d) else 'origine(int garde)'
                C['Q2_eco_frac>=0.5_regles_' + k][s] += 1
            if f > 0 and int(round(f)) != int(f):
                C['Q2_eco_entier_annuel!=int(+1MAD)'][s] += 1
                if calcul_corrige(d): C['Q2_eco_+1MAD_ET_corrige'][s] += 1
        fs = num(sav)
        if fs is not None and fs > 0 and not ci and int(round(fs)) != int(fs):
            C['Q2c_layout_savings_round!=int'][s] += 1
    print('niveau regles_calcul min/max:', Devis.objects.order_by('regles_calcul').values_list('regles_calcul', flat=True).first(), Devis.objects.order_by('-regles_calcul').values_list('regles_calcul', flat=True).first())
    for k in sorted(C):
        print(k, dict(sorted(C[k].items())), 'somme=', sum(C[k].values()))
    transaction.set_rollback(True)
```

### Requête 2
```python
from django.db import connection, transaction
from collections import Counter, defaultdict
with transaction.atomic():
    connection.cursor().execute('SET TRANSACTION READ ONLY')
    with connection.cursor() as cur:
        cur.execute('SHOW transaction_read_only'); print('transaction_read_only =', cur.fetchone()[0])
    from apps.ventes.models import Devis
    from apps.calepinage.models import Calepinage, CalepinageVersion, CalepinageVariante
    from apps.ventes.domain.etude_schema import MARCHES_CI
    C = defaultdict(Counter)
    rk = Counter(); epk = Counter()
    for d in Devis.objects.all().iterator():
        s = d.statut
        lay = d.roof_layout
        if lay: C['devis_roof_layout_non_vide'][s] += 1
        if isinstance(lay, dict) and isinstance(lay.get('result'), dict):
            C['devis_roof_layout_avec_result'][s] += 1
            for k in lay['result']: rk[k] += 1
        if lay and '"savings"' in __import__('json').dumps(lay): C['devis_roof_layout_cle_savings_nimporte_ou'][s] += 1
        ep = d.etude_params if isinstance(d.etude_params, dict) else {}
        for k in ep:
            if 'eco' in k.lower() or 'saving' in k.lower(): epk[k] += 1
        if 'economies_annuelles' in ep:
            eco = ep['economies_annuelles']; ci = (d.mode_installation or '').strip().lower() in MARCHES_CI
            C['etude_eco_cle_presente:' + ('CI' if ci else 'res/agri') + (':zero' if not eco else ':non_zero')][s] += 1
    print('cles de roof_layout.result (nb devis):', dict(rk))
    print('cles etude_params contenant eco/saving (nb devis):', dict(epk))
    for k in sorted(C): print(k, dict(sorted(C[k].items())), 'somme=', sum(C[k].values()))
    import json
    for M in (Calepinage, CalepinageVersion, CalepinageVariante):
        n = t = 0
        for lay in M.objects.values_list('roof_layout', flat=True).iterator():
            if lay: t += 1
            if isinstance(lay, dict) and isinstance(lay.get('result'), dict) and lay['result'].get('savings') is not None: n += 1
        print(M.__name__, 'roof_layout non vide =', t, '; result.savings non nul =', n)
    transaction.set_rollback(True)
```

## Sorties brutes
```
# requête 1
transaction_read_only = on
niveau regles_calcul min/max: 1 15
Q2_type_eco:int {'brouillon': 5} somme= 5
total {'accepte': 8, 'brouillon': 386, 'envoye': 77, 'expire': 142, 'refuse': 5} somme= 618
# requête 2
transaction_read_only = on
cles de roof_layout.result (nb devis): {'kwc': 420, 'panels': 420, 'savings': 28, 'annualKwh': 28, 'count': 11, 'signatureOmbrage': 1}
cles etude_params contenant eco/saving (nb devis): {'banque_recommandee': 12, 'recommended_option': 254, 'recommended_choice': 31, 'economies_annuelles': 5}
devis_roof_layout_avec_result {'accepte': 5, 'brouillon': 221, 'envoye': 63, 'expire': 131} somme= 420
devis_roof_layout_cle_savings_nimporte_ou {'brouillon': 22, 'envoye': 4, 'expire': 2} somme= 28
devis_roof_layout_non_vide {'accepte': 5, 'brouillon': 238, 'envoye': 65, 'expire': 132} somme= 440
etude_eco_cle_presente:CI:non_zero {'brouillon': 5} somme= 5
Calepinage roof_layout non vide = 13 ; result.savings non nul = 0
CalepinageVersion roof_layout non vide = 34 ; result.savings non nul = 0
CalepinageVariante roof_layout non vide = 0 ; result.savings non nul = 0
```

## 15/12 (03 h UTC) — économie rangée venue du calepinage (lecture seule, transaction READ ONLY)
- Devis au total : 619.
- `etude_params.production_source = 'calepinage'` ET `economies_annuelles` rangée : 0 (dont envoyés ou acceptés : 0).
- Économie rangée non marquée avec un plan portant `annualKwh` : 0.
- Conséquence : le retrait de l'économie du plan (branche `lot24/economie-plan`) ne change le chiffre d'AUCUN devis existant.
