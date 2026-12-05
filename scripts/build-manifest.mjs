import { resolve } from "node:path";
import { main } from "./build-manifest.mts";
export { makeManifest } from "./build-manifest.mts";
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await main();
