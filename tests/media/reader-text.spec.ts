import { expect, test } from '@playwright/test';
import { confirmScene, fixtureModule, purchases, scenePath } from './reader-actions';

for (const mime of ['text/html', 'text/markdown']) {
  test(`authorized ${mime} preserves document structure without executable or remote content`, async ({ page }) => {
    const body = fixtureModule.replace('kind:0', 'kind:3').replace(
      "layout:'stack',actions:[{id:'one',media:await image()}]",
      "layout:'text',actions:[{id:'one',media:new Blob([window.readingText],{type:" + JSON.stringify(mime) + "})}]",
    );
    await page.route('**/src/app/runtime.ts*', route => route.fulfill({contentType:'text/javascript',body}));
    const requests: string[] = [];
    await page.route('https://reader-invalid.example/**', route => {
      requests.push(route.request().url());
      return route.abort();
    });
    await page.addInitScript(mime => {
      localStorage.setItem('otakuroom-language','en');
      const ordinary = mime === 'text/markdown'
        ? '# Original text\n\n**Bold text**\n\n- First item\n\n![image](https://reader-invalid.example/markdown.png)\n\n'
        : '<h1>Original text</h1><p><strong>Bold text</strong></p><ul><li>First item</li></ul>';
      const hostile = `<script>window.readerExecuted=true</script>
        <img src="https://reader-invalid.example/image.png" onerror="window.readerExecuted=true">
        <iframe src="https://reader-invalid.example/frame.html"></iframe>
        <style>body{background-image:url(https://reader-invalid.example/style.png)}</style>
        <svg onload="window.readerExecuted=true"><image href="https://reader-invalid.example/svg.png"/></svg>
        <a href="https://reader-invalid.example/link" onclick="window.readerExecuted=true">visible label</a>
        <div style="background-image:url(https://reader-invalid.example/div.png)" data-remote="1">plain text</div>`;
      Reflect.set(window, 'readingText', ordinary + hostile.replace(/^ +/gm, ''));
    }, mime);
    await page.goto(scenePath());
    await confirmScene(page, 0);
    const article = page.locator('.reader-stage .reader-rich');
    await expect(article).toBeInViewport();
    await expect(article).toContainText('visible label');
    await expect(article).toContainText('plain text');
    await expect(article).not.toContainText('window.readerExecuted');
    const result = await article.evaluate(async doc => {
      const warningState = window as Window & { readerExecuted?: boolean };
      const structure = ['h1', 'strong', 'li'].map(selector => doc.querySelector(selector)?.textContent);
      await new Promise(resolve => setTimeout(resolve, 150));
      return {
        structure,
        executed: warningState.readerExecuted === true,
        unsafe: doc.querySelectorAll('script,style,img,iframe,svg,object,embed,a,[href],[src],[style],[onclick],[onerror],[data-remote]').length,
      };
    });
    expect(result).toEqual({structure: ['Original text', 'Bold text', 'First item'], executed: false, unsafe: 0});
    expect(requests).toEqual([]);
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some(k=>k.startsWith('otakuroom-last-read-v1:')))).toBe(true);
    expect(await purchases(page)).toBe(1);
  });
}
