const GITHUB_API_BASE = 'https://api.github.com';

async function githubFetch<T>(path: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'LifeOS-App',
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { message?: string }).message || `GitHub API error (HTTP ${res.status})`;
    const err = new Error(message) as Error & { statusCode?: number };
    err.statusCode = res.status;
    throw err;
  }
  return data as T;
}

export async function getGitHubProfile(accessToken: string) {
  const data = await githubFetch<{ id: number; login: string; name?: string; avatar_url?: string }>(
    '/user',
    accessToken
  );
  return {
    id: String(data.id),
    login: data.login,
    name: data.name || data.login,
    avatarUrl: data.avatar_url || '',
  };
}

export async function listGitHubRepos(accessToken: string, perPage = 15) {
  const data = await githubFetch<
    Array<{
      id: number;
      full_name: string;
      name: string;
      private: boolean;
      description: string | null;
      html_url: string;
      stargazers_count: number;
      open_issues_count: number;
      language: string | null;
      updated_at: string;
    }>
  >(`/user/repos?sort=updated&per_page=${Math.min(Math.max(perPage, 1), 30)}`, accessToken);
  return data.map((r) => ({
    id: r.id,
    fullName: r.full_name,
    name: r.name,
    isPrivate: r.private,
    description: r.description || '',
    url: r.html_url,
    stars: r.stargazers_count,
    openIssues: r.open_issues_count,
    language: r.language || 'Unknown',
    updatedAt: r.updated_at,
  }));
}

export async function listGitHubIssues(accessToken: string, fullRepoName: string) {
  const [owner, repo] = fullRepoName.split('/');
  if (!owner || !repo) throw new Error('Repository must be formatted as owner/repo.');
  const data = await githubFetch<
    Array<{
      id: number;
      number: number;
      title: string;
      state: string;
      html_url: string;
      pull_request?: unknown;
      updated_at: string;
      user?: { login?: string };
    }>
  >(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=open&per_page=15`, accessToken);
  return data.map((i) => ({
    id: i.id,
    number: i.number,
    title: i.title,
    state: i.state,
    isPullRequest: Boolean(i.pull_request),
    author: i.user?.login || '',
    url: i.html_url,
    updatedAt: i.updated_at,
  }));
}

export async function listGitHubPullRequests(accessToken: string, fullRepoName: string) {
  const [owner, repo] = fullRepoName.split('/');
  if (!owner || !repo) throw new Error('Repository must be formatted as owner/repo.');
  const data = await githubFetch<
    Array<{
      id: number;
      number: number;
      title: string;
      state: string;
      html_url: string;
      updated_at: string;
      user?: { login?: string };
    }>
  >(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=open&per_page=15`, accessToken);
  return data.map((p) => ({
    id: p.id,
    number: p.number,
    title: p.title,
    state: p.state,
    author: p.user?.login || '',
    url: p.html_url,
    updatedAt: p.updated_at,
  }));
}

export async function listGitHubCommits(accessToken: string, fullRepoName: string) {
  const [owner, repo] = fullRepoName.split('/');
  if (!owner || !repo) throw new Error('Repository must be formatted as owner/repo.');
  const data = await githubFetch<
    Array<{
      sha: string;
      html_url: string;
      commit: { message: string; author?: { name?: string; date?: string } };
    }>
  >(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?per_page=10`, accessToken);
  return data.map((c) => ({
    sha: c.sha.slice(0, 7),
    message: c.commit.message.split('\n')[0],
    author: c.commit.author?.name || '',
    date: c.commit.author?.date || '',
    url: c.html_url,
  }));
}

export async function createGitHubIssue(
  accessToken: string,
  fullRepoName: string,
  title: string,
  body?: string
) {
  const [owner, repo] = fullRepoName.split('/');
  if (!owner || !repo) throw new Error('Repository must be formatted as owner/repo.');
  const data = await githubFetch<{ id: number; number: number; html_url: string; title: string }>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body: body || '' }),
    }
  );
  return { id: data.id, number: data.number, title: data.title, url: data.html_url };
}
