<?php

declare(strict_types=1);

namespace App\Controller;

use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Serves the OpenAPI contract and a self-hosted Swagger UI on the API origin.
 */
final class DocsController
{
    private const string CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        ."object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

    /** Files served from the swagger-ui dist directory, with their content types. */
    private const array SWAGGER_ASSETS = [
        'swagger-ui.css' => 'text/css; charset=utf-8',
        'swagger-ui-bundle.js' => 'text/javascript; charset=utf-8',
        'favicon-32x32.png' => 'image/png',
        'favicon-16x16.png' => 'image/png',
    ];

    /** Files served from resources/docs. */
    private const array OWN_ASSETS = [
        'docs-init.js' => 'text/javascript; charset=utf-8',
    ];

    public function __construct(
        private readonly string $openApiPath,
        private readonly string $swaggerUiDir,
        private readonly string $docsDir,
    ) {
    }

    #[Route('/api/openapi.yaml', methods: ['GET'])]
    public function openApi(): Response
    {
        return $this->file($this->openApiPath, 'application/yaml; charset=utf-8');
    }

    #[Route('/api/docs', methods: ['GET'])]
    public function docs(): Response
    {
        $response = $this->file($this->docsDir.'/index.html', 'text/html; charset=utf-8');
        $response->headers->set('Content-Security-Policy', self::CSP);

        return $response;
    }

    #[Route('/api/docs/assets/{file}', methods: ['GET'])]
    public function asset(string $file): Response
    {
        if (isset(self::SWAGGER_ASSETS[$file])) {
            return $this->file($this->swaggerUiDir.'/'.$file, self::SWAGGER_ASSETS[$file]);
        }
        if (isset(self::OWN_ASSETS[$file])) {
            return $this->file($this->docsDir.'/'.$file, self::OWN_ASSETS[$file]);
        }

        throw new NotFoundHttpException();
    }

    private function file(string $path, string $contentType): Response
    {
        if (!is_file($path)) {
            throw new NotFoundHttpException();
        }

        $response = new BinaryFileResponse($path, headers: [
            'Content-Type' => $contentType,
            'Cache-Control' => 'no-cache',
        ], autoEtag: true, autoLastModified: true);

        return $response;
    }
}
