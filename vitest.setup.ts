import '@testing-library/jest-dom/vitest';

// Prevent jsdom navigation errors from anchor clicks in export tests
const originalClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
  if (this.href?.startsWith('blob:')) {
    return;
  }
  return originalClick.call(this);
};

// jsdom 31's URL.createObjectURL only accepts jsdom-internal Blobs and throws
// on Node's global Blob (used by html-to-image mocks); replace it with a mock.
// Some tests also reassign URL.createObjectURL/revokeObjectURL directly, so
// keep both properties writable.
let objectUrlCounter = 0;
Object.defineProperty(URL, 'createObjectURL', {
  value: () => `blob:jsdom-mock-${++objectUrlCounter}`,
  configurable: true,
  writable: true,
});
Object.defineProperty(URL, 'revokeObjectURL', {
  value: () => undefined,
  configurable: true,
  writable: true,
});

if (!Blob.prototype.text) {
  Object.defineProperty(Blob.prototype, 'text', {
    value: function text(this: Blob): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(this);
      });
    },
    writable: true,
    configurable: true,
  });
}
