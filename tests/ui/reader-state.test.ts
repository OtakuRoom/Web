import { describe, expect, it } from 'vitest'
import { hasDisplayableText, attachmentParentKeys, attachmentRows, moveAction, presentation, rightToLeft, visualMedia } from '../../src/reader/state'

describe('native reading navigation', () => {
  it('keeps stack single, honors tile directions and scroll layout', () => {
    expect(presentation('stack', 'auto')).toBe('single')
    expect(presentation('tileLeft', 'auto')).toBe('multiply')
    expect(presentation('tileRight', 'single')).toBe('single')
    expect(presentation('tileRight', 'cascade')).toBe('cascade')
    expect(presentation('tileTop', 'right')).toBe('cascade')
    expect(rightToLeft('tileRight', 'auto')).toBe(true)
    expect(rightToLeft('tileRight', 'left')).toBe(false)
    expect(rightToLeft('tileRight', 'single')).toBe(true)
    expect(rightToLeft('tileRight', 'cascade')).toBe(true)
    expect(rightToLeft('tileLeft', 'single')).toBe(false)
    expect(rightToLeft('tileLeft', 'right')).toBe(true)
  })
  it('moves actions before scenes and does not pass album bounds', () => {
    expect(moveAction(0, 2, 1, 1, 3)).toEqual({action: 1})
    expect(moveAction(1, 2, 1, 1, 3)).toEqual({scene: 1})
    expect(moveAction(0, 2, -1, 1, 3)).toEqual({scene: -1})
    expect(moveAction(0, 2, -1, 0, 3)).toBeUndefined()
    expect(moveAction(1, 2, 1, 2, 3)).toBeUndefined()
    expect(moveAction(0, 0, 1, 1, 3)).toBeUndefined()
  })
  it('groups attachments by supplied paths, retains file selection indices and avoids traversal', () => {
    const media = new Blob(['own fixture'], {type: 'text/plain'})
    const actions = [
      {id:'one', media, path:['Pictures','red.png']},
      {id:'root', media, path:['root.txt']},
      {id:'two', media, path:['Pictures','blue.png']},
      {id:'safe-name', media, path:['..','unsafe']},
    ]
    expect(attachmentRows(actions, new Set()).map(row => row.name)).toEqual(['Pictures','root.txt','safe-name'])
    const open = attachmentParentKeys(actions[0])
    expect(attachmentRows(actions, open).map(row => [row.name,row.action])).toEqual([
      ['Pictures',undefined],['red.png',0],['blue.png',2],['root.txt',1],['safe-name',3],
    ])
  })
  it('never embeds arbitrary executable or vector attachment data', () => {
    expect(visualMedia('image/png')).toBe('image')
    for (const mime of ['video/mp4', 'video/x-m4v', 'video/quicktime', 'video/webm', 'video/x-matroska', 'video/matroska']) {
      expect(visualMedia(mime + '; codecs="example"')).toBe('video')
    }
    expect(visualMedia('text/html; charset=utf-8')).toBe('text')
    expect(visualMedia('image/svg+xml')).toBe('unsupported')
    expect(visualMedia('application/octet-stream')).toBe('unsupported')
    expect(visualMedia('application/javascript')).toBe('unsupported')
  })
  it('rejects whitespace-only and directional formatting-only documents', () => {
    expect(hasDisplayableText('  \u202e\u2060\u200d\ufeff')).toBe(false)
    expect(hasDisplayableText('緑')).toBe(true)
  })
  it('preserves a usable sibling alongside an unreadable file and a duplicate directory name', () => {
    const actions = [
      { id: 'a', path: ['x', 'y', 'a.txt'], problem: 'read' as const },
      { id: 'b', path: ['z', 'y', 'b.md'], media: new Blob(['x']) },
      { id: 'c', path: ['.', 'c.txt'], problem: 'unsupported' as const },
    ]
    expect(attachmentRows(actions, attachmentParentKeys(actions[1])).map(row => [row.name, row.action]))
      .toEqual([['x', undefined], ['z', undefined], ['y', undefined], ['b.md', 1], ['c', 2]])
  })
})
