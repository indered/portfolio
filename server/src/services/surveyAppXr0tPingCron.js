import cron from 'node-cron';

const SURVEY_APP_XR0T_HEALTH_URLS = [
  'https://survey-app-waterlily-xr0t.onrender.com/api/health',
  'https://survey-app-waterlily-xr0t.onrender.com/health',
];

export function startSurveyAppXr0tPingCron() {
  if (!process.env.RENDER_EXTERNAL_URL && process.env.NODE_ENV !== 'production') {
    return null;
  }

  const task = cron.schedule('*/5 * * * *', async () => {
    try {
      for (const url of SURVEY_APP_XR0T_HEALTH_URLS) {
        await fetch(url);
        console.log(`[surveyAppXr0tPingCron] ping sent -> ${url}`);
      }
    } catch (err) {
      console.error(`[surveyAppXr0tPingCron] ping failed: ${err.message}`);
    }
  });

  console.log('[surveyAppXr0tPingCron] scheduled (every 5 min)');
  return task;
}
