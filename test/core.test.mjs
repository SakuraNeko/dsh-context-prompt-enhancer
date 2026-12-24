import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EnhancerError,
  buildModelMessages,
  clipText,
  createRepairMessage,
  draftKey,
  hasStructuredDraft,
  normalizeDraftSnapshot,
  reconstructDraft,
  selectRecentHistory,
  stripProtectedForSearch,
  tokenizeDraft,
  validateModelResult,
} from '../lib/core.js'

function structuredDraft() {
  const quoteRaw = '> previous answer'
  const refRaw = '@src/app.ts'
  const text = `/goal ${refRaw} compare ${quoteRaw} please`
  const refOffset = text.indexOf(refRaw)
  const quoteOffset = text.indexOf(quoteRaw)
  return {
    text,
    command: { token: '/goal ' },
    references: [{
      source: 'file', ref: 'src/app.ts', offset: refOffset, length: refRaw.length,
      label: 'app.ts', clipboardText: refRaw, appearance: 'file',
    }],
    quotes: [{
      offset: quoteOffset, length: quoteRaw.length, text: 'previous answer',
      summary: { label: 'Quoted message', title: 'Assistant', body: 'previous answer' },
    }],
  }
}

test('normalizeDraftSnapshot accepts plain strings and structured snapshots', () => {
  assert.deepEqual(normalizeDraftSnapshot('hello'), { text: 'hello', references: [], quotes: [] })
  const draft = normalizeDraftSnapshot(structuredDraft())
  assert.equal(draft.command.token, '/goal ')
  assert.equal(draft.references.length, 1)
  assert.equal(draft.quotes.length, 1)
  assert.equal(hasStructuredDraft(draft), true)
  assert.equal(hasStructuredDraft('plain'), false)
  assert.equal(draftKey(draft), draftKey({ ...draft }))
})

test('normalizeDraftSnapshot rejects overlapping or mismatched spans', () => {
  assert.throws(() => normalizeDraftSnapshot({
    text: 'abcdef', references: [{ source: 'f', ref: '1', offset: 2, length: 2, label: 'x', clipboardText: 'ZZ' }],
  }), (error) => error instanceof EnhancerError && error.code === 'invalid_draft')
  assert.throws(() => normalizeDraftSnapshot({
    text: 'abcdef',
    references: [{ source: 'f', ref: '1', offset: 1, length: 3, label: 'x', clipboardText: 'bcd' }],
    quotes: [{ offset: 3, length: 2, text: 'de' }],
  }), /overlap/i)
  assert.throws(() => normalizeDraftSnapshot({ text: 'hello', command: { token: '/goal ' } }), /command/i)
})

test('tokenize and reconstruct preserve command, reference, and quote identity while moving offsets', () => {
  const draft = structuredDraft()
  const tokenInfo = tokenizeDraft(draft, { nonce: 'abc123' })
  assert.match(tokenInfo.template, /^@@DSHPE_CMD_/)
  assert.match(tokenInfo.template, /@@DSHPE_REF_1_/)
  assert.match(tokenInfo.template, /@@DSHPE_QUOTE_1_/)
  assert.doesNotMatch(tokenInfo.template, /@src\/app\.ts/)
  const cmd = tokenInfo.tokens.find((token) => token.kind === 'command').placeholder
  const ref = tokenInfo.tokens.find((token) => token.kind === 'reference').placeholder
  const quote = tokenInfo.tokens.find((token) => token.kind === 'quote').placeholder
  const rewritten = `${cmd} 认真比较 ${ref} 和下面的引用，给出明确结论：\n${quote}`
  const rebuilt = reconstructDraft(draft, rewritten, tokenInfo.tokens)
  assert.equal(rebuilt.snapshot.command.token, '/goal ')
  assert.equal(rebuilt.snapshot.references.length, 1)
  assert.equal(rebuilt.snapshot.references[0].ref, 'src/app.ts')
  assert.equal(rebuilt.snapshot.references[0].appearance, 'file')
  assert.equal(rebuilt.snapshot.text.slice(rebuilt.snapshot.references[0].offset, rebuilt.snapshot.references[0].offset + rebuilt.snapshot.references[0].length), '@src/app.ts')
  assert.equal(rebuilt.snapshot.quotes.length, 1)
  assert.equal(rebuilt.snapshot.quotes[0].summary.label, 'Quoted message')
  assert.equal(rebuilt.snapshot.text.slice(rebuilt.snapshot.quotes[0].offset, rebuilt.snapshot.quotes[0].offset + rebuilt.snapshot.quotes[0].length), '> previous answer')
  assert.ok(rebuilt.snapshot.text.startsWith('/goal '))
  assert.equal(draftKey(rebuilt.snapshot) === draftKey(draft), false)
})

test('reconstruct rejects missing, repeated, reordered, modified, or unknown tokens', () => {
  const draft = {
    text: 'Compare @a.ts with @b.ts',
    references: [
      { source: 'file', ref: 'a', offset: 8, length: 5, label: 'a.ts', clipboardText: '@a.ts' },
      { source: 'file', ref: 'b', offset: 19, length: 5, label: 'b.ts', clipboardText: '@b.ts' },
    ],
  }
  const tokenInfo = tokenizeDraft(draft, { nonce: 'fixed' })
  const [one, two] = tokenInfo.tokens.map((token) => token.placeholder)
  assert.throws(() => reconstructDraft(draft, `Compare ${one}`, tokenInfo.tokens), /missing/)
  assert.throws(() => reconstructDraft(draft, `${one} ${one} ${two}`, tokenInfo.tokens), /more than once/)
  assert.throws(() => reconstructDraft(draft, `${two} ${one}`, tokenInfo.tokens), /reordered/)
  assert.throws(() => reconstructDraft(draft, `${one} and ${two} and @@DSHPE_REF_9_fixed@@`, tokenInfo.tokens), /Unknown/)
  assert.throws(() => reconstructDraft(draft, `${one.replace('REF_1', 'REF_2')} ${two}`, tokenInfo.tokens), /Unknown|missing/)
})

