const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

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

function getPreviousWeekRange(now = new Date()) {
  const nowInKst = new Date(now.getTime() + KST_OFFSET_MS);
  const daysSinceMonday = (nowInKst.getUTCDay() + 6) % 7;
  const thisMonday = Date.UTC(
    nowInKst.getUTCFullYear(),
    nowInKst.getUTCMonth(),
    nowInKst.getUTCDate() - daysSinceMonday
  );
  const formatDate = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);

  return {
    startDate: formatDate(thisMonday - 7 * DAY_MS),
    endDate: formatDate(thisMonday - DAY_MS),
  };
}

async function main() {
  const { BetaAnalyticsDataClient } = require('@google-analytics/data');
  const propertyId = getRequiredEnv('GA4_PROPERTY_ID');
  const credentials = parseCredentials(getRequiredEnv('GA4_SERVICE_ACCOUNT_JSON'));
  const slackWebhookUrl = getRequiredEnv('SLACK_WEBHOOK_URL');
  const siteUrl = process.env.SITE_URL?.trim();
  const customStartDate = process.env.REPORT_START_DATE?.trim();
  const customEndDate = process.env.REPORT_END_DATE?.trim();

  if (!/^\d+$/.test(propertyId)) {
    throw new Error('GA4_PROPERTY_ID must contain only numbers');
  }

  if (Boolean(customStartDate) !== Boolean(customEndDate)) {
    throw new Error('REPORT_START_DATE and REPORT_END_DATE must be used together');
  }

  if (
    (customStartDate && !DATE_PATTERN.test(customStartDate)) ||
    (customEndDate && !DATE_PATTERN.test(customEndDate))
  ) {
    throw new Error('Report dates must use YYYY-MM-DD format');
  }

  const { startDate, endDate } = customStartDate
    ? { startDate: customStartDate, endDate: customEndDate }
    : getPreviousWeekRange();
  const analyticsDataClient = new BetaAnalyticsDataClient({ credentials });
  const property = `properties/${propertyId}`;
  const dateRanges = [{ startDate, endDate }];
  const [[report], [resumeReport], [audioReport]] = await Promise.all([
    analyticsDataClient.runReport({
      property,
      dateRanges,
      metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
    }),
    analyticsDataClient.runReport({
      property,
      dateRanges,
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
  const timeZone = report.metadata?.timeZone || 'GA4 속성 시간대';

  const title = '📊 GA4 블로그 주간 통계';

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
            text: `${startDate} 00:00 ~ ${endDate} 23:59의 GA4 방문 통계입니다.`,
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
    `Sent GA4 weekly stats: period=${startDate}..${endDate}, pageViews=${pageViews}, activeUsers=${activeUsers}, resumeOpens=${resumeOpens}, audioStarts=${audioStarts}`
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Failed to send GA4 weekly stats: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { getPreviousWeekRange };
