import { snap } from './roads.mjs'

export function demo() {
  const list = [
    ['Eliot Commons', 12, 24, -520, -1640],
    ['Irvington House', 16, 40, 535, -2500],
    ['Grant Park Hall', 14, 54, 2110, -1980],
    ['Old Town Pantry', 18, 20, -1280, -185],
    ['Pearl Place', 10, 35, -2410, -940],
    ['Thurman House', 16, 52, -3370, -1700],
    ['Buckman Center', 16, 23, 1500, 480],
    ['Laurelhurst Lodge', 12, 40, 2800, -560],
    ['Belmont Hall', 10, 55, 3420, 1160],
    ['Hawthorne House', 20, 24, 370, 1350],
    ['Ladd’s Addition', 8, 41, 1340, 2460],
    ['South Waterfront', 16, 55, -1400, 2400],
  ]
  return {
    title: 'Evening run',
    date: '2026-12-24',
    start: 990,
    kitchen: { name: 'Rose City Kitchen', ...snap([80, 30]) },
    drivers: [
      { name: 'Alex Morgan', face: 0, cap: 50, end: 58, active: false, ids: [0, 1, 2] },
      { name: 'Maya Brooks', face: 1, cap: 58, end: 58, active: true, ids: [3, 4, 5] },
      { name: 'Daniel Park', face: 2, cap: 58, end: 60, active: true, ids: [6, 7, 8] },
      { name: 'Sofia Reyes', face: 3, cap: 60, end: 60, active: true, ids: [9, 10, 11] },
    ],
    stops: list.map(([name, meals, due, x, y]) => ({ name, meals, due, ...snap([x, y]) })),
  }
}
