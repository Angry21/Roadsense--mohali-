import '@testing-library/jest-dom';

// Polyfill URL.createObjectURL / revokeObjectURL for jsdom if not provided
if (typeof window !== 'undefined') {
  if (!window.URL.createObjectURL) {
    let mockUrlCounter = 0;
    window.URL.createObjectURL = () => `blob:mock-url-${++mockUrlCounter}`;
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = () => {};
  }
}
