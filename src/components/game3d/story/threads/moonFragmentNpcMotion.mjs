// Owner MAP03 correction: independent helpers for the existing sanctum and NPC rig.
// No terrain, player animation, quest flags or movement routes are changed here.
export function moonFragmentSceneLayout(site, local, original) {
  if (![site?.x, site?.z, local?.x, local?.z].every(Number.isFinite)) return original;
  const x = site.x + local.x, z = site.z + local.z;
  return { ...original, fragment: { x, z }, goddess: { x, z: z + 5.7 },
    safe: { x, z: z + 8.2 } };
}

export function goddessMotionState(previous, current, dt, wasWalking = false) {
  if (!previous || !current || !Number.isFinite(dt) || dt <= 0) return 'idle';
  const distance = Math.hypot(current.x - previous.x, current.z - previous.z);
  if (!Number.isFinite(distance) || distance > 2) return 'idle'; // teleport / streaming reseat
  return distance / dt > (wasWalking ? 0.035 : 0.08) ? 'walk' : 'idle';
}

// The supplied GLB has only one walk clip. Build a restrained standing loop
// from its own rig: rest legs/hips, averaged relaxed walking arm rotations,
// very small spine breathing. Do not use a frozen stride or player-rig clips.
export function buildGoddessIdleClip(THREE, model, walk) {
  const tracks = [], times = [0, 1.5, 3];
  for (const track of walk?.tracks || []) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const bone = THREE.PropertyBinding.findNode(model, parsed.nodeName);
    if (!bone?.isBone) continue;
    const property = parsed.propertyName;
    if (!['position', 'quaternion', 'scale'].includes(property)) continue;
    const value = bone[property];
    if (!value?.toArray) continue;
    if (property === 'quaternion') {
      const q = value.clone();
      if (/Arm|Shoulder|Hand/i.test(bone.name) && track.getValueSize() === 4) {
        const first = new THREE.Quaternion().fromArray(track.values, 0);
        let x = 0, y = 0, z = 0, w = 0;
        for (let i = 0; i < track.values.length; i += 4) {
          const a = new THREE.Quaternion().fromArray(track.values, i);
          const sign = first.dot(a) < 0 ? -1 : 1;
          x += sign*a.x; y += sign*a.y; z += sign*a.z; w += sign*a.w;
        }
        q.set(x,y,z,w).normalize();
      }
      const middle = q.clone();
      if (bone.name === 'Spine') middle.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), 0.012));
      tracks.push(new THREE.QuaternionKeyframeTrack(track.name, times, [...q.toArray(), ...middle.toArray(), ...q.toArray()]));
    } else {
      const v = value.toArray();
      tracks.push(new THREE.VectorKeyframeTrack(track.name, times, [...v,...v,...v]));
    }
  }
  return new THREE.AnimationClip('MoonGoddess_StandingIdle', 3, tracks);
}

export function createGoddessMotion(THREE, model, holder, clips = []) {
  const walk = clips.find(c => /walk/i.test(c.name || ''));
  const authoredIdle = clips.find(c => /idle|standing|stand_idle/i.test(c.name || ''));
  const idle = authoredIdle || (walk ? buildGoddessIdleClip(THREE, model, walk) : null);
  const mixer = idle || walk ? new THREE.AnimationMixer(model) : null;
  const actions = {
    idle: idle ? mixer.clipAction(idle) : null,
    walk: walk ? mixer.clipAction(walk) : null,
  };
  let state = 'idle', previous = { x: holder.position.x, z: holder.position.z };
  actions.idle?.play();
  return {
    mixer, actions, get state() { return state; },
    get idleSource() { return authoredIdle ? 'authored' : idle ? 'procedural' : 'none'; },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      const current = holder.position;
      let next = goddessMotionState(previous, current, dt, state === 'walk');
      if (!actions[next]) next = 'idle';
      if (next !== state) {
        const outgoing = actions[state], incoming = actions[next];
        incoming?.reset().play();
        if (incoming && outgoing) incoming.crossFadeFrom(outgoing, 0.18, false);
        else outgoing?.stop();
        state = next;
      }
      previous.x = current.x; previous.z = current.z;
      mixer?.update(dt);
    },
    dispose() { mixer?.stopAllAction(); mixer?.uncacheRoot(model); },
  };
}
