export const GENERAL_GEOMETRY_CONTROLS = [
  { key: "baseY", label: "Base elevation", type: "number", unit: "m", min: -100, max: 100, step: 0.1 },
  { key: "relief", label: "Surface relief", type: "number", unit: "m", min: 0, max: 20, step: 0.05 },
  { key: "slopeNS", label: "North–south grade", type: "number", unit: "m", min: -10, max: 10, step: 0.05 },
  { key: "slopeEW", label: "East–west grade", type: "number", unit: "m", min: -10, max: 10, step: 0.05 },
  { key: "density", label: "Scatter density", type: "number", min: 0, max: 4, step: 0.05 },
  { key: "variation", label: "Variation", type: "number", min: -100000, max: 100000, step: 1 },
  { key: "seed", label: "Deterministic seed", type: "number", min: 0, max: 4294967295, step: 1 },
  { key: "materialTint", label: "Material tint", type: "color" },
];

export const TRANSFORM_CONTROLS = [
  { key: "transform.posX", label: "East (X)", unit: "m", step: 0.25 },
  { key: "transform.posY", label: "Elevation (Y)", unit: "m", step: 0.25 },
  { key: "transform.posZ", label: "North (Z)", unit: "m", step: 0.25 },
  { key: "transform.rotY", label: "Yaw", unit: "°", step: 1 },
  { key: "transform.scale", label: "Scale", step: 0.05, min: 0.01, max: 100 },
];
