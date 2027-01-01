# READ-ONLY probe. Direct ORM SELECTs only, inside a READ ONLY transaction. Prints counts, never names or texts.
import re, statistics
from bisect import bisect_left, bisect_right
from collections import Counter, defaultdict
from datetime import timedelta
from django.db import connection, transaction
from django.contrib.auth import get_user_model
from django.utils import timezone
from apps.notifications.models import Notification, PushSubscription

NOW = timezone.now()
CUT = NOW - timedelta(days=60)
SEEN = 20  # the bell shows the 20 latest rows

def title(t): print('\n== ' + t)
def med(v): return round(statistics.median(v), 2) if v else '-'
def pct(a, b): return '%.1f%%' % (100.0 * a / b) if b else '-'

def run():
    if connection.vendor == 'postgresql':
        with connection.cursor() as c: c.execute('SET TRANSACTION READ ONLY')
    R = list(Notification.objects.order_by('id').values('id', 'recipient_id', 'event_type', 'link', 'read',
             'read_at', 'archived', 'created_at', 'programmee_pour'))

    def a_totals():
        title('A. TOTALS')
        print('rows', len(R), '| read', sum(r['read'] for r in R), '| archived', sum(r['archived'] for r in R),
              '| still waiting for delivery', sum(r['programmee_pour'] is not None for r in R))
        for d in (7, 30, 60, 90):
            x = [r for r in R if r['created_at'] >= NOW - timedelta(days=d)]
            k = sum(r['read'] for r in x)
            print('last %d days: %d rows, %d read (%s)' % (d, len(x), k, pct(k, len(x))))

    def b_purge():
        title('B. DELETED BY THE 60-DAY CLEANUP (read rows are deleted, unread ones kept)')
        print('read rows older than 60 days still here (0 = cleanup works):',
              sum(r['read'] and r['created_at'] < CUT for r in R))
        for nom, x in (('older than 60 days', [r for r in R if r['created_at'] < CUT]),
                       ('last 60 days', [r for r in R if r['created_at'] >= CUT])):
            if x:
                span = x[-1]['id'] - x[0]['id'] + 1
                print('%s: %d rows, %d ids in range, %s missing' % (nom, len(x), span, pct(span - len(x), span)))
        print('(missing ids = deleted rows OR rolled-back inserts; compare the two lines)')
        m = defaultdict(lambda: [0, 0])
        for r in R:
            k = r['created_at'].strftime('%Y-%m'); m[k][0] += 1; m[k][1] += r['read']
        for k in sorted(m): print(k, 'rows', m[k][0], 'read', m[k][1])

    def c_users():
        title('C. PER PERSON, LAST 60 DAYS (user id only)')
        by = defaultdict(list)
        for r in R:
            if r['created_at'] >= CUT: by[r['recipient_id']].append(r)
        push = Counter(PushSubscription.objects.values_list('user_id', flat=True))
        last = {}
        try:
            with transaction.atomic():
                from django.db.models import Max
                from authentication.models import UserSession
                last = dict(UserSession.objects.values_list('user_id').annotate(x=Max('last_seen_at')))
        except Exception as e: print('sessions not read:', type(e).__name__)
        act = dict(get_user_model().objects.values_list('id', 'is_active'))
        for u, x in sorted(by.items(), key=lambda t: -len(t[1])):
            ts = sorted(r['created_at'] for r in x)
            h = [(ts[i + SEEN] - ts[i]).total_seconds() / 3600 for i in range(len(ts) - SEEN)]
            ls = last.get(u)
            print('user', u, '| active', act.get(u), '| received', len(x), '| per day %.1f' % (len(x) / 60),
                  '| read', sum(r['read'] for r in x), '| push devices', push.get(u, 0),
                  '| session last seen', ls.date() if ls else '-',
                  '| median hours before a row leaves the 20 shown', med(h))

    def d_reads():
        title('D. HOW THE READ ROWS WERE READ')
        x = [r for r in R if r['read']]
        print('no read time', sum(r['read_at'] is None for r in x))
        g = Counter((r['recipient_id'], r['read_at']) for r in x if r['read_at'])
        print('marked together (mark all read):', sum(n for n in g.values() if n > 1),
              '| one by one:', sum(n for n in g.values() if n == 1))
        print('by person', dict(Counter(r['recipient_id'] for r in x)))
        print('by type', Counter(r['event_type'] for r in x).most_common())
        print('median hours before reading', med([(r['read_at'] - r['created_at']).total_seconds() / 3600
                                                  for r in x if r['read_at']]))
        print('reading days', sorted(Counter(str(r['read_at'].date()) for r in x if r['read_at']).items()))

    def e_types():
        title('E. TYPES, LAST 60 DAYS: VOLUME AND REPEATS')
        t = defaultdict(lambda: [0, 0, 0, 0]); prev = {}
        for r in sorted((r for r in R if r['created_at'] >= CUT), key=lambda r: r['created_at']):
            v = t[r['event_type']]; v[0] += 1; v[1] += r['read']
            if not r['link']: v[3] += 1; continue
            k = (r['recipient_id'], r['event_type'], r['link'])
            if k in prev and r['created_at'] - prev[k] <= timedelta(hours=24): v[2] += 1
            prev[k] = r['created_at']
        for k, v in sorted(t.items(), key=lambda i: -i[1][0])[:25]:
            print(k, '| sent', v[0], '| read', v[1], '| repeat of same link to same person within 24 h', v[2],
                  pct(v[2], v[0]), '| without link', v[3])

    def f_acted():
        title('F. UNREAD BUT ACTED ON: lead notifications followed by an act of the same person on that lead')
        from apps.crm.models import LeadActivity
        x = []
        for r in R:
            m = re.search(r'lead=(\d+)', r['link'] or '')
            if m and r['created_at'] >= CUT: x.append((r, int(m.group(1))))
        acts = defaultdict(list)
        for l, u, c in LeadActivity.objects.filter(created_at__gte=CUT, user__isnull=False).order_by(
                'created_at').values_list('lead_id', 'user_id', 'created_at'): acts[(l, u)].append(c)
        s = defaultdict(lambda: [0, 0, 0, 0])
        for r, l in x:
            a = acts.get((l, r['recipient_id']), []); c = r['created_at']; d = timedelta(hours=24)
            v = s[r['event_type']]; v[0] += 1
            v[1] += bisect_right(a, c + d) > bisect_right(a, c)
            v[2] += bisect_left(a, c) > bisect_left(a, c - d)
            v[3] += r['read']
        for k, v in sorted(s.items(), key=lambda i: -i[1][0]):
            print(k, '| sent', v[0], '| acted within 24 h after', v[1], pct(v[1], v[0]),
                  '| acted in the 24 h BEFORE (baseline)', v[2], pct(v[2], v[0]), '| read', v[3])

    for f in (a_totals, b_purge, c_users, d_reads, e_types, f_acted):
        try:
            with transaction.atomic(): f()
        except Exception as e: print('SECTION FAILED', f.__name__, type(e).__name__, str(e)[:200])

with transaction.atomic(): run()
