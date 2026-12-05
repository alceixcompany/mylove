"use client";
import { getUploadSignature } from '../app/actions/upload';

const MAX_SIDE = 2400;
const MAX_BYTES_WITHOUT_RESIZE = 900 * 1024;

// Büyük telefon fotoğraflarını tarayıcıda küçültür (en uzun kenar 2400px, JPEG %85).
// Tarayıcının açamadığı formatlarda (ör. bazı HEIC dosyaları) orijinal dosya döner.
async function compressImage(file) {
    if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
    if (file.size <= MAX_BYTES_WITHOUT_RESIZE) return file;
    try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
        const w = Math.round(bitmap.width * scale);
        const h = Math.round(bitmap.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
        if (!keepAlpha) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(bitmap, 0, 0, w, h);
        bitmap.close?.();
        const type = keepAlpha ? 'image/webp' : 'image/jpeg';
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
        if (!blob || blob.size >= file.size) return file;
        const name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/webp' ? '.webp' : '.jpg');
        return new File([blob], name, { type });
    } catch {
        return file;
    }
}

// Dosyayı sunucuya uğramadan doğrudan Cloudinary'ye yükler ve güvenli URL'yi döner.
export async function uploadFileDirect(originalFile) {
    if (!originalFile) throw new Error('Dosya seçilmedi.');
    const file = await compressImage(originalFile);
    const sig = await getUploadSignature();
    if (!sig?.cloudName || !sig?.apiKey) throw new Error('Yükleme ayarları eksik. Lütfen daha sonra tekrar deneyin.');

    const body = new FormData();
    body.append('file', file);
    body.append('api_key', sig.apiKey);
    body.append('timestamp', String(sig.timestamp));
    body.append('signature', sig.signature);
    body.append('folder', sig.folder);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`, {
        method: 'POST',
        body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.secure_url) {
        const msg = data?.error?.message || '';
        if (/file size too large/i.test(msg)) {
            throw new Error('Dosya çok büyük. Lütfen daha küçük bir fotoğraf seçin.');
        }
        throw new Error(msg ? `Yükleme başarısız: ${msg}` : 'Yükleme başarısız. Lütfen tekrar deneyin.');
    }
    return data.secure_url;
}
