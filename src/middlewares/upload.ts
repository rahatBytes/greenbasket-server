import multer from 'multer';
import ApiError from '../utils/ApiError.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(ApiError.badRequest('Only image files are allowed', 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

export const uploadSingleImage = upload.single('image');

export default upload;
