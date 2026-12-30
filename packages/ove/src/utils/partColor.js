import { startsWith } from "lodash-es";
import { getFeatureToColorMap } from "@teselagen/sequence-utils";

// OVE's default colour for a part.
export const PART_COLOR = "#ac68cc";

// What colour to draw a part in.
//
// Upstream drew every part purple unless its colour carried an "override_"
// prefix, so a part with a real /color= qualifier was saved and shown
// correctly in its edit dialog but never drawn in it.
//
// A plain colour is honoured now, but not every colour on a part was chosen
// by anyone: OVE fills one in from the feature type on load, which would
// make every uncoloured misc_feature part #006FEF rather than purple. A
// colour equal to the type's own is therefore treated as unset -- the same
// rule the colour picker in the edit dialog uses to decide whether a colour
// was explicitly set.
export function partColor(color, type) {
  if (startsWith(color, "override_")) return color.replace("override_", "");
  if (!color) return PART_COLOR;
  const fromType = type && getFeatureToColorMap()[type];
  if (fromType && String(color).toLowerCase() === String(fromType).toLowerCase()) {
    return PART_COLOR;
  }
  return color;
}
