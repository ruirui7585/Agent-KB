# SEA Social PM Playbooks (Indonesia & Philippines)

## 1. PRD Skeleton

Use this checklist when drafting or reviewing a detailed product requirement for ID/PH social products:

1. Background & market context (`ID` / `PH` / global)
2. Problem statement & non-goals
3. Objective & success metrics (split by country/role where relevant)
4. Target users, roles & platform/device differences (Android vs iOS, host vs audience)
5. Entry points & end-to-end user flow
6. Core rules (triggers, eligibility, pricing/payout, Floor rounding, caps)
7. Localization & timezone rules (`EN` / `ID` / `FIL` long-word truncation, `UTC+7` vs `UTC+8` reset anchor)
8. Edge cases (weak network, background/kill, low-end Android downgrade, concurrent actions, idempotency)
9. Compliance, anti-judol & risk controls (age gating, moderation, anti-arbitrage, refund clawback)
10. Admin/ops configuration fields & permissions
11. Tracking plan & funnel definitions
12. Experiment & phased rollout plan (e.g., PH or ID single-country canary first)
13. Open questions (`TBD`)

## 2. ID / PH Rapid Diagnosis Checklist

When a metric drops or underperforms, inspect in this order:

1. **Country split**: Did the drop happen in `ID`, `PH`, or both? (Rules out local holidays, carrier/wallet outages, or regional traffic shifts.)
2. **Payment / store channel**: Is Google Play / Apple IAP healthy, or did a local wallet (`GoPay`/`DANA`/`GCash`/`Maya`) or coin-seller route fail?
3. **Device & network tier**: Is crash/ANR, slow cold-start, or RTC audio failure concentrated on low-RAM Android devices or 3G/4G weak networks?
4. **Supply health**: Did active rooms, host online hours, or agency shifts drop during peak local evening hours (`20:00–01:00` WIB/PHT)?
5. **Funnel bottleneck**: Traffic problem, onboarding/login drop, dead-room activation, first micro-pay friction, repeat-pay drop, or D7 retention leak?
6. **Fastest falsifiable test**: What is the smallest intervention we can ship or A/B test within one sprint?

## 3. Monetization & Anti-Judol Pressure Test

Before shipping any monetization, gifting, event, or randomized mechanic in ID/PH:

1. **Entry affordability**: Is there an accessible entry price point for mass-market ID/PH users, not just top whales?
2. **Value driver**: Is the payment driven by emotional reciprocity, social/family status, room atmosphere, or functional utility?
3. **Anti-judol / store-policy safety**:
   - Does any visual or copy resemble casino/slots/betting/jackpot?
   - Can ordinary payers convert probabilistic rewards directly or indirectly into cash?
   - Are odds, caps, and non-withdrawable virtual-item rules clean under Google Play, App Store, and Indonesian Kominfo scrutiny?
4. **Refund & settlement safety**: Are coin grants idempotent? What happens on delayed pending payment, refund clawback, or negative balance?
5. **Ops explainability**: Can local ID/PH ops and agency managers explain the rule in 2 sentences without confusion?
6. **Engineering clarity**: Are all thresholds, rounding rules, and timezone resets unambiguous?

## 4. Retention & Room Ecosystem Prompt

When designing retention or room-activity features for ID/PH:

1. **First value moment**: How quickly does a new user hear lively voices, join an interactive room, or get welcomed by a host/family?
2. **Social anchor**: What pulls them back tomorrow—a host they follow, a `Keluarga`/Family squad, karaoke/hangout routine, or an uncompleted streak?
3. **Low-end resilience**: If the user has a budget Android phone and patchy data, do gift animations, chat feeds, and mic switching stay smooth?
4. **Seasonal calendar**: Does the rollout align with or conflict with Ramadan/Lebaran (`ID`) or Ber-months/Christmas (`PH`)?
