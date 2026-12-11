# Build context: the repository root (see compose.yaml and /.dockerignore).
FROM composer:2 AS composer

FROM php:8.4-cli-alpine AS base
RUN apk add --no-cache libpq && apk add --no-cache --virtual .build-deps postgresql-dev \
    && docker-php-ext-install pdo_pgsql && apk del .build-deps
COPY --from=composer /usr/bin/composer /usr/bin/composer
RUN echo 'expose_php = Off' > "$PHP_INI_DIR/conf.d/zz-zentask.ini"
WORKDIR /app
ENV OPENAPI_PATH=/app/openapi.yaml

# Development and test image: includes PHPUnit and PHPStan.
FROM base AS test
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-interaction --prefer-dist
COPY backend/ ./
COPY openapi.yaml /app/openapi.yaml
ENV APP_ENV=test
CMD ["vendor/bin/phpunit"]

# Default (production-like) image.
FROM base AS prod
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-interaction --no-dev --prefer-dist
COPY backend/ ./
COPY openapi.yaml /app/openapi.yaml
EXPOSE 8080
CMD ["sh", "-c", "php migrate.php && exec php -S 0.0.0.0:8080 public/index.php"]
