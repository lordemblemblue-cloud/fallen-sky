# Shared Enchantment Energy — Blacksmith proposal and integration contract

Owner request: replace material-specific percentage enchantment farming with one reusable gauge filled by kills, farming/gathering and breaking down unwanted materials/equipment. The gauge belongs to the character, not a weapon. The values below are provisional, not owner-approved balance.

## Player flow
- Show Enchantment Energy (e.g. 320 / 1,000) in the Blacksmith above the percentage enchant controls, with a readable bar, exact cost and balance after the attempt. Add a permanent How to fill this gauge description.
- Combat and eligible gathering awards charge automatically. Add a Scrap tab with equipment/material selection, quantity, exact yield, confirmation and a results notice. Excess energy must never silently destroy selected scrap: reject when the full yield cannot fit.
- Select any percentage-eligible owned equipment, including weapons, then use shared energy rather than specific reinforcement stones. Existing item caps, +5-point success increment, failure/downgrade and protected-attempt behavior remain unchanged. Do not alter slots, Combine, Refine, Over-Enchant or other distinct systems without approval.
- No separate gauge per weapon. Switching items preserves charge; spending charge on one item reduces the same pool for the others.

## Provisional tuning
Capacity 1,000. Normal/elite/boss defeat +2/+10/+50. Eligible gathering completion +5. Eligible surplus material +5 per unit; actual material eligibility must be server-side allowlisted, and rare quest/catalyst items are protected by default. Common/uncommon or unique/rare/elite or epic/legendary/mythic equipment +20/+30/+50/+80/+150/+200. Reinforcement cost is 20 energy per current stone-cost unit, with an additional 20 for protected attempts. Existing reinforcement cost growth makes later attempts more expensive. Existing stones are not removed from inventories; eligible surplus stones can be offered for conversion via explicit scrap confirmation after migration approval.

## Implementation boundary / next work
The isolated shared module implements quotes, balance constraints and provisional amounts. It is deliberately not called from production: itemUpgrade currently rolls and records item upgrades and spent drop IDs using the saved inventory; a purely local bar would bypass that authority. Its list/roll paths, Character Vault reconciliation and restore semantics must support the new shared wallet and salvage receipts before enabling any spending. Do not use a client-controlled balance, kill count or reward amount as authority.
- Create one character-scoped authoritative wallet/operation ledger with durable unique event IDs and atomic compare-and-set/transactions covering balance, item upgrade or consumed item IDs, and replayable result. Serialize across all items and devices. If the provider cannot support atomic commit, keep the feature off until a safe idempotent transaction scheme is proven.
- Wire only validated kill/harvest receipts to credit, excluding training dummies, repeats, starter-item farming and synthetic/preview events. Confirm the real farming system and eligible rewards. Do not double credit old inventory or repeated save snapshots.
- Verify ownership and current server-side lock/equipment/preset/starter/quest status and donor/consumed/destroyed records. Quote from actual rarity, never from supplied client values. Confirm before destroying; allow manual scrapping only. Material quantities must resolve to actual unspent drop IDs.
- Update itemUpgrade, service gateway, inventory reconciliation, restoration and both the normal/auto blacksmith flows together; display current balance and next attempt cost using the same shared rules. Retain old flow behind an explicit feature gate until tested; no live switch or data migration in this PR.
- Acceptance: multiweapon shared balance, kill/gather/scrap credit, full gauge refusal, duplicate and concurrent requests, stale save reconciliation, locked/equipped/preset/quest items, reconnect, failure and protected attempt, cap checks, character switching and preview isolation; browser layout and save migration.

## Evidence
The pure model is a first implementation step only. Sixteen isolated logic assertions passed when constructing the module. Runtime wiring, server persistence, actual UI, economy migration, automated repository tests and gameplay verification remain pending.
