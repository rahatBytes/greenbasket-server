import { v2 as cloudinary } from 'cloudinary';
import config from './index.js';

cloudinary.config({
  cloud_name: config.cloudinaryCloudName,
  api_key: config.cloudinaryApiKey,
  api_secret: config.cloudinaryApiSecret,
  secure: true,
});

export function isCloudinaryConfigured(): boolean {
  return Boolean(config.cloudinaryCloudName && config.cloudinaryApiKey && config.cloudinaryApiSecret);
}

export function uploadImageBuffer(
  buffer: Buffer,
  folder = 'greenbasket/products'
): Promise<{ url: string; publicId: string }> {
  if (!isCloudinaryConfigured()) {
    return Promise.reject(new Error('Cloudinary is not configured'));
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Cloudinary upload failed'));
          return;
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

export default cloudinary;
