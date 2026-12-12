/**
 * Trash categories, keyed by the `category` code the backend returns.
 * The backend sends ONLY the code (e.g. "pet_bottle"); names, colors and the
 * one-line "how to put it out" come from here, in both languages.
 * Add a new code here first, then tell Backend/Data the exact key.
 */
export const categories = {
  burnable: {
    color: '#c2410c',
    name: { en: 'Burnable', ja: '燃やすごみ' },
    how: { en: 'Put out in a clear or semi-clear bag.', ja: '透明・半透明の袋に入れて出してください。' },
  },
  non_burnable: {
    color: '#475569',
    name: { en: 'Ceramics, glass & metal', ja: '陶器・ガラス・金属ごみ' },
    how: { en: 'Wrap sharp pieces in paper and mark the bag “危険”.', ja: '割れ物は紙に包み、袋に「危険」と書いてください。' },
  },
  plastic: {
    color: '#a16207',
    name: { en: 'Plastic', ja: 'プラスチック' },
    how: { en: 'Empty and rinse, then put out in a clear bag.', ja: '中身を出してすすぎ、透明の袋に入れて出してください。' },
  },
  pet_bottle: {
    color: '#0f766e',
    name: { en: 'PET bottles', ja: 'ペットボトル' },
    how: { en: 'Remove cap and label, rinse, and crush flat.', ja: 'キャップとラベルを外し、すすいでつぶしてください。' },
  },
  bottles_cans: {
    color: '#1d4ed8',
    name: { en: 'Bottles & cans', ja: 'びん・缶' },
    how: { en: 'Empty and rinse. Put out at the collection point.', ja: '中身を空にしてすすぎ、集積所に出してください。' },
  },
  paper: {
    color: '#7c5a2e',
    name: { en: 'Paper & cardboard', ja: '古紙' },
    how: { en: 'Flatten and tie with string. Keep dry.', ja: 'たたんでひもで縛ってください。濡らさないでください。' },
  },
  hazardous: {
    color: '#be123c',
    name: { en: 'Hazardous', ja: '有害ごみ' },
    how: { en: 'Batteries, bulbs, spray cans: bag separately from other trash.', ja: '電池・電球・スプレー缶は、ほかのごみと分けて出してください。' },
  },
  bulky: {
    color: '#6d28d9',
    name: { en: 'Oversized', ja: '粗大ごみ' },
    how: { en: 'Book a pickup with the ward and buy a sticker.', ja: '区に申し込み、処理券を貼って出してください。' },
  },
  unknown: {
    color: '#52525b',
    name: { en: 'Unknown', ja: '不明' },
    how: { en: 'Check your ward’s sorting guide.', ja: '区の分別ガイドを確認してください。' },
  },
};

export function categoryMeta(code) {
  return categories[code] ?? categories.unknown;
}
