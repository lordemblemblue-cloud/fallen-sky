import React from "react";
import { GENERAL_GEOMETRY_CONTROLS, TRANSFORM_CONTROLS } from "./worldEditorControls.mjs";
import FallenSkyWorldEditorField from "./FallenSkyWorldEditorField";

export default function FallenSkyWorldEditorInspector({ state, moduleControls, onChange }) {
  if (!state) return null;
  return (
    <div className="grid gap-4">
      <section className="grid gap-2 border-t border-border pt-3" aria-label="Position and transform">
        <h3 className="font-semibold">Position and transform</h3>
        {TRANSFORM_CONTROLS.map((control) => <FallenSkyWorldEditorField key={control.key} control={control} value={state.transform?.[control.key.slice("transform.".length)]} onChange={onChange} />)}
      </section>
      <section className="grid gap-2 border-t border-border pt-3" aria-label="Geometry and materials">
        <h3 className="font-semibold">Geometry and materials</h3>
        {[...GENERAL_GEOMETRY_CONTROLS, ...moduleControls].map((control) => <FallenSkyWorldEditorField key={control.key} control={control} value={state[control.key]} onChange={onChange} />)}
      </section>
    </div>
  );
}
