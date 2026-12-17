export const MAPS = {
  garden: {
    name: '햇살 가득 정원',
    label: 'SUNNY GARDEN',
    palette: ['#e1e9ae', '#e8edb9', '#b9d69d', '#638c62', '#94bb7c', '#adc88e', '#779f69', '#cce7b4'],
    feature: '기본 대전 · 맵 이벤트 없이 물풍선과 탈것으로 겨뤄요.',
    crateCount: 54,
  },
  pond: {
    name: '연꽃 연못',
    label: 'LOTUS POND',
    palette: ['#cce9e4', '#d9f2eb', '#a1d6cb', '#4f827d', '#71aaa1', '#9bc9ba', '#639890', '#b6e0da'],
    feature: '회전 물살 · 5초마다 플레이어와 바닥 물풍선을 한 칸 밀어요. 1초 전에 화살표로 방향을 알려줘요.',
    terrain: 'current',
    interval: 5,
    warningTime: 1,
    crateCount: 26,
  },
  pinwheel: {
    name: '바람개비 마당',
    label: 'PINWHEEL YARD',
    palette: ['#f1dfad', '#f7ebc3', '#e0c68f', '#9e644b', '#c88c5f', '#eab57e', '#b27854', '#f0d4aa'],
    feature: '물풍선 탱크 · 탈것이 탱크로 바뀌어요. SPACE로 정면 장애물 바로 앞까지 쏴요.',
    tankOnly: true,
    openSideLanes: true,
    crateCount: 28,
  },
  moonhouse: {
    name: '달빛 온실',
    label: 'MOONLIT GLASSHOUSE',
    palette: ['#dfddef', '#eeebf7', '#c5bbdf', '#69648e', '#8e83ae', '#b5a7cc', '#797199', '#d7cce9'],
    feature: '달빛 소나기 · 5초마다 예고한 줄에 소나기가 내려요. 그 줄의 물풍선도 함께 터져요.',
    terrain: 'rain',
    interval: 5,
    warningTime: 2,
    crateCount: 30,
  },
};

export const DEFAULT_MAP = 'garden';

export function validMap(id) {
  return typeof id === 'string' && Object.hasOwn(MAPS, id);
}

const currentDirections=[[1,0],[0,1],[-1,0],[0,-1]];
const rainRows=[3,7,5];

export function terrainAt(mapId,time) {
  const {terrain,interval,warningTime}=MAPS[mapId];
  if(!terrain)return null;
  const cycle=Math.floor(time/interval),elapsed=time-cycle*interval,remaining=interval-elapsed;
  const active=cycle>0&&elapsed<.7;
  const index=active?cycle-1:cycle;
  return {
    terrain,active,remaining,warning:remaining<=warningTime,cycle,
    direction:currentDirections[index%currentDirections.length],
    row:rainRows[index%rainRows.length],
  };
}
