import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let s3 = null;
const bucket = () => {
  if (!process.env.STORAGE_BUCKET) throw new Error('STORAGE_BUCKET is not set');
  return process.env.STORAGE_BUCKET;
};

function client() {
  if (!s3) {
    const provider = (process.env.STORAGE_PROVIDER || 's3').toLowerCase();
    const endpoint = process.env.STORAGE_ENDPOINT || undefined;
    if (provider !== 's3' && !endpoint) throw new Error('STORAGE_ENDPOINT is required for non-AWS providers');
    if (!process.env.STORAGE_ACCESS_KEY || !process.env.STORAGE_SECRET_KEY) throw new Error('Storage credentials are not set');
    s3 = new S3Client({
      region: process.env.STORAGE_REGION || (provider === 's3' ? 'us-east-1' : 'auto'),
      endpoint,
      forcePathStyle: !!endpoint && provider !== 'r2',
      credentials: { accessKeyId: process.env.STORAGE_ACCESS_KEY, secretAccessKey: process.env.STORAGE_SECRET_KEY },
    });
  }
  return s3;
}

export const presignPut = (key, contentType) =>
  getSignedUrl(client(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }), { expiresIn: 900 });

export async function headObject(key) {
  try {
    const r = await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: r.ContentLength || 0 };
  } catch { return null; }
}

export async function getObjectBytes(key) {
  const r = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  return r.Body.transformToByteArray();
}

export const deleteObject = (key) => client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key })).catch(() => {});
export const storageConfigured = () => !!(process.env.STORAGE_BUCKET && process.env.STORAGE_ACCESS_KEY && process.env.STORAGE_SECRET_KEY);
