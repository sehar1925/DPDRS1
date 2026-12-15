
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// -----------------------------------------
// UPLOAD DIRECTORY
// -----------------------------------------

const uploadDirectory = path.join(
  __dirname,
  '..',
  'uploads',
  'medical-reports'
);

// Create directory automatically if it does not exist
if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, { recursive: true });
}

// -----------------------------------------
// FILE STORAGE
// -----------------------------------------

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDirectory);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    const safeFileName =
      `medical-report-${Date.now()}-${Math.round(Math.random() * 1E9)}${extension}`;

    cb(null, safeFileName);
  },
});

// -----------------------------------------
// ALLOWED FILE TYPES
// PDF, JPG, JPEG, PNG
// -----------------------------------------

const allowedMimeTypes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

const allowedExtensions = [
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
];

// -----------------------------------------
// FILE VALIDATION
// -----------------------------------------

const fileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname).toLowerCase();

  const validMimeType = allowedMimeTypes.includes(file.mimetype);
  const validExtension = allowedExtensions.includes(extension);

  if (validMimeType && validExtension) {
    return cb(null, true);
  }

  cb(
    new Error('Only PDF, JPG, JPEG and PNG files are allowed.')
  );
};

// -----------------------------------------
// MULTER CONFIGURATION
// Maximum file size: 10 MB
// -----------------------------------------

const uploadMedicalReport = multer({
  storage,
  fileFilter,

  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
});

module.exports = uploadMedicalReport;
