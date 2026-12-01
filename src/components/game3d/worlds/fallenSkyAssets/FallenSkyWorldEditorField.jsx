import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function FallenSkyWorldEditorField({ control, value, onChange }) {
  const inputType = control.type === "color" ? "color" : "number";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3">
      <Label htmlFor={"world-editor-" + control.key}>
        {control.label}{control.unit ? " (" + control.unit + ")" : ""}
      </Label>
      <Input
        id={"world-editor-" + control.key}
        aria-label={control.label}
        type={inputType}
        value={value ?? ""}
        min={control.min}
        max={control.max}
        step={control.step}
        onChange={(event) => onChange(control.key, event.target.value, inputType)}
      />
    </div>
  );
}
