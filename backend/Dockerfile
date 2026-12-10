FROM composer:2 AS composer
FROM php:8.4-cli-alpine
RUN apk add --no-cache libpq && apk add --no-cache --virtual .build-deps postgresql-dev \
    && docker-php-ext-install pdo_pgsql && apk del .build-deps
COPY --from=composer /usr/bin/composer /usr/bin/composer
WORKDIR /app
COPY composer.* ./
RUN composer install --no-interaction --no-dev --prefer-dist
COPY . .
EXPOSE 8080
CMD ["sh", "-c", "php migrate.php && exec php -S 0.0.0.0:8080 public/index.php"]
