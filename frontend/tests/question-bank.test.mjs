import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeQuestionSet, selectSampleQuestions } from '../src/features/questions/question-bank.ts'

test('question generation respects the requested question types and total', () => {
  const short = selectSampleQuestions(8, '进阶', ['short-answer'])
  const single = selectSampleQuestions(8, '进阶', ['single-choice'])
  const mixed = selectSampleQuestions(5, '进阶', ['short-answer', 'single-choice'])

  assert.equal(short.length, 8)
  assert.ok(short.every(question => question.type === 'short-answer'))
  assert.equal(single.length, 8)
  assert.ok(single.every(question => question.type === 'single-choice'
    && question.options.length === 4 && new Set(question.options).size === 4))
  assert.deepEqual(mixed.map(question => question.type),
    ['short-answer', 'single-choice', 'short-answer', 'single-choice', 'short-answer'])
})

test('saved question sets with text-only questions still open as short-answer sets', () => {
  const saved = { id: 'legacy', title: '旧题单', source: '知识库', difficulty: '进阶', questions: ['第一题'] }

  assert.deepEqual(normalizeQuestionSet(saved), {
    ...saved, questions: [{ type: 'short-answer', prompt: '第一题' }],
  })
})
