const reflect = (rows, center) => [...rows, center, ...rows.slice().reverse()];

export const MAPS = {
  garden: {
    name: '햇살 가득 정원',
    label: 'SUNNY GARDEN',
    palette: ['#e1e9ae', '#e8edb9', '#b9d69d', '#638c62', '#94bb7c', '#adc88e', '#779f69', '#cce7b4'],
  },
  pond: {
    name: '연꽃 연못',
    label: 'LOTUS POND',
    palette: ['#cce9e4', '#d9f2eb', '#a1d6cb', '#4f827d', '#71aaa1', '#9bc9ba', '#639890', '#b6e0da'],
    rows: reflect([
      '#############',
      '#...+...+...#',
      '#.+.#.+.#.+.#',
      '#.+..+++..+.#',
      '#.##.+#+.##.#',
    ], '#++..###..++#'),
  },
  pinwheel: {
    name: '바람개비 마당',
    label: 'PINWHEEL YARD',
    palette: ['#f1dfad', '#f7ebc3', '#e0c68f', '#9e644b', '#c88c5f', '#eab57e', '#b27854', '#f0d4aa'],
    rows: reflect([
      '#############',
      '#..+..#..+..#',
      '#.##.....##.#',
      '#.+#++#++#+.#',
      '#.....+.....#',
    ], '#.++#####++.#'),
  },
  moonhouse: {
    name: '달빛 온실',
    label: 'MOONLIT GLASSHOUSE',
    palette: ['#dfddef', '#eeebf7', '#c5bbdf', '#69648e', '#8e83ae', '#b5a7cc', '#797199', '#d7cce9'],
    rows: reflect([
      '#############',
      '#..+.+.+.+..#',
      '#.+#+...+#+.#',
      '#..#.+#+.#..#',
      '#++#.....#++#',
    ], '#......+....#'),
  },
};

export const DEFAULT_MAP = 'garden';

export function validMap(id) {
  return typeof id === 'string' && Object.hasOwn(MAPS, id);
}
