import { expect, test } from '@playwright/test';

for (const mime of ['text/html', 'text/markdown']) {
  test(`authorized ${mime} preserves document structure without executable or remote content`, async ({ page }) => {
    await page.goto('/tests/media/fixtures/red.png');
    const requests: string[] = [];
    await page.route('https://reader-invalid.example/**', route => {
      requests.push(route.request().url());
      return route.abort();
    });
    const result = await page.evaluate(async (mime) => {
      const { sanitizeReadingText } = await import('/src/reader-text.ts' as string) as typeof import('../../src/reader-text');
      const ordinary = mime === 'text/markdown'
        ? '# Original text\n\n**Bold text**\n\n- First item\n\n![image](https://reader-invalid.example/markdown.png)\n\n'
        : '<h1>Original text</h1><p><strong>Bold text</strong></p><ul><li>First item</li></ul>';
      const warningState = window as Window & { readerExecuted?: boolean };
      const hostile = `<script>window.readerExecuted=true</script>
        <img src="https://reader-invalid.example/image.png" onerror="window.readerExecuted=true">
        <iframe src="https://reader-invalid.example/frame.html"></iframe>
        <style>body{background-image:url(https://reader-invalid.example/style.png)}</style>
        <svg onload="window.readerExecuted=true"><image href="https://reader-invalid.example/svg.png"/></svg>
        <a href="https://reader-invalid.example/link" onclick="window.readerExecuted=true">visible label</a>
        <div style="background-image:url(https://reader-invalid.example/div.png)" data-remote="1">plain text</div>`;
      const doc = document.createElement('div');
      doc.innerHTML = sanitizeReadingText(ordinary + hostile, mime);
      document.body.append(doc);
      const structure = ['h1', 'strong', 'li'].map(selector => doc.querySelector(selector)?.textContent);
      await new Promise(resolve => setTimeout(resolve, 150));
      return {
        structure,
        executed: warningState.readerExecuted === true,
        unsafe: doc.querySelectorAll('script,style,img,iframe,svg,object,embed,a,[href],[src],[style],[onclick],[onerror],[data-remote]').length,
      };
    }, mime);
    expect(result).toEqual({structure: ['Original text', 'Bold text', 'First item'], executed: false, unsafe: 0});
    expect(requests).toEqual([]);
  });
}
