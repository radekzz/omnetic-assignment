// Swagger UI for the Zentask API. Try-it-out requests reuse the session cookie; state-changing
// requests fetch the session's CSRF token and send it unless the user already supplied one.
(function () {
  'use strict';

  function hasHeader(headers, name) {
    return Object.keys(headers).some((key) => key.toLowerCase() === name && headers[key]);
  }

  window.ui = SwaggerUIBundle({
    url: '/api/openapi.yaml',
    dom_id: '#swagger-ui',
    deepLinking: true,
    withCredentials: true,
    validatorUrl: null,
    requestInterceptor(request) {
      const method = (request.method || 'GET').toUpperCase();
      request.headers = request.headers || {};
      if (method === 'GET' || method === 'HEAD' || hasHeader(request.headers, 'x-csrf-token')) {
        return request;
      }

      return fetch('/api/auth/csrf', {credentials: 'same-origin'})
        .then((response) => (response.ok ? response.json() : null))
        .then((body) => {
          if (body && typeof body.token === 'string') {
            request.headers['X-CSRF-Token'] = body.token;
          }
          return request;
        });
    },
  });
})();
