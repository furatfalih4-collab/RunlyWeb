import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { post } from '../api';
export const isPicture = (file: File) =>
  file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
export function Thumbnail({ file }: { file: File }) {
  const [src, set] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? (
    <img src={src} alt="" style={{ width: 46, height: 46, objectFit: 'cover', borderRadius: 10 }} />
  ) : null;
}
export async function preparePicture(file: File) {
  if (file.size > 2_000_000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('Choose a PNG, JPG or WebP under 2 MB.');
  const img = await createImageBitmap(file);
  try {
    if (img.width > 8192 || img.height > 8192)
      throw Error('Choose an image up to 8192 pixels on each side.');
    const png =
      file.type === 'image/png'
        ? file
        : await new Promise<Blob>((resolve, reject) => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            canvas.getContext('2d')!.drawImage(img, 0, 0);
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(Error('Cannot read this image.'))),
              'image/png',
            );
          });
    if (png.size > 2_000_000)
      throw Error('This picture exceeds 2 MB as a PNG. Try a smaller image.');
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1]);
      r.onerror = () => reject(Error('Could not read picture.'));
      r.readAsDataURL(png);
    });
    return (project: string, chatId?: string) =>
      post('/projects/' + project + '/reference', { chatId, name: file.name, base64: data });
  } finally {
    img.close();
  }
}
export function Picture({ src, alt }: { src: string; alt: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className="image-open"
        aria-label={'Enlarge ' + alt}
        onClick={() => dialog.current?.showModal()}
      >
        <img src={src} loading="lazy" alt={alt} />
      </button>
      <dialog
        ref={dialog}
        className="picture-view"
        aria-label={alt}
        onClick={() => dialog.current?.close()}
      >
        <img src={src} alt={alt} />
        <button aria-label="Close picture">
          <X />
        </button>
      </dialog>
    </>
  );
}
