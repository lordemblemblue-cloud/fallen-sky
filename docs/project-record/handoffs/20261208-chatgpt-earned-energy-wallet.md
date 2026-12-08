# Earned Enchantment Energy — 2026-12-08
Owner direction: prioritize shared energy; leave Tier Up unchanged. PR #771 was merged by owner; this follow-up uses main at 50df3712a9570f73f360505ee15e738b5e3d5def.

## In progress — preview earning implementation
- Real eligible legacy enemy defeat reward branch and successful local material-node claims feed one character-scoped 1,000-point wallet. Normal +2, elite/champion +10, boss +50, gathering +5 (provisional tuning from #771).
- Persistent on this device only, configured preview/test environment, actual anonymous character only; no simulated credits or spiritual/weapon test overrides. Ambient, training, cinematic server-pending, and duel kills excluded. Existing combat choreography and reward rules unchanged. Gathering uses claim count to reject replays; kill hook uses existing lethal branch and death marker. Web Locks serialize wallet writes across same-origin tabs; unsupported browser or checked-write failure does not award energy.
- New visible earned gauge and proposed forge cost in Blacksmith. Separate from the previous sample simulation. Existing Tier Up, material costs and all actual upgrades unchanged.
- Wallet key excluded from cloud sync. No real scrapping/spending, no authoritative server grant or weapon XP, no deployment.

## Evidence
Five isolated shared-wallet test groups passed, 25 assertions. Thirteen injected-storage/gate checks passed, including character separation, duplicate reward, failed save and disabled live gate. Full repository tests, browser preview, exact host configuration and real cross-tab behavior not run.

## Blocking authority work
Existing itemUpgrade uses per-item rows and independent filter/update calls; no demonstrated atomic cross-item wallet debit + item mutation + inventory consumption or durable trusted kill receipts. Do not enable real spending or accept client-generated kill claims in the restricted server economy. Need a transactional adapter, authoritative reward receipts, reconciliation and concurrency tests. This patch does not claim production completion. Owner approves merge and publish.
