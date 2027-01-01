// All prices, in cents
const ONE = 1299;

export type Step = { count: number; price: number };

// One license per person
export const LICENSES: Step[] = [
  { count: 1, price: ONE },
  { count: 2, price: 2299 },
  { count: 3, price: 3199 },
  { count: 4, price: 4099 },
  { count: 5, price: 4999 },
];
// Above five people the discount keeps growing, evenly, until it reaches its highest
const GROUP = { from: 5, off: 0.23, to: 30, most: 0.4 };
export const MOST_OFF = GROUP.most * 100;

// Every license comes with this many computers, and one phone. More of them cost extra, for
// every license.
export const INCLUDED = 2;
export const COMPUTERS: Step[] = [
  { count: INCLUDED, price: 0 },
  { count: 3, price: 499 },
  { count: 4, price: 899 },
  { count: 5, price: 1299 },
];
export const COMPUTER_CUSTOM = 399;

// The most that can be picked. Above the fixed steps, each one costs the same.
export const MAX = 999;

// Ends in .99, like the fixed prices
const groupPrice = (count: number) => {
  const way = Math.min(1, (count - GROUP.from) / (GROUP.to - GROUP.from));
  const off = GROUP.off + way * (GROUP.most - GROUP.off);
  return Math.round((count * ONE * (1 - off)) / 100) * 100 - 1;
};

export const licensesPrice = (count: number) =>
  LICENSES.find((step) => step.count === count)?.price ?? groupPrice(count);

export const computersPrice = (count: number) =>
  COMPUTERS.find((step) => step.count === count)?.price ??
  (count - INCLUDED) * COMPUTER_CUSTOM;

export const total = (licenses: number, computers: number) =>
  licensesPrice(licenses) + licenses * computersPrice(computers);

// Compared with buying single licenses
export const saved = (licenses: number) =>
  licenses * ONE - licensesPrice(licenses);
export const savedPercent = (licenses: number) =>
  Math.round((saved(licenses) / (licenses * ONE)) * 100);

export const dollars = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
