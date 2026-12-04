---
name: page-client-batteries-0412
description: Reda 04/12/2026 — client quote page battery choice keeps « battery fills daily » but never reduces panels below sold; added panels explained (roof, inverter); capacity shown NOMINAL (5,12 kWh), never usable 4,6
metadata:
  type: project
---

Founder decisions of 04/12/2026 (lead Mohamed Rahmouni, DEV-202612-0012):

- **Battery choice on the client page (`/proposition/<token>`)**: the rule « every battery fills every day » is KEPT (panels may be added for a bigger bank), but it must NEVER REDUCE the panels below those SOLD (bug of 04/12: adding a battery took the client from 16 to 15 panels). When panels are added, the client gets a short explanation: how many and why, whether the roof of the calepinage holds them (said only when the roof capacity is measured), and whether the sold inverter still fits — judged by the calepinage simulation's CLIPPING (écrêtage), never the 80 % rule (see below). Price = quote TTC + the difference (batteries, added panels, inverter if changed), never a whole recomposed kit replacing the quote's price. The ERP's own sizing (generator, QJR612, see [[qjr5-decisions-fondateur]]) is unchanged.
- **Inverter on the client page (same day, AskUserQuestion)** — never the 80 % rule: the calepinage simulation's clipping loss, computed with the inverter ON THE QUOTE LINES (even if the calepinage designates none or another). (1) A battery tier that adds panels keeps the sold inverter up to 2 % clipping; above, the next model up is proposed and priced in. (2) A block « you lose X % because of the inverter; +Y DH for the next model; extra kWh and DH/year; payback of the extra cost » is shown only when the loss is ≥ 1 %; (3) it RECOMMENDS the upgrade only when the extra cost pays back faster than the installation itself (the quote's payback). DH come from re-running the savings study with the recovered production (clipped kWh are mostly exported at midday — never priced at the full kWh price). Note: Reda's « 78 % » was the calepinage's performance ratio (all losses), not inverter headroom.
- **Capacity shown to the client = NOMINAL** (Dyness 5,12 kWh per battery, total N × 5,12), the figure the client pays for — never the usable 4,6 kWh (5,12 × DoD 90 %). Energy calculations keep the usable capacity.
- The client page draws the quote's calepinage; a layout for MORE panels is derived only when the roof holds them.

**Why:** the client saw panels change when touching the battery choice and a capacity smaller than the battery bought.

**How to apply:** any client-facing battery label reads the fiche's `kwh_nominal`; never derive it from usable ÷ DoD (5,11). A battery tier on the client page never goes below the sold panel count.

Also established that day: copying/sharing the client-page link with « envoi » marks the quote « envoyé » (QJ-FUNNEL rule of 09/09) — that is by design, not a bug.
