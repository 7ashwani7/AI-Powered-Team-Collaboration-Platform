import { env } from '../../config/env.js';
import { ExternalServiceError } from '../../utils/AppError.js';

export class GitHubAuthRevokedError extends Error {
  constructor(message = 'GitHub OAuth token was revoked or lacks permissions') {
    super(message);
    this.name = 'GitHubAuthRevokedError';
  }
}

async function githubFetch(url, accessToken) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'UnifiedOps-Platform',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  if (response.status === 401 || response.status === 403) {
    const bodyText = await response.text().catch(() => '');
    if (response.status === 401 || bodyText.toLowerCase().includes('bad credentials')) {
      throw new GitHubAuthRevokedError('GitHub access token was revoked or expired');
    }
    throw new ExternalServiceError(`GitHub API permission or rate-limit error (${response.status})`);
  }

  if (!response.ok) {
    throw new ExternalServiceError(`GitHub API returned status ${response.status}`);
  }

  return response.json();
}

export const githubAdapter = {
  isOAuthConfigured() {
    return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
  },

  buildAuthorizeUrl(state) {
    const params = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      redirect_uri: env.GITHUB_CALLBACK_URL,
      scope: 'repo read:user',
      state,
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  },

  async exchangeCodeForToken(code) {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: env.GITHUB_CALLBACK_URL,
      }),
    });

    if (!response.ok) {
      throw new ExternalServiceError('Failed to exchange GitHub OAuth code');
    }

    const data = await response.json();
    if (data.error || !data.access_token) {
      throw new ExternalServiceError(data.error_description || 'GitHub OAuth token exchange failed');
    }

    return {
      accessToken: data.access_token,
      scopes: String(data.scope || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
  },

  fetchUser(accessToken) {
    return githubFetch('https://api.github.com/user', accessToken);
  },

  fetchRepositories(accessToken) {
    return githubFetch(
      'https://api.github.com/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member',
      accessToken
    );
  },

  fetchCommits(accessToken, fullName) {
    return githubFetch(`https://api.github.com/repos/${fullName}/commits?per_page=25`, accessToken);
  },

  fetchPullRequests(accessToken, fullName) {
    return githubFetch(
      `https://api.github.com/repos/${fullName}/pulls?state=all&sort=updated&per_page=25`,
      accessToken
    );
  },

  fetchBranches(accessToken, fullName) {
    return githubFetch(`https://api.github.com/repos/${fullName}/branches?per_page=30`, accessToken);
  },
};
