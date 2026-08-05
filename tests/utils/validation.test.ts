import { describe, it, expect } from 'vitest';
import { CommonSchemas, ToolSchemaBuilder } from '../../src/utils/validation.js';

describe('validation', () => {
  it('nonEmptyString 拒绝空串', () => {
    expect(() => CommonSchemas.nonEmptyString.parse('')).toThrow();
    expect(CommonSchemas.nonEmptyString.parse('x')).toBe('x');
  });

  it('url 校验合法 URL', () => {
    expect(() => CommonSchemas.url.parse('not-a-url')).toThrow();
    expect(CommonSchemas.url.parse('https://a.com/x.png')).toBe('https://a.com/x.png');
  });

  it('ToolSchemaBuilder 构造对象 schema 并校验', () => {
    const schema = new ToolSchemaBuilder()
      .required('image_source', CommonSchemas.nonEmptyString)
      .required('output_type', CommonSchemas.nonEmptyString)
      .build();
    expect(() => schema.parse({ image_source: '', output_type: 'code' })).toThrow();
    expect(schema.parse({ image_source: '/a.png', output_type: 'code' })).toEqual({
      image_source: '/a.png',
      output_type: 'code',
    });
  });
});
