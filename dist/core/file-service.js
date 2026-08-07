import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import { FileNotFoundError, ValidationError } from '../types/index.js';
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff'];
const VIDEO_EXTS = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm', '.flv'];
export class FileService {
    static isUrl(source) {
        try {
            const u = new URL(source);
            return u.protocol === 'http:' || u.protocol === 'https:';
        }
        catch {
            return false;
        }
    }
    static getImageMimeType(ext) {
        const map = {
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            webp: 'image/webp',
            gif: 'image/gif',
            bmp: 'image/bmp',
            tiff: 'image/tiff',
        };
        return map[ext] || 'image/png';
    }
    static getVideoMimeType(ext) {
        const map = {
            mp4: 'video/mp4',
            mov: 'video/quicktime',
            m4v: 'video/x-m4v',
            avi: 'video/x-msvideo',
            mkv: 'video/x-matroska',
            webm: 'video/webm',
            flv: 'video/x-flv',
        };
        return map[ext] || 'video/mp4';
    }
    static async validateImageSource(imageSource, maxSizeMB) {
        if (this.isUrl(imageSource))
            return;
        if (!fs.existsSync(imageSource)) {
            throw new FileNotFoundError(imageSource);
        }
        const stats = fs.statSync(imageSource);
        const maxBytes = maxSizeMB * 1024 * 1024;
        if (stats.size > maxBytes) {
            throw new ValidationError(`图片过大: ${(stats.size / 1024 / 1024).toFixed(2)}MB，上限 ${maxSizeMB}MB。请压缩图片或调高 GLM_IMAGE_MAX_SIZE_MB`, { size: stats.size, limit: maxBytes }, 'image_source');
        }
        const ext = path.extname(imageSource).toLowerCase();
        if (!IMAGE_EXTS.includes(ext)) {
            throw new ValidationError(`不支持的图片格式: ${ext}，支持: ${IMAGE_EXTS.join(', ')}`, { ext }, 'image_source');
        }
    }
    static async validateVideoSource(videoSource, maxSizeMB) {
        if (this.isUrl(videoSource))
            return;
        if (!fs.existsSync(videoSource)) {
            throw new FileNotFoundError(videoSource);
        }
        const stats = fs.statSync(videoSource);
        const maxBytes = maxSizeMB * 1024 * 1024;
        if (stats.size > maxBytes) {
            throw new ValidationError(`视频过大: ${(stats.size / 1024 / 1024).toFixed(2)}MB，上限 ${maxSizeMB}MB。请压缩视频或调高 GLM_VIDEO_MAX_SIZE_MB`, { size: stats.size, limit: maxBytes }, 'video_source');
        }
        const ext = path.extname(videoSource).toLowerCase();
        if (!VIDEO_EXTS.includes(ext)) {
            throw new ValidationError(`不支持的视频格式: ${ext}，支持: ${VIDEO_EXTS.join(', ')}`, { ext }, 'video_source');
        }
    }
    static async encodeImageToBase64(imageSource) {
        if (this.isUrl(imageSource))
            return imageSource;
        const buf = fs.readFileSync(imageSource);
        const ext = path.extname(imageSource).toLowerCase().slice(1);
        return `data:${this.getImageMimeType(ext)};base64,${buf.toString('base64')}`;
    }
    static async encodeVideoToBase64(videoSource) {
        if (this.isUrl(videoSource))
            return videoSource;
        const buf = fs.readFileSync(videoSource);
        const ext = path.extname(videoSource).toLowerCase().slice(1);
        return `data:${this.getVideoMimeType(ext)};base64,${buf.toString('base64')}`;
    }
    /** 本地文件指纹：内容 hash + mtime + size，用于缓存失效 */
    static async fileFingerprint(filePath) {
        if (this.isUrl(filePath))
            return filePath;
        const buf = fs.readFileSync(filePath);
        const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
        const stat = fs.statSync(filePath);
        return `${hash}:${stat.mtimeMs}:${stat.size}`;
    }
}
export const fileService = FileService;
//# sourceMappingURL=file-service.js.map