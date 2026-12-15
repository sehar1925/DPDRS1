
const fs = require('fs');
const mongoose = require('mongoose');
const { parse } = require('csv-parse/sync');
const DoctorDirectory = require('../models/DoctorDirectory');

const CSV_PATH = process.argv[2];
const MONGO_URI = 'mongodb://127.0.0.1:27017/dpdrs';

async function importDoctors() {
  try {
    if (!CSV_PATH) {
      throw new Error('Please provide the CSV file path.');
    }

    if (!fs.existsSync(CSV_PATH)) {
      throw new Error(`CSV file not found: ${CSV_PATH}`);
    }

    // Read and parse CSV
    const csvContent = fs.readFileSync(CSV_PATH, 'utf8');

    const rows = parse(csvContent, {
      columns: true,
      bom: true,
      skip_empty_lines: true,
      trim: true,
    });

    console.log('CSV records found:', rows.length);

    // Validate record count
    if (rows.length !== 40) {
      throw new Error(`Expected 40 records, found ${rows.length}.`);
    }

    // Validate and prepare records before database changes
    const doctors = rows.map((row, index) => {
      const fullName = (row.fullName || '').trim();
      const specialization = (row.specialization || '').trim();
      const clinicAddress = (row.clinicAddress || '').trim();
      const clinicCity = (row.clinicCity || '').trim();

      if (!fullName || !specialization || !clinicAddress || !clinicCity) {
        throw new Error(`Required field missing in CSV row ${index + 2}.`);
      }

      const feeText = (row.consultationFee || '').trim();

      const consultationFee = feeText === ''
        ? null
        : Number(feeText);

      if (
        consultationFee !== null &&
        (!Number.isFinite(consultationFee) || consultationFee < 0)
      ) {
        throw new Error(`Invalid consultation fee in CSV row ${index + 2}.`);
      }

      return {
        fullName,
        designation: (row.designation || '').trim(),
        specialization,
        clinicAddress,
        clinicCity,
        consultationFee,
        source: 'Kaggle Doctors in Pakistan',
        verificationStatus: 'unverified',
        isActive: String(row.isActive).toLowerCase() === 'true',
      };
    });

    // Prevent duplicate names inside this import
    const normalizedNames = doctors.map(
      doctor => doctor.fullName.toLowerCase()
    );

    if (new Set(normalizedNames).size !== doctors.length) {
      throw new Error('Duplicate doctor names found in the CSV.');
    }

    if (doctors.some(doctor => !doctor.isActive)) {
      throw new Error('Unexpected inactive doctor found in the CSV.');
    }

    await mongoose.connect(MONGO_URI);

    // Never overwrite or append to an already populated directory
    const existingCount = await DoctorDirectory.countDocuments();

    if (existingCount > 0) {
      throw new Error(
        `Import stopped: DoctorDirectory already contains ${existingCount} records.`
      );
    }

    console.log('Validation successful.');
    console.log('Importing 40 doctors...');

    const insertedDoctors = await DoctorDirectory.insertMany(
      doctors,
      { ordered: true }
    );

    console.log('\nImport successful!');
    console.log('Inserted records:', insertedDoctors.length);

    console.log(
      'Unverified records:',
      await DoctorDirectory.countDocuments({
        verificationStatus: 'unverified',
      })
    );

    console.log(
      'Records with missing fees:',
      await DoctorDirectory.countDocuments({
        consultationFee: null,
      })
    );
  } catch (error) {
    console.error('\nImport failed:', error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

importDoctors();
