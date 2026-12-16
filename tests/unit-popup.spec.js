// @ts-check
const { test, expect } = require('@playwright/test');

// Elementor Pro announces an opened popup with a native event on window only (its event on document is a
// jQuery one, which addEventListener never hears). These tests send the same event Elementor sends.
const UNIT_ID = '4321';

async function openUnitPopup(page, { popupId, withLiveSnippet = false } = {}) {
  const requests = [];
  await page.route('**/admin-ajax.php', async (route) => {
    const body = route.request().postData() || '';
    if (!body.includes('unit_popup_render')) return route.continue();
    requests.push(body);
    await route.fulfill({ json: { success: true, data: { html: '<h2>Fixture Unit</h2>' } } });
  });

  await page.goto('/');
  await page.evaluate(({ unitId, popupId, withLiveSnippet }) => {
    if (withLiveSnippet) {
      // The temporary fix on the live site, which stays on until this version is installed.
      window.addEventListener('elementor/popup/show', (e) => {
        document.dispatchEvent(new CustomEvent('elementor/popup/show', { detail: /** @type {CustomEvent} */ (e).detail }));
      });
    }
    document.body.insertAdjacentHTML('beforeend',
      `<div class="e-loop-item post-${unitId}"><a id="unit-link" href="#elementor-action%3Aaction%3Dpopup%3Aopen">Unit</a></div><div id="unit-popup-render"></div>`);
    document.getElementById('unit-link').click();
    const id = popupId || window['slEsfUnitPopup'].popupId;
    window.dispatchEvent(new CustomEvent('elementor/popup/show', { detail: { id: Number(id), instance: {} } }));
  }, { unitId: UNIT_ID, popupId, withLiveSnippet });

  return requests;
}

test.describe('Unit popup', () => {
  test('shows the clicked unit when Elementor opens the popup', async ({ page }) => {
    const requests = await openUnitPopup(page);
    await expect(page.locator('#unit-popup-render')).toContainText('Fixture Unit');
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain(UNIT_ID);
  });

  test('asks for the unit only once while the temporary snippet is still on', async ({ page }) => {
    const requests = await openUnitPopup(page, { withLiveSnippet: true });
    await expect(page.locator('#unit-popup-render')).toContainText('Fixture Unit');
    await page.waitForTimeout(500);
    expect(requests).toHaveLength(1);
  });

  test('leaves other popups alone', async ({ page }) => {
    const requests = await openUnitPopup(page, { popupId: '99999' });
    await page.waitForTimeout(500);
    expect(requests).toHaveLength(0);
    await expect(page.locator('#unit-popup-render')).toBeEmpty();
  });
});
