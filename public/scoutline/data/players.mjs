export const DEMO_PLAYER_ID = 'p01';

const schools = [
  ['하늘빛고', '서울'],
  ['서림고', '경기'],
  ['동해솔고', '강원'],
  ['한솔빛고', '인천'],
  ['두루고', '대전'],
  ['푸른마루고', '충북'],
  ['해솔고', '부산'],
  ['빛여울고', '광주'],
  ['월담고', '대구'],
  ['늘봄고', '경남'],
  ['솔바람고', '전북'],
  ['산들빛고', '제주'],
];

// Fictional 2026 season lines. Innings are stored as integer outs.
// Name, school index, grade, arm, number, games, wins, outs, ER, H, BB, SO, BF.
const lines = [
  ['서준혁', 0, 2, 'right', 18, 15, 7, 186, 13, 49, 13, 79, 249],
  ['강도현', 1, 2, 'right', 21, 16, 8, 192, 14, 48, 12, 76, 254],
  ['이태준', 2, 1, 'right', 11, 13, 6, 159, 12, 43, 10, 64, 211],
  ['윤재민', 3, 2, 'right', 28, 14, 5, 169, 14, 42, 15, 71, 228],
  ['정하준', 4, 2, 'left', 19, 17, 8, 206, 16, 54, 17, 88, 278],
  ['신유찬', 5, 3, 'right', 17, 18, 9, 222, 18, 57, 18, 104, 304],
  ['김태오', 6, 1, 'right', 32, 12, 4, 140, 16, 42, 16, 48, 198],
  ['한승우', 7, 2, 'right', 31, 13, 5, 153, 18, 47, 16, 52, 212],
  ['박시온', 8, 2, 'left', 13, 14, 6, 173, 16, 46, 15, 65, 234],
  ['오재현', 9, 2, 'right', 22, 15, 5, 165, 19, 52, 14, 47, 223],
  ['최도윤', 10, 3, 'left', 15, 16, 7, 201, 20, 57, 15, 73, 275],
  ['임태경', 11, 1, 'left', 12, 11, 3, 121, 15, 37, 18, 41, 182],
  ['백현준', 0, 3, 'right', 33, 20, 10, 232, 17, 62, 16, 103, 315],
  ['엄진우', 1, 1, 'left', 24, 12, 4, 129, 14, 38, 17, 48, 188],
  ['문이현', 2, 2, 'right', 37, 14, 5, 171, 15, 50, 16, 58, 238],
  ['노세찬', 3, 3, 'left', 45, 16, 7, 191, 17, 54, 18, 73, 265],
  ['홍지후', 4, 1, 'right', 26, 10, 3, 109, 16, 32, 18, 37, 160],
  ['나윤성', 5, 2, 'left', 27, 13, 4, 155, 18, 46, 20, 53, 226],
  ['표민재', 6, 3, 'right', 44, 17, 7, 204, 22, 60, 18, 74, 287],
  ['유도겸', 7, 1, 'right', 25, 11, 3, 112, 14, 30, 15, 42, 160],
  ['조은찬', 8, 3, 'right', 30, 16, 7, 188, 20, 51, 17, 73, 258],
  ['허현욱', 9, 1, 'left', 40, 10, 3, 106, 16, 30, 16, 39, 155],
  ['황서진', 10, 2, 'right', 41, 15, 6, 167, 17, 46, 14, 59, 231],
  ['양재율', 11, 3, 'left', 46, 16, 6, 184, 22, 57, 19, 64, 266],
  ['안동하', 0, 1, 'left', 49, 11, 4, 124, 13, 34, 18, 49, 183],
  ['장우빈', 1, 3, 'right', 36, 15, 7, 177, 17, 51, 17, 63, 248],
  ['고지완', 2, 1, 'left', 38, 9, 2, 96, 17, 32, 18, 32, 150],
  ['장한율', 3, 1, 'right', 42, 12, 4, 130, 15, 33, 16, 50, 179],
  ['배은호', 4, 3, 'right', 39, 18, 9, 209, 19, 59, 17, 88, 294],
  ['민영준', 5, 1, 'right', 43, 11, 3, 113, 14, 35, 14, 39, 163],
  ['정시우', 6, 2, 'left', 48, 14, 6, 174, 15, 48, 19, 68, 246],
  ['성윤재', 7, 3, 'left', 47, 15, 7, 179, 19, 52, 17, 71, 252],
];

function round(value, places) {
  return Number(value.toFixed(places));
}

export const seedPlayers = lines.map((line, index) => {
  const [name, schoolIndex, grade, hand, number, games, wins, inningsOuts, earnedRuns, hits, walks, strikeouts, batters] = line;
  const [school, region] = schools[schoolIndex];
  const innings = inningsOuts / 3;

  return {
    id: `p${String(index + 1).padStart(2, '0')}`,
    name,
    school,
    region,
    grade,
    hand,
    number,
    season: 2026,
    fictional: true,
    source: '가상 선수 · 2026 데모 시즌 기록',
    records: {
      games,
      wins,
      innings,
      inningsOuts,
      earnedRuns,
      hits,
      walks,
      strikeouts,
      batters,
      era: round(9 * earnedRuns / innings, 2),
      whip: round((walks + hits) / innings, 2),
      strikeoutRate: round(100 * strikeouts / batters, 1),
      walkRate: round(100 * walks / batters, 1),
      k9: round(9 * strikeouts / innings, 1),
    },
  };
});
