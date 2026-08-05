import { z } from 'zod';

export const CommonSchemas = {
  nonEmptyString: z.string().min(1, '字符串不能为空'),
  positiveInteger: z.number().int().positive('必须为正整数'),
  nonNegativeInteger: z.number().int().min(0, '必须为非负整数'),
  url: z.string().url('必须是合法 URL'),
  filePath: z.string().min(1).refine((p) => !p.includes('..'), '路径不能包含 ".."'),
};

export class ToolSchemaBuilder {
  private schema: Record<string, z.ZodTypeAny> = {};

  required(name: string, schema: z.ZodTypeAny): this {
    this.schema[name] = schema;
    return this;
  }

  optional(name: string, schema: z.ZodTypeAny): this {
    this.schema[name] = schema.optional();
    return this;
  }

  build(): z.ZodObject<Record<string, z.ZodTypeAny>> {
    return z.object(this.schema);
  }
}
