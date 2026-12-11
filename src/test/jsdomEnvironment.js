const JSDOMEnvironment = require('jest-environment-jsdom').default;

/**
 * jsdom plus Node's WHATWG fetch stack. RTK Query's fetchBaseQuery builds `new Request(...)` with an
 * AbortSignal; jsdom's AbortSignal is not accepted by Node's (undici) Request, so fetch, Request,
 * Response, Headers and AbortController/AbortSignal must all come from Node together. jsdom keeps
 * its DOM-bound globals (e.g. FormData, which must read <form> elements).
 */
class FetchJSDOMEnvironment extends JSDOMEnvironment {
  constructor(...args) {
    super(...args);
    // Resolve packages with Node conditions instead of jsdom's default "browser" ESM builds.
    this.customExportConditions = ['node', 'require', 'default'];
    Object.assign(this.global, {
      fetch,
      Request,
      Response,
      Headers,
      AbortController,
      AbortSignal,
      ReadableStream,
      TextEncoder,
      TextDecoder,
      structuredClone,
    });
  }
}

module.exports = FetchJSDOMEnvironment;
