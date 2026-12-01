/**
 * One palette for the whole diorama. Every module picks from here so the
 * grass, timber, plaster, water and window light always belong together.
 */
export const PALETTE = {
  // ground
  grass: '#86b56a',
  grassLight: '#a6cd80',
  grassDark: '#66965a',
  grassWarm: '#a9c468',
  dirt: '#8b6847',
  dirtDark: '#66492f',
  rock: '#8f847a',
  rockDark: '#625a52',
  rockLight: '#b3a99c',
  sand: '#dfcba2',
  sandWet: '#b39f78',

  // timber and buildings
  wood: '#a9743f',
  woodDark: '#75502f',
  woodLight: '#c9955e',
  bark: '#6f4b30',
  wall: '#f4ead6',
  trim: '#fbf6ea',
  roof: '#b9573e',
  roofDark: '#8a3d2b',
  stone: '#aaa396',
  stoneDark: '#847d70',
  capBlue: '#5f7a8a',
  metal: '#4e5a60',
  brass: '#d9a441',
  glass: '#45596a',
  cloth: '#f1e3c4',

  // light and water
  amber: '#ffb55a',
  amberHot: '#ffdca6',
  waterDeep: '#3b6d8c',
  waterShallow: '#8db8ca',

  // planting
  leaf: ['#5f9b4f', '#7cae57', '#4f8a49', '#8fbf66'],
  pine: '#3c7a4c',
  pineLight: '#5f9b62',
  birch: '#ece4d2',
  flower: ['#fff6ef', '#f5b3c3', '#ffd469', '#cdbcef', '#ff9f78'],

  // sky bodies
  cloud: '#ffffff',
  cloudRain: '#7b8088',
  smoke: '#b7b3ac',
} as const;
