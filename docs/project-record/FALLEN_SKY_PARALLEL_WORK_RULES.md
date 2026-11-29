# Fallen Sky parallel-agent work rules
Owner-requested 2026-11-28. Coordination only; this branch is intentionally separate from main. Existing AGENTS.md, project record, ownership, story canon, approvals and no-unapproved-merge/publish rules remain authoritative. This is a cooperative reservation protocol, not an enforced distributed lock against nonparticipating agents.

## Mandatory start gate (all ChatGPT, Claude, Gemini, Codex sessions)
1. Read current main AGENTS.md, docs/project-record/{README,AGENT_HANDOFF_PROTOCOL,FALLEN_SKY_RECORD,BACKLOG,WORK_PACKAGES,MISSING_INFORMATION}.md, relevant story index/R61/R129 and the current remote coordination branch's FALLEN_SKY_AGENT_WORKBOARD.json. Inspect open PRs, branches, handoffs and active agents/automation as available; adoption is not proof of availability. If a task is already being done outside the board, contact the owner/agent using its PR or issue; do not duplicate or impersonate.
2. Use a unique nonsecret agentSessionId (agent + unique chat/session suffix) and prompt ID. Choose the first eligible unfinished work item in your assigned queue; one active task per session. Check every other active and reserved-next task for overlap: exact task ID, related scene/asset or interface, actual paths (including directory-prefix intersection), and branch. Treat shared runtime files, indices, schemas, generated assets and cross-game infrastructure as exclusive write paths. A different branch does not make the same edit safe. Read-only work is allowed without changing the other agent's files.
3. If another agent owns the item, record which claim/PR you checked and select a distinct dependency-ready item in your assigned queue; otherwise report BLOCKED and wait for explicit handoff. Do not advance the same item concurrently. If your queue has no unclaimed eligible item, stop rather than invent work. A reservation for next item is exclusive but not authority to start editing it. Do not reserve more than one next item.
4. Fetch the **latest blob SHA of the JSON board on coordination/fallen-sky-workboard**. Preserve all other claims and history. Submit a single compare-and-swap update using that exact SHA (GitHub update_file or Contents API PUT with sha and branch), atomically claiming current task, exact planned paths, shared interfaces and at most one eligible next reservation. If conflict or any uncertain response, reread and reconcile; never force push or use stale data. Re-fetch the board and verify your session's claim and reservation persisted and that they remain conflict-free BEFORE creating/editing a work branch. If GitHub access is unavailable, no writes or claims; provide local draft/read-only review only.
5. Set checkMarkers to explicit true/false with evidence/time: [ ] latest main read; [ ] other claims and reservations checked; [ ] open PRs/branches/handoffs checked; [ ] path/asset/interface overlap clear; [ ] prerequisites/approval verified; [ ] CAS claim persisted; [ ] next reservation clear (or none with reason). Unknown is false. Include checked PR links and conflicts in note. Update lastCheckedUtc. A missing dependency may be handled as an explicitly scoped documentation/decision task only, never unapproved implementation.
6. Open a dedicated topic branch from current main and a draft PR naming the board claim, exact scope, paths, current task, next intended task and blockers; never use the coordination branch for implementation. Register branch and PR URL via fresh CAS. No direct pushes to main, no merge/publish/spend without explicit owner authorization. Do not share a checkout with another agent.

## During work / handoff
Before expanding scope, modifying a shared file, committing/pushing, integrating, or finishing: re-fetch main and ledger, inspect new PR changes, repeat overlap checks, reconcile actual changes. If a new conflict appears stop before write, notify via PR/issue and transfer ownership explicitly. Never auto-expire a claim or steal an inactive claim; stale work requires contact or owner-authorized release. Keep current task, stage, blocker, last checked timestamp, next reservation and evidence up to date via SHA CAS. Next task may be changed only in same fresh conflict-checked update. Work stays in current task until complete or explicitly blocked and handed back; no unrelated edits.

Completion: report exact files, commit/PR, tests executed and raw results, visual/device results or NOT RUN, dependencies and decisions, tracker gate changes with evidence, and remaining work. Use states CLAIMED, IN_PROGRESS, BLOCKED, REVIEW, HANDED_OFF, VERIFIED; don't mark 100% until all required gates and owner acceptance are evidenced. Append immutable-style history record and release/transfer only via CAS; preserve blockers and review ownership, never silently drop a task. If a next task is eligible, promote reservation atomically after releasing current claim, refresh main, rerun checks, and record a new next reservation. If review remains pending keep review ownership clearly assigned. Never claim another agent's progress.

## Handoff note template
- Agent/session ID and prompt ID:
- Current task ID / stage / state:
- Main SHA / branch / PR or issue:
- Exclusive paths, assets, shared interfaces:
- Other agents checked (claim IDs, PR links, UTC):
- [ ] main fetched [ ] other agents and next reservations checked [ ] open PRs/branches checked
- [ ] no path/asset/interface overlap [ ] prerequisites/approval clear [ ] CAS claim verified
- Next intended task ID / planned paths / dependencies / reserved or not:
- [ ] next task checked against current and reserved work (or explicitly none)
- Completed/evidence and remaining work:
- Exact tests / live checks / failures:
- Handoff recipient/owner decision / release:
- Updated UTC:

## Important
This ledger is not a security boundary or guarantee against nonparticipating writers. Do not store credentials or personal identifiers. If active legacy agents are not registered, reconcile via the existing project handoff process before writes. Existing automation must adopt these rules or be coordinated separately by the owner. Maintain stable M01–M20, S01–S55, D01–D50, NPC, MAP, CAN, SYS and ART tracker IDs; no automatic restoration of the old map or Three Roads. Claude owns terrain; narrative and systems agents work within existing ownership and approval gates.
