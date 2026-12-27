/** 1530.4 as 1,530. */
export const num = (value: number) => (Number.isFinite(value) ? (Math.round(value) || 0).toLocaleString('en-US') : '?');
/** A share from 0 to 1 as 92%. */
export const percent = (share: number) => `${num(share * 100)}%`;
/** The share of a source of damage. */
export const shareOf = (share: number) => share < 0.01 ? 'Under 1%' : percent(share);
/** A rating, to the nearest half. */
export const halves = (score: number) => Math.round(score * 2) / 2;
