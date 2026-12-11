const BASE = 'https://apis.data.go.kr/B553881/Parking_v1/';

const KINDS = [
  'PrkSttusInfo',
  'PrkOprInfo',
  'PrkRealtimeInfo'
];

const ROWS = 500;
const MAX_PAGES = 14;

function normalizeKey(value) {
  const key = value.trim();
  try {
    return decodeURIComponent(key);
  } catch {
    return key;
  }
}

function number(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseXml(xml) {
  const result = {};

  for (const match of xml.matchAll(
    /<([A-Za-z_][\w.-]*)>([\s\S]*?)<\/\1>/g
  )) {
    const [, tag, content] = match;

    const value = /<[A-Za-z_]/.test(content)
      ? parseXml(content)
      : content.trim()
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&amp;/g, '&');

    if (result[tag] === undefined) {
      result[tag] = value;
    } else {
      result[tag] = [
        ...[].concat(result[tag]),
        value
      ];
    }
  }

  return result;
}

async function fetchPage(kind, region, key, pageNo) {
  const url = new URL(BASE + kind + '_v1');

  url.searchParams.set('serviceKey', key);
  url.searchParams.set('format', kind === 'PrkRealtimeInfo' ? '1' : '2');
  url.searchParams.set('numOfRows', kind === 'PrkRealtimeInfo' ? '10' : String(ROWS));
  url.searchParams.set('pageNo', String(pageNo));
  url.searchParams.set('sidoCd', region.slice(0, 2));
  url.searchParams.set('sigunguCd', region);

  let response;

  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    throw new Error(`${kind}: NETWORK_ERROR`);
  }

  if (!response.ok) {
    throw new Error(`${kind}: HTTP_${response.status}`);
  }

  const raw = await response.text();
  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    const xml = parseXml(raw);

    if (xml.OpenAPI_ServiceResponse) {
      const code =
        xml.OpenAPI_ServiceResponse.cmmMsgHeader
          ?.returnReasonCode;

      throw new Error(
        `${kind}: API_ERROR_${/^\d+$/.test(String(code)) ? code : 'UNKNOWN'}`
      );
    }

    data = xml.response;
  }

  if (!data) {
    throw new Error(`${kind}: INVALID_RESPONSE`);
  }

  const code = String(data.resultCode ?? '');

  if (!['0', '00'].includes(code)) {
    throw new Error(
      `${kind}: RESULT_${/^\d+$/.test(code) ? code : 'UNKNOWN'}`
    );
  }

  let records = data[kind];

  if (records?.Prk !== undefined) {
    records = records.Prk;
  }

  const items = Array.isArray(records)
    ? records
    : records && typeof records === 'object'
      ? [records]
      : [];

  return {
    items,
    total: number(data.totalCount) ?? items.length
  };
}

async function fetchAll(kind, region, key) {
  const first = await fetchPage(kind, region, key, 1);

  const pages = Math.min(
    MAX_PAGES,
    Math.ceil(
      first.total / Math.max(1, first.items.length)
    )
  );

  const items = [...first.items];
  let partial = false;

  for (let start = 2; start <= pages; start += 4) {
    const requests = [];

    for (
      let page = start;
      page < start + 4 && page <= pages;
      page++
    ) {
      requests.push(fetchPage(kind, region, key, page));
    }

    const results = await Promise.allSettled(requests);

    for (const result of results) {
      if (result.status === 'fulfilled') {
        items.push(...result.value.items);
      } else {
        partial = true;
        console.warn(
          '[Parking API]',
          result.reason.message
        );
      }
    }
  }

  return {
    items,
    partial: partial || items.length < first.total
  };
}

function formatTime(value) {
  const text = String(value ?? '');
  return /^\d{6}$/.test(text)
    ? `${text.slice(0, 2)}:${text.slice(2, 4)}`
    : null;
}

export default async function handler(req, res) {
  const region = String(req.query.region || '');

  if (!/^\d{5}$/.test(region)) {
    return res.status(400).json({
      error: '지역 코드가 필요합니다.'
    });
  }

  const rawKey = process.env.PARKING_API_KEY;

  if (!rawKey) {
    console.error('[Parking API] API key missing');

    return res.status(503).json({
      error: '서버 API 인증키 미설정'
    });
  }

  const key = normalizeKey(rawKey);

  const results = await Promise.allSettled(
    KINDS.map(kind => fetchAll(kind, region, key))
  );

  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(
        '[Parking API]',
        KINDS[index],
        result.reason.message
      );
    } else {
      console.log(
        '[Parking API]',
        KINDS[index],
        result.value.items.length,
        'records'
      );
    }
  });

  if (results[0].status === 'rejected') {
    return res.status(502).json({
      error: '공공데이터 시설정보 조회 실패'
    });
  }

  const facilities = results[0].value;

  const operations = results[1].status === 'fulfilled'
    ? results[1].value
    : { items: [], partial: true };

  const realtime = results[2].status === 'fulfilled'
    ? results[2].value
    : { items: [], partial: true };

  const ops = new Map(
    operations.items.map(item => [
      item.prk_center_id,
      item
    ])
  );

  const live = new Map(
    realtime.items.map(item => [
      item.prk_center_id,
      item
    ])
  );

  const day = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'Asia/Seoul'
  });

  const lots = facilities.items.map(item => {
    const op = ops.get(item.prk_center_id);
    const rt = live.get(item.prk_center_id);

    const basic = op?.basic_info;
    const hours = op?.[day];

    const total =
      number(rt?.pkfc_ParkingLots_total) ??
      number(item.prk_cmprt_co);

    const available = number(
      rt?.pkfc_Available_ParkingLots_total
    );

    const free =
      available !== null &&
      total !== null &&
      available <= total
        ? available
        : null;

    const start = formatTime(hours?.opertn_start_time);
    const end = formatTime(hours?.opertn_end_time);

    return {
      id: item.prk_center_id,
      name: item.prk_plce_nm || '명칭 미제공 주차장',
      lat: number(item.prk_plce_entrc_la),
      lon: number(item.prk_plce_entrc_lo),
      total,
      free,
      fee: String(item.parkng_chrge_se) === '1'
        ? 0
        : number(basic?.parking_chrge_bs_chrge),
      feeMinutes: number(basic?.parking_chrge_bs_time),
      hours: start && end
        ? `${start}–${end}`
        : '미확인',
      source: 'public',
      updated:
        '공공 API 조회 시각 ' +
        new Date().toISOString() +
        ' · 원천 갱신 시각 미제공',
      access:
        (item.prk_manage_agent_nm || '관리주체 미확인') +
        ' · ' +
        (item.prk_plce_adres || '주소 미확인')
    };
  }).filter(item =>
    item.lat !== null &&
    item.lon !== null &&
    item.lat >= 33 &&
    item.lat <= 39 &&
    item.lon >= 124 &&
    item.lon <= 132
  );

  console.log(
    '[Parking API] Completed:',
    lots.length,
    'facilities'
  );

  const partial =
    facilities.partial ||
    operations.partial ||
    realtime.partial;

  res.setHeader(
    'Cache-Control',
    partial
      ? 'no-store'
      : 's-maxage=120, stale-while-revalidate=60'
  );

  return res.status(200).json({
    lots,
    partial
  });
}
