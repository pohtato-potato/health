import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ART } from '../src/art/manifest'

function webps(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? webps(join(dir, d.name)) : d.name.endsWith('.webp') ? [join(dir, d.name)] : [],
  )
}

describe('art manifest', () => {
  it('every v is the sha1 prefix of its file', () => {
    for (const [id, e] of Object.entries(ART)) {
      expect(e.v, id).toMatch(/^[0-9a-f]{8}$/)
      expect(createHash('sha1').update(readFileSync('public/' + e.src)).digest('hex').slice(0, 8), id).toBe(e.v)
    }
  })

  it('every entry has its file', () => {
    for (const [id, e] of Object.entries(ART)) {
      expect(existsSync('public/' + e.src), id).toBe(true)
      expect(e.src).toBe(`art/${e.area}/${id}.webp`)
    }
  })

  it('no stray files', () => {
    const known = new Set(Object.values(ART).map((e) => 'public/' + e.src))
    for (const f of webps('public/art')) expect(known.has(f), f).toBe(true)
  })

  it('ids are neutral', () => {
    for (const id of Object.keys(ART)) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('stays in budget', () => {
    let total = 0
    for (const f of webps('public/art')) {
      const size = statSync(f).size
      expect(size, f).toBeLessThanOrEqual(400 * 1024)
      total += size
    }
    expect(total).toBeLessThanOrEqual(60 * 1024 * 1024)
  })

  it('seeds the walk plates', () => {
    expect(ART['walk-plains-day'].w).toBe(1440)
    expect(ART['walk-plains-night'].area).toBe('walk')
  })
})
