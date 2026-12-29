const { BetaAnalyticsDataClient } = require('@google-analytics/data');

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function getRequiredEnv(name) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
}

function parseCredentials(rawCredentials) {
  try {
    return JSON.parse(rawCredentials);
  } catch {
    throw new Error('GA4_SERVICE_ACCOUNT_JSON must be valid JSON');
  }
}

function parseCount(value) {
  const count = Number.parseInt(value || '0', 10);
  return Number.isNaN(count) ? 0 : count;
}

function formatGaDate(value, fallback) {
  if (!/^\d{8}$/.test(value || '')) {
    return fallback === 'yesterday' ? '어제' : fallback;
  }

  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

async function main() {
  const propertyId = getRequiredEnv('GA4_PROPERTY_ID');
  const credentials = parseCredentials(getRequiredEnv('GA4_SERVICE_ACCOUNT_JSON'));
  const slackWebhookUrl = getRequiredEnv('SLACK_WEBHOOK_URL');
  const siteUrl = process.env.SITE_URL?.trim();
  const reportDate = process.env.REPORT_DATE?.trim() || 'yesterday';

  if (!/^\d+$/.test(propertyId)) {
    throw new Error('GA4_PROPERTY_ID must contain only numbers');
  }

  if (reportDate !== 'yesterday' && !DATE_PATTERN.test(reportDate)) {
    throw new Error('REPORT_DATE must use YYYY-MM-DD format');
  }

  const analyticsDataClient = new BetaAnalyticsDataClient({ credentials });
  const property = `properties/${propertyId}`;
  const dateRanges = [{ startDate: reportDate, endDate: reportDate }];
  const [[report], [resumeReport], [audioReport]] = await Promise.all([
    analyticsDataClient.runReport({
      property,
      dateRanges,
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
    }),
    analyticsDataClient.runReport({
      property,
      dateRanges,
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        andGroup: {
          expressions: [
            {
              filter: {
                fieldName: 'eventName',
                stringFilter: { matchType: 'EXACT', value: 'file_download' },
              },
            },
            {
              filter: {
                fieldName: 'fileName',
                stringFilter: { matchType: 'EXACT', value: '/resume.pdf' },
              },
            },
          ],
        },
      },
    }),
    analyticsDataClient.runReport({
      property,
      dateRanges,
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        filter: {
          fieldName: 'eventName',
          stringFilter: { matchType: 'EXACT', value: 'audio_start' },
        },
      },
    }),
  ]);

  const row = report.rows?.[0];
  const pageViews = parseCount(row?.metricValues?.[0]?.value);
  const activeUsers = parseCount(row?.metricValues?.[1]?.value);
  const resumeOpens = parseCount(resumeReport.rows?.[0]?.metricValues?.[0]?.value);
  const audioStarts = parseCount(audioReport.rows?.[0]?.metricValues?.[0]?.value);
  const displayDate = formatGaDate(row?.dimensionValues?.[0]?.value, reportDate);
  const timeZone = report.metadata?.timeZone || 'GA4 속성 시간대';

  const title = '📊 GA4 블로그 일간 통계';

  const response = await fetch(slackWebhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: title,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: title } },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `${displayDate}의 GA4 방문 통계입니다.`,
          },
        },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*조회수*\n${pageViews.toLocaleString('ko-KR')}회` },
            { type: 'mrkdwn', text: `*활성 사용자*\n${activeUsers.toLocaleString('ko-KR')}명` },
            { type: 'mrkdwn', text: `*이력서 열기*\n${resumeOpens.toLocaleString('ko-KR')}회` },
            { type: 'mrkdwn', text: `*음성 첫 재생*\n${audioStarts.toLocaleString('ko-KR')}회` },
            { type: 'mrkdwn', text: `*기준 시간대*\n${timeZone}` },
          ],
        },
        ...(siteUrl
          ? [
              {
                type: 'context',
                elements: [{ type: 'mrkdwn', text: `<${siteUrl.replace(/\/$/, '')}|블로그 열기>` }],
              },
            ]
          : []),
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`Slack webhook responded with ${response.status}`);
  }

  console.log(
    `Sent GA4 daily stats: date=${displayDate}, pageViews=${pageViews}, activeUsers=${activeUsers}, resumeOpens=${resumeOpens}, audioStarts=${audioStarts}`
  );
}

main().catch((error) => {
  console.error(`Failed to send GA4 daily stats: ${error.message}`);
  process.exitCode = 1;
});
