
const mongoose = require('mongoose');
const fs = require('fs/promises');
const path = require('path');

const MedicalRecord = require('../models/MedicalRecord');
const logActivity = require('../utils/logActivity');

// ==========================================
// HELPER 1: CHECK PATIENT AUTHENTICATION
// ==========================================

const isPatient = (req, res) => {
  if (!req.user || req.user.role !== 'patient') {
    res.status(403).json({
      success: false,
      message: 'Only patients can manage their medical records.',
    });

    return false;
  }

  return true;
};

// ==========================================
// HELPER 2: VALIDATE RECORD ID
// ==========================================

const isValidRecordId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

// ==========================================
// HELPER 3: PARSE REQUEST DATA
// Supports JSON and FormData
// ==========================================

const getRequestData = (req) => {
  if (typeof req.body?.recordData === 'string') {
    return JSON.parse(req.body.recordData);
  }

  return req.body || {};
};

// ==========================================
// HELPER 4: REMOVE UPLOADED FILE
// ==========================================

const removeUploadedFile = async (filePath) => {
  if (!filePath) return;

  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('File Removal Error:', error);
    }
  }
};

// ==========================================
// HELPER 5: GET LOCAL REPORT FILE PATH
// Only allows files inside medical-reports
// ==========================================

const getLocalReportPath = (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== 'string') {
    return null;
  }

  try {
    const parsedUrl = new URL(fileUrl);

    const uploadPrefix = '/uploads/medical-reports/';

    if (!parsedUrl.pathname.startsWith(uploadPrefix)) {
      return null;
    }

    const fileName = path.basename(parsedUrl.pathname);

    if (!fileName || fileName === '.' || fileName === '..') {
      return null;
    }

    return path.join(
      __dirname,
      '..',
      'uploads',
      'medical-reports',
      fileName
    );
  } catch (error) {
    return null;
  }
};

// ==========================================
// HELPER 6: REMOVE OLD REPORT FILE
// ==========================================

const removeOldReportFile = async (fileUrl) => {
  const oldFilePath = getLocalReportPath(fileUrl);

  if (oldFilePath) {
    await removeUploadedFile(oldFilePath);
  }
};

// ==========================================
// HELPER 7: CREATE REPORT INFORMATION
// ==========================================

const getUploadedReportData = (req) => {
  if (!req.file) return undefined;

  return {
    fileName: req.file.originalname,
    fileUrl: `${req.protocol}://${req.get('host')}/uploads/medical-reports/${req.file.filename}`,
  };
};

// ==========================================
// 1. ADD MEDICAL RECORD
// POST /api/medical-records
// ==========================================

const addMedicalRecord = async (req, res) => {
  try {
    if (!isPatient(req, res)) {
      await removeUploadedFile(req.file?.path);
      return;
    }

    const data = getRequestData(req);

    const {
      recordType,
      title,
      description,
      bloodGroup,
      weightKg,
      heightCm,
      vitals,
      healthProfile,
      medication,
      report,
      recordDate,
    } = data;

    // Validate required fields
    if (
      !recordType ||
      !title ||
      !String(title).trim()
    ) {
      await removeUploadedFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Record type and title are required.',
      });
    }

    // Validate uploaded file category
    if (req.file && recordType !== 'report') {
      await removeUploadedFile(req.file.path);

      return res.status(400).json({
        success: false,
        message: 'Files can only be uploaded for report records.',
      });
    }

    const reportData = req.file
      ? getUploadedReportData(req)
      : report;

    // Create medical record
    const medicalRecord = await MedicalRecord.create({
      patient: req.user._id,
      recordType,
      title: String(title).trim(),
      description,
      bloodGroup,
      weightKg,
      heightCm,
      vitals,
      healthProfile,
      medication,
      report: reportData,
      recordDate,
    });
        await logActivity(
      req.user._id,
      `added_medical_record: ${medicalRecord._id}`,
      'Medical Records'
    );

    return res.status(201).json({
      success: true,
      message: 'Medical record added successfully.',
      record: medicalRecord,
    });

  } catch (error) {
    console.error('Add Medical Record Error:', error);

    await removeUploadedFile(req.file?.path);

    if (
      error.name === 'ValidationError' ||
      error.name === 'CastError' ||
      error instanceof SyntaxError
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to add medical record.',
    });
  }
};

// ==========================================
// 2. GET ALL LOGGED-IN PATIENT RECORDS
// GET /api/medical-records
// ==========================================

const getMyMedicalRecords = async (req, res) => {
  try {
    if (!isPatient(req, res)) return;

    const records = await MedicalRecord.find({
      patient: req.user._id,
    }).sort({
      recordDate: -1,
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      message: 'Medical records fetched successfully.',
      totalRecords: records.length,
      records,
    });

  } catch (error) {
    console.error('Get Medical Records Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch medical records.',
    });
  }
};

// ==========================================
// 3. GET ONE MEDICAL RECORD BY ID
// GET /api/medical-records/:id
// ==========================================

const getMedicalRecordById = async (req, res) => {
  try {
    if (!isPatient(req, res)) return;

    const recordId = req.params.id;

    if (!isValidRecordId(recordId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid medical record ID.',
      });
    }

    const record = await MedicalRecord.findOne({
      _id: recordId,
      patient: req.user._id,
    });

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Medical record not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Medical record fetched successfully.',
      record,
    });

  } catch (error) {
    console.error('Get Medical Record Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to fetch medical record.',
    });
  }
};

