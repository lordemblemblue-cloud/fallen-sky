const TILE_SIZE = 4;

export const FALLEN_SKY_A01_A37_MODULES = [
  ['A01', 'Straight dirt road'], ['A02', 'Curved dirt road right'], ['A03', 'Curved dirt road left'],
  ['A04', 'Dirt road T-junction'], ['A05', 'Dirt road crossroads'], ['A06', 'Silver-gray stone pavement'],
  ['A07', 'Terracotta brick pavement'], ['A08', 'Wooden bridge entrance'], ['A09', 'Roadside lantern'],
  ['A10', 'Architectural stone gateway'], ['A11', 'Cave floor tile'], ['A12', 'Cave stone staircase'],
  ['A13', 'Road edge transition'], ['A14', 'Green grassland tile'], ['A15', 'Mystical lunar grass tile'],
  ['A16', 'Grass tuft cluster'], ['A17', 'Ground moss patch'], ['A18', 'Leaf foliage clump'],
  ['A19', 'Broadleaf trunk and roots'], ['A20', 'Broadleaf canopy'], ['A21', 'Conifer pine tree'],
  ['A22', 'Dead tree and fallen log'], ['A23', 'Shrubs and ferns'], ['A24', 'Flowers, reeds and aquatic plants'],
  ['A25', 'Scattered pebbles'], ['A26', 'Rock cluster formation'], ['A27', 'Split boulder'],
  ['A28', 'Cliffs and strata wall'], ['A29', 'Scree talus slope'], ['A30', 'Open desert sand tile'],
  ['A31', 'Sculpted desert dunes'], ['A32', 'Desert dead tree'], ['A33', 'Desert sandstone boulder'],
  ['A34', 'Desert five-stone group'], ['A35', 'Mud, ash and burned land'], ['A36', 'Snow and ice terrain'],
  ['A37', 'Mountain generator and elevation register'],
].map(([id, name]) => Object.freeze({
  id,
  name,
  width: id === 'A37' ? 680 : TILE_SIZE,
  depth: id === 'A37' ? 640 : TILE_SIZE,
}));

const GRID = [
  ['A30', 'A31', 'A32', 'A33', 'A34', 'A35'],
  ['A06', 'A07', 'A08', 'A09', 'A10', 'A11'],
  ['A12', 'A13', 'A01', 'A02', 'A03', 'A04'],
  ['A05', 'A14', 'A15', 'A16', 'A17', 'A18'],
  ['A19', 'A20', 'A21', 'A22', 'A23', 'A24'],
  ['A25', 'A26', 'A27', 'A28', 'A29', 'A36'],
];

const hash = (x, z, seed) => {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return value - Math.floor(value);
};

function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = {
  road: ['#8c6a4a', '#c7a473'], grass: ['#264a2b', '#4d7c3f'], lunar: ['#133a47', '#286e7a'],
  stone: ['#707982', '#aab1b8'], brick: ['#914d3c', '#c87955'], cave: ['#47525e', '#80878f'],
  sand: ['#cfa165', '#f0dfb9'], ash: ['#2b2826', '#5e534b'], snow: ['#cbe2f2', '#f4f9fc'],
};

function makeMaterials(THREE) {
  const cache = new Map();
  return (color, options = {}) => {
    const key = `${color}|${JSON.stringify(options)}`;
    if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: 0.9, ...options,
    }));
    return cache.get(key);
  };
}

