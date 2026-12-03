import Module from "node:module";
import path from "node:path";

interface ModuleWithGlobalPaths {
  globalPaths: string[];
}

/**
 * Runs before other worker imports. An unpacked worker cannot see node_modules
 * inside app.asar unless that folder is on the global module path.
 */
const resources = process.resourcesPath;
if (typeof resources === "string" && resources.length > 0) {
  const globalPaths = (Module as unknown as ModuleWithGlobalPaths).globalPaths;
  const extraPaths = [
    path.join(resources, "app.asar", "node_modules"),
    path.join(resources, "app.asar.unpacked", "node_modules"),
  ];
  for (const entry of extraPaths) {
    if (!globalPaths.includes(entry)) {
      globalPaths.push(entry);
    }
  }
}
