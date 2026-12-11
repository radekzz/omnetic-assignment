import {readFileSync} from 'node:fs';
import path from 'node:path';
import {expect, type APIResponse} from '@playwright/test';
import Ajv2020, {type ValidateFunction} from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import {parse} from 'yaml';

/**
 * Validates real HTTP responses against openapi.yaml, the single source of truth for the API.
 *
 * Ref resolution: the whole OpenAPI document is registered in Ajv under DOCUMENT_ID. Every
 * schema is compiled as `{$ref: DOCUMENT_ID + '#' + <JSON pointer into the document>}`, so the
 * document-relative refs inside it (`#/components/schemas/X`) resolve against the same document.
 * Non-schema OpenAPI objects (`#/components/responses/*`, `#/components/headers/*`) are not JSON
 * Schema, so `deref` follows their `$ref` chain manually and keeps the pointer of the target,
 * which is then used to compile the nested schema.
 */

export const DOCUMENT_ID = 'https://zentask.test/openapi.yaml';
const SPEC_PATH = path.resolve(__dirname, '../../openapi.yaml');
const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const;
const JSON_MEDIA_TYPE = 'application/json';

type Json = null | boolean | number | string | Json[] | {[key: string]: Json};
type JsonObject = {[key: string]: Json};

export interface Operation {
  operationId: string;
  method: string;
  path: string;
  pointer: string;
  node: JsonObject;
}

const document = parse(readFileSync(SPEC_PATH, 'utf8')) as JsonObject;

const ajv = new Ajv2020({strict: true, allErrors: true});
addFormats(ajv);
// OpenAPI 3.1 additions to JSON Schema and string formats used only as documentation hints.
ajv.addFormat('password', true);
ajv.addKeyword('example');
// Top-level OpenAPI keywords. They are opaque to Ajv; only the schemas below them are compiled.
ajv.addVocabulary([
  'openapi',
  'info',
  'jsonSchemaDialect',
  'servers',
  'paths',
  'webhooks',
  'components',
  'security',
  'tags',
  'externalDocs',
]);
ajv.addSchema(document, DOCUMENT_ID);

