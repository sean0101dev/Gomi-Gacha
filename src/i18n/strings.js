/**
 * Static UI copy. NO runtime/machine translation: every string the UI shows
 * lives here (or in categories.js / notes.js) in both `en` and `ja`.
 * Keep the two trees the same shape — tests/i18n.test.jsx checks this.
 * `{name}` placeholders are filled by t('path', { name: value }).
 */
export const SUPPORTED_LANGS = ['en', 'ja'];

export const strings = {
  en: {
    appName: 'Gomi Gacha',
    language: { group: 'Language', en: 'EN', ja: '日本語' },
    capture: {
      eyebrow: 'Sorting rules for {ward}',
      title: 'Snap your trash.',
      lead: 'Photograph one or more items to see how to sort each one.',
      cameraHint: 'Keep each item fully inside the square.',
      divider: 'or',
      upload: 'Choose a photo',
      uploadHint: 'From your camera roll or files',
      sample: 'Try with a sample photo',
      preparing: 'Preparing photo…',
      uploadError: 'That file couldn’t be opened as an image. Try another photo.',
    },
    camera: {
      takePhoto: 'Take photo',
      takingPhoto: 'Taking photo…',
      retake: 'Retake',
      scan: 'Scan',
      reviewStatus: 'Check your photo. Retake it if needed, or tap Scan to identify the items.',
      liveBadge: 'Live view',
      capturedBadge: 'Captured photo',
    },
    results: {
      back: 'New photo',
      title: 'What’s in your photo',
      photoAlt: 'Your photo with the detected items outlined',
      analyzing: 'Looking for trash…',
      analyzingHint: 'This usually takes a few seconds.',
      foundOne: '1 item found',
      foundOther: '{count} items found',
      tapHint: 'Tap an item or its box for sorting details.',
      none: 'No items found',
      noneHint: 'Try again with the items closer together and in good light.',
      error: 'Something went wrong',
      errorHint: 'We couldn’t analyze this photo. Check your connection and try again.',
      retry: 'Try again',
      newPhoto: 'Take another photo',
      wardLabel: 'Rules: {ward}',
      mockNotice: 'Demo data — these are sample results, not a real analysis of your photo.',
      scheduleDisclaimer: 'Collection days can change. Check your ward’s official calendar.',
    },
    item: {
      sortAs: 'Sort as',
      confidence: 'Confidence',
      lowConfidence: 'Not sure',
      lowConfidenceHint: 'We’re not confident about this one. Check the options below.',
      alternatives: 'It might also be',
      conditionalHint: 'Choose the option that matches this item’s condition.',
      sortingOptions: 'Sorting options',
      tips: 'Sorting tips',
      collection: 'Collection days',
      putOutBy: 'Put out by {time} on collection day.',
      noSchedule: 'No collection day info for this item yet.',
    },
    days: { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' },
  },
  ja: {
    appName: 'ゴミガチャ',
    language: { group: '言語', en: 'EN', ja: '日本語' },
    capture: {
      eyebrow: '{ward}の分別ルール',
      title: 'ごみを撮ってみよう。',
      lead: 'ごみを撮影すると、一つひとつの分け方がわかります。まとめて撮っても大丈夫です。',
      cameraHint: 'ごみ全体が四角い枠に収まるようにしてください。',
      divider: 'または',
      upload: '写真を選ぶ',
      uploadHint: 'カメラロールやファイルから',
      sample: 'サンプル写真で試す',
      preparing: '写真を準備しています…',
      uploadError: 'この画像を開けませんでした。別の写真をお試しください。',
    },
    camera: {
      takePhoto: '撮影する',
      takingPhoto: '撮影中…',
      retake: '撮り直す',
      scan: 'スキャン',
      reviewStatus: '写真を確認してください。撮り直すか、「スキャン」をタップしてごみを判定します。',
      liveBadge: 'ライブ',
      capturedBadge: '撮影した写真',
    },
    results: {
      back: '撮り直す',
      title: '写真の中のごみ',
      photoAlt: '見つかったごみを枠で囲んだ写真',
      analyzing: 'ごみを探しています…',
      analyzingHint: '数秒かかります。',
      foundOne: '1件見つかりました',
      foundOther: '{count}件見つかりました',
      tapHint: 'ごみ、または写真の枠をタップすると分け方が見られます。',
      none: 'ごみが見つかりませんでした',
      noneHint: 'ごみを近づけて、明るい場所でもう一度撮影してください。',
      error: 'エラーが発生しました',
      errorHint: '写真を分析できませんでした。通信状況を確認して、もう一度お試しください。',
      retry: 'もう一度試す',
      newPhoto: '別の写真を撮る',
      wardLabel: 'ルール：{ward}',
      mockNotice: 'デモデータです。実際の写真の分析結果ではありません。',
      scheduleDisclaimer: '収集日は変わることがあります。区の公式カレンダーをご確認ください。',
    },
    item: {
      sortAs: '分別',
      confidence: '確信度',
      lowConfidence: '自信なし',
      lowConfidenceHint: '判定に自信がありません。下の候補も確認してください。',
      alternatives: 'ほかの候補',
      conditionalHint: 'このごみの状態に合う分別方法を選んでください。',
      sortingOptions: '分別の選択肢',
      tips: '分別のポイント',
      collection: '収集日',
      putOutBy: '収集日の{time}までに出してください。',
      noSchedule: 'このごみの収集日情報はまだありません。',
    },
    days: { mon: '月', tue: '火', wed: '水', thu: '木', fri: '金', sat: '土', sun: '日' },
  },
};

export const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Look up `path` ("results.title") for `lang`, falling back to English, then to the path itself. */
export function translate(lang, path, vars) {
  const find = tree => path.split('.').reduce((node, key) => node?.[key], tree);
  let text = find(strings[lang]) ?? find(strings.en) ?? path;
  if (typeof text !== 'string') return path;
  if (vars) text = text.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
  return text;
}

/** Pick a language from a bilingual value: "plain string" or { en, ja }. */
export function pick(value, lang) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return value[lang] ?? value.en ?? '';
}
