// Unit test of the owner's window of limits: functions/api/usage.js. Run: node tests/owner_usage_test.mjs
import { loadFunction, OWNER_KEY, ownerCookie } from './functions_loader.mjs';

const ok = (name, cond, extra = '') => { if (!cond) { console.error('FAIL', name, extra); process.exit(1); } console.log('PASS', name); };
const api = await loadFunction('api/usage.js');
const OWNER = await ownerCookie();
const O = 'https://ai-ebook-reader.uk';
const RES = '/subscriptions/00000000-0000-0000-0000-000000000001/resourceGroups/ai-reader/providers/Microsoft.CognitiveServices/accounts/speech-1';
const MONITOR = JSON.stringify({ tenant: '00000000-0000-0000-0000-000000000002', client: '00000000-0000-0000-0000-000000000003', secret: 's3cret', resource: RES });
const env = { OWNER_KEY, AZURE_MONITOR: MONITOR };
const calls = [];
globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith('https://login.microsoftonline.com/')) return Response.json({ access_token: 'tok', expires_in: 3600 });
    return Response.json({ value: [
        { name: { value: 'SynthesizedCharacters' }, timeseries: [{ data: [{ total: 830 }, { total: 3993 }, {}] }] },
        { name: { value: 'AudioSecondsTranscribed' }, timeseries: [{ data: [{ total: 170 }, { total: 35 }] }] },
        { name: { value: 'TotalCalls' }, timeseries: [{ data: [{ total: 433 }] }] },
    ] });
};
const get = headers => api.onRequestGet({ request: new Request(O + '/api/usage', { headers }), env });

let r = await get({});
ok('a visitor gets 403 and Azure is not asked', r.status === 403 && calls.length === 0);
r = await get({ cookie: OWNER });
const j = await r.json();
ok('the owner gets this month\'s numbers', r.status === 200 && j.azure.tts.used === 4823 && j.azure.tts.limit === 500000
    && j.azure.speech.used === 205 && j.azure.speech.limit === 18000 && j.azure.calls === 433, JSON.stringify(j));
ok('the month is YYYY-MM', /^\d{4}-\d{2}$/.test(j.month));
const tokenCall = calls.find(c => c.url.includes('login.microsoftonline.com')), metricCall = calls.find(c => c.url.includes('management.azure.com'));
ok('client credentials for the management scope', tokenCall && String(tokenCall.init.body).includes('grant_type=client_credentials')
    && String(tokenCall.init.body).includes('scope=https%3A%2F%2Fmanagement.azure.com%2F.default'));
ok('the metrics of the one resource, with the token', metricCall && metricCall.url.startsWith('https://management.azure.com' + RES + '/providers/Microsoft.Insights/metrics?')
    && metricCall.init.headers.authorization === 'Bearer tok');
const n = calls.length;
await get({ cookie: OWNER });
ok('a second look within 5 minutes is served from memory', calls.length === n);
const span = api.monthSpan(new Date('2026-12-10T08:09:10.123Z'));
ok('the span starts on the 1st of the month (UTC)', span.month === '2026-12' && span.timespan === '2026-12-01T00:00:00Z/2026-12-10T08:09:10Z', JSON.stringify(span));
ok('no AZURE_MONITOR: says so', (await api.azureUsage({}, new Date('2027-01-02T00:00:00Z'))).error === 'not-configured');
ok('a broken AZURE_MONITOR: says so', (await api.azureUsage({ AZURE_MONITOR: '{"tenant":"x"}' }, new Date('2027-01-02T00:00:00Z'))).error === 'not-configured');
const body = JSON.stringify(j);
ok('the answer never holds the secret or the resource path', !body.includes('s3cret') && !body.includes('subscriptions'));
console.log('ALL OWNER USAGE CHECKS PASSED');
