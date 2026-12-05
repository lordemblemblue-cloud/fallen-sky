// Two pieces the owner's files do not have, built here so that two quest places are not left with a
// block or with bare sticks. NOT the owner's designs: each is a plain low-poly stand-in in the style of
// the owner's studios (flat facets, vertex colours), and each is replaced as soon as the owner sends one.
//   - the merchant's cart (M01, the Opening Forest Road: "the merchant at his cart"), which the atlas
//     page draws as one brown box;
//   - bamboo (MAP39, the Bamboo Slope), which the atlas page draws as bare 9.5 m sticks.
// Both are a single mesh with a single material.

function builder(THREE) {
  const position = [], color = [], c = new THREE.Color(), v = new THREE.Vector3(), m = new THREE.Matrix4();
  return {
    /** Add a geometry, moved by (px, py, pz), turned and scaled, in one colour (a little lighter upward if `tip`). */
    add(geometry, hex, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], tip = null } = {}) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position;
      m.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
      g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
      for (let i = 0; i < p.count; i++) {
        const t = tip ? (p.getY(i) - y0) / Math.max(1e-6, y1 - y0) : 0;
        c.set(hex); if (tip) c.lerp(new THREE.Color(tip), t);
        v.fromBufferAttribute(p, i).applyMatrix4(m); position.push(v.x, v.y, v.z); color.push(c.r, c.g, c.b);
      }
      if (g !== geometry) g.dispose(); geometry.dispose();
    },
    finish() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      return geometry;
    },
  };
}

/**
 * Half extents of the cart's solid part (bed, boards, wheels and cover) round its origin on the ground.
 * `scale`: the cart is modelled 1.9 m wide and drawn at 0.8 of that, so that on the 4.3 m bridge deck it
 * stands against the curb and leaves the road's centre line free.
 */
export const MERCHANT_CART = Object.freeze({ scale: 0.8, halfWidth: 0.76, halfLength: 1.32, height: 1.85, shaftLength: 1.52 });

/**
 * A covered four-wheeled trader's cart, 1.5 x 2.6 m, shafts toward +z resting on a trestle.
 * Origin on the ground under its middle.
 */
export function buildMerchantCartGeometry(THREE) {
  const b = builder(THREE), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const TIMBER = "#6b4a2f", DARK = "#4a3221", PLANK = "#8a623c", IRON = "#3a3d42", CANVAS = "#e2d6b8", CANVAS_SHADE = "#c9b98f";
  for (const x of [-0.84, 0.84]) for (const z of [-0.95, 0.95]) {
    b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.11, 10), DARK, { at: [x, 0.5, z], rot: [0, 0, Math.PI / 2] });
    b.add(new THREE.CylinderGeometry(0.36, 0.36, 0.13, 10), PLANK, { at: [x, 0.5, z], rot: [0, 0, Math.PI / 2] });
    b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 6), IRON, { at: [x, 0.5, z], rot: [0, 0, Math.PI / 2] });
  }
  for (const z of [-0.95, 0.95]) b.add(box(1.7, 0.1, 0.1), DARK, { at: [0, 0.5, z] });
  b.add(box(1.5, 0.12, 3.0), PLANK, { at: [0, 0.82, 0] });                       // bed
  for (const x of [-0.72, 0.72]) b.add(box(0.07, 0.42, 3.0), TIMBER, { at: [x, 1.09, 0] }); // side boards
  b.add(box(1.5, 0.42, 0.07), TIMBER, { at: [0, 1.09, -1.47] });                 // tailgate
  b.add(box(1.5, 0.3, 0.07), TIMBER, { at: [0, 1.03, 1.47] });
  for (const z of [-1.3, -0.45, 0.4]) for (const x of [-0.76, 0.76]) b.add(box(0.06, 0.5, 0.06), DARK, { at: [x, 1.1, z] });
  // Canvas tilt over the rear two thirds: a half-barrel of eight facets, closed at the back.
  const hoop = new THREE.CylinderGeometry(0.8, 0.8, 2.0, 10, 1, false, 0, Math.PI);
  b.add(hoop, CANVAS, { at: [0, 1.3, -0.45], rot: [Math.PI / 2, Math.PI / 2, 0], scale: [1, 1, 0.95], tip: CANVAS_SHADE });
  b.add(box(1.5, 0.08, 0.5), TIMBER, { at: [0, 1.36, 1.1] });                    // driver's bench
  b.add(box(1.5, 0.3, 0.06), TIMBER, { at: [0, 1.52, 0.86] });
  for (const x of [-0.5, 0.5]) b.add(box(0.07, 0.07, 2.0), DARK, { at: [x, 0.74, 2.42], rot: [0.115, 0, 0] }); // shafts
  b.add(box(1.2, 0.07, 0.07), DARK, { at: [0, 0.63, 3.36] });
  for (const x of [-0.5, 0.5]) b.add(box(0.07, 0.62, 0.07), DARK, { at: [x, 0.31, 3.36] });                   // trestle legs
  b.add(box(0.5, 0.42, 0.5), PLANK, { at: [-0.35, 1.09, 0.82] });                // crates and sacks at the front of the bed
  b.add(box(0.42, 0.34, 0.42), "#7a5a3a", { at: [0.3, 1.05, 0.9], rot: [0, 0.4, 0] });
  b.add(new THREE.IcosahedronGeometry(0.26, 0), "#b9a47c", { at: [0.34, 1.34, 0.86], scale: [1, 0.8, 1.1] });
  b.add(new THREE.OctahedronGeometry(0.11, 0), "#ffb347", { at: [0.78, 1.72, 1.3] });  // a lantern on its hook
  b.add(box(0.04, 0.5, 0.04), IRON, { at: [0.78, 1.52, 1.44] });
  const geometry = b.finish();
  geometry.scale(MERCHANT_CART.scale, MERCHANT_CART.scale, MERCHANT_CART.scale);
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