const escapePointer = (segment: string) => segment.replace(/~/g, '~0').replace(/\//g, '~1');

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function atPointer(pointer: string): Json | undefined {
  if (!pointer.startsWith('#')) throw new Error(`Only local refs are supported: ${pointer}`);
  let node: Json | undefined = document;
  for (const raw of pointer.slice(1).split('/').slice(1)) {
    const segment = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    node = isObject(node) ? node[segment] : Array.isArray(node) ? node[Number(segment)] : undefined;
  }
  return node;
}

/** Follows `$ref` chains of non-schema objects (responses, headers). */
function deref(pointer: string): {pointer: string; node: JsonObject} {
  const seen = new Set<string>();
  let current = pointer;
  for (;;) {
    if (seen.has(current)) throw new Error(`Circular $ref at ${current}`);
    seen.add(current);
    const node = atPointer(current);
    if (!isObject(node)) throw new Error(`Unresolvable $ref ${current}`);
    if (typeof node.$ref !== 'string') return {pointer: current, node};
    current = node.$ref;
  }
}

const validators = new Map<string, ValidateFunction>();
function validatorAt(pointer: string): ValidateFunction {
  let validate = validators.get(pointer);
  if (!validate) {
    validate = ajv.compile({$ref: `${DOCUMENT_ID}${pointer}`});
    validators.set(pointer, validate);
  }
  return validate;
}

function describeErrors(validate: ValidateFunction) {
  return ajv.errorsText(validate.errors, {separator: '\n  ', dataVar: 'body'});
}

export const operations: Operation[] = [];
for (const [route, item] of Object.entries(document.paths as JsonObject)) {
  if (!isObject(item)) continue;
  for (const method of METHODS) {
    const node = item[method];
    if (!isObject(node) || typeof node.operationId !== 'string') continue;
    const pointer = `#/paths/${escapePointer(route)}/${method}`;
    operations.push({operationId: node.operationId, method, path: route, pointer, node});
  }
}

export function getOperation(operationId: string): Operation {
  const operation = operations.find((candidate) => candidate.operationId === operationId);
  if (!operation) throw new Error(`Operation ${operationId} is not documented in openapi.yaml`);
  return operation;
}

/** Every documented (operationId, status) pair. */
export function documentedPairs(): {operationId: string; status: string}[] {
  return operations.flatMap(({operationId, node}) =>
    Object.keys(node.responses as JsonObject).map((status) => ({operationId, status}))
  );
}

const coverage = new Set<string>();
export const coverageKey = (operationId: string, status: string | number) =>
  `${operationId} ${status}`;
export const isCovered = (operationId: string, status: string) =>
  coverage.has(coverageKey(operationId, status));

/** Validates a request payload against the documented JSON request body schema. */
export function expectValidRequest<T>(operationId: string, body: T): T {
  const operation = getOperation(operationId);
  if (!isObject(operation.node.requestBody)) {
    throw new Error(`${operationId} documents no request body`);
  }
  const requestBody = deref(`${operation.pointer}/requestBody`);
  const content = requestBody.node.content;
  if (!isObject(content) || !isObject(content[JSON_MEDIA_TYPE])) {
    throw new Error(`${operationId} documents no ${JSON_MEDIA_TYPE} request body`);
  }
  const validate = validatorAt(
    `${requestBody.pointer}/content/${escapePointer(JSON_MEDIA_TYPE)}/schema`
  );
  expect(
    validate(body),
    `${operationId} request body violates the documented schema:\n  ${describeErrors(validate)}`
  ).toBe(true);
  return body;
}

/**
 * Validates a header value. Header values are strings on the wire, so integer schemas require a
 * plain decimal representation and are validated as numbers.
 */
function validateHeader(pointer: string, schema: JsonObject, raw: string) {
  let value: unknown = raw;
  if (schema.type === 'integer') {
    expect(raw, `header at ${pointer} must be a decimal integer`).toMatch(/^-?\d+$/);
    value = Number(raw);
  }
  const validate = validatorAt(`${pointer}/schema`);
  expect(validate(value), `header ${pointer} = "${raw}":\n  ${describeErrors(validate)}`).toBe(
    true
  );
  return value;
}

export interface ContractExpectation {
  status?: number;
  /** Expected `code` of an error body. */
  code?: string;
}

/**
 * Asserts that the response is documented for the operation and matches the documented
 * Content-Type, body schema, and headers. Records the (operationId, status) pair for coverage.
 * Returns the parsed JSON body (undefined for responses without content).
 */
export async function expectContract(
  operationId: string,
  response: APIResponse,
  expected: ContractExpectation = {}
): Promise<any> {
  const operation = getOperation(operationId);
  const status = String(response.status());
  const bodyText = (await response.body()).toString('utf8');
  const context = `${operationId} ${operation.method.toUpperCase()} ${response.url()} -> ${status} ${bodyText.slice(0, 300)}`;

  if (expected.status !== undefined) expect(response.status(), context).toBe(expected.status);
  const responses = operation.node.responses as JsonObject;
  expect(Object.keys(responses), `${context}\nstatus ${status} is not documented`).toContain(
    status
  );

  const documented = deref(`${operation.pointer}/responses/${status}`);
  const headers = response.headers();

  const documentedHeaders = isObject(documented.node.headers) ? documented.node.headers : {};
  for (const name of Object.keys(documentedHeaders)) {
    const header = deref(`${documented.pointer}/headers/${escapePointer(name)}`);
    const raw = headers[name.toLowerCase()];
    // Stricter than the OpenAPI default (`required: false`): every documented header is
    // treated as always present, as the descriptions promise.
    expect(raw, `${context}\ndocumented header ${name} is missing`).toBeDefined();
    validateHeader(header.pointer, header.node.schema as JsonObject, raw);
  }

  const content = isObject(documented.node.content) ? documented.node.content : undefined;
  if (!content) {
    expect(bodyText, `${context}\nresponse ${status} documents no body`).toBe('');
    coverage.add(coverageKey(operationId, status));
    return undefined;
  }
  expect(Object.keys(content), `${context}\nonly JSON responses are supported`).toEqual([
    JSON_MEDIA_TYPE,
  ]);
  const contentType = headers['content-type'] ?? '';
  expect(contentType.split(';')[0].trim().toLowerCase(), `${context}\nContent-Type`).toBe(
    JSON_MEDIA_TYPE
  );

  let body: unknown;
  try {
    body = JSON.parse(bodyText);
  } catch {
    throw new Error(`${context}\nbody is not valid JSON`);
  }
  const mediaPointer = `${documented.pointer}/content/${escapePointer(JSON_MEDIA_TYPE)}`;
  const validate = validatorAt(`${mediaPointer}/schema`);
  expect(
    validate(body),
    `${context}\nbody violates the schema:\n  ${describeErrors(validate)}`
  ).toBe(true);

  // Error responses document exactly one error code in their example; the body must carry it.
  const example = (content[JSON_MEDIA_TYPE] as JsonObject).example;
  if (isObject(example) && typeof example.code === 'string') {
    expect((body as JsonObject).code, `${context}\ndocumented error code`).toBe(example.code);
  }
  if (expected.code !== undefined) {
    expect((body as JsonObject).code, `${context}\nerror code`).toBe(expected.code);
  }
  // Recorded only once every check passed, so a failed validation never counts as coverage.
  coverage.add(coverageKey(operationId, status));
  return body;
}

/** Validates a body against a named component schema without recording coverage. */
export function validateComponent(name: string, value: unknown) {
  const validate = validatorAt(`#/components/schemas/${escapePointer(name)}`);
  const valid = validate(value);
  return {valid, errors: valid ? '' : describeErrors(validate)};
}
