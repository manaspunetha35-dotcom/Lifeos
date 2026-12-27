async function slackCall<T>(
  method: string,
  accessToken: string,
  params: Record<string, unknown> = {},
  httpMethod: 'GET' | 'POST' = 'GET'
): Promise<T> {
  let url = `https://slack.com/api/${method}`;
  const init: RequestInit = {
    method: httpMethod,
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  };
  if (httpMethod === 'GET') {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) qs.set(k, String(v));
    }
    const queryStr = qs.toString();
    if (queryStr) url += `?${queryStr}`;
  } else {
    init.headers = {
      ...init.headers,
      'Content-Type': 'application/json; charset=utf-8',
    };
    init.body = JSON.stringify(params);
  }
  const res = await fetch(url, init);
  const data = (await res.json()) as { ok: boolean; error?: string } & T;
  if (!res.ok || !data.ok) {
    throw new Error(data.error ? `Slack API error: ${data.error}` : `Slack HTTP ${res.status}`);
  }
  return data;
}

export async function listSlackChannels(accessToken: string) {
  const data = await slackCall<{
    channels?: Array<{ id: string; name: string; is_private?: boolean; num_members?: number }>;
  }>('conversations.list', accessToken, {
    types: 'public_channel,private_channel',
    exclude_archived: 'true',
    limit: 30,
  });
  return (data.channels ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    isPrivate: Boolean(c.is_private),
    members: c.num_members ?? 0,
  }));
}

export async function getSlackChannelHistory(accessToken: string, channelId: string, limit = 15) {
  const data = await slackCall<{
    messages?: Array<{ ts: string; user?: string; text?: string }>;
  }>('conversations.history', accessToken, {
    channel: channelId,
    limit: Math.min(Math.max(limit, 1), 30),
  });
  return (data.messages ?? []).map((m) => ({
    ts: m.ts,
    user: m.user || 'unknown',
    text: m.text || '',
  }));
}

export async function postSlackMessage(accessToken: string, channelId: string, text: string) {
  const data = await slackCall<{ ts: string; channel: string }>(
    'chat.postMessage',
    accessToken,
    { channel: channelId, text },
    'POST'
  );
  return { ts: data.ts, channel: data.channel, sent: true };
}
