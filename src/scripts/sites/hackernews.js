/**
 * https://news.ycombinator.com/rss and other feeds linking to discussions there, e.g. https://hnrss.org
 * @module Sites
 * @submodule sites/hackernews
 */
define(function () {
    const DISCUSSION = /^https?:\/\/news\.ycombinator\.com\/item\?id=(\d+)/;
    const ACTIVE_TIME = 3 * 24 * 60 * 60 * 1000;

    const getDiscussionUrl = (id) => `https://news.ycombinator.com/item?id=${id}`;

    return {
        name: 'hackernews',
        title: 'Hacker News',

        getFeedUrl: function (url) {
            return url.hostname === 'news.ycombinator.com' && ['/', '/news'].includes(url.pathname) ? 'https://news.ycombinator.com/rss' : null;
        },

        parse: function (node) {
            const comments = [...node.children].find((element) => element.localName === 'comments');
            const match = comments && DISCUSSION.exec(comments.textContent.trim());
            return match && {
                // address of the article is sometimes replaced. Feeds with guid may contain many comments of one discussion
                key: node.querySelector('guid') ? undefined : getDiscussionUrl(match[1]),
                data: {id: match[1]}
            };
        },

        hasArticle: (url) => !DISCUSSION.test(url),

        download: async function (url, tools, signal, data) {
            const [item, article] = await Promise.all([
                tools.getJSON(`https://hacker-news.firebaseio.com/v0/item/${data.id}.json`, signal),
                // website may be unavailable, or it's a file
                DISCUSSION.test(url) ? {} : tools.getArticleDetails(url, signal).catch(() => ({}))
            ]);
            return {
                points: item && item.score || 0,
                comments: item && item.descendants || 0,
                text: item && item.text || '',
                time: item && item.time || 0,
                description: article.description || '',
                image: article.image || ''
            };
        },

        // numbers are changing as long as people discuss
        isComplete: (details) => Date.now() - details.time * 1000 > ACTIVE_TIME,

        render: function ({url, data, details}, {Locale, formatNumber}) {
            const {points, comments, text = '', description = '', image} = details || {};
            const discussion = {text: `${Locale.COMMENTS} (Hacker News)`, url: getDiscussionUrl(data.id)};
            return {
                media: image && {url: url, image: image},
                stats: details ? [`${Locale.POINTS}: ${formatNumber(points)}`, `${Locale.COMMENTS}: ${formatNumber(comments)}`] : [],
                // description in the feed is only a link to the discussion
                html: text,
                text: text ? '' : description,
                links: DISCUSSION.test(url) ? [discussion] : [{text: Locale.FULL_ARTICLE, url: url, showHost: true}, discussion]
            };
        }
    };
});
