<?php

declare(strict_types=1);

namespace App\Tests\Functional;

final class ErrorHandlingAndDocsTest extends ApiTestCase
{
    public function testUnknownApiRouteReturnsJsonNotFound(): void
    {
        $this->client->request('GET', '/api/unknown');

        self::assertError($this->client->getResponse(), 404, 'not_found');
    }

    public function testWrongMethodReturnsJsonWithAllowHeader(): void
    {
        $response = $this->send('PUT', '/api/todos', ['title' => 'x']);

        self::assertError($response, 405, 'method_not_allowed');
        self::assertSame(['code' => 'method_not_allowed', 'message' => 'Method not allowed.'], self::json($response));
        self::assertSame('GET, POST', $response->headers->get('Allow'));
    }

    public function testOpenApiDocumentIsServed(): void
    {
        $this->client->request('GET', '/api/openapi.yaml');
        $response = $this->client->getResponse();

        self::assertSame(200, $response->getStatusCode());
        self::assertSame('application/yaml; charset=utf-8', $response->headers->get('Content-Type'));
        $path = getenv('OPENAPI_PATH') ?: \dirname(__DIR__, 3).'/openapi.yaml';
        self::assertStringEqualsFile($path, $this->client->getInternalResponse()->getContent());
        self::assertStringStartsWith('openapi: 3.1.0', $this->client->getInternalResponse()->getContent());
    }

    public function testSwaggerUiIsServedWithAContentSecurityPolicy(): void
    {
        $this->client->request('GET', '/api/docs');
        $response = $this->client->getResponse();
        $html = $this->client->getInternalResponse()->getContent();

        self::assertSame(200, $response->getStatusCode());
        self::assertSame('text/html; charset=utf-8', $response->headers->get('Content-Type'));
        self::assertStringContainsString("default-src 'self'", (string) $response->headers->get('Content-Security-Policy'));
        self::assertStringContainsString("form-action 'self'", (string) $response->headers->get('Content-Security-Policy'));
        self::assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        self::assertStringContainsString('/api/docs/assets/swagger-ui-bundle.js', $html);
        self::assertStringContainsString('/api/docs/assets/docs-init.js', $html);
        self::assertStringNotContainsString('<script>', $html, 'no inline scripts');
    }

    public function testDocsAssetsAreWhitelisted(): void
    {
        $assets = [
            'swagger-ui.css' => 'text/css; charset=utf-8',
            'swagger-ui-bundle.js' => 'text/javascript; charset=utf-8',
            'docs-init.js' => 'text/javascript; charset=utf-8',
            'favicon-32x32.png' => 'image/png',
        ];
        foreach ($assets as $file => $type) {
            $this->client->request('GET', "/api/docs/assets/$file");
            self::assertSame(200, $this->client->getResponse()->getStatusCode(), $file);
            self::assertSame($type, $this->client->getResponse()->headers->get('Content-Type'), $file);
        }

        $this->client->request('GET', '/api/docs/assets/docs-init.js');
        $init = $this->client->getInternalResponse()->getContent();
        self::assertStringContainsString("url: '/api/openapi.yaml'", $init);
        self::assertStringContainsString('withCredentials: true', $init);
        self::assertStringContainsString("'X-CSRF-Token'", $init);

        foreach (['index.html', 'swagger-initializer.js', '..%2Fcomposer.json', 'oauth2-redirect.html'] as $file) {
            $this->client->request('GET', "/api/docs/assets/$file");
            self::assertSame(404, $this->client->getResponse()->getStatusCode(), $file);
        }
    }
}
