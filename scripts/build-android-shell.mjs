import { cp, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const vendor = resolve(root, "android-shell/vendor");
await mkdir(resolve(root, "android-shell/assets"), { recursive: true });
await mkdir(resolve(vendor, "core"), { recursive: true });
await cp(resolve(root, "node_modules/@capacitor/core/dist/capacitor.js"), resolve(vendor, "core/capacitor.js"));

for (const plugin of ["browser", "splash-screen", "status-bar"]) {
  const destination = resolve(vendor, plugin);
  await mkdir(destination, { recursive: true });
  await cp(resolve(root, `node_modules/@capacitor/${plugin}/dist/plugin.js`), resolve(destination, "plugin.js"));
}

await cp(resolve(root, "android-shell-src/main.js"), resolve(root, "android-shell/assets/main.js"));
console.log("Built the local Capacitor Android shell and copied its plugin bridge modules.");
