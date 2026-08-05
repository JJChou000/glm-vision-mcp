import { describe, it, expect, beforeAll } from 'vitest';
import { fileService } from '../../src/core/file-service.js';
import { FileNotFoundError, ValidationError } from '../../src/types/index.js';
import { resolve } from 'node:path';
import * as fs from 'node:fs';

const fixture = resolve(process.cwd(), 'tests/fixtures/sample.png');
const unsupportedFixture = resolve(process.cwd(), 'tests/fixtures/sample.xyz');

beforeAll(() => {
  // 创建一个“存在但格式不支持”的文件，用于测试格式校验分支
  fs.writeFileSync(unsupportedFixture, Buffer.from('not-an-image'));
});

describe('FileService', () => {
  describe('isUrl', () => {
    it('识别 http/https 为 URL', () => {
      expect(fileService.isUrl('https://a.com/x.png')).toBe(true);
      expect(fileService.isUrl('http://a.com/x.png')).toBe(true);
    });
    it('非 URL 返回 false', () => {
      expect(fileService.isUrl('/local/x.png')).toBe(false);
      expect(fileService.isUrl('x.png')).toBe(false);
    });
  });

  describe('getImageMimeType', () => {
    it('支持 jpg/png/webp/gif/bmp/tiff', () => {
      expect(fileService.getImageMimeType('png')).toBe('image/png');
      expect(fileService.getImageMimeType('jpg')).toBe('image/jpeg');
      expect(fileService.getImageMimeType('webp')).toBe('image/webp');
      expect(fileService.getImageMimeType('gif')).toBe('image/gif');
      expect(fileService.getImageMimeType('bmp')).toBe('image/bmp');
      expect(fileService.getImageMimeType('tiff')).toBe('image/tiff');
    });
  });

  describe('getVideoMimeType', () => {
    it('支持 mp4/mov/m4v/avi/mkv/webm/flv', () => {
      expect(fileService.getVideoMimeType('mp4')).toBe('video/mp4');
      expect(fileService.getVideoMimeType('mov')).toBe('video/quicktime');
      expect(fileService.getVideoMimeType('mkv')).toBe('video/x-matroska');
    });
  });

  describe('validateImageSource', () => {
    it('URL 直接通过', async () => {
      await expect(fileService.validateImageSource('https://a.com/x.png', 5)).resolves.toBeUndefined();
    });
    it('本地不存在抛 FileNotFoundError', async () => {
      await expect(fileService.validateImageSource('/no/such.png', 5)).rejects.toBeInstanceOf(FileNotFoundError);
    });
    it('不支持的扩展名抛 ValidationError', async () => {
      await expect(fileService.validateImageSource(unsupportedFixture, 5)).rejects.toBeInstanceOf(ValidationError);
    });
    it('合法 fixture 通过', async () => {
      await expect(fileService.validateImageSource(fixture, 5)).resolves.toBeUndefined();
    });
  });

  describe('encodeImageToBase64', () => {
    it('URL 原样返回', async () => {
      const u = 'https://a.com/x.png';
      await expect(fileService.encodeImageToBase64(u)).resolves.toBe(u);
    });
    it('本地文件返回 data URL', async () => {
      const data = await fileService.encodeImageToBase64(fixture);
      expect(data).toMatch(/^data:image\/png;base64,/);
    });
  });
});
