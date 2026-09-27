import { supabase } from '@/lib/supabase';
import { USE_MOCK_DATA } from '@/lib/config';

const BUCKET = 'service-media';
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const BARBER_ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const BARBER_SIZE = 400;

export class UploadError extends Error {}

let cachedShopId: string | null = null;

async function resolveShopId(): Promise<string | null> {
  if (cachedShopId) return cachedShopId;
  const { data, error } = await supabase.rpc('get_my_barbershop');
  if (error || !data || data.length === 0) return null;
  cachedShopId = data[0].id as string;
  return cachedShopId;
}

async function uploadFile(
  file: File,
  folder: string,
): Promise<string> {
  if (USE_MOCK_DATA) {
    throw new UploadError('Upload indisponível no modo demonstração.');
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new UploadError('Formato não suportado. Envie JPG, PNG ou WebP.');
  }
  if (file.size > MAX_BYTES) {
    throw new UploadError('Imagem muito grande. O limite é 5 MB.');
  }

  const shopId = await resolveShopId();
  if (!shopId) {
    throw new UploadError('Crie sua barbearia antes de enviar imagens.');
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${shopId}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });
  if (error) {
    throw new UploadError(`Falha no envio da imagem: ${error.message}`);
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadServiceCover(file: File): Promise<string> {
  return uploadFile(file, 'services');
}

export async function uploadBarberPhoto(file: File): Promise<string> {
  return uploadFile(file, 'barbers');
}

export async function uploadShopImage(file: File, kind: 'logo' | 'banner'): Promise<string> {
  return uploadFile(file, kind);
}

export async function deleteStorageAsset(url: string): Promise<void> {
  if (!url.includes(BUCKET)) return;
  const path = url.split(`${BUCKET}/`)[1];
  if (!path) return;
  await supabase.storage.from(BUCKET).remove([path]);
}

export async function deleteServiceCover(url: string): Promise<void> {
  return deleteStorageAsset(url);
}

export async function resizeAndUploadBarberPhoto(file: File): Promise<string> {
  if (USE_MOCK_DATA) {
    throw new UploadError('Upload indisponível no modo demonstração.');
  }
  if (!BARBER_ALLOWED_TYPES.includes(file.type)) {
    throw new UploadError('Formato não suportado. Envie apenas JPG ou PNG.');
  }
  if (file.size > MAX_BYTES) {
    throw new UploadError('Imagem muito grande. O limite é 5 MB.');
  }

  const resizedBlob = await resizeImageToSquare(file, BARBER_SIZE);
  const resizedFile = new File([resizedBlob], file.name.replace(/\.[^.]+$/, '.jpg'), {
    type: 'image/jpeg',
  });

  return uploadFile(resizedFile, 'barbers');
}

function resizeImageToSquare(file: File, size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new UploadError('Não foi possível processar a imagem.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new UploadError('Não foi possível processar a imagem.'));
          },
          'image/jpeg',
          0.85,
        );
      };
      img.onerror = () => reject(new UploadError('Não foi possível carregar a imagem.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new UploadError('Não foi possível ler o arquivo.'));
    reader.readAsDataURL(file);
  });
}