/** Half extents of a bamboo clump's ground circle and its height at scale 1. */
export const BAMBOO_CLUMP = Object.freeze({ radius: 0.62, height: 8.6 });

/**
 * A clump of five bamboo culms, 5.5 to 8.6 m, each in segments with a ring at every node, leaning a
 * little outward, with sprays of narrow leaves on the upper half. Origin on the ground at its middle.
 * `far`: the lighter version (three culms, fewer segments and leaves). Tubes and blades are open
 * shells (no end caps): about 900 triangles near, 150 far.
 */
export function buildBambooClumpGeometry(THREE, { far = false } = {}) {
  const b = builder(THREE);
  const culms = far ? [[0, 0, 8.4, 0.0], [0.42, 0.2, 7.0, 2.1], [-0.3, 0.38, 6.2, 4.0]]
    : [[0, 0, 8.6, 0.0], [0.42, 0.2, 7.4, 2.1], [-0.3, 0.38, 6.4, 4.0], [-0.36, -0.32, 7.8, 5.2], [0.26, -0.44, 5.5, 1.0]];
  const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  culms.forEach(([x, z, height, turn], ci) => {
    const segments = far ? 3 : 5, lean = 0.035 + rnd(ci, 1) * 0.05, sx = Math.cos(turn) * lean, sz = Math.sin(turn) * lean;
    const radius = 0.075 + rnd(ci, 2) * 0.02;
    for (let s = 0; s < segments; s++) {
      const y0 = (height * s) / segments, y1 = (height * (s + 1)) / segments, mid = (y0 + y1) / 2, taper = 1 - 0.45 * (s / segments);
      const tone = s % 2 ? "#6f9a3a" : "#5f8a32";
      b.add(new THREE.CylinderGeometry(radius * taper * 0.94, radius * taper, y1 - y0, far ? 4 : 5, 1, true), tone, { at: [x + sx * mid, mid, z + sz * mid], rot: [sz, 0, -sx] });
      if (!far && s) b.add(new THREE.CylinderGeometry(radius * taper * 1.24, radius * taper * 1.24, 0.04, 5, 1, true), "#47672a", { at: [x + sx * y0, y0, z + sz * y0], rot: [sz, 0, -sx] });
    }
    // Leaf sprays: thin twigs with pairs of narrow blades, on the upper half.
    const sprays = far ? 4 : 7;
    for (let k = 0; k < sprays; k++) {
      const t = 0.5 + 0.5 * ((k + 0.5) / sprays), y = height * t, yaw = turn + k * 2.39996 + rnd(ci, 10 + k) * 0.6, reach = 0.55 + rnd(ci, 30 + k) * 0.45;
      const cx = x + sx * y, cz = z + sz * y;
      for (let leaf = 0; leaf < (far ? 2 : 3); leaf++) {
        const r = reach * (0.45 + 0.3 * leaf), spread = (leaf - 1) * 0.5, lx = Math.cos(yaw + spread), lz = Math.sin(yaw + spread);
        const blade = new THREE.ConeGeometry(far ? 0.11 : 0.09, far ? 0.95 : 0.76, 3, 1, true);
        b.add(blade, "#4f8f2c", { at: [cx + lx * r, y - 0.1 - 0.12 * leaf, cz + lz * r], rot: [Math.PI / 2 + 0.5, -(yaw + spread) + Math.PI / 2, 0], scale: [1, 1, 0.22], tip: "#a8d65a" });
      }
    }
  });
  return b.finish();
}
