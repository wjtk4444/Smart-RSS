/**
 * @module Sites
 * @submodule sites/nyaa
 */
define(function () {
    // the same software is used by a few websites, each of them has its own address there
    const NAMESPACE = /^https?:\/\/[^/]+\/xmlns\/nyaa$/;

    return {
        name: 'nyaa',
        title: 'Nyaa',

        // files are still the same after changing the title
        keepsRead: true,

        /**
         * Accepts home page, results of search and uploads of the user
         */
        getFeedUrl: function (url) {
            const user = /^\/user\/([^/]+)\/?$/.exec(url.pathname);
            if (!/^(sukebei\.)?nyaa\.si$/.test(url.hostname) || (!user && url.pathname !== '/') || url.searchParams.get('page') === 'rss') {
                return null;
            }
            const feed = new URL('/?page=rss', url.origin);
            ['q', 'c', 'f', 'u'].forEach((name) => {
                if (url.searchParams.get(name)) {
                    feed.searchParams.set(name, url.searchParams.get(name));
                }
            });
            if (user) {
                feed.searchParams.set('u', decodeURIComponent(user[1]));
            }
            return feed.toString();
        },

        parse: function (node) {
            const values = {};
            [...node.children].forEach((element) => {
                if (NAMESPACE.test(element.namespaceURI)) {
                    values[element.localName] = element.textContent.trim();
                }
            });
            if (!('seeders' in values)) {
                return null;
            }
            const guid = node.querySelector('guid');
            const page = guid ? guid.textContent.trim() : '';
            return {
                data: {
                    // link in the feed leads to the file
                    page: /^https?:\/\//.test(page) ? page : '',
                    size: values.size || '',
                    category: values.category || '',
                    seeders: parseInt(values.seeders, 10) || 0,
                    leechers: parseInt(values.leechers, 10) || 0,
                    downloads: parseInt(values.downloads, 10) || 0,
                    comments: parseInt(values.comments, 10) || 0,
                    trusted: values.trusted === 'Yes',
                    remake: values.remake === 'Yes'
                }
            };
        },

        render: function ({url, data}, {Locale, formatNumber}) {
            const links = [];
            if (data.page) {
                links.push({text: `${Locale.OPEN_ON} Nyaa`, url: data.page});
            }
            if (url && url !== data.page) {
                links.push({text: url.startsWith('magnet:') ? 'Magnet' : Locale.TORRENT_FILE, url: url});
            }
            return {
                stats: [data.trusted && Locale.TRUSTED, data.remake && Locale.REMAKE],
                // description in the feed contains only the title and some of these
                facts: [
                    [Locale.SIZE, data.size],
                    [Locale.CATEGORY, data.category],
                    [Locale.SEEDERS, formatNumber(data.seeders)],
                    [Locale.LEECHERS, formatNumber(data.leechers)],
                    [Locale.DOWNLOADS, formatNumber(data.downloads)],
                    [Locale.COMMENTS, data.comments ? formatNumber(data.comments) : '']
                ],
                links: links
            };
        }
    };
});
