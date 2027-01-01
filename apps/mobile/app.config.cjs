const fs = require('node:fs');
const path = require('node:path');

const appJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'app.json'), 'utf8'));

module.exports = ({ config }) => {
  const base = appJson.expo;
  return {
    ...config,
    ...base,
    android: {
      ...base.android,
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON || base.android.googleServicesFile,
    },
  };
};
