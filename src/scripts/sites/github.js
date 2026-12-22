/**
 * Releases and commits, https://github.com/OWNER/REPOSITORY/releases.atom, tags.atom and commits.atom
 * @module Sites
 * @submodule sites/github
 */
define(function () {
    const PAGE = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(?:releases\/tag\/([^?#]+)|commit\/[0-9a-f]+)/;

    const NOT_OWNERS = ['orgs', 'users', 'settings', 'topics', 'collections', 'marketplace', 'sponsors', 'features', 'search', 'apps', 'notifications'];

    return {
        name: 'github',
        title: 'GitHub',

        getFeedUrl: function (url) {
            const [, owner, name, type, ...rest] = url.pathname.replace(/\/$/, '').split('/');
            if (!/^(www\.)?github\.com$/.test(url.hostname) || !name || NOT_OWNERS.includes(owner) || /\.atom$/.test(url.pathname)) {
                return null;
            }
            const repository = `https://github.com/${owner}/${name.replace(/\.git$/, '')}`;
            if (type === 'commits' && rest.length) {
                return `${repository}/commits/${rest.join('/')}.atom`;
            }
            return `${repository}/${type === 'tags' ? 'tags' : 'releases'}.atom`;
        },

        /**
         * Avatar of the owner
         */
        getIconAddress: async function (url) {
            const owner = url.hostname === 'github.com' && url.pathname.split('/')[1];
            return owner ? `https://github.com/${owner}.png?size=128` : null;
        },

        matches: (url) => PAGE.test(url),

        download: async function (url, tools, signal) {
            const [, owner, repository, tag] = PAGE.exec(url);
            if (!tag) {
                return null;
            }
            const release = await tools.getJSON(`https://api.github.com/repos/${owner}/${repository}/releases/tags/${tag}`, signal);
            return {
                prerelease: !!release.prerelease,
                files: (release.assets || []).map((file) => ({
                    name: file.name,
                    url: file.browser_download_url,
                    size: file.size
                }))
            };
        },

        render: function ({url, content, details}, {Locale, formatSize}) {
            const {prerelease = false, files = []} = details || {};
            return {
                stats: [prerelease && Locale.PRERELEASE],
                html: content,
                files: files.map((file) => ({name: file.name, url: file.url, info: formatSize(file.size)})),
                links: [{text: `${Locale.OPEN_ON} GitHub`, url: url}]
            };
        }
    };
});
