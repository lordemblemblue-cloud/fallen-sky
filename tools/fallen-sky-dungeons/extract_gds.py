"""How goldenDragonSanctum.mjs was first cut from the owner's page (line ranges of the stored source preview).
The module has been edited since (see its header): it is the source of truth; this shows the slicing."""
import os
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
src = open(os.path.join(REPO, 'docs/game3d/fallen-sky-2/source-previews/golden-dragon-sanctum.html'), encoding='utf8').read().split('\n')
L = lambda a, b: '\n'.join(src[a-1:b])
checks = {273:'class ProceduralArtFactory',1262:'class GoldenDragonSanctumApp',1366:'initMaterials()',4082:'buildPlayerAvatar()',4112:'initLighting()',4195:'isDynamicBlocked(',4262:'updateDoorStateBadge()',4279:'setSealState(',4308:'toggleBossEncounter()',4336:'respawnAtCheckpoint()',4348:'evaluateProximityInteractions()',4444:'getCurrentZoneInfo()',4468:'renderBlueprintMinimap()',1220:'return new THREE.ShaderMaterial'}
for n, t in checks.items(): assert src[n-1].strip().startswith(t), (n, src[n-1])
factory = L(273, 1219) + """
        // The page's seal shader (rings flowing out from the centre, the dragon emblem breathing) as standard parts:
        // the painted disc as the colour, its channel map as the glow, pulsed and tinted per frame (updateSeal).
        const sealMaterial = new THREE.MeshStandardMaterial({
            map: diffMap,
            emissiveMap: chanMap,
            emissive: new THREE.Color('#f59e0b'),
            emissiveIntensity: 0.35,
            roughness: 0.5,
            metalness: 0.2
        });
        this.sealMaterial = sealMaterial;
        return sealMaterial;
    }

    updateSeal(time) {
        const u = this.sealUniforms, m = this.sealMaterial;
        if (!u || !m) return;
        u.uTime.value = time;
        const wave = 0.5 + 0.5 * Math.sin(time * u.uPulseSpeed.value);
        const breath = 0.65 + 0.35 * Math.sin(time * u.uPulseSpeed.value * 0.8);
        m.emissive.copy(u.uGlowColor.value).lerp(u.uSecondaryColor.value, 0.35 * breath);
        m.emissiveIntensity = u.uIntensity.value * (0.55 + 0.45 * wave) * 1.6;
    }
}
"""
app_head = """
class GoldenDragonSanctumBuilder {
    constructor(root) {
        this.artFactory = new ProceduralArtFactory();
        this.scene = root; // the page builds into its scene; here, into the raid's own root
        this.spawnPoint = new THREE.Vector3(2.4, 3.64, -34.5);
        this.checkpointPos = new THREE.Vector3(0.0, 0.0, 111.0);
        this.player = { pos: this.spawnPoint.clone() }; // the game's hero, copied in each frame
        this.secretDoorState = 'Closed';
        this.secretDoorZ = -0.85;
        this.secretDoorClosedZ = -0.85;
        this.secretDoorOpenZ = -3.72;
        this.sealState = 'dormant';
        this.bossEncounterActive = false;
        this.bossDefeated = false;
        this.spawnsVisible = true;
        this.torchLights = [];
        this.magicObjects = [];
        this.fastenerMatrices = [];
        this.activeInteraction = null;
        this.toasts = [];
        this.floorZones = [];
        this.wallBoxes = [];

        this.initMaterials();
        this.assembleCompleteDungeon();
        this.buildInstancedDiamondFasteners();
        this.initLighting();
        this.buildCollisionGeometry();
        this.setSealState('dormant', true);
    }

"""
builders = L(1366, 4080)
lighting = L(4112, 4193)
blocked = L(4195, 4212).replace("    isDynamicBlocked(x, z) {", "    isDynamicBlocked(x, z, y = this.player.pos.y) {").replace("if (this.player.pos.y > 0.45 && z > -24.5 && z < -16.2) {", "if (y > 0.45 && z > -24.5 && z < -16.2) {")
assert 'isDynamicBlocked(x, z, y = this.player.pos.y)' in blocked and 'if (y > 0.45' in blocked
door = L(4214, 4260)
badge = "    updateDoorStateBadge() { /* the page's HUD badge; the game shows a notice instead */ }\n\n"
seal = """    setSealState(state, silent = false) {
        this.sealState = state;
        const configs = {
            dormant:   { glow: '#d97706', sec: '#38bdf8', intensity: 0.25, speed: 0.9 },
            awakened:  { glow: '#fbbf24', sec: '#fef08a', intensity: 0.95, speed: 2.8 },
            corrupted: { glow: '#ef4444', sec: '#a855f7', intensity: 1.05, speed: 3.6 },
            restored:  { glow: '#34d399', sec: '#fde047', intensity: 0.90, speed: 1.8 }
        };
        const c = configs[state] || configs.dormant;
        const uniforms = this.artFactory.sealUniforms;
        if (uniforms) {
            uniforms.uGlowColor.value.set(c.glow);
            uniforms.uSecondaryColor.value.set(c.sec);
            uniforms.uIntensity.value = c.intensity;
            uniforms.uPulseSpeed.value = c.speed;
        }
        if (!silent) {
            this.showToast(`CELESTIAL SEAL: ${state.toUpperCase()}`, `The 48-meter Sanctum Seal channels resonate in ${state} alignment.`);
        }
    }

    toggleBossEncounter() {
        this.bossEncounterActive = !this.bossEncounterActive;
        if (this.bossEncounterActive) {
            this.bossDefeated = false;
            if (this.bossCombatBarrier) this.bossCombatBarrier.visible = true;
            this.setSealState('awakened', true);
            this.showToast(
                'SOVEREIGN DRAGON AWAKENED',
                'Sanctuary combat barrier engaged at the threshold. Checkpoint outside remains safe for respawn!'
            );
        } else {
            this.bossDefeated = true;
            if (this.bossCombatBarrier) this.bossCombatBarrier.visible = false;
            this.setSealState('restored', true);
            this.showToast(
                'SANCTUM RESTORED',
                'The Golden Dragon acknowledges your trial. The Sanctuary Barrier is lowered and the Post-Battle Exit is open.'
            );
        }
    }

"""
inter = L(4348, 4431)
assert inter.rstrip().endswith('this.activeInteraction = best;'), inter[-120:]
inter += "\n        return best;\n    }\n\n"
zone = L(4444, 4466)
tail = """

    showToast(title, body) {
        this.toasts.push({ title, body });
        if (this.toasts.length > 8) this.toasts.shift();
    }
}
"""
body = factory + app_head + builders + '\n\n' + lighting + '\n\n' + blocked + '\n\n' + door + '\n\n' + badge + seal + inter + zone + tail
open('/tmp/gds_body.js', 'w', encoding='utf8').write(body)
print(len(body.split('\n')), 'lines of page code')
