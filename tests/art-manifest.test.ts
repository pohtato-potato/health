import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ART } from '../src/art/manifest'
import { shelfRoutes } from '../src/walk/catalogue'
import { REGIONS } from '../src/ui/light'

function webps(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? webps(join(dir, d.name)) : d.name.endsWith('.webp') ? [join(dir, d.name).replace(/\\/g, '/')] : [],
  )
}

describe('art manifest', { timeout: 120_000 }, () => {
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

  it('has every walk painting', () => {
    for (const r of REGIONS) {
      expect(ART[`walk-${r}-day`], r).toBeDefined()
      expect(ART[`walk-${r}-night`], r).toBeDefined()
    }
    for (const { id } of shelfRoutes()) expect(ART[`route-${id}`], id).toBeDefined()
    const people = ['plains', 'plains2', 'ravines', 'desert', 'deccan', 'ghats', 'coast', 'east', 'northeast', 'himalaya', 'city', 'rail']
    for (const k of people) expect(ART[`walk-person-${k}`], k).toBeDefined()
    for (const id of ['walk-chapter-open', 'walk-chapter-close', 'walk-state-line', 'walk-keepsake']) expect(ART[id], id).toBeDefined()
  })
  it("has tonight's paintings", () => {
    for (let s = 1; s <= 6; s++) for (const r of [0, 2, 4]) expect(ART[`fb-home-s${s}-r${r}`], `s${s} r${r}`).toBeDefined()
    const grounds = new Set(Object.keys(ART).filter((id) => id.startsWith('fb-ground-')).map((id) => id.replace(/^fb-ground-(.*)-(dark|half|full)$/, '$1')))
    expect(grounds.size).toBe(25)
    for (const g of grounds) for (const w of ['dark', 'half', 'full']) expect(ART[`fb-ground-${g}-${w}`], `${g} ${w}`).toBeDefined()
    for (const k of ['derby', 'cup', 'final', 'tournament']) expect(ART[`fb-night-${k}`], k).toBeDefined()
    for (const id of ['fb-quarter-base', 'fb-quarter-built', 'fb-open-night', 'fb-crest-gnk']) expect(ART[id], id).toBeDefined()
    for (const id of ['fb-night-rain', 'fb-kit-trio', 'fb-kit-home-peg', 'fb-logo-real-veltins']) expect(ART[id], id).toBeUndefined()
    expect(ART['fb-quarter-base'].w).toBe(1440)
    expect(ART['fb-crest-gnk'].w).toBe(256)
    expect(ART['fb-home-s1-r0'].w).toBe(720)
    expect(Object.values(ART).every((e) => e.area !== 'tonight' || e.src.startsWith('art/tonight/'))).toBe(true)
  })

  it('crests have a transparent background and keep their own fill', () => {
    const buf = readFileSync('public/' + ART['fb-crest-gnk'].src)
    // VP8X header with the alpha flag (bit 4 of the flags byte)
    expect(buf.toString('ascii', 12, 16)).toBe('VP8X')
    expect(buf[20] & 0x10).toBe(0x10)
  })

  it("has the match paintings", () => {
    const has = (id: string) => expect(ART[id], id).toBeDefined()
    const moments = ['walkout', 'lineup', 'goal', 'concede', 'save', 'halftime', 'ft-win', 'ft-draw', 'ft-loss']
    for (const m of moments) has(`fb-m-home-${m}`)
    for (const m of ['screamer', 'late-winner', 'pens-won', 'pens-lost']) has(`fb-m-home-${m}`)
    for (const w of ['wet', 'dry']) {
      has(`fb-m-away-${w}-ground`)
      for (const m of moments) has(`fb-m-away-${w}-${m}`)
    }
    has('fb-m-away-newcastle-goal')
    has('fb-m-away-dortmund-loss')
    for (const id of ['fb-live-swoop-goalmouth', 'fb-live-their-chance-net', 'fb-live-call-freeze', 'fb-live-halftime-studio', 'fb-live-pitch-plate']) has(id)
    const trophies = ['div3', 'div2', 'crown', 'bigcup', 'paircup', 'scheldt', 'coupe', 'lantern', 'coppa', 'northsea', 'dfb', 'rey', 'fa', 'conf', 'europa', 'ucl', 'cwc']
    for (const t of trophies) { has(`fb-tro-${t}`); has(`fb-lift-${t}`) }
    expect(Object.keys(ART).filter((id) => id.startsWith('fb-tro-'))).toHaveLength(17)
    expect(Object.keys(ART).filter((id) => id.startsWith('fb-lift-'))).toHaveLength(17)
    const season = ['cover-programme', 'cover-book', 'promoted', 'stayed', 'relegated', 'quiet-night', 'axis-pace', 'axis-power', 'axis-fuel', 'axis-rest', 'axis-routine', 'axis-shape']
    for (const s of season) has(`fb-season-${s}`)
    expect(Object.keys(ART).filter((id) => id.startsWith('fb-season-'))).toHaveLength(12)
    expect(ART['fb-m-home-goal'].w).toBe(720)
    expect(ART['fb-quarter-base'].area).toBe('tonight')
    expect(Object.values(ART).every((e) => !e.src.startsWith('art/match/') || e.area === 'match')).toBe(true)
  })

  it('sprites keep their size and their alpha', () => {
    const sprites = Object.keys(ART).filter((id) => id.startsWith('fb-live-player-'))
    expect(sprites.sort()).toEqual(['us-cele', 'us-pass', 'us-run', 'us-shoot', 'them-run', 'them-jump', 'them-tackle', 'gk-dive'].map((s) => `fb-live-player-${s}`).sort())
    for (const id of sprites) {
      const e = ART[id]
      expect(e.area, id).toBe('match')
      expect(e.w, id).toBeLessThanOrEqual(160)
      expect(e.h, id).toBeLessThanOrEqual(160)
      const buf = readFileSync('public/' + e.src)
      expect(buf.toString('ascii', 12, 16), id).toBe('VP8X')
      expect(buf[20] & 0x10, id).toBe(0x10)
    }
    expect(ART['fb-live-player-us-run']).toMatchObject({ w: 88, h: 160 })
    expect(ART['fb-live-player-gk-dive']).toMatchObject({ w: 160, h: 92 })
  })
})
