import DOMPurify from 'dompurify'
import { marked } from 'marked'

/** This is a passive document, not a browser embedded inside the reader. */
export function sanitizeReadingText(text: string, mime: string): string {
  if (!DOMPurify.isSupported) throw new Error('Safe rich-text rendering is unavailable.')
  const source = mime.split(';')[0].trim().toLowerCase() === 'text/markdown'
    ? marked.parse(text, { async: false })
    : text
  return DOMPurify.sanitize(source, {
    ALLOWED_TAGS: [
      'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'strong', 'b', 'em', 'i', 's', 'del', 'u', 'mark', 'sup', 'sub',
      'blockquote', 'ol', 'ul', 'li', 'code', 'pre', 'kbd',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
    ],
    ALLOWED_ATTR: [],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    ADD_FORBID_CONTENTS: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'audio', 'video', 'picture', 'template', 'form', 'noscript'],
    RETURN_TRUSTED_TYPE: false,
  })
}
