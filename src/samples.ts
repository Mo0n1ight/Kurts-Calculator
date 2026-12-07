// Sample teams so the app opens with something to look at. Replace with your own.
import {MonSet, emptySP} from './engine';
type Short = [string, string, string, string, Partial<Record<string, number>>, string[]];
const mk = ([species, nature, ability, item, sp, moves]: Short): MonSet =>
  ({species, nature, ability, item, sp: {...emptySP(), ...sp}, moves: [...moves, '', '', '', ''].slice(0, 4), status: ''});

export const SAMPLE_A = () => ([
  ['Sneasler', 'Adamant', 'Unburden', 'Focus Sash', {hp: 2, atk: 32, spe: 32}, ['Close Combat', 'Throat Chop', 'Dire Claw', 'Protect']],
  ['Garchomp', 'Jolly', 'Rough Skin', 'Life Orb', {hp: 2, atk: 32, spe: 32}, ['Earthquake', 'Dragon Claw', 'Rock Slide', 'Protect']],
  ['Gholdengo', 'Modest', 'Good as Gold', 'Leftovers', {hp: 32, spa: 32, spe: 2}, ['Make It Rain', 'Shadow Ball', 'Thunderbolt', 'Nasty Plot']],
  ['Incineroar', 'Adamant', 'Intimidate', 'Sitrus Berry', {hp: 32, atk: 16, spd: 18}, ['Flare Blitz', 'Knock Off', 'Fake Out', 'Parting Shot']],
  ['Dragonite', 'Adamant', 'Multiscale', 'Leftovers', {hp: 32, atk: 32, spe: 2}, ['Extreme Speed', 'Scale Shot', 'Fire Punch', 'Protect']],
  ['Kingambit', 'Adamant', 'Defiant', 'Leftovers', {hp: 32, atk: 32, spd: 2}, ['Kowtow Cleave', 'Sucker Punch', 'Iron Head', 'Low Kick']],
  ['Rillaboom', 'Adamant', 'Grassy Surge', 'Life Orb', {hp: 32, atk: 32, spe: 2}, ['Grassy Glide', 'Wood Hammer', 'U-turn', 'Fake Out']],
  ['Archaludon', 'Modest', 'Stamina', 'Leftovers', {hp: 32, spa: 32, spd: 2}, ['Electro Shot', 'Draco Meteor', 'Flash Cannon', 'Body Press']],
  ['Charizard-Mega-Y', 'Timid', 'Drought', 'Charizardite Y', {hp: 2, spa: 32, spe: 32}, ['Heat Wave', 'Solar Beam', 'Air Slash', 'Protect']],
  ['Basculegion', 'Adamant', 'Adaptability', 'Choice Scarf', {hp: 2, atk: 32, spe: 32}, ['Wave Crash', 'Last Respects', 'Aqua Jet', 'Protect']],
] as Short[]).map(mk);

export const SAMPLE_B = () => ([
  ['Pelipper', 'Modest', 'Drizzle', 'Focus Sash', {hp: 32, spa: 32, spe: 2}, ['Hurricane', 'Weather Ball', 'Hydro Pump', 'Protect']],
  ['Vivillon', 'Timid', 'Compound Eyes', 'Focus Sash', {hp: 2, spa: 32, spe: 32}, ['Hurricane', 'Bug Buzz', 'Energy Ball', 'Protect']],
  ['Primarina', 'Modest', 'Liquid Voice', 'Leftovers', {hp: 32, spa: 32, spe: 2}, ['Hyper Voice', 'Moonblast', 'Energy Ball', 'Protect']],
  ['Sinistcha', 'Bold', 'Hospitality', 'Sitrus Berry', {hp: 32, def: 32, spd: 2}, ['Matcha Gotcha', 'Shadow Ball', 'Protect', '']],
  ['Tyranitar', 'Adamant', 'Sand Stream', 'Leftovers', {hp: 32, atk: 32, spd: 2}, ['Rock Slide', 'Knock Off', 'Low Kick', 'Protect']],
  ['Hydreigon', 'Timid', 'Levitate', 'Life Orb', {hp: 2, spa: 32, spe: 32}, ['Draco Meteor', 'Heat Wave', 'Flash Cannon', 'Protect']],
  ['Excadrill', 'Adamant', 'Sand Rush', 'Focus Sash', {hp: 2, atk: 32, spe: 32}, ['Headlong Rush', 'Iron Head', 'Rock Slide', 'Protect']],
  ['Annihilape', 'Adamant', 'Defiant', 'Leftovers', {hp: 32, atk: 32, spd: 2}, ['Rage Fist', 'Drain Punch', 'Shadow Sneak', 'Protect']],
  ['Kommo-o', 'Modest', 'Bulletproof', 'Life Orb', {hp: 2, spa: 32, spe: 32}, ['Draco Meteor', 'Flash Cannon', 'Body Press', 'Protect']],
  ['Volcarona', 'Modest', 'Flame Body', 'Leftovers', {hp: 32, spa: 32, spe: 2}, ['Heat Wave', 'Bug Buzz', 'Hurricane', 'Protect']],
] as Short[]).map(mk);
