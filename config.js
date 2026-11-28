// Configuration Settings for Vehicle Parking Permit Registration System
module.exports = {
  PORT: process.env.PORT || 5000,
  // SQL Database Connection Settings (MySQL Workbench / SQL Client compatible)
  DB_HOST: process.env.DB_HOST || '127.0.0.1',
  DB_PORT: parseInt(process.env.DB_PORT, 10) || 3306,
  DB_USER: process.env.DB_USER || 'root',
  DB_PASSWORD: process.env.DB_PASSWORD || '1234',
  DB_NAME: process.env.DB_NAME || 'parking_permit_db',
  SYSTEM_NAME: 'Vehicle Parking Permit Registration System'
};
