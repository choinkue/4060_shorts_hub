// 이 저장소의 스키마에 필요한 JSON Schema 부분집합만 구현한 검증기 (의존성 없음).

const ANNOTATIONS = new Set(['$schema', '$defs', 'title', 'description']);
const SUPPORTED = new Set([
  '$ref', 'type', 'required', 'properties', 'additionalProperties', 'items',
  'oneOf', 'pattern', 'minLength', 'minItems', 'minimum', 'maximum',
]);

function typeMatches(value, type) {
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'integer') return Number.isInteger(value);
  return typeof value === type;
}

export function validateSchema(value, schema, root = schema, path = '$') {
  const errors = [];
  const fail = (message) => errors.push(`${path}: ${message}`);

  for (const key of Object.keys(schema)) {
    if (!SUPPORTED.has(key) && !ANNOTATIONS.has(key)) {
      throw new Error(`지원하지 않는 스키마 키워드: ${key}`);
    }
  }

  if (schema.$ref) {
    const target = schema.$ref.replace(/^#\//, '').split('/').reduce((node, part) => node?.[part], root);
    if (!target) throw new Error(`$ref 대상이 없음: ${schema.$ref}`);
    errors.push(...validateSchema(value, target, root, path));
  }

  if (schema.type && !typeMatches(value, schema.type)) {
    fail(`타입이 ${schema.type} 이어야 함`);
    return errors;
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) fail('빈 문자열');
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) fail(`형식 오류 (${schema.pattern}): "${value}"`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) fail(`${schema.minimum} 이상이어야 함`);
    if (schema.maximum !== undefined && value > schema.maximum) fail(`${schema.maximum} 이하여야 함`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) fail(`항목이 ${schema.minItems}개 이상이어야 함`);
    if (schema.items) {
      value.forEach((item, i) => errors.push(...validateSchema(item, schema.items, root, `${path}[${i}]`)));
    }
  }
  if (typeMatches(value, 'object')) {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) fail(`필수 필드 누락: ${key}`);
    }
    for (const [key, child] of Object.entries(value)) {
      if (schema.properties && Object.hasOwn(schema.properties, key)) {
        errors.push(...validateSchema(child, schema.properties[key], root, `${path}.${key}`));
      } else if (schema.additionalProperties === false) {
        fail(`정의되지 않은 필드: ${key}`);
      }
    }
  }
  if (schema.oneOf) {
    const matched = schema.oneOf.filter((sub) => validateSchema(value, sub, root, path).length === 0);
    if (matched.length !== 1) {
      const options = schema.oneOf.map((sub) => (sub.required ?? []).join('+')).join(' / ');
      fail(`다음 중 정확히 하나가 필요함: ${options}`);
    }
  }
  return errors;
}