function createFloor(THREE, makeMaterial, id, seed) {
  const geo = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE, 12, 12);
  geo.rotateX(-Math.PI / 2);
  const positions = geo.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();
  const roadIds = new Set(['A01', 'A02', 'A03', 'A04', 'A05', 'A13']);
  const sandIds = new Set(['A30', 'A31', 'A32', 'A33', 'A34']);
  let base = 'grass';
  if (['A06'].includes(id)) base = 'stone';
  if (['A07'].includes(id)) base = 'brick';
  if (id === 'A11') base = 'cave';
  if (['A14', 'A16', 'A17', 'A18', 'A19', 'A20', 'A21', 'A23', 'A24'].includes(id)) base = 'grass';
  if (id === 'A15') base = 'lunar';
  if (['A25', 'A26', 'A27', 'A28', 'A29'].includes(id)) base = 'stone';
  if (sandIds.has(id)) base = 'sand';
  if (id === 'A35') base = 'ash';
  if (id === 'A36') base = 'snow';
  const [low, high] = PALETTE[base];
  const lowColor = new THREE.Color(low), highColor = new THREE.Color(high);
  const heightAt = (x, z) => {
    const edgeFade = Math.min(1, Math.max(0, (2 - Math.max(Math.abs(x), Math.abs(z))) / 0.55));
    const roll = Math.cos((x / TILE_SIZE) * Math.PI) * Math.cos((z / TILE_SIZE) * Math.PI) * 0.18;
    const rough = (noise(x * 2, z * 2, seed) - 0.5) * 0.08 * edgeFade;
    if (id === 'A29') return edgeFade * ((2 - z) / TILE_SIZE) * 0.9 + rough;
    if (id === 'A31') return edgeFade * Math.sin((x / TILE_SIZE) * Math.PI) * 0.52 + roll + rough;
    if (id === 'A36') return edgeFade * Math.sin(x * 1.4) * 0.12 + roll + rough;
    if (id === 'A11') return roll - 0.12 * Math.exp(-(x * x + z * z) * 0.7) + rough;
    return roll + rough;
  };
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index), z = positions.getZ(index);
    const y = heightAt(x, z);
    positions.setY(index, y);
    let shade = noise(x * 1.5, z * 1.5, seed);
    if (roadIds.has(id)) {
      let distance = Math.abs(x);
      if (id === 'A02') distance = Math.abs(x - Math.pow((z + 2) / 4, 1.6) * 0.78);
      if (id === 'A03') distance = Math.abs(x + Math.pow((z + 2) / 4, 1.6) * 0.78);
      if (id === 'A04') distance = x > 0 ? Math.min(Math.abs(x), Math.abs(z)) : Math.abs(x);
      if (id === 'A05') distance = Math.min(Math.abs(x), Math.abs(z));
      if (id === 'A13') distance = x + 0.85;
      if (distance < 1.15) color.lerpColors(new THREE.Color('#8c6a4a'), new THREE.Color('#c7a473'), shade);
      else color.lerpColors(new THREE.Color('#345e38'), new THREE.Color('#6ca150'), shade);
    } else if (id === 'A31') {
      shade = Math.min(1, Math.max(0, shade + y * 0.35));
      color.lerpColors(lowColor, highColor, shade);
    } else {
      color.lerpColors(lowColor, highColor, shade);
    }
    colors.set([color.r, color.g, color.b], index * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, makeMaterial('#ffffff', { vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = `${id}_walkable_terrain`;
  mesh.receiveShadow = true;
  mesh.userData.walkableSurface = true;
  mesh.userData.moduleId = id;
  mesh.userData.heightAt = heightAt;
  return mesh;
}

function addMesh(THREE, parent, geometry, material, x = 0, y = 0, z = 0, rotation = null) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (rotation) mesh.rotation.set(rotation[0] || 0, rotation[1] || 0, rotation[2] || 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addRock(THREE, parent, makeMaterial, rng, x, z, radius, colors = ['#69727b', '#a9b0b7'], scaleY = 0.7) {
  const geometry = new THREE.DodecahedronGeometry(radius, 0);
  const rock = addMesh(THREE, parent, geometry, makeMaterial(colors[Math.floor(rng() * colors.length)]), x,
    radius * scaleY * 0.55, z);
  rock.scale.set(1 + rng() * 0.18, scaleY, 0.8 + rng() * 0.3);
  rock.rotation.y = rng() * Math.PI;
  return rock;
}

function addTree(THREE, parent, makeMaterial, rng, { height = 3.4, dead = false, trunkOnly = false } = {}) {
  const bark = makeMaterial(dead ? '#8a7968' : '#6b5340');
  addMesh(THREE, parent, new THREE.CylinderGeometry(0.15, 0.28, height * 0.58, 7), bark, 0, height * 0.29, 0);
  for (let index = 0; index < 4; index++) {
    const angle = index * Math.PI / 2 + 0.25;
    const root = addMesh(THREE, parent, new THREE.CylinderGeometry(0.035, 0.1, 0.8, 5), bark,
      Math.cos(angle) * 0.31, 0.1, Math.sin(angle) * 0.31, [0, 0, Math.PI / 2.5]);
    root.rotation.y = -angle;
  }
  if (trunkOnly) return;
  const crownColors = dead ? ['#887965', '#ad9a83'] : ['#2f8f5b', '#4eb368', '#7ac75c'];
  for (let branch = 0; branch < (dead ? 4 : 5); branch++) {
    const angle = branch / (dead ? 4 : 5) * Math.PI * 2 + rng() * 0.45;
    const y = height * (0.48 + rng() * 0.14);
    const limb = addMesh(THREE, parent, new THREE.CylinderGeometry(0.04, 0.09, 0.9, 5), bark,
      Math.cos(angle) * 0.28, y, Math.sin(angle) * 0.28, [0.75, angle, 0]);
    limb.userData.sway = !dead;
    if (!dead) {
      const crown = addMesh(THREE, parent, new THREE.DodecahedronGeometry(0.72 + rng() * 0.18, 0),
        makeMaterial(crownColors[branch % crownColors.length]), Math.cos(angle) * 0.65, y + 0.72, Math.sin(angle) * 0.65);
      crown.scale.set(1.2, 0.8, 1.15);
      crown.userData.sway = true;
    }
  }
  if (!dead) {
    const crown = addMesh(THREE, parent, new THREE.DodecahedronGeometry(0.96, 0), makeMaterial('#4e9b56'), 0, height * 0.8, 0);
    crown.scale.set(1.15, 0.8, 1.15);
    crown.userData.sway = true;
  }
}

function addTufts(THREE, parent, makeMaterial, rng, count, color, radius = 1.6) {
  for (let tuft = 0; tuft < count; tuft++) {
    const angle = rng() * Math.PI * 2, distance = rng() * radius;
    const x = Math.cos(angle) * distance, z = Math.sin(angle) * distance;
    for (let blade = 0; blade < 5; blade++) {
      const bladeAngle = blade * Math.PI * 0.4 + rng() * 0.35;
      const height = 0.3 + rng() * 0.23;
      const grass = addMesh(THREE, parent, new THREE.ConeGeometry(0.045, height, 3),
        makeMaterial(color, { side: THREE.DoubleSide }), x + Math.cos(bladeAngle) * 0.045,
        height * 0.5, z + Math.sin(bladeAngle) * 0.045, [0, bladeAngle, (rng() - 0.5) * 0.2]);
      grass.userData.sway = true;
    }
  }
}

function createTile(THREE, parent, surfaces, id, col, row, materials) {
  const tile = new THREE.Group();
  const x = (col - 2.5) * TILE_SIZE, z = (2.5 - row) * TILE_SIZE;
  const seed = 1037 + Number(id.slice(1)) * 17;
  const rng = random(seed);
  tile.position.set(x, 0, z);
  tile.name = `FallenSky_${id}`;
  tile.userData.moduleId = id;
  const floor = createFloor(THREE, materials, id, seed);
  tile.add(floor);
  surfaces.push(floor);

  if (['A06', 'A07'].includes(id)) {
    const brick = id === 'A07';
    const cols = brick ? 7 : 5, rows = brick ? 10 : 5;
    const palette = brick ? ['#b55d42', '#c9734e', '#9c4b36', '#bf8356'] : ['#9aa2aa', '#828b94', '#b2b9bf', '#757e87'];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const w = (TILE_SIZE - 0.16) / cols, l = (TILE_SIZE - 0.16) / rows;
      const px = -2 + (c + 0.5) * w + (r % 2) * w * 0.38, pz = -2 + (r + 0.5) * l;
      if (Math.abs(px) > 1.92) continue;
      addMesh(THREE, tile, new THREE.BoxGeometry(w * 0.9, 0.08, l * 0.88), materials(palette[(r + c) % palette.length]), px,
        floor.userData.heightAt(px, pz) + 0.04, pz);
    }
  } else if (id === 'A08') {
    const wood = materials('#8c5f3c');
    for (let plankIndex = 0; plankIndex < 12; plankIndex++) {
      const t = plankIndex / 11;
      const plankMesh = addMesh(THREE, tile, new THREE.BoxGeometry(2.35, 0.09, 0.28), wood, 0, t * 0.62 + 0.05, -2 + t * 4, [-0.17, 0, 0]);
      plankMesh.userData.walkableSurface = true;
      surfaces.push(plankMesh);
    }
    for (const side of [-1, 1]) {
      addMesh(THREE, tile, new THREE.BoxGeometry(0.1, 0.1, 4.1), materials('#5c3c24'), side * 1.02, 1.08, 0, [-0.17, 0, 0]);
      for (const at of [-1.72, 0, 1.72]) addMesh(THREE, tile, new THREE.BoxGeometry(0.13, 0.9, 0.13), materials('#5c3c24'), side * 1.02, 0.47, at);
    }
  } else if (id === 'A09') {
    const wood = materials('#5a4231');
    addMesh(THREE, tile, new THREE.CylinderGeometry(0.06, 0.09, 2.3, 6), wood, 0, 1.15, 0);
    addMesh(THREE, tile, new THREE.BoxGeometry(0.08, 0.08, 0.68), wood, 0, 2.12, 0.25);
    addMesh(THREE, tile, new THREE.ConeGeometry(0.22, 0.18, 4), materials('#394047', { metalness: 0.35 }), 0, 1.97, 0.52);
    addMesh(THREE, tile, new THREE.BoxGeometry(0.22, 0.28, 0.22), materials('#ffcf6a', { emissive: '#d97816', emissiveIntensity: 1.4 }), 0, 1.75, 0.52);
    const light = new THREE.PointLight(0xffbb55, 1.2, 5);
    light.position.set(0, 1.75, 0.52); tile.add(light);
  } else if (id === 'A10') {
    const stone = materials('#9aa1a8');
    for (const side of [-1, 1]) {
      addMesh(THREE, tile, new THREE.BoxGeometry(1.05, 0.35, 0.82), stone, side * 1.48, 0.18, 0);
      addMesh(THREE, tile, new THREE.BoxGeometry(0.72, 2.7, 0.72), stone, side * 1.48, 1.7, 0);
    }
    for (let segment = 0; segment < 7; segment++) {
      const angle = Math.PI - segment / 6 * Math.PI;
      addMesh(THREE, tile, new THREE.BoxGeometry(0.56, 0.42, 0.78), stone,
        Math.cos(angle) * 1.48, 2.5 + Math.sin(angle) * 0.55, 0, [0, 0, angle - Math.PI / 2]);
    }
  } else if (id === 'A11') {
    addMesh(THREE, tile, new THREE.CircleGeometry(0.86, 16), materials('#4db8c8', { transparent: true, opacity: 0.64, roughness: 0.24 }),
      0.2, floor.userData.heightAt(0.2, 0.1) + 0.03, 0.1, [-Math.PI / 2, 0, 0]);
  } else if (id === 'A12') {
    for (let step = 0; step < 6; step++) {
      const height = (step + 1) * 0.13;
      const tread = TILE_SIZE / 6;
      const stair = addMesh(THREE, tile, new THREE.BoxGeometry(3.25, height, tread * 0.96), materials('#707882'),
        0, height / 2, 2 - (step + 0.5) * tread);
      stair.userData.walkableSurface = true;
      surfaces.push(stair);
    }
  } else if (id === 'A14' || id === 'A15') {
    addTufts(THREE, tile, materials, rng, 14, id === 'A15' ? '#c9f0ff' : '#8fd462', 1.6);
  } else if (id === 'A16') {
    addTufts(THREE, tile, materials, rng, 12, '#8cd45e', 0.66);
  } else if (id === 'A17') {
    const moss = addMesh(THREE, tile, new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), materials('#4b8f42'), 0, 0.04, 0);
    moss.scale.set(1.18, 0.22, 0.94);
  } else if (id === 'A18') {
    const leafColors = ['#2f8f5b', '#4eb368', '#83c959', '#b8d65a'];
    for (let leaf = 0; leaf < 7; leaf++) {
      const mesh = addMesh(THREE, tile, new THREE.DodecahedronGeometry(0.55 + rng() * 0.22, 0), materials(leafColors[leaf % leafColors.length]),
        (rng() - 0.5) * 1.1, 0.56 + rng() * 0.45, (rng() - 0.5) * 1.1);
      mesh.userData.sway = true;
    }
  } else if (id === 'A19') {
    addTree(THREE, tile, materials, rng, { trunkOnly: true, height: 3.3 });
  } else if (id === 'A20') {
    addTree(THREE, tile, materials, rng, { height: 4.2 });
  } else if (id === 'A21') {
    addMesh(THREE, tile, new THREE.CylinderGeometry(0.12, 0.24, 1.8, 6), materials('#594130'), 0, 0.9, 0);
    for (let tier = 0; tier < 5; tier++) {
      const pine = addMesh(THREE, tile, new THREE.ConeGeometry(1.45 - tier * 0.23, 1.15 - tier * 0.1, 7),
        materials(tier % 2 ? '#2b6b4c' : '#1f543b'), 0, 1.4 + tier * 0.68, 0);
      pine.userData.sway = true;
    }
  } else if (id === 'A22') {
    addMesh(THREE, tile, new THREE.CylinderGeometry(0.24, 0.3, 3.1, 7), materials('#7a6855'), 0, 0.24, 0, [0, 0, Math.PI / 2]);
    addTree(THREE, tile, materials, rng, { dead: true, height: 2.15 });
  } else if (id === 'A23') {
    for (let shrub = 0; shrub < 5; shrub++) {
      const mesh = addMesh(THREE, tile, new THREE.DodecahedronGeometry(0.45 + rng() * 0.25, 0), materials('#3b7d42'),
        (rng() - 0.5) * 1.4, 0.28, (rng() - 0.5) * 1.4);
      mesh.scale.set(1.2, 0.75, 1.1); mesh.userData.sway = true;
    }
    addTufts(THREE, tile, materials, rng, 5, '#6cb852', 0.62);
  } else if (id === 'A24') {
    const flowerColors = ['#f2c94c', '#eb6b7b', '#a88beb', '#f7f3e3'];
    for (let flower = 0; flower < 12; flower++) {
      const x = (rng() - 0.5) * 1.8, z = (rng() - 0.5) * 1.8;
      const stemHeight = 0.55 + rng() * 0.32;
      const stem = addMesh(THREE, tile, new THREE.CylinderGeometry(0.015, 0.02, stemHeight, 4), materials('#4c8c42'), x, stemHeight / 2, z);
      stem.userData.sway = true;
      addMesh(THREE, tile, new THREE.OctahedronGeometry(0.09, 0), materials(flowerColors[flower % flowerColors.length]), x, stemHeight, z);
    }
  } else if (id === 'A25') {
    for (let pebble = 0; pebble < 18; pebble++) addRock(THREE, tile, materials, rng, (rng() - 0.5) * 2.8, (rng() - 0.5) * 2.8,
      0.12 + rng() * 0.13, ['#757d85', '#a6adb5'], 0.56);
  } else if (id === 'A26') {
    for (let rock = 0; rock < 5; rock++) addRock(THREE, tile, materials, rng, (rng() - 0.5) * 1.8, (rng() - 0.5) * 1.8,
      0.55 + rng() * 0.55, ['#646d75', '#9aa3ab'], 0.82);
  } else if (id === 'A27') {
    addRock(THREE, tile, materials, rng, -0.62, 0, 1.1, ['#707780', '#aeb5bd'], 0.82).rotation.z = 0.14;
    addRock(THREE, tile, materials, rng, 0.68, 0.1, 1.0, ['#69717a', '#a1a8b0'], 0.84).rotation.z = -0.18;
  } else if (id === 'A28') {
    const cliff = addMesh(THREE, tile, new THREE.BoxGeometry(4, 3.2, 0.55), materials('#676f78'), 0, 1.6, 1.42);
    cliff.name = 'strata-cliff-wall';
    for (let layer = 0; layer < 5; layer++) {
      addMesh(THREE, tile, new THREE.BoxGeometry(4.02, 0.06, 0.58), materials(layer % 2 ? '#8e969e' : '#535b63'),
        0, 0.45 + layer * 0.57, 1.1);
    }
  } else if (id === 'A29') {
    for (let rock = 0; rock < 18; rock++) {
      const x = (rng() - 0.5) * 3.4, z = (rng() - 0.5) * 3.4;
      const y = floor.userData.heightAt(x, z);
      const mesh = addRock(THREE, tile, materials, rng, x, z, 0.14 + rng() * 0.16, ['#6e7278', '#a39f98'], 0.68);
      mesh.position.y = y + 0.1;
    }
  } else if (id === 'A32') {
    addTree(THREE, tile, materials, rng, { dead: true, height: 2.2 });
  } else if (id === 'A33') {
    addRock(THREE, tile, materials, rng, 0, 0, 1.04, ['#c2905b', '#e6c89c'], 0.78);
  } else if (id === 'A34') {
    for (let rock = 0; rock < 5; rock++) addRock(THREE, tile, materials, rng, (rng() - 0.5) * 2.8, (rng() - 0.5) * 2.8,
      0.15 + rng() * 0.17, ['#b88b5a', '#dfc298'], 0.64);
  } else if (id === 'A35') {
    const ember = addMesh(THREE, tile, new THREE.SphereGeometry(0.16, 6, 6),
      materials('#ff6622', { emissive: '#e63e00', emissiveIntensity: 1.15 }), 0.3, 0.04, -0.2);
    ember.scale.set(2.2, 0.15, 1.5);
  } else if (id === 'A36') {
    addMesh(THREE, tile, new THREE.CircleGeometry(0.98, 14), materials('#9ee4f5', { transparent: true, opacity: 0.78, roughness: 0.2 }),
      -0.4, 0.1, 0.3, [-Math.PI / 2, 0, 0]);
  }
  parent.add(tile);
}

function createMountainBackdrop(THREE, parent, makeMaterial) {
  const mountain = new THREE.Group();
  mountain.name = 'FallenSky_A37_MountainElevationRegister';
  mountain.userData.moduleId = 'A37';
  const geometry = new THREE.PlaneGeometry(23, 8, 46, 18);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const stone = new THREE.Color('#576775'), snow = new THREE.Color('#dce9ed');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i);
    const peaks = [
      { x: -7, z: -0.8, height: 5.8, width: 3.2 },
      { x: -1.3, z: 0.2, height: 9.5, width: 3.6 },
      { x: 5.6, z: -0.2, height: 7.4, width: 3.8 },
    ];
    let y = 0.25;
    for (const peak of peaks) {
      const dx = (x - peak.x) / peak.width, dz = (z - peak.z) / 2.8;
      y = Math.max(y, peak.height * Math.max(0, 1 - Math.sqrt(dx * dx + dz * dz)));
    }
    y += (noise(x * 0.36, z * 0.7, 37042) - 0.5) * 0.55;
    positions.setY(i, y);
    const tint = y > 7.2 ? 1 : Math.max(0, (y - 5.8) / 1.4);
    const color = stone.clone().lerp(snow, tint);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const face = new THREE.Mesh(geometry, makeMaterial('#ffffff', { vertexColors: true, side: THREE.DoubleSide }));
  face.position.set(0, 0, 0);
  face.castShadow = true; face.receiveShadow = true;
  mountain.add(face);
  mountain.position.set(0, -0.04, 16.5);
  parent.add(mountain);
}

/** Replaces the gray staging plane with the supplied A01–A37 modular landscape. */
export function createFallenSkyModularWorld(THREE) {
  const root = new THREE.Group();
  root.name = 'FallenSky_A01_A37_ModularWorld';
  root.userData.forestBiome = null;
  const makeMaterial = makeMaterials(THREE);
  const walkableSurfaces = [];
  GRID.forEach((row, rowIndex) => row.forEach((id, colIndex) => {
    createTile(THREE, root, walkableSurfaces, id, colIndex, rowIndex, makeMaterial);
  }));
  createMountainBackdrop(THREE, root, makeMaterial);
  root.userData.walkableSurfaces = walkableSurfaces;
  root.userData.moduleIds = FALLEN_SKY_A01_A37_MODULES.map(({ id }) => id);
  root.userData.moduleCount = root.userData.moduleIds.length;
  root.userData.layout = GRID.map(row => [...row]);
  return root;
}
