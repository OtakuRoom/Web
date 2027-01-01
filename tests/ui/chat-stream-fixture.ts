export const headers = { 'Content-Type': 'text/event-stream; charset=utf-8' }
export const done = 'data: [DONE]\n\n'
export const event = (type: string, fields: object) =>
  'event: response.' + type + '\ndata: ' + JSON.stringify({ type: 'response.' + type, ...fields }) + '\n\n'
const address = { item_id: 'msg', output_index: 0, content_index: 0 }
const part = (text: string) => ({ type: 'output_text', text })
export const item = (text: string, status = 'completed', phase = 'final_answer') =>
  ({ id: 'msg', type: 'message', role: 'assistant', status, phase, content: [part(text)] })
export const envelope = (status: string, output: object[] = [], extra = {}) =>
  ({ response: { object: 'response', id: 'resp', status, output, ...extra } })
export const start = event('created', envelope('in_progress')) + ': keepalive\n\n' +
  event('in_progress', envelope('in_progress')) +
  event('output_item.added', { output_index: 0, item: {
    type: 'message', role: 'assistant', id: 'msg', status: 'in_progress', content: [],
  } }) + event('content_part.added', { ...address, part: part('') })
export const delta = (value: unknown) => event('output_text.delta', { ...address, delta: value })
export const textDone = (text: string) => event('output_text.done', { ...address, text })
export const error = { error: { code: 'server_error', message: 'fixture' } }
export const incomplete = { error: { code: 'incomplete_turn', message: 'fixture' } }
export function tail(text: string, status = 'completed') {
  const output = item(text, status === 'incomplete' ? 'incomplete' : 'completed',
    status === 'failed' ? 'commentary' : 'final_answer')
  const extra = status === 'failed' ? error :
    status === 'incomplete' ? { incomplete_details: { reason: 'max_output_tokens' } } : {}
  return textDone(text) + event('content_part.done', { ...address, part: part(text) }) +
    event('output_item.done', { output_index: 0, item: output }) +
    event(status, envelope(status, [output], extra)) + done
}
