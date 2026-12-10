export const THEME = {
  overlayBg: '#2a2d38', overlayText: '#f2f2f2', accent: '#ffd34d', paper: '#fdf6e3', ink: '#222222',
  btnBg: '#3c4152', meterBg: '#1f2129', warn: '#ffd34d', bad: '#ff9b9b',
  stageText: '#d0d3de', nowBg: '#1f5fc9', nowText: '#ffffff', field: '#ffffff',
} as const;
const T = THEME;
/** app.css가 실제로 쓰는 [글자색, 바탕색] 짝 전부 */
export const PAIRS: [string, string][] = [
  [T.overlayText, T.overlayBg], [T.overlayText, T.btnBg], [T.ink, T.accent],
  [T.overlayText, T.meterBg], [T.warn, T.meterBg], [T.bad, T.meterBg],
  [T.stageText, T.btnBg], [T.nowText, T.nowBg], [T.ink, T.paper], [T.ink, T.field],
];
