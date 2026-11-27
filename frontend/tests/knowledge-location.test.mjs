import assert from 'node:assert/strict'
import { test } from 'node:test'
import { entriesInLocation } from '../src/features/knowledge/knowledge-location.ts'

test('knowledge listings show only entries belonging to the current library and folder', () => {
  const entries = [
    { id: 'root', libraryId: 'a', parentId: null },
    { id: 'nested', libraryId: 'a', parentId: 'folder' },
    { id: 'other', libraryId: 'b', parentId: 'folder' },
  ]
  assert.deepEqual(entriesInLocation(entries, 'a', null).map(({ id }) => id), ['root'])
  assert.deepEqual(entriesInLocation(entries, 'a', 'folder').map(({ id }) => id), ['nested'])
})
