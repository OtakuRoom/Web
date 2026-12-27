import DOMPurify from 'dompurify'
import { marked } from 'marked'

const passiveMarkup = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'br', 'hr', 'blockquote',
  'strong', 'em', 'b', 'i', 'del', 's', 'u', 'sub', 'sup', 'mark', 'small',
  'code', 'pre', 'kbd', 'samp', 'ruby', 'rt', 'rp', 'ol', 'ul', 'li', 'dl', 'dt', 'dd',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
]

/** Keep markup in an inert template until all active elements and attributes have been removed. */
export function sanitizeReadingText(text: string, mime: string): string {
  if (!DOMPurify.isSupported) throw new Error('A document sanitizer is required.')
  const type = mime.split(';', 1)[0].toLowerCase().trim()
  const inert = document.createElement('template')
  if (type === 'text/markdown') inert.innerHTML = marked.parse(text, { async: false })
  else if (type === 'text/html') inert.innerHTML = text
  else {
    inert.content.textContent = text
    return inert.innerHTML
  }
  return DOMPurify.sanitize(inert.content, {
    ALLOWED_TAGS: passiveMarkup,
    ALLOWED_ATTR: [],
    ADD_FORBID_CONTENTS: ['script', 'template', 'object', 'embed', 'iframe', 'audio', 'video', 'picture',
      'canvas', 'form', 'select', 'style', 'noscript', 'math', 'svg'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_TRUSTED_TYPE: false,
  })
}
