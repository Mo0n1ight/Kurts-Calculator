// Stable entry point into Smogon's engine source (src/ is replaced by scripts/update-engine.mjs).
export {calculate} from './src/calc';
export {Pokemon} from './src/pokemon';
export {Move} from './src/move';
export {Field, Side} from './src/field';
export {Generations} from './src/data/index';
export type {StatID, TypeName, GenerationNum} from './src/data/interface';
