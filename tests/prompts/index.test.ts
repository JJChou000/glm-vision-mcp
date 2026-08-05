import { describe, it, expect } from 'vitest';
import {
  UI_TO_ARTIFACT_PROMPTS,
  TEXT_EXTRACTION_PROMPT,
  ERROR_DIAGNOSIS_PROMPT,
  DIAGRAM_UNDERSTANDING_PROMPT,
  DATA_VIZ_ANALYSIS_PROMPT,
  UI_DIFF_CHECK_PROMPT,
  GENERAL_IMAGE_ANALYSIS_PROMPT,
} from '../../src/prompts/index.js';

describe('prompts 移植完整性', () => {
  it('每个字符串 prompt 非空且含结构标记', () => {
    for (const p of [
      TEXT_EXTRACTION_PROMPT,
      ERROR_DIAGNOSIS_PROMPT,
      DIAGRAM_UNDERSTANDING_PROMPT,
      DATA_VIZ_ANALYSIS_PROMPT,
      UI_DIFF_CHECK_PROMPT,
      GENERAL_IMAGE_ANALYSIS_PROMPT,
    ]) {
      expect(typeof p).toBe('string');
      expect(p.length).toBeGreaterThan(200);
      expect(p).toContain('<task>');
      expect(p).toContain('<output_structure>');
    }
  });

  it('UI_TO_ARTIFACT_PROMPTS 含四个子类型', () => {
    for (const key of ['code', 'prompt', 'spec', 'description']) {
      expect(UI_TO_ARTIFACT_PROMPTS[key]).toBeTruthy();
      expect(UI_TO_ARTIFACT_PROMPTS[key].length).toBeGreaterThan(100);
    }
  });
});