test('command prefix must remain first after reconstruction', () => {
  const draft = { text: '/plan inspect the repo', command: { token: '/plan ' } }
  const info = tokenizeDraft(draft, { nonce: 'cmd' })
  const token = info.tokens[0].placeholder
  assert.throws(() => reconstructDraft(draft, `Please ${token} inspect the repo`, info.tokens), /remain first/)
  const ok = reconstructDraft(draft, `${token}inspect this repository carefully`, info.tokens)
  assert.equal(ok.text, '/plan inspect this repository carefully')
})

test('validateModelResult parses fenced JSON and returns a reconstructed draft', () => {
  const draft = structuredDraft()
  const info = tokenizeDraft(draft, { nonce: 'x1' })
  const [cmd, ref, quote] = info.tokens.map((token) => token.placeholder)
  const prompt = `${cmd}请比较 ${ref} 与下面的引用，并说明差异：${quote}`
  const raw = '```json\n' + JSON.stringify({
    action: 'rewrite', enhanced_prompt: prompt, understanding: '用户希望比较文件与引用内容。',
    context_notes: ['当前草稿'], changes: ['明确比较对象'], assumptions: [], question: null, options: [],
  }) + '\n```'
  const result = validateModelResult(raw, draft, info)
  assert.equal(result.action, 'rewrite')
  assert.equal(result.enhancedDraft.references[0].clipboardText, '@src/app.ts')
  assert.ok(result.enhancedText.startsWith('/goal '))
  assert.equal(result.understanding, '用户希望比较文件与引用内容。')
})

test('validateModelResult enforces keep and clarify contracts', () => {
  const draft = { text: 'Please fix it', references: [] }
  const info = tokenizeDraft(draft, { nonce: 'k' })
  const keep = validateModelResult(JSON.stringify({
    action: 'keep', enhanced_prompt: 'Please fix it', understanding: 'Already clear.', context_notes: [], changes: [], assumptions: [], question: null, options: [],
  }), draft, info)
  assert.equal(keep.action, 'keep')
  assert.equal(draftKey(keep.enhancedDraft), draftKey(draft))
  const clarify = validateModelResult(JSON.stringify({
    action: 'clarify', enhanced_prompt: '', understanding: 'Which file?', context_notes: [], changes: [], assumptions: [],
    question: '要修改哪个文件？', options: ['src/app.ts', 'src/main.ts'],
  }), draft, info)
  assert.equal(clarify.action, 'clarify')
  assert.equal(clarify.enhancedDraft, null)
  assert.equal(clarify.options.length, 2)
  assert.throws(() => validateModelResult(JSON.stringify({ action: 'clarify', understanding: 'x', question: '' }), draft, info), /requires one focused question/)
  assert.throws(() => validateModelResult('not json', draft, info), /valid JSON/)
  assert.throws(() => validateModelResult(JSON.stringify({
    action: 'answer', understanding: 'x', enhanced_prompt: 'x',
  }), draft, info), /action must be/)
})

test('selectRecentHistory keeps the newest messages under budget and prioritizes user text', () => {
  const entries = [
    { role: 'user', text: 'old user' },
    { role: 'assistant', text: 'a'.repeat(1700) },
    { role: 'tool_error', text: 'error details' },
    { role: 'user', text: 'latest request' },
  ]
  const selected = selectRecentHistory(entries, { maxChars: 1500, maxEntries: 3 })
  assert.equal(selected.at(-1).text, 'latest request')
  assert.equal(selected.length, 2)
  assert.equal(selected[0].role, 'tool_error')
})

test('buildModelMessages marks attachments unavailable when pixels cannot be read', () => {
  const draft = { text: 'Describe this image', references: [] }
  const info = tokenizeDraft(draft, { nonce: 'm' })
  const message = JSON.parse(buildModelMessages({
    snapshot: draft, tokenInfo: info, history: [{ role: 'user', text: 'Earlier' }],
    attachments: [{ kind: 'image', name: 'cat.png', mediaType: 'image/png', size: 42, includePixels: false }],
    imagePixelsAvailable: false,
  }))
  assert.equal(message.attachments[0].visible_to_model, false)
  assert.equal(message.image_pixels_available, false)
  assert.equal(message.conversation.mode, 'current_session')
  assert.equal(message.protected_spans.length, 0)
})

test('clipText and createRepairMessage bound oversized text', () => {
  assert.ok(clipText('x'.repeat(1000), 100).length <= 100)
  assert.match(clipText('x'.repeat(1000), 100), /truncated/)
  const repair = createRepairMessage(new EnhancerError('invalid_model_output', 'bad token'), 'x'.repeat(10000))
  assert.match(repair, /invalid_model_output: bad token/)
  assert.ok(repair.length < 6500)
})

test('stripProtectedForSearch removes all opaque tokens', () => {
  const draft = structuredDraft()
  const info = tokenizeDraft(draft, { nonce: 's' })
  const text = stripProtectedForSearch(info.template, info.tokens)
  assert.doesNotMatch(text, /DSHPE_/)
  assert.match(text, /compare/)
})