// ==========================================
// 4. UPDATE MEDICAL RECORD
// PUT /api/medical-records/:id
// ==========================================

const updateMedicalRecord = async (req, res) => {
  let newUploadedFilePath = null;

  try {
    if (!isPatient(req, res)) {
      await removeUploadedFile(req.file?.path);
      return;
    }

    const recordId = req.params.id;

    if (!isValidRecordId(recordId)) {
      await removeUploadedFile(req.file?.path);

      return res.status(400).json({
        success: false,
        message: 'Invalid medical record ID.',
      });
    }

    newUploadedFilePath = req.file?.path || null;

    // Find record owned by logged-in patient
    const existingRecord = await MedicalRecord.findOne({
      _id: recordId,
      patient: req.user._id,
    });

    if (!existingRecord) {
      await removeUploadedFile(newUploadedFilePath);

      return res.status(404).json({
        success: false,
        message: 'Medical record not found.',
      });
    }

    const data = getRequestData(req);

    // Only these fields can be updated
    const allowedFields = [
      'recordType',
      'title',
      'description',
      'bloodGroup',
      'weightKg',
      'heightCm',
      'vitals',
      'healthProfile',
      'medication',
      'report',
      'recordDate',
    ];

    const updateData = {};

    allowedFields.forEach((field) => {
      if (
        data[field] !== undefined &&
        field !== 'report'
      ) {
        updateData[field] = data[field];
      }
    });

    // Validate title
    if (updateData.title !== undefined) {
      if (
        typeof updateData.title !== 'string' ||
        !updateData.title.trim()
      ) {
        await removeUploadedFile(newUploadedFilePath);

        return res.status(400).json({
          success: false,
          message: 'Record title cannot be empty.',
        });
      }

      updateData.title = updateData.title.trim();
    }

    // Validate report upload category
    if (
      req.file &&
      (updateData.recordType || existingRecord.recordType) !== 'report'
    ) {
      await removeUploadedFile(newUploadedFilePath);

      return res.status(400).json({
        success: false,
        message: 'Files can only be uploaded for report records.',
      });
    }

    // Replace report only if a new file is uploaded.
    // Otherwise, preserve existing report information.
    if (req.file) {
      updateData.report = getUploadedReportData(req);
    }

    if (Object.keys(updateData).length === 0) {
      await removeUploadedFile(newUploadedFilePath);

      return res.status(400).json({
        success: false,
        message: 'Please provide information to update.',
      });
    }

    const oldReportUrl = existingRecord.report?.fileUrl;

    // Update database record
    const updatedRecord = await MedicalRecord.findOneAndUpdate(
      {
        _id: recordId,
        patient: req.user._id,
      },
      {
        $set: updateData,
      },
      {
        returnDocument: 'after',
        runValidators: true,
      }
    );

    if (!updatedRecord) {
      await removeUploadedFile(newUploadedFilePath);

      return res.status(404).json({
        success: false,
        message: 'Medical record not found.',
      });
    }
        await logActivity(
      req.user._id,
      `updated_medical_record: ${updatedRecord._id}`,
      'Medical Records'
    );

    // Delete old report only after successful update
    if (req.file && oldReportUrl) {
      await removeOldReportFile(oldReportUrl);
    }

    return res.status(200).json({
      success: true,
      message: 'Medical record updated successfully.',
      record: updatedRecord,
    });

  } catch (error) {
    console.error('Update Medical Record Error:', error);

    await removeUploadedFile(
      newUploadedFilePath || req.file?.path
    );

    if (
      error.name === 'ValidationError' ||
      error.name === 'CastError' ||
      error instanceof SyntaxError
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Unable to update medical record.',
    });
  }
};

// ==========================================
// 5. DELETE MEDICAL RECORD
// DELETE /api/medical-records/:id
// ==========================================

const deleteMedicalRecord = async (req, res) => {
  try {
    // Check patient authentication
    if (!isPatient(req, res)) return;

    const recordId = req.params.id;

    // Validate MongoDB ID
    if (!isValidRecordId(recordId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid medical record ID.',
      });
    }

    // Find record belonging to logged-in patient
    const record = await MedicalRecord.findOne({
      _id: recordId,
      patient: req.user._id,
    });

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Medical record not found or you are not authorized to delete it.',
      });
    }

    // Save report URL before deleting database record
    const reportFileUrl = record.report?.fileUrl || null;

    // Delete only the patient's record
    const deleteResult = await MedicalRecord.deleteOne({
      _id: recordId,
      patient: req.user._id,
    });

    if (deleteResult.deletedCount !== 1) {
      return res.status(404).json({
        success: false,
        message: 'Medical record could not be deleted.',
      });
    }
        await logActivity(
      req.user._id,
      `deleted_medical_record: ${recordId}`,
      'Medical Records'
    );

    // Remove associated uploaded report
    if (reportFileUrl) {
      await removeOldReportFile(reportFileUrl);
    }

    return res.status(200).json({
      success: true,
      message: 'Medical record deleted successfully.',
      deletedRecordId: recordId,
    });

  } catch (error) {
    console.error('Delete Medical Record Error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to delete medical record.',
      error:
        process.env.NODE_ENV === 'development'
          ? error.message
          : undefined,
    });
  }
};

// ==========================================
// EXPORT ALL CONTROLLER FUNCTIONS
// ==========================================

module.exports = {
  addMedicalRecord,
  getMyMedicalRecords,
  getMedicalRecordById,
  updateMedicalRecord,
  deleteMedicalRecord,
};
