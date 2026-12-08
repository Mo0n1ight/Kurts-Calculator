// Lazy-loads bundled game data packs (Vite only).
import type {Pack, PackInfo} from './packgen';
import INDEX from './packs/index.json';
export const PACKS = INDEX as PackInfo[];
const loaders = import.meta.glob(['./packs/*.json', '!./packs/index.json']);
// Move accuracy lists for games whose data has them (see scripts/import-pack-accuracy.mjs and import-emi.ts).
const accLoaders = import.meta.glob('./packacc/*.json');
export async function loadPack(id: string): Promise<Pack> {
  const mod: any = await loaders[`./packs/${id}.json`]();
  const pack: Pack = {...(mod.default || mod)};
  const acc = accLoaders[`./packacc/${id}.json`];
  if (acc) pack.acc = ((await acc()) as any).default;
  return pack;
}

