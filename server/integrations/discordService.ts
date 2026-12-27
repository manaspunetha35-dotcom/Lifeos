const DISCORD_API_BASE = 'https://discord.com/api/v10';

async function discordFetch<T>(path: string, authHeader: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: authHeader,
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { message?: string }).message || `Discord API error (HTTP ${res.status})`;
    const err = new Error(message) as Error & { statusCode?: number };
    err.statusCode = res.status;
    throw err;
  }
  return data as T;
}

export async function getDiscordProfile(accessToken: string) {
  const data = await discordFetch<{ id: string; username: string; global_name?: string }>(
    '/users/@me',
    `Bearer ${accessToken}`
  );
  return {
    id: data.id,
    username: data.username,
    displayName: data.global_name || data.username,
  };
}

export async function listDiscordGuilds(accessToken: string) {
  const data = await discordFetch<Array<{ id: string; name: string; icon?: string; owner?: boolean }>>(
    '/users/@me/guilds',
    `Bearer ${accessToken}`
  );
  return data.map((g) => ({
    id: g.id,
    name: g.name,
    owner: Boolean(g.owner),
  }));
}

export async function listDiscordGuildChannels(guildId: string) {
  const botToken = process.env['DISCORD_BOT_TOKEN']?.trim();
  if (!botToken) {
    throw new Error('DISCORD_BOT_TOKEN is not configured in server secrets. Reading server channels requires a bot token with View Channels permission.');
  }
  const data = await discordFetch<Array<{ id: string; name: string; type: number }>>(
    `/guilds/${encodeURIComponent(guildId)}/channels`,
    `Bot ${botToken}`
  );
  // type 0 = GUILD_TEXT
  return data
    .filter((c) => c.type === 0)
    .map((c) => ({ id: c.id, name: c.name }));
}

export async function getDiscordChannelMessages(channelId: string, limit = 15) {
  const botToken = process.env['DISCORD_BOT_TOKEN']?.trim();
  if (!botToken) {
    throw new Error('DISCORD_BOT_TOKEN is not configured in server secrets.');
  }
  const data = await discordFetch<
    Array<{ id: string; content: string; timestamp: string; author?: { username?: string } }>
  >(`/channels/${encodeURIComponent(channelId)}/messages?limit=${Math.min(Math.max(limit, 1), 30)}`, `Bot ${botToken}`);
  return data.map((m) => ({
    id: m.id,
    author: m.author?.username || 'unknown',
    content: m.content,
    timestamp: m.timestamp,
  }));
}

export async function postDiscordChannelMessage(channelId: string, content: string) {
  const botToken = process.env['DISCORD_BOT_TOKEN']?.trim();
  if (!botToken) {
    throw new Error('DISCORD_BOT_TOKEN is not configured in server secrets.');
  }
  const data = await discordFetch<{ id: string; channel_id: string }>(
    `/channels/${encodeURIComponent(channelId)}/messages`,
    `Bot ${botToken}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    }
  );
  return { id: data.id, channelId: data.channel_id, sent: true };
}
