# SYS33 — Guest world presence validation and integration handoff

**Status: documentary review candidate; runtime changes not authorized or applied.**

- Repository: lordemblemblue-cloud/fallen-sky
- Pinned source main: `c52d877e117df0965f332f36c966c197b1e6fe45`
- Agent: `chatgpt-infrastructure-sys33-42-20261129-0235Z`
- Exclusive scope: this file only. Next reservation: SYS34_PVP_AUTHORITY_VALIDATION.md, documentation only.
- Coordination: [issue #298](https://github.com/lordemblemblue-cloud/fallen-sky/issues/298); [existing guest relay PR #335](https://github.com/lordemblemblue-cloud/fallen-sky/pull/335).
- No changes to guest client, Node relay, tests, game views, server permissions, shared interfaces, renderer, security workflow, deployment or main. The global coordination ledger remains unreconciled; the documentation claim is not ownership of runtime files.

## Existing implementation and reproduced defect

PR #335 already supplies presentation-only guest world presence (merge `70f55bf8cbbd0b19b7cca2b002f5fb43bd471ee6`). Do not build a competing service. The client uses an explicitly configured secure relay URL and the server assigns socket-scoped ephemeral presentation IDs. The relay enforces a per-process 20-seat cap, restricted pose payload, scene filtering, exact origin allowlist, rate and idle limits. It does not authorize combat, economy, account membership, rewards or persistent gameplay identity. Public guest entry stays intact; restricted endpoints retain server-side authorization.

At the pinned main source, `src/components/game3d/network/guestWorldPresence.mjs` opens a socket even if the initial scene is unsupported, and an unsupported transition clears local peers but leaves the old socket admitted. The server may continue showing its last pose until close/idle cleanup (30-second pose timeout). The old scene registry is not automatically valid for replacement-world content. This is a reproduced isolated lifecycle defect, not a verified incident in the deployed game.

## Candidate lifecycle (not applied)

1. Open only for a recognized scene; otherwise report offline and consume no seat.
2. On unsupported transition, cancel retry, clear remote peers, clear admission and detach current socket from message handlers by identity. Close that socket and keep it as the closing reference.
3. On supported reentry, do not open a second socket while the first is closing. After the old close callback, request a fresh admission only if still mounted and scene is supported. No gameplay authority or durable guest ID comes from this admission.
4. Supported-to-supported movement retains the existing socket, clears stale presentation, filters old-scene snapshots and updates scene on the next permitted pose.
5. On unmount, stop callbacks and pending retry; do not reopen when a closing socket later reports closed. Failed initial admission stays failed until a deliberate new attempt/scene cycle; no automatic matchmaking queue.
6. If close throws or does not complete, keep the candidate fail-closed rather than silently allocate another seat. Real relay close ordering and recovery UX need separate acceptance.

### Exact proposed code changes

The following excerpt is review material, not executable repository code. Apply only after verified source ownership and after comparing the current source to the pinned blob. Keep the existing packet validation, welcome handling, update throttling and scene filtering unchanged.

```diff
--- a/src/components/game3d/network/guestWorldPresence.mjs
+++ b/src/components/game3d/network/guestWorldPresence.mjs
@@ -27,11 +27,12 @@
 }
 export function connectGuestWorldPresence({url,initialScene,socketFactory=u=>new globalThis.WebSocket(u),
   onStatus=()=>{},onPlayers=()=>{},clock=Date.now}) {
-  let scene=initialScene, socket=null, stopped=false, admitted=false, lastSent=-Infinity, retry=null, retried=false;
+  let scene=initialScene, socket=null, stopped=false, admitted=false, lastSent=-Infinity, retry=null, retried=false, closing=null;
   const clear=()=>onPlayers([]);
   const report=(status,count=null)=>onStatus({status,count,max:20});
+  const cancelRetry=()=>{if(retry!==null)globalThis.clearTimeout(retry);retry=null;};
   const open=()=>{
-    if(stopped)return;
+    if(stopped||closing||socket||!scenes.has(scene))return;
     report('connecting');
     let current;
     try{current=socketFactory(url);}catch{report('error');return;}
@@ -51,17 +52,30 @@
       report('connected',message.count);onPlayers(players);
     };
     current.onclose=()=>{
-      if(stopped||socket!==current)return;
+      if(stopped)return;
+      if(closing===current){closing=null;if(scenes.has(scene))open();return;}
+      if(socket!==current)return;
+      socket=null;
       const wasAdmitted=admitted;admitted=false;clear();report('error');
       // Recover once from an established connection dropping, not from a full
       // or unreachable initial server. This is not a waiting queue.
-      if(wasAdmitted&&!retried){retried=true;retry=globalThis.setTimeout(open,1500);}
+      if(wasAdmitted&&!retried){retried=true;retry=globalThis.setTimeout(()=>{retry=null;open();},1500);}
     };
     current.onerror=()=>{if(!stopped&&socket===current&&!admitted)report('error');};
   };
-  open();
+  if(scenes.has(scene))open();else report('offline');
   return {
-    setScene(next){if(next===scene)return;scene=next;lastSent=-Infinity;clear();},
+    setScene(next){
+      if(stopped||next===scene)return;
+      const wasSupported=scenes.has(scene);
+      scene=next;lastSent=-Infinity;clear();
+      if(!scenes.has(scene)){
+        cancelRetry();retried=false;admitted=false;
+        const previous=socket;socket=null;
+        if(previous){closing=previous;try{previous.close();}catch{/* await close or fail closed */}}
+        report('offline');
+      }else if(!wasSupported&&!socket&&!closing&&retry===null){open();}
+    },
     update(pose){
       if(stopped||!admitted||socket?.readyState!==1||!scenes.has(scene)||!pose)return;
       const now=clock();
@@ -71,6 +85,6 @@
       const anim=typeof pose.anim==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(pose.anim)?pose.anim:'idle';
       try{socket.send(JSON.stringify({t:'pose',scene,x,y,z,yaw,anim}));lastSent=now;}catch{/* next frame can retry */}
     },
-    close(){stopped=true;admitted=false;if(retry!==null)globalThis.clearTimeout(retry);try{socket?.close();}catch{/* closed */}clear();}
+    close(){stopped=true;admitted=false;cancelRetry();try{socket?.close();}catch{/* closed */}clear();}
   };
 }
```

## Evidence and reproducibility

Node v22.16.0; local native WebSocket client integration uses Python websockets 16.0 substitute fixture on loopback, NOT the actual Node presence relay. SHA-1 Git blob hashes checked again for all local inputs:

| Input | Git blob |
| --- | --- |
| Original guestWorldPresence.mjs | bf30195b0e35da49524244dc5a8688b2ade1f3aa |
| candidate.mjs | 1ae4dfc562d92de27c7e20e9fb5980901fe9ecfb |
| audit.test.mjs | ff9080471de65dd6eee07f8ea4b4f55d14d78455 |
| wire_fixture.py | db4ecb7e2081e529a6cb0763707a0c60b79cd971 |
| wire.test.mjs | c13fe0b2331a76b81019f5229a86baa7684229a1 |

Local review archive `fallen-sky-sys33-network-validation.zip` was supplied in the prior chat; its fixtures are not committed to GitHub. Exact command lines from the isolated archive directory:

```sh
git hash-object guestWorldPresence.mjs candidate.mjs audit.test.mjs wire_fixture.py wire.test.mjs
node --test audit.test.mjs
node --test wire.test.mjs
```

Current documentation pass re-executed both candidate suites: mock regression 8 passed, 0 failed, 0 skipped; native-client substitute relay 1 passed, 0 failed, 0 skipped. Historical baseline: `SUBJECT=./guestWorldPresence.mjs node --test audit.test.mjs` 3 pass / 5 fail; `node --test wire-baseline.test.mjs` 0 pass / 1 fail (unsupported initial scene opens one socket, expected zero). Baseline not rerun this pass. Earlier evidence: [mock differential](https://github.com/lordemblemblue-cloud/fallen-sky/issues/298#issuecomment-7249611646), [wire differential](https://github.com/lordemblemblue-cloud/fallen-sky/issues/298#issuecomment-7249783696).

| Case | Candidate current evidence |
| --- | --- |
| Unsupported initial scene | Mock pass; wire fixture pass |
| Detach old socket, stale snapshots ignored | Mock pass; wire fixture confirms peer departure |
| Rapid scene return waits for old close | Mock pass; wire fixture pass |
| Supported scene switching without new socket | Mock pass; wire fixture pass |
| Unmount during close | Mock pass; wire fixture pass |
| Cancel pending reconnect | Mock pass |
| No supported-scene retry after failed initial admission | Mock pass |
| Delayed welcome ignored during suspension | Mock pass |

Historical dedicated presence workflow [45315352607](https://github.com/lordemblemblue-cloud/fallen-sky/actions/runs/45315352607) succeeded on PR #335 head `c6a7cccbccbb0ab1c257926d2d1733cf7f50eb30`. This is not a run on the candidate. Actual relay suite remains NOT RUN: local `ws` dependency unavailable; previous registry install failed EAI_AGAIN. Full repo tests, lint/build, deployed preview/live checks, physical browser/GPU and full Base44 scan are NOT RUN for this candidate. Do not report FPS, publishing approval or production readiness.

## Integration and acceptance gates

- [ ] Reconcile runtime ownership for `src/components/game3d/network/guestWorldPresence.mjs` and `server/game3d/tests/publicPresence.test.mjs`; no shared GameView edit.
- [ ] Refresh main and current blob; apply minimal patch on a separate approved source branch, preserve all newer changes. Add the lifecycle regression to the existing test suite.
- [ ] Use the repository's locked runtime dependencies; run `node --test server/game3d/tests/publicPresence.test.mjs` with real relay. Verify both baseline and candidate outcomes, including 20-seat exhaustion, departure and immediate readmission, rapid unsupported/supported transitions, malformed payloads, stale messages, wrong origin, error paths and no unauthorized privileged command.
- [ ] Test two physical clients in approved scenes; verify actual remote avatar removal, truthful online/offline/full states and no stale counts. Repeat refresh, unmount, scene hops, slow network and failed handshake.
- [ ] Coordinate approved replacement-world scene registry, relay host, TLS and edge limits; do not restore old terrain or deploy without permission.
- [ ] Run appropriate repository lint/build and regression gates on exact candidate head; report CI and hardware facts without inventing performance gains.
- [ ] Review and explicit merge/publish authorization. Documentary completion does not close SYS33 runtime work.

SYS34 reservation is documentation-only. Do not start its edits while SYS33 dossier remains in progress/review without an explicit transition and review owner. Cosmetic presence remains strictly separated from trusted PvP identities and server-side authorization.
