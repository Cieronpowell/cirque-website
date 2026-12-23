import { describe, expect, it } from 'vitest'

import { csvCell } from '@/lib/csv'

describe('csvCell', () => {
  it.each([
    ['Jo', 'Jo'],
    [null, ''],
    [undefined, ''],
    [12.5, '12.5'],
    ['Smith, Jo', '"Smith, Jo"'],
    ['Jo "JJ" Smith', '"Jo ""JJ"" Smith"'],
    ['two\nlines', '"two\nlines"'],
    ['two\rlines', '"two\rlines"'],
    ['=1+1', `"'=1+1"`],
    ['@SUM(A1)', `"'@SUM(A1)"`],
    ['-4.20', '-4.20'],
  ])('writes %j as %s', (value, cell) => {
    expect(csvCell(value)).toBe(cell)
  })
})
