/* Photo compression: longest side ≤ max px, JPEG, EXIF orientation applied. A photo that is already small enough
   and a JPEG is kept as it is, so nothing gets bigger. */
function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file can't be read as an image.")); };
    img.src = url;
  });
}
export async function compress(file, max = 1600, quality = 0.82) {
  let src = null;
  if ('createImageBitmap' in self) { try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { src = null; } }
  if (!src) src = await decode(file);
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
  if (!w0 || !h0) throw new Error("This file can't be read as an image.");
  const s = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(src, 0, 0, w, h);
  if (src.close) src.close();
  const blob = await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not encode the photo.'))), 'image/jpeg', quality));
  if (s === 1 && file.type === 'image/jpeg' && file.size <= blob.size) return { blob: file.slice(0, file.size, 'image/jpeg'), w, h };
  return { blob, w, h };
}
