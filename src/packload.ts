// Lazy-loads bundled game data packs (Vite only).
import type {Pack, PackInfo} from './packgen';
import INDEX from './packs/index.json';
export const PACKS = INDEX as PackInfo[];
const loaders = import.meta.glob(['./packs/*.json', '!./packs/index.json']);
export async function loadPack(id: string): Promise<Pack> {
  const mod: any = await loaders[`./packs/${id}.json`]();
  return mod.default || mod;
}

