import "server-only";
import { defaults, type Settings } from "@/themes/default/manifest";
export function siteSettings(): Settings {
  return defaults;
}
