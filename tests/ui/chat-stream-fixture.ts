export const headers = { 'Content-Type': 'text/event-stream; charset=utf-8' }
export const done = 'data: [DONE]\n\n'
export const event = (type: string, fields: object) =>
  'event: response.' + type + '\ndata: ' + JSON.stringify({ type: 'response.' + type, ...fields }) + '\n\n'
export const item = (text: string) =>
  ({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] })
export const envelope = (status: string, output: object[] = [], extra = {}) =>
  ({ response: { id: 'resp', status, output, ...extra } })
export const start = event('created', envelope('in_progress'))
export const delta = (value: unknown) => event('output_text.delta', { response_id: 'resp', delta: value })
export const failed = event('failed', envelope('failed', [], { error: { code: 'unavailable' } })) + done
export const tail = (text: string) => event('completed', envelope('completed', [item(text)])) + done
