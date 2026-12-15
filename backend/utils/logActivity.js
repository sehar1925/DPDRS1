const ActivityLog = require('../models/ActivityLog');

const logActivity = async (userId, action, moduleName) => {
  try {
    await ActivityLog.create({
      userId,
      action,
      module: moduleName,
    });
  } catch (error) {
    console.error('Activity Log Error:', error.message);
  }
};

module.exports = logActivity;